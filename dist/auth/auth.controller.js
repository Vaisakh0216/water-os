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
import { Body, Controller, Get, HttpCode, Inject, Post } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { schema } from "@water-os/db";
import { loginSchema } from "@water-os/validation";
import { CurrentUser, Public } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { TenantDb } from "../db/db.module.js";
import { AuthService } from "./auth.service.js";
let AuthController = class AuthController {
    auth;
    tdb;
    constructor(auth, tdb) {
        this.auth = auth;
        this.tdb = tdb;
    }
    login(body) {
        return this.auth.login(body);
    }
    me(user) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [u] = await tx
                .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, role: schema.users.role })
                .from(schema.users)
                .where(eq(schema.users.id, user.userId));
            const [t] = await tx
                .select({ id: schema.tenants.id, name: schema.tenants.name, nameAr: schema.tenants.nameAr, currency: schema.tenants.currency })
                .from(schema.tenants);
            return { user: u, tenant: t };
        });
    }
};
__decorate([
    Public(),
    Post("login"),
    HttpCode(200),
    __param(0, Body(new ZodPipe(loginSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "login", null);
__decorate([
    Get("me"),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], AuthController.prototype, "me", null);
AuthController = __decorate([
    Controller("auth"),
    __param(0, Inject(AuthService)),
    __param(1, Inject(TenantDb)),
    __metadata("design:paramtypes", [AuthService,
        TenantDb])
], AuthController);
export { AuthController };
//# sourceMappingURL=auth.controller.js.map