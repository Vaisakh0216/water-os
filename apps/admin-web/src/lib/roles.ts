import type { Role } from "@water-os/validation";

/** Who may change the catalog (the API enforces the same rule). */
export const canEditProducts = (role: Role) => role === "owner" || role === "manager";
