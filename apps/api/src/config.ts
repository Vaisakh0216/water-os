import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 12),
  API_PORT: z.coerce.number().int().positive().default(4000),
  /** Folder for uploaded files such as delivery photos (local-disk storage). */
  STORAGE_DIR: z.string().default(".data/uploads"),
  CORS_ORIGINS: z.string().default("http://localhost:3000,http://localhost:5173"),
});

export type AppConfig = z.infer<typeof envSchema>;

export function loadConfig(env: NodeJS.ProcessEnv = process.env): AppConfig {
  const parsed = envSchema.safeParse(env);
  if (!parsed.success) {
    const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
    throw new Error(`Invalid environment: ${issues}`);
  }
  return parsed.data;
}

export const APP_CONFIG = Symbol("APP_CONFIG");
