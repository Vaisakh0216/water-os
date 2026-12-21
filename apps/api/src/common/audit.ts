import { schema } from "@water-os/db";
import type { Tx } from "../db/db.module.js";
import type { AuthUser } from "./auth-context.js";

export async function audit(tx: Tx, user: AuthUser, action: string, entity: string, entityId: string | null, data?: unknown) {
  await tx.insert(schema.auditLog).values({
    tenantId: user.tenantId,
    actorId: user.userId,
    action,
    entity,
    entityId,
    data: data === undefined ? null : JSON.stringify(data),
  });
}
