import { Body, Controller, Get, Inject, Post, Query, UnprocessableEntityException } from "@nestjs/common";
import { and, desc, eq, sql } from "drizzle-orm";
import { schema } from "@water-os/db";
import { bottleAdjustmentSchema, movementListQuerySchema, paginationSchema, type BottleAdjustmentInput } from "@water-os/validation";
import type { z } from "zod";
import { audit } from "../common/audit.js";
import { CurrentUser, Roles, type AuthUser } from "../common/auth-context.js";
import { offset } from "../common/pagination.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { TenantDb } from "../db/db.module.js";

const { bottleMovements: bm, customers: c, products: p } = schema;

@Controller("bottles")
export class BottlesController {
  constructor(@Inject(TenantDb) private readonly tdb: TenantDb) {}

  /** Bottles with customers and deposit held, per returnable product. */
  @Get("summary")
  summary(@CurrentUser() user: AuthUser) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const byProduct = await tx
        .select({
          productId: p.id, sku: p.sku, product: p.name, productAr: p.nameAr,
          withCustomers: sql<number>`coalesce(sum(${bm.quantity}),0)::int`,
          depositHeld: sql<string>`coalesce(sum(${bm.depositAmount}),0)::numeric(14,2)`,
          deliveredToday: sql<number>`coalesce(sum(${bm.quantity}) filter (where ${bm.type} = 'delivered_full' and ${bm.occurredAt}::date = current_date),0)::int`,
          collectedToday: sql<number>`coalesce(-sum(${bm.quantity}) filter (where ${bm.type} = 'collected_empty' and ${bm.occurredAt}::date = current_date),0)::int`,
          writtenOff: sql<number>`coalesce(-sum(${bm.quantity}) filter (where ${bm.type} in ('damaged','lost')),0)::int`,
        })
        .from(p)
        .leftJoin(bm, eq(bm.productId, p.id))
        .where(eq(p.isReturnable, true))
        .groupBy(p.id)
        .orderBy(p.name);
      return { byProduct };
    });
  }

  @Get("balances")
  balances(@CurrentUser() user: AuthUser, @Query(new ZodPipe(paginationSchema)) q: z.infer<typeof paginationSchema>) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const items = await tx
        .select({
          customerId: c.id, code: c.code, name: c.name, nameAr: c.nameAr, type: c.type,
          held: sql<number>`sum(${bm.quantity})::int`,
          deposit: sql<string>`sum(${bm.depositAmount})::numeric(14,2)`,
          lastMovement: sql<string>`max(${bm.occurredAt})`,
        })
        .from(bm)
        .innerJoin(c, eq(c.id, bm.customerId))
        .groupBy(c.id)
        .orderBy(desc(sql`sum(${bm.quantity})`))
        .limit(q.pageSize)
        .offset(offset(q.page, q.pageSize));
      const [count] = await tx.select({ n: sql<number>`count(distinct ${bm.customerId})::int` }).from(bm);
      return { items, page: q.page, pageSize: q.pageSize, total: count?.n ?? 0 };
    });
  }

  @Get("movements")
  movements(@CurrentUser() user: AuthUser, @Query(new ZodPipe(movementListQuerySchema)) q: z.infer<typeof movementListQuerySchema>) {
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
  @Post("adjustments")
  @Roles("manager", "finance")
  adjust(@CurrentUser() user: AuthUser, @Body(new ZodPipe(bottleAdjustmentSchema)) body: BottleAdjustmentInput) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const quantity = body.type === "adjustment" ? body.quantity : -Math.abs(body.quantity);
      const [prod] = await tx.select().from(p).where(and(eq(p.id, body.productId), eq(p.isReturnable, true)));
      if (!prod) throw new UnprocessableEntityException("Not a returnable product");
      const [cust] = await tx.select({ id: c.id }).from(c).where(eq(c.id, body.customerId));
      if (!cust) throw new UnprocessableEntityException("Customer not found");
      const [held] = await tx
        .select({ n: sql<number>`coalesce(sum(${bm.quantity}),0)::int` })
        .from(bm)
        .where(and(eq(bm.customerId, body.customerId), eq(bm.productId, body.productId)));
      if ((held?.n ?? 0) + quantity < 0) throw new UnprocessableEntityException("Balance cannot go below zero");
      const [row] = await tx
        .insert(bm)
        .values({ tenantId: user.tenantId, customerId: body.customerId, productId: body.productId, type: body.type, quantity, note: body.note, recordedBy: user.userId })
        .returning();
      await audit(tx, user, "adjust", "bottle_movement", row!.id, body);
      return row!;
    });
  }
}
