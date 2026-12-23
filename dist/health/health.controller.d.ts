import type pg from "pg";
export declare class HealthController {
    private readonly pool;
    constructor(pool: pg.Pool);
    check(): Promise<{
        status: string;
    }>;
}
