import { z } from "zod";
const envSchema = z.object({
    DATABASE_URL: z.string().url(),
    JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 characters"),
    JWT_EXPIRES_IN_SECONDS: z.coerce.number().int().positive().default(60 * 60 * 12),
    /** Port to listen on. Hosts such as Hostinger set PORT instead. */
    API_PORT: z.coerce.number().int().positive().default(4000),
    PORT: z.coerce.number().int().positive().optional(),
    /**
     * For hosts where you can't run a separate migrate job (shared web hosting):
     * with DATABASE_ADMIN_URL set, "on" creates the water_app login role and applies
     * migrations before the API starts. SEED_DEMO=on also adds the demo companies.
     */
    MIGRATE_ON_START: z.enum(["on", "off"]).default("off"),
    SEED_DEMO: z.enum(["on", "off"]).default("off"),
    DATABASE_ADMIN_URL: z.string().url().optional(),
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
/**
 * With only DATABASE_ADMIN_URL and APP_DB_PASSWORD (handy on hosts where you paste
 * settings by hand), the API's own connection is the same database as water_app.
 */
function withAppUrl(env) {
    if (env.DATABASE_URL || !env.DATABASE_ADMIN_URL || !env.APP_DB_PASSWORD)
        return env;
    const url = new URL(env.DATABASE_ADMIN_URL);
    url.username = "water_app";
    url.password = env.APP_DB_PASSWORD;
    return { ...env, DATABASE_URL: url.toString() };
}
export function loadConfig(env = process.env) {
    const parsed = envSchema.safeParse(withAppUrl(env));
    if (!parsed.success) {
        const issues = parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`).join("; ");
        throw new Error(`Invalid environment: ${issues}`);
    }
    return parsed.data;
}
export const APP_CONFIG = Symbol("APP_CONFIG");
//# sourceMappingURL=config.js.map