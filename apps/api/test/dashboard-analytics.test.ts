import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, uaeToday } from "../src/common/dates.js";
import { createApp, login } from "./helpers.js";

let app: INestApplication;
let boss: string;
let driver: string;
let nahrBoss: string;
let gallonId: string;
let customerId: string;

const http = () => request(app.getHttpServer());
const as = (token: string) => ({ authorization: `Bearer ${token}` });
const today = uaeToday();
let n = 0;
const key = () => `dash-${Date.now()}-${++n}`;

beforeAll(async () => {
  app = await createApp();
  boss = await login(app, "saraab");
  driver = await login(app, "saraab", "driver@saraab.test");
  nahrBoss = await login(app, "nahr");
  const products = await http().get("/v1/products").set(as(boss));
  gallonId = products.body.find((p: { sku: string }) => p.sku === "BTL-19L").id;
  const cs = await http().get("/v1/customers?search=Rahul").set(as(boss));
  customerId = cs.body.items[0].id;
});
afterAll(() => app.close());

const analytics = async (token = boss, days = 7) => (await http().get(`/v1/dashboard/analytics?days=${days}`).set(as(token)).expect(200)).body;

async function order(qty: number, channel = "app") {
  const res = await http()
    .post("/v1/orders")
    .set(as(boss))
    .send({ customerId, channel, deliveryDate: today, slot: "8-10", items: [{ productId: gallonId, quantity: qty }] })
    .expect(201);
  return res.body as { id: string; totalAmount: string };
}

describe("dashboard analytics", () => {
  it("covers the chosen period day by day, with the period before it for comparison", async () => {
    const a = await analytics(boss, 7);
    expect(a.range).toMatchObject({ to: today, from: addDays(today, -6), days: 7, previousTo: addDays(today, -7), previousFrom: addDays(today, -13) });
    expect(a.daily).toHaveLength(7);
    expect(a.daily[0].date).toBe(addDays(today, -6));
    expect(a.daily[6].date).toBe(today);
    expect((await analytics(boss, 30)).daily).toHaveLength(30);
  });

  it("counts delivered value, failures, channels and products", async () => {
    const before = await analytics();
    const ok = await order(4, "app");
    const bad = await order(2, "app");
    await http().post(`/v1/orders/${ok.id}/deliver`).set(as(boss)).send({ idempotencyKey: key(), lines: [{ productId: gallonId, deliveredFull: 4, collectedEmpty: 3 }] }).expect(200);
    await http().post(`/v1/orders/${bad.id}/status`).set(as(boss)).send({ status: "scheduled" }).expect(200);
    await http().post(`/v1/orders/${bad.id}/fail`).set(as(boss)).send({ idempotencyKey: key(), reason: "wrong_address" }).expect(200);

    const after = await analytics();
    expect(Number(after.current.revenue) - Number(before.current.revenue)).toBeCloseTo(Number(ok.totalAmount));
    expect(after.current.delivered - before.current.delivered).toBe(1);
    expect(after.current.failed - before.current.failed).toBe(1);
    expect(after.current.units - before.current.units).toBe(4);
    expect(after.current.collectedEmpty - before.current.collectedEmpty).toBe(3);
    const day = (x: typeof after) => x.daily.find((d: { date: string }) => d.date === today);
    expect(day(after).delivered - day(before).delivered).toBe(1);
    const appOrders = (x: typeof after) => x.channels.find((c: { channel: string }) => c.channel === "app")?.orders ?? 0;
    expect(appOrders(after) - appOrders(before)).toBe(2);
    const reason = (x: typeof after) => x.failureReasons.find((r: { reason: string }) => r.reason === "wrong_address")?.n ?? 0;
    expect(reason(after) - reason(before)).toBe(1);
    expect(after.products.some((p: { id: string; units: number }) => p.id === gallonId && p.units > 0)).toBe(true);
    expect(after.topCustomers.length).toBeGreaterThan(0);
    expect(after.standing.bottlesOut).toBeGreaterThan(0);
  });

  it("keeps each company's numbers to itself", async () => {
    const before = await analytics(nahrBoss);
    const ok = await order(1);
    await http().post(`/v1/orders/${ok.id}/deliver`).set(as(boss)).send({ idempotencyKey: key(), lines: [{ productId: gallonId, deliveredFull: 1, collectedEmpty: 0 }] }).expect(200);
    const after = await analytics(nahrBoss);
    expect(after.current.revenue).toBe(before.current.revenue);
    expect(after.current.delivered).toBe(before.current.delivered);
  });

  it("is for office roles only and accepts only the offered periods", async () => {
    await http().get("/v1/dashboard/analytics?days=7").set(as(driver)).expect(403);
    await http().get("/v1/dashboard/analytics?days=12").set(as(boss)).expect(400);
  });
});
