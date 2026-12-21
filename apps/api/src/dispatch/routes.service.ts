import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { and, asc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { schema } from "@water-os/db";
import type { RouteCreateInput } from "@water-os/validation";
import { audit } from "../common/audit.js";
import type { AuthUser } from "../common/auth-context.js";
import { TenantDb, type Tx } from "../db/db.module.js";

const { deliveryRoutes: r, routeStops: rs, orders: o, orderItems: oi, customers: c, vehicles: v, users: u, depots: d, products: p } = schema;

// Written with explicit table names: Drizzle drops the table prefix when a query
// reads a single table, which would make the inner "id" bind to order_items.
const qtyOf = sql<number>`(select coalesce(sum(oi_q.quantity),0)::int from order_items oi_q where oi_q.order_id = "orders"."id")`;

@Injectable()
export class RoutesService {
  constructor(@Inject(TenantDb) private readonly tdb: TenantDb) {}

  /** Routes for a day with their load, plus that day's orders not yet on a route. */
  board(user: AuthUser, date: string) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const routes = await tx
        .select({
          id: r.id, code: r.code, status: r.status, routeDate: r.routeDate,
          vehicleId: v.id, vehicle: v.code, capacity: v.capacity, driverId: u.id, driver: u.name, depot: d.name, depotAr: d.nameAr,
        })
        .from(r)
        .innerJoin(v, eq(v.id, r.vehicleId))
        .innerJoin(u, eq(u.id, r.driverId))
        .leftJoin(d, eq(d.id, r.depotId))
        .where(eq(r.routeDate, date))
        .orderBy(asc(r.code));
      const stops = routes.length ? await this.stopsFor(tx, routes.map((x) => x.id)) : [];
      const unassigned = await tx
        .select({ id: o.id, orderNumber: o.orderNumber, status: o.status, slot: o.slot, customer: c.name, customerAr: c.nameAr, area: c.area, quantity: qtyOf })
        .from(o)
        .innerJoin(c, eq(c.id, o.customerId))
        .where(and(
          eq(o.deliveryDate, date),
          inArray(o.status, ["new", "scheduled", "failed"]),
          sql`not exists (select 1 from ${rs} where ${rs.orderId} = ${o.id})`,
        ))
        .orderBy(asc(c.area), asc(o.slot));
      return {
        date,
        routes: routes.map((rt) => {
          const own = stops.filter((s) => s.routeId === rt.id);
          return { ...rt, load: own.reduce((n, s) => n + s.quantity, 0), stops: own };
        }),
        unassigned,
      };
    });
  }

  private stopsFor(tx: Tx, routeIds: string[]) {
    return tx
      .select({
        id: rs.id, routeId: rs.routeId, sequence: rs.sequence, orderId: o.id, orderNumber: o.orderNumber, status: o.status, slot: o.slot,
        customerId: c.id, customerCode: c.code, customer: c.name, customerAr: c.nameAr, address: c.address, area: c.area, phone: c.phone, quantity: qtyOf,
      })
      .from(rs)
      .innerJoin(o, eq(o.id, rs.orderId))
      .innerJoin(c, eq(c.id, o.customerId))
      .where(inArray(rs.routeId, routeIds))
      .orderBy(asc(rs.routeId), asc(rs.sequence));
  }

  create(user: AuthUser, input: RouteCreateInput) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [van] = await tx.select().from(v).where(and(eq(v.id, input.vehicleId), eq(v.active, true)));
      if (!van) throw new UnprocessableEntityException("Van not found");
      const [driver] = await tx.select().from(u).where(and(eq(u.id, input.driverId), eq(u.role, "driver"), eq(u.active, true)));
      if (!driver) throw new UnprocessableEntityException("Driver not found");
      const clash = await tx
        .select({ id: r.id })
        .from(r)
        .where(and(eq(r.routeDate, input.routeDate), sql`(${r.vehicleId} = ${van.id} or ${r.driverId} = ${driver.id})`));
      if (clash.length) throw new ConflictException("That van or driver already has a route on this day");
      const [row] = await tx
        .insert(r)
        .values({ tenantId: user.tenantId, code: input.code, routeDate: input.routeDate, vehicleId: van.id, driverId: driver.id, depotId: input.depotId ?? van.depotId })
        .returning();
      await audit(tx, user, "create", "route", row!.id);
      return row!;
    });
  }

  private async loadRoute(tx: Tx, id: string) {
    const [route] = await tx.select({ route: r, capacity: v.capacity }).from(r).innerJoin(v, eq(v.id, r.vehicleId)).where(eq(r.id, id)).for("update", { of: r });
    if (!route) throw new NotFoundException("Route not found");
    return route;
  }

  /** Adds orders to the end of a route, checking the date, status and van capacity. */
  assign(user: AuthUser, id: string, orderIds: string[]) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const { route, capacity } = await this.loadRoute(tx, id);
      if (route.status === "completed") throw new ConflictException("Route is completed");
      const ids = [...new Set(orderIds)];
      const rows = await tx.select({ id: o.id, number: o.orderNumber, date: o.deliveryDate, status: o.status, quantity: qtyOf }).from(o).where(inArray(o.id, ids));
      if (rows.length !== ids.length) throw new UnprocessableEntityException("One or more orders were not found");
      for (const row of rows) {
        if (row.date !== route.routeDate) throw new UnprocessableEntityException(`${row.number} is for ${row.date}, not ${route.routeDate}`);
        if (!["new", "scheduled", "failed"].includes(row.status)) throw new UnprocessableEntityException(`${row.number} is ${row.status}`);
      }
      const taken = await tx.select({ orderId: rs.orderId }).from(rs).where(inArray(rs.orderId, ids));
      if (taken.length) throw new ConflictException("One or more orders are already on a route");

      const [current] = await tx
        .select({ load: sql<number>`coalesce(sum(${oi.quantity}),0)::int` })
        .from(rs)
        .leftJoin(oi, eq(oi.orderId, rs.orderId))
        .where(eq(rs.routeId, id));
      const [seq] = await tx.select({ n: sql<number>`coalesce(max(${rs.sequence}),0)::int` }).from(rs).where(eq(rs.routeId, id));
      const adding = rows.reduce((n, x) => n + x.quantity, 0);
      if ((current?.load ?? 0) + adding > capacity) {
        throw new UnprocessableEntityException(`Van capacity is ${capacity}; this would load ${(current?.load ?? 0) + adding}`);
      }
      // Keep the caller's order of ids.
      await tx.insert(rs).values(ids.map((orderId, i) => ({ tenantId: user.tenantId, routeId: id, orderId, sequence: (seq?.n ?? 0) + i + 1 })));
      await tx
        .update(o)
        .set({ status: route.status === "in_progress" ? "out_for_delivery" : "scheduled", statusReason: null })
        .where(inArray(o.id, ids));
      await audit(tx, user, "assign", "route", id, { orderIds: ids });
      return { added: ids.length };
    });
  }

  unassign(user: AuthUser, id: string, orderId: string) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const { route } = await this.loadRoute(tx, id);
      const [stop] = await tx.select({ id: rs.id, status: o.status }).from(rs).innerJoin(o, eq(o.id, rs.orderId)).where(and(eq(rs.routeId, id), eq(rs.orderId, orderId)));
      if (!stop) throw new NotFoundException("Order is not on this route");
      if (stop.status === "delivered") throw new ConflictException("Delivered orders stay on their route");
      await tx.delete(rs).where(eq(rs.id, stop.id));
      if (stop.status !== "cancelled" && stop.status !== "failed") await tx.update(o).set({ status: "new" }).where(eq(o.id, orderId));
      await this.renumber(tx, id);
      await audit(tx, user, "unassign", "route", route.id, { orderId });
      return { removed: orderId };
    });
  }

  /** Sets the visiting order. orderIds must be exactly the route's current orders. */
  reorder(user: AuthUser, id: string, orderIds: string[]) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      await this.loadRoute(tx, id);
      const stops = await tx.select({ id: rs.id, orderId: rs.orderId }).from(rs).where(eq(rs.routeId, id));
      const have = new Set(stops.map((s) => s.orderId));
      if (orderIds.length !== stops.length || !orderIds.every((x) => have.has(x))) {
        throw new UnprocessableEntityException("Send every order on the route exactly once");
      }
      for (const [i, orderId] of orderIds.entries()) {
        await tx.update(rs).set({ sequence: i + 1 }).where(and(eq(rs.routeId, id), eq(rs.orderId, orderId)));
      }
      await audit(tx, user, "reorder", "route", id, { orderIds });
      return { ok: true };
    });
  }

  private async renumber(tx: Tx, id: string) {
    const stops = await tx.select({ id: rs.id }).from(rs).where(eq(rs.routeId, id)).orderBy(asc(rs.sequence));
    for (const [i, s] of stops.entries()) await tx.update(rs).set({ sequence: i + 1 }).where(eq(rs.id, s.id));
  }

  /** Van leaves the depot: scheduled orders on the route go out for delivery. */
  start(user: AuthUser, id: string) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const { route } = await this.loadRoute(tx, id);
      this.assertCanDrive(user, route.driverId);
      if (route.status !== "planned") throw new ConflictException(`Route is ${route.status}`);
      await tx.update(r).set({ status: "in_progress", startedAt: new Date() }).where(eq(r.id, id));
      const ids = (await tx.select({ orderId: rs.orderId }).from(rs).where(eq(rs.routeId, id))).map((x) => x.orderId);
      if (ids.length) {
        await tx.update(o).set({ status: "out_for_delivery" }).where(and(inArray(o.id, ids), inArray(o.status, ["new", "scheduled"])));
      }
      await audit(tx, user, "start", "route", id);
      return { status: "in_progress" };
    });
  }

  complete(user: AuthUser, id: string) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const { route } = await this.loadRoute(tx, id);
      this.assertCanDrive(user, route.driverId);
      if (route.status !== "in_progress") throw new ConflictException(`Route is ${route.status}`);
      const open = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(rs)
        .innerJoin(o, eq(o.id, rs.orderId))
        .where(and(eq(rs.routeId, id), notInArray(o.status, ["delivered", "failed", "cancelled"])));
      if ((open[0]?.n ?? 0) > 0) throw new ConflictException(`${open[0]!.n} stops are still open`);
      await tx.update(r).set({ status: "completed", completedAt: new Date() }).where(eq(r.id, id));
      await audit(tx, user, "complete", "route", id);
      return { status: "completed" };
    });
  }

  private assertCanDrive(user: AuthUser, driverId: string) {
    if (user.role === "driver" && user.userId !== driverId) throw new ForbiddenException("This is not your route");
  }

  /** The signed-in driver's routes for a day, with everything needed at the door except the delivery code. */
  driverDay(user: AuthUser, date: string) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const routes = await tx
        .select({ id: r.id, code: r.code, status: r.status, routeDate: r.routeDate, vehicle: v.code, capacity: v.capacity, depot: d.name, depotAr: d.nameAr })
        .from(r)
        .innerJoin(v, eq(v.id, r.vehicleId))
        .leftJoin(d, eq(d.id, r.depotId))
        .where(and(eq(r.routeDate, date), eq(r.driverId, user.userId)))
        .orderBy(asc(r.code));
      if (!routes.length) return { date, routes: [] };
      const stops = await this.stopsFor(tx, routes.map((x) => x.id));
      const items = await tx
        .select({ orderId: oi.orderId, productId: p.id, product: p.name, productAr: p.nameAr, isReturnable: p.isReturnable, quantity: oi.quantity })
        .from(oi)
        .innerJoin(p, eq(p.id, oi.productId))
        .where(inArray(oi.orderId, stops.map((s) => s.orderId)));
      const held = await tx
        .select({ customerId: schema.bottleMovements.customerId, productId: schema.bottleMovements.productId, n: sql<number>`sum(${schema.bottleMovements.quantity})::int` })
        .from(schema.bottleMovements)
        .where(inArray(schema.bottleMovements.customerId, [...new Set(stops.map((s) => s.customerId))]))
        .groupBy(schema.bottleMovements.customerId, schema.bottleMovements.productId);
      return {
        date,
        routes: routes.map((rt) => ({
          ...rt,
          stops: stops
            .filter((s) => s.routeId === rt.id)
            .map((s) => ({
              ...s,
              items: items
                .filter((i) => i.orderId === s.orderId)
                .map((i) => ({ ...i, customerHolds: held.find((h) => h.customerId === s.customerId && h.productId === i.productId)?.n ?? 0 })),
            })),
        })),
      };
    });
  }
}
