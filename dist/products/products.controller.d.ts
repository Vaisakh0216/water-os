import { StreamableFile } from "@nestjs/common";
import { type ProductCreateInput, type ProductUpdateInput } from "@water-os/validation";
import { type AuthUser } from "../common/auth-context.js";
import { TenantDb } from "../db/db.module.js";
import { type FileStorage } from "../storage/storage.js";
export declare const MAX_PRODUCT_IMAGE_BYTES: number;
/** Product columns every app may see. imageVersion changes when the photo changes, so apps can cache by it. */
export declare const productColumns: {
    id: import("drizzle-orm/pg-core").PgColumn<{
        name: "id";
        tableName: "products";
        dataType: "string";
        columnType: "PgUUID";
        data: string;
        driverParam: string;
        notNull: true;
        hasDefault: true;
        isPrimaryKey: true;
        isAutoincrement: false;
        hasRuntimeDefault: false;
        enumValues: undefined;
        baseColumn: never;
        identity: undefined;
        generated: undefined;
    }, {}, {}>;
    sku: import("drizzle-orm/pg-core").PgColumn<{
        name: "sku";
        tableName: "products";
        dataType: "string";
        columnType: "PgText";
        data: string;
        driverParam: string;
        notNull: true;
        hasDefault: false;
        isPrimaryKey: false;
        isAutoincrement: false;
        hasRuntimeDefault: false;
        enumValues: [string, ...string[]];
        baseColumn: never;
        identity: undefined;
        generated: undefined;
    }, {}, {}>;
    name: import("drizzle-orm/pg-core").PgColumn<{
        name: "name";
        tableName: "products";
        dataType: "string";
        columnType: "PgText";
        data: string;
        driverParam: string;
        notNull: true;
        hasDefault: false;
        isPrimaryKey: false;
        isAutoincrement: false;
        hasRuntimeDefault: false;
        enumValues: [string, ...string[]];
        baseColumn: never;
        identity: undefined;
        generated: undefined;
    }, {}, {}>;
    nameAr: import("drizzle-orm/pg-core").PgColumn<{
        name: "name_ar";
        tableName: "products";
        dataType: "string";
        columnType: "PgText";
        data: string;
        driverParam: string;
        notNull: false;
        hasDefault: false;
        isPrimaryKey: false;
        isAutoincrement: false;
        hasRuntimeDefault: false;
        enumValues: [string, ...string[]];
        baseColumn: never;
        identity: undefined;
        generated: undefined;
    }, {}, {}>;
    sizeLitres: import("drizzle-orm/pg-core").PgColumn<{
        name: "size_litres";
        tableName: "products";
        dataType: "string";
        columnType: "PgNumeric";
        data: string;
        driverParam: string;
        notNull: true;
        hasDefault: false;
        isPrimaryKey: false;
        isAutoincrement: false;
        hasRuntimeDefault: false;
        enumValues: undefined;
        baseColumn: never;
        identity: undefined;
        generated: undefined;
    }, {}, {}>;
    isReturnable: import("drizzle-orm/pg-core").PgColumn<{
        name: "is_returnable";
        tableName: "products";
        dataType: "boolean";
        columnType: "PgBoolean";
        data: boolean;
        driverParam: boolean;
        notNull: true;
        hasDefault: true;
        isPrimaryKey: false;
        isAutoincrement: false;
        hasRuntimeDefault: false;
        enumValues: undefined;
        baseColumn: never;
        identity: undefined;
        generated: undefined;
    }, {}, {}>;
    unitPrice: import("drizzle-orm/pg-core").PgColumn<{
        name: "unit_price";
        tableName: "products";
        dataType: "string";
        columnType: "PgNumeric";
        data: string;
        driverParam: string;
        notNull: true;
        hasDefault: false;
        isPrimaryKey: false;
        isAutoincrement: false;
        hasRuntimeDefault: false;
        enumValues: undefined;
        baseColumn: never;
        identity: undefined;
        generated: undefined;
    }, {}, {}>;
    depositAmount: import("drizzle-orm/pg-core").PgColumn<{
        name: "deposit_amount";
        tableName: "products";
        dataType: "string";
        columnType: "PgNumeric";
        data: string;
        driverParam: string;
        notNull: true;
        hasDefault: true;
        isPrimaryKey: false;
        isAutoincrement: false;
        hasRuntimeDefault: false;
        enumValues: undefined;
        baseColumn: never;
        identity: undefined;
        generated: undefined;
    }, {}, {}>;
    active: import("drizzle-orm/pg-core").PgColumn<{
        name: "active";
        tableName: "products";
        dataType: "boolean";
        columnType: "PgBoolean";
        data: boolean;
        driverParam: boolean;
        notNull: true;
        hasDefault: true;
        isPrimaryKey: false;
        isAutoincrement: false;
        hasRuntimeDefault: false;
        enumValues: undefined;
        baseColumn: never;
        identity: undefined;
        generated: undefined;
    }, {}, {}>;
    imageUpdatedAt: import("drizzle-orm/pg-core").PgColumn<{
        name: "image_updated_at";
        tableName: "products";
        dataType: "date";
        columnType: "PgTimestamp";
        data: Date;
        driverParam: string;
        notNull: false;
        hasDefault: false;
        isPrimaryKey: false;
        isAutoincrement: false;
        hasRuntimeDefault: false;
        enumValues: undefined;
        baseColumn: never;
        identity: undefined;
        generated: undefined;
    }, {}, {}>;
};
type ProductRow = {
    imageUpdatedAt: Date | null;
} & Record<string, unknown>;
export declare const withImageVersion: <T extends ProductRow>({ imageUpdatedAt, ...rest }: T) => Omit<T, "imageUpdatedAt"> & {
    imageVersion: number | null;
};
/**
 * The company's catalog, including its own product photos. Photos go through
 * FileStorage and their type is checked from the bytes. A product without a
 * photo is drawn by the apps instead.
 */
export declare class ProductsService {
    private readonly tdb;
    private readonly files;
    constructor(tdb: TenantDb, files: FileStorage);
    list(tenantId: string, onlyActive?: boolean): Promise<(Omit<{
        id: string;
        sku: string;
        name: string;
        nameAr: string | null;
        sizeLitres: string;
        isReturnable: boolean;
        unitPrice: string;
        depositAmount: string;
        active: boolean;
        imageUpdatedAt: Date | null;
    }, "imageUpdatedAt"> & {
        imageVersion: number | null;
    })[]>;
    create(user: AuthUser, body: ProductCreateInput): Promise<Omit<{
        id: string;
        sku: string;
        name: string;
        nameAr: string | null;
        sizeLitres: string;
        isReturnable: boolean;
        unitPrice: string;
        depositAmount: string;
        active: boolean;
        imageUpdatedAt: Date | null;
    }, "imageUpdatedAt"> & {
        imageVersion: number | null;
    }>;
    update(user: AuthUser, id: string, body: ProductUpdateInput): Promise<Omit<{
        id: string;
        sku: string;
        name: string;
        nameAr: string | null;
        sizeLitres: string;
        isReturnable: boolean;
        unitPrice: string;
        depositAmount: string;
        active: boolean;
        imageUpdatedAt: Date | null;
    }, "imageUpdatedAt"> & {
        imageVersion: number | null;
    }>;
    setImage(user: AuthUser, id: string, data: Buffer): Promise<Omit<{
        id: string;
        sku: string;
        name: string;
        nameAr: string | null;
        sizeLitres: string;
        isReturnable: boolean;
        unitPrice: string;
        depositAmount: string;
        active: boolean;
        imageUpdatedAt: Date | null;
    }, "imageUpdatedAt"> & {
        imageVersion: number | null;
    }>;
    removeImage(user: AuthUser, id: string): Promise<Omit<{
        id: string;
        sku: string;
        name: string;
        nameAr: string | null;
        sizeLitres: string;
        isReturnable: boolean;
        unitPrice: string;
        depositAmount: string;
        active: boolean;
        imageUpdatedAt: Date | null;
    }, "imageUpdatedAt"> & {
        imageVersion: number | null;
    }>;
    /** The photo bytes. Customers only see photos of products on sale. */
    image(tenantId: string, id: string, onlyActive?: boolean): Promise<StreamableFile>;
}
export declare class ProductsController {
    private readonly svc;
    constructor(svc: ProductsService);
    list(user: AuthUser): Promise<(Omit<{
        id: string;
        sku: string;
        name: string;
        nameAr: string | null;
        sizeLitres: string;
        isReturnable: boolean;
        unitPrice: string;
        depositAmount: string;
        active: boolean;
        imageUpdatedAt: Date | null;
    }, "imageUpdatedAt"> & {
        imageVersion: number | null;
    })[]>;
    create(user: AuthUser, body: ProductCreateInput): Promise<Omit<{
        id: string;
        sku: string;
        name: string;
        nameAr: string | null;
        sizeLitres: string;
        isReturnable: boolean;
        unitPrice: string;
        depositAmount: string;
        active: boolean;
        imageUpdatedAt: Date | null;
    }, "imageUpdatedAt"> & {
        imageVersion: number | null;
    }>;
    update(user: AuthUser, id: string, body: ProductUpdateInput): Promise<Omit<{
        id: string;
        sku: string;
        name: string;
        nameAr: string | null;
        sizeLitres: string;
        isReturnable: boolean;
        unitPrice: string;
        depositAmount: string;
        active: boolean;
        imageUpdatedAt: Date | null;
    }, "imageUpdatedAt"> & {
        imageVersion: number | null;
    }>;
    /** Multipart upload: the photo in the "image" field. Replaces any earlier photo. */
    setImage(user: AuthUser, id: string, file: {
        buffer: Buffer;
    } | undefined): Promise<Omit<{
        id: string;
        sku: string;
        name: string;
        nameAr: string | null;
        sizeLitres: string;
        isReturnable: boolean;
        unitPrice: string;
        depositAmount: string;
        active: boolean;
        imageUpdatedAt: Date | null;
    }, "imageUpdatedAt"> & {
        imageVersion: number | null;
    }>;
    removeImage(user: AuthUser, id: string): Promise<Omit<{
        id: string;
        sku: string;
        name: string;
        nameAr: string | null;
        sizeLitres: string;
        isReturnable: boolean;
        unitPrice: string;
        depositAmount: string;
        active: boolean;
        imageUpdatedAt: Date | null;
    }, "imageUpdatedAt"> & {
        imageVersion: number | null;
    }>;
    image(user: AuthUser, id: string): Promise<StreamableFile>;
}
export {};
