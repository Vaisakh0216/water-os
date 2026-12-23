import { movementListQuerySchema, paginationSchema, type BottleAdjustmentInput } from "@water-os/validation";
import type { z } from "zod";
import { type AuthUser } from "../common/auth-context.js";
import { TenantDb } from "../db/db.module.js";
export declare class BottlesController {
    private readonly tdb;
    constructor(tdb: TenantDb);
    /** Bottles with customers and deposit held, per returnable product. */
    summary(user: AuthUser): Promise<{
        byProduct: {
            productId: string;
            sku: string;
            product: string;
            productAr: string | null;
            withCustomers: number;
            depositHeld: string;
            deliveredToday: number;
            collectedToday: number;
            writtenOff: number;
        }[];
    }>;
    balances(user: AuthUser, q: z.infer<typeof paginationSchema>): Promise<{
        items: {
            customerId: string;
            code: string;
            name: string;
            nameAr: string | null;
            type: "household" | "corporate" | "hotel" | "distributor";
            held: number;
            deposit: string;
            lastMovement: string;
        }[];
        page: number;
        pageSize: number;
        total: number;
    }>;
    movements(user: AuthUser, q: z.infer<typeof movementListQuerySchema>): Promise<{
        items: {
            id: string;
            type: "delivered_full" | "collected_empty" | "damaged" | "lost" | "adjustment";
            quantity: number;
            depositAmount: string;
            note: string | null;
            occurredAt: Date;
            customerId: string;
            customer: string;
            customerAr: string | null;
            product: string;
            productAr: string | null;
            orderId: string | null;
        }[];
        page: number;
        pageSize: number;
    }>;
    /** Manual correction, e.g. after a physical count. Always audited. */
    adjust(user: AuthUser, body: BottleAdjustmentInput): Promise<{
        type: "delivered_full" | "collected_empty" | "damaged" | "lost" | "adjustment";
        id: string;
        tenantId: string;
        customerId: string;
        productId: string;
        orderId: string | null;
        quantity: number;
        depositAmount: string;
        note: string | null;
        idempotencyKey: string | null;
        recordedBy: string | null;
        occurredAt: Date;
    }>;
}
