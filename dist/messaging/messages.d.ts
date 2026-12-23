import { type AuthUser } from "../common/auth-context.js";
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
    send(msg: OutgoingMessage): Promise<{
        ref: string;
    }>;
}
export declare const MESSAGE_SENDER: unique symbol;
/** Development sender: logs the message and keeps the last ones in memory (tests read them). */
export declare class DevLogSender implements MessageSender {
    readonly name = "dev";
    readonly sent: OutgoingMessage[];
    private readonly log;
    send(msg: OutgoingMessage): Promise<{
        ref: string;
    }>;
}
/** Records every message in outbound_messages, then hands it to the sender. Call after the business transaction commits. */
export declare class MessagesService {
    private readonly tdb;
    private readonly sender;
    private readonly log;
    constructor(tdb: TenantDb, sender: MessageSender);
    send(tenantId: string, msg: OutgoingMessage & {
        customerId?: string;
        orderId?: string;
        storedBody?: string;
    }): Promise<void>;
    get providerName(): string;
}
export declare class MessagesController {
    private readonly tdb;
    constructor(tdb: TenantDb);
    /** The latest messages sent to customers, newest first. Sign-in codes are stored masked. */
    list(user: AuthUser): Promise<{
        id: string;
        providerRef: string | null;
        channel: "whatsapp" | "sms";
        toPhone: string;
        template: string;
        body: string;
        status: "failed" | "queued" | "sent";
        createdAt: Date;
        customer: string | null;
        customerAr: string | null;
    }[]>;
}
