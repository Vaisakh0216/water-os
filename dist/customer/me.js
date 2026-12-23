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
import { Body, ConflictException, Controller, Get, Header, HttpCode, Inject, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, UnprocessableEntityException, } from "@nestjs/common";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { schema } from "@water-os/db";
import { myOrderCreateSchema, planCreateSchema, planUpdateSchema, } from "@water-os/validation";
import { audit } from "../common/audit.js";
import { CurrentUser, CustomerRoute } from "../common/auth-context.js";
import { addDays, nextWeekday, uaeToday } from "../common/dates.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { TenantDb } from "../db/db.module.js";
import { OrdersService } from "../orders/orders.service.js";
import { ProductsService } from "../products/products.controller.js";
import { RecurringService } from "./recurring.js";
const { customers: c, products: p, orders: o, orderItems: oi, bottleMovements: bm, tenants: t, recurringPlans: rp } = schema;
/** How far ahead customers can book a delivery. */
const MAX_DAYS_AHEAD = 30;
const OPEN = ["new", "scheduled", "out_for_delivery"];
/**
 * Everything the customer app can see and do. The customer is always the
 * signed-in one (user.userId); no endpoint takes a customer id from the request.
 */
let MeService = class MeService {
    tdb;
    orders;
    recurring;
    products_;
    constructor(tdb, orders, recurring, products_) {
        this.tdb = tdb;
        this.orders = orders;
        this.recurring = recurring;
        this.products_ = products_;
    }
    home(user) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [me] = await tx
                .select({ id: c.id, code: c.code, name: c.name, nameAr: c.nameAr, phone: c.phone, address: c.address, area: c.area })
                .from(c)
                .where(eq(c.id, user.userId));
            if (!me)
                throw new NotFoundException("Customer not found");
            const [tenant] = await tx.select({ name: t.name, nameAr: t.nameAr, currency: t.currency }).from(t);
            const bottles = await tx
                .select({
                productId: p.id, product: p.name, productAr: p.nameAr,
                held: sql `sum(${bm.quantity})::int`, depositHeld: sql `sum(${bm.depositAmount})::numeric(12,2)`,
            })
                .from(bm)
                .innerJoin(p, eq(p.id, bm.productId))
                .where(eq(bm.customerId, user.userId))
                .groupBy(p.id);
            const upcoming = await this.myOrders(tx, user.userId, { upcoming: true });
            return { customer: me, tenant, bottles, upcoming };
        });
    }
    async myOrders(tx, customerId, opts = {}) {
        const today = uaeToday();
        const rows = await tx
            .select({
            id: o.id, orderNumber: o.orderNumber, status: o.status, channel: o.channel, deliveryDate: o.deliveryDate, slot: o.slot,
            totalAmount: o.totalAmount, deliveryOtp: o.deliveryOtp, deliveredAt: o.deliveredAt, recurringPlanId: o.recurringPlanId,
        })
            .from(o)
            .where(and(eq(o.customerId, customerId), ...(opts.upcoming ? [inArray(o.status, [...OPEN]), gte(o.deliveryDate, today)] : [])))
            .orderBy(opts.upcoming ? asc(o.deliveryDate) : desc(o.deliveryDate), desc(o.createdAt))
            .limit(opts.upcoming ? 10 : 50);
        const items = rows.length
            ? await tx
                .select({ orderId: oi.orderId, productId: p.id, product: p.name, productAr: p.nameAr, quantity: oi.quantity })
                .from(oi)
                .innerJoin(p, eq(p.id, oi.productId))
                .where(inArray(oi.orderId, rows.map((r) => r.id)))
            : [];
        return rows.map(({ deliveryOtp, ...r }) => ({
            ...r,
            // The customer reads this code to the driver at the door, so they only need it while the order is open.
            deliveryOtp: OPEN.includes(r.status) ? deliveryOtp : undefined,
            items: items.filter((i) => i.orderId === r.id),
        }));
    }
    ordersList(user) {
        return this.tdb.withTenant(user.tenantId, (tx) => this.myOrders(tx, user.userId));
    }
    products(user) {
        return this.products_.list(user.tenantId, true);
    }
    createOrder(user, input) {
        const today = uaeToday();
        if (input.deliveryDate <= today)
            throw new UnprocessableEntityException("Choose tomorrow or later");
        if (input.deliveryDate > addDays(today, MAX_DAYS_AHEAD))
            throw new UnprocessableEntityException(`Choose a day in the next ${MAX_DAYS_AHEAD} days`);
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const id = await this.orders.insertOrder(tx, user.tenantId, null, { ...input, customerId: user.userId, channel: "app" });
            await audit(tx, user, "create", "order", id, { by: "customer" });
            const [row] = (await this.myOrders(tx, user.userId)).filter((x) => x.id === id);
            return row;
        });
    }
    /** Customers can cancel until dispatch puts the order on a route. */
    cancelOrder(user, id) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [row] = await tx.select({ status: o.status }).from(o).where(and(eq(o.id, id), eq(o.customerId, user.userId))).for("update");
            if (!row)
                throw new NotFoundException("Order not found");
            if (row.status !== "new")
                throw new ConflictException("This order is already planned for delivery. Please call us to change it.");
            await tx.update(o).set({ status: "cancelled", statusReason: "Cancelled by customer" }).where(eq(o.id, id));
            await audit(tx, user, "status", "order", id, { from: "new", to: "cancelled", by: "customer" });
            return { status: "cancelled" };
        });
    }
    plans(user) {
        return this.tdb.withTenant(user.tenantId, (tx) => tx
            .select({
            id: rp.id, productId: p.id, product: p.name, productAr: p.nameAr, quantity: rp.quantity, everyWeeks: rp.everyWeeks,
            weekday: rp.weekday, slot: rp.slot, nextDate: rp.nextDate, active: rp.active,
        })
            .from(rp)
            .innerJoin(p, eq(p.id, rp.productId))
            .where(eq(rp.customerId, user.userId))
            .orderBy(asc(rp.createdAt)));
    }
    async createPlan(user, input) {
        const tomorrow = addDays(uaeToday(), 1);
        await this.tdb.withTenant(user.tenantId, async (tx) => {
            const [prod] = await tx.select({ id: p.id }).from(p).where(and(eq(p.id, input.productId), eq(p.active, true)));
            if (!prod)
                throw new UnprocessableEntityException("Product unavailable");
            const [{ n } = { n: 0 }] = await tx.select({ n: sql `count(*)::int` }).from(rp).where(and(eq(rp.customerId, user.userId), eq(rp.active, true)));
            if (n >= 5)
                throw new UnprocessableEntityException("You can have up to 5 repeat deliveries");
            const [row] = await tx
                .insert(rp)
                .values({ ...input, tenantId: user.tenantId, customerId: user.userId, nextDate: nextWeekday(tomorrow, input.weekday) })
                .returning();
            await audit(tx, user, "create", "recurring_plan", row.id, input);
        });
        // If the first delivery is tomorrow, create its order now rather than at the next hourly run.
        await this.recurring.generate(user.tenantId);
        return this.plans(user);
    }
    async updatePlan(user, id, input) {
        await this.tdb.withTenant(user.tenantId, async (tx) => {
            const [plan] = await tx.select().from(rp).where(and(eq(rp.id, id), eq(rp.customerId, user.userId))).for("update");
            if (!plan)
                throw new NotFoundException("Plan not found");
            const resume = input.active === true && !plan.active;
            await tx
                .update(rp)
                .set({ ...input, ...(resume ? { nextDate: nextWeekday(addDays(uaeToday(), 1), plan.weekday) } : {}) })
                .where(eq(rp.id, id));
            await audit(tx, user, "update", "recurring_plan", id, input);
        });
        if (input.active)
            await this.recurring.generate(user.tenantId);
        return this.plans(user);
    }
};
MeService = __decorate([
    Injectable(),
    __param(0, Inject(TenantDb)),
    __param(1, Inject(OrdersService)),
    __param(2, Inject(RecurringService)),
    __param(3, Inject(ProductsService)),
    __metadata("design:paramtypes", [TenantDb,
        OrdersService,
        RecurringService,
        ProductsService])
], MeService);
export { MeService };
let MeController = class MeController {
    svc;
    productsSvc;
    constructor(svc, productsSvc) {
        this.svc = svc;
        this.productsSvc = productsSvc;
    }
    home(user) {
        return this.svc.home(user);
    }
    products(user) {
        return this.svc.products(user);
    }
    productImage(user, id) {
        return this.productsSvc.image(user.tenantId, id, true);
    }
    orders(user) {
        return this.svc.ordersList(user);
    }
    createOrder(user, body) {
        return this.svc.createOrder(user, body);
    }
    cancel(user, id) {
        return this.svc.cancelOrder(user, id);
    }
    plans(user) {
        return this.svc.plans(user);
    }
    createPlan(user, body) {
        return this.svc.createPlan(user, body);
    }
    updatePlan(user, id, body) {
        return this.svc.updatePlan(user, id, body);
    }
};
__decorate([
    Get(),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "home", null);
__decorate([
    Get("products"),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "products", null);
__decorate([
    Get("products/:id/image"),
    Header("cache-control", "private, max-age=86400"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "productImage", null);
__decorate([
    Get("orders"),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "orders", null);
__decorate([
    Post("orders"),
    __param(0, CurrentUser()),
    __param(1, Body(new ZodPipe(myOrderCreateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "createOrder", null);
__decorate([
    Post("orders/:id/cancel"),
    HttpCode(200),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "cancel", null);
__decorate([
    Get("plans"),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "plans", null);
__decorate([
    Post("plans"),
    __param(0, CurrentUser()),
    __param(1, Body(new ZodPipe(planCreateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "createPlan", null);
__decorate([
    Patch("plans/:id"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Body(new ZodPipe(planUpdateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], MeController.prototype, "updatePlan", null);
MeController = __decorate([
    Controller("me"),
    CustomerRoute(),
    __param(0, Inject(MeService)),
    __param(1, Inject(ProductsService)),
    __metadata("design:paramtypes", [MeService,
        ProductsService])
], MeController);
export { MeController };
//# sourceMappingURL=me.js.map