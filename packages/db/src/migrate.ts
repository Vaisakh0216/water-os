import path from "node:path";
import { fileURLToPath } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { createDb, createPool } from "./index.js";

const url = process.env.DATABASE_ADMIN_URL;
if (!url) throw new Error("DATABASE_ADMIN_URL is not set");

const pool = createPool(url, 1);
const migrationsFolder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../migrations");
await migrate(createDb(pool), { migrationsFolder });
await pool.end();
console.log("Migrations applied");
