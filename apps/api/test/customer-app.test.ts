import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { addDays, uaeToday, weekdayOf } from "../src/common/dates.js";
import { DevLogSender, MESSAGE_SENDER } from "../src/messaging/messages.js";
import { createApp, login } from "./helpers.js";

let app: INestApplication;
let boss: string;
let sender: DevLogSender;
let gallonId: string;
const http = () => request(app.getHttpServer());
const as = (token: string) => ({ authorization: `Bearer ${token}` });
const today = uaeToday();
const tomorrow = addDays(today, 1);

// Seeded phones: customer i has +971 50 555 100i. Rahul is 3, Fatima is 0.
const RAHUL = "050 555 1003";
const FATIMA = "+971505551000";

async function signIn(phone: string) {
  const req = await http().post("/v1/customer-auth/request-code").send({ tenant: "saraab", phone }).expect(200);
  expect(req.body.devCode).toMatch(/^\d{6}$/);
  const res = await http().post("/v1/customer-auth/verify").send({ tenant: "saraab", phone, code: req.body.devCode }).expect(200);
  return res.body.accessToken as string;
}

beforeAll(async () => {
  app = await createApp();
  boss = await login(app, "saraab");
  sender = app.get(MESSAGE_SENDER);
  const products = await http().get("/v1/products").set(as(boss));
  gallonId = products.body.find((p: { sku: string }) => p.sku === "BTL-19L").id;
});
afterAll(() => app.close());

describe("customer sign-in", () => {
  it("answers the same for a phone that isn't a customer", async () => {
    const res = await http().post("/v1/customer-auth/request-code").send({ tenant: "saraab", phone: "+971 50 999 9999" }).expect(200);
    expect(res.body).toEqual({ sent: true });
  });

  it("sends a code on WhatsApp and accepts any phone format", async () => {
    const res = await http().post("/v1/customer-auth/request-code").send({ tenant: "saraab", phone: "00971 50 555 1003" }).expect(200);
    const msg = sender.sent.at(-1)!;
    expect(msg).toMatchObject({ channel: "whatsapp", to: "971505551003", template: "login_code" });
    expect(msg.body).toContain(res.body.devCode);
    await http().post("/v1/customer-auth/verify").send({ tenant: "saraab", phone: RAHUL, code: res.body.devCode }).expect(200);
    // A code works once.
    await http().post("/v1/customer-auth/verify").send({ tenant: "saraab", phone: RAHUL, code: res.body.devCode }).expect(401);
  });

  it("stops guessing after 5 wrong codes", async () => {
    const res = await http().post("/v1/customer-auth/request-code").send({ tenant: "saraab", phone: FATIMA }).expect(200);
    const wrong = res.body.devCode === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) await http().post("/v1/customer-auth/verify").send({ tenant: "saraab", phone: FATIMA, code: wrong }).expect(401);
    await http().post("/v1/customer-auth/verify").send({ tenant: "saraab", phone: FATIMA, code: res.body.devCode }).expect(401);
  });

  it("keeps customer and staff tokens apart", async () => {
    const rahul = await signIn(RAHUL);
    await http().get("/v1/orders").set(as(rahul)).expect(403);
    await http().get("/v1/customers").set(as(rahul)).expect(403);
    await http().get("/v1/auth/me").set(as(rahul)).expect(403);
    await http().get("/v1/me").set(as(boss)).expect(403);
  });
});

describe("customer app", () => {
  let rahul: string;
  let fatima: string;
  beforeAll(async () => {
    rahul = await signIn(RAHUL);
    fatima = await signIn(FATIMA);
  });

  it("shows the customer their bottles and upcoming deliveries", async () => {
    const res = await http().get("/v1/me").set(as(rahul)).expect(200);
    expect(res.body.customer.name).toBe("Rahul Menon");
    expect(res.body.bottles[0]).toMatchObject({ productId: gallonId });
    expect(res.body.bottles[0].held).toBeGreaterThan(0);
    const products = await http().get("/v1/me/products").set(as(rahul)).expect(200);
    expect(products.body.length).toBeGreaterThanOrEqual(2);
  });

  it("places an order for tomorrow or later, with its delivery code", async () => {
    await http().post("/v1/me/orders").set(as(rahul)).send({ deliveryDate: today, items: [{ productId: gallonId, quantity: 2 }] }).expect(422);
    await http().post("/v1/me/orders").set(as(rahul)).send({ deliveryDate: addDays(today, 40), items: [{ productId: gallonId, quantity: 2 }] }).expect(422);
    const res = await http().post("/v1/me/orders").set(as(rahul)).send({ deliveryDate: addDays(today, 5), slot: "10-12", items: [{ productId: gallonId, quantity: 2 }] }).expect(201);
    expect(res.body).toMatchObject({ channel: "app", status: "new", deliveryDate: addDays(today, 5), totalAmount: "24.00" });
    expect(res.body.deliveryOtp).toMatch(/^\d{4}$/);
    // Fatima can't see or cancel it.
    const hers = await http().get("/v1/me/orders").set(as(fatima)).expect(200);
    expect(hers.body.map((o: { id: string }) => o.id)).not.toContain(res.body.id);
    await http().post(`/v1/me/orders/${res.body.id}/cancel`).set(as(fatima)).expect(404);
    // The office sees it as an app order.
    const staff = await http().get(`/v1/orders/${res.body.id}`).set(as(boss)).expect(200);
    expect(staff.body.customer.name).toBe("Rahul Menon");
    await http().post(`/v1/me/orders/${res.body.id}/cancel`).set(as(rahul)).expect(200);
    await http().post(`/v1/me/orders/${res.body.id}/cancel`).set(as(rahul)).expect(409);
  });

  it("sets up a weekly delivery that creates tomorrow's order once", async () => {
    const plans = await http().post("/v1/me/plans").set(as(rahul)).send({ productId: gallonId, quantity: 3, everyWeeks: 1, weekday: weekdayOf(tomorrow), slot: "8-10" }).expect(201);
    expect(plans.body[0]).toMatchObject({ quantity: 3, everyWeeks: 1, nextDate: addDays(tomorrow, 7), active: true });
    const orders = await http().get("/v1/me/orders").set(as(rahul)).expect(200);
    const repeat = orders.body.filter((o: { channel: string; deliveryDate: string }) => o.channel === "recurring" && o.deliveryDate === tomorrow);
    expect(repeat).toHaveLength(1);
    const again = await http().post("/v1/recurring/run").set(as(boss)).expect(200);
    expect(again.body.created).toBe(0);
    const paused = await http().patch(`/v1/me/plans/${plans.body[0].id}`).set(as(rahul)).send({ active: false }).expect(200);
    expect(paused.body[0].active).toBe(false);
    const staff = await http().get(`/v1/customers/${(await http().get("/v1/me").set(as(rahul))).body.customer.id}`).set(as(boss)).expect(200);
    expect(staff.body.plans).toHaveLength(1);
  });

  it("sends the delivery code when the van sets off", async () => {
    const day = addDays(today, 6);
    const cs = await http().get("/v1/customers?search=Rahul").set(as(boss));
    const order = await http().post("/v1/orders").set(as(boss)).send({ customerId: cs.body.items[0].id, deliveryDate: day, items: [{ productId: gallonId, quantity: 1 }] }).expect(201);
    const vans = await http().get("/v1/vehicles").set(as(boss));
    const drivers = await http().get("/v1/drivers").set(as(boss));
    const route = await http().post("/v1/routes").set(as(boss)).send({ routeDate: day, code: "DXB-R60", vehicleId: vans.body.find((v: { code: string }) => v.code === "V-121").id, driverId: drivers.body[0].id }).expect(201);
    await http().post(`/v1/routes/${route.body.id}/orders`).set(as(boss)).send({ orderIds: [order.body.id] }).expect(200);
    await http().post(`/v1/routes/${route.body.id}/start`).set(as(boss)).expect(200);
    const msg = sender.sent.at(-1)!;
    expect(msg).toMatchObject({ to: "971505551003", template: "out_for_delivery" });
    expect(msg.body).toContain(order.body.deliveryOtp);
    const log = await http().get("/v1/messages").set(as(boss)).expect(200);
    expect(log.body[0]).toMatchObject({ template: "out_for_delivery", status: "sent", customer: "Rahul Menon" });
    const login = log.body.find((m: { template: string }) => m.template === "login_code");
    expect(login.body).toContain("••••••");
  });
});
