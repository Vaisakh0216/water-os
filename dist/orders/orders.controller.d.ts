import { StreamableFile } from "@nestjs/common";
import { orderListQuerySchema, orderStatusSchema } from "@water-os/validation";
import type { OrderCreateInput, OrderDeliverInput, OrderFailInput, PhotoUploadInput } from "@water-os/validation";
import type { z } from "zod";
import { type AuthUser } from "../common/auth-context.js";
import { OrdersService } from "./orders.service.js";
export declare class OrdersController {
    private readonly svc;
    constructor(svc: OrdersService);
    list(user: AuthUser, q: z.infer<typeof orderListQuerySchema>): Promise<{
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
    create(user: AuthUser, body: OrderCreateInput): Promise<{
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
    status(user: AuthUser, id: string, body: z.infer<typeof orderStatusSchema>): Promise<{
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
    deliver(user: AuthUser, id: string, body: OrderDeliverInput): Promise<{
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
    fail(user: AuthUser, id: string, body: OrderFailInput): Promise<{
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
    /** Multipart upload: the image in "photo", plus idempotencyKey and takenAt fields. */
    addPhoto(user: AuthUser, id: string, body: PhotoUploadInput, file: {
        buffer: Buffer;
    } | undefined): Promise<{
        id: string;
    }>;
    photo(user: AuthUser, id: string, photoId: string): Promise<StreamableFile>;
}
