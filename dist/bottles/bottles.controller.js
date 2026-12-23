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
import { Body, Controller, Get, Inject, Post, Query, UnprocessableEntityException } from "@nestjs/common";
import { and, desc, eq, sql } from "drizzle-orm";
import { schema } from "@water-os/db";
import { bottleAdjustmentSchema, movementListQuerySchema, paginationSchema } from "@water-os/validation";
import { audit } from "../common/audit.js";
import { CurrentUser, Roles } from "../common/auth-context.js";
import { offset } from "../common/pagination.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { TenantDb } from "../db/db.module.js";
const { bottleMovements: bm, customers: c, products: p } = schema;
let BottlesController = class BottlesController {
    tdb;
    constructor(tdb) {
        this.tdb = tdb;
    }
    /** Bottles with customers and deposit held, per returnable product. */
    summary(user) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const byProduct = await tx
                .select({
                productId: p.id, sku: p.sku, product: p.name, productAr: p.nameAr,
                withCustomers: sql `coalesce(sum(${bm.quantity}),0)::int`,
                depositHeld: sql `coalesce(sum(${bm.depositAmount}),0)::numeric(14,2)`,
                deliveredToday: sql `coalesce(sum(${bm.quantity}) filter (where ${bm.type} = 'delivered_full' and ${bm.occurredAt}::date = current_date),0)::int`,
                collectedToday: sql `coalesce(-sum(${bm.quantity}) filter (where ${bm.type} = 'collected_empty' and ${bm.occurredAt}::date = current_date),0)::int`,
                writtenOff: sql `coalesce(-sum(${bm.quantity}) filter (where ${bm.type} in ('damaged','lost')),0)::int`,
            })
                .from(p)
                .leftJoin(bm, eq(bm.productId, p.id))
                .where(eq(p.isReturnable, true))
                .groupBy(p.id)
                .orderBy(p.name);
            return { byProduct };
        });
    }
    balances(user, q) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const items = await tx
                .select({
                customerId: c.id, code: c.code, name: c.name, nameAr: c.nameAr, type: c.type,
                held: sql `sum(${bm.quantity})::int`,
                deposit: sql `sum(${bm.depositAmount})::numeric(14,2)`,
                lastMovement: sql `max(${bm.occurredAt})`,
            })
                .from(bm)
                .innerJoin(c, eq(c.id, bm.customerId))
                .groupBy(c.id)
                .orderBy(desc(sql `sum(${bm.quantity})`))
                .limit(q.pageSize)
                .offset(offset(q.page, q.pageSize));
            const [count] = await tx.select({ n: sql `count(distinct ${bm.customerId})::int` }).from(bm);
            return { items, page: q.page, pageSize: q.pageSize, total: count?.n ?? 0 };
        });
    }
    movements(user, q) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const where = q.customerId ? eq(bm.customerId, q.customerId) : undefined;
            const items = await tx
                .select({
                id: bm.id, type: bm.type, quantity: bm.quantity, depositAmount: bm.depositAmount, note: bm.note, occurredAt: bm.occurredAt,
                customerId: c.id, customer: c.name, customerAr: c.nameAr, product: p.name, productAr: p.nameAr, orderId: bm.orderId,
            })
                .from(bm)
                .innerJoin(c, eq(c.id, bm.customerId))
                .innerJoin(p, eq(p.id, bm.productId))
                .where(where)
                .orderBy(desc(bm.occurredAt))
                .limit(q.pageSize)
                .offset(offset(q.page, q.pageSize));
            return { items, page: q.page, pageSize: q.pageSize };
        });
    }
    /** Manual correction, e.g. after a physical count. Always audited. */
    adjust(user, body) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const quantity = body.type === "adjustment" ? body.quantity : -Math.abs(body.quantity);
            const [prod] = await tx.select().from(p).where(and(eq(p.id, body.productId), eq(p.isReturnable, true)));
            if (!prod)
                throw new UnprocessableEntityException("Not a returnable product");
            const [cust] = await tx.select({ id: c.id }).from(c).where(eq(c.id, body.customerId));
            if (!cust)
                throw new UnprocessableEntityException("Customer not found");
            const [held] = await tx
                .select({ n: sql `coalesce(sum(${bm.quantity}),0)::int` })
                .from(bm)
                .where(and(eq(bm.customerId, body.customerId), eq(bm.productId, body.productId)));
            if ((held?.n ?? 0) + quantity < 0)
                throw new UnprocessableEntityException("Balance cannot go below zero");
            const [row] = await tx
                .insert(bm)
                .values({ tenantId: user.tenantId, customerId: body.customerId, productId: body.productId, type: body.type, quantity, note: body.note, recordedBy: user.userId })
                .returning();
            await audit(tx, user, "adjust", "bottle_movement", row.id, body);
            return row;
        });
    }
};
__decorate([
    Get("summary"),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], BottlesController.prototype, "summary", null);
__decorate([
    Get("balances"),
    __param(0, CurrentUser()),
    __param(1, Query(new ZodPipe(paginationSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], BottlesController.prototype, "balances", null);
__decorate([
    Get("movements"),
    __param(0, CurrentUser()),
    __param(1, Query(new ZodPipe(movementListQuerySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], BottlesController.prototype, "movements", null);
__decorate([
    Post("adjustments"),
    Roles("manager", "finance"),
    __param(0, CurrentUser()),
    __param(1, Body(new ZodPipe(bottleAdjustmentSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], BottlesController.prototype, "adjust", null);
BottlesController = __decorate([
    Controller("bottles"),
    __param(0, Inject(TenantDb)),
    __metadata("design:paramtypes", [TenantDb])
], BottlesController);
export { BottlesController };
//# sourceMappingURL=bottles.controller.js.map