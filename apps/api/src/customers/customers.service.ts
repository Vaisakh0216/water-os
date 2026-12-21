import { Inject, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { and, desc, eq, ilike, or, sql, type SQL } from "drizzle-orm";
import { schema } from "@water-os/db";
import type { CustomerCreateInput, CustomerType, CustomerUpdateInput } from "@water-os/validation";
import { audit } from "../common/audit.js";
import type { AuthUser } from "../common/auth-context.js";
import { offset, type Page } from "../common/pagination.js";
import { TenantDb } from "../db/db.module.js";

const { customers: c, bottleMovements: bm, orders: o, products: p, depots: d } = schema;

const bottlesHeld = sql<number>`coalesce((select sum(${bm.quantity}) from ${bm} where ${bm.customerId} = ${c.id}), 0)::int`;

@Injectable()
export class CustomersService {
  constructor(@Inject(TenantDb) private readonly tdb: TenantDb) {}

  list(user: AuthUser, q: { page: number; pageSize: number; search?: string; type?: CustomerType }) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const filters: SQL[] = [];
      if (q.type) filters.push(eq(c.type, q.type));
      if (q.search) {
        const term = `%${q.search.replace(/[%_\\]/g, "\\$&")}%`;
        filters.push(or(ilike(c.name, term), ilike(c.phone, term), ilike(c.code, term), ilike(c.nameAr, term))!);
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
      const [count] = await tx.select({ n: sql<number>`count(*)::int` }).from(c).where(where);
      return { items, page: q.page, pageSize: q.pageSize, total: count?.n ?? 0 } satisfies Page<unknown>;
    });
  }

  get(user: AuthUser, id: string) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [customer] = await tx.select().from(c).where(eq(c.id, id));
      if (!customer) throw new NotFoundException("Customer not found");
      const balances = await tx
        .select({ productId: p.id, sku: p.sku, product: p.name, productAr: p.nameAr, held: sql<number>`sum(${bm.quantity})::int`, deposit: p.depositAmount })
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

  create(user: AuthUser, input: CustomerCreateInput) {
    bothOrNeither(input);
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [count] = await tx.select({ n: sql<number>`count(*)::int` }).from(c);
      const [row] = await tx
        .insert(c)
        .values({ ...input, tenantId: user.tenantId, code: `C-${1001 + (count?.n ?? 0)}` })
        .returning();
      await audit(tx, user, "create", "customer", row!.id);
      return row!;
    });
  }

  update(user: AuthUser, id: string, input: CustomerUpdateInput) {
    bothOrNeither(input);
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [row] = await tx.update(c).set(input).where(eq(c.id, id)).returning();
      if (!row) throw new NotFoundException("Customer not found");
      await audit(tx, user, "update", "customer", id, input);
      return row;
    });
  }
}

function bothOrNeither(input: { latitude?: number; longitude?: number }) {
  if ((input.latitude === undefined) !== (input.longitude === undefined)) {
    throw new UnprocessableEntityException("Enter both latitude and longitude, or neither");
  }
}
