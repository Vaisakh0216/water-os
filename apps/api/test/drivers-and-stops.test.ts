import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, login } from "./helpers.js";

let app: INestApplication;
let boss: string;
let dispatcher: string;
let driver: string;
let otherBoss: string;
let gallonId: string;
let smallId: string;
let vanId: string;

const http = () => request(app.getHttpServer());
const as = (token: string) => ({ authorization: `Bearer ${token}` });
const stamp = Date.now();
const daysAhead = (n: number) => {
  const d = new Date(Date.now() + n * 86400000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};

beforeAll(async () => {
  app = await createApp();
  boss = await login(app, "saraab");
  dispatcher = await login(app, "saraab", "dispatch@saraab.test");
  driver = await login(app, "saraab", "driver@saraab.test");
  otherBoss = await login(app, "nahr");
  const products = await http().get("/v1/products").set(as(boss));
  gallonId = products.body.find((p: { sku: string }) => p.sku === "BTL-19L").id;
  smallId = products.body.find((p: { sku: string; active: boolean }) => p.sku !== "BTL-19L" && p.active).id;
  const vans = await http().get("/v1/vehicles").set(as(boss)).expect(200);
  vanId = vans.body.find((v: { code: string }) => v.code === "V-102").id;
});
afterAll(() => app.close());

// Names start with Z so the seeded driver stays first in the list other tests read.
async function newDriver(label: string) {
  const res = await http()
    .post("/v1/drivers")
    .set(as(boss))
    .send({ name: `Zz ${label}`, email: `zz-${label}-${stamp}@saraab.test`, phone: "+971 50 123 4567", password: "first-pass-123" })
    .expect(201);
  return res.body as { id: string; email: string };
}

async function customerId(search: string) {
  const cs = await http().get(`/v1/customers?search=${encodeURIComponent(search)}`).set(as(boss)).expect(200);
  return cs.body.items[0].id as string;
}

describe("drivers", () => {
  it("adds a driver who can then sign in", async () => {
    const d = await newDriver("new");
    const res = await http().post("/v1/auth/login").send({ tenant: "saraab", email: d.email, password: "first-pass-123" }).expect(200);
    expect(res.body.accessToken).toBeTruthy();
    const list = await http().get("/v1/drivers").set(as(dispatcher)).expect(200);
    const row = list.body.find((x: { id: string }) => x.id === d.id);
    expect(row.phone).toBe("+971 50 123 4567");
  });

  it("refuses a duplicate email and a bad phone", async () => {
    const d = await newDriver("dup");
    await http().post("/v1/drivers").set(as(boss)).send({ name: "Copy", email: d.email.toUpperCase(), password: "another-pass-1" }).expect(409);
    await http().post("/v1/drivers").set(as(boss)).send({ name: "Bad", email: `bad-${stamp}@saraab.test`, phone: "call me", password: "another-pass-1" }).expect(400);
  });

  it("only lets managers add, edit or reset drivers", async () => {
    const d = await newDriver("roles");
    await http().post("/v1/drivers").set(as(dispatcher)).send({ name: "X", email: `x-${stamp}@saraab.test`, password: "another-pass-1" }).expect(403);
    await http().patch(`/v1/drivers/${d.id}`).set(as(dispatcher)).send({ name: "X" }).expect(403);
    await http().get("/v1/drivers").set(as(driver)).expect(403);
  });

  it("edits details and resets the password", async () => {
    const d = await newDriver("edit");
    await http().patch(`/v1/drivers/${d.id}`).set(as(boss)).send({ name: "Zz Edited", phone: "" }).expect(200);
    await http().post(`/v1/drivers/${d.id}/password`).set(as(boss)).send({ password: "brand-new-pass-9" }).expect(204);
    await http().post("/v1/auth/login").send({ tenant: "saraab", email: d.email, password: "first-pass-123" }).expect(401);
    await http().post("/v1/auth/login").send({ tenant: "saraab", email: d.email, password: "brand-new-pass-9" }).expect(200);
    const all = await http().get("/v1/drivers?status=all").set(as(boss)).expect(200);
    const row = all.body.find((x: { id: string }) => x.id === d.id);
    expect(row).toMatchObject({ name: "Zz Edited", phone: null, active: true, routes30: 0 });
  });

  it("won't deactivate a driver with routes still to drive, then hides them once inactive", async () => {
    const d = await newDriver("busy");
    const route = await http().post("/v1/routes").set(as(boss)).send({ routeDate: daysAhead(20), code: `ZZ-${stamp % 100000}`, vehicleId: vanId, driverId: d.id }).expect(201);
    await http().patch(`/v1/drivers/${d.id}`).set(as(boss)).send({ active: false }).expect(409);

    const idle = await newDriver("idle");
    await http().patch(`/v1/drivers/${idle.id}`).set(as(boss)).send({ active: false }).expect(200);
    await http().post("/v1/auth/login").send({ tenant: "saraab", email: idle.email, password: "first-pass-123" }).expect(401);
    const active = await http().get("/v1/drivers").set(as(boss)).expect(200);
    expect(active.body.some((x: { id: string }) => x.id === idle.id)).toBe(false);
    const all = await http().get("/v1/drivers?status=all").set(as(boss)).expect(200);
    expect(all.body.find((x: { id: string }) => x.id === d.id).openRoutes).toBe(1);
    expect(route.body.id).toBeTruthy();
  });

  it("keeps drivers inside their company", async () => {
    const d = await newDriver("tenant");
    await http().patch(`/v1/drivers/${d.id}`).set(as(otherBoss)).send({ name: "Stolen" }).expect(404);
    await http().post(`/v1/drivers/${d.id}/password`).set(as(otherBoss)).send({ password: "stolen-pass-123" }).expect(404);
    const theirs = await http().get("/v1/drivers?status=all").set(as(otherBoss)).expect(200);
    expect(theirs.body.some((x: { id: string }) => x.id === d.id)).toBe(false);
  });
});

describe("route stops", () => {
  let routeId: string;
  let routeDate: string;
  let rahul: string;

  const board = async () => {
    const res = await http().get(`/v1/routes?date=${routeDate}`).set(as(boss)).expect(200);
    return res.body.routes.find((r: { id: string }) => r.id === routeId) as {
      status: string;
      stops: { orderId: string; sequence: number; quantity: number; status: string; slot: string | null }[];
    };
  };

  beforeAll(async () => {
    const d = await newDriver("stops");
    routeDate = daysAhead(21);
    const route = await http().post("/v1/routes").set(as(boss)).send({ routeDate, code: `ZS-${stamp % 100000}`, vehicleId: vanId, driverId: d.id }).expect(201);
    routeId = route.body.id;
    rahul = await customerId("Rahul");
  });

  it("adds new stops for the route's day, at the end or at a position", async () => {
    const a = await http().post(`/v1/routes/${routeId}/stops`).set(as(dispatcher)).send({ customerId: rahul, slot: "Morning", items: [{ productId: gallonId, quantity: 4 }] }).expect(201);
    const b = await http().post(`/v1/routes/${routeId}/stops`).set(as(dispatcher)).send({ customerId: await customerId("Khalid"), items: [{ productId: gallonId, quantity: 2 }] }).expect(201);
    const c = await http().post(`/v1/routes/${routeId}/stops`).set(as(dispatcher)).send({ customerId: await customerId("Fatima"), items: [{ productId: gallonId, quantity: 1 }], position: 1 }).expect(201);
    expect(a.body.orderNumber).toMatch(/^WOS-/);
    const r = await board();
    expect(r.stops.map((s) => s.orderId)).toEqual([c.body.orderId, a.body.orderId, b.body.orderId]);
    expect(r.stops.map((s) => s.sequence)).toEqual([1, 2, 3]);
    expect(r.stops.every((s) => s.status === "scheduled")).toBe(true);
    const order = await http().get(`/v1/orders/${a.body.orderId}`).set(as(boss)).expect(200);
    expect(order.body.deliveryDate).toBe(routeDate);
  });

  it("checks van capacity and who may add stops", async () => {
    await http().post(`/v1/routes/${routeId}/stops`).set(as(boss)).send({ customerId: rahul, items: [{ productId: gallonId, quantity: 500 }] }).expect(422);
    await http().post(`/v1/routes/${routeId}/stops`).set(as(driver)).send({ customerId: rahul, items: [{ productId: gallonId, quantity: 1 }] }).expect(403);
    await http().post(`/v1/routes/${routeId}/stops`).set(as(otherBoss)).send({ customerId: rahul, items: [{ productId: gallonId, quantity: 1 }] }).expect(404);
    // The refused stop left no order behind.
    const r = await board();
    expect(r.stops.length).toBe(3);
  });

  it("edits a stop's items, slot, note and place", async () => {
    const before = await board();
    const target = before.stops[2]!;
    await http()
      .patch(`/v1/routes/${routeId}/stops/${target.orderId}`)
      .set(as(dispatcher))
      .send({ items: [{ productId: gallonId, quantity: 3 }, { productId: smallId, quantity: 2 }], slot: "Evening", notes: "Gate code 1122", position: 1 })
      .expect(200);
    const after = await board();
    expect(after.stops[0]).toMatchObject({ orderId: target.orderId, quantity: 5, slot: "Evening", sequence: 1 });
    const order = await http().get(`/v1/orders/${target.orderId}`).set(as(boss)).expect(200);
    expect(order.body.notes).toBe("Gate code 1122");
    expect(order.body.items.length).toBe(2);
    expect(Number(order.body.totalAmount)).toBeGreaterThan(0);

    await http().patch(`/v1/routes/${routeId}/stops/${target.orderId}`).set(as(boss)).send({ slot: "" }).expect(200);
    expect((await board()).stops[0]!.slot).toBeNull();
    await http().patch(`/v1/routes/${routeId}/stops/${target.orderId}`).set(as(boss)).send({}).expect(400);
    await http().patch(`/v1/routes/${routeId}/stops/${target.orderId}`).set(as(boss)).send({ items: [{ productId: gallonId, quantity: 400 }] }).expect(422);
  });

  it("deletes a stop by cancelling its order", async () => {
    const before = await board();
    const gone = before.stops[1]!;
    await http().post(`/v1/routes/${routeId}/stops/${gone.orderId}/cancel`).set(as(dispatcher)).send({ reason: "Customer called to cancel" }).expect(200);
    const after = await board();
    expect(after.stops.map((s) => s.sequence)).toEqual([1, 2]);
    expect(after.stops.some((s) => s.orderId === gone.orderId)).toBe(false);
    const order = await http().get(`/v1/orders/${gone.orderId}`).set(as(boss)).expect(200);
    expect(order.body.status).toBe("cancelled");
    await http().post(`/v1/routes/${routeId}/stops/${gone.orderId}/cancel`).set(as(boss)).send({ reason: "again" }).expect(404);
    await http().post(`/v1/routes/${routeId}/stops/${after.stops[0]!.orderId}/cancel`).set(as(boss)).send({}).expect(400);
  });

  it("on a started route, sends the new stop out for delivery and blocks edits to finished stops", async () => {
    await http().post(`/v1/routes/${routeId}/start`).set(as(boss)).expect(200);
    const added = await http().post(`/v1/routes/${routeId}/stops`).set(as(boss)).send({ customerId: rahul, items: [{ productId: gallonId, quantity: 1 }] }).expect(201);
    const r = await board();
    expect(r.stops.find((s) => s.orderId === added.body.orderId)!.status).toBe("out_for_delivery");

    const first = r.stops[0]!;
    await http().post(`/v1/orders/${first.orderId}/fail`).set(as(boss)).send({ idempotencyKey: `stop-fail-${stamp}`, reason: "customer_absent" }).expect(200);
    await http().patch(`/v1/routes/${routeId}/stops/${first.orderId}`).set(as(boss)).send({ slot: "Late" }).expect(409);
  });
});
