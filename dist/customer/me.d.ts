import { type MyOrderCreateInput, type PlanCreateInput, type PlanUpdateInput } from "@water-os/validation";
import { type AuthUser } from "../common/auth-context.js";
import { TenantDb } from "../db/db.module.js";
import { OrdersService } from "../orders/orders.service.js";
import { ProductsService } from "../products/products.controller.js";
import { RecurringService } from "./recurring.js";
/**
 * Everything the customer app can see and do. The customer is always the
 * signed-in one (user.userId); no endpoint takes a customer id from the request.
 */
export declare class MeService {
    private readonly tdb;
    private readonly orders;
    private readonly recurring;
    private readonly products_;
    constructor(tdb: TenantDb, orders: OrdersService, recurring: RecurringService, products_: ProductsService);
    home(user: AuthUser): Promise<{
        customer: {
            id: string;
            code: string;
            name: string;
            nameAr: string | null;
            phone: string;
            address: string;
            area: string | null;
        };
        tenant: {
            name: string;
            nameAr: string | null;
            currency: string;
        } | undefined;
        bottles: {
            productId: string;
            product: string;
            productAr: string | null;
            held: number;
            depositHeld: string;
        }[];
        upcoming: {
            deliveryOtp: string | undefined;
            items: {
                orderId: string;
                productId: string;
                product: string;
                productAr: string | null;
                quantity: number;
            }[];
            id: string;
            orderNumber: string;
            status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
            channel: "corporate" | "whatsapp" | "app" | "call_centre" | "recurring" | "manual";
            deliveryDate: string;
            slot: string | null;
            totalAmount: string;
            deliveredAt: Date | null;
            recurringPlanId: string | null;
        }[];
    }>;
    private myOrders;
    ordersList(user: AuthUser): Promise<{
        deliveryOtp: string | undefined;
        items: {
            orderId: string;
            productId: string;
            product: string;
            productAr: string | null;
            quantity: number;
        }[];
        id: string;
        orderNumber: string;
        status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
        channel: "corporate" | "whatsapp" | "app" | "call_centre" | "recurring" | "manual";
        deliveryDate: string;
        slot: string | null;
        totalAmount: string;
        deliveredAt: Date | null;
        recurringPlanId: string | null;
    }[]>;
    products(user: AuthUser): Promise<(Omit<{
        id: string;
        sku: string;
        name: string;
        nameAr: string | null;
        sizeLitres: string;
        isReturnable: boolean;
        unitPrice: string;
        depositAmount: string;
        active: boolean;
        imageUpdatedAt: Date | null;
    }, "imageUpdatedAt"> & {
        imageVersion: number | null;
    })[]>;
    createOrder(user: AuthUser, input: MyOrderCreateInput): Promise<{
        deliveryOtp: string | undefined;
        items: {
            orderId: string;
            productId: string;
            product: string;
            productAr: string | null;
            quantity: number;
        }[];
        id: string;
        orderNumber: string;
        status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
        channel: "corporate" | "whatsapp" | "app" | "call_centre" | "recurring" | "manual";
        deliveryDate: string;
        slot: string | null;
        totalAmount: string;
        deliveredAt: Date | null;
        recurringPlanId: string | null;
    } | undefined>;
    /** Customers can cancel until dispatch puts the order on a route. */
    cancelOrder(user: AuthUser, id: string): Promise<{
        status: string;
    }>;
    plans(user: AuthUser): Promise<{
        id: string;
        productId: string;
        product: string;
        productAr: string | null;
        quantity: number;
        everyWeeks: number;
        weekday: number;
        slot: string | null;
        nextDate: string;
        active: boolean;
    }[]>;
    createPlan(user: AuthUser, input: PlanCreateInput): Promise<{
        id: string;
        productId: string;
        product: string;
        productAr: string | null;
        quantity: number;
        everyWeeks: number;
        weekday: number;
        slot: string | null;
        nextDate: string;
        active: boolean;
    }[]>;
    updatePlan(user: AuthUser, id: string, input: PlanUpdateInput): Promise<{
        id: string;
        productId: string;
        product: string;
        productAr: string | null;
        quantity: number;
        everyWeeks: number;
        weekday: number;
        slot: string | null;
        nextDate: string;
        active: boolean;
    }[]>;
}
export declare class MeController {
    private readonly svc;
    private readonly productsSvc;
    constructor(svc: MeService, productsSvc: ProductsService);
    home(user: AuthUser): Promise<{
        customer: {
            id: string;
            code: string;
            name: string;
            nameAr: string | null;
            phone: string;
            address: string;
            area: string | null;
        };
        tenant: {
            name: string;
            nameAr: string | null;
            currency: string;
        } | undefined;
        bottles: {
            productId: string;
            product: string;
            productAr: string | null;
            held: number;
            depositHeld: string;
        }[];
        upcoming: {
            deliveryOtp: string | undefined;
            items: {
                orderId: string;
                productId: string;
                product: string;
                productAr: string | null;
                quantity: number;
            }[];
            id: string;
            orderNumber: string;
            status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
            channel: "corporate" | "whatsapp" | "app" | "call_centre" | "recurring" | "manual";
            deliveryDate: string;
            slot: string | null;
            totalAmount: string;
            deliveredAt: Date | null;
            recurringPlanId: string | null;
        }[];
    }>;
    products(user: AuthUser): Promise<(Omit<{
        id: string;
        sku: string;
        name: string;
        nameAr: string | null;
        sizeLitres: string;
        isReturnable: boolean;
        unitPrice: string;
        depositAmount: string;
        active: boolean;
        imageUpdatedAt: Date | null;
    }, "imageUpdatedAt"> & {
        imageVersion: number | null;
    })[]>;
    productImage(user: AuthUser, id: string): Promise<import("@nestjs/common").StreamableFile>;
    orders(user: AuthUser): Promise<{
        deliveryOtp: string | undefined;
        items: {
            orderId: string;
            productId: string;
            product: string;
            productAr: string | null;
            quantity: number;
        }[];
        id: string;
        orderNumber: string;
        status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
        channel: "corporate" | "whatsapp" | "app" | "call_centre" | "recurring" | "manual";
        deliveryDate: string;
        slot: string | null;
        totalAmount: string;
        deliveredAt: Date | null;
        recurringPlanId: string | null;
    }[]>;
    createOrder(user: AuthUser, body: MyOrderCreateInput): Promise<{
        deliveryOtp: string | undefined;
        items: {
            orderId: string;
            productId: string;
            product: string;
            productAr: string | null;
            quantity: number;
        }[];
        id: string;
        orderNumber: string;
        status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
        channel: "corporate" | "whatsapp" | "app" | "call_centre" | "recurring" | "manual";
        deliveryDate: string;
        slot: string | null;
        totalAmount: string;
        deliveredAt: Date | null;
        recurringPlanId: string | null;
    } | undefined>;
    cancel(user: AuthUser, id: string): Promise<{
        status: string;
    }>;
    plans(user: AuthUser): Promise<{
        id: string;
        productId: string;
        product: string;
        productAr: string | null;
        quantity: number;
        everyWeeks: number;
        weekday: number;
        slot: string | null;
        nextDate: string;
        active: boolean;
    }[]>;
    createPlan(user: AuthUser, body: PlanCreateInput): Promise<{
        id: string;
        productId: string;
        product: string;
        productAr: string | null;
        quantity: number;
        everyWeeks: number;
        weekday: number;
        slot: string | null;
        nextDate: string;
        active: boolean;
    }[]>;
    updatePlan(user: AuthUser, id: string, body: PlanUpdateInput): Promise<{
        id: string;
        productId: string;
        product: string;
        productAr: string | null;
        quantity: number;
        everyWeeks: number;
        weekday: number;
        slot: string | null;
        nextDate: string;
        active: boolean;
    }[]>;
}
