import type { Role } from "@water-os/validation";
export interface AuthUser {
    /** Staff user id, or the customer id when role is "customer". */
    userId: string;
    tenantId: string;
    role: Role | "customer";
}
export declare const IS_PUBLIC = "isPublic";
export declare const Public: () => import("@nestjs/common").CustomDecorator<string>;
/**
 * Marks a customer-app route. Only customer tokens may call it, and customer
 * tokens may call nothing else (not even routes open to every staff role).
 */
export declare const IS_CUSTOMER_ROUTE = "isCustomerRoute";
export declare const CustomerRoute: () => import("@nestjs/common").CustomDecorator<string>;
export declare const ROLES_KEY = "roles";
/** Restrict a route to these roles. Owners are always allowed. */
export declare const Roles: (...roles: Role[]) => import("@nestjs/common").CustomDecorator<string>;
export declare const CurrentUser: (...dataOrPipes: unknown[]) => ParameterDecorator;
