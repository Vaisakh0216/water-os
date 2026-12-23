import { type DriverCreateInput, type DriverUpdateInput, type PasswordResetInput, type VehicleCreateInput } from "@water-os/validation";
import { type AuthUser } from "../common/auth-context.js";
import { TenantDb } from "../db/db.module.js";
export declare class FleetController {
    private readonly tdb;
    constructor(tdb: TenantDb);
    vehicles(user: AuthUser): Promise<{
        id: string;
        code: string;
        plate: string | null;
        capacity: number;
        active: boolean;
        depotId: string | null;
        depot: string | null;
        depotAr: string | null;
    }[]>;
    createVehicle(user: AuthUser, body: VehicleCreateInput): Promise<{
        code: string;
        id: string;
        tenantId: string;
        active: boolean;
        createdAt: Date;
        depotId: string | null;
        plate: string | null;
        capacity: number;
    }>;
    depots(user: AuthUser): Promise<{
        id: string;
        tenantId: string;
        code: string;
        name: string;
        nameAr: string | null;
        latitude: number | null;
        longitude: number | null;
        createdAt: Date;
    }[]>;
    /**
     * Drivers. By default only active ones, for assigning routes. With
     * ?status=all (managers) also inactive ones, plus their last 30 days of work.
     */
    drivers(user: AuthUser, q: {
        status: "active" | "all";
    }): Promise<Record<string, unknown>[] | {
        id: string;
        name: string;
        email: string;
        phone: string | null;
    }[]>;
    createDriver(user: AuthUser, body: DriverCreateInput): Promise<{
        id: string;
        name: string;
        email: string;
        phone: string | null;
        active: boolean;
        createdAt: Date;
    }>;
    updateDriver(user: AuthUser, id: string, body: DriverUpdateInput): Promise<{
        id: string;
        name: string;
        email: string;
        phone: string | null;
        active: boolean;
        createdAt: Date;
    }>;
    /** Sets a new password. The driver signs in with it next time; it is never shown again. */
    resetPassword(user: AuthUser, id: string, body: PasswordResetInput): Promise<void>;
    private findDriver;
}
