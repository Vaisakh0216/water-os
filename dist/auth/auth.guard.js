var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
var __metadata = (this && this.__metadata) || function (k, v) {
    if (typeof Reflect === "object" && typeof Reflect.metadata === "function") return Reflect.metadata(k, v);
};
var __param = (this && this.__param) || function (paramIndex, decorator) {
    return function (target, key) { decorator(target, key, paramIndex); }
};
import { ForbiddenException, Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
import { IS_CUSTOMER_ROUTE, IS_PUBLIC, ROLES_KEY } from "../common/auth-context.js";
/** Global guard: every route needs a valid bearer token unless marked @Public(). */
let AuthGuard = class AuthGuard {
    reflector;
    jwt;
    constructor(reflector, jwt) {
        this.reflector = reflector;
        this.jwt = jwt;
    }
    async canActivate(ctx) {
        const targets = [ctx.getHandler(), ctx.getClass()];
        if (this.reflector.getAllAndOverride(IS_PUBLIC, targets))
            return true;
        const req = ctx.switchToHttp().getRequest();
        const header = req.headers.authorization;
        const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
        if (!token)
            throw new UnauthorizedException();
        let payload;
        try {
            payload = await this.jwt.verifyAsync(token);
        }
        catch {
            throw new UnauthorizedException();
        }
        const user = { userId: payload.sub, tenantId: payload.tid, role: payload.role };
        req.user = user;
        const customerRoute = this.reflector.getAllAndOverride(IS_CUSTOMER_ROUTE, targets) ?? false;
        if (customerRoute !== (user.role === "customer"))
            throw new ForbiddenException();
        if (customerRoute)
            return true;
        const roles = this.reflector.getAllAndOverride(ROLES_KEY, targets);
        if (roles && user.role !== "owner" && !roles.includes(user.role))
            throw new ForbiddenException();
        return true;
    }
};
AuthGuard = __decorate([
    Injectable(),
    __param(0, Inject(Reflector)),
    __param(1, Inject(JwtService)),
    __metadata("design:paramtypes", [Reflector,
        JwtService])
], AuthGuard);
export { AuthGuard };
//# sourceMappingURL=auth.guard.js.map