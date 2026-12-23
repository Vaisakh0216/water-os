import type { Role } from "@water-os/validation";

/** Who may change the catalog (the API enforces the same rule). */
export const canEditProducts = (role: Role) => role === "owner" || role === "manager";

/** Who may add or change drivers (the API enforces the same rule). */
export const canManageDrivers = (role: Role) => role === "owner" || role === "manager";
