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
import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { routeCreateSchema, routeListQuerySchema, routeOrdersSchema, stopCancelSchema, stopCreateSchema, stopUpdateSchema, vanLoadSchema, vanReconcileSchema } from "@water-os/validation";
import { CurrentUser, Roles } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { RoutesService } from "./routes.service.js";
let RoutesController = class RoutesController {
    svc;
    constructor(svc) {
        this.svc = svc;
    }
    /** Dispatch board for a day. */
    board(user, q) {
        return this.svc.board(user, q.date);
    }
    create(user, body) {
        return this.svc.create(user, body);
    }
    assign(user, id, body) {
        return this.svc.assign(user, id, body.orderIds);
    }
    unassign(user, id, orderId) {
        return this.svc.unassign(user, id, orderId);
    }
    /** Creates a new order for the route's day and adds it as a stop. */
    addStop(user, id, body) {
        return this.svc.addStop(user, id, body);
    }
    updateStop(user, id, orderId, body) {
        return this.svc.updateStop(user, id, orderId, body);
    }
    /** Deletes a stop for good: cancels its order. To only take it off the route, use DELETE :id/orders/:orderId. */
    cancelStop(user, id, orderId, body) {
        return this.svc.cancelStop(user, id, orderId, body.reason);
    }
    reorder(user, id, body) {
        return this.svc.reorder(user, id, body.orderIds);
    }
    /** Re-orders open stops for the shortest drive, keeping slot order. */
    optimise(user, id) {
        return this.svc.optimise(user, id);
    }
    stock(user, id) {
        return this.svc.stock(user, id);
    }
    load(user, id, body) {
        return this.svc.load(user, id, body);
    }
    /** End-of-day van count at the depot. */
    reconcile(user, id, body) {
        return this.svc.reconcile(user, id, body);
    }
    start(user, id) {
        return this.svc.start(user, id);
    }
    complete(user, id) {
        return this.svc.complete(user, id);
    }
};
__decorate([
    Get(),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Query(new ZodPipe(routeListQuerySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "board", null);
__decorate([
    Post(),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Body(new ZodPipe(routeCreateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "create", null);
__decorate([
    Post(":id/orders"),
    HttpCode(200),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Body(new ZodPipe(routeOrdersSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "assign", null);
__decorate([
    Delete(":id/orders/:orderId"),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Param("orderId", ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "unassign", null);
__decorate([
    Post(":id/stops"),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Body(new ZodPipe(stopCreateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "addStop", null);
__decorate([
    Patch(":id/stops/:orderId"),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Param("orderId", ParseUUIDPipe)),
    __param(3, Body(new ZodPipe(stopUpdateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "updateStop", null);
__decorate([
    Post(":id/stops/:orderId/cancel"),
    HttpCode(200),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Param("orderId", ParseUUIDPipe)),
    __param(3, Body(new ZodPipe(stopCancelSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, String, Object]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "cancelStop", null);
__decorate([
    Post(":id/sequence"),
    HttpCode(200),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Body(new ZodPipe(routeOrdersSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "reorder", null);
__decorate([
    Post(":id/optimise"),
    HttpCode(200),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "optimise", null);
__decorate([
    Get(":id/stock"),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "stock", null);
__decorate([
    Post(":id/load"),
    HttpCode(200),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Body(new ZodPipe(vanLoadSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "load", null);
__decorate([
    Post(":id/reconcile"),
    HttpCode(200),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Body(new ZodPipe(vanReconcileSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "reconcile", null);
__decorate([
    Post(":id/start"),
    HttpCode(200),
    Roles("manager", "dispatcher", "driver"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "start", null);
__decorate([
    Post(":id/complete"),
    HttpCode(200),
    Roles("manager", "dispatcher", "driver"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], RoutesController.prototype, "complete", null);
RoutesController = __decorate([
    Controller("routes"),
    __param(0, Inject(RoutesService)),
    __metadata("design:paramtypes", [RoutesService])
], RoutesController);
export { RoutesController };
let DriverController = class DriverController {
    svc;
    constructor(svc) {
        this.svc = svc;
    }
    /** The signed-in driver's routes and stops for a day. */
    day(user, q) {
        return this.svc.driverDay(user, q.date);
    }
};
__decorate([
    Get("routes"),
    Roles("driver"),
    __param(0, CurrentUser()),
    __param(1, Query(new ZodPipe(routeListQuerySchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], DriverController.prototype, "day", null);
DriverController = __decorate([
    Controller("driver"),
    __param(0, Inject(RoutesService)),
    __metadata("design:paramtypes", [RoutesService])
], DriverController);
export { DriverController };
//# sourceMappingURL=routes.controller.js.map