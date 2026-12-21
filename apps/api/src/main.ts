import "reflect-metadata";
import { NestFactory } from "@nestjs/core";
import { AppModule } from "./app.module.js";
import { loadConfig } from "./config.js";

const config = loadConfig();
const app = await NestFactory.create(AppModule.forRoot(config));
app.enableCors({ origin: config.CORS_ORIGINS.split(",").map((s) => s.trim()) });
app.setGlobalPrefix("v1", { exclude: ["health"] });
app.enableShutdownHooks();
await app.listen(config.API_PORT);
console.log(`Water OS API listening on http://localhost:${config.API_PORT}`);
