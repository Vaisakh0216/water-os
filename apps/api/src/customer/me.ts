import {
  Body, ConflictException, Controller, Get, Header, HttpCode, Inject, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, UnprocessableEntityException,
} from "@nestjs/common";
import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import { schema } from "@water-os/db";
import {
  myOrderCreateSchema, planCreateSchema, planUpdateSchema,
  type MyOrderCreateInput, type PlanCreateInput, type PlanUpdateInput,
} from "@water-os/validation";
import { audit } from "../common/audit.js";
import { CurrentUser, CustomerRoute, type AuthUser } from "../common/auth-context.js";
import { addDays, nextWeekday, uaeToday } from "../common/dates.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { TenantDb, type Tx } from "../db/db.module.js";
import { OrdersService } from "../orders/orders.service.js";
import { ProductsService } from "../products/products.controller.js";
import { RecurringService } from "./recurring.js";

const { customers: c, products: p, orders: o, orderItems: oi, bottleMovements: bm, tenants: t, recurringPlans: rp } = schema;

/** How far ahead customers can book a delivery. */
const MAX_DAYS_AHEAD = 30;
const OPEN = ["new", "scheduled", "out_for_delivery"] as const;

/**
 * Everything the customer app can see and do. The customer is always the
 * signed-in one (user.userId); no endpoint takes a customer id from the request.
 */
@Injectable()
export class MeService {
  constructor(
    @Inject(TenantDb) private readonly tdb: TenantDb,
    @Inject(OrdersService) private readonly orders: OrdersService,
    @Inject(RecurringService) private readonly recurring: RecurringService,
    @Inject(ProductsService) private readonly products_: ProductsService,
  ) {}

  home(user: AuthUser) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [me] = await tx
        .select({ id: c.id, code: c.code, name: c.name, nameAr: c.nameAr, phone: c.phone, address: c.address, area: c.area })
        .from(c)
        .where(eq(c.id, user.userId));
      if (!me) throw new NotFoundException("Customer not found");
      const [tenant] = await tx.select({ name: t.name, nameAr: t.nameAr, currency: t.currency }).from(t);
      const bottles = await tx
        .select({
          productId: p.id, product: p.name, productAr: p.nameAr,
          held: sql<number>`sum(${bm.quantity})::int`, depositHeld: sql<string>`sum(${bm.depositAmount})::numeric(12,2)`,
        })
        .from(bm)
        .innerJoin(p, eq(p.id, bm.productId))
        .where(eq(bm.customerId, user.userId))
        .groupBy(p.id);
      const upcoming = await this.myOrders(tx, user.userId, { upcoming: true });
      return { customer: me, tenant, bottles, upcoming };
    });
  }

  private async myOrders(tx: Tx, customerId: string, opts: { upcoming?: boolean } = {}) {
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
      deliveryOtp: (OPEN as readonly string[]).includes(r.status) ? deliveryOtp : undefined,
      items: items.filter((i) => i.orderId === r.id),
    }));
  }

  ordersList(user: AuthUser) {
    return this.tdb.withTenant(user.tenantId, (tx) => this.myOrders(tx, user.userId));
  }

  products(user: AuthUser) {
    return this.products_.list(user.tenantId, true);
  }

  createOrder(user: AuthUser, input: MyOrderCreateInput) {
    const today = uaeToday();
    if (input.deliveryDate <= today) throw new UnprocessableEntityException("Choose tomorrow or later");
    if (input.deliveryDate > addDays(today, MAX_DAYS_AHEAD)) throw new UnprocessableEntityException(`Choose a day in the next ${MAX_DAYS_AHEAD} days`);
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const id = await this.orders.insertOrder(tx, user.tenantId, null, { ...input, customerId: user.userId, channel: "app" });
      await audit(tx, user, "create", "order", id, { by: "customer" });
      const [row] = (await this.myOrders(tx, user.userId)).filter((x) => x.id === id);
      return row;
    });
  }

  /** Customers can cancel until dispatch puts the order on a route. */
  cancelOrder(user: AuthUser, id: string) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [row] = await tx.select({ status: o.status }).from(o).where(and(eq(o.id, id), eq(o.customerId, user.userId))).for("update");
      if (!row) throw new NotFoundException("Order not found");
      if (row.status !== "new") throw new ConflictException("This order is already planned for delivery. Please call us to change it.");
      await tx.update(o).set({ status: "cancelled", statusReason: "Cancelled by customer" }).where(eq(o.id, id));
      await audit(tx, user, "status", "order", id, { from: "new", to: "cancelled", by: "customer" });
      return { status: "cancelled" };
    });
  }

  plans(user: AuthUser) {
    return this.tdb.withTenant(user.tenantId, (tx) =>
      tx
        .select({
          id: rp.id, productId: p.id, product: p.name, productAr: p.nameAr, quantity: rp.quantity, everyWeeks: rp.everyWeeks,
          weekday: rp.weekday, slot: rp.slot, nextDate: rp.nextDate, active: rp.active,
        })
        .from(rp)
        .innerJoin(p, eq(p.id, rp.productId))
        .where(eq(rp.customerId, user.userId))
        .orderBy(asc(rp.createdAt)),
    );
  }

  async createPlan(user: AuthUser, input: PlanCreateInput) {
    const tomorrow = addDays(uaeToday(), 1);
    await this.tdb.withTenant(user.tenantId, async (tx) => {
      const [prod] = await tx.select({ id: p.id }).from(p).where(and(eq(p.id, input.productId), eq(p.active, true)));
      if (!prod) throw new UnprocessableEntityException("Product unavailable");
      const [{ n } = { n: 0 }] = await tx.select({ n: sql<number>`count(*)::int` }).from(rp).where(and(eq(rp.customerId, user.userId), eq(rp.active, true)));
      if (n >= 5) throw new UnprocessableEntityException("You can have up to 5 repeat deliveries");
      const [row] = await tx
        .insert(rp)
        .values({ ...input, tenantId: user.tenantId, customerId: user.userId, nextDate: nextWeekday(tomorrow, input.weekday) })
        .returning();
      await audit(tx, user, "create", "recurring_plan", row!.id, input);
    });
    // If the first delivery is tomorrow, create its order now rather than at the next hourly run.
    await this.recurring.generate(user.tenantId);
    return this.plans(user);
  }

  async updatePlan(user: AuthUser, id: string, input: PlanUpdateInput) {
    await this.tdb.withTenant(user.tenantId, async (tx) => {
      const [plan] = await tx.select().from(rp).where(and(eq(rp.id, id), eq(rp.customerId, user.userId))).for("update");
      if (!plan) throw new NotFoundException("Plan not found");
      const resume = input.active === true && !plan.active;
      await tx
        .update(rp)
        .set({ ...input, ...(resume ? { nextDate: nextWeekday(addDays(uaeToday(), 1), plan.weekday) } : {}) })
        .where(eq(rp.id, id));
      await audit(tx, user, "update", "recurring_plan", id, input);
    });
    if (input.active) await this.recurring.generate(user.tenantId);
    return this.plans(user);
  }
}

@Controller("me")
@CustomerRoute()
export class MeController {
  constructor(
    @Inject(MeService) private readonly svc: MeService,
    @Inject(ProductsService) private readonly productsSvc: ProductsService,
  ) {}

  @Get()
  home(@CurrentUser() user: AuthUser) {
    return this.svc.home(user);
  }

  @Get("products")
  products(@CurrentUser() user: AuthUser) {
    return this.svc.products(user);
  }

  @Get("products/:id/image")
  @Header("cache-control", "private, max-age=86400")
  productImage(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.productsSvc.image(user.tenantId, id, true);
  }

  @Get("orders")
  orders(@CurrentUser() user: AuthUser) {
    return this.svc.ordersList(user);
  }

  @Post("orders")
  createOrder(@CurrentUser() user: AuthUser, @Body(new ZodPipe(myOrderCreateSchema)) body: MyOrderCreateInput) {
    return this.svc.createOrder(user, body);
  }

  @Post("orders/:id/cancel")
  @HttpCode(200)
  cancel(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.cancelOrder(user, id);
  }

  @Get("plans")
  plans(@CurrentUser() user: AuthUser) {
    return this.svc.plans(user);
  }

  @Post("plans")
  createPlan(@CurrentUser() user: AuthUser, @Body(new ZodPipe(planCreateSchema)) body: PlanCreateInput) {
    return this.svc.createPlan(user, body);
  }

  @Patch("plans/:id")
  updatePlan(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodPipe(planUpdateSchema)) body: PlanUpdateInput) {
    return this.svc.updatePlan(user, id, body);
  }
}
