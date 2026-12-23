var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { Global, Inject, Injectable, Module } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { createDb, createPool } from "@water-os/db";
import { APP_CONFIG } from "../config.js";
export const PG_POOL = Symbol("PG_POOL");
/**
 * All tenant data access goes through `withTenant`, which opens a transaction and
 * sets app.tenant_id so Postgres row-level security scopes every query to that tenant.
 */
let TenantDb = class TenantDb {
    pool;
    db;
    constructor(pool) {
        this.pool = pool;
        this.db = createDb(pool);
    }
    withTenant(tenantId, fn) {
        return this.db.transaction(async (tx) => {
            await tx.execute(sql `select set_config('app.tenant_id', ${tenantId}, true)`);
            return fn(tx);
        });
    }
};
TenantDb = __decorate([
    Injectable(),
    __param(0, Inject(PG_POOL)),
    __metadata("design:paramtypes", [Object])
], TenantDb);
export { TenantDb };
let DbModule = class DbModule {
    pool;
    constructor(pool) {
        this.pool = pool;
    }
    async onApplicationShutdown() {
        await this.pool.end();
    }
};
DbModule = __decorate([
    Global(),
    Module({
        providers: [
            {
                provide: PG_POOL,
                inject: [APP_CONFIG],
                useFactory: (config) => createPool(config.DATABASE_URL),
            },
            TenantDb,
        ],
        exports: [TenantDb, PG_POOL],
    }),
    __param(0, Inject(PG_POOL)),
    __metadata("design:paramtypes", [Object])
], DbModule);
export { DbModule };
//# sourceMappingURL=db.module.js.map