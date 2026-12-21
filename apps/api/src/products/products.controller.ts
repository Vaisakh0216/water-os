import { Body, Controller, Get, Inject, Post } from "@nestjs/common";
import { asc } from "drizzle-orm";
import { schema } from "@water-os/db";
import { productCreateSchema, type ProductCreateInput } from "@water-os/validation";
import { audit } from "../common/audit.js";
import { CurrentUser, Roles, type AuthUser } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { TenantDb } from "../db/db.module.js";

@Controller("products")
export class ProductsController {
  constructor(@Inject(TenantDb) private readonly tdb: TenantDb) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.tdb.withTenant(user.tenantId, (tx) => tx.select().from(schema.products).orderBy(asc(schema.products.name)));
  }

  @Post()
  @Roles("manager")
  create(@CurrentUser() user: AuthUser, @Body(new ZodPipe(productCreateSchema)) body: ProductCreateInput) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [row] = await tx
        .insert(schema.products)
        .values({
          ...body,
          tenantId: user.tenantId,
          sizeLitres: String(body.sizeLitres),
          unitPrice: body.unitPrice.toFixed(2),
          depositAmount: body.depositAmount.toFixed(2),
        })
        .returning();
      await audit(tx, user, "create", "product", row!.id);
      return row!;
    });
  }
}
