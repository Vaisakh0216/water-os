import { type CanActivate, type ExecutionContext, ForbiddenException, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import type { Role } from "@water-os/validation";
import { IS_CUSTOMER_ROUTE, IS_PUBLIC, ROLES_KEY, type AuthUser } from "../common/auth-context.js";

/** Global guard: every route needs a valid bearer token unless marked @Public(). */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {}

  async canActivate(ctx: ExecutionContext): Promise<boolean> {
    const targets = [ctx.getHandler(), ctx.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC, targets)) return true;

    const req = ctx.switchToHttp().getRequest();
    const header: string | undefined = req.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
    if (!token) throw new UnauthorizedException();
    let payload: { sub: string; tid: string; role: AuthUser["role"] };
    try {
      payload = await this.jwt.verifyAsync(token);
    } catch {
      throw new UnauthorizedException();
    }
    const user: AuthUser = { userId: payload.sub, tenantId: payload.tid, role: payload.role };
    req.user = user;

    const customerRoute = this.reflector.getAllAndOverride<boolean>(IS_CUSTOMER_ROUTE, targets) ?? false;
    if (customerRoute !== (user.role === "customer")) throw new ForbiddenException();
    if (customerRoute) return true;

    const roles = this.reflector.getAllAndOverride<Role[] | undefined>(ROLES_KEY, targets);
    if (roles && user.role !== "owner" && !roles.includes(user.role as Role)) throw new ForbiddenException();
    return true;
  }
}
