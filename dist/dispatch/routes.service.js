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
import { ConflictException, ForbiddenException, Inject, Injectable, NotFoundException, UnprocessableEntityException } from "@nestjs/common";
import { and, asc, eq, inArray, notInArray, sql } from "drizzle-orm";
import { schema } from "@water-os/db";
import { normalisePhone } from "@water-os/validation";
import { audit } from "../common/audit.js";
import { TenantDb } from "../db/db.module.js";
import { MessagesService } from "../messaging/messages.js";
import { OrdersService } from "../orders/orders.service.js";
import { planRoute, routeKm } from "./optimise.js";
const { deliveryRoutes: r, routeStops: rs, orders: o, orderItems: oi, customers: c, vehicles: v, users: u, depots: d, products: p, vanStockMovements: vsm, vanReconciliations: vr, } = schema;
const pointOf = (lat, lng) => (lat != null && lng != null ? { lat, lng } : null);
const isDone = (status) => ["delivered", "failed", "cancelled"].includes(status);
const round1 = (n) => Math.round(n * 10) / 10;
// Written with explicit table names: Drizzle drops the table prefix when a query
// reads a single table, which would make the inner "id" bind to order_items.
const qtyOf = sql `(select coalesce(sum(oi_q.quantity),0)::int from order_items oi_q where oi_q.order_id = "orders"."id")`;
let RoutesService = class RoutesService {
    tdb;
    messages;
    orders;
    constructor(tdb, messages, orders) {
        this.tdb = tdb;
        this.messages = messages;
        this.orders = orders;
    }
    /** Routes for a day with their load, plus that day's orders not yet on a route. */
    board(user, date) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const routes = await tx
                .select({
                id: r.id, code: r.code, status: r.status, routeDate: r.routeDate,
                vehicleId: v.id, vehicle: v.code, capacity: v.capacity, driverId: u.id, driver: u.name, depot: d.name, depotAr: d.nameAr,
                depotLat: d.latitude, depotLng: d.longitude,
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
                .where(and(eq(o.deliveryDate, date), inArray(o.status, ["new", "scheduled", "failed"]), sql `not exists (select 1 from ${rs} where ${rs.orderId} = ${o.id})`))
                .orderBy(asc(c.area), asc(o.slot));
            return {
                date,
                routes: routes.map(({ depotLat, depotLng, ...rt }) => {
                    const own = stops.filter((s) => s.routeId === rt.id);
                    return {
                        ...rt,
                        load: own.reduce((n, s) => n + s.quantity, 0),
                        km: round1(routeKm(pointOf(depotLat, depotLng), own.map(toPlan))),
                        missingLocation: own.filter((s) => s.latitude == null || s.longitude == null).length,
                        stops: own,
                    };
                }),
                unassigned,
            };
        });
    }
    stopsFor(tx, routeIds) {
        return tx
            .select({
            id: rs.id, routeId: rs.routeId, sequence: rs.sequence, orderId: o.id, orderNumber: o.orderNumber, status: o.status, slot: o.slot,
            customerId: c.id, customerCode: c.code, customer: c.name, customerAr: c.nameAr, address: c.address, area: c.area, phone: c.phone, quantity: qtyOf,
            latitude: c.latitude, longitude: c.longitude,
        })
            .from(rs)
            .innerJoin(o, eq(o.id, rs.orderId))
            .innerJoin(c, eq(c.id, o.customerId))
            .where(inArray(rs.routeId, routeIds))
            .orderBy(asc(rs.routeId), asc(rs.sequence));
    }
    create(user, input) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [van] = await tx.select().from(v).where(and(eq(v.id, input.vehicleId), eq(v.active, true)));
            if (!van)
                throw new UnprocessableEntityException("Van not found");
            const [driver] = await tx.select().from(u).where(and(eq(u.id, input.driverId), eq(u.role, "driver"), eq(u.active, true)));
            if (!driver)
                throw new UnprocessableEntityException("Driver not found");
            const clash = await tx
                .select({ id: r.id })
                .from(r)
                .where(and(eq(r.routeDate, input.routeDate), sql `(${r.vehicleId} = ${van.id} or ${r.driverId} = ${driver.id})`));
            if (clash.length)
                throw new ConflictException("That van or driver already has a route on this day");
            const [row] = await tx
                .insert(r)
                .values({ tenantId: user.tenantId, code: input.code, routeDate: input.routeDate, vehicleId: van.id, driverId: driver.id, depotId: input.depotId ?? van.depotId })
                .returning();
            await audit(tx, user, "create", "route", row.id);
            return row;
        });
    }
    async loadRoute(tx, id) {
        const [route] = await tx.select({ route: r, capacity: v.capacity }).from(r).innerJoin(v, eq(v.id, r.vehicleId)).where(eq(r.id, id)).for("update", { of: r });
        if (!route)
            throw new NotFoundException("Route not found");
        return route;
    }
    /** Adds orders to the end of a route, checking the date, status and van capacity. */
    assign(user, id, orderIds) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const { route, capacity } = await this.loadRoute(tx, id);
            if (route.status === "completed")
                throw new ConflictException("Route is completed");
            const ids = [...new Set(orderIds)];
            const rows = await tx.select({ id: o.id, number: o.orderNumber, date: o.deliveryDate, status: o.status, quantity: qtyOf }).from(o).where(inArray(o.id, ids));
            if (rows.length !== ids.length)
                throw new UnprocessableEntityException("One or more orders were not found");
            for (const row of rows) {
                if (row.date !== route.routeDate)
                    throw new UnprocessableEntityException(`${row.number} is for ${row.date}, not ${route.routeDate}`);
                if (!["new", "scheduled", "failed"].includes(row.status))
                    throw new UnprocessableEntityException(`${row.number} is ${row.status}`);
            }
            const taken = await tx.select({ orderId: rs.orderId }).from(rs).where(inArray(rs.orderId, ids));
            if (taken.length)
                throw new ConflictException("One or more orders are already on a route");
            const [current] = await tx
                .select({ load: sql `coalesce(sum(${oi.quantity}),0)::int` })
                .from(rs)
                .leftJoin(oi, eq(oi.orderId, rs.orderId))
                .where(eq(rs.routeId, id));
            const [seq] = await tx.select({ n: sql `coalesce(max(${rs.sequence}),0)::int` }).from(rs).where(eq(rs.routeId, id));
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
    unassign(user, id, orderId) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const { route } = await this.loadRoute(tx, id);
            const [stop] = await tx.select({ id: rs.id, status: o.status }).from(rs).innerJoin(o, eq(o.id, rs.orderId)).where(and(eq(rs.routeId, id), eq(rs.orderId, orderId)));
            if (!stop)
                throw new NotFoundException("Order is not on this route");
            if (stop.status === "delivered")
                throw new ConflictException("Delivered orders stay on their route");
            await tx.delete(rs).where(eq(rs.id, stop.id));
            if (stop.status !== "cancelled" && stop.status !== "failed")
                await tx.update(o).set({ status: "new" }).where(eq(o.id, orderId));
            await this.renumber(tx, id);
            await audit(tx, user, "unassign", "route", route.id, { orderId });
            return { removed: orderId };
        });
    }
    /** Sets the visiting order. orderIds must be exactly the route's current orders. */
    reorder(user, id, orderIds) {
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
    /**
     * Adds a brand-new stop: creates the order for the route's day and puts it on the
     * route, at the end or at `position`. On a started route the customer gets the
     * delivery code straight away, as they would have when the van left.
     */
    async addStop(user, id, input) {
        const result = await this.tdb.withTenant(user.tenantId, async (tx) => {
            const { route, capacity } = await this.loadRoute(tx, id);
            if (route.status === "completed")
                throw new ConflictException("Route is completed");
            const orderId = await this.orders.insertOrder(tx, user.tenantId, user.userId, {
                customerId: input.customerId, channel: input.channel, deliveryDate: route.routeDate, slot: input.slot || undefined, notes: input.notes || undefined, items: input.items,
            });
            const adding = input.items.reduce((n, i) => n + i.quantity, 0);
            const load = await this.loadOf(tx, id);
            if (load + adding > capacity)
                throw new UnprocessableEntityException(`Van capacity is ${capacity}; this would load ${load + adding}`);
            const [seq] = await tx.select({ n: sql `coalesce(max(${rs.sequence}),0)::int` }).from(rs).where(eq(rs.routeId, id));
            await tx.insert(rs).values({ tenantId: user.tenantId, routeId: id, orderId, sequence: (seq?.n ?? 0) + 1 });
            const going = route.status === "in_progress";
            const [order] = await tx
                .update(o)
                .set({ status: going ? "out_for_delivery" : "scheduled" })
                .where(eq(o.id, orderId))
                .returning({ id: o.id, number: o.orderNumber, customerId: o.customerId, otp: o.deliveryOtp });
            if (input.position)
                await this.placeAt(tx, id, orderId, input.position);
            await audit(tx, user, "add_stop", "route", id, { orderId, position: input.position ?? null });
            if (!going)
                return { orderId, orderNumber: order.number, notify: null };
            const [person] = await tx.select({ phone: c.phone }).from(c).where(eq(c.id, order.customerId));
            const [tenant] = await tx.select({ name: schema.tenants.name }).from(schema.tenants);
            return { orderId, orderNumber: order.number, notify: { ...order, phone: person.phone, tenant: tenant.name } };
        });
        const n = result.notify;
        if (n) {
            await this.messages.send(user.tenantId, {
                channel: "whatsapp", to: normalisePhone(n.phone), template: "out_for_delivery", customerId: n.customerId, orderId: n.id,
                body: `${n.tenant}: your water (${n.number}) is on its way today. Give the driver this code when it arrives: ${n.otp}`,
            });
        }
        return { orderId: result.orderId, orderNumber: result.orderNumber };
    }
    /** Changes an open stop: slot, note, items (re-priced, within van capacity) or its place on the route. */
    updateStop(user, id, orderId, input) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const { route, capacity } = await this.loadRoute(tx, id);
            if (route.status === "completed")
                throw new ConflictException("Route is completed");
            const stop = await this.openStop(tx, id, orderId);
            if (input.items) {
                const adding = input.items.reduce((n, i) => n + i.quantity, 0);
                const others = (await this.loadOf(tx, id)) - stop.quantity;
                if (others + adding > capacity)
                    throw new UnprocessableEntityException(`Van capacity is ${capacity}; this would load ${others + adding}`);
                await this.orders.replaceLines(tx, user.tenantId, orderId, input.items);
            }
            const set = {};
            if (input.slot !== undefined)
                set.slot = input.slot || null;
            if (input.notes !== undefined)
                set.notes = input.notes || null;
            if (Object.keys(set).length)
                await tx.update(o).set(set).where(eq(o.id, orderId));
            if (input.position)
                await this.placeAt(tx, id, orderId, input.position);
            await audit(tx, user, "edit_stop", "route", id, { orderId, ...input });
            return { ok: true };
        });
    }
    /** Deletes a stop: the order is cancelled with a reason and leaves the route. Delivered stops stay. */
    cancelStop(user, id, orderId, reason) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const { route } = await this.loadRoute(tx, id);
            if (route.status === "completed")
                throw new ConflictException("Route is completed");
            const [stop] = await tx
                .select({ id: rs.id, status: o.status })
                .from(rs)
                .innerJoin(o, eq(o.id, rs.orderId))
                .where(and(eq(rs.routeId, id), eq(rs.orderId, orderId)))
                .for("update", { of: o });
            if (!stop)
                throw new NotFoundException("Order is not on this route");
            if (stop.status === "delivered")
                throw new ConflictException("Delivered orders stay on their route");
            await tx.delete(rs).where(eq(rs.id, stop.id));
            await tx.update(o).set({ status: "cancelled", statusReason: reason }).where(eq(o.id, orderId));
            await this.renumber(tx, id);
            await audit(tx, user, "cancel_stop", "route", id, { orderId, from: stop.status, reason });
            return { cancelled: orderId };
        });
    }
    /** A stop that can still be changed: on this route and not delivered, failed or cancelled. */
    async openStop(tx, routeId, orderId) {
        const [stop] = await tx
            .select({ status: o.status, quantity: qtyOf })
            .from(rs)
            .innerJoin(o, eq(o.id, rs.orderId))
            .where(and(eq(rs.routeId, routeId), eq(rs.orderId, orderId)))
            .for("update", { of: o });
        if (!stop)
            throw new NotFoundException("Order is not on this route");
        if (isDone(stop.status))
            throw new ConflictException(`This stop is ${stop.status} and can't be changed`);
        return stop;
    }
    /** Bottles currently planned on a route. */
    async loadOf(tx, routeId) {
        const [row] = await tx
            .select({ load: sql `coalesce(sum(${oi.quantity}),0)::int` })
            .from(rs)
            .leftJoin(oi, eq(oi.orderId, rs.orderId))
            .where(eq(rs.routeId, routeId));
        return row?.load ?? 0;
    }
    /** Moves one stop to a 1-based position (clamped to the route) and renumbers the rest. */
    async placeAt(tx, routeId, orderId, position) {
        const stops = await tx.select({ id: rs.id, orderId: rs.orderId }).from(rs).where(eq(rs.routeId, routeId)).orderBy(asc(rs.sequence));
        const moving = stops.find((s) => s.orderId === orderId);
        const rest = stops.filter((s) => s !== moving);
        rest.splice(Math.min(Math.max(position, 1), stops.length) - 1, 0, moving);
        for (const [i, s] of rest.entries())
            await tx.update(rs).set({ sequence: i + 1 }).where(eq(rs.id, s.id));
    }
    async renumber(tx, id) {
        const stops = await tx.select({ id: rs.id }).from(rs).where(eq(rs.routeId, id)).orderBy(asc(rs.sequence));
        for (const [i, s] of stops.entries())
            await tx.update(rs).set({ sequence: i + 1 }).where(eq(rs.id, s.id));
    }
    /** Van leaves the depot: scheduled orders on the route go out for delivery, and their customers get the delivery code. */
    async start(user, id) {
        const notify = await this.tdb.withTenant(user.tenantId, async (tx) => {
            const { route } = await this.loadRoute(tx, id);
            this.assertCanDrive(user, route.driverId);
            if (route.status !== "planned")
                throw new ConflictException(`Route is ${route.status}`);
            await tx.update(r).set({ status: "in_progress", startedAt: new Date() }).where(eq(r.id, id));
            const ids = (await tx.select({ orderId: rs.orderId }).from(rs).where(eq(rs.routeId, id))).map((x) => x.orderId);
            const going = ids.length
                ? await tx
                    .update(o)
                    .set({ status: "out_for_delivery" })
                    .where(and(inArray(o.id, ids), inArray(o.status, ["new", "scheduled"])))
                    .returning({ id: o.id, customerId: o.customerId, otp: o.deliveryOtp, number: o.orderNumber })
                : [];
            await audit(tx, user, "start", "route", id);
            const people = going.length ? await tx.select({ id: c.id, phone: c.phone }).from(c).where(inArray(c.id, going.map((g) => g.customerId))) : [];
            const [tenant] = await tx.select({ name: schema.tenants.name }).from(schema.tenants);
            return going.map((g) => ({ ...g, phone: people.find((x) => x.id === g.customerId).phone, tenant: tenant.name }));
        });
        for (const n of notify) {
            await this.messages.send(user.tenantId, {
                channel: "whatsapp", to: normalisePhone(n.phone), template: "out_for_delivery", customerId: n.customerId, orderId: n.id,
                body: `${n.tenant}: your water (${n.number}) is on its way today. Give the driver this code when it arrives: ${n.otp}`,
            });
        }
        return { status: "in_progress" };
    }
    complete(user, id) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const { route } = await this.loadRoute(tx, id);
            this.assertCanDrive(user, route.driverId);
            if (route.status !== "in_progress")
                throw new ConflictException(`Route is ${route.status}`);
            const open = await tx
                .select({ n: sql `count(*)::int` })
                .from(rs)
                .innerJoin(o, eq(o.id, rs.orderId))
                .where(and(eq(rs.routeId, id), notInArray(o.status, ["delivered", "failed", "cancelled"])));
            if ((open[0]?.n ?? 0) > 0)
                throw new ConflictException(`${open[0].n} stops are still open`);
            await tx.update(r).set({ status: "completed", completedAt: new Date() }).where(eq(r.id, id));
            await audit(tx, user, "complete", "route", id);
            return { status: "completed" };
        });
    }
    assertCanDrive(user, driverId) {
        if (user.role === "driver" && user.userId !== driverId)
            throw new ForbiddenException("This is not your route");
    }
    /** The signed-in driver's routes for a day, with everything needed at the door except the delivery code. */
    driverDay(user, date) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const routes = await tx
                .select({ id: r.id, code: r.code, status: r.status, routeDate: r.routeDate, vehicle: v.code, capacity: v.capacity, depot: d.name, depotAr: d.nameAr })
                .from(r)
                .innerJoin(v, eq(v.id, r.vehicleId))
                .leftJoin(d, eq(d.id, r.depotId))
                .where(and(eq(r.routeDate, date), eq(r.driverId, user.userId)))
                .orderBy(asc(r.code));
            if (!routes.length)
                return { date, routes: [] };
            const stops = await this.stopsFor(tx, routes.map((x) => x.id));
            const items = await tx
                .select({ orderId: oi.orderId, productId: p.id, product: p.name, productAr: p.nameAr, isReturnable: p.isReturnable, quantity: oi.quantity })
                .from(oi)
                .innerJoin(p, eq(p.id, oi.productId))
                .where(inArray(oi.orderId, stops.map((s) => s.orderId)));
            const held = await tx
                .select({ customerId: schema.bottleMovements.customerId, productId: schema.bottleMovements.productId, n: sql `sum(${schema.bottleMovements.quantity})::int` })
                .from(schema.bottleMovements)
                .where(inArray(schema.bottleMovements.customerId, [...new Set(stops.map((s) => s.customerId))]))
                .groupBy(schema.bottleMovements.customerId, schema.bottleMovements.productId);
            const stock = new Map();
            for (const rt of routes)
                stock.set(rt.id, await this.stockLines(tx, rt.id));
            return {
                date,
                routes: routes.map((rt) => ({
                    ...rt,
                    stock: stock.get(rt.id).map((l) => ({ productId: l.productId, product: l.product, productAr: l.productAr, isReturnable: l.isReturnable, loaded: l.loaded, delivered: l.delivered, onVanFull: l.expectedFull, onVanEmpty: l.expectedEmpty })),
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
    /**
     * Re-orders the stops that are still to be visited to shorten the drive, keeping
     * delivery-slot order. Finished stops keep their place at the front.
     */
    optimise(user, id) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const { route } = await this.loadRoute(tx, id);
            if (route.status === "completed")
                throw new ConflictException("Route is completed");
            const [depot] = route.depotId ? await tx.select({ lat: d.latitude, lng: d.longitude }).from(d).where(eq(d.id, route.depotId)) : [];
            const depotAt = pointOf(depot?.lat, depot?.lng);
            const stops = await this.stopsFor(tx, [id]);
            const done = stops.filter((s) => isDone(s.status));
            const open = stops.filter((s) => !isDone(s.status));
            // Once the van is out, plan from the last finished stop with a known location.
            const lastDone = [...done].reverse().find((s) => s.latitude != null && s.longitude != null);
            const from = route.status === "in_progress" && lastDone ? pointOf(lastDone.latitude, lastDone.longitude) : depotAt;
            const plan = planRoute(from, open.map(toPlan));
            const order = [...done.map((s) => s.orderId), ...plan.order];
            for (const [i, orderId] of order.entries()) {
                await tx.update(rs).set({ sequence: i + 1 }).where(and(eq(rs.routeId, id), eq(rs.orderId, orderId)));
            }
            const byId = new Map(stops.map((s) => [s.orderId, s]));
            const beforeKm = round1(routeKm(depotAt, stops.map(toPlan)));
            const afterKm = round1(routeKm(depotAt, order.map((x) => toPlan(byId.get(x)))));
            const missingLocation = open.filter((s) => s.latitude == null || s.longitude == null).length;
            await audit(tx, user, "optimise", "route", id, { beforeKm, afterKm, orderIds: order });
            return { orderIds: order, beforeKm, afterKm, missingLocation };
        });
    }
    /** Per product: what the route's orders need, what was loaded, handed over and collected, and what should be on the van now. */
    async stockLines(tx, routeId) {
        const moves = await tx
            .select({
            productId: vsm.productId,
            loaded: sql `coalesce(sum(${vsm.fullChange}) filter (where ${vsm.kind} = 'loaded'), 0)::int`,
            delivered: sql `coalesce(-sum(${vsm.fullChange}) filter (where ${vsm.kind} = 'delivered'), 0)::int`,
            collected: sql `coalesce(sum(${vsm.emptyChange}), 0)::int`,
        })
            .from(vsm)
            .where(eq(vsm.routeId, routeId))
            .groupBy(vsm.productId);
        const ordered = await tx
            .select({ productId: oi.productId, n: sql `sum(${oi.quantity})::int` })
            .from(rs)
            .innerJoin(o, eq(o.id, rs.orderId))
            .innerJoin(oi, eq(oi.orderId, o.id))
            .where(and(eq(rs.routeId, routeId), notInArray(o.status, ["cancelled"])))
            .groupBy(oi.productId);
        const counts = await tx.select().from(vr).where(eq(vr.routeId, routeId));
        const ids = [...new Set([...moves.map((m) => m.productId), ...ordered.map((x) => x.productId), ...counts.map((x) => x.productId)])];
        if (!ids.length)
            return [];
        const prods = await tx.select().from(p).where(inArray(p.id, ids)).orderBy(asc(p.sku));
        return prods.map((prod) => {
            const m = moves.find((x) => x.productId === prod.id);
            const count = counts.find((x) => x.productId === prod.id);
            const loaded = m?.loaded ?? 0;
            const delivered = m?.delivered ?? 0;
            const expectedFull = count ? count.expectedFull : loaded - delivered;
            const expectedEmpty = count ? count.expectedEmpty : prod.isReturnable ? (m?.collected ?? 0) : 0;
            const varianceFull = count ? count.countedFull - count.expectedFull : null;
            const varianceEmpty = count ? count.countedEmpty - count.expectedEmpty : null;
            // A missing full bottle costs its price; a missing empty costs its deposit.
            const shortageValue = count
                ? Math.max(0, -(varianceFull ?? 0)) * Number(prod.unitPrice) + Math.max(0, -(varianceEmpty ?? 0)) * Number(prod.depositAmount)
                : 0;
            return {
                productId: prod.id, sku: prod.sku, product: prod.name, productAr: prod.nameAr, isReturnable: prod.isReturnable,
                ordered: ordered.find((x) => x.productId === prod.id)?.n ?? 0,
                loaded, delivered, collected: prod.isReturnable ? (m?.collected ?? 0) : 0,
                expectedFull, expectedEmpty,
                countedFull: count?.countedFull ?? null, countedEmpty: count?.countedEmpty ?? null,
                varianceFull, varianceEmpty, shortageValue: shortageValue.toFixed(2),
            };
        });
    }
    /** Van stock for a route, with the end-of-day count once it has been done. */
    stock(user, id) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [route] = await tx
                .select({ id: r.id, code: r.code, status: r.status, routeDate: r.routeDate, vehicle: v.code, capacity: v.capacity, driver: u.name, depot: d.name, depotAr: d.nameAr })
                .from(r)
                .innerJoin(v, eq(v.id, r.vehicleId))
                .innerJoin(u, eq(u.id, r.driverId))
                .leftJoin(d, eq(d.id, r.depotId))
                .where(eq(r.id, id));
            if (!route)
                throw new NotFoundException("Route not found");
            const lines = await this.stockLines(tx, id);
            const [rec] = await tx
                .select({ at: vr.createdAt, note: vr.note, by: u.name })
                .from(vr)
                .leftJoin(u, eq(u.id, vr.recordedBy))
                .where(eq(vr.routeId, id))
                .limit(1);
            const loads = await tx
                .select({ id: vsm.id, productId: vsm.productId, full: vsm.fullChange, note: vsm.note, at: vsm.createdAt, by: u.name })
                .from(vsm)
                .leftJoin(u, eq(u.id, vsm.recordedBy))
                .where(and(eq(vsm.routeId, id), eq(vsm.kind, "loaded")))
                .orderBy(asc(vsm.createdAt));
            return {
                route,
                lines,
                loads,
                onVan: lines.reduce((n, l) => n + l.expectedFull, 0),
                reconciled: rec ? { at: rec.at, note: rec.note, by: rec.by, shortageValue: lines.reduce((n, l) => n + Number(l.shortageValue), 0).toFixed(2) } : null,
            };
        });
    }
    /** Records stock put on the van at the depot. Can be topped up until the end-of-day count. */
    load(user, id, input) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const { route, capacity } = await this.loadRoute(tx, id);
            if (route.status === "completed")
                throw new ConflictException("Route is completed; count the van instead");
            const lines = input.lines.filter((l) => l.full > 0);
            const ids = [...new Set(lines.map((l) => l.productId))];
            if (ids.length !== lines.length)
                throw new UnprocessableEntityException("List each product once");
            const prods = await tx.select({ id: p.id }).from(p).where(and(inArray(p.id, ids), eq(p.active, true)));
            if (prods.length !== ids.length)
                throw new UnprocessableEntityException("One or more products are unavailable");
            const [cur] = await tx.select({ n: sql `coalesce(sum(${vsm.fullChange}),0)::int` }).from(vsm).where(eq(vsm.routeId, id));
            const after = (cur?.n ?? 0) + lines.reduce((n, l) => n + l.full, 0);
            if (after > capacity)
                throw new UnprocessableEntityException(`Van capacity is ${capacity}; this would put ${after} on the van`);
            await tx.insert(vsm).values(lines.map((l) => ({ tenantId: user.tenantId, routeId: id, productId: l.productId, kind: "loaded", fullChange: l.full, note: input.note, recordedBy: user.userId })));
            await audit(tx, user, "load", "route", id, input);
            return { onVan: after };
        });
    }
    /** End-of-day count at the depot. Stores expected against counted per product; done once per route. */
    reconcile(user, id, input) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const { route } = await this.loadRoute(tx, id);
            if (route.status !== "completed")
                throw new ConflictException("Finish the route before counting the van");
            const [already] = await tx.select({ id: vr.id }).from(vr).where(eq(vr.routeId, id)).limit(1);
            if (already)
                throw new ConflictException("This van has already been counted");
            const lines = await this.stockLines(tx, id);
            const given = new Map(input.lines.map((l) => [l.productId, l]));
            if (given.size !== input.lines.length)
                throw new UnprocessableEntityException("List each product once");
            const missing = lines.filter((l) => (l.loaded > 0 || l.collected > 0) && !given.has(l.productId));
            if (missing.length)
                throw new UnprocessableEntityException(`Count every product on the van: ${missing.map((l) => l.sku).join(", ")}`);
            const extra = [...given.keys()].filter((pid) => !lines.some((l) => l.productId === pid));
            if (extra.length) {
                const known = await tx.select({ id: p.id }).from(p).where(inArray(p.id, extra));
                if (known.length !== extra.length)
                    throw new UnprocessableEntityException("Unknown product");
            }
            const rows = [...given.values()].map((g) => {
                const l = lines.find((x) => x.productId === g.productId);
                return {
                    tenantId: user.tenantId, routeId: id, productId: g.productId,
                    expectedFull: l?.expectedFull ?? 0, expectedEmpty: l?.expectedEmpty ?? 0,
                    countedFull: g.countedFull, countedEmpty: g.countedEmpty, note: input.note, recordedBy: user.userId,
                };
            });
            await tx.insert(vr).values(rows);
            await audit(tx, user, "reconcile", "route", id, input);
            return { ok: true };
        });
    }
};
RoutesService = __decorate([
    Injectable(),
    __param(0, Inject(TenantDb)),
    __param(1, Inject(MessagesService)),
    __param(2, Inject(OrdersService)),
    __metadata("design:paramtypes", [TenantDb,
        MessagesService,
        OrdersService])
], RoutesService);
export { RoutesService };
function toPlan(s) {
    return { id: s.orderId, point: pointOf(s.latitude, s.longitude), slot: s.slot };
}
//# sourceMappingURL=routes.service.js.map