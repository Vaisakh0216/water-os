/**
 * Makes sure the login role the API uses exists with the password in its URL.
 * Only for the water_app role, which row-level security applies to. Run as the
 * table owner, before migrations (they grant to water_app).
 */
export declare function ensureAppRole(adminUrl: string, appUrl: string): Promise<void>;
/** Applies every pending migration. Connects as the table owner (admin URL). */
export declare function runMigrations(adminUrl: string): Promise<void>;
