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
import { Controller, Get, Inject, Injectable, Logger } from "@nestjs/common";
import { desc, eq } from "drizzle-orm";
import { CurrentUser, Roles } from "../common/auth-context.js";
import { schema } from "@water-os/db";
import { TenantDb } from "../db/db.module.js";
export const MESSAGE_SENDER = Symbol("MESSAGE_SENDER");
/** Development sender: logs the message and keeps the last ones in memory (tests read them). */
export class DevLogSender {
    name = "dev";
    sent = [];
    log = new Logger("Messages");
    async send(msg) {
        this.sent.push(msg);
        if (this.sent.length > 200)
            this.sent.shift();
        this.log.log(`[${msg.channel} → ${msg.to}] ${msg.body}`);
        return { ref: `dev-${Date.now()}-${this.sent.length}` };
    }
}
/** Records every message in outbound_messages, then hands it to the sender. Call after the business transaction commits. */
let MessagesService = class MessagesService {
    tdb;
    sender;
    log = new Logger("Messages");
    constructor(tdb, sender) {
        this.tdb = tdb;
        this.sender = sender;
    }
    async send(tenantId, msg) {
        const { storedBody, customerId, orderId, ...out } = msg;
        const [row] = await this.tdb.withTenant(tenantId, (tx) => tx
            .insert(schema.outboundMessages)
            .values({ tenantId, customerId, orderId, channel: out.channel, toPhone: out.to, template: out.template, body: storedBody ?? out.body })
            .returning({ id: schema.outboundMessages.id }));
        try {
            const { ref } = await this.sender.send(out);
            await this.tdb.withTenant(tenantId, (tx) => tx.update(schema.outboundMessages).set({ status: "sent", providerRef: ref, sentAt: new Date() }).where(eq(schema.outboundMessages.id, row.id)));
        }
        catch (e) {
            // A failed message must not undo the order or sign-in that caused it.
            this.log.error(`Message ${row.id} failed: ${String(e)}`);
            await this.tdb.withTenant(tenantId, (tx) => tx.update(schema.outboundMessages).set({ status: "failed", error: String(e).slice(0, 500) }).where(eq(schema.outboundMessages.id, row.id)));
        }
    }
    get providerName() {
        return this.sender.name;
    }
};
MessagesService = __decorate([
    Injectable(),
    __param(0, Inject(TenantDb)),
    __param(1, Inject(MESSAGE_SENDER)),
    __metadata("design:paramtypes", [TenantDb, Object])
], MessagesService);
export { MessagesService };
let MessagesController = class MessagesController {
    tdb;
    constructor(tdb) {
        this.tdb = tdb;
    }
    /** The latest messages sent to customers, newest first. Sign-in codes are stored masked. */
    list(user) {
        const m = schema.outboundMessages;
        return this.tdb.withTenant(user.tenantId, (tx) => tx
            .select({ id: m.id, providerRef: m.providerRef, channel: m.channel, toPhone: m.toPhone, template: m.template, body: m.body, status: m.status, createdAt: m.createdAt, customer: schema.customers.name, customerAr: schema.customers.nameAr })
            .from(m)
            .leftJoin(schema.customers, eq(schema.customers.id, m.customerId))
            .orderBy(desc(m.createdAt))
            .limit(100));
    }
};
__decorate([
    Get(),
    Roles("manager", "dispatcher"),
    __param(0, CurrentUser()),
    __metadata("design:type", Function),
    __metadata("design:paramtypes", [Object]),
    __metadata("design:returntype", void 0)
], MessagesController.prototype, "list", null);
MessagesController = __decorate([
    Controller("messages"),
    __param(0, Inject(TenantDb)),
    __metadata("design:paramtypes", [TenantDb])
], MessagesController);
export { MessagesController };
//# sourceMappingURL=messages.js.map