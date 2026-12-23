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
import { and, desc, eq, inArray, sql } from "drizzle-orm";
import { schema } from "@water-os/db";
import { audit } from "../common/audit.js";
import { offset } from "../common/pagination.js";
import { TenantDb } from "../db/db.module.js";
import { FILE_STORAGE, sniffImage } from "../storage/storage.js";
const { orders: o, orderItems: oi, customers: c, products: p, bottleMovements: bm, tenants: t, deliveryProofs: dp, routeStops: rs, deliveryRoutes: r, vanStockMovements: vsm, deliveryPhotos: ph, } = schema;
/** GPS fixes at least this precise are good enough to remember as the customer's door location. */
const LEARN_LOCATION_ACCURACY_M = 50;
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_PHOTOS_PER_ORDER = 5;
/** Which status changes are allowed by hand. Delivery has its own endpoint. */
const TRANSITIONS = {
    new: ["scheduled", "out_for_delivery", "cancelled"],
    scheduled: ["out_for_delivery", "failed", "cancelled"],
    out_for_delivery: ["failed", "scheduled"],
    failed: ["scheduled", "cancelled"],
    delivered: [],
    cancelled: [],
};
const money = (n) => n.toFixed(2);
let OrdersService = class OrdersService {
    tdb;
    files;
    constructor(tdb, files) {
        this.tdb = tdb;
        this.files = files;
    }
    list(user, q) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const filters = [];
            if (q.status)
                filters.push(eq(o.status, q.status));
            if (q.deliveryDate)
                filters.push(eq(o.deliveryDate, q.deliveryDate));
            if (q.customerId)
                filters.push(eq(o.customerId, q.customerId));
            const where = filters.length ? and(...filters) : undefined;
            const items = await tx
                .select({
                id: o.id, orderNumber: o.orderNumber, status: o.status, channel: o.channel, deliveryDate: o.deliveryDate,
                slot: o.slot, totalAmount: o.totalAmount, customerId: c.id, customer: c.name, customerAr: c.nameAr,
                quantity: sql `(select coalesce(sum(${oi.quantity}),0)::int from ${oi} where ${oi.orderId} = ${o.id})`,
            })
                .from(o)
                .innerJoin(c, eq(c.id, o.customerId))
                .where(where)
                .orderBy(desc(o.deliveryDate), desc(o.createdAt))
                .limit(q.pageSize)
                .offset(offset(q.page, q.pageSize));
            const [count] = await tx.select({ n: sql `count(*)::int` }).from(o).where(where);
            return { items, page: q.page, pageSize: q.pageSize, total: count?.n ?? 0 };
        });
    }
    get(user, id) {
        return this.tdb.withTenant(user.tenantId, (tx) => this.load(tx, id, user));
    }
    async load(tx, id, user) {
        const [order] = await tx
            .select({ order: o, customer: { id: c.id, name: c.name, nameAr: c.nameAr, address: c.address, phone: c.phone } })
            .from(o)
            .innerJoin(c, eq(c.id, o.customerId))
            .where(eq(o.id, id));
        if (!order)
            throw new NotFoundException("Order not found");
        const items = await tx
            .select({ id: oi.id, productId: p.id, sku: p.sku, product: p.name, productAr: p.nameAr, isReturnable: p.isReturnable, quantity: oi.quantity, unitPrice: oi.unitPrice, lineTotal: oi.lineTotal })
            .from(oi)
            .innerJoin(p, eq(p.id, oi.productId))
            .where(eq(oi.orderId, id));
        const movements = await tx
            .select({ id: bm.id, type: bm.type, quantity: bm.quantity, productId: bm.productId, depositAmount: bm.depositAmount, occurredAt: bm.occurredAt })
            .from(bm)
            .where(eq(bm.orderId, id));
        const proofs = await tx
            .select({ id: dp.id, outcome: dp.outcome, failureReason: dp.failureReason, note: dp.note, otpVerified: dp.otpVerified, customerCodeScanned: dp.customerCodeScanned, recipientName: dp.recipientName, latitude: dp.latitude, longitude: dp.longitude, capturedAt: dp.capturedAt, createdAt: dp.createdAt })
            .from(dp)
            .where(eq(dp.orderId, id));
        const photos = await tx
            .select({ id: ph.id, contentType: ph.contentType, sizeBytes: ph.sizeBytes, takenAt: ph.takenAt, createdAt: ph.createdAt })
            .from(ph)
            .where(eq(ph.orderId, id))
            .orderBy(ph.createdAt);
        const { deliveryOtp, ...rest } = order.order;
        // Drivers must get the code from the customer, so it never reaches the driver app.
        return { ...rest, deliveryOtp: user?.role === "driver" ? undefined : deliveryOtp, customer: order.customer, items, movements, proofs, photos };
    }
    /** Drivers may only act on orders that are on their own route once it has started. */
    async assertDriverOwns(tx, user, orderId, opts = {}) {
        if (user.role !== "driver")
            return;
        const [row] = await tx
            .select({ status: r.status })
            .from(rs)
            .innerJoin(r, eq(r.id, rs.routeId))
            .where(and(eq(rs.orderId, orderId), eq(r.driverId, user.userId)));
        if (!row)
            throw new ForbiddenException("This order is not on your route");
        if (row.status === "completed" && opts.allowCompleted)
            return;
        if (row.status !== "in_progress")
            throw new ConflictException("Start your route first");
    }
    async writeProof(tx, user, orderId, otp, key, outcome, proof, extra = {}) {
        if (proof?.otp && proof.otp !== otp)
            throw new UnprocessableEntityException("Wrong delivery code");
        await tx.insert(dp).values({
            tenantId: user.tenantId,
            orderId,
            outcome,
            failureReason: extra.failureReason,
            note: extra.note,
            otpVerified: !!proof?.otp,
            customerCodeScanned: proof?.customerCodeScanned ?? false,
            recipientName: proof?.recipientName,
            latitude: proof?.latitude?.toFixed(6),
            longitude: proof?.longitude?.toFixed(6),
            accuracyM: proof?.accuracyM?.toFixed(1),
            capturedAt: proof?.capturedAt ? new Date(proof.capturedAt) : null,
            idempotencyKey: key,
            recordedBy: user.userId,
        });
    }
    create(user, input) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const id = await this.insertOrder(tx, user.tenantId, user.userId, input);
            await audit(tx, user, "create", "order", id);
            return this.load(tx, id, user);
        });
    }
    /**
     * Prices and numbers a new order inside an open tenant transaction. Used by staff,
     * the customer app and repeat-delivery plans. `createdBy` is a staff user id or null.
     */
    async insertOrder(tx, tenantId, createdBy, input) {
        const [customer] = await tx.select({ id: c.id, active: c.active }).from(c).where(eq(c.id, input.customerId));
        if (!customer?.active)
            throw new UnprocessableEntityException("Customer not found or inactive");
        const { lines, total } = await this.priceLines(tx, input.items);
        const [seq] = await tx.update(t).set({ orderSeq: sql `${t.orderSeq} + 1` }).returning({ n: t.orderSeq });
        const [order] = await tx
            .insert(o)
            .values({
            tenantId,
            orderNumber: `WOS-${String(seq.n).padStart(6, "0")}`,
            customerId: input.customerId,
            channel: input.channel,
            deliveryDate: input.deliveryDate,
            slot: input.slot,
            notes: input.notes,
            totalAmount: money(total),
            recurringPlanId: input.recurringPlanId,
            createdBy,
        })
            .returning();
        await tx.insert(oi).values(lines.map((l) => ({ ...l, tenantId, orderId: order.id })));
        return order.id;
    }
    /** Prices order lines at today's product prices. Every product must be active. */
    async priceLines(tx, items) {
        const ids = [...new Set(items.map((i) => i.productId))];
        const prods = await tx.select().from(p).where(and(inArray(p.id, ids), eq(p.active, true)));
        if (prods.length !== ids.length)
            throw new UnprocessableEntityException("One or more products are unavailable");
        const priceOf = new Map(prods.map((x) => [x.id, Number(x.unitPrice)]));
        const lines = items.map((i) => {
            const unit = priceOf.get(i.productId);
            return { productId: i.productId, quantity: i.quantity, unitPrice: money(unit), lineTotal: money(unit * i.quantity) };
        });
        return { lines, total: lines.reduce((s, l) => s + Number(l.lineTotal), 0) };
    }
    /** Replaces an order's lines and total, inside an open tenant transaction. */
    async replaceLines(tx, tenantId, orderId, items) {
        const { lines, total } = await this.priceLines(tx, items);
        await tx.delete(oi).where(eq(oi.orderId, orderId));
        await tx.insert(oi).values(lines.map((l) => ({ ...l, tenantId, orderId })));
        await tx.update(o).set({ totalAmount: money(total) }).where(eq(o.id, orderId));
    }
    /** Loads an order for a caller who is already inside a tenant transaction (customer app). */
    loadIn(tx, id) {
        return this.load(tx, id);
    }
    setStatus(user, id, status, reason) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [order] = await tx.select({ status: o.status }).from(o).where(eq(o.id, id)).for("update");
            if (!order)
                throw new NotFoundException("Order not found");
            if (!TRANSITIONS[order.status].includes(status)) {
                throw new ConflictException(`Cannot change an order from ${order.status} to ${status}`);
            }
            await tx.update(o).set({ status, statusReason: reason ?? null }).where(eq(o.id, id));
            await audit(tx, user, "status", "order", id, { from: order.status, to: status, reason });
            return this.load(tx, id, user);
        });
    }
    /**
     * Records a completed delivery: marks the order delivered and writes the bottle
     * ledger (full bottles out, empties back, deposit change). Retrying with the same
     * idempotency key returns the same result without writing twice, which matters
     * for drivers who submit from a flaky connection.
     */
    deliver(user, id, input) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [order] = await tx.select().from(o).where(eq(o.id, id)).for("update");
            if (!order)
                throw new NotFoundException("Order not found");
            const [already] = await tx.select({ orderId: dp.orderId }).from(dp).where(eq(dp.idempotencyKey, input.idempotencyKey)).limit(1);
            if (already) {
                if (already.orderId !== id)
                    throw new ConflictException("Idempotency key was used for another order");
                return this.load(tx, id, user);
            }
            if (order.status === "delivered")
                throw new ConflictException("Order is already delivered");
            if (order.status === "cancelled")
                throw new ConflictException("Order is cancelled");
            await this.assertDriverOwns(tx, user, id);
            const items = await tx.select({ productId: oi.productId }).from(oi).where(eq(oi.orderId, id));
            const ordered = new Set(items.map((i) => i.productId));
            const ids = [...new Set(input.lines.map((l) => l.productId))];
            const prods = await tx.select().from(p).where(inArray(p.id, ids));
            const byId = new Map(prods.map((x) => [x.id, x]));
            const held = await tx
                .select({ productId: bm.productId, n: sql `sum(${bm.quantity})::int` })
                .from(bm)
                .where(and(eq(bm.customerId, order.customerId), inArray(bm.productId, ids)))
                .groupBy(bm.productId);
            const heldBy = new Map(held.map((h) => [h.productId, h.n]));
            const rows = [];
            for (const line of input.lines) {
                const prod = byId.get(line.productId);
                if (!prod)
                    throw new UnprocessableEntityException("Unknown product");
                if (line.deliveredFull > 0 && !ordered.has(prod.id))
                    throw new UnprocessableEntityException(`${prod.name} is not on this order`);
                if (!prod.isReturnable) {
                    if (line.collectedEmpty > 0)
                        throw new UnprocessableEntityException(`${prod.name} is not a returnable bottle`);
                    continue; // one-way products do not enter the bottle ledger
                }
                const after = (heldBy.get(prod.id) ?? 0) + line.deliveredFull - line.collectedEmpty;
                if (after < 0) {
                    throw new UnprocessableEntityException(`Customer only holds ${heldBy.get(prod.id) ?? 0} of ${prod.name}; cannot collect ${line.collectedEmpty}`);
                }
                const net = line.deliveredFull - line.collectedEmpty;
                const deposit = Number(prod.depositAmount) * net;
                const base = { tenantId: user.tenantId, customerId: order.customerId, productId: prod.id, orderId: id, idempotencyKey: input.idempotencyKey, recordedBy: user.userId, note: input.note };
                if (line.deliveredFull > 0)
                    rows.push({ ...base, type: "delivered_full", quantity: line.deliveredFull, depositAmount: money(Math.max(deposit, 0)) });
                if (line.collectedEmpty > 0)
                    rows.push({ ...base, type: "collected_empty", quantity: -line.collectedEmpty, depositAmount: money(Math.min(deposit, 0)) });
            }
            await this.writeProof(tx, user, id, order.deliveryOtp, input.idempotencyKey, "delivered", input.proof, { note: input.note });
            if (rows.length)
                await tx.insert(bm).values(rows);
            await this.takeFromVan(tx, user, id, input.lines.map((l) => ({ ...l, collectedEmpty: byId.get(l.productId).isReturnable ? l.collectedEmpty : 0 })));
            await this.learnLocation(tx, user, order.customerId, input.proof);
            await tx.update(o).set({ status: "delivered", deliveredAt: new Date(), statusReason: null }).where(eq(o.id, id));
            await audit(tx, user, "deliver", "order", id, { ...input, proof: input.proof ? { ...input.proof, otp: input.proof.otp ? "****" : undefined } : undefined });
            return this.load(tx, id, user);
        });
    }
    /** Driver could not deliver. The order goes back to dispatch with the reason and where it happened. */
    fail(user, id, input) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [order] = await tx.select().from(o).where(eq(o.id, id)).for("update");
            if (!order)
                throw new NotFoundException("Order not found");
            const [already] = await tx.select({ orderId: dp.orderId }).from(dp).where(eq(dp.idempotencyKey, input.idempotencyKey)).limit(1);
            if (already) {
                if (already.orderId !== id)
                    throw new ConflictException("Idempotency key was used for another order");
                return this.load(tx, id, user);
            }
            if (!["scheduled", "out_for_delivery"].includes(order.status))
                throw new ConflictException(`Cannot fail an order that is ${order.status}`);
            await this.assertDriverOwns(tx, user, id);
            await this.writeProof(tx, user, id, order.deliveryOtp, input.idempotencyKey, "failed", { ...input.proof, otp: undefined, customerCodeScanned: input.proof?.customerCodeScanned ?? false }, { failureReason: input.reason, note: input.note });
            await tx.update(o).set({ status: "failed", statusReason: input.note ? `${input.reason}: ${input.note}` : input.reason }).where(eq(o.id, id));
            await audit(tx, user, "fail", "order", id, { reason: input.reason, note: input.note });
            return this.load(tx, id, user);
        });
    }
    /** A delivery from a van on the road takes full bottles off it and puts empties on it. */
    async takeFromVan(tx, user, orderId, lines) {
        const [stop] = await tx
            .select({ routeId: r.id })
            .from(rs)
            .innerJoin(r, eq(r.id, rs.routeId))
            .where(and(eq(rs.orderId, orderId), eq(r.status, "in_progress")));
        if (!stop)
            return;
        const rows = lines
            .filter((l) => l.deliveredFull > 0 || l.collectedEmpty > 0)
            .map((l) => ({
            tenantId: user.tenantId, routeId: stop.routeId, productId: l.productId, orderId, kind: "delivered",
            fullChange: -l.deliveredFull, emptyChange: l.collectedEmpty, recordedBy: user.userId,
        }));
        if (rows.length)
            await tx.insert(vsm).values(rows);
    }
    /** Remembers where the customer is from the first precise GPS fix at their door, for route planning. */
    async learnLocation(tx, user, customerId, proof) {
        if (proof?.latitude == null || proof.longitude == null || proof.accuracyM == null || proof.accuracyM > LEARN_LOCATION_ACCURACY_M)
            return;
        const updated = await tx
            .update(c)
            .set({ latitude: proof.latitude, longitude: proof.longitude })
            .where(and(eq(c.id, customerId), sql `${c.latitude} is null`))
            .returning({ id: c.id });
        if (updated.length)
            await audit(tx, user, "learn_location", "customer", customerId, { latitude: proof.latitude, longitude: proof.longitude, accuracyM: proof.accuracyM });
    }
    /**
     * Stores a photo taken at the door. Retrying with the same idempotency key
     * returns the photo already stored. Drivers may add photos to their own stops,
     * also just after finishing the route, because photos sync after the delivery.
     */
    addPhoto(user, id, input, data) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [order] = await tx.select({ id: o.id }).from(o).where(eq(o.id, id)).for("update");
            if (!order)
                throw new NotFoundException("Order not found");
            const [already] = await tx.select().from(ph).where(eq(ph.idempotencyKey, input.idempotencyKey));
            if (already) {
                if (already.orderId !== id)
                    throw new ConflictException("Idempotency key was used for another order");
                return { id: already.id };
            }
            await this.assertDriverOwns(tx, user, id, { allowCompleted: true });
            const kind = sniffImage(data);
            if (!kind)
                throw new UnprocessableEntityException("Send a JPEG, PNG or WebP image");
            if (data.length > MAX_PHOTO_BYTES)
                throw new UnprocessableEntityException("Photo is larger than 5 MB");
            const [count] = await tx.select({ n: sql `count(*)::int` }).from(ph).where(eq(ph.orderId, id));
            if ((count?.n ?? 0) >= MAX_PHOTOS_PER_ORDER)
                throw new UnprocessableEntityException(`An order can have at most ${MAX_PHOTOS_PER_ORDER} photos`);
            const photoId = crypto.randomUUID();
            const key = `${user.tenantId}/orders/${id}/${photoId}.${kind.ext}`;
            // File first: if the database write then fails, an unused file is left behind, which is harmless.
            await this.files.put(key, data, kind.contentType);
            await tx.insert(ph).values({
                id: photoId, tenantId: user.tenantId, orderId: id, storageKey: key, contentType: kind.contentType, sizeBytes: data.length,
                takenAt: input.takenAt ? new Date(input.takenAt) : null, idempotencyKey: input.idempotencyKey, recordedBy: user.userId,
            });
            await audit(tx, user, "photo", "order", id, { photoId });
            return { id: photoId };
        });
    }
    photo(user, id, photoId) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [row] = await tx.select().from(ph).where(and(eq(ph.id, photoId), eq(ph.orderId, id)));
            if (!row)
                throw new NotFoundException("Photo not found");
            const data = await this.files.get(row.storageKey);
            if (!data)
                throw new NotFoundException("Photo file is missing");
            return { contentType: row.contentType, data };
        });
    }
};
OrdersService = __decorate([
    Injectable(),
    __param(0, Inject(TenantDb)),
    __param(1, Inject(FILE_STORAGE)),
    __metadata("design:paramtypes", [TenantDb, Object])
], OrdersService);
export { OrdersService };
//# sourceMappingURL=orders.service.js.map