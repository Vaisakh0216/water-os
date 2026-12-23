import { z } from "zod";
declare const envSchema: z.ZodObject<{
    DATABASE_URL: z.ZodString;
    JWT_SECRET: z.ZodString;
    JWT_EXPIRES_IN_SECONDS: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    API_PORT: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    PORT: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    MIGRATE_ON_START: z.ZodDefault<z.ZodEnum<{
        on: "on";
        off: "off";
    }>>;
    SEED_DEMO: z.ZodDefault<z.ZodEnum<{
        on: "on";
        off: "off";
    }>>;
    DATABASE_ADMIN_URL: z.ZodOptional<z.ZodString>;
    CUSTOMER_TOKEN_DAYS: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    MESSAGE_PROVIDER: z.ZodDefault<z.ZodEnum<{
        dev: "dev";
    }>>;
    NODE_ENV: z.ZodDefault<z.ZodString>;
    DEMO_SHOW_SIGNIN_CODES: z.ZodDefault<z.ZodEnum<{
        on: "on";
        off: "off";
    }>>;
    RECURRING_SCHEDULER: z.ZodDefault<z.ZodEnum<{
        on: "on";
        off: "off";
    }>>;
    STORAGE_DIR: z.ZodDefault<z.ZodString>;
    CORS_ORIGINS: z.ZodDefault<z.ZodString>;
}, z.core.$strip>;
export type AppConfig = z.infer<typeof envSchema>;
export declare function loadConfig(env?: NodeJS.ProcessEnv): AppConfig;
export declare const APP_CONFIG: unique symbol;
export {};
