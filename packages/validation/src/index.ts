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
  /** Door location, used to plan routes. Set by hand or learned from the first GPS-tagged delivery. */
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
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

/** Managers change a product's names, prices or whether it is on sale. SKU and size stay fixed. */
export const productUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    nameAr: z.string().trim().max(200),
    unitPrice: money,
    depositAmount: money,
    active: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to change");
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;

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

const orderItemsField = z
  .array(z.object({ productId: z.string().uuid(), quantity: z.coerce.number().int().min(1).max(10000) }))
  .min(1);

/** Dispatch adds a new stop straight onto a route: a new order for the route's day. position is 1-based; default is the end. */
export const stopCreateSchema = z.object({
  customerId: z.string().uuid(),
  channel: z.enum(ORDER_CHANNELS).default("manual"),
  slot: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(1000).optional(),
  items: orderItemsField,
  position: z.coerce.number().int().min(1).optional(),
});
export type StopCreateInput = z.infer<typeof stopCreateSchema>;

/** Changes an open stop: its slot, note, items (re-priced) or place in the route. An empty slot or note clears it. */
export const stopUpdateSchema = z
  .object({
    slot: z.string().trim().max(40),
    notes: z.string().trim().max(1000),
    items: orderItemsField,
    position: z.coerce.number().int().min(1),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to change");
export type StopUpdateInput = z.infer<typeof stopUpdateSchema>;

/** Deletes a stop for good: the order is cancelled and taken off the route. */
export const stopCancelSchema = z.object({ reason: z.string().trim().min(1).max(300) });
export type StopCancelInput = z.infer<typeof stopCancelSchema>;

export const orderListQuerySchema = paginationSchema.extend({
  status: z.enum(ORDER_STATUSES).optional(),
  deliveryDate: isoDate.optional(),
  customerId: z.string().uuid().optional(),
});

export const orderStatusSchema = z.object({
  status: z.enum(["scheduled", "out_for_delivery", "failed", "cancelled"]),
  reason: z.string().trim().max(500).optional(),
});

export const ROUTE_STATUSES = ["planned", "in_progress", "completed"] as const;
export type RouteStatus = (typeof ROUTE_STATUSES)[number];

export const FAILURE_REASONS = ["customer_absent", "wrong_address", "refused", "no_access", "other"] as const;
export type FailureReason = (typeof FAILURE_REASONS)[number];

/** What the driver's phone captured at the door. Everything is optional so a delivery is never blocked by a missing sensor. */
export const proofSchema = z.object({
  otp: z.string().trim().regex(/^\d{4}$/, "Enter the 4-digit code").optional(),
  customerCodeScanned: z.boolean().default(false),
  recipientName: z.string().trim().max(120).optional(),
  latitude: z.coerce.number().min(-90).max(90).optional(),
  longitude: z.coerce.number().min(-180).max(180).optional(),
  accuracyM: z.coerce.number().min(0).max(100000).optional(),
  capturedAt: z.string().datetime({ offset: true }).optional(),
});
export type ProofInput = z.infer<typeof proofSchema>;

/** Driver confirms a delivery: full bottles handed over and empties collected, per product. */
export const orderDeliverSchema = z.object({
  proof: proofSchema.optional(),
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

export const orderFailSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(100),
  reason: z.enum(FAILURE_REASONS),
  note: z.string().trim().max(500).optional(),
  proof: proofSchema.optional(),
});
export type OrderFailInput = z.infer<typeof orderFailSchema>;

export const vehicleCreateSchema = z.object({
  code: z.string().trim().min(1).max(40),
  plate: z.string().trim().max(40).optional(),
  depotId: z.string().uuid().optional(),
  capacity: z.coerce.number().int().min(1).max(5000),
});
export type VehicleCreateInput = z.infer<typeof vehicleCreateSchema>;

const phoneField = z.string().trim().regex(/^\+?[0-9 ]{7,20}$/, "Enter a valid phone number");
const passwordField = z.string().min(8, "Use at least 8 characters").max(200);

/** A manager adds a driver account. Drivers sign in to the driver app with the company ID, email and password. */
export const driverCreateSchema = z.object({
  name: z.string().trim().min(1).max(200),
  email: z.string().trim().toLowerCase().email(),
  phone: phoneField.optional(),
  password: passwordField,
});
export type DriverCreateInput = z.infer<typeof driverCreateSchema>;

/** Drivers are never deleted (their routes and deliveries keep pointing at them); set active: false instead. */
export const driverUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(200),
    email: z.string().trim().toLowerCase().email(),
    phone: z.union([phoneField, z.literal("")]),
    active: z.boolean(),
  })
  .partial()
  .refine((v) => Object.keys(v).length > 0, "Nothing to change");
export type DriverUpdateInput = z.infer<typeof driverUpdateSchema>;

export const passwordResetSchema = z.object({ password: passwordField });
export type PasswordResetInput = z.infer<typeof passwordResetSchema>;

export const driverListQuerySchema = z.object({ status: z.enum(["active", "all"]).default("active") });

export const routeCreateSchema = z.object({
  routeDate: isoDate,
  code: z.string().trim().min(1).max(40),
  vehicleId: z.string().uuid(),
  driverId: z.string().uuid(),
  depotId: z.string().uuid().optional(),
});
export type RouteCreateInput = z.infer<typeof routeCreateSchema>;

export const routeOrdersSchema = z.object({ orderIds: z.array(z.string().uuid()).min(1).max(500) });
export type RouteOrdersInput = z.infer<typeof routeOrdersSchema>;

export const routeListQuerySchema = z.object({ date: isoDate });

/** Dispatch loads the van at the depot. Counts are full units per product. */
export const vanLoadSchema = z.object({
  lines: z
    .array(z.object({ productId: z.string().uuid(), full: z.coerce.number().int().min(0).max(5000) }))
    .min(1)
    .refine((l) => l.some((x) => x.full > 0), "Load at least one item"),
  note: z.string().trim().max(500).optional(),
});
export type VanLoadInput = z.infer<typeof vanLoadSchema>;

/** End-of-day count at the depot: what actually came back on the van. */
export const vanReconcileSchema = z.object({
  lines: z
    .array(
      z.object({
        productId: z.string().uuid(),
        countedFull: z.coerce.number().int().min(0).max(5000),
        countedEmpty: z.coerce.number().int().min(0).max(5000),
      }),
    )
    .min(1),
  note: z.string().trim().max(500).optional(),
});
export type VanReconcileInput = z.infer<typeof vanReconcileSchema>;

/** Metadata sent with a delivery photo (the image itself is the multipart "photo" field). */
export const photoUploadSchema = z.object({
  idempotencyKey: z.string().trim().min(8).max(100),
  takenAt: z.string().datetime({ offset: true }).optional(),
});
export type PhotoUploadInput = z.infer<typeof photoUploadSchema>;

/* ---------- Customer app ---------- */

/** UAE mobile numbers in any common form: +971 50 123 4567, 00971501234567, 050 123 4567. */
export const phoneSchema = z.string().trim().regex(/^\+?[0-9 ()-]{7,20}$/, "Enter a valid phone number");

/** Normalises a phone number to digits with the country code, e.g. "971501234567". Mirrors normalise_phone() in the database. */
export function normalisePhone(raw: string) {
  let d = raw.replace(/\D/g, "");
  if (d.startsWith("00")) d = d.slice(2);
  else if (d.startsWith("0")) d = `971${d.slice(1)}`;
  return d;
}

export const customerCodeRequestSchema = z.object({
  tenant: z.string().trim().min(1).max(64),
  phone: phoneSchema,
});
export type CustomerCodeRequestInput = z.infer<typeof customerCodeRequestSchema>;

export const customerCodeVerifySchema = customerCodeRequestSchema.extend({
  code: z.string().trim().regex(/^\d{6}$/, "Enter the 6-digit code"),
});
export type CustomerCodeVerifyInput = z.infer<typeof customerCodeVerifySchema>;

/** An order placed by the signed-in customer. The customer comes from the sign-in, never from the body. */
export const myOrderCreateSchema = z.object({
  deliveryDate: isoDate,
  slot: z.string().trim().max(40).optional(),
  notes: z.string().trim().max(500).optional(),
  items: z
    .array(z.object({ productId: z.string().uuid(), quantity: z.coerce.number().int().min(1).max(500) }))
    .min(1),
});
export type MyOrderCreateInput = z.infer<typeof myOrderCreateSchema>;

/** Repeat delivery: the same products every 1, 2 or 4 weeks on a weekday (0 = Sunday). */
export const planCreateSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.coerce.number().int().min(1).max(500),
  everyWeeks: z.coerce.number().int().refine((n) => [1, 2, 4].includes(n), "Choose every 1, 2 or 4 weeks"),
  weekday: z.coerce.number().int().min(0).max(6),
  slot: z.string().trim().max(40).optional(),
});
export type PlanCreateInput = z.infer<typeof planCreateSchema>;

export const planUpdateSchema = z.object({
  quantity: z.coerce.number().int().min(1).max(500).optional(),
  active: z.boolean().optional(),
});
export type PlanUpdateInput = z.infer<typeof planUpdateSchema>;

export const DELIVERY_SLOTS = ["8-10", "10-12", "12-14", "14-16", "16-18"] as const;

/** Analytics periods offered on the admin dashboard, in days ending today (UAE time). */
export const ANALYTICS_PERIODS = [7, 30, 90] as const;
export const analyticsQuerySchema = z.object({
  days: z.coerce
    .number()
    .int()
    .refine((n) => (ANALYTICS_PERIODS as readonly number[]).includes(n), "Use 7, 30 or 90")
    .default(30),
});
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
