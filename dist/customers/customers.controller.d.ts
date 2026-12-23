import { customerListQuerySchema } from "@water-os/validation";
import type { CustomerCreateInput, CustomerUpdateInput } from "@water-os/validation";
import type { z } from "zod";
import { type AuthUser } from "../common/auth-context.js";
import { CustomersService } from "./customers.service.js";
export declare class CustomersController {
    private readonly svc;
    constructor(svc: CustomersService);
    list(user: AuthUser, q: z.infer<typeof customerListQuerySchema>): Promise<{
        items: {
            id: string;
            code: string;
            name: string;
            nameAr: string | null;
            type: "household" | "corporate" | "hotel" | "distributor";
            phone: string;
            area: string | null;
            depot: string | null;
            depotAr: string | null;
            bottlesHeld: number;
        }[];
        page: number;
        pageSize: number;
        total: number;
    }>;
    get(user: AuthUser, id: string): Promise<{
        balances: {
            productId: string;
            sku: string;
            product: string;
            productAr: string | null;
            held: number;
            deposit: string;
        }[];
        recentOrders: {
            id: string;
            orderNumber: string;
            status: "new" | "scheduled" | "out_for_delivery" | "delivered" | "failed" | "cancelled";
            deliveryDate: string;
            totalAmount: string;
        }[];
        recentMovements: {
            id: string;
            type: "delivered_full" | "collected_empty" | "damaged" | "lost" | "adjustment";
            quantity: number;
            product: string;
            productAr: string | null;
            note: string | null;
            occurredAt: Date;
        }[];
        plans: {
            id: string;
            product: string;
            productAr: string | null;
            quantity: number;
            everyWeeks: number;
            weekday: number;
            slot: string | null;
            nextDate: string;
            active: boolean;
        }[];
        id: string;
        tenantId: string;
        code: string;
        name: string;
        nameAr: string | null;
        type: "household" | "corporate" | "hotel" | "distributor";
        phone: string;
        email: string | null;
        address: string;
        area: string | null;
        depotId: string | null;
        latitude: number | null;
        longitude: number | null;
        active: boolean;
        createdAt: Date;
    }>;
    create(user: AuthUser, body: CustomerCreateInput): Promise<{
        type: "household" | "corporate" | "hotel" | "distributor";
        name: string;
        email: string | null;
        code: string;
        id: string;
        tenantId: string;
        phone: string;
        active: boolean;
        createdAt: Date;
        nameAr: string | null;
        address: string;
        area: string | null;
        depotId: string | null;
        latitude: number | null;
        longitude: number | null;
    }>;
    update(user: AuthUser, id: string, body: CustomerUpdateInput): Promise<{
        id: string;
        tenantId: string;
        code: string;
        name: string;
        nameAr: string | null;
        type: "household" | "corporate" | "hotel" | "distributor";
        phone: string;
        email: string | null;
        address: string;
        area: string | null;
        depotId: string | null;
        latitude: number | null;
        longitude: number | null;
        active: boolean;
        createdAt: Date;
    }>;
}
