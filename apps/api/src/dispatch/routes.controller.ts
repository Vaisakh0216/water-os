import { Body, Controller, Delete, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { routeCreateSchema, routeListQuerySchema, routeOrdersSchema, vanLoadSchema, vanReconcileSchema } from "@water-os/validation";
import type { RouteCreateInput, RouteOrdersInput, VanLoadInput, VanReconcileInput } from "@water-os/validation";
import type { z } from "zod";
import { CurrentUser, Roles, type AuthUser } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { RoutesService } from "./routes.service.js";

@Controller("routes")
export class RoutesController {
  constructor(@Inject(RoutesService) private readonly svc: RoutesService) {}

  /** Dispatch board for a day. */
  @Get()
  @Roles("manager", "dispatcher")
  board(@CurrentUser() user: AuthUser, @Query(new ZodPipe(routeListQuerySchema)) q: z.infer<typeof routeListQuerySchema>) {
    return this.svc.board(user, q.date);
  }

  @Post()
  @Roles("manager", "dispatcher")
  create(@CurrentUser() user: AuthUser, @Body(new ZodPipe(routeCreateSchema)) body: RouteCreateInput) {
    return this.svc.create(user, body);
  }

  @Post(":id/orders")
  @HttpCode(200)
  @Roles("manager", "dispatcher")
  assign(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodPipe(routeOrdersSchema)) body: RouteOrdersInput) {
    return this.svc.assign(user, id, body.orderIds);
  }

  @Delete(":id/orders/:orderId")
  @Roles("manager", "dispatcher")
  unassign(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Param("orderId", ParseUUIDPipe) orderId: string) {
    return this.svc.unassign(user, id, orderId);
  }

  @Post(":id/sequence")
  @HttpCode(200)
  @Roles("manager", "dispatcher")
  reorder(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodPipe(routeOrdersSchema)) body: RouteOrdersInput) {
    return this.svc.reorder(user, id, body.orderIds);
  }

  /** Re-orders open stops for the shortest drive, keeping slot order. */
  @Post(":id/optimise")
  @HttpCode(200)
  @Roles("manager", "dispatcher")
  optimise(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.optimise(user, id);
  }

  @Get(":id/stock")
  @Roles("manager", "dispatcher")
  stock(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.stock(user, id);
  }

  @Post(":id/load")
  @HttpCode(200)
  @Roles("manager", "dispatcher")
  load(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodPipe(vanLoadSchema)) body: VanLoadInput) {
    return this.svc.load(user, id, body);
  }

  /** End-of-day van count at the depot. */
  @Post(":id/reconcile")
  @HttpCode(200)
  @Roles("manager", "dispatcher")
  reconcile(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodPipe(vanReconcileSchema)) body: VanReconcileInput) {
    return this.svc.reconcile(user, id, body);
  }

  @Post(":id/start")
  @HttpCode(200)
  @Roles("manager", "dispatcher", "driver")
  start(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.start(user, id);
  }

  @Post(":id/complete")
  @HttpCode(200)
  @Roles("manager", "dispatcher", "driver")
  complete(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.complete(user, id);
  }
}

@Controller("driver")
export class DriverController {
  constructor(@Inject(RoutesService) private readonly svc: RoutesService) {}

  /** The signed-in driver's routes and stops for a day. */
  @Get("routes")
  @Roles("driver")
  day(@CurrentUser() user: AuthUser, @Query(new ZodPipe(routeListQuerySchema)) q: z.infer<typeof routeListQuerySchema>) {
    return this.svc.driverDay(user, q.date);
  }
}
