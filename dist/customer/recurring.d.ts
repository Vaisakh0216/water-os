import { type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import type pg from "pg";
import { type AuthUser } from "../common/auth-context.js";
import { type AppConfig } from "../config.js";
import { TenantDb } from "../db/db.module.js";
import { OrdersService } from "../orders/orders.service.js";
/**
 * Turns repeat-delivery plans into orders. Orders are created the day before
 * delivery so dispatch can plan routes. A plan makes at most one order per day
 * (unique index), so running this twice is harmless.
 */
export declare class RecurringService implements OnApplicationBootstrap, OnApplicationShutdown {
    private readonly tdb;
    private readonly pool;
    private readonly orders;
    private readonly config;
    private readonly log;
    private timer?;
    constructor(tdb: TenantDb, pool: pg.Pool, orders: OrdersService, config: AppConfig);
    onApplicationBootstrap(): void;
    onApplicationShutdown(): void;
    runAll(today?: string): Promise<{
        created: number;
    }>;
    /** Creates orders for plans due by tomorrow. Plans whose day has passed skip ahead without back-dated orders. */
    generate(tenantId: string, today?: string): Promise<{
        created: number;
    }>;
}
export declare class RecurringController {
    private readonly svc;
    constructor(svc: RecurringService);
    /** Creates tomorrow's repeat orders now instead of waiting for the hourly run. */
    run(user: AuthUser): Promise<{
        created: number;
    }>;
}
