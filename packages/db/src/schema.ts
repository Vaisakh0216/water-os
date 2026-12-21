import { sql } from "drizzle-orm";
import {
  boolean, date, index, integer, numeric, pgEnum, pgTable, text, timestamp, uniqueIndex, uuid,
} from "drizzle-orm/pg-core";
import { CUSTOMER_TYPES, MOVEMENT_TYPES, ORDER_CHANNELS, ORDER_STATUSES, ROLES } from "@water-os/validation";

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
    deliveredAt: timestamp("delivered_at", { withTimezone: true }),
    createdBy: uuid("created_by").references(() => users.id),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex("orders_tenant_number_uq").on(t.tenantId, t.orderNumber),
    index("orders_tenant_date_idx").on(t.tenantId, t.deliveryDate),
    index("orders_tenant_customer_idx").on(t.tenantId, t.customerId),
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
