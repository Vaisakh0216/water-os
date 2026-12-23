import { routeListQuerySchema } from "@water-os/validation";
import type { RouteCreateInput, RouteOrdersInput, StopCancelInput, StopCreateInput, StopUpdateInput, VanLoadInput, VanReconcileInput } from "@water-os/validation";
import type { z } from "zod";
import { type AuthUser } from "../common/auth-context.js";
import { RoutesService } from "./routes.service.js";
export declare class RoutesController {
    private readonly svc;
    constructor(svc: RoutesService);
    /** Dispatch board for a day. */
    board(user: AuthUser, q: z.infer<typeof routeListQuerySchema>): Promise<{
        date: string;
        routes: {
            load: number;
            km: number;
            missingLocation: number;
            stops: {
                id: string;
                routeId: string;
                sequence: number;
                orderId: string;
                orderNumber: string;
                status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
                slot: string | null;
                customerId: string;
                customerCode: string;
                customer: string;
                customerAr: string | null;
                address: string;
                area: string | null;
                phone: string;
                quantity: number;
                latitude: number | null;
                longitude: number | null;
            }[];
            id: string;
            code: string;
            status: "planned" | "in_progress" | "completed";
            routeDate: string;
            vehicleId: string;
            vehicle: string;
            capacity: number;
            driverId: string;
            driver: string;
            depot: string | null;
            depotAr: string | null;
        }[];
        unassigned: {
            id: string;
            orderNumber: string;
            status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
            slot: string | null;
            customer: string;
            customerAr: string | null;
            area: string | null;
            quantity: number;
        }[];
    }>;
    create(user: AuthUser, body: RouteCreateInput): Promise<{
        code: string;
        id: string;
        tenantId: string;
        createdAt: Date;
        depotId: string | null;
        status: "planned" | "in_progress" | "completed";
        routeDate: string;
        vehicleId: string;
        driverId: string;
        startedAt: Date | null;
        completedAt: Date | null;
    }>;
    assign(user: AuthUser, id: string, body: RouteOrdersInput): Promise<{
        added: number;
    }>;
    unassign(user: AuthUser, id: string, orderId: string): Promise<{
        removed: string;
    }>;
    /** Creates a new order for the route's day and adds it as a stop. */
    addStop(user: AuthUser, id: string, body: StopCreateInput): Promise<{
        orderId: string;
        orderNumber: string;
    }>;
    updateStop(user: AuthUser, id: string, orderId: string, body: StopUpdateInput): Promise<{
        ok: boolean;
    }>;
    /** Deletes a stop for good: cancels its order. To only take it off the route, use DELETE :id/orders/:orderId. */
    cancelStop(user: AuthUser, id: string, orderId: string, body: StopCancelInput): Promise<{
        cancelled: string;
    }>;
    reorder(user: AuthUser, id: string, body: RouteOrdersInput): Promise<{
        ok: boolean;
    }>;
    /** Re-orders open stops for the shortest drive, keeping slot order. */
    optimise(user: AuthUser, id: string): Promise<{
        orderIds: string[];
        beforeKm: number;
        afterKm: number;
        missingLocation: number;
    }>;
    stock(user: AuthUser, id: string): Promise<{
        route: {
            id: string;
            code: string;
            status: "planned" | "in_progress" | "completed";
            routeDate: string;
            vehicle: string;
            capacity: number;
            driver: string;
            depot: string | null;
            depotAr: string | null;
        };
        lines: {
            productId: string;
            sku: string;
            product: string;
            productAr: string | null;
            isReturnable: boolean;
            ordered: number;
            loaded: number;
            delivered: number;
            collected: number;
            expectedFull: number;
            expectedEmpty: number;
            countedFull: number | null;
            countedEmpty: number | null;
            varianceFull: number | null;
            varianceEmpty: number | null;
            shortageValue: string;
        }[];
        loads: {
            id: string;
            productId: string;
            full: number;
            note: string | null;
            at: Date;
            by: string | null;
        }[];
        onVan: number;
        reconciled: {
            at: Date;
            note: string | null;
            by: string | null;
            shortageValue: string;
        } | null;
    }>;
    load(user: AuthUser, id: string, body: VanLoadInput): Promise<{
        onVan: number;
    }>;
    /** End-of-day van count at the depot. */
    reconcile(user: AuthUser, id: string, body: VanReconcileInput): Promise<{
        ok: boolean;
    }>;
    start(user: AuthUser, id: string): Promise<{
        status: string;
    }>;
    complete(user: AuthUser, id: string): Promise<{
        status: string;
    }>;
}
export declare class DriverController {
    private readonly svc;
    constructor(svc: RoutesService);
    /** The signed-in driver's routes and stops for a day. */
    day(user: AuthUser, q: z.infer<typeof routeListQuerySchema>): Promise<{
        date: string;
        routes: {
            stock: {
                productId: string;
                product: string;
                productAr: string | null;
                isReturnable: boolean;
                loaded: number;
                delivered: number;
                onVanFull: number;
                onVanEmpty: number;
            }[];
            stops: {
                items: {
                    customerHolds: number;
                    orderId: string;
                    productId: string;
                    product: string;
                    productAr: string | null;
                    isReturnable: boolean;
                    quantity: number;
                }[];
                id: string;
                routeId: string;
                sequence: number;
                orderId: string;
                orderNumber: string;
                status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
                slot: string | null;
                customerId: string;
                customerCode: string;
                customer: string;
                customerAr: string | null;
                address: string;
                area: string | null;
                phone: string;
                quantity: number;
                latitude: number | null;
                longitude: number | null;
            }[];
            id: string;
            code: string;
            status: "planned" | "in_progress" | "completed";
            routeDate: string;
            vehicle: string;
            capacity: number;
            depot: string | null;
            depotAr: string | null;
        }[];
    }>;
}
