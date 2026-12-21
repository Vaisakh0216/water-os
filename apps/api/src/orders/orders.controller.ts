import {
  Body, Controller, Get, Header, HttpCode, Inject, Param, ParseUUIDPipe, Post, Query, StreamableFile, UnprocessableEntityException, UploadedFile, UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { orderCreateSchema, orderDeliverSchema, orderFailSchema, orderListQuerySchema, orderStatusSchema, photoUploadSchema } from "@water-os/validation";
import type { OrderCreateInput, OrderDeliverInput, OrderFailInput, PhotoUploadInput } from "@water-os/validation";
import type { z } from "zod";
import { CurrentUser, Roles, type AuthUser } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { MAX_PHOTO_BYTES, OrdersService } from "./orders.service.js";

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

  /** Multipart upload: the image in "photo", plus idempotencyKey and takenAt fields. */
  @Post(":id/photos")
  @HttpCode(200)
  @Roles("manager", "dispatcher", "driver")
  @UseInterceptors(FileInterceptor("photo", { limits: { fileSize: MAX_PHOTO_BYTES, files: 1 } }))
  addPhoto(
    @CurrentUser() user: AuthUser,
    @Param("id", ParseUUIDPipe) id: string,
    @Body(new ZodPipe(photoUploadSchema)) body: PhotoUploadInput,
    @UploadedFile() file: { buffer: Buffer } | undefined,
  ) {
    if (!file) throw new UnprocessableEntityException("Attach the image as the \"photo\" field");
    return this.svc.addPhoto(user, id, body, file.buffer);
  }

  @Get(":id/photos/:photoId")
  @Roles("manager", "dispatcher")
  @Header("cache-control", "private, max-age=86400")
  async photo(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Param("photoId", ParseUUIDPipe) photoId: string) {
    const { contentType, data } = await this.svc.photo(user, id, photoId);
    return new StreamableFile(data, { type: contentType, length: data.length });
  }
}
