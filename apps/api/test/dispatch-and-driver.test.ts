import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, login } from "./helpers.js";

let app: INestApplication;
let boss: string;
let driver: string;
let otherDriver: string;
let date: string;
let gallonId: string;
let vanId: string;
let driverId: string;

const http = () => request(app.getHttpServer());
const as = (token: string) => ({ authorization: `Bearer ${token}` });
let n = 0;
const key = () => `test-key-${Date.now()}-${++n}`;

beforeAll(async () => {
  app = await createApp();
  boss = await login(app, "saraab");
  driver = await login(app, "saraab", "driver@saraab.test");
  otherDriver = await login(app, "nahr", "driver@nahr.test");
  const d = new Date();
  date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate() + 0).padStart(2, "0")}`;
  const products = await http().get("/v1/products").set(as(boss));
  gallonId = products.body.find((p: { sku: string }) => p.sku === "BTL-19L").id;
  const vans = await http().get("/v1/vehicles").set(as(boss)).expect(200);
  vanId = vans.body.find((v: { code: string }) => v.code === "V-102").id;
  const drivers = await http().get("/v1/drivers").set(as(boss)).expect(200);
  driverId = drivers.body[0].id;
});
afterAll(() => app.close());

async function order(customerSearch: string, qty: number, onDate = date) {
  const cs = await http().get(`/v1/customers?search=${encodeURIComponent(customerSearch)}`).set(as(boss));
  const res = await http()
    .post("/v1/orders")
    .set(as(boss))
    .send({ customerId: cs.body.items[0].id, deliveryDate: onDate, items: [{ productId: gallonId, quantity: qty }] })
    .expect(201);
  return res.body;
}

describe("dispatch board", () => {
  it("shows the seeded route and unassigned orders for the day", async () => {
    const res = await http().get(`/v1/routes?date=${date}`).set(as(boss)).expect(200);
    expect(res.body.routes.length).toBeGreaterThanOrEqual(1);
    expect(res.body.routes[0].stops.length).toBe(3);
    expect(Array.isArray(res.body.unassigned)).toBe(true);
  });

  it("is not available to drivers", async () => {
    await http().get(`/v1/routes?date=${date}`).set(as(driver)).expect(403);
  });

  it("refuses a second route for the same driver on the same day", async () => {
    await http().post("/v1/routes").set(as(boss)).send({ routeDate: date, code: "DXB-R99", vehicleId: vanId, driverId }).expect(409);
  });
});

describe("route lifecycle", () => {
  let routeId: string;
  let orderA: { id: string; deliveryOtp: string };
  let orderB: { id: string };
  const tomorrow = (() => {
    const d = new Date(Date.now() + 86400000);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  })();

  beforeAll(async () => {
    const created = await http().post("/v1/routes").set(as(boss)).send({ routeDate: tomorrow, code: "DXB-R02", vehicleId: vanId, driverId }).expect(201);
    routeId = created.body.id;
    orderA = await order("Rahul", 5, tomorrow);
    orderB = await order("Khalid", 3, tomorrow);
  });

  it("assigns orders, checks the date and van capacity", async () => {
    const today = await order("Fatima", 1);
    await http().post(`/v1/routes/${routeId}/orders`).set(as(boss)).send({ orderIds: [today.id] }).expect(422);
    const big = await order("Emirates Business", 500, tomorrow);
    const res = await http().post(`/v1/routes/${routeId}/orders`).set(as(boss)).send({ orderIds: [big.id] }).expect(422);
    expect(res.body.message).toMatch(/capacity/);
    await http().post(`/v1/routes/${routeId}/orders`).set(as(boss)).send({ orderIds: [orderA.id, orderB.id] }).expect(200);
    await http().post(`/v1/routes/${routeId}/orders`).set(as(boss)).send({ orderIds: [orderA.id] }).expect(409);
  });

  it("reorders stops", async () => {
    await http().post(`/v1/routes/${routeId}/sequence`).set(as(boss)).send({ orderIds: [orderB.id, orderA.id] }).expect(200);
    const board = await http().get(`/v1/routes?date=${tomorrow}`).set(as(boss));
    const route = board.body.routes.find((r: { id: string }) => r.id === routeId);
    expect(route.stops.map((s: { orderId: string }) => s.orderId)).toEqual([orderB.id, orderA.id]);
    expect(route.load).toBe(8);
  });

  it("gives the driver their stops without delivery codes", async () => {
    const res = await http().get(`/v1/driver/routes?date=${tomorrow}`).set(as(driver)).expect(200);
    const route = res.body.routes.find((r: { id: string }) => r.id === routeId);
    expect(route.stops).toHaveLength(2);
    expect(JSON.stringify(res.body)).not.toContain("deliveryOtp");
    expect(route.stops[0].items[0]).toMatchObject({ productId: gallonId, isReturnable: true });
    const other = await http().get(`/v1/driver/routes?date=${tomorrow}`).set(as(otherDriver)).expect(200);
    expect(other.body.routes).toHaveLength(0);
  });

  it("makes the driver start the route before delivering", async () => {
    await http()
      .post(`/v1/orders/${orderA.id}/deliver`)
      .set(as(driver))
      .send({ idempotencyKey: key(), lines: [{ productId: gallonId, deliveredFull: 5, collectedEmpty: 0 }] })
      .expect(409);
    await http().post(`/v1/routes/${routeId}/start`).set(as(otherDriver)).expect(404);
    await http().post(`/v1/routes/${routeId}/start`).set(as(driver)).expect(200);
    const o = await http().get(`/v1/orders/${orderA.id}`).set(as(boss));
    expect(o.body.status).toBe("out_for_delivery");
  });

  it("checks the customer's delivery code and stores proof", async () => {
    const otp = (await http().get(`/v1/orders/${orderA.id}`).set(as(boss))).body.deliveryOtp as string;
    const wrong = otp === "0000" ? "1111" : "0000";
    await http()
      .post(`/v1/orders/${orderA.id}/deliver`)
      .set(as(driver))
      .send({ idempotencyKey: key(), lines: [{ productId: gallonId, deliveredFull: 5, collectedEmpty: 4 }], proof: { otp: wrong } })
      .expect(422);
    const res = await http()
      .post(`/v1/orders/${orderA.id}/deliver`)
      .set(as(driver))
      .send({
        idempotencyKey: key(),
        lines: [{ productId: gallonId, deliveredFull: 5, collectedEmpty: 4 }],
        proof: { otp, customerCodeScanned: true, recipientName: "Rahul", latitude: 25.0657, longitude: 55.1713, accuracyM: 8, capturedAt: new Date().toISOString() },
      })
      .expect(200);
    expect(res.body.status).toBe("delivered");
    expect(res.body.deliveryOtp).toBeUndefined();
    expect(res.body.proofs[0]).toMatchObject({ outcome: "delivered", otpVerified: true, customerCodeScanned: true, latitude: "25.065700" });
  });

  it("records a failed stop with a reason, once", async () => {
    const k = key();
    const body = { idempotencyKey: k, reason: "customer_absent", note: "No answer at door", proof: { latitude: 25.07, longitude: 55.17 } };
    const res = await http().post(`/v1/orders/${orderB.id}/fail`).set(as(driver)).send(body).expect(200);
    expect(res.body.status).toBe("failed");
    const again = await http().post(`/v1/orders/${orderB.id}/fail`).set(as(driver)).send(body).expect(200);
    expect(again.body.proofs).toHaveLength(1);
  });

  it("completes the route when no stops are open", async () => {
    await http().post(`/v1/routes/${routeId}/complete`).set(as(driver)).expect(200);
  });
});

describe("driver limits", () => {
  it("stops a driver delivering an order that is not on their route", async () => {
    const stray = await order("Fatima", 1);
    await http()
      .post(`/v1/orders/${stray.id}/deliver`)
      .set(as(driver))
      .send({ idempotencyKey: key(), lines: [{ productId: gallonId, deliveredFull: 1, collectedEmpty: 0 }] })
      .expect(403);
  });
});
