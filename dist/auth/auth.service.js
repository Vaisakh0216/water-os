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
import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import bcrypt from "bcryptjs";
import { PG_POOL } from "../db/db.module.js";
// Compared against when no user matches, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);
let AuthService = class AuthService {
    pool;
    jwt;
    constructor(pool, jwt) {
        this.pool = pool;
        this.jwt = jwt;
    }
    async login(input) {
        const { rows } = await this.pool.query("select * from auth_find_user($1, $2)", [input.tenant, input.email]);
        const user = rows[0];
        const ok = await bcrypt.compare(input.password, user?.password_hash ?? DUMMY_HASH);
        if (!user || !ok)
            throw new UnauthorizedException("Wrong company, email or password");
        const accessToken = await this.jwt.signAsync({ sub: user.user_id, tid: user.tenant_id, role: user.role });
        return {
            accessToken,
            user: { id: user.user_id, name: user.name, role: user.role },
            tenant: { id: user.tenant_id, name: user.tenant_name },
        };
    }
};
AuthService = __decorate([
    Injectable(),
    __param(0, Inject(PG_POOL)),
    __param(1, Inject(JwtService)),
    __metadata("design:paramtypes", [Object, JwtService])
], AuthService);
export { AuthService };
//# sourceMappingURL=auth.service.js.map