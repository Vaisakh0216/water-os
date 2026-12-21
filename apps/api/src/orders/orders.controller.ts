import { Body, Controller, Get, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query } from "@nestjs/common";
import { orderCreateSchema, orderDeliverSchema, orderFailSchema, orderListQuerySchema, orderStatusSchema } from "@water-os/validation";
import type { OrderCreateInput, OrderDeliverInput, OrderFailInput } from "@water-os/validation";
import type { z } from "zod";
import { CurrentUser, Roles, type AuthUser } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { OrdersService } from "./orders.service.js";

@Controller("orders")
export class OrdersController {
  constructor(@Inject(OrdersService) private readonly svc: OrdersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query(new ZodPipe(orderListQuerySchema)) q: z.infer<typeof orderListQuerySchema>) {
    return this.svc.list(user, q);
  }

  @Get(":id")
  get(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.get(user, id);
  }

  @Post()
  @Roles("manager", "dispatcher")
  create(@CurrentUser() user: AuthUser, @Body(new ZodPipe(orderCreateSchema)) body: OrderCreateInput) {
    return this.svc.create(user, body);
  }

  @Post(":id/status")
  @HttpCode(200)
  @Roles("manager", "dispatcher")
  status(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodPipe(orderStatusSchema)) body: z.infer<typeof orderStatusSchema>) {
    return this.svc.setStatus(user, id, body.status, body.reason);
  }

  @Post(":id/deliver")
  @HttpCode(200)
  @Roles("manager", "dispatcher", "driver")
  deliver(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodPipe(orderDeliverSchema)) body: OrderDeliverInput) {
    return this.svc.deliver(user, id, body);
  }

  @Post(":id/fail")
  @HttpCode(200)
  @Roles("manager", "dispatcher", "driver")
  fail(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodPipe(orderFailSchema)) body: OrderFailInput) {
    return this.svc.fail(user, id, body);
  }
}
