import { Body, Controller, Get, Inject, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import { customerCreateSchema, customerListQuerySchema, customerUpdateSchema } from "@water-os/validation";
import type { CustomerCreateInput, CustomerUpdateInput } from "@water-os/validation";
import type { z } from "zod";
import { CurrentUser, Roles, type AuthUser } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { CustomersService } from "./customers.service.js";

@Controller("customers")
export class CustomersController {
  constructor(@Inject(CustomersService) private readonly svc: CustomersService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query(new ZodPipe(customerListQuerySchema)) q: z.infer<typeof customerListQuerySchema>) {
    return this.svc.list(user, q);
  }

  @Get(":id")
  get(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.get(user, id);
  }

  @Post()
  @Roles("manager", "dispatcher")
  create(@CurrentUser() user: AuthUser, @Body(new ZodPipe(customerCreateSchema)) body: CustomerCreateInput) {
    return this.svc.create(user, body);
  }

  @Patch(":id")
  @Roles("manager", "dispatcher")
  update(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodPipe(customerUpdateSchema)) body: CustomerUpdateInput) {
    return this.svc.update(user, id, body);
  }
}
