import { Controller, Get, Inject } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { schema } from "@water-os/db";
import { CurrentUser, type AuthUser } from "../common/auth-context.js";
import { TenantDb } from "../db/db.module.js";

const { orders: o, bottleMovements: bm, customers: c } = schema;

@Controller("dashboard")
export class DashboardController {
  constructor(@Inject(TenantDb) private readonly tdb: TenantDb) {}

  @Get("summary")
  summary(@CurrentUser() user: AuthUser) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [today] = await tx
        .select({
          planned: sql<number>`count(*) filter (where ${o.status} <> 'cancelled')::int`,
          delivered: sql<number>`count(*) filter (where ${o.status} = 'delivered')::int`,
          failed: sql<number>`count(*) filter (where ${o.status} = 'failed')::int`,
          outForDelivery: sql<number>`count(*) filter (where ${o.status} = 'out_for_delivery')::int`,
          revenue: sql<string>`coalesce(sum(${o.totalAmount}) filter (where ${o.status} = 'delivered'),0)::numeric(14,2)`,
        })
        .from(o)
        .where(sql`${o.deliveryDate} = current_date`);
      const [bottles] = await tx
        .select({
          withCustomers: sql<number>`coalesce(sum(${bm.quantity}),0)::int`,
          collectedToday: sql<number>`coalesce(-sum(${bm.quantity}) filter (where ${bm.type} = 'collected_empty' and ${bm.occurredAt}::date = current_date),0)::int`,
        })
        .from(bm);
      const [customers] = await tx.select({ active: sql<number>`count(*) filter (where ${c.active})::int` }).from(c);
      const byStatus = await tx
        .select({ status: o.status, n: sql<number>`count(*)::int` })
        .from(o)
        .where(sql`${o.deliveryDate} = current_date`)
        .groupBy(o.status);
      return { today, bottles, customers, byStatus };
    });
  }
}
