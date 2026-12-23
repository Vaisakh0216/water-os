import type { Tx } from "../db/db.module.js";
import type { AuthUser } from "./auth-context.js";
export declare function audit(tx: Tx, user: AuthUser, action: string, entity: string, entityId: string | null, data?: unknown): Promise<void>;
