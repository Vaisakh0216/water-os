import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import pg from "pg";
import ws from "ws";
import * as schema from "./schema.js";

export * as schema from "./schema.js";
export * from "./schema.js";

export type Database = NodePgDatabase<typeof schema>;

/**
 * How to reach Postgres. "pg" (default) is a normal TCP connection. "neon-ws"
 * talks to Neon over a WebSocket on port 443, for hosts that block outbound
 * port 5432 (for example shared web hosting). Both give the same pg-style pool.
 */
const driver = () => (process.env.DB_DRIVER === "neon-ws" ? "neon-ws" : "pg");

export function createPool(connectionString: string, max = 10): pg.Pool {
  if (driver() === "neon-ws") {
    neonConfig.webSocketConstructor = ws;
    return new NeonPool({ connectionString, max }) as unknown as pg.Pool;
  }
  return new pg.Pool({ connectionString, max });
}

export function createDb(pool: pg.Pool): Database {
  if (driver() === "neon-ws") return drizzleNeon(pool as unknown as NeonPool, { schema }) as unknown as Database;
  return drizzle(pool, { schema });
}

export { ensureAppRole, runMigrations } from "./migrate.js";
export { seedDemo } from "./seed.js";
