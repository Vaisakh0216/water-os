var __decorate = (this && this.__decorate) || function (decorators, target, key, desc) {
    var c = arguments.length, r = c < 3 ? target : desc === null ? desc = Object.getOwnPropertyDescriptor(target, key) : desc, d;
    if (typeof Reflect === "object" && typeof Reflect.decorate === "function") r = Reflect.decorate(decorators, target, key, desc);
    else for (var i = decorators.length - 1; i >= 0; i--) if (d = decorators[i]) r = (c < 3 ? d(r) : c > 3 ? d(target, key, r) : d(target, key)) || r;
    return c > 3 && r && Object.defineProperty(target, key, r), r;
};
import { Module } from "@nestjs/common";
import { APP_GUARD } from "@nestjs/core";
import { JwtModule } from "@nestjs/jwt";
import { APP_CONFIG } from "../config.js";
import { AuthController } from "./auth.controller.js";
import { AuthGuard } from "./auth.guard.js";
import { AuthService } from "./auth.service.js";
let AuthModule = class AuthModule {
};
AuthModule = __decorate([
    Module({
        imports: [
            JwtModule.registerAsync({
                global: true,
                inject: [APP_CONFIG],
                useFactory: (config) => ({
                    secret: config.JWT_SECRET,
                    signOptions: { expiresIn: config.JWT_EXPIRES_IN_SECONDS },
                }),
            }),
        ],
        controllers: [AuthController],
        providers: [AuthService, { provide: APP_GUARD, useClass: AuthGuard }],
    })
], AuthModule);
export { AuthModule };
//# sourceMappingURL=auth.module.js.map