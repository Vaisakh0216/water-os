import { Body, Controller, Get, HttpCode, Inject, Post } from "@nestjs/common";
import { eq } from "drizzle-orm";
import { schema } from "@water-os/db";
import { loginSchema, type LoginInput } from "@water-os/validation";
import { CurrentUser, Public, type AuthUser } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { TenantDb } from "../db/db.module.js";
import { AuthService } from "./auth.service.js";

@Controller("auth")
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(TenantDb) private readonly tdb: TenantDb,
  ) {}

  @Public()
  @Post("login")
  @HttpCode(200)
  login(@Body(new ZodPipe(loginSchema)) body: LoginInput) {
    return this.auth.login(body);
  }

  @Get("me")
  me(@CurrentUser() user: AuthUser) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [u] = await tx
        .select({ id: schema.users.id, name: schema.users.name, email: schema.users.email, role: schema.users.role })
        .from(schema.users)
        .where(eq(schema.users.id, user.userId));
      const [t] = await tx
        .select({ id: schema.tenants.id, name: schema.tenants.name, nameAr: schema.tenants.nameAr, currency: schema.tenants.currency })
        .from(schema.tenants);
      return { user: u, tenant: t };
    });
  }
}
