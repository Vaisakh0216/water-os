import { Inject, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import bcrypt from "bcryptjs";
import type pg from "pg";
import type { LoginInput, Role } from "@water-os/validation";
import { PG_POOL } from "../db/db.module.js";

interface FoundUser {
  user_id: string;
  tenant_id: string;
  tenant_name: string;
  name: string;
  role: Role;
  password_hash: string;
}

// Compared against when no user matches, so a wrong email takes as long as a wrong password.
const DUMMY_HASH = bcrypt.hashSync("not-a-real-password", 10);

@Injectable()
export class AuthService {
  constructor(
    @Inject(PG_POOL) private readonly pool: pg.Pool,
    @Inject(JwtService) private readonly jwt: JwtService,
  ) {}

  async login(input: LoginInput) {
    const { rows } = await this.pool.query<FoundUser>("select * from auth_find_user($1, $2)", [input.tenant, input.email]);
    const user = rows[0];
    const ok = await bcrypt.compare(input.password, user?.password_hash ?? DUMMY_HASH);
    if (!user || !ok) throw new UnauthorizedException("Wrong company, email or password");
    const accessToken = await this.jwt.signAsync({ sub: user.user_id, tid: user.tenant_id, role: user.role });
    return {
      accessToken,
      user: { id: user.user_id, name: user.name, role: user.role },
      tenant: { id: user.tenant_id, name: user.tenant_name },
    };
  }
}
