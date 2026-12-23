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
import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { customerCreateSchema, customerListQuerySchema, customerUpdateSchema } from "@water-os/validation";
import { CurrentUser, Roles } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { CustomersService } from "./customers.service.js";
let CustomersController = class CustomersController {
    svc;
    constructor(svc) {
        this.svc = svc;
    }
    list(user, q) {
        return this.svc.list(user, q);
    }
    get(user, id) {
        return this.svc.get(user, id);
    }
    create(user, body) {
        return this.svc.create(user, body);
    }
    update(user, id, body) {
        return this.svc.update(user, id, body);
    }
};
__decorate([
    Get(),
    __param(0, CurrentUser()),
    __param(1, Query(new ZodPipe(customerListQuerySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], CustomersController.prototype, "list", null);
__decorate([
    Get(":id"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], CustomersController.prototype, "get", null);
__decorate([
    Post(),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Body(new ZodPipe(customerCreateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], CustomersController.prototype, "create", null);
__decorate([
    Patch(":id"),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Body(new ZodPipe(customerUpdateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], CustomersController.prototype, "update", null);
CustomersController = __decorate([
    Controller("customers"),
    __param(0, Inject(CustomersService)),
    __metadata("design:paramtypes", [CustomersService])
], CustomersController);
export { CustomersController };
//# sourceMappingURL=customers.controller.js.map