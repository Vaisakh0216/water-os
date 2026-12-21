import { Controller, HttpCode, Inject, Injectable, Logger, Post, type OnApplicationBootstrap, type OnApplicationShutdown } from "@nestjs/common";
import { and, eq, lte } from "drizzle-orm";
import type pg from "pg";
import { schema } from "@water-os/db";
import { CurrentUser, Roles, type AuthUser } from "../common/auth-context.js";
import { addDays, uaeToday } from "../common/dates.js";
import { APP_CONFIG, type AppConfig } from "../config.js";
import { PG_POOL, TenantDb } from "../db/db.module.js";
import { OrdersService } from "../orders/orders.service.js";

const { recurringPlans: rp, auditLog } = schema;

/**
 * Turns repeat-delivery plans into orders. Orders are created the day before
 * delivery so dispatch can plan routes. A plan makes at most one order per day
 * (unique index), so running this twice is harmless.
 */
@Injectable()
export class RecurringService implements OnApplicationBootstrap, OnApplicationShutdown {
  private readonly log = new Logger("Recurring");
  private timer?: NodeJS.Timeout;

  constructor(
    @Inject(TenantDb) private readonly tdb: TenantDb,
    @Inject(PG_POOL) private readonly pool: pg.Pool,
    @Inject(OrdersService) private readonly orders: OrdersService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  onApplicationBootstrap() {
    if (this.config.RECURRING_SCHEDULER !== "on") return;
    const run = () => void this.runAll().catch((e) => this.log.error(String(e)));
    setTimeout(run, 5_000).unref();
    this.timer = setInterval(run, 3600_000);
    this.timer.unref();
  }

  onApplicationShutdown() {
    if (this.timer) clearInterval(this.timer);
  }

  async runAll(today = uaeToday()) {
    const { rows } = await this.pool.query<{ all_tenant_ids: string }>("select all_tenant_ids()");
    let created = 0;
    for (const r of rows) created += (await this.generate(r.all_tenant_ids, today)).created;
    if (created) this.log.log(`Created ${created} repeat orders`);
    return { created };
  }

  /** Creates orders for plans due by tomorrow. Plans whose day has passed skip ahead without back-dated orders. */
  generate(tenantId: string, today = uaeToday()) {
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
        while (day < tomorrow) day = addDays(day, 7 * plan.everyWeeks);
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
          } catch (e) {
            const err = e as { code?: string; cause?: { code?: string } };
            if ((err.code ?? err.cause?.code) !== "23505") {
              this.log.warn(`Plan ${plan.id} skipped: ${String(e)}`);
              continue; // leave the plan due so the next run tries again
            }
            // Already created on an earlier run.
          }
          day = addDays(day, 7 * plan.everyWeeks);
        }
        if (day !== plan.nextDate) await tx.update(rp).set({ nextDate: day }).where(eq(rp.id, plan.id));
      }
      return { created };
    });
  }
}

@Controller("recurring")
export class RecurringController {
  constructor(@Inject(RecurringService) private readonly svc: RecurringService) {}

  /** Creates tomorrow's repeat orders now instead of waiting for the hourly run. */
  @Post("run")
  @HttpCode(200)
  @Roles("manager", "dispatcher")
  run(@CurrentUser() user: AuthUser) {
    return this.svc.generate(user.tenantId);
  }
}
