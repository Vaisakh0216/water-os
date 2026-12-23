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
import { Body, Controller, Get, Header, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query, StreamableFile, UnprocessableEntityException, UploadedFile, UseInterceptors, } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { orderCreateSchema, orderDeliverSchema, orderFailSchema, orderListQuerySchema, orderStatusSchema, photoUploadSchema } from "@water-os/validation";
import { CurrentUser, Roles } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { MAX_PHOTO_BYTES, OrdersService } from "./orders.service.js";
let OrdersController = class OrdersController {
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
    status(user, id, body) {
        return this.svc.setStatus(user, id, body.status, body.reason);
    }
    deliver(user, id, body) {
        return this.svc.deliver(user, id, body);
    }
    fail(user, id, body) {
        return this.svc.fail(user, id, body);
    }
    /** Multipart upload: the image in "photo", plus idempotencyKey and takenAt fields. */
    addPhoto(user, id, body, file) {
        if (!file)
            throw new UnprocessableEntityException("Attach the image as the \"photo\" field");
        return this.svc.addPhoto(user, id, body, file.buffer);
    }
    async photo(user, id, photoId) {
        const { contentType, data } = await this.svc.photo(user, id, photoId);
        return new StreamableFile(data, { type: contentType, length: data.length });
    }
};
__decorate([
    Get(),
    __param(0, CurrentUser()),
    __param(1, Query(new ZodPipe(orderListQuerySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "list", null);
__decorate([
    Get(":id"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "get", null);
__decorate([
    Post(),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Body(new ZodPipe(orderCreateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "create", null);
__decorate([
    Post(":id/status"),
    HttpCode(200),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Body(new ZodPipe(orderStatusSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "status", null);
__decorate([
    Post(":id/deliver"),
    HttpCode(200),
    Roles("manager", "dispatcher", "driver"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Body(new ZodPipe(orderDeliverSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "deliver", null);
__decorate([
    Post(":id/fail"),
    HttpCode(200),
    Roles("manager", "dispatcher", "driver"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Body(new ZodPipe(orderFailSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "fail", null);
__decorate([
    Post(":id/photos"),
    HttpCode(200),
    Roles("manager", "dispatcher", "driver"),
    UseInterceptors(FileInterceptor("photo", { limits: { fileSize: MAX_PHOTO_BYTES, files: 1 } })),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Body(new ZodPipe(photoUploadSchema))),
    __param(3, UploadedFile()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object, Object]),
    __metadata("design:returntype", void 0)
], OrdersController.prototype, "addPhoto", null);
__decorate([
    Get(":id/photos/:photoId"),
    Roles("manager", "dispatcher"),
    Header("cache-control", "private, max-age=86400"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Param("photoId", ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", Promise)
], OrdersController.prototype, "photo", null);
OrdersController = __decorate([
    Controller("orders"),
    __param(0, Inject(OrdersService)),
    __metadata("design:paramtypes", [OrdersService])
], OrdersController);
export { OrdersController };
//# sourceMappingURL=orders.controller.js.map