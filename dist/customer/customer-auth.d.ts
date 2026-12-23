import { JwtService } from "@nestjs/jwt";
import type pg from "pg";
import { type CustomerCodeRequestInput, type CustomerCodeVerifyInput } from "@water-os/validation";
import { type AppConfig } from "../config.js";
import { TenantDb } from "../db/db.module.js";
import { MessagesService } from "../messaging/messages.js";
/** Sign-in for the customer app: a 6-digit code sent to the customer's phone on WhatsApp. */
export declare class CustomerAuthService {
    private readonly pool;
    private readonly tdb;
    private readonly jwt;
    private readonly messages;
    private readonly config;
    constructor(pool: pg.Pool, tdb: TenantDb, jwt: JwtService, messages: MessagesService, config: AppConfig);
    private hash;
    private find;
    /** The demo shortcut: only with the logging sender, outside production or on a live demo that turns it on. */
    private get echoCodes();
    /**
     * Sends a code if the phone belongs to a customer. Answers the same either way,
     * so the endpoint can't be used to find out who is a customer.
     */
    request(input: CustomerCodeRequestInput): Promise<{
        sent: true;
        devCode?: string;
    }>;
    verify(input: CustomerCodeVerifyInput): Promise<{
        accessToken: string;
        customer: {
            id: string;
            name: string;
            nameAr: string | null;
        };
        tenant: {
            id: string;
            name: string;
            nameAr: string | null;
        };
    }>;
}
export declare class CustomerAuthController {
    private readonly svc;
    constructor(svc: CustomerAuthService);
    request(body: CustomerCodeRequestInput): Promise<{
        sent: true;
        devCode?: string;
    }>;
    verify(body: CustomerCodeVerifyInput): Promise<{
        accessToken: string;
        customer: {
            id: string;
            name: string;
            nameAr: string | null;
        };
        tenant: {
            id: string;
            name: string;
            nameAr: string | null;
        };
    }>;
}
