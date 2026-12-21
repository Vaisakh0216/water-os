import { createParamDecorator, type ExecutionContext, SetMetadata } from "@nestjs/common";
import type { Role } from "@water-os/validation";

export interface AuthUser {
  /** Staff user id, or the customer id when role is "customer". */
  userId: string;
  tenantId: string;
  role: Role | "customer";
}

export const IS_PUBLIC = "isPublic";
export const Public = () => SetMetadata(IS_PUBLIC, true);

/**
 * Marks a customer-app route. Only customer tokens may call it, and customer
 * tokens may call nothing else (not even routes open to every staff role).
 */
export const IS_CUSTOMER_ROUTE = "isCustomerRoute";
export const CustomerRoute = () => SetMetadata(IS_CUSTOMER_ROUTE, true);

export const ROLES_KEY = "roles";
/** Restrict a route to these roles. Owners are always allowed. */
export const Roles = (...roles: Role[]) => SetMetadata(ROLES_KEY, roles);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user;
});
