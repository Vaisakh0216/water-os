import { type RouteCreateInput, type StopCreateInput, type StopUpdateInput, type VanLoadInput, type VanReconcileInput } from "@water-os/validation";
import type { AuthUser } from "../common/auth-context.js";
import { TenantDb } from "../db/db.module.js";
import { MessagesService } from "../messaging/messages.js";
import { OrdersService } from "../orders/orders.service.js";
export declare class RoutesService {
    private readonly tdb;
    private readonly messages;
    private readonly orders;
    constructor(tdb: TenantDb, messages: MessagesService, orders: OrdersService);
    /** Routes for a day with their load, plus that day's orders not yet on a route. */
    board(user: AuthUser, date: string): Promise<{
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
    private stopsFor;
    create(user: AuthUser, input: RouteCreateInput): Promise<{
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
    private loadRoute;
    /** Adds orders to the end of a route, checking the date, status and van capacity. */
    assign(user: AuthUser, id: string, orderIds: string[]): Promise<{
        added: number;
    }>;
    unassign(user: AuthUser, id: string, orderId: string): Promise<{
        removed: string;
    }>;
    /** Sets the visiting order. orderIds must be exactly the route's current orders. */
    reorder(user: AuthUser, id: string, orderIds: string[]): Promise<{
        ok: boolean;
    }>;
    /**
     * Adds a brand-new stop: creates the order for the route's day and puts it on the
     * route, at the end or at `position`. On a started route the customer gets the
     * delivery code straight away, as they would have when the van left.
     */
    addStop(user: AuthUser, id: string, input: StopCreateInput): Promise<{
        orderId: string;
        orderNumber: string;
    }>;
    /** Changes an open stop: slot, note, items (re-priced, within van capacity) or its place on the route. */
    updateStop(user: AuthUser, id: string, orderId: string, input: StopUpdateInput): Promise<{
        ok: boolean;
    }>;
    /** Deletes a stop: the order is cancelled with a reason and leaves the route. Delivered stops stay. */
    cancelStop(user: AuthUser, id: string, orderId: string, reason: string): Promise<{
        cancelled: string;
    }>;
    /** A stop that can still be changed: on this route and not delivered, failed or cancelled. */
    private openStop;
    /** Bottles currently planned on a route. */
    private loadOf;
    /** Moves one stop to a 1-based position (clamped to the route) and renumbers the rest. */
    private placeAt;
    private renumber;
    /** Van leaves the depot: scheduled orders on the route go out for delivery, and their customers get the delivery code. */
    start(user: AuthUser, id: string): Promise<{
        status: string;
    }>;
    complete(user: AuthUser, id: string): Promise<{
        status: string;
    }>;
    private assertCanDrive;
    /** The signed-in driver's routes for a day, with everything needed at the door except the delivery code. */
    driverDay(user: AuthUser, date: string): Promise<{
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
    /**
     * Re-orders the stops that are still to be visited to shorten the drive, keeping
     * delivery-slot order. Finished stops keep their place at the front.
     */
    optimise(user: AuthUser, id: string): Promise<{
        orderIds: string[];
        beforeKm: number;
        afterKm: number;
        missingLocation: number;
    }>;
    /** Per product: what the route's orders need, what was loaded, handed over and collected, and what should be on the van now. */
    private stockLines;
    /** Van stock for a route, with the end-of-day count once it has been done. */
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
    /** Records stock put on the van at the depot. Can be topped up until the end-of-day count. */
    load(user: AuthUser, id: string, input: VanLoadInput): Promise<{
        onVan: number;
    }>;
    /** End-of-day count at the depot. Stores expected against counted per product; done once per route. */
    reconcile(user: AuthUser, id: string, input: VanReconcileInput): Promise<{
        ok: boolean;
    }>;
}
