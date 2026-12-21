import { Controller, Get, Inject, Injectable, Logger } from "@nestjs/common";
import { desc, eq } from "drizzle-orm";
import { CurrentUser, Roles, type AuthUser } from "../common/auth-context.js";
import { schema } from "@water-os/db";
import { TenantDb } from "../db/db.module.js";

export interface OutgoingMessage {
  channel: "whatsapp" | "sms";
  /** Digits with country code, e.g. 971501234567. */
  to: string;
  template: string;
  body: string;
}

/**
 * Delivers WhatsApp or SMS messages. A provider (for example the WhatsApp
 * Business Cloud API, or a UAE SMS gateway) implements this; nothing else in
 * the API knows which one is used.
 */
export interface MessageSender {
  readonly name: string;
  send(msg: OutgoingMessage): Promise<{ ref: string }>;
}

export const MESSAGE_SENDER = Symbol("MESSAGE_SENDER");

/** Development sender: logs the message and keeps the last ones in memory (tests read them). */
export class DevLogSender implements MessageSender {
  readonly name = "dev";
  readonly sent: OutgoingMessage[] = [];
  private readonly log = new Logger("Messages");

  async send(msg: OutgoingMessage) {
    this.sent.push(msg);
    if (this.sent.length > 200) this.sent.shift();
    this.log.log(`[${msg.channel} → ${msg.to}] ${msg.body}`);
    return { ref: `dev-${Date.now()}-${this.sent.length}` };
  }
}

/** Records every message in outbound_messages, then hands it to the sender. Call after the business transaction commits. */
@Injectable()
export class MessagesService {
  private readonly log = new Logger("Messages");

  constructor(
    @Inject(TenantDb) private readonly tdb: TenantDb,
    @Inject(MESSAGE_SENDER) private readonly sender: MessageSender,
  ) {}

  async send(tenantId: string, msg: OutgoingMessage & { customerId?: string; orderId?: string; storedBody?: string }) {
    const { storedBody, customerId, orderId, ...out } = msg;
    const [row] = await this.tdb.withTenant(tenantId, (tx) =>
      tx
        .insert(schema.outboundMessages)
        .values({ tenantId, customerId, orderId, channel: out.channel, toPhone: out.to, template: out.template, body: storedBody ?? out.body })
        .returning({ id: schema.outboundMessages.id }),
    );
    try {
      const { ref } = await this.sender.send(out);
      await this.tdb.withTenant(tenantId, (tx) =>
        tx.update(schema.outboundMessages).set({ status: "sent", providerRef: ref, sentAt: new Date() }).where(eq(schema.outboundMessages.id, row!.id)),
      );
    } catch (e) {
      // A failed message must not undo the order or sign-in that caused it.
      this.log.error(`Message ${row!.id} failed: ${String(e)}`);
      await this.tdb.withTenant(tenantId, (tx) =>
        tx.update(schema.outboundMessages).set({ status: "failed", error: String(e).slice(0, 500) }).where(eq(schema.outboundMessages.id, row!.id)),
      );
    }
  }

  get providerName() {
    return this.sender.name;
  }
}

@Controller("messages")
export class MessagesController {
  constructor(@Inject(TenantDb) private readonly tdb: TenantDb) {}

  /** The latest messages sent to customers, newest first. Sign-in codes are stored masked. */
  @Get()
  @Roles("manager", "dispatcher")
  list(@CurrentUser() user: AuthUser) {
    const m = schema.outboundMessages;
    return this.tdb.withTenant(user.tenantId, (tx) =>
      tx
        .select({ id: m.id, providerRef: m.providerRef, channel: m.channel, toPhone: m.toPhone, template: m.template, body: m.body, status: m.status, createdAt: m.createdAt, customer: schema.customers.name, customerAr: schema.customers.nameAr })
        .from(m)
        .leftJoin(schema.customers, eq(schema.customers.id, m.customerId))
        .orderBy(desc(m.createdAt))
        .limit(100),
    );
  }
}
