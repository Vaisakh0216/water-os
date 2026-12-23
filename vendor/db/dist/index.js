import { Pool as NeonPool, neonConfig } from "@neondatabase/serverless";
import { drizzle as drizzleNeon } from "drizzle-orm/neon-serverless";
import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import ws from "ws";
import * as schema from "./schema.js";
export * as schema from "./schema.js";
export * from "./schema.js";
/**
 * How to reach Postgres. "pg" (default) is a normal TCP connection. "neon-ws"
 * talks to Neon over a WebSocket on port 443, for hosts that block outbound
 * port 5432 (for example shared web hosting). Both give the same pg-style pool.
 */
const driver = () => (process.env.DB_DRIVER === "neon-ws" ? "neon-ws" : "pg");
export function createPool(connectionString, max = 10) {
    if (driver() === "neon-ws") {
        neonConfig.webSocketConstructor = ws;
        return new NeonPool({ connectionString, max });
    }
    return new pg.Pool({ connectionString, max });
}
export function createDb(pool) {
    if (driver() === "neon-ws")
        return drizzleNeon(pool, { schema });
    return drizzle(pool, { schema });
}
export { ensureAppRole, runMigrations } from "./migrate.js";
export { seedDemo } from "./seed.js";
//# sourceMappingURL=index.js.map