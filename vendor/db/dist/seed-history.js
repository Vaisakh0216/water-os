import { sql } from "drizzle-orm";
import { createDb, createPool } from "./index.js";
import * as s from "./schema.js";
/*
 * Optional demo data: 90 days of past orders, deliveries, failed stops and
 * bottle movements, so the dashboard's charts have something to show.
 * All names are fictional. Run after `pnpm db:seed`:
 *
 *   pnpm db:seed:history
 *
 * Safe to re-run: it skips tenants that already have the history customers.
 * Not used by the tests.
 */
const url = process.env.DATABASE_ADMIN_URL;
if (!url)
    throw new Error("DATABASE_ADMIN_URL is not set");
const DAYS = 90;
/** Small seeded random generator, so every run produces the same history. */
function rng(seed) {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
}
const FIRST = [["Aisha", "عائشة"], ["Omar", "عمر"], ["Layla", "ليلى"], ["Yousef", "يوسف"], ["Mariam", "مريم"], ["Hamad", "حمد"], ["Sara", "سارة"], ["Ahmed", "أحمد"], ["Priya", "بريا"], ["Daniel", "دانيال"], ["Huda", "هدى"], ["Saeed", "سعيد"], ["Reem", "ريم"], ["Ali", "علي"], ["Fatma", "فاطمة"], ["Arun", "أرون"]];
const LAST = [["Al Hashimi", "الهاشمي"], ["Al Kaabi", "الكعبي"], ["Haddad", "حداد"], ["Al Nuaimi", "النعيمي"], ["Pillai", "بيلاي"], ["Al Zaabi", "الزعابي"], ["Khoury", "خوري"], ["Al Marri", "المري"], ["Fernandes", "فرنانديز"], ["Al Dhaheri", "الظاهري"]];
const BUSINESSES = [
    ["Marina Heights Offices", "مكاتب مارينا هايتس", "corporate"], ["Oasis Palm Hotel", "فندق نخلة الواحة", "hotel"], ["Gulf Star Clinic", "عيادة نجم الخليج", "corporate"],
    ["Al Ain Garden School", "مدرسة حديقة العين", "corporate"], ["Creekside Suites", "أجنحة الخور", "hotel"], ["Falcon Logistics", "فالكون للخدمات اللوجستية", "corporate"],
    ["Pearl Coast Resort", "منتجع ساحل اللؤلؤ", "hotel"], ["Sunrise Fitness Club", "نادي شروق للياقة", "corporate"], ["Saffron Kitchen", "مطبخ الزعفران", "corporate"],
];
const AREAS = [["Al Barsha", "Dubai"], ["JLT", "Dubai"], ["Dubai Marina", "Dubai"], ["Mirdif", "Dubai"], ["Khalifa City", "Abu Dhabi"], ["Al Reem", "Abu Dhabi"], ["Al Nahda", "Sharjah"], ["Al Jimi", "Al Ain"], ["Al Muwaiji", "Al Ain"]];
const SLOTS = ["8-10", "10-12", "12-14", "14-16", "16-18"];
const REASONS = ["customer_absent", "customer_absent", "customer_absent", "no_access", "no_access", "wrong_address", "refused", "other"];
const ymd = (d) => d.toISOString().slice(0, 10);
const uaeToday = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai" }).format(new Date());
const addDays = (day, n) => {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return ymd(d);
};
/** A moment on a UAE date and hour (UTC+4). */
const at = (day, hour, minute) => new Date(Date.parse(`${day}T00:00:00+04:00`) + (hour * 60 + minute) * 60_000);
async function seedHistory(db, slug, households, businesses, seed) {
    const [tenant] = await db.select().from(s.tenants).where(sql `${s.tenants.slug} = ${slug}`);
    if (!tenant)
        return console.log(`No tenant ${slug}; run pnpm db:seed first`);
    await db.transaction(async (tx) => {
        await tx.execute(sql `select set_config('app.tenant_id', ${tenant.id}, true)`);
        const tid = tenant.id;
        // The seed connects as the database owner, which row-level security does not limit, so filter by tenant.
        const mine = (t) => sql `${t.tenantId} = ${tid}`;
        const done = await tx.select({ n: sql `count(*)::int` }).from(s.customers).where(sql `${mine(s.customers)} and ${s.customers.code} like 'H-%'`);
        if ((done[0]?.n ?? 0) > 0)
            return console.log(`History for ${slug} already exists, skipping`);
        const rand = rng(seed);
        const pick = (xs) => xs[Math.floor(rand() * xs.length)];
        const between = (lo, hi) => lo + Math.floor(rand() * (hi - lo + 1));
        const today = uaeToday();
        const start = addDays(today, -DAYS);
        const products = await tx.select().from(s.products).where(mine(s.products));
        const P = Object.fromEntries(products.map((p) => [p.sku, p]));
        const gallon = P["BTL-19L"];
        const extras = ["BTL-5L", "CTN-1.5Lx12", "CTN-500MLx24", "CTN-200MLx48"].map((k) => P[k]).filter((p) => !!p);
        const depots = await tx.select().from(s.depots).where(mine(s.depots));
        // Customers join over the period, most of them before it started.
        const people = [
            ...Array.from({ length: households }, (_, i) => {
                const [f, fa] = FIRST[i % FIRST.length];
                const [l, la] = LAST[(i * 7) % LAST.length];
                return { name: `${f} ${l}`, nameAr: `${fa} ${la}`, type: "household" };
            }),
            ...BUSINESSES.slice(0, businesses).map(([name, nameAr, type]) => ({ name, nameAr, type: type })),
        ];
        const customers = await tx.insert(s.customers).values(people.map((p, i) => {
            const [area, city] = pick(AREAS);
            const joined = rand() < 0.7 ? addDays(start, -between(10, 200)) : addDays(start, between(0, DAYS - 2));
            return {
                tenantId: tid, code: `H-${2001 + i}`, name: p.name, nameAr: p.nameAr, type: p.type,
                phone: `+971 52 ${String(seed % 10)}${String(100 + i).padStart(3, "0")} ${String(between(1000, 9999))}`,
                address: p.type === "household" ? `Villa ${between(1, 90)}, ${area}, ${city}` : `${area}, ${city}`,
                area, depotId: depots[i % depots.length]?.id ?? null, createdAt: at(joined, 9, 0),
            };
        })).returning();
        let seq = tenant.orderSeq;
        for (const c of customers) {
            const business = c.type !== "household";
            const every = business ? between(2, 3) : between(5, 9);
            const joined = ymd(new Date(c.createdAt.getTime() + 4 * 3600_000));
            let day = addDays(joined > start ? joined : start, between(0, every));
            // Opening balance for the history customers.
            await tx.insert(s.bottleMovements).values({ tenantId: tid, customerId: c.id, productId: gallon.id, type: "adjustment", quantity: business ? 30 : 4, note: "Opening balance at go-live", occurredAt: c.createdAt });
            while (day < today) {
                const progress = (Date.parse(day) - Date.parse(start)) / (DAYS * 86_400_000);
                // Fridays are quieter.
                if (new Date(`${day}T00:00:00Z`).getUTCDay() === 5 && rand() < 0.5) {
                    day = addDays(day, 1);
                    continue;
                }
                const lines = [{ p: gallon, q: business ? between(8, 35) : between(2, 5) }];
                if (extras.length && rand() < (business ? 0.6 : 0.25))
                    lines.push({ p: pick(extras), q: business ? between(2, 8) : 1 });
                const total = lines.reduce((n, l) => n + l.q * Number(l.p.unitPrice), 0);
                // The customer app takes a growing share of orders over the period.
                const r = rand();
                const channel = business && r < 0.35 ? "corporate"
                    : r < 0.12 + progress * 0.25 ? "app"
                        : r < 0.55 ? "whatsapp"
                            : r < 0.75 ? "recurring"
                                : r < 0.9 ? "call_centre" : "manual";
                const outcome = rand();
                const status = outcome < 0.02 ? "cancelled" : outcome < 0.07 ? "failed" : "delivered";
                const slot = pick(SLOTS);
                const slotStart = Number(slot.split("-")[0]);
                const late = rand() < 0.12;
                const deliveredAt = status === "delivered" ? at(day, slotStart + (late ? 2 : 0), between(5, 110)) : null;
                seq += 1;
                const [o] = await tx.insert(s.orders).values({
                    tenantId: tid, orderNumber: `WOS-${String(seq).padStart(6, "0")}`, customerId: c.id, channel, status,
                    deliveryDate: day, slot, totalAmount: total.toFixed(2), deliveredAt,
                    statusReason: status === "cancelled" ? "Customer cancelled" : null, createdAt: at(addDays(day, -1), 18, between(0, 59)),
                }).returning();
                await tx.insert(s.orderItems).values(lines.map((l) => ({ tenantId: tid, orderId: o.id, productId: l.p.id, quantity: l.q, unitPrice: l.p.unitPrice, lineTotal: (l.q * Number(l.p.unitPrice)).toFixed(2) })));
                if (status === "delivered") {
                    const moves = lines.filter((l) => l.p.isReturnable).flatMap((l) => {
                        const back = Math.max(0, l.q - (rand() < 0.15 ? 1 : 0));
                        return [
                            { tenantId: tid, customerId: c.id, productId: l.p.id, orderId: o.id, type: "delivered_full", quantity: l.q, occurredAt: deliveredAt },
                            ...(back ? [{ tenantId: tid, customerId: c.id, productId: l.p.id, orderId: o.id, type: "collected_empty", quantity: -back, occurredAt: deliveredAt }] : []),
                        ];
                    });
                    if (moves.length)
                        await tx.insert(s.bottleMovements).values(moves);
                }
                if (status === "failed") {
                    await tx.insert(s.deliveryProofs).values({ tenantId: tid, orderId: o.id, outcome: "failed", failureReason: pick(REASONS), idempotencyKey: `history-${o.id}`, capturedAt: at(day, slotStart, between(0, 90)) });
                }
                day = addDays(day, every + (rand() < 0.3 ? between(-1, 2) : 0));
            }
        }
        await tx.update(s.tenants).set({ orderSeq: seq }).where(sql `${s.tenants.id} = ${tid}`);
        console.log(`Added ${seq - tenant.orderSeq} past orders to ${slug}`);
    });
}
const pool = createPool(url, 1);
const db = createDb(pool);
await seedHistory(db, "saraab", 34, 9, 7);
await seedHistory(db, "nahr", 8, 2, 3);
await pool.end();
//# sourceMappingURL=seed-history.js.map