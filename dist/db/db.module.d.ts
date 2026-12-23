import { type OnApplicationShutdown } from "@nestjs/common";
import { type Database } from "@water-os/db";
import type pg from "pg";
export declare const PG_POOL: unique symbol;
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
/**
 * All tenant data access goes through `withTenant`, which opens a transaction and
 * sets app.tenant_id so Postgres row-level security scopes every query to that tenant.
 */
export declare class TenantDb {
    readonly pool: pg.Pool;
    readonly db: Database;
    constructor(pool: pg.Pool);
    withTenant<T>(tenantId: string, fn: (tx: Tx) => Promise<T>): Promise<T>;
}
export declare class DbModule implements OnApplicationShutdown {
    private readonly pool;
    constructor(pool: pg.Pool);
    onApplicationShutdown(): Promise<void>;
}
