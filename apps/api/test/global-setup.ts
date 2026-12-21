import { execFileSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import pg from "pg";

/**
 * Creates a fresh water_os_test database, applies migrations and seeds the two
 * sample tenants. Needs a Postgres where the admin user can create databases
 * (docker compose up gives you one) and the water_app role (created by the
 * docker init script or the first migration).
 */
export default async function setup() {
  const admin = new URL(process.env.TEST_DATABASE_ADMIN_URL ?? "postgres://water_os:water_os@localhost:5432/water_os_test");
  const dbName = admin.pathname.slice(1);
  const server = new URL(admin);
  server.pathname = "/postgres";
  const client = new pg.Client({ connectionString: server.toString() });
  await client.connect();
  await client.query(`drop database if exists "${dbName}" with (force)`);
  await client.query(`create database "${dbName}"`);
  await client.end();

  const dbPkg = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../../packages/db/dist");
  const env = { ...process.env, DATABASE_ADMIN_URL: admin.toString() };
  execFileSync("node", [path.join(dbPkg, "migrate.js")], { env, stdio: "inherit" });
  execFileSync("node", [path.join(dbPkg, "seed.js")], { env, stdio: "inherit" });

  const app = new URL(admin);
  app.username = "water_app";
  app.password = "water_app";
  process.env.DATABASE_URL = process.env.TEST_DATABASE_URL ?? app.toString();
}
