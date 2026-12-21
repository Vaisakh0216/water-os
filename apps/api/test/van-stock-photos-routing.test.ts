import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, login } from "./helpers.js";

let app: INestApplication;
let boss: string;
let driver: string;
let otherDriver: string;
let gallonId: string;
let cartonId: string;

const http = () => request(app.getHttpServer());
const as = (token: string) => ({ authorization: `Bearer ${token}` });
let n = 0;
const key = () => `vsp-key-${Date.now()}-${++n}`;
const ymd = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const day = ymd(new Date(Date.now() + 2 * 86400000));
// Smallest bytes that look like a JPEG to the server.
const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01, 0xff, 0xd9]);

beforeAll(async () => {
  app = await createApp();
  boss = await login(app, "saraab");
  driver = await login(app, "saraab", "driver@saraab.test");
  otherDriver = await login(app, "nahr", "driver@nahr.test");
  const products = await http().get("/v1/products").set(as(boss));
  gallonId = products.body.find((p: { sku: string }) => p.sku === "BTL-19L").id;
  cartonId = products.body.find((p: { sku: string }) => p.sku === "CTN-1.5Lx12").id;
});
afterAll(() => app.close());

async function customerId(search: string) {
  const cs = await http().get(`/v1/customers?search=${encodeURIComponent(search)}`).set(as(boss));
  return cs.body.items[0].id as string;
}

async function order(customer: string, qty: number, slot?: string) {
  const res = await http()
    .post("/v1/orders")
    .set(as(boss))
    .send({ customerId: customer, deliveryDate: day, slot, items: [{ productId: gallonId, quantity: qty }] })
    .expect(201);
  return res.body as { id: string };
}

describe("van stock, delivery photos and route planning", () => {
  let routeId: string;
  let tc: { id: string };
  let jlt: { id: string };
  let barsha: { id: string };
  let nowhere: { id: string };
  let nowhereCustomer: string;

  beforeAll(async () => {
    const vans = await http().get("/v1/vehicles").set(as(boss)).expect(200);
    const van = vans.body.find((v: { code: string }) => v.code === "V-111");
    const drivers = await http().get("/v1/drivers").set(as(boss)).expect(200);
    const created = await http().post("/v1/routes").set(as(boss)).send({ routeDate: day, code: "DXB-R07", vehicleId: van.id, driverId: drivers.body[0].id }).expect(201);
    routeId = created.body.id;
    // A new customer with no map location yet.
    const c = await http().post("/v1/customers").set(as(boss)).send({ name: "Test Villa No Pin", phone: "+971 50 000 0001", address: "Somewhere, Dubai" }).expect(201);
    nowhereCustomer = c.body.id;
    expect(c.body.latitude).toBeNull();
    // Given in a zig-zag order: Trade Centre, JLT, Barsha.
    tc = await order(await customerId("Emirates Business"), 2);
    nowhere = await order(nowhereCustomer, 1);
    jlt = await order(await customerId("Rahul"), 4);
    barsha = await order(await customerId("Fatima"), 3);
    await http().post(`/v1/routes/${routeId}/orders`).set(as(boss)).send({ orderIds: [tc.id, nowhere.id, jlt.id, barsha.id] }).expect(200);
  });

  it("rejects half a location on a customer", async () => {
    await http().patch(`/v1/customers/${nowhereCustomer}`).set(as(boss)).send({ latitude: 25.1 }).expect(422);
  });

  it("reorders stops for a shorter drive and puts unknown locations last", async () => {
    const res = await http().post(`/v1/routes/${routeId}/optimise`).set(as(boss)).expect(200);
    expect(res.body.afterKm).toBeLessThanOrEqual(res.body.beforeKm);
    expect(res.body.missingLocation).toBe(1);
    expect(res.body.orderIds.at(-1)).toBe(nowhere.id);
    const board = await http().get(`/v1/routes?date=${day}`).set(as(boss));
    const route = board.body.routes.find((r: { id: string }) => r.id === routeId);
    expect(route.stops.map((s: { orderId: string }) => s.orderId)).toEqual(res.body.orderIds);
    expect(route.km).toBe(res.body.afterKm);
    expect(route.missingLocation).toBe(1);
    await http().post(`/v1/routes/${routeId}/optimise`).set(as(driver)).expect(403);
  });

  it("loads the van within its capacity", async () => {
    await http().post(`/v1/routes/${routeId}/load`).set(as(boss)).send({ lines: [{ productId: gallonId, full: 999 }] }).expect(422);
    await http().post(`/v1/routes/${routeId}/load`).set(as(driver)).send({ lines: [{ productId: gallonId, full: 5 }] }).expect(403);
    await http().post(`/v1/routes/${routeId}/load`).set(as(boss)).send({ lines: [{ productId: gallonId, full: 12 }, { productId: cartonId, full: 4 }] }).expect(200);
    await http().post(`/v1/routes/${routeId}/load`).set(as(boss)).send({ lines: [{ productId: gallonId, full: 3 }], note: "Top-up" }).expect(200);
    const res = await http().get(`/v1/routes/${routeId}/stock`).set(as(boss)).expect(200);
    const gallon = res.body.lines.find((l: { productId: string }) => l.productId === gallonId);
    expect(gallon).toMatchObject({ ordered: 10, loaded: 15, delivered: 0, expectedFull: 15, expectedEmpty: 0 });
    expect(res.body.onVan).toBe(19);
    expect(res.body.loads).toHaveLength(3);
    expect(res.body.reconciled).toBeNull();
  });

  it("takes delivered bottles off the van and puts empties on it", async () => {
    await http().post(`/v1/routes/${routeId}/start`).set(as(driver)).expect(200);
    await http()
      .post(`/v1/orders/${jlt.id}/deliver`)
      .set(as(driver))
      .send({ idempotencyKey: key(), lines: [{ productId: gallonId, deliveredFull: 4, collectedEmpty: 3 }] })
      .expect(200);
    const res = await http().get(`/v1/routes/${routeId}/stock`).set(as(boss)).expect(200);
    expect(res.body.lines.find((l: { productId: string }) => l.productId === gallonId)).toMatchObject({ delivered: 4, collected: 3, expectedFull: 11, expectedEmpty: 3 });
    const mine = await http().get(`/v1/driver/routes?date=${day}`).set(as(driver)).expect(200);
    const route = mine.body.routes.find((r: { id: string }) => r.id === routeId);
    expect(route.stock.find((l: { productId: string }) => l.productId === gallonId)).toMatchObject({ loaded: 15, onVanFull: 11, onVanEmpty: 3 });
  });

  it("learns a customer's location from a precise GPS fix at the door", async () => {
    await http()
      .post(`/v1/orders/${nowhere.id}/deliver`)
      .set(as(driver))
      .send({ idempotencyKey: key(), lines: [{ productId: gallonId, deliveredFull: 1, collectedEmpty: 0 }], proof: { latitude: 25.2, longitude: 55.27, accuracyM: 12 } })
      .expect(200);
    const c = await http().get(`/v1/customers/${nowhereCustomer}`).set(as(boss)).expect(200);
    expect(c.body).toMatchObject({ latitude: 25.2, longitude: 55.27 });
  });

  it("stores delivery photos once, for the driver's own stops only", async () => {
    const k = key();
    const up = await http().post(`/v1/orders/${jlt.id}/photos`).set(as(driver)).field("idempotencyKey", k).field("takenAt", new Date().toISOString()).attach("photo", jpeg, "door.jpg").expect(200);
    const again = await http().post(`/v1/orders/${jlt.id}/photos`).set(as(driver)).field("idempotencyKey", k).attach("photo", jpeg, "door.jpg").expect(200);
    expect(again.body.id).toBe(up.body.id);
    await http().post(`/v1/orders/${jlt.id}/photos`).set(as(driver)).field("idempotencyKey", key()).attach("photo", Buffer.from("not an image"), "x.jpg").expect(422);
    await http().post(`/v1/orders/${jlt.id}/photos`).set(as(driver)).field("idempotencyKey", key()).expect(422);
    await http().post(`/v1/orders/${jlt.id}/photos`).set(as(otherDriver)).field("idempotencyKey", key()).attach("photo", jpeg, "door.jpg").expect(404);

    const o = await http().get(`/v1/orders/${jlt.id}`).set(as(boss)).expect(200);
    expect(o.body.photos).toHaveLength(1);
    expect(o.body.photos[0]).toMatchObject({ id: up.body.id, contentType: "image/jpeg", sizeBytes: jpeg.length });
    const img = await http().get(`/v1/orders/${jlt.id}/photos/${up.body.id}`).set(as(boss)).buffer(true).expect(200);
    expect(img.headers["content-type"]).toBe("image/jpeg");
    expect(Buffer.compare(img.body as Buffer, jpeg)).toBe(0);
    await http().get(`/v1/orders/${jlt.id}/photos/${up.body.id}`).set(as(driver)).expect(403);
  });

  it("counts the van once at the end of the day and shows any shortage", async () => {
    await http().post(`/v1/routes/${routeId}/reconcile`).set(as(boss)).send({ lines: [{ productId: gallonId, countedFull: 7, countedEmpty: 3 }] }).expect(409);
    await http().post(`/v1/orders/${barsha.id}/deliver`).set(as(driver)).send({ idempotencyKey: key(), lines: [{ productId: gallonId, deliveredFull: 3, collectedEmpty: 2 }] }).expect(200);
    await http().post(`/v1/orders/${tc.id}/fail`).set(as(driver)).send({ idempotencyKey: key(), reason: "customer_absent" }).expect(200);
    await http().post(`/v1/routes/${routeId}/complete`).set(as(driver)).expect(200);
    // A photo that syncs just after the route is finished is still accepted.
    await http().post(`/v1/orders/${tc.id}/photos`).set(as(driver)).field("idempotencyKey", key()).attach("photo", jpeg, "door.jpg").expect(200);

    // Van should hold 15 - 4 - 1 - 3 = 7 full bottles, 4 cartons, 5 empties.
    await http().post(`/v1/routes/${routeId}/reconcile`).set(as(boss)).send({ lines: [{ productId: gallonId, countedFull: 6, countedEmpty: 5 }] }).expect(422);
    await http()
      .post(`/v1/routes/${routeId}/reconcile`)
      .set(as(boss))
      .send({ lines: [{ productId: gallonId, countedFull: 6, countedEmpty: 4 }, { productId: cartonId, countedFull: 4, countedEmpty: 0 }], note: "One full bottle missing" })
      .expect(200);
    const res = await http().get(`/v1/routes/${routeId}/stock`).set(as(boss)).expect(200);
    expect(res.body.lines.find((l: { productId: string }) => l.productId === gallonId)).toMatchObject({
      expectedFull: 7, expectedEmpty: 5, countedFull: 6, countedEmpty: 4, varianceFull: -1, varianceEmpty: -1, shortageValue: "32.00",
    });
    expect(res.body.lines.find((l: { productId: string }) => l.productId === cartonId)).toMatchObject({ varianceFull: 0 });
    expect(res.body.reconciled).toMatchObject({ note: "One full bottle missing", shortageValue: "32.00" });

    await http().post(`/v1/routes/${routeId}/reconcile`).set(as(boss)).send({ lines: [{ productId: gallonId, countedFull: 7, countedEmpty: 5 }] }).expect(409);
    await http().post(`/v1/routes/${routeId}/load`).set(as(boss)).send({ lines: [{ productId: gallonId, full: 1 }] }).expect(409);
  });
});
