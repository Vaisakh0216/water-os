import { type AnalyticsQuery } from "@water-os/validation";
import { type AuthUser } from "../common/auth-context.js";
import { TenantDb } from "../db/db.module.js";
export declare class DashboardController {
    private readonly tdb;
    constructor(tdb: TenantDb);
    summary(user: AuthUser): Promise<{
        today: {
            planned: number;
            delivered: number;
            failed: number;
            outForDelivery: number;
            revenue: string;
        } | undefined;
        bottles: {
            withCustomers: number;
            collectedToday: number;
        } | undefined;
        customers: {
            active: number;
        } | undefined;
        byStatus: {
            status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
            n: number;
        }[];
    }>;
    /**
     * Business analytics for the last `days` days up to today (UAE time), with the
     * same-length period before it for comparison. Orders count on their delivery date.
     */
    analytics(user: AuthUser, q: AnalyticsQuery): Promise<{
        range: {
            from: string;
            to: string;
            days: number;
            previousFrom: string;
            previousTo: string;
        };
        current: {
            deliveredFull: number;
            collectedEmpty: number;
            newCustomers: number;
            revenue: string;
            delivered: number;
            failed: number;
            orders: number;
            onTime: number;
            withSlot: number;
            units: number;
        };
        previous: {
            deliveredFull: number;
            collectedEmpty: number;
            newCustomers: number;
            revenue: string;
            delivered: number;
            failed: number;
            orders: number;
            onTime: number;
            withSlot: number;
            units: number;
        };
        daily: {
            date: string;
            revenue: string;
            delivered: number;
            failed: number;
        }[];
        channels: {
            channel: string;
            orders: number;
            revenue: string;
        }[];
        products: {
            id: string;
            sku: string;
            name: string;
            nameAr: string | null;
            sizeLitres: string;
            isReturnable: boolean;
            imageVersion: number | null;
            units: number;
            revenue: string;
        }[];
        failureReasons: {
            reason: string;
            n: number;
        }[];
        topCustomers: {
            id: string;
            code: string;
            name: string;
            nameAr: string | null;
            type: string;
            orders: number;
            revenue: string;
        }[];
        areas: {
            area: string;
            orders: number;
            revenue: string;
        }[];
        standing: {
            bottlesOut: number;
            depositsHeld: string;
            activePlans: number;
            activeCustomers: number;
            vanShortage: string;
        };
    }>;
}
