import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, login } from "./helpers.js";

let app: INestApplication;
let token: string;
let customerId: string;
let gallonId: string;
let cartonId: string;

const http = () => request(app.getHttpServer());
const auth = () => ({ authorization: `Bearer ${token}` });

beforeAll(async () => {
  app = await createApp();
  token = await login(app, "saraab");
  const customers = await http().get("/v1/customers?search=Fatima").set(auth());
  customerId = customers.body.items[0].id;
  const products = await http().get("/v1/products").set(auth());
  gallonId = products.body.find((p: { sku: string }) => p.sku === "BTL-19L").id;
  cartonId = products.body.find((p: { sku: string }) => p.sku === "CTN-1.5Lx12").id;
});
afterAll(() => app.close());

async function held() {
  const res = await http().get(`/v1/customers/${customerId}`).set(auth()).expect(200);
  return res.body.balances.find((b: { productId: string }) => b.productId === gallonId)?.held ?? 0;
}

async function newOrder(qty = 5) {
  const res = await http()
    .post("/v1/orders")
    .set(auth())
    .send({ customerId, channel: "whatsapp", deliveryDate: "2026-12-22", slot: "8-10", items: [{ productId: gallonId, quantity: qty }, { productId: cartonId, quantity: 1 }] })
    .expect(201);
  return res.body;
}

describe("orders and the bottle ledger", () => {
  it("prices an order from the product list and numbers it", async () => {
    const order = await newOrder(5);
    expect(order.orderNumber).toMatch(/^WOS-\d{6}$/);
    expect(order.totalAmount).toBe("75.00"); // 5 x 12.00 + 1 x 15.00
    expect(order.status).toBe("new");
  });

  it("records 5 full out and 4 empties back, once, even if the driver retries", async () => {
    const before = await held();
    const order = await newOrder(5);
    const body = {
      idempotencyKey: "drv-test-0001",
      lines: [{ productId: gallonId, deliveredFull: 5, collectedEmpty: 4 }, { productId: cartonId, deliveredFull: 1, collectedEmpty: 0 }],
    };
    const first = await http().post(`/v1/orders/${order.id}/deliver`).set(auth()).send(body).expect(200);
    expect(first.body.status).toBe("delivered");
    expect(first.body.movements).toHaveLength(2); // cartons are one-way, not in the ledger
    const deposit = first.body.movements.reduce((s: number, m: { depositAmount: string }) => s + Number(m.depositAmount), 0);
    expect(deposit).toBe(20); // net +1 bottle at AED 20

    const retry = await http().post(`/v1/orders/${order.id}/deliver`).set(auth()).send(body).expect(200);
    expect(retry.body.movements).toHaveLength(2);
    expect(await held()).toBe(before + 1);
  });

  it("refuses to collect more empties than the customer holds", async () => {
    const order = await newOrder(1);
    const res = await http()
      .post(`/v1/orders/${order.id}/deliver`)
      .set(auth())
      .send({ idempotencyKey: "drv-test-0002", lines: [{ productId: gallonId, deliveredFull: 1, collectedEmpty: 500 }] })
      .expect(422);
    expect(res.body.message).toMatch(/only holds/);
  });

  it("blocks invalid status changes", async () => {
    const order = await newOrder(1);
    await http().post(`/v1/orders/${order.id}/status`).set(auth()).send({ status: "cancelled" }).expect(200);
    await http().post(`/v1/orders/${order.id}/status`).set(auth()).send({ status: "scheduled" }).expect(409);
    await http()
      .post(`/v1/orders/${order.id}/deliver`)
      .set(auth())
      .send({ idempotencyKey: "drv-test-0003", lines: [{ productId: gallonId, deliveredFull: 1, collectedEmpty: 0 }] })
      .expect(409);
  });

  it("applies manager adjustments and writes them to the ledger", async () => {
    const before = await held();
    await http().post("/v1/bottles/adjustments").set(auth()).send({ customerId, productId: gallonId, type: "lost", quantity: 1, note: "Customer reported one bottle lost" }).expect(201);
    expect(await held()).toBe(before - 1);
    const moves = await http().get(`/v1/bottles/movements?customerId=${customerId}`).set(auth()).expect(200);
    expect(moves.body.items[0]).toMatchObject({ type: "lost", quantity: -1 });
  });
});
