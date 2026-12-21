import { z } from "zod";

/** Shared request/response contracts for the API and the web apps. */

export const ROLES = ["owner", "manager", "dispatcher", "finance", "driver"] as const;
export type Role = (typeof ROLES)[number];

export const CUSTOMER_TYPES = ["household", "corporate", "hotel", "distributor"] as const;
export type CustomerType = (typeof CUSTOMER_TYPES)[number];

export const ORDER_CHANNELS = ["whatsapp", "app", "call_centre", "recurring", "corporate", "manual"] as const;
export type OrderChannel = (typeof ORDER_CHANNELS)[number];

export const ORDER_STATUSES = ["new", "scheduled", "out_for_delivery", "delivered", "failed", "cancelled"] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];

export const MOVEMENT_TYPES = ["delivered_full", "collected_empty", "damaged", "lost", "adjustment"] as const;
export type MovementType = (typeof MOVEMENT_TYPES)[number];

const money = z.coerce.number().nonnegative().multipleOf(0.01);
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Use YYYY-MM-DD");

export const loginSchema = z.object({
  tenant: z.string().trim().min(1).max(64),
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(8).max(200),
});
export type LoginInput = z.infer<typeof loginSchema>;

export const paginationSchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(25),
});

export const customerCreateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  nameAr: z.string().trim().max(200).optional(),
  type: z.enum(CUSTOMER_TYPES).default("household"),
  phone: z.string().trim().regex(/^\+?[0-9 ]{7,20}$/, "Enter a valid phone number"),
  email: z.string().trim().toLowerCase().email().optional(),
  address: z.string().trim().min(1).max(500),
  area: z.string().trim().max(120).optional(),
  depotId: z.string().uuid().optional(),
});
export type CustomerCreateInput = z.infer<typeof customerCreateSchema>;
export const customerUpdateSchema = customerCreateSchema.partial();
export type CustomerUpdateInput = z.infer<typeof customerUpdateSchema>;

export const customerListQuerySchema = paginationSchema.extend({
  search: z.string().trim().max(100).optional(),
  type: z.enum(CUSTOMER_TYPES).optional(),
});

export const productCreateSchema = z.object({
  sku: z.string().trim().min(1).max(40),
  name: z.string().trim().min(1).max(200),
  nameAr: z.string().trim().max(200).optional(),
  sizeLitres: z.coerce.number().positive().max(1000),
  isReturnable: z.boolean().default(true),
  unitPrice: money,
  depositAmount: money.default(0),
});
export type ProductCreateInput = z.infer<typeof productCreateSchema>;

export const orderCreateSchema = z.object({
  customerId: z.string().uuid(),
  channel: z.enum(ORDER_CHANNELS).default("manual"),
  deliveryDate: isoDate,
  slot: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(1000).optional(),
  items: z
    .array(z.object({ productId: z.string().uuid(), quantity: z.coerce.number().int().min(1).max(10000) }))
    .min(1),
});
export type OrderCreateInput = z.infer<typeof orderCreateSchema>;

export const orderListQuerySchema = paginationSchema.extend({
  status: z.enum(ORDER_STATUSES).optional(),
  deliveryDate: isoDate.optional(),
  customerId: z.string().uuid().optional(),
});

export const orderStatusSchema = z.object({
  status: z.enum(["scheduled", "out_for_delivery", "failed", "cancelled"]),
  reason: z.string().trim().max(500).optional(),
});

/** Driver confirms a delivery: full bottles handed over and empties collected, per product. */
export const orderDeliverSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(100),
  lines: z
    .array(
      z.object({
        productId: z.string().uuid(),
        deliveredFull: z.coerce.number().int().min(0).max(10000),
        collectedEmpty: z.coerce.number().int().min(0).max(10000),
      }),
    )
    .min(1),
  note: z.string().trim().max(500).optional(),
});
export type OrderDeliverInput = z.infer<typeof orderDeliverSchema>;

export const bottleAdjustmentSchema = z.object({
  customerId: z.string().uuid(),
  productId: z.string().uuid(),
  type: z.enum(["damaged", "lost", "adjustment"]),
  /** Change to the customer's held balance. Negative reduces it. */
  quantity: z.coerce.number().int().min(-10000).max(10000).refine((n) => n !== 0, "Quantity cannot be zero"),
  note: z.string().trim().min(3).max(500),
});
export type BottleAdjustmentInput = z.infer<typeof bottleAdjustmentSchema>;

export const movementListQuerySchema = paginationSchema.extend({
  customerId: z.string().uuid().optional(),
});
