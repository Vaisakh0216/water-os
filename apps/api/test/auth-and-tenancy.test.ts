import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, login } from "./helpers.js";

let app: INestApplication;
let saraab: string;
let nahr: string;

beforeAll(async () => {
  app = await createApp();
  saraab = await login(app, "saraab");
  nahr = await login(app, "nahr");
});
afterAll(() => app.close());

const http = () => request(app.getHttpServer());

describe("auth", () => {
  it("rejects a wrong password with a generic message", async () => {
    const res = await http().post("/v1/auth/login").send({ tenant: "saraab", email: "owner@saraab.test", password: "wrong-password" }).expect(401);
    expect(res.body.message).toBe("Wrong company, email or password");
  });

  it("rejects a user logging into another company", async () => {
    await http().post("/v1/auth/login").send({ tenant: "nahr", email: "owner@saraab.test", password: "WaterOS-demo-2026" }).expect(401);
  });

  it("requires a token", async () => {
    await http().get("/v1/customers").expect(401);
    await http().get("/v1/customers").set("authorization", "Bearer not-a-token").expect(401);
  });

  it("returns the signed-in user and tenant", async () => {
    const res = await http().get("/v1/auth/me").set("authorization", `Bearer ${saraab}`).expect(200);
    expect(res.body.tenant.name).toBe("Saraab Water Co.");
    expect(res.body.user.role).toBe("owner");
  });
});

describe("tenant isolation", () => {
  it("lists only the caller's customers", async () => {
    const a = await http().get("/v1/customers").set("authorization", `Bearer ${saraab}`).expect(200);
    const b = await http().get("/v1/customers").set("authorization", `Bearer ${nahr}`).expect(200);
    expect(a.body.total).toBeGreaterThanOrEqual(6); // other test files may add customers
    expect(b.body.total).toBe(1);
    const aIds = new Set(a.body.items.map((c: { id: string }) => c.id));
    expect(b.body.items.some((c: { id: string }) => aIds.has(c.id))).toBe(false);
  });

  it("cannot read, update or order for another tenant's customer", async () => {
    const a = await http().get("/v1/customers").set("authorization", `Bearer ${saraab}`);
    const foreignId = a.body.items[0].id;
    await http().get(`/v1/customers/${foreignId}`).set("authorization", `Bearer ${nahr}`).expect(404);
    await http().patch(`/v1/customers/${foreignId}`).set("authorization", `Bearer ${nahr}`).send({ name: "Hijacked" }).expect(404);
    const products = await http().get("/v1/products").set("authorization", `Bearer ${nahr}`);
    await http()
      .post("/v1/orders")
      .set("authorization", `Bearer ${nahr}`)
      .send({ customerId: foreignId, deliveryDate: "2026-12-22", items: [{ productId: products.body[0].id, quantity: 1 }] })
      .expect(422);
  });

  it("only sums the caller's bottles", async () => {
    const a = await http().get("/v1/dashboard/summary").set("authorization", `Bearer ${saraab}`).expect(200);
    const b = await http().get("/v1/dashboard/summary").set("authorization", `Bearer ${nahr}`).expect(200);
    expect(b.body.bottles.withCustomers).toBe(6);
    expect(a.body.bottles.withCustomers).toBeGreaterThan(6);
  });
});

describe("roles", () => {
  it("stops a driver from creating customers", async () => {
    const driver = await login(app, "saraab", "driver@saraab.test");
    await http()
      .post("/v1/customers")
      .set("authorization", `Bearer ${driver}`)
      .send({ name: "Test", phone: "+971 50 555 0000", address: "Somewhere" })
      .expect(403);
  });
});
