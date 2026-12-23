import { pathToFileURL } from "node:url";
import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { createDb, createPool } from "./index.js";
import * as s from "./schema.js";
/*
 * Seeds two sample tenants so you can log in and check tenant isolation.
 * All names are fictional. Safe to re-run: it skips tenants that already exist.
 *
 *   tenant: saraab   email: owner@saraab.test   password: WaterOS-demo-2026
 *   tenant: nahr     email: owner@nahr.test     password: WaterOS-demo-2026
 */
const DEMO_PASSWORD = "WaterOS-demo-2026";
async function seedTenant(db, slug, name, nameAr, size) {
    const existing = await db.select().from(s.tenants).where(sql `${s.tenants.slug} = ${slug}`);
    if (existing.length) {
        console.log(`Tenant ${slug} already exists, skipping`);
        return;
    }
    await db.transaction(async (tx) => {
        const [tenant] = await tx.insert(s.tenants).values({ slug, name, nameAr }).returning();
        if (!tenant)
            throw new Error("tenant insert failed");
        await tx.execute(sql `select set_config('app.tenant_id', ${tenant.id}, true)`);
        const tid = tenant.id;
        const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
        const [owner] = await tx.insert(s.users).values([
            { tenantId: tid, email: `owner@${slug}.test`, name: "Mariam Al Ali", passwordHash: hash, role: "owner" },
            { tenantId: tid, email: `dispatch@${slug}.test`, name: "Imran Qureshi", passwordHash: hash, role: "dispatcher" },
            { tenantId: tid, email: `driver@${slug}.test`, name: "Arjun Nair", passwordHash: hash, role: "driver" },
        ]).returning();
        const depotRows = size === "large"
            ? [
                { code: "DXB", name: "Dubai, Al Quoz", nameAr: "دبي، القوز" },
                { code: "AUH", name: "Abu Dhabi, Mussafah", nameAr: "أبوظبي، مصفح" },
                { code: "SHJ", name: "Sharjah Industrial", nameAr: "الشارقة الصناعية" },
                { code: "AAN", name: "Al Ain", nameAr: "العين" },
            ]
            : [{ code: "RAK", name: "Ras Al Khaimah", nameAr: "رأس الخيمة" }];
        const depots = await tx.insert(s.depots).values(depotRows.map((d) => ({ ...d, tenantId: tid }))).returning();
        const [gallon, carton] = await tx.insert(s.products).values([
            { tenantId: tid, sku: "BTL-19L", name: "5-gallon bottle (19 L)", nameAr: "قارورة 5 جالون (19 لتر)", sizeLitres: "19", isReturnable: true, unitPrice: "12.00", depositAmount: "20.00" },
            { tenantId: tid, sku: "CTN-1.5Lx12", name: "1.5 L carton of 12", nameAr: "كرتون 1.5 لتر × 12", sizeLitres: "18", isReturnable: false, unitPrice: "15.00", depositAmount: "0" },
        ]).returning();
        if (!gallon || !carton)
            throw new Error("product insert failed");
        const people = size === "large"
            ? [
                ["Fatima Al Mansoori", "فاطمة المنصوري", "household", "Villa 14, Al Barsha 2, Dubai", "Al Barsha"],
                ["Emirates Business Tower", "برج الإمارات للأعمال", "corporate", "Sheikh Zayed Road, Dubai", "Trade Centre"],
                ["Corniche Grand Hotel", "فندق كورنيش جراند", "hotel", "Corniche Road, Abu Dhabi", "Corniche"],
                ["Rahul Menon", "راهول مينون", "household", "Apt 1204, JLT Cluster D, Dubai", "JLT"],
                ["Desert Rose School", "مدرسة وردة الصحراء", "corporate", "Al Nahda 1, Sharjah", "Al Nahda"],
                ["Khalid Al Suwaidi", "خالد السويدي", "household", "Villa 3, Khalifa City, Abu Dhabi", "Khalifa City"],
            ]
            : [["Noura Al Shamsi", "نورة الشامسي", "household", "Villa 8, Al Nakheel, Ras Al Khaimah", "Al Nakheel"]];
        let n = 1000;
        const customers = await tx.insert(s.customers).values(people.map(([name, nameAr, type, address, area], i) => ({
            tenantId: tid,
            code: `C-${++n}`,
            name: name,
            nameAr,
            type: type,
            phone: `+971 50 555 ${String(1000 + i).padStart(4, "0")}`,
            address: address,
            area,
            depotId: depots[i % depots.length].id,
        }))).returning();
        // Opening balances: bottles each customer already held before go-live.
        await tx.insert(s.bottleMovements).values(customers.map((c, i) => ({
            tenantId: tid,
            customerId: c.id,
            productId: gallon.id,
            type: "adjustment",
            quantity: c.type === "household" ? 6 : 40 + i * 10,
            depositAmount: "0",
            note: "Opening balance at go-live",
            recordedBy: owner.id,
        })));
        const today = new Date();
        const ymd = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        let seq = 0;
        for (const [i, c] of customers.entries()) {
            const qty = c.type === "household" ? 5 : 30;
            seq += 1;
            await tx.insert(s.orders).values({
                tenantId: tid,
                orderNumber: `WOS-${String(seq).padStart(6, "0")}`,
                customerId: c.id,
                channel: ["whatsapp", "recurring", "corporate", "app", "call_centre", "manual"][i % 6],
                status: i % 3 === 0 ? "scheduled" : "new",
                deliveryDate: ymd(today),
                slot: ["8-10", "10-12", "12-14", "14-16"][i % 4],
                totalAmount: (qty * 12).toFixed(2),
                createdBy: owner.id,
            }).returning().then(async ([o]) => {
                await tx.insert(s.orderItems).values({ tenantId: tid, orderId: o.id, productId: gallon.id, quantity: qty, unitPrice: "12.00", lineTotal: (qty * 12).toFixed(2) });
            });
        }
        await tx.update(s.tenants).set({ orderSeq: seq }).where(sql `${s.tenants.id} = ${tid}`);
    });
    console.log(`Seeded tenant ${slug}`);
}
/** Vans and one planned route for today, added to tenants that have none yet. */
async function seedDispatch(db, slug) {
    await db.transaction(async (tx) => {
        const [tenant] = await tx.select().from(s.tenants).where(sql `${s.tenants.slug} = ${slug}`);
        if (!tenant)
            return;
        await tx.execute(sql `select set_config('app.tenant_id', ${tenant.id}, true)`);
        const tid = tenant.id;
        const existing = await tx.select({ id: s.vehicles.id }).from(s.vehicles).where(sql `${s.vehicles.tenantId} = ${tid}`);
        if (existing.length)
            return;
        const depots = await tx.select().from(s.depots).where(sql `${s.depots.tenantId} = ${tid}`).orderBy(s.depots.code);
        const vans = await tx.insert(s.vehicles).values(depots.flatMap((d, i) => [
            { tenantId: tid, code: `V-${101 + i * 10}`, plate: `Dubai ${["A", "B", "C", "D"][i % 4]} ${41200 + i}`, depotId: d.id, capacity: 220 },
            { tenantId: tid, code: `V-${102 + i * 10}`, plate: `Dubai ${["E", "F", "G", "H"][i % 4]} ${51200 + i}`, depotId: d.id, capacity: 180 },
        ])).returning();
        const [driver] = await tx.select().from(s.users).where(sql `${s.users.tenantId} = ${tid} and ${s.users.role} = 'driver'`);
        if (!driver || !vans[0])
            return;
        const d = new Date();
        const today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
        const [route] = await tx.insert(s.deliveryRoutes).values({
            tenantId: tid, code: `${depots[0]?.code ?? "R"}-R01`, routeDate: today, depotId: vans[0].depotId, vehicleId: vans[0].id, driverId: driver.id,
        }).returning();
        const todays = await tx.select().from(s.orders).where(sql `${s.orders.tenantId} = ${tid} and ${s.orders.deliveryDate} = ${today} and ${s.orders.status} in ('new','scheduled')`).limit(3);
        if (todays.length) {
            await tx.insert(s.routeStops).values(todays.map((o, i) => ({ tenantId: tid, routeId: route.id, orderId: o.id, sequence: i + 1 })));
            await tx.update(s.orders).set({ status: "scheduled" }).where(sql `${s.orders.id} in ${todays.map((o) => o.id)}`);
        }
    });
    console.log(`Seeded dispatch for ${slug}`);
}
/** Map positions for the sample depots and customers, so route planning has something to work with. Fills only missing values. */
const DEPOT_AT = {
    DXB: [25.139, 55.228], AUH: [24.35, 54.5], SHJ: [25.308, 55.42], AAN: [24.2075, 55.7447], RAK: [25.7895, 55.9432],
};
const CUSTOMER_AT = {
    "Fatima Al Mansoori": [25.106, 55.2], "Emirates Business Tower": [25.224, 55.283], "Corniche Grand Hotel": [24.476, 54.333],
    "Rahul Menon": [25.07, 55.144], "Desert Rose School": [25.298, 55.373], "Khalid Al Suwaidi": [24.421, 54.577], "Noura Al Shamsi": [25.8, 55.976],
};
async function seedLocations(db, slug) {
    await db.transaction(async (tx) => {
        const [tenant] = await tx.select().from(s.tenants).where(sql `${s.tenants.slug} = ${slug}`);
        if (!tenant)
            return;
        await tx.execute(sql `select set_config('app.tenant_id', ${tenant.id}, true)`);
        for (const [code, [lat, lng]] of Object.entries(DEPOT_AT)) {
            await tx.update(s.depots).set({ latitude: lat, longitude: lng }).where(sql `${s.depots.tenantId} = ${tenant.id} and ${s.depots.code} = ${code} and ${s.depots.latitude} is null`);
        }
        for (const [name, [lat, lng]] of Object.entries(CUSTOMER_AT)) {
            await tx.update(s.customers).set({ latitude: lat, longitude: lng }).where(sql `${s.customers.tenantId} = ${tenant.id} and ${s.customers.name} = ${name} and ${s.customers.latitude} is null`);
        }
    });
}
/** Extra sizes for the customer app catalog. Adds any SKU a tenant doesn't have yet. */
const CATALOG = [
    { sku: "BTL-5L", name: "5 L bottle", nameAr: "قارورة 5 لتر", sizeLitres: "5", isReturnable: false, unitPrice: "6.00", depositAmount: "0" },
    { sku: "CTN-500MLx24", name: "500 ml bottles, pack of 24", nameAr: "عبوات 500 مل × 24", sizeLitres: "12", isReturnable: false, unitPrice: "18.00", depositAmount: "0" },
    { sku: "CTN-200MLx48", name: "200 ml cups, box of 48", nameAr: "أكواب 200 مل × 48", sizeLitres: "9.6", isReturnable: false, unitPrice: "16.00", depositAmount: "0" },
];
async function seedCatalog(db, slug) {
    await db.transaction(async (tx) => {
        const [tenant] = await tx.select().from(s.tenants).where(sql `${s.tenants.slug} = ${slug}`);
        if (!tenant)
            return;
        await tx.execute(sql `select set_config('app.tenant_id', ${tenant.id}, true)`);
        const have = new Set((await tx.select({ sku: s.products.sku }).from(s.products).where(sql `${s.products.tenantId} = ${tenant.id}`)).map((r) => r.sku));
        const add = CATALOG.filter((p) => !have.has(p.sku)).map((p) => ({ ...p, tenantId: tenant.id }));
        if (add.length)
            await tx.insert(s.products).values(add);
    });
}
/** Seeds the demo tenants. Connects as the table owner (admin URL). */
export async function seedDemo(url) {
    const pool = createPool(url, 1);
    const db = createDb(pool);
    try {
        await seedTenant(db, "saraab", "Saraab Water Co.", "شركة سراب للمياه", "large");
        await seedTenant(db, "nahr", "Nahr Springs", "ينابيع نهر", "small");
        await seedDispatch(db, "saraab");
        await seedDispatch(db, "nahr");
        await seedLocations(db, "saraab");
        await seedLocations(db, "nahr");
        await seedCatalog(db, "saraab");
        await seedCatalog(db, "nahr");
    }
    finally {
        await pool.end();
    }
    console.log(`Done. Log in with owner@saraab.test / ${DEMO_PASSWORD}`);
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const url = process.env.DATABASE_ADMIN_URL;
    if (!url)
        throw new Error("DATABASE_ADMIN_URL is not set");
    await seedDemo(url);
}
//# sourceMappingURL=seed.js.map