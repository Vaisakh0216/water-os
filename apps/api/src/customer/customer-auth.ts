import { Body, Controller, HttpCode, Inject, Injectable, Post, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import { and, desc, eq, gt, isNull, sql } from "drizzle-orm";
import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type pg from "pg";
import { schema } from "@water-os/db";
import {
  customerCodeRequestSchema, customerCodeVerifySchema, normalisePhone,
  type CustomerCodeRequestInput, type CustomerCodeVerifyInput,
} from "@water-os/validation";
import { Public } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { APP_CONFIG, type AppConfig } from "../config.js";
import { PG_POOL, TenantDb } from "../db/db.module.js";
import { MessagesService } from "../messaging/messages.js";

const { customerLoginCodes: lc } = schema;

const CODE_TTL_MS = 10 * 60_000;
const MAX_ATTEMPTS = 5;
const MAX_CODES_PER_HOUR = 5;

interface FoundCustomer { customer_id: string; tenant_id: string; tenant_name: string; tenant_name_ar: string | null; name: string; name_ar: string | null; phone: string }

/** Sign-in for the customer app: a 6-digit code sent to the customer's phone on WhatsApp. */
@Injectable()
export class CustomerAuthService {
  constructor(
    @Inject(PG_POOL) private readonly pool: pg.Pool,
    @Inject(TenantDb) private readonly tdb: TenantDb,
    @Inject(JwtService) private readonly jwt: JwtService,
    @Inject(MessagesService) private readonly messages: MessagesService,
    @Inject(APP_CONFIG) private readonly config: AppConfig,
  ) {}

  private hash(tenantId: string, customerId: string, code: string) {
    return createHmac("sha256", this.config.JWT_SECRET).update(`${tenantId}:${customerId}:${code}`).digest("hex");
  }

  private async find(tenant: string, phone: string) {
    const { rows } = await this.pool.query<FoundCustomer>("select * from auth_find_customer($1, $2)", [tenant, normalisePhone(phone)]);
    return rows[0];
  }

  /** The demo shortcut: only with the logging sender, outside production or on a live demo that turns it on. */
  private get echoCodes() {
    return this.messages.providerName === "dev" && (this.config.NODE_ENV !== "production" || this.config.DEMO_SHOW_SIGNIN_CODES === "on");
  }

  /**
   * Sends a code if the phone belongs to a customer. Answers the same either way,
   * so the endpoint can't be used to find out who is a customer.
   */
  async request(input: CustomerCodeRequestInput): Promise<{ sent: true; devCode?: string }> {
    const found = await this.find(input.tenant, input.phone);
    if (!found) return { sent: true };
    const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
    const allowed = await this.tdb.withTenant(found.tenant_id, async (tx) => {
      const [recent] = await tx
        .select({ n: sql<number>`count(*)::int` })
        .from(lc)
        .where(and(eq(lc.customerId, found.customer_id), gt(lc.createdAt, new Date(Date.now() - 3600_000))));
      if ((recent?.n ?? 0) >= MAX_CODES_PER_HOUR) return false;
      await tx.insert(lc).values({
        tenantId: found.tenant_id, customerId: found.customer_id,
        codeHash: this.hash(found.tenant_id, found.customer_id, code), expiresAt: new Date(Date.now() + CODE_TTL_MS),
      });
      return true;
    });
    if (!allowed) return { sent: true };
    const body = (c: string) => `${c} is your ${found.tenant_name} sign-in code. It expires in 10 minutes. Don't share it with anyone.`;
    await this.messages.send(found.tenant_id, {
      channel: "whatsapp", to: normalisePhone(found.phone), template: "login_code", body: body(code), storedBody: body("••••••"), customerId: found.customer_id,
    });
    return this.echoCodes ? { sent: true, devCode: code } : { sent: true };
  }

  async verify(input: CustomerCodeVerifyInput) {
    const found = await this.find(input.tenant, input.phone);
    if (!found) throw new UnauthorizedException("Wrong or expired code");
    const ok = await this.tdb.withTenant(found.tenant_id, async (tx) => {
      const [row] = await tx
        .select()
        .from(lc)
        .where(and(eq(lc.customerId, found.customer_id), isNull(lc.usedAt), gt(lc.expiresAt, new Date())))
        .orderBy(desc(lc.createdAt))
        .limit(1)
        .for("update");
      if (!row || row.attempts >= MAX_ATTEMPTS) return false;
      const want = Buffer.from(row.codeHash, "hex");
      const got = Buffer.from(this.hash(found.tenant_id, found.customer_id, input.code), "hex");
      if (!timingSafeEqual(want, got)) {
        await tx.update(lc).set({ attempts: row.attempts + 1 }).where(eq(lc.id, row.id));
        return false;
      }
      await tx.update(lc).set({ usedAt: new Date() }).where(eq(lc.id, row.id));
      return true;
    });
    if (!ok) throw new UnauthorizedException("Wrong or expired code");
    const accessToken = await this.jwt.signAsync(
      { sub: found.customer_id, tid: found.tenant_id, role: "customer" },
      { expiresIn: this.config.CUSTOMER_TOKEN_DAYS * 86400 },
    );
    return {
      accessToken,
      customer: { id: found.customer_id, name: found.name, nameAr: found.name_ar },
      tenant: { id: found.tenant_id, name: found.tenant_name, nameAr: found.tenant_name_ar },
    };
  }
}

@Controller("customer-auth")
export class CustomerAuthController {
  constructor(@Inject(CustomerAuthService) private readonly svc: CustomerAuthService) {}

  @Public()
  @Post("request-code")
  @HttpCode(200)
  request(@Body(new ZodPipe(customerCodeRequestSchema)) body: CustomerCodeRequestInput) {
    return this.svc.request(body);
  }

  @Public()
  @Post("verify")
  @HttpCode(200)
  verify(@Body(new ZodPipe(customerCodeVerifySchema)) body: CustomerCodeVerifyInput) {
    return this.svc.verify(body);
  }
}
