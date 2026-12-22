import { sql } from "drizzle-orm";
import {
  boolean, date, doublePrecision, index, integer, numeric, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { CUSTOMER_TYPES, FAILURE_REASONS, MOVEMENT_TYPES, ORDER_CHANNELS, ORDER_STATUSES, ROLES, ROUTE_STATUSES } from "@water-os/validation";

/*
 * Every table except `tenants` carries tenant_id. Row-level security policies
 * (see migrations/0001_tenant_rls.sql) restrict the water_app role to rows whose
 * tenant_id matches the `app.tenant_id` setting of the current transaction.
 */

export const roleEnum = pgEnum("user_role", ROLES);
export const customerTypeEnum = pgEnum("customer_type", CUSTOMER_TYPES);
export const orderChannelEnum = pgEnum("order_channel", ORDER_CHANNELS);
export const orderStatusEnum = pgEnum("order_status", ORDER_STATUSES);
export const movementTypeEnum = pgEnum("bottle_movement_type", MOVEMENT_TYPES);
export const routeStatusEnum = pgEnum("route_status", ROUTE_STATUSES);
export const failureReasonEnum = pgEnum("failure_reason", FAILURE_REASONS);
export const vanStockKindEnum = pgEnum("van_stock_kind", ["loaded", "delivered"]);
export const messageChannelEnum = pgEnum("message_channel", ["whatsapp", "sms"]);
export const messageStatusEnum = pgEnum("message_status", ["queued", "sent", "failed"]);
export const deliveryOutcomeEnum = pgEnum("delivery_outcome", ["delivered", "failed"]);

const id = () => uuid("id").primaryKey().default(sql`gen_random_uuid()`);
const tenantId = () => uuid("tenant_id").notNull().references(() => tenants.id, { onDelete: "cascade" });
const createdAt = () => timestamp("created_at", { withTimezone: true }).notNull().defaultNow();

export const tenants = pgTable("tenants", {
  id: id(),
  slug: text("slug").notNull().unique(),
  name: text("name").notNull(),
  nameAr: text("name_ar"),
  currency: text("currency").notNull().default("AED"),
  orderSeq: integer("order_seq").notNull().default(0),
  createdAt: createdAt(),
});

export const users = pgTable(
  "users",
  {
    id: id(),
    tenantId: tenantId(),
    email: text("email").notNull(),
    name: text("name").notNull(),
    passwordHash: text("password_hash").notNull(),
    role: roleEnum("role").notNull(),
    /** Contact number, mainly for drivers so dispatch can call them. */
    phone: text("phone"),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("users_tenant_email_uq").on(t.tenantId, t.email)],
);

export const depots = pgTable(
  "depots",
  {
    id: id(),
    tenantId: tenantId(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("depots_tenant_code_uq").on(t.tenantId, t.code)],
);

export const customers = pgTable(
  "customers",
  {
    id: id(),
    tenantId: tenantId(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    type: customerTypeEnum("type").notNull().default("household"),
    phone: text("phone").notNull(),
    email: text("email"),
    address: text("address").notNull(),
    area: text("area"),
    depotId: uuid("depot_id").references(() => depots.id, { onDelete: "set null" }),
    /** Door location for route planning. Null until set by hand or learned from a GPS-tagged delivery. */
    latitude: doublePrecision("latitude"),
    longitude: doublePrecision("longitude"),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("customers_tenant_code_uq").on(t.tenantId, t.code),
    index("customers_tenant_phone_idx").on(t.tenantId, t.phone),
  ],
);

export const products = pgTable(
  "products",
  {
    id: id(),
    tenantId: tenantId(),
    sku: text("sku").notNull(),
    name: text("name").notNull(),
    nameAr: text("name_ar"),
    sizeLitres: numeric("size_litres", { precision: 8, scale: 2 }).notNull(),
    isReturnable: boolean("is_returnable").notNull().default(true),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
    depositAmount: numeric("deposit_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    active: boolean("active").notNull().default(true),
    /** The company's own product photo, kept in FileStorage. Null means the app draws a picture. */
    imageKey: text("image_key"),
    imageType: text("image_type"),
    imageUpdatedAt: timestamp("image_updated_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("products_tenant_sku_uq").on(t.tenantId, t.sku)],
);

export const orders = pgTable(
  "orders",
  {
    id: id(),
    tenantId: tenantId(),
    orderNumber: text("order_number").notNull(),
    customerId: uuid("customer_id").notNull().references(() => customers.id),
    channel: orderChannelEnum("channel").notNull().default("manual"),
    status: orderStatusEnum("status").notNull().default("new"),
    deliveryDate: date("delivery_date").notNull(),
    slot: text("slot"),
    notes: text("notes"),
    totalAmount: numeric("total_amount", { precision: 12, scale: 2 }).notNull(),
    statusReason: text("status_reason"),
    /** 4-digit code sent to the customer; the driver enters it at the door. Never sent to driver endpoints. */
    deliveryOtp: text("delivery_otp").notNull().default(sql`lpad((floor(random() * 10000))::int::text, 4, '0')`),
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    /** Set when the order was generated from a repeat-delivery plan. One order per plan per day. */
    recurringPlanId: uuid("recurring_plan_id"),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("orders_tenant_number_uq").on(t.tenantId, t.orderNumber),
    index("orders_tenant_date_idx").on(t.tenantId, t.deliveryDate),
    index("orders_tenant_customer_idx").on(t.tenantId, t.customerId),
    uniqueIndex("orders_plan_date_uq").on(t.tenantId, t.recurringPlanId, t.deliveryDate),
  ],
);

export const orderItems = pgTable(
  "order_items",
  {
    id: id(),
    tenantId: tenantId(),
    orderId: uuid("order_id").notNull().references(() => orders.id, { onDelete: "cascade" }),
    productId: uuid("product_id").notNull().references(() => products.id),
    quantity: integer("quantity").notNull(),
    unitPrice: numeric("unit_price", { precision: 12, scale: 2 }).notNull(),
    lineTotal: numeric("line_total", { precision: 12, scale: 2 }).notNull(),
  },
  (t) => [index("order_items_order_idx").on(t.orderId)],
);

/**
 * Append-only bottle ledger. `quantity` is the signed change to the bottles a
 * customer holds: +5 for five full bottles delivered, -4 for four empties collected.
 * A customer's balance is the sum of their movements per product.
 */
export const bottleMovements = pgTable(
  "bottle_movements",
  {
    id: id(),
    tenantId: tenantId(),
    customerId: uuid("customer_id").notNull().references(() => customers.id),
    productId: uuid("product_id").notNull().references(() => products.id),
    orderId: uuid("order_id").references(() => orders.id),
    type: movementTypeEnum("type").notNull(),
    quantity: integer("quantity").notNull(),
    depositAmount: numeric("deposit_amount", { precision: 12, scale: 2 }).notNull().default("0"),
    note: text("note"),
    idempotencyKey: text("idempotency_key"),
    recordedBy: uuid("recorded_by").references(() => users.id),
    occurredAt: timestamp("occurred_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (t) => [
    index("bottle_movements_tenant_customer_idx").on(t.tenantId, t.customerId),
    uniqueIndex("bottle_movements_idem_uq").on(t.tenantId, t.idempotencyKey, t.productId, t.type),
  ],
);

export const auditLog = pgTable(
  "audit_log",
  {
    id: id(),
    tenantId: tenantId(),
    actorId: uuid("actor_id"),
    action: text("action").notNull(),
    entity: text("entity").notNull(),
    entityId: uuid("entity_id"),
    data: text("data"),
    createdAt: createdAt(),
  },
  (t) => [index("audit_log_tenant_entity_idx").on(t.tenantId, t.entity, t.entityId)],
);

export const vehicles = pgTable(
  "vehicles",
  {
    id: id(),
    tenantId: tenantId(),
    code: text("code").notNull(),
    plate: text("plate"),
    depotId: uuid("depot_id").references(() => depots.id, { onDelete: "set null" }),
    /** Bottles/cartons the van can carry. */
    capacity: integer("capacity").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("vehicles_tenant_code_uq").on(t.tenantId, t.code)],
);

export const deliveryRoutes = pgTable(
  "delivery_routes",
  {
    id: id(),
    tenantId: tenantId(),
    code: text("code").notNull(),
    routeDate: date("route_date").notNull(),
    depotId: uuid("depot_id").references(() => depots.id, { onDelete: "set null" }),
    vehicleId: uuid("vehicle_id").notNull().references(() => vehicles.id),
    driverId: uuid("driver_id").notNull().references(() => users.id),
    status: routeStatusEnum("status").notNull().default("planned"),
    startedAt: timestamp("started_at", { withTimezone: true }),
    completedAt: timestamp("completed_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("delivery_routes_tenant_code_date_uq").on(t.tenantId, t.code, t.routeDate),
    index("delivery_routes_tenant_date_idx").on(t.tenantId, t.routeDate),
    index("delivery_routes_driver_date_idx").on(t.tenantId, t.driverId, t.routeDate),
  ],
);

export const routeStops = pgTable(
  "route_stops",
  {
    id: id(),
    tenantId: tenantId(),
    routeId: uuid("route_id").notNull().references(() => deliveryRoutes.id, { onDelete: "cascade" }),
    orderId: uuid("order_id").notNull().references(() => orders.id),
    sequence: integer("sequence").notNull(),
  },
  (t) => [
    uniqueIndex("route_stops_tenant_order_uq").on(t.tenantId, t.orderId),
    index("route_stops_route_idx").on(t.routeId, t.sequence),
  ],
);

/** Append-only record of what happened at the door, for disputes. */
export const deliveryProofs = pgTable(
  "delivery_proofs",
  {
    id: id(),
    tenantId: tenantId(),
    orderId: uuid("order_id").notNull().references(() => orders.id),
    outcome: deliveryOutcomeEnum("outcome").notNull(),
    failureReason: failureReasonEnum("failure_reason"),
    note: text("note"),
    otpVerified: boolean("otp_verified").notNull().default(false),
    customerCodeScanned: boolean("customer_code_scanned").notNull().default(false),
    recipientName: text("recipient_name"),
    latitude: numeric("latitude", { precision: 9, scale: 6 }),
    longitude: numeric("longitude", { precision: 9, scale: 6 }),
    accuracyM: numeric("accuracy_m", { precision: 10, scale: 1 }),
    capturedAt: timestamp("captured_at", { withTimezone: true }),
    idempotencyKey: text("idempotency_key").notNull(),
    recordedBy: uuid("recorded_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("delivery_proofs_tenant_idem_uq").on(t.tenantId, t.idempotencyKey),
    index("delivery_proofs_order_idx").on(t.orderId),
  ],
);

/**
 * Append-only record of stock on a van during a route. `fullChange` and
 * `emptyChange` are signed changes to what the van carries: a load at the depot
 * is +full; a delivery is -full handed over and +empty collected.
 */
export const vanStockMovements = pgTable(
  "van_stock_movements",
  {
    id: id(),
    tenantId: tenantId(),
    routeId: uuid("route_id").notNull().references(() => deliveryRoutes.id),
    productId: uuid("product_id").notNull().references(() => products.id),
    orderId: uuid("order_id").references(() => orders.id),
    kind: vanStockKindEnum("kind").notNull(),
    fullChange: integer("full_change").notNull().default(0),
    emptyChange: integer("empty_change").notNull().default(0),
    note: text("note"),
    recordedBy: uuid("recorded_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [index("van_stock_route_idx").on(t.tenantId, t.routeId)],
);

/** End-of-day count of a van, one row per product. Written once; never edited. */
export const vanReconciliations = pgTable(
  "van_reconciliations",
  {
    id: id(),
    tenantId: tenantId(),
    routeId: uuid("route_id").notNull().references(() => deliveryRoutes.id),
    productId: uuid("product_id").notNull().references(() => products.id),
    expectedFull: integer("expected_full").notNull(),
    expectedEmpty: integer("expected_empty").notNull(),
    countedFull: integer("counted_full").notNull(),
    countedEmpty: integer("counted_empty").notNull(),
    note: text("note"),
    recordedBy: uuid("recorded_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex("van_reconciliations_route_product_uq").on(t.tenantId, t.routeId, t.productId)],
);

/** Photos taken at the door. The image lives in file storage under `storageKey`. */
export const deliveryPhotos = pgTable(
  "delivery_photos",
  {
    id: id(),
    tenantId: tenantId(),
    orderId: uuid("order_id").notNull().references(() => orders.id),
    storageKey: text("storage_key").notNull(),
    contentType: text("content_type").notNull(),
    sizeBytes: integer("size_bytes").notNull(),
    takenAt: timestamp("taken_at", { withTimezone: true }),
    idempotencyKey: text("idempotency_key").notNull(),
    recordedBy: uuid("recorded_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("delivery_photos_tenant_idem_uq").on(t.tenantId, t.idempotencyKey),
    index("delivery_photos_order_idx").on(t.orderId),
  ],
);

/** One-time sign-in codes for the customer app. Only a hash of the code is kept. */
export const customerLoginCodes = pgTable(
  "customer_login_codes",
  {
    id: id(),
    tenantId: tenantId(),
    customerId: uuid("customer_id").notNull().references(() => customers.id, { onDelete: "cascade" }),
    codeHash: text("code_hash").notNull(),
    expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
    attempts: integer("attempts").notNull().default(0),
    usedAt: timestamp("used_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("customer_login_codes_customer_idx").on(t.tenantId, t.customerId, t.createdAt)],
);

/** Repeat delivery plans set up by customers (or by staff for them). */
export const recurringPlans = pgTable(
  "recurring_plans",
  {
    id: id(),
    tenantId: tenantId(),
    customerId: uuid("customer_id").notNull().references(() => customers.id),
    productId: uuid("product_id").notNull().references(() => products.id),
    quantity: integer("quantity").notNull(),
    everyWeeks: integer("every_weeks").notNull(),
    /** 0 = Sunday ... 6 = Saturday. */
    weekday: integer("weekday").notNull(),
    slot: text("slot"),
    /** The next day an order will be created for. */
    nextDate: date("next_date").notNull(),
    active: boolean("active").notNull().default(true),
    createdAt: createdAt(),
  },
  (t) => [index("recurring_plans_due_idx").on(t.tenantId, t.active, t.nextDate)],
);

/** Messages sent to customers (WhatsApp or SMS). Bodies with sign-in codes are stored masked. */
export const outboundMessages = pgTable(
  "outbound_messages",
  {
    id: id(),
    tenantId: tenantId(),
    customerId: uuid("customer_id").references(() => customers.id),
    orderId: uuid("order_id").references(() => orders.id),
    channel: messageChannelEnum("channel").notNull(),
    toPhone: text("to_phone").notNull(),
    template: text("template").notNull(),
    body: text("body").notNull(),
    status: messageStatusEnum("status").notNull().default("queued"),
    providerRef: text("provider_ref"),
    error: text("error"),
    sentAt: timestamp("sent_at", { withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index("outbound_messages_tenant_created_idx").on(t.tenantId, t.createdAt)],
);
