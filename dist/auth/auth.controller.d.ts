import { type LoginInput } from "@water-os/validation";
import { type AuthUser } from "../common/auth-context.js";
import { TenantDb } from "../db/db.module.js";
import { AuthService } from "./auth.service.js";
export declare class AuthController {
    private readonly auth;
    private readonly tdb;
    constructor(auth: AuthService, tdb: TenantDb);
    login(body: LoginInput): Promise<{
        accessToken: string;
        user: {
            id: string;
            name: string;
            role: "owner" | "manager" | "dispatcher" | "finance" | "driver";
        };
        tenant: {
            id: string;
            name: string;
        };
    }>;
    me(user: AuthUser): Promise<{
        user: {
            id: string;
            name: string;
            email: string;
            role: "owner" | "manager" | "dispatcher" | "finance" | "driver";
        } | undefined;
        tenant: {
            id: string;
            name: string;
            nameAr: string | null;
            currency: string;
        } | undefined;
    }>;
}
