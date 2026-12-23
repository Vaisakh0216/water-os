import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { loadConfig } from "./config.js";
const config = loadConfig();
if (config.MIGRATE_ON_START === "on") {
    if (!config.DATABASE_ADMIN_URL)
        throw new Error("MIGRATE_ON_START needs DATABASE_ADMIN_URL");
    const { ensureAppRole, runMigrations, seedDemo } = await import("@water-os/db");
    await ensureAppRole(config.DATABASE_ADMIN_URL, config.DATABASE_URL);
    await runMigrations(config.DATABASE_ADMIN_URL);
    if (config.SEED_DEMO === "on")
        await seedDemo(config.DATABASE_ADMIN_URL);
}
const app = await NestFactory.create(AppModule.forRoot(config));
app.enableCors({ origin: config.CORS_ORIGINS.split(",").map((s) => s.trim()) });
app.setGlobalPrefix("v1", { exclude: ["health"] });
app.enableShutdownHooks();
const port = config.PORT ?? config.API_PORT;
await app.listen(port);
console.log(`Water OS API listening on http://localhost:${port}`);
//# sourceMappingURL=main.js.map