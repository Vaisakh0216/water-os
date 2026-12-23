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
import { Controller, Get, Inject, Query } from "@nestjs/common";
import { sql } from "drizzle-orm";
import { schema } from "@water-os/db";
import { analyticsQuerySchema } from "@water-os/validation";
import { CurrentUser, Roles } from "../common/auth-context.js";
import { addDays, uaeToday } from "../common/dates.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { TenantDb } from "../db/db.module.js";
const { orders: o, bottleMovements: bm, customers: c } = schema;
const rows = async (tx, q) => (await tx.execute(q)).rows;
/** Totals for one period. Every amount is AED as a string with 2 decimals. */
async function periodTotals(tx, from, to) {
    const [t] = await rows(tx, sql `
    select coalesce(sum(orders.total_amount) filter (where orders.status = 'delivered'), 0)::numeric(14,2)::text as revenue,
           (count(*) filter (where orders.status = 'delivered'))::int as delivered,
           (count(*) filter (where orders.status = 'failed'))::int as failed,
           (count(*) filter (where orders.status <> 'cancelled'))::int as orders,
           (count(*) filter (where orders.status = 'delivered' and orders.slot ~ '^\\d{1,2}-\\d{1,2}$'
              and (orders.delivered_at at time zone 'Asia/Dubai')::date <= orders.delivery_date
              and ((orders.delivered_at at time zone 'Asia/Dubai')::date < orders.delivery_date
                   or extract(hour from orders.delivered_at at time zone 'Asia/Dubai') < split_part(orders.slot, '-', 2)::int)))::int as "onTime",
           (count(*) filter (where orders.status = 'delivered' and orders.delivered_at is not null and orders.slot ~ '^\\d{1,2}-\\d{1,2}$'))::int as "withSlot",
           coalesce((select sum(order_items.quantity) from order_items join orders o2 on o2.id = order_items.order_id
                     where o2.status = 'delivered' and o2.delivery_date between ${from} and ${to}), 0)::int as units
    from orders
    where orders.delivery_date between ${from} and ${to}`);
    const [cust] = await rows(tx, sql `
    select count(*)::int as "newCustomers" from customers
    where (customers.created_at at time zone 'Asia/Dubai')::date between ${from} and ${to}`);
    const [bottles] = await rows(tx, sql `
    select coalesce(sum(bottle_movements.quantity) filter (where bottle_movements.type = 'delivered_full'), 0)::int as "deliveredFull",
           coalesce(-sum(bottle_movements.quantity) filter (where bottle_movements.type = 'collected_empty'), 0)::int as "collectedEmpty"
    from bottle_movements
    where (bottle_movements.occurred_at at time zone 'Asia/Dubai')::date between ${from} and ${to}`);
    return { ...t, ...cust, ...bottles };
}
let DashboardController = class DashboardController {
    tdb;
    constructor(tdb) {
        this.tdb = tdb;
    }
    summary(user) {
        const today = uaeToday();
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [todayTotals] = await tx
                .select({
                planned: sql `count(*) filter (where ${o.status} <> 'cancelled')::int`,
                delivered: sql `count(*) filter (where ${o.status} = 'delivered')::int`,
                failed: sql `count(*) filter (where ${o.status} = 'failed')::int`,
                outForDelivery: sql `count(*) filter (where ${o.status} = 'out_for_delivery')::int`,
                revenue: sql `coalesce(sum(${o.totalAmount}) filter (where ${o.status} = 'delivered'),0)::numeric(14,2)`,
            })
                .from(o)
                .where(sql `${o.deliveryDate} = ${today}`);
            const [bottles] = await tx
                .select({
                withCustomers: sql `coalesce(sum(${bm.quantity}),0)::int`,
                collectedToday: sql `coalesce(-sum(${bm.quantity}) filter (where ${bm.type} = 'collected_empty' and (${bm.occurredAt} at time zone 'Asia/Dubai')::date = ${today}),0)::int`,
            })
                .from(bm);
            const [customers] = await tx.select({ active: sql `count(*) filter (where ${c.active})::int` }).from(c);
            const byStatus = await tx
                .select({ status: o.status, n: sql `count(*)::int` })
                .from(o)
                .where(sql `${o.deliveryDate} = ${today}`)
                .groupBy(o.status);
            return { today: todayTotals, bottles, customers, byStatus };
        });
    }
    /**
     * Business analytics for the last `days` days up to today (UAE time), with the
     * same-length period before it for comparison. Orders count on their delivery date.
     */
    analytics(user, q) {
        const to = uaeToday();
        const from = addDays(to, 1 - q.days);
        const prevTo = addDays(from, -1);
        const prevFrom = addDays(prevTo, 1 - q.days);
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const current = await periodTotals(tx, from, to);
            const previous = await periodTotals(tx, prevFrom, prevTo);
            const daily = await rows(tx, sql `
        select to_char(d, 'YYYY-MM-DD') as date,
               coalesce(sum(orders.total_amount) filter (where orders.status = 'delivered'), 0)::numeric(14,2)::text as revenue,
               (count(orders.id) filter (where orders.status = 'delivered'))::int as delivered,
               (count(orders.id) filter (where orders.status = 'failed'))::int as failed
        from generate_series(${from}::date, ${to}::date, interval '1 day') d
        left join orders on orders.delivery_date = d::date
        group by d order by d`);
            const channels = await rows(tx, sql `
        select orders.channel::text as channel, count(*)::int as orders,
               coalesce(sum(orders.total_amount) filter (where orders.status = 'delivered'), 0)::numeric(14,2)::text as revenue
        from orders
        where orders.delivery_date between ${from} and ${to} and orders.status <> 'cancelled'
        group by orders.channel order by count(*) desc`);
            const products = await rows(tx, sql `
        select products.id, products.sku, products.name, products.name_ar as "nameAr", products.size_litres::text as "sizeLitres",
               products.is_returnable as "isReturnable",
               (extract(epoch from products.image_updated_at) * 1000)::bigint::float8 as "imageVersion",
               coalesce(sum(order_items.quantity), 0)::int as units,
               coalesce(sum(order_items.line_total), 0)::numeric(14,2)::text as revenue
        from products
        join order_items on order_items.product_id = products.id
        join orders on orders.id = order_items.order_id
        where orders.status = 'delivered' and orders.delivery_date between ${from} and ${to}
        group by products.id order by sum(order_items.line_total) desc limit 6`);
            const failureReasons = await rows(tx, sql `
        select coalesce(delivery_proofs.failure_reason::text, 'other') as reason, count(*)::int as n
        from delivery_proofs
        join orders on orders.id = delivery_proofs.order_id
        where delivery_proofs.outcome = 'failed' and orders.delivery_date between ${from} and ${to}
        group by 1 order by 2 desc`);
            const topCustomers = await rows(tx, sql `
        select customers.id, customers.code, customers.name, customers.name_ar as "nameAr", customers.type::text as type,
               count(orders.id)::int as orders, sum(orders.total_amount)::numeric(14,2)::text as revenue
        from orders join customers on customers.id = orders.customer_id
        where orders.status = 'delivered' and orders.delivery_date between ${from} and ${to}
        group by customers.id order by sum(orders.total_amount) desc limit 5`);
            const areas = await rows(tx, sql `
        select coalesce(nullif(customers.area, ''), '—') as area, count(*)::int as orders,
               sum(orders.total_amount)::numeric(14,2)::text as revenue
        from orders join customers on customers.id = orders.customer_id
        where orders.status = 'delivered' and orders.delivery_date between ${from} and ${to}
        group by 1 order by sum(orders.total_amount) desc limit 6`);
            const [standing] = await rows(tx, sql `
        select (select coalesce(sum(bottle_movements.quantity), 0) from bottle_movements)::int as "bottlesOut",
               (select coalesce(sum(bottle_movements.deposit_amount), 0) from bottle_movements)::numeric(14,2)::text as "depositsHeld",
               (select count(*) from recurring_plans where recurring_plans.active)::int as "activePlans",
               (select count(*) from customers where customers.active)::int as "activeCustomers",
               (select coalesce(sum(greatest(van_reconciliations.expected_full - van_reconciliations.counted_full, 0) * products.unit_price
                                   + greatest(van_reconciliations.expected_empty - van_reconciliations.counted_empty, 0) * products.deposit_amount), 0)
                  from van_reconciliations
                  join delivery_routes on delivery_routes.id = van_reconciliations.route_id
                  join products on products.id = van_reconciliations.product_id
                  where delivery_routes.route_date between ${from} and ${to})::numeric(14,2)::text as "vanShortage"`);
            return { range: { from, to, days: q.days, previousFrom: prevFrom, previousTo: prevTo }, current, previous, daily, channels, products, failureReasons, topCustomers, areas, standing: standing };
        });
    }
};
__decorate([
    Get("summary"),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], DashboardController.prototype, "summary", null);
__decorate([
    Get("analytics"),
    Roles("manager", "dispatcher", "finance"),
    __param(0, CurrentUser()),
    __param(1, Query(new ZodPipe(analyticsQuerySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], DashboardController.prototype, "analytics", null);
DashboardController = __decorate([
    Controller("dashboard"),
    __param(0, Inject(TenantDb)),
    __metadata("design:paramtypes", [TenantDb])
], DashboardController);
export { DashboardController };
//# sourceMappingURL=dashboard.controller.js.map