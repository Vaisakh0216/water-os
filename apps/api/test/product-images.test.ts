import type { INestApplication } from "@nestjs/common";
import request from "supertest";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createApp, login } from "./helpers.js";

let app: INestApplication;
let boss: string;
let driver: string;
let nahrBoss: string;
let customer: string;
let gallonId: string;
let cupsId: string;

const http = () => request(app.getHttpServer());
const as = (token: string) => ({ authorization: `Bearer ${token}` });
const png = Buffer.from("89504e470d0a1a0a0000000d49484452", "hex");
// An AVIF file starts with an "ftyp" box whose brand is "avif".
const avif = Buffer.concat([Buffer.from([0, 0, 0, 0x1c]), Buffer.from("ftypavif"), Buffer.alloc(16)]);

beforeAll(async () => {
  app = await createApp();
  boss = await login(app, "saraab");
  driver = await login(app, "saraab", "driver@saraab.test");
  nahrBoss = await login(app, "nahr");
  const req = await http().post("/v1/customer-auth/request-code").send({ tenant: "saraab", phone: "+971 50 555 1004" }).expect(200);
  const res = await http().post("/v1/customer-auth/verify").send({ tenant: "saraab", phone: "+971 50 555 1004", code: req.body.devCode }).expect(200);
  customer = res.body.accessToken;
  const products = await http().get("/v1/products").set(as(boss)).expect(200);
  gallonId = products.body.find((p: { sku: string }) => p.sku === "BTL-19L").id;
  cupsId = products.body.find((p: { sku: string }) => p.sku === "CTN-200MLx48").id;
});
afterAll(() => app.close());

describe("product photos", () => {
  it("lets a manager upload a photo that staff and customers can see", async () => {
    const up = await http().post(`/v1/products/${gallonId}/image`).set(as(boss)).attach("image", png, { filename: "x.png", contentType: "image/jpeg" }).expect(200);
    expect(up.body.imageVersion).toEqual(expect.any(Number));
    expect(up.body).not.toHaveProperty("imageKey");

    const staff = await http().get(`/v1/products/${gallonId}/image`).set(as(driver)).expect(200);
    // The type comes from the bytes, not from what the client claimed.
    expect(staff.headers["content-type"]).toBe("image/png");
    expect(Buffer.compare(staff.body, png)).toBe(0);

    const mine = await http().get("/v1/me/products").set(as(customer)).expect(200);
    expect(mine.body.find((p: { id: string }) => p.id === gallonId).imageVersion).toBe(up.body.imageVersion);
    await http().get(`/v1/me/products/${gallonId}/image`).set(as(customer)).expect(200);
  });

  it("accepts AVIF and replaces the earlier photo", async () => {
    const up = await http().post(`/v1/products/${gallonId}/image`).set(as(boss)).attach("image", avif, "x.avif").expect(200);
    const res = await http().get(`/v1/products/${gallonId}/image`).set(as(boss)).expect(200);
    expect(res.headers["content-type"]).toBe("image/avif");
    expect(up.body.imageVersion).toEqual(expect.any(Number));
  });

  it("refuses files that are not images, and non-managers", async () => {
    await http().post(`/v1/products/${gallonId}/image`).set(as(boss)).attach("image", Buffer.from("<svg></svg>"), "x.svg").expect(422);
    await http().post(`/v1/products/${gallonId}/image`).set(as(driver)).attach("image", png, "x.png").expect(403);
    await http().post(`/v1/products/${gallonId}/image`).set(as(customer)).attach("image", png, "x.png").expect(403);
  });

  it("keeps photos inside their company", async () => {
    await http().get(`/v1/products/${gallonId}/image`).set(as(nahrBoss)).expect(404);
    await http().post(`/v1/products/${gallonId}/image`).set(as(nahrBoss)).attach("image", png, "x.png").expect(404);
    // Customer tokens cannot use the staff route.
    await http().get(`/v1/products/${gallonId}/image`).set(as(customer)).expect(403);
  });

  it("removes a photo, so the apps draw the product again", async () => {
    const res = await http().delete(`/v1/products/${gallonId}/image`).set(as(boss)).expect(200);
    expect(res.body.imageVersion).toBeNull();
    await http().get(`/v1/products/${gallonId}/image`).set(as(boss)).expect(404);
  });

  it("lets a manager change prices and take a product off sale", async () => {
    const res = await http().patch(`/v1/products/${cupsId}`).set(as(boss)).send({ unitPrice: 17.5, nameAr: "" }).expect(200);
    expect(res.body.unitPrice).toBe("17.50");
    expect(res.body.nameAr).toBeNull();
    await http().patch(`/v1/products/${cupsId}`).set(as(boss)).send({}).expect(400);
    await http().patch(`/v1/products/${cupsId}`).set(as(driver)).send({ active: false }).expect(403);

    await http().patch(`/v1/products/${cupsId}`).set(as(boss)).send({ active: false }).expect(200);
    const mine = await http().get("/v1/me/products").set(as(customer)).expect(200);
    expect(mine.body.some((p: { id: string }) => p.id === cupsId)).toBe(false);
    await http().patch(`/v1/products/${cupsId}`).set(as(boss)).send({ active: true, unitPrice: 16 }).expect(200);
  });
});
