import { Global, Inject, Injectable, Module, type OnApplicationShutdown } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { createDb, createPool, type Database } from "@water-os/db";
import type pg from "pg";
import { APP_CONFIG, type AppConfig } from "../config.js";

export const PG_POOL = Symbol("PG_POOL");
export type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];

/**
 * All tenant data access goes through `withTenant`, which opens a transaction and
 * sets app.tenant_id so Postgres row-level security scopes every query to that tenant.
 */
@Injectable()
export class TenantDb {
  readonly db: Database;
  constructor(@Inject(PG_POOL) readonly pool: pg.Pool) {
    this.db = createDb(pool);
  }

  withTenant<T>(tenantId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
    return this.db.transaction(async (tx) => {
      await tx.execute(sql`select set_config('app.tenant_id', ${tenantId}, true)`);
      return fn(tx);
    });
  }
}

@Global()
@Module({
  providers: [
    {
      provide: PG_POOL,
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => createPool(config.DATABASE_URL),
    },
    TenantDb,
  ],
  exports: [TenantDb, PG_POOL],
})
export class DbModule implements OnApplicationShutdown {
  constructor(@Inject(PG_POOL) private readonly pool: pg.Pool) {}
  async onApplicationShutdown() {
    await this.pool.end();
  }
}
