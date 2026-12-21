import bcrypt from "bcryptjs";
import { sql } from "drizzle-orm";
import { createDb, createPool, type Database } from "./index.js";
import * as s from "./schema.js";

/*
 * Seeds two sample tenants so you can log in and check tenant isolation.
 * All names are fictional. Safe to re-run: it skips tenants that already exist.
 *
 *   tenant: saraab   email: owner@saraab.test   password: WaterOS-demo-2026
 *   tenant: nahr     email: owner@nahr.test     password: WaterOS-demo-2026
 */

const url = process.env.DATABASE_ADMIN_URL;
if (!url) throw new Error("DATABASE_ADMIN_URL is not set");
const DEMO_PASSWORD = "WaterOS-demo-2026";

type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

async function seedTenant(db: Database, slug: string, name: string, nameAr: string, size: "large" | "small") {
  const existing = await db.select().from(s.tenants).where(sql`${s.tenants.slug} = ${slug}`);
  if (existing.length) {
    console.log(`Tenant ${slug} already exists, skipping`);
    return;
  }
  await db.transaction(async (tx: Tx) => {
    const [tenant] = await tx.insert(s.tenants).values({ slug, name, nameAr }).returning();
    if (!tenant) throw new Error("tenant insert failed");
    await tx.execute(sql`select set_config('app.tenant_id', ${tenant.id}, true)`);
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
    if (!gallon || !carton) throw new Error("product insert failed");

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
    const customers = await tx.insert(s.customers).values(
      people.map(([name, nameAr, type, address, area], i) => ({
        tenantId: tid,
        code: `C-${++n}`,
        name: name!,
        nameAr,
        type: type as (typeof s.customerTypeEnum.enumValues)[number],
        phone: `+971 50 555 ${String(1000 + i).padStart(4, "0")}`,
        address: address!,
        area,
        depotId: depots[i % depots.length]!.id,
      })),
    ).returning();

    // Opening balances: bottles each customer already held before go-live.
    await tx.insert(s.bottleMovements).values(
      customers.map((c, i) => ({
        tenantId: tid,
        customerId: c.id,
        productId: gallon.id,
        type: "adjustment" as const,
        quantity: c.type === "household" ? 6 : 40 + i * 10,
        depositAmount: "0",
        note: "Opening balance at go-live",
        recordedBy: owner!.id,
      })),
    );

    const today = new Date();
    const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    let seq = 0;
    for (const [i, c] of customers.entries()) {
      const qty = c.type === "household" ? 5 : 30;
      seq += 1;
      await tx.insert(s.orders).values({
        tenantId: tid,
        orderNumber: `WOS-${String(seq).padStart(6, "0")}`,
        customerId: c.id,
        channel: (["whatsapp", "recurring", "corporate", "app", "call_centre", "manual"] as const)[i % 6],
        status: i % 3 === 0 ? "scheduled" : "new",
        deliveryDate: ymd(today),
        slot: ["8-10", "10-12", "12-14", "14-16"][i % 4],
        totalAmount: (qty * 12).toFixed(2),
        createdBy: owner!.id,
      }).returning().then(async ([o]) => {
        await tx.insert(s.orderItems).values({ tenantId: tid, orderId: o!.id, productId: gallon.id, quantity: qty, unitPrice: "12.00", lineTotal: (qty * 12).toFixed(2) });
      });
    }
    await tx.update(s.tenants).set({ orderSeq: seq }).where(sql`${s.tenants.id} = ${tid}`);
  });
  console.log(`Seeded tenant ${slug}`);
}

const pool = createPool(url, 1);
const db = createDb(pool);
await seedTenant(db, "saraab", "Saraab Water Co.", "شركة سراب للمياه", "large");
await seedTenant(db, "nahr", "Nahr Springs", "ينابيع نهر", "small");
await pool.end();
console.log(`Done. Log in with owner@saraab.test / ${DEMO_PASSWORD}`);
