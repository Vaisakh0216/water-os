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
import { Inject, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { and, desc, eq, ilike, or, sql } from "drizzle-orm";
import { schema } from "@water-os/db";
import { audit } from "../common/audit.js";
import { offset } from "../common/pagination.js";
import { TenantDb } from "../db/db.module.js";
const { customers: c, bottleMovements: bm, orders: o, products: p, depots: d } = schema;
const bottlesHeld = sql `coalesce((select sum(${bm.quantity}) from ${bm} where ${bm.customerId} = ${c.id}), 0)::int`;
let CustomersService = class CustomersService {
    tdb;
    constructor(tdb) {
        this.tdb = tdb;
    }
    list(user, q) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const filters = [];
            if (q.type)
                filters.push(eq(c.type, q.type));
            if (q.search) {
                const term = `%${q.search.replace(/[%_\\]/g, "\\$&")}%`;
                filters.push(or(ilike(c.name, term), ilike(c.phone, term), ilike(c.code, term), ilike(c.nameAr, term)));
            }
            const where = filters.length ? and(...filters) : undefined;
            const items = await tx
                .select({
                id: c.id, code: c.code, name: c.name, nameAr: c.nameAr, type: c.type, phone: c.phone,
                area: c.area, depot: d.name, depotAr: d.nameAr, bottlesHeld,
            })
                .from(c)
                .leftJoin(d, eq(d.id, c.depotId))
                .where(where)
                .orderBy(c.name)
                .limit(q.pageSize)
                .offset(offset(q.page, q.pageSize));
            const [count] = await tx.select({ n: sql `count(*)::int` }).from(c).where(where);
            return { items, page: q.page, pageSize: q.pageSize, total: count?.n ?? 0 };
        });
    }
    get(user, id) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [customer] = await tx.select().from(c).where(eq(c.id, id));
            if (!customer)
                throw new NotFoundException("Customer not found");
            const balances = await tx
                .select({ productId: p.id, sku: p.sku, product: p.name, productAr: p.nameAr, held: sql `sum(${bm.quantity})::int`, deposit: p.depositAmount })
                .from(bm)
                .innerJoin(p, eq(p.id, bm.productId))
                .where(eq(bm.customerId, id))
                .groupBy(p.id);
            const recentOrders = await tx
                .select({ id: o.id, orderNumber: o.orderNumber, status: o.status, deliveryDate: o.deliveryDate, totalAmount: o.totalAmount })
                .from(o)
                .where(eq(o.customerId, id))
                .orderBy(desc(o.createdAt))
                .limit(10);
            const recentMovements = await tx
                .select({ id: bm.id, type: bm.type, quantity: bm.quantity, product: p.name, productAr: p.nameAr, note: bm.note, occurredAt: bm.occurredAt })
                .from(bm)
                .innerJoin(p, eq(p.id, bm.productId))
                .where(eq(bm.customerId, id))
                .orderBy(desc(bm.occurredAt))
                .limit(20);
            const plans = await tx
                .select({ id: schema.recurringPlans.id, product: p.name, productAr: p.nameAr, quantity: schema.recurringPlans.quantity, everyWeeks: schema.recurringPlans.everyWeeks, weekday: schema.recurringPlans.weekday, slot: schema.recurringPlans.slot, nextDate: schema.recurringPlans.nextDate, active: schema.recurringPlans.active })
                .from(schema.recurringPlans)
                .innerJoin(p, eq(p.id, schema.recurringPlans.productId))
                .where(eq(schema.recurringPlans.customerId, id));
            return { ...customer, balances, recentOrders, recentMovements, plans };
        });
    }
    create(user, input) {
        bothOrNeither(input);
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [count] = await tx.select({ n: sql `count(*)::int` }).from(c);
            const [row] = await tx
                .insert(c)
                .values({ ...input, tenantId: user.tenantId, code: `C-${1001 + (count?.n ?? 0)}` })
                .returning();
            await audit(tx, user, "create", "customer", row.id);
            return row;
        });
    }
    update(user, id, input) {
        bothOrNeither(input);
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [row] = await tx.update(c).set(input).where(eq(c.id, id)).returning();
            if (!row)
                throw new NotFoundException("Customer not found");
            await audit(tx, user, "update", "customer", id, input);
            return row;
        });
    }
};
CustomersService = __decorate([
    Injectable(),
    __param(0, Inject(TenantDb)),
    __metadata("design:paramtypes", [TenantDb])
], CustomersService);
export { CustomersService };
function bothOrNeither(input) {
    if ((input.latitude === undefined) !== (input.longitude === undefined)) {
        throw new UnprocessableEntityException("Enter both latitude and longitude, or neither");
    }
}
//# sourceMappingURL=customers.service.js.map