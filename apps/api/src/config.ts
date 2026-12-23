import { z } from "zod";

const envSchema = z.object({
  DATABASE_URL: z.string().url(),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
  JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 12),
  API_PORT: z.coerce.number().int().positive().default(4000),
  /** How long a customer-app sign-in lasts. */
  CUSTOMER_TOKEN_DAYS: z.coerce.number().int().positive().default(30),
  /**
   * Who delivers WhatsApp/SMS messages. "dev" only logs them; real providers plug
   * in behind MessageSender. With "dev" outside production, the sign-in code is
   * also returned to the customer app so demos work without a phone.
   */
  MESSAGE_PROVIDER: z.enum(["dev"]).default("dev"),
  NODE_ENV: z.string().default("development"),
  /**
   * Live demo only: with the "dev" sender, show the customer-app sign-in code on
   * screen even in production, because no WhatsApp message is really sent yet.
   */
  DEMO_SHOW_SIGNIN_CODES: z.enum(["on", "off"]).default("off"),
  /** Creates orders from repeat-delivery plans every hour. Off in tests. */
  RECURRING_SCHEDULER: z.enum(["on", "off"]).default("on"),
  /** Folder for uploaded files such as delivery photos (local-disk storage). */
  STORAGE_DIR: z.string().default(".data/uploads"),
  CORS_ORIGINS: z.string().default("http://localhost:3000,http://localhost:5173,http://localhost:5174"),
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
