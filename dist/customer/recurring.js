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
import { Controller, HttpCode, Inject, Injectable, Logger, Post } from "@nestjs/common";
import { and, eq, lte } from "drizzle-orm";
import { schema } from "@water-os/db";
import { CurrentUser, Roles } from "../common/auth-context.js";
import { addDays, uaeToday } from "../common/dates.js";
import { APP_CONFIG } from "../config.js";
import { PG_POOL, TenantDb } from "../db/db.module.js";
import { OrdersService } from "../orders/orders.service.js";
const { recurringPlans: rp, auditLog } = schema;
/**
 * Turns repeat-delivery plans into orders. Orders are created the day before
 * delivery so dispatch can plan routes. A plan makes at most one order per day
 * (unique index), so running this twice is harmless.
 */
let RecurringService = class RecurringService {
    tdb;
    pool;
    orders;
    config;
    log = new Logger("Recurring");
    timer;
    constructor(tdb, pool, orders, config) {
        this.tdb = tdb;
        this.pool = pool;
        this.orders = orders;
        this.config = config;
    }
    onApplicationBootstrap() {
        if (this.config.RECURRING_SCHEDULER !== "on")
            return;
        const run = () => void this.runAll().catch((e) => this.log.error(String(e)));
        setTimeout(run, 5_000).unref();
        this.timer = setInterval(run, 3600_000);
        this.timer.unref();
    }
    onApplicationShutdown() {
        if (this.timer)
            clearInterval(this.timer);
    }
    async runAll(today = uaeToday()) {
        const { rows } = await this.pool.query("select all_tenant_ids()");
        let created = 0;
        for (const r of rows)
            created += (await this.generate(r.all_tenant_ids, today)).created;
        if (created)
            this.log.log(`Created ${created} repeat orders`);
        return { created };
    }
    /** Creates orders for plans due by tomorrow. Plans whose day has passed skip ahead without back-dated orders. */
    generate(tenantId, today = uaeToday()) {
        const tomorrow = addDays(today, 1);
        return this.tdb.withTenant(tenantId, async (tx) => {
            const due = await tx
                .select()
                .from(rp)
                .where(and(eq(rp.active, true), lte(rp.nextDate, tomorrow)))
                .for("update", { skipLocked: true });
            let created = 0;
            for (const plan of due) {
                let day = plan.nextDate;
                while (day < tomorrow)
                    day = addDays(day, 7 * plan.everyWeeks);
                if (day === tomorrow) {
                    try {
                        // Savepoint: one broken plan (say, a product taken off sale) must not stop the others.
                        await tx.transaction(async (sp) => {
                            const id = await this.orders.insertOrder(sp, tenantId, null, {
                                customerId: plan.customerId, channel: "recurring", deliveryDate: day, slot: plan.slot ?? undefined,
                                items: [{ productId: plan.productId, quantity: plan.quantity }], recurringPlanId: plan.id,
                            });
                            await sp.insert(auditLog).values({ tenantId, actorId: null, action: "create", entity: "order", entityId: id, data: JSON.stringify({ recurringPlanId: plan.id }) });
                        });
                        created++;
                    }
                    catch (e) {
                        const err = e;
                        if ((err.code ?? err.cause?.code) !== "23505") {
                            this.log.warn(`Plan ${plan.id} skipped: ${String(e)}`);
                            continue; // leave the plan due so the next run tries again
                        }
                        // Already created on an earlier run.
                    }
                    day = addDays(day, 7 * plan.everyWeeks);
                }
                if (day !== plan.nextDate)
                    await tx.update(rp).set({ nextDate: day }).where(eq(rp.id, plan.id));
            }
            return { created };
        });
    }
};
RecurringService = __decorate([
    Injectable(),
    __param(0, Inject(TenantDb)),
    __param(1, Inject(PG_POOL)),
    __param(2, Inject(OrdersService)),
    __param(3, Inject(APP_CONFIG)),
    __metadata("design:paramtypes", [TenantDb, Object, OrdersService, Object])
], RecurringService);
export { RecurringService };
let RecurringController = class RecurringController {
    svc;
    constructor(svc) {
        this.svc = svc;
    }
    /** Creates tomorrow's repeat orders now instead of waiting for the hourly run. */
    run(user) {
        return this.svc.generate(user.tenantId);
    }
};
__decorate([
    Post("run"),
    HttpCode(200),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], RecurringController.prototype, "run", null);
RecurringController = __decorate([
    Controller("recurring"),
    __param(0, Inject(RecurringService)),
    __metadata("design:paramtypes", [RecurringService])
], RecurringController);
export { RecurringController };
//# sourceMappingURL=recurring.js.map