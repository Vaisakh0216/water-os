import { type CanActivate, type ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { JwtService } from "@nestjs/jwt";
/** Global guard: every route needs a valid bearer token unless marked @Public(). */
export declare class AuthGuard implements CanActivate {
    private readonly reflector;
    private readonly jwt;
    constructor(reflector: Reflector, jwt: JwtService);
    canActivate(ctx: ExecutionContext): Promise<boolean>;
}
