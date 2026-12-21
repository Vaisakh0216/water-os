import "reflect-metadata";
import { type INestApplication } from "@nestjs/common";
import { Test } from "@nestjs/testing";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import request from "supertest";
import { AppModule } from "../src/app.module.js";
import { loadConfig } from "../src/config.js";

export const PASSWORD = "WaterOS-demo-2026";

export async function createApp(): Promise<INestApplication> {
  const dbUrl = process.env.TEST_DATABASE_URL ?? "postgres://water_app:water_app@localhost:5432/water_os_test";
  const config = loadConfig({ DATABASE_URL: dbUrl, JWT_SECRET: "test-secret-at-least-16-chars", STORAGE_DIR: mkdtempSync(join(tmpdir(), "wos-files-")), RECURRING_SCHEDULER: "off" });
  const moduleRef = await Test.createTestingModule({ imports: [AppModule.forRoot(config)] }).compile();
  const app = moduleRef.createNestApplication();
  app.setGlobalPrefix("v1", { exclude: ["health"] });
  await app.init();
  return app;
}

export async function login(app: INestApplication, tenant: string, email = `owner@${tenant}.test`) {
  const res = await request(app.getHttpServer()).post("/v1/auth/login").send({ tenant, email, password: PASSWORD }).expect(200);
  return res.body.accessToken as string;
}
