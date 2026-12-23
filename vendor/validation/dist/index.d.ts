import { z } from "zod";
/** Shared request/response contracts for the API and the web apps. */
export declare const ROLES: readonly ["owner", "manager", "dispatcher", "finance", "driver"];
export type Role = (typeof ROLES)[number];
export declare const CUSTOMER_TYPES: readonly ["household", "corporate", "hotel", "distributor"];
export type CustomerType = (typeof CUSTOMER_TYPES)[number];
export declare const ORDER_CHANNELS: readonly ["whatsapp", "app", "call_centre", "recurring", "corporate", "manual"];
export type OrderChannel = (typeof ORDER_CHANNELS)[number];
export declare const ORDER_STATUSES: readonly ["new", "scheduled", "out_for_delivery", "delivered", "failed", "cancelled"];
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export declare const MOVEMENT_TYPES: readonly ["delivered_full", "collected_empty", "damaged", "lost", "adjustment"];
export type MovementType = (typeof MOVEMENT_TYPES)[number];
export declare const loginSchema: z.ZodObject<{
    tenant: z.ZodString;
    email: z.ZodString;
    password: z.ZodString;
}, z.core.$strip>;
export type LoginInput = z.infer<typeof loginSchema>;
export declare const paginationSchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export declare const customerCreateSchema: z.ZodObject<{
    name: z.ZodString;
    nameAr: z.ZodOptional<z.ZodString>;
    type: z.ZodDefault<z.ZodEnum<{
        household: "household";
        corporate: "corporate";
        hotel: "hotel";
        distributor: "distributor";
    }>>;
    phone: z.ZodString;
    email: z.ZodOptional<z.ZodString>;
    address: z.ZodString;
    area: z.ZodOptional<z.ZodString>;
    depotId: z.ZodOptional<z.ZodString>;
    latitude: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    longitude: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type CustomerCreateInput = z.infer<typeof customerCreateSchema>;
export declare const customerUpdateSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    nameAr: z.ZodOptional<z.ZodOptional<z.ZodString>>;
    type: z.ZodOptional<z.ZodDefault<z.ZodEnum<{
        household: "household";
        corporate: "corporate";
        hotel: "hotel";
        distributor: "distributor";
    }>>>;
    phone: z.ZodOptional<z.ZodString>;
    email: z.ZodOptional<z.ZodOptional<z.ZodString>>;
    address: z.ZodOptional<z.ZodString>;
    area: z.ZodOptional<z.ZodOptional<z.ZodString>>;
    depotId: z.ZodOptional<z.ZodOptional<z.ZodString>>;
    latitude: z.ZodOptional<z.ZodOptional<z.ZodCoercedNumber<unknown>>>;
    longitude: z.ZodOptional<z.ZodOptional<z.ZodCoercedNumber<unknown>>>;
}, z.core.$strip>;
export type CustomerUpdateInput = z.infer<typeof customerUpdateSchema>;
export declare const customerListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    search: z.ZodOptional<z.ZodString>;
    type: z.ZodOptional<z.ZodEnum<{
        household: "household";
        corporate: "corporate";
        hotel: "hotel";
        distributor: "distributor";
    }>>;
}, z.core.$strip>;
export declare const productCreateSchema: z.ZodObject<{
    sku: z.ZodString;
    name: z.ZodString;
    nameAr: z.ZodOptional<z.ZodString>;
    sizeLitres: z.ZodCoercedNumber<unknown>;
    isReturnable: z.ZodDefault<z.ZodBoolean>;
    unitPrice: z.ZodCoercedNumber<unknown>;
    depositAmount: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type ProductCreateInput = z.infer<typeof productCreateSchema>;
/** Managers change a product's names, prices or whether it is on sale. SKU and size stay fixed. */
export declare const productUpdateSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    nameAr: z.ZodOptional<z.ZodString>;
    unitPrice: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    depositAmount: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    active: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export type ProductUpdateInput = z.infer<typeof productUpdateSchema>;
export declare const orderCreateSchema: z.ZodObject<{
    customerId: z.ZodString;
    channel: z.ZodDefault<z.ZodEnum<{
        corporate: "corporate";
        whatsapp: "whatsapp";
        app: "app";
        call_centre: "call_centre";
        recurring: "recurring";
        manual: "manual";
    }>>;
    deliveryDate: z.ZodString;
    slot: z.ZodOptional<z.ZodString>;
    notes: z.ZodOptional<z.ZodString>;
    items: z.ZodArray<z.ZodObject<{
        productId: z.ZodString;
        quantity: z.ZodCoercedNumber<unknown>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type OrderCreateInput = z.infer<typeof orderCreateSchema>;
/** Dispatch adds a new stop straight onto a route: a new order for the route's day. position is 1-based; default is the end. */
export declare const stopCreateSchema: z.ZodObject<{
    customerId: z.ZodString;
    channel: z.ZodDefault<z.ZodEnum<{
        corporate: "corporate";
        whatsapp: "whatsapp";
        app: "app";
        call_centre: "call_centre";
        recurring: "recurring";
        manual: "manual";
    }>>;
    slot: z.ZodOptional<z.ZodString>;
    notes: z.ZodOptional<z.ZodString>;
    items: z.ZodArray<z.ZodObject<{
        productId: z.ZodString;
        quantity: z.ZodCoercedNumber<unknown>;
    }, z.core.$strip>>;
    position: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type StopCreateInput = z.infer<typeof stopCreateSchema>;
/** Changes an open stop: its slot, note, items (re-priced) or place in the route. An empty slot or note clears it. */
export declare const stopUpdateSchema: z.ZodObject<{
    slot: z.ZodOptional<z.ZodString>;
    notes: z.ZodOptional<z.ZodString>;
    items: z.ZodOptional<z.ZodArray<z.ZodObject<{
        productId: z.ZodString;
        quantity: z.ZodCoercedNumber<unknown>;
    }, z.core.$strip>>>;
    position: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type StopUpdateInput = z.infer<typeof stopUpdateSchema>;
/** Deletes a stop for good: the order is cancelled and taken off the route. */
export declare const stopCancelSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export type StopCancelInput = z.infer<typeof stopCancelSchema>;
export declare const orderListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    status: z.ZodOptional<z.ZodEnum<{
        new: "new";
        scheduled: "scheduled";
        out_for_delivery: "out_for_delivery";
        delivered: "delivered";
        failed: "failed";
        cancelled: "cancelled";
    }>>;
    deliveryDate: z.ZodOptional<z.ZodString>;
    customerId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const orderStatusSchema: z.ZodObject<{
    status: z.ZodEnum<{
        scheduled: "scheduled";
        out_for_delivery: "out_for_delivery";
        failed: "failed";
        cancelled: "cancelled";
    }>;
    reason: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const ROUTE_STATUSES: readonly ["planned", "in_progress", "completed"];
export type RouteStatus = (typeof ROUTE_STATUSES)[number];
export declare const FAILURE_REASONS: readonly ["customer_absent", "wrong_address", "refused", "no_access", "other"];
export type FailureReason = (typeof FAILURE_REASONS)[number];
/** What the driver's phone captured at the door. Everything is optional so a delivery is never blocked by a missing sensor. */
export declare const proofSchema: z.ZodObject<{
    otp: z.ZodOptional<z.ZodString>;
    customerCodeScanned: z.ZodDefault<z.ZodBoolean>;
    recipientName: z.ZodOptional<z.ZodString>;
    latitude: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    longitude: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    accuracyM: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    capturedAt: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type ProofInput = z.infer<typeof proofSchema>;
/** Driver confirms a delivery: full bottles handed over and empties collected, per product. */
export declare const orderDeliverSchema: z.ZodObject<{
    proof: z.ZodOptional<z.ZodObject<{
        otp: z.ZodOptional<z.ZodString>;
        customerCodeScanned: z.ZodDefault<z.ZodBoolean>;
        recipientName: z.ZodOptional<z.ZodString>;
        latitude: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
        longitude: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
        accuracyM: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
        capturedAt: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    idempotencyKey: z.ZodString;
    lines: z.ZodArray<z.ZodObject<{
        productId: z.ZodString;
        deliveredFull: z.ZodCoercedNumber<unknown>;
        collectedEmpty: z.ZodCoercedNumber<unknown>;
    }, z.core.$strip>>;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type OrderDeliverInput = z.infer<typeof orderDeliverSchema>;
export declare const bottleAdjustmentSchema: z.ZodObject<{
    customerId: z.ZodString;
    productId: z.ZodString;
    type: z.ZodEnum<{
        damaged: "damaged";
        lost: "lost";
        adjustment: "adjustment";
    }>;
    quantity: z.ZodCoercedNumber<unknown>;
    note: z.ZodString;
}, z.core.$strip>;
export type BottleAdjustmentInput = z.infer<typeof bottleAdjustmentSchema>;
export declare const movementListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    customerId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const orderFailSchema: z.ZodObject<{
    idempotencyKey: z.ZodString;
    reason: z.ZodEnum<{
        customer_absent: "customer_absent";
        wrong_address: "wrong_address";
        refused: "refused";
        no_access: "no_access";
        other: "other";
    }>;
    note: z.ZodOptional<z.ZodString>;
    proof: z.ZodOptional<z.ZodObject<{
        otp: z.ZodOptional<z.ZodString>;
        customerCodeScanned: z.ZodDefault<z.ZodBoolean>;
        recipientName: z.ZodOptional<z.ZodString>;
        latitude: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
        longitude: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
        accuracyM: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
        capturedAt: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type OrderFailInput = z.infer<typeof orderFailSchema>;
export declare const vehicleCreateSchema: z.ZodObject<{
    code: z.ZodString;
    plate: z.ZodOptional<z.ZodString>;
    depotId: z.ZodOptional<z.ZodString>;
    capacity: z.ZodCoercedNumber<unknown>;
}, z.core.$strip>;
export type VehicleCreateInput = z.infer<typeof vehicleCreateSchema>;
/** A manager adds a driver account. Drivers sign in to the driver app with the company ID, email and password. */
export declare const driverCreateSchema: z.ZodObject<{
    name: z.ZodString;
    email: z.ZodString;
    phone: z.ZodOptional<z.ZodString>;
    password: z.ZodString;
}, z.core.$strip>;
export type DriverCreateInput = z.infer<typeof driverCreateSchema>;
/** Drivers are never deleted (their routes and deliveries keep pointing at them); set active: false instead. */
export declare const driverUpdateSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    email: z.ZodOptional<z.ZodString>;
    phone: z.ZodOptional<z.ZodUnion<readonly [z.ZodString, z.ZodLiteral<"">]>>;
    active: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export type DriverUpdateInput = z.infer<typeof driverUpdateSchema>;
export declare const passwordResetSchema: z.ZodObject<{
    password: z.ZodString;
}, z.core.$strip>;
export type PasswordResetInput = z.infer<typeof passwordResetSchema>;
export declare const driverListQuerySchema: z.ZodObject<{
    status: z.ZodDefault<z.ZodEnum<{
        active: "active";
        all: "all";
    }>>;
}, z.core.$strip>;
export declare const routeCreateSchema: z.ZodObject<{
    routeDate: z.ZodString;
    code: z.ZodString;
    vehicleId: z.ZodString;
    driverId: z.ZodString;
    depotId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type RouteCreateInput = z.infer<typeof routeCreateSchema>;
export declare const routeOrdersSchema: z.ZodObject<{
    orderIds: z.ZodArray<z.ZodString>;
}, z.core.$strip>;
export type RouteOrdersInput = z.infer<typeof routeOrdersSchema>;
export declare const routeListQuerySchema: z.ZodObject<{
    date: z.ZodString;
}, z.core.$strip>;
/** Dispatch loads the van at the depot. Counts are full units per product. */
export declare const vanLoadSchema: z.ZodObject<{
    lines: z.ZodArray<z.ZodObject<{
        productId: z.ZodString;
        full: z.ZodCoercedNumber<unknown>;
    }, z.core.$strip>>;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type VanLoadInput = z.infer<typeof vanLoadSchema>;
/** End-of-day count at the depot: what actually came back on the van. */
export declare const vanReconcileSchema: z.ZodObject<{
    lines: z.ZodArray<z.ZodObject<{
        productId: z.ZodString;
        countedFull: z.ZodCoercedNumber<unknown>;
        countedEmpty: z.ZodCoercedNumber<unknown>;
    }, z.core.$strip>>;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type VanReconcileInput = z.infer<typeof vanReconcileSchema>;
/** Metadata sent with a delivery photo (the image itself is the multipart "photo" field). */
export declare const photoUploadSchema: z.ZodObject<{
    idempotencyKey: z.ZodString;
    takenAt: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type PhotoUploadInput = z.infer<typeof photoUploadSchema>;
/** UAE mobile numbers in any common form: +971 50 123 4567, 00971501234567, 050 123 4567. */
export declare const phoneSchema: z.ZodString;
/** Normalises a phone number to digits with the country code, e.g. "971501234567". Mirrors normalise_phone() in the database. */
export declare function normalisePhone(raw: string): string;
export declare const customerCodeRequestSchema: z.ZodObject<{
    tenant: z.ZodString;
    phone: z.ZodString;
}, z.core.$strip>;
export type CustomerCodeRequestInput = z.infer<typeof customerCodeRequestSchema>;
export declare const customerCodeVerifySchema: z.ZodObject<{
    tenant: z.ZodString;
    phone: z.ZodString;
    code: z.ZodString;
}, z.core.$strip>;
export type CustomerCodeVerifyInput = z.infer<typeof customerCodeVerifySchema>;
/** An order placed by the signed-in customer. The customer comes from the sign-in, never from the body. */
export declare const myOrderCreateSchema: z.ZodObject<{
    deliveryDate: z.ZodString;
    slot: z.ZodOptional<z.ZodString>;
    notes: z.ZodOptional<z.ZodString>;
    items: z.ZodArray<z.ZodObject<{
        productId: z.ZodString;
        quantity: z.ZodCoercedNumber<unknown>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type MyOrderCreateInput = z.infer<typeof myOrderCreateSchema>;
/** Repeat delivery: the same products every 1, 2 or 4 weeks on a weekday (0 = Sunday). */
export declare const planCreateSchema: z.ZodObject<{
    productId: z.ZodString;
    quantity: z.ZodCoercedNumber<unknown>;
    everyWeeks: z.ZodCoercedNumber<unknown>;
    weekday: z.ZodCoercedNumber<unknown>;
    slot: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type PlanCreateInput = z.infer<typeof planCreateSchema>;
export declare const planUpdateSchema: z.ZodObject<{
    quantity: z.ZodOptional<z.ZodCoercedNumber<unknown>>;
    active: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export type PlanUpdateInput = z.infer<typeof planUpdateSchema>;
export declare const DELIVERY_SLOTS: readonly ["8-10", "10-12", "12-14", "14-16", "16-18"];
/** Analytics periods offered on the admin dashboard, in days ending today (UAE time). */
export declare const ANALYTICS_PERIODS: readonly [7, 30, 90];
export declare const analyticsQuerySchema: z.ZodObject<{
    days: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type AnalyticsQuery = z.infer<typeof analyticsQuerySchema>;
