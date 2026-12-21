import { defineConfig } from "drizzle-kit";

export default defineConfig({
  dialect: "postgresql",
  schema: "./src/schema.ts",
  out: "./migrations",
  dbCredentials: { url: process.env.DATABASE_ADMIN_URL ?? "postgres://water_os:water_os@localhost:5432/water_os" },
});
