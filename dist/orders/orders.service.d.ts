import type { OrderCreateInput, OrderDeliverInput, OrderFailInput, OrderStatus, PhotoUploadInput } from "@water-os/validation";
import type { AuthUser } from "../common/auth-context.js";
import { TenantDb, type Tx } from "../db/db.module.js";
import { type FileStorage } from "../storage/storage.js";
export declare const MAX_PHOTO_BYTES: number;
export declare class OrdersService {
    private readonly tdb;
    private readonly files;
    constructor(tdb: TenantDb, files: FileStorage);
    list(user: AuthUser, q: {
        page: number;
        pageSize: number;
        status?: OrderStatus;
        deliveryDate?: string;
        customerId?: string;
    }): Promise<{
        items: {
            id: string;
            orderNumber: string;
            status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
            channel: "corporate" | "whatsapp" | "app" | "call_centre" | "recurring" | "manual";
            deliveryDate: string;
            slot: string | null;
            totalAmount: string;
            customerId: string;
            customer: string;
            customerAr: string | null;
            quantity: number;
        }[];
        page: number;
        pageSize: number;
        total: number;
    }>;
    get(user: AuthUser, id: string): Promise<{
        deliveryOtp: string | undefined;
        customer: {
            id: string;
            name: string;
            nameAr: string | null;
            address: string;
            phone: string;
        };
        items: {
            id: string;
            productId: string;
            sku: string;
            product: string;
            productAr: string | null;
            isReturnable: boolean;
            quantity: number;
            unitPrice: string;
            lineTotal: string;
        }[];
        movements: {
            id: string;
            type: "delivered_full" | "collected_empty" | "damaged" | "lost" | "adjustment";
            quantity: number;
            productId: string;
            depositAmount: string;
            occurredAt: Date;
        }[];
        proofs: {
            id: string;
            outcome: "delivered" | "failed";
            failureReason: "customer_absent" | "wrong_address" | "refused" | "no_access" | "other" | null;
            note: string | null;
            otpVerified: boolean;
            customerCodeScanned: boolean;
            recipientName: string | null;
            latitude: string | null;
            longitude: string | null;
            capturedAt: Date | null;
            createdAt: Date;
        }[];
        photos: {
            id: string;
            contentType: string;
            sizeBytes: number;
            takenAt: Date | null;
            createdAt: Date;
        }[];
        id: string;
        tenantId: string;
        orderNumber: string;
        customerId: string;
        channel: "corporate" | "whatsapp" | "app" | "call_centre" | "recurring" | "manual";
        status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
        deliveryDate: string;
        slot: string | null;
        notes: string | null;
        totalAmount: string;
        statusReason: string | null;
        deliveredAt: Date | null;
        recurringPlanId: string | null;
        createdBy: string | null;
        createdAt: Date;
    }>;
    private load;
    /** Drivers may only act on orders that are on their own route once it has started. */
    private assertDriverOwns;
    private writeProof;
    create(user: AuthUser, input: OrderCreateInput): Promise<{
        deliveryOtp: string | undefined;
        customer: {
            id: string;
            name: string;
            nameAr: string | null;
            address: string;
            phone: string;
        };
        items: {
            id: string;
            productId: string;
            sku: string;
            product: string;
            productAr: string | null;
            isReturnable: boolean;
            quantity: number;
            unitPrice: string;
            lineTotal: string;
        }[];
        movements: {
            id: string;
            type: "delivered_full" | "collected_empty" | "damaged" | "lost" | "adjustment";
            quantity: number;
            productId: string;
            depositAmount: string;
            occurredAt: Date;
        }[];
        proofs: {
            id: string;
            outcome: "delivered" | "failed";
            failureReason: "customer_absent" | "wrong_address" | "refused" | "no_access" | "other" | null;
            note: string | null;
            otpVerified: boolean;
            customerCodeScanned: boolean;
            recipientName: string | null;
            latitude: string | null;
            longitude: string | null;
            capturedAt: Date | null;
            createdAt: Date;
        }[];
        photos: {
            id: string;
            contentType: string;
            sizeBytes: number;
            takenAt: Date | null;
            createdAt: Date;
        }[];
        id: string;
        tenantId: string;
        orderNumber: string;
        customerId: string;
        channel: "corporate" | "whatsapp" | "app" | "call_centre" | "recurring" | "manual";
        status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
        deliveryDate: string;
        slot: string | null;
        notes: string | null;
        totalAmount: string;
        statusReason: string | null;
        deliveredAt: Date | null;
        recurringPlanId: string | null;
        createdBy: string | null;
        createdAt: Date;
    }>;
    /**
     * Prices and numbers a new order inside an open tenant transaction. Used by staff,
     * the customer app and repeat-delivery plans. `createdBy` is a staff user id or null.
     */
    insertOrder(tx: Tx, tenantId: string, createdBy: string | null, input: OrderCreateInput & {
        recurringPlanId?: string;
    }): Promise<string>;
    /** Prices order lines at today's product prices. Every product must be active. */
    priceLines(tx: Tx, items: {
        productId: string;
        quantity: number;
    }[]): Promise<{
        lines: {
            productId: string;
            quantity: number;
            unitPrice: string;
            lineTotal: string;
        }[];
        total: number;
    }>;
    /** Replaces an order's lines and total, inside an open tenant transaction. */
    replaceLines(tx: Tx, tenantId: string, orderId: string, items: {
        productId: string;
        quantity: number;
    }[]): Promise<void>;
    /** Loads an order for a caller who is already inside a tenant transaction (customer app). */
    loadIn(tx: Tx, id: string): Promise<{
        deliveryOtp: string | undefined;
        customer: {
            id: string;
            name: string;
            nameAr: string | null;
            address: string;
            phone: string;
        };
        items: {
            id: string;
            productId: string;
            sku: string;
            product: string;
            productAr: string | null;
            isReturnable: boolean;
            quantity: number;
            unitPrice: string;
            lineTotal: string;
        }[];
        movements: {
            id: string;
            type: "delivered_full" | "collected_empty" | "damaged" | "lost" | "adjustment";
            quantity: number;
            productId: string;
            depositAmount: string;
            occurredAt: Date;
        }[];
        proofs: {
            id: string;
            outcome: "delivered" | "failed";
            failureReason: "customer_absent" | "wrong_address" | "refused" | "no_access" | "other" | null;
            note: string | null;
            otpVerified: boolean;
            customerCodeScanned: boolean;
            recipientName: string | null;
            latitude: string | null;
            longitude: string | null;
            capturedAt: Date | null;
            createdAt: Date;
        }[];
        photos: {
            id: string;
            contentType: string;
            sizeBytes: number;
            takenAt: Date | null;
            createdAt: Date;
        }[];
        id: string;
        tenantId: string;
        orderNumber: string;
        customerId: string;
        channel: "corporate" | "whatsapp" | "app" | "call_centre" | "recurring" | "manual";
        status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
        deliveryDate: string;
        slot: string | null;
        notes: string | null;
        totalAmount: string;
        statusReason: string | null;
        deliveredAt: Date | null;
        recurringPlanId: string | null;
        createdBy: string | null;
        createdAt: Date;
    }>;
    setStatus(user: AuthUser, id: string, status: OrderStatus, reason?: string): Promise<{
        deliveryOtp: string | undefined;
        customer: {
            id: string;
            name: string;
            nameAr: string | null;
            address: string;
            phone: string;
        };
        items: {
            id: string;
            productId: string;
            sku: string;
            product: string;
            productAr: string | null;
            isReturnable: boolean;
            quantity: number;
            unitPrice: string;
            lineTotal: string;
        }[];
        movements: {
            id: string;
            type: "delivered_full" | "collected_empty" | "damaged" | "lost" | "adjustment";
            quantity: number;
            productId: string;
            depositAmount: string;
            occurredAt: Date;
        }[];
        proofs: {
            id: string;
            outcome: "delivered" | "failed";
            failureReason: "customer_absent" | "wrong_address" | "refused" | "no_access" | "other" | null;
            note: string | null;
            otpVerified: boolean;
            customerCodeScanned: boolean;
            recipientName: string | null;
            latitude: string | null;
            longitude: string | null;
            capturedAt: Date | null;
            createdAt: Date;
        }[];
        photos: {
            id: string;
            contentType: string;
            sizeBytes: number;
            takenAt: Date | null;
            createdAt: Date;
        }[];
        id: string;
        tenantId: string;
        orderNumber: string;
        customerId: string;
        channel: "corporate" | "whatsapp" | "app" | "call_centre" | "recurring" | "manual";
        status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
        deliveryDate: string;
        slot: string | null;
        notes: string | null;
        totalAmount: string;
        statusReason: string | null;
        deliveredAt: Date | null;
        recurringPlanId: string | null;
        createdBy: string | null;
        createdAt: Date;
    }>;
    /**
     * Records a completed delivery: marks the order delivered and writes the bottle
     * ledger (full bottles out, empties back, deposit change). Retrying with the same
     * idempotency key returns the same result without writing twice, which matters
     * for drivers who submit from a flaky connection.
     */
    deliver(user: AuthUser, id: string, input: OrderDeliverInput): Promise<{
        deliveryOtp: string | undefined;
        customer: {
            id: string;
            name: string;
            nameAr: string | null;
            address: string;
            phone: string;
        };
        items: {
            id: string;
            productId: string;
            sku: string;
            product: string;
            productAr: string | null;
            isReturnable: boolean;
            quantity: number;
            unitPrice: string;
            lineTotal: string;
        }[];
        movements: {
            id: string;
            type: "delivered_full" | "collected_empty" | "damaged" | "lost" | "adjustment";
            quantity: number;
            productId: string;
            depositAmount: string;
            occurredAt: Date;
        }[];
        proofs: {
            id: string;
            outcome: "delivered" | "failed";
            failureReason: "customer_absent" | "wrong_address" | "refused" | "no_access" | "other" | null;
            note: string | null;
            otpVerified: boolean;
            customerCodeScanned: boolean;
            recipientName: string | null;
            latitude: string | null;
            longitude: string | null;
            capturedAt: Date | null;
            createdAt: Date;
        }[];
        photos: {
            id: string;
            contentType: string;
            sizeBytes: number;
            takenAt: Date | null;
            createdAt: Date;
        }[];
        id: string;
        tenantId: string;
        orderNumber: string;
        customerId: string;
        channel: "corporate" | "whatsapp" | "app" | "call_centre" | "recurring" | "manual";
        status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
        deliveryDate: string;
        slot: string | null;
        notes: string | null;
        totalAmount: string;
        statusReason: string | null;
        deliveredAt: Date | null;
        recurringPlanId: string | null;
        createdBy: string | null;
        createdAt: Date;
    }>;
    /** Driver could not deliver. The order goes back to dispatch with the reason and where it happened. */
    fail(user: AuthUser, id: string, input: OrderFailInput): Promise<{
        deliveryOtp: string | undefined;
        customer: {
            id: string;
            name: string;
            nameAr: string | null;
            address: string;
            phone: string;
        };
        items: {
            id: string;
            productId: string;
            sku: string;
            product: string;
            productAr: string | null;
            isReturnable: boolean;
            quantity: number;
            unitPrice: string;
            lineTotal: string;
        }[];
        movements: {
            id: string;
            type: "delivered_full" | "collected_empty" | "damaged" | "lost" | "adjustment";
            quantity: number;
            productId: string;
            depositAmount: string;
            occurredAt: Date;
        }[];
        proofs: {
            id: string;
            outcome: "delivered" | "failed";
            failureReason: "customer_absent" | "wrong_address" | "refused" | "no_access" | "other" | null;
            note: string | null;
            otpVerified: boolean;
            customerCodeScanned: boolean;
            recipientName: string | null;
            latitude: string | null;
            longitude: string | null;
            capturedAt: Date | null;
            createdAt: Date;
        }[];
        photos: {
            id: string;
            contentType: string;
            sizeBytes: number;
            takenAt: Date | null;
            createdAt: Date;
        }[];
        id: string;
        tenantId: string;
        orderNumber: string;
        customerId: string;
        channel: "corporate" | "whatsapp" | "app" | "call_centre" | "recurring" | "manual";
        status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
        deliveryDate: string;
        slot: string | null;
        notes: string | null;
        totalAmount: string;
        statusReason: string | null;
        deliveredAt: Date | null;
        recurringPlanId: string | null;
        createdBy: string | null;
        createdAt: Date;
    }>;
    /** A delivery from a van on the road takes full bottles off it and puts empties on it. */
    private takeFromVan;
    /** Remembers where the customer is from the first precise GPS fix at their door, for route planning. */
    private learnLocation;
    /**
     * Stores a photo taken at the door. Retrying with the same idempotency key
     * returns the photo already stored. Drivers may add photos to their own stops,
     * also just after finishing the route, because photos sync after the delivery.
     */
    addPhoto(user: AuthUser, id: string, input: PhotoUploadInput, data: Buffer): Promise<{
        id: string;
    }>;
    photo(user: AuthUser, id: string, photoId: string): Promise<{
        contentType: string;
        data: Buffer<ArrayBufferLike>;
    }>;
}
