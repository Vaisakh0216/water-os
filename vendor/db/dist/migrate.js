import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { migrate as migrateNeon } from "drizzle-orm/neon-serverless/migrator";
import { createDb, createPool } from "./index.js";
const migrationsFolder = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../migrations");
/**
 * Makes sure the login role the API uses exists with the password in its URL.
 * Only for the water_app role, which row-level security applies to. Run as the
 * table owner, before migrations (they grant to water_app).
 */
export async function ensureAppRole(adminUrl, appUrl) {
    const app = new URL(appUrl);
    if (decodeURIComponent(app.username) !== "water_app")
        throw new Error("DATABASE_URL must log in as water_app");
    const password = decodeURIComponent(app.password);
    if (!password)
        throw new Error("DATABASE_URL has no password for water_app");
    const pool = createPool(adminUrl, 1);
    try {
        const { rows } = await pool.query("select 1 from pg_roles where rolname = 'water_app'");
        const verb = rows.length ? "ALTER" : "CREATE";
        // Role names and passwords can't be bound as parameters; format() quotes the password safely.
        const { rows: stmt } = await pool.query(`select format('${verb} ROLE water_app LOGIN PASSWORD %L', $1::text) as q`, [password]);
        await pool.query(stmt[0].q);
    }
    finally {
        await pool.end();
    }
}
/** Applies every pending migration. Connects as the table owner (admin URL). */
export async function runMigrations(adminUrl) {
    const pool = createPool(adminUrl, 1);
    try {
        const db = createDb(pool);
        if (process.env.DB_DRIVER === "neon-ws")
            await migrateNeon(db, { migrationsFolder });
        else
            await migrate(db, { migrationsFolder });
    }
    finally {
        await pool.end();
    }
    console.log("Migrations applied");
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const url = process.env.DATABASE_ADMIN_URL;
    if (!url)
        throw new Error("DATABASE_ADMIN_URL is not set");
    await runMigrations(url);
}
//# sourceMappingURL=migrate.js.map