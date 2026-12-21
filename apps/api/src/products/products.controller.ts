import {
  Body, Controller, Delete, Get, Header, HttpCode, Inject, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, StreamableFile,
  UnprocessableEntityException, UploadedFile, UseInterceptors,
} from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { and, asc, eq } from "drizzle-orm";
import { schema } from "@water-os/db";
import { productCreateSchema, productUpdateSchema, type ProductCreateInput, type ProductUpdateInput } from "@water-os/validation";
import { audit } from "../common/audit.js";
import { CurrentUser, Roles, type AuthUser } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { TenantDb } from "../db/db.module.js";
import { FILE_STORAGE, sniffImage, type FileStorage } from "../storage/storage.js";

const { products: p } = schema;

export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;

/** Product columns every app may see. imageVersion changes when the photo changes, so apps can cache by it. */
export const productColumns = {
  id: p.id, sku: p.sku, name: p.name, nameAr: p.nameAr, sizeLitres: p.sizeLitres, isReturnable: p.isReturnable,
  unitPrice: p.unitPrice, depositAmount: p.depositAmount, active: p.active, imageUpdatedAt: p.imageUpdatedAt,
};

type ProductRow = { imageUpdatedAt: Date | null } & Record<string, unknown>;
export const withImageVersion = <T extends ProductRow>({ imageUpdatedAt, ...rest }: T) => ({
  ...rest,
  imageVersion: imageUpdatedAt ? imageUpdatedAt.getTime() : null,
});

/**
 * The company's catalog, including its own product photos. Photos go through
 * FileStorage and their type is checked from the bytes. A product without a
 * photo is drawn by the apps instead.
 */
@Injectable()
export class ProductsService {
  constructor(
    @Inject(TenantDb) private readonly tdb: TenantDb,
    @Inject(FILE_STORAGE) private readonly files: FileStorage,
  ) {}

  list(tenantId: string, onlyActive = false) {
    return this.tdb.withTenant(tenantId, async (tx) => {
      const rows = await tx.select(productColumns).from(p).where(onlyActive ? eq(p.active, true) : undefined).orderBy(asc(p.sku));
      return rows.map(withImageVersion);
    });
  }

  create(user: AuthUser, body: ProductCreateInput) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [row] = await tx
        .insert(p)
        .values({
          ...body,
          tenantId: user.tenantId,
          sizeLitres: String(body.sizeLitres),
          unitPrice: body.unitPrice.toFixed(2),
          depositAmount: body.depositAmount.toFixed(2),
        })
        .returning(productColumns);
      await audit(tx, user, "create", "product", row!.id);
      return withImageVersion(row!);
    });
  }

  update(user: AuthUser, id: string, body: ProductUpdateInput) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [row] = await tx
        .update(p)
        .set({
          name: body.name,
          active: body.active,
          ...(body.nameAr !== undefined ? { nameAr: body.nameAr || null } : {}),
          ...(body.unitPrice !== undefined ? { unitPrice: body.unitPrice.toFixed(2) } : {}),
          ...(body.depositAmount !== undefined ? { depositAmount: body.depositAmount.toFixed(2) } : {}),
        })
        .where(eq(p.id, id))
        .returning(productColumns);
      if (!row) throw new NotFoundException("Product not found");
      await audit(tx, user, "update", "product", id, body);
      return withImageVersion(row);
    });
  }

  setImage(user: AuthUser, id: string, data: Buffer) {
    const kind = sniffImage(data);
    if (!kind) throw new UnprocessableEntityException("Use a JPEG, PNG, WebP or AVIF image");
    if (data.length > MAX_PRODUCT_IMAGE_BYTES) throw new UnprocessableEntityException("Image is larger than 5 MB");
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [old] = await tx.select({ imageKey: p.imageKey }).from(p).where(eq(p.id, id)).for("update");
      if (!old) throw new NotFoundException("Product not found");
      const key = `${user.tenantId}/products/${id}/${crypto.randomUUID()}.${kind.ext}`;
      await this.files.put(key, data, kind.contentType);
      const [row] = await tx
        .update(p)
        .set({ imageKey: key, imageType: kind.contentType, imageUpdatedAt: new Date() })
        .where(eq(p.id, id))
        .returning(productColumns);
      await audit(tx, user, "image", "product", id, { contentType: kind.contentType, sizeBytes: data.length });
      // The old file is only removed once the new one is in place.
      if (old.imageKey) await this.files.remove(old.imageKey);
      return withImageVersion(row!);
    });
  }

  removeImage(user: AuthUser, id: string) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [old] = await tx.select({ imageKey: p.imageKey }).from(p).where(eq(p.id, id)).for("update");
      if (!old) throw new NotFoundException("Product not found");
      const [row] = await tx
        .update(p)
        .set({ imageKey: null, imageType: null, imageUpdatedAt: null })
        .where(eq(p.id, id))
        .returning(productColumns);
      await audit(tx, user, "image_remove", "product", id);
      if (old.imageKey) await this.files.remove(old.imageKey);
      return withImageVersion(row!);
    });
  }

  /** The photo bytes. Customers only see photos of products on sale. */
  image(tenantId: string, id: string, onlyActive = false) {
    return this.tdb.withTenant(tenantId, async (tx) => {
      const [row] = await tx
        .select({ imageKey: p.imageKey, imageType: p.imageType })
        .from(p)
        .where(onlyActive ? and(eq(p.id, id), eq(p.active, true)) : eq(p.id, id));
      if (!row?.imageKey || !row.imageType) throw new NotFoundException("This product has no photo");
      const data = await this.files.get(row.imageKey);
      if (!data) throw new NotFoundException("Photo file is missing");
      return new StreamableFile(data, { type: row.imageType, length: data.length });
    });
  }
}

@Controller("products")
export class ProductsController {
  constructor(@Inject(ProductsService) private readonly svc: ProductsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.svc.list(user.tenantId);
  }

  @Post()
  @Roles("manager")
  create(@CurrentUser() user: AuthUser, @Body(new ZodPipe(productCreateSchema)) body: ProductCreateInput) {
    return this.svc.create(user, body);
  }

  @Patch(":id")
  @Roles("manager")
  update(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodPipe(productUpdateSchema)) body: ProductUpdateInput) {
    return this.svc.update(user, id, body);
  }

  /** Multipart upload: the photo in the "image" field. Replaces any earlier photo. */
  @Post(":id/image")
  @HttpCode(200)
  @Roles("manager")
  @UseInterceptors(FileInterceptor("image", { limits: { fileSize: MAX_PRODUCT_IMAGE_BYTES, files: 1 } }))
  setImage(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @UploadedFile() file: { buffer: Buffer } | undefined) {
    if (!file) throw new UnprocessableEntityException("Attach the photo as the \"image\" field");
    return this.svc.setImage(user, id, file.buffer);
  }

  @Delete(":id/image")
  @Roles("manager")
  removeImage(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.removeImage(user, id);
  }

  @Get(":id/image")
  @Header("cache-control", "private, max-age=86400")
  image(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return this.svc.image(user.tenantId, id);
  }
}
