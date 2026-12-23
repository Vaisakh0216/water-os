import { JwtService } from "@nestjs/jwt";
import type pg from "pg";
import type { LoginInput } from "@water-os/validation";
export declare class AuthService {
    private readonly pool;
    private readonly jwt;
    constructor(pool: pg.Pool, jwt: JwtService);
    login(input: LoginInput): Promise<{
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
}
