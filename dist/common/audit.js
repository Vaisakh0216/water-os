import { schema } from "@water-os/db";
export async function audit(tx, user, action, entity, entityId, data) {
    await tx.insert(schema.auditLog).values({
        tenantId: user.tenantId,
        actorId: user.userId,
        action,
        entity,
        entityId,
        data: data === undefined ? null : JSON.stringify(data),
    });
}
//# sourceMappingURL=audit.js.map