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
import { Body, Controller, Delete, Get, Header, HttpCode, Inject, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, StreamableFile, UnprocessableEntityException, UploadedFile, UseInterceptors, } from "@nestjs/common";
import { FileInterceptor } from "@nestjs/platform-express";
import { and, asc, eq } from "drizzle-orm";
import { schema } from "@water-os/db";
import { productCreateSchema, productUpdateSchema } from "@water-os/validation";
import { audit } from "../common/audit.js";
import { CurrentUser, Roles } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { TenantDb } from "../db/db.module.js";
import { FILE_STORAGE, sniffImage } from "../storage/storage.js";
const { products: p } = schema;
export const MAX_PRODUCT_IMAGE_BYTES = 5 * 1024 * 1024;
/** Product columns every app may see. imageVersion changes when the photo changes, so apps can cache by it. */
export const productColumns = {
    id: p.id, sku: p.sku, name: p.name, nameAr: p.nameAr, sizeLitres: p.sizeLitres, isReturnable: p.isReturnable,
    unitPrice: p.unitPrice, depositAmount: p.depositAmount, active: p.active, imageUpdatedAt: p.imageUpdatedAt,
};
export const withImageVersion = ({ imageUpdatedAt, ...rest }) => ({
    ...rest,
    imageVersion: imageUpdatedAt ? imageUpdatedAt.getTime() : null,
});
/**
 * The company's catalog, including its own product photos. Photos go through
 * FileStorage and their type is checked from the bytes. A product without a
 * photo is drawn by the apps instead.
 */
let ProductsService = class ProductsService {
    tdb;
    files;
    constructor(tdb, files) {
        this.tdb = tdb;
        this.files = files;
    }
    list(tenantId, onlyActive = false) {
        return this.tdb.withTenant(tenantId, async (tx) => {
            const rows = await tx.select(productColumns).from(p).where(onlyActive ? eq(p.active, true) : undefined).orderBy(asc(p.sku));
            return rows.map(withImageVersion);
        });
    }
    create(user, body) {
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
            await audit(tx, user, "create", "product", row.id);
            return withImageVersion(row);
        });
    }
    update(user, id, body) {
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
            if (!row)
                throw new NotFoundException("Product not found");
            await audit(tx, user, "update", "product", id, body);
            return withImageVersion(row);
        });
    }
    setImage(user, id, data) {
        const kind = sniffImage(data);
        if (!kind)
            throw new UnprocessableEntityException("Use a JPEG, PNG, WebP or AVIF image");
        if (data.length > MAX_PRODUCT_IMAGE_BYTES)
            throw new UnprocessableEntityException("Image is larger than 5 MB");
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [old] = await tx.select({ imageKey: p.imageKey }).from(p).where(eq(p.id, id)).for("update");
            if (!old)
                throw new NotFoundException("Product not found");
            const key = `${user.tenantId}/products/${id}/${crypto.randomUUID()}.${kind.ext}`;
            await this.files.put(key, data, kind.contentType);
            const [row] = await tx
                .update(p)
                .set({ imageKey: key, imageType: kind.contentType, imageUpdatedAt: new Date() })
                .where(eq(p.id, id))
                .returning(productColumns);
            await audit(tx, user, "image", "product", id, { contentType: kind.contentType, sizeBytes: data.length });
            // The old file is only removed once the new one is in place.
            if (old.imageKey)
                await this.files.remove(old.imageKey);
            return withImageVersion(row);
        });
    }
    removeImage(user, id) {
        return this.tdb.withTenant(user.tenantId, async (tx) => {
            const [old] = await tx.select({ imageKey: p.imageKey }).from(p).where(eq(p.id, id)).for("update");
            if (!old)
                throw new NotFoundException("Product not found");
            const [row] = await tx
                .update(p)
                .set({ imageKey: null, imageType: null, imageUpdatedAt: null })
                .where(eq(p.id, id))
                .returning(productColumns);
            await audit(tx, user, "image_remove", "product", id);
            if (old.imageKey)
                await this.files.remove(old.imageKey);
            return withImageVersion(row);
        });
    }
    /** The photo bytes. Customers only see photos of products on sale. */
    image(tenantId, id, onlyActive = false) {
        return this.tdb.withTenant(tenantId, async (tx) => {
            const [row] = await tx
                .select({ imageKey: p.imageKey, imageType: p.imageType })
                .from(p)
                .where(onlyActive ? and(eq(p.id, id), eq(p.active, true)) : eq(p.id, id));
            if (!row?.imageKey || !row.imageType)
                throw new NotFoundException("This product has no photo");
            const data = await this.files.get(row.imageKey);
            if (!data)
                throw new NotFoundException("Photo file is missing");
            return new StreamableFile(data, { type: row.imageType, length: data.length });
        });
    }
};
ProductsService = __decorate([
    Injectable(),
    __param(0, Inject(TenantDb)),
    __param(1, Inject(FILE_STORAGE)),
    __metadata("design:paramtypes", [TenantDb, Object])
], ProductsService);
export { ProductsService };
let ProductsController = class ProductsController {
    svc;
    constructor(svc) {
        this.svc = svc;
    }
    list(user) {
        return this.svc.list(user.tenantId);
    }
    create(user, body) {
        return this.svc.create(user, body);
    }
    update(user, id, body) {
        return this.svc.update(user, id, body);
    }
    /** Multipart upload: the photo in the "image" field. Replaces any earlier photo. */
    setImage(user, id, file) {
        if (!file)
            throw new UnprocessableEntityException("Attach the photo as the \"image\" field");
        return this.svc.setImage(user, id, file.buffer);
    }
    removeImage(user, id) {
        return this.svc.removeImage(user, id);
    }
    image(user, id) {
        return this.svc.image(user.tenantId, id);
    }
};
__decorate([
    Get(),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "list", null);
__decorate([
    Post(),
    Roles("manager"),
    __param(0, CurrentUser()),
    __param(1, Body(new ZodPipe(productCreateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, Object]),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "create", null);
__decorate([
    Patch(":id"),
    Roles("manager"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, Body(new ZodPipe(productUpdateSchema))),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "update", null);
__decorate([
    Post(":id/image"),
    HttpCode(200),
    Roles("manager"),
    UseInterceptors(FileInterceptor("image", { limits: { fileSize: MAX_PRODUCT_IMAGE_BYTES, files: 1 } })),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __param(2, UploadedFile()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String, Object]),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "setImage", null);
__decorate([
    Delete(":id/image"),
    Roles("manager"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "removeImage", null);
__decorate([
    Get(":id/image"),
    Header("cache-control", "private, max-age=86400"),
    __param(0, CurrentUser()),
    __param(1, Param("id", ParseUUIDPipe)),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object, String]),
    __metadata("design:returntype", void 0)
], ProductsController.prototype, "image", null);
ProductsController = __decorate([
    Controller("products"),
    __param(0, Inject(ProductsService)),
    __metadata("design:paramtypes", [ProductsService])
], ProductsController);
export { ProductsController };
//# sourceMappingURL=products.controller.js.map