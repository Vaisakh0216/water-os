import { Body, Controller, Get, Inject, Post } from "@nestjs/common";
import { asc, eq, sql } from "drizzle-orm";
import { schema } from "@water-os/db";
import { vehicleCreateSchema, type VehicleCreateInput } from "@water-os/validation";
import { audit } from "../common/audit.js";
import { CurrentUser, Roles, type AuthUser } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { TenantDb } from "../db/db.module.js";

const { vehicles: v, depots: d, users: u } = schema;

@Controller()
export class FleetController {
  constructor(@Inject(TenantDb) private readonly tdb: TenantDb) {}

  @Get("vehicles")
  vehicles(@CurrentUser() user: AuthUser) {
    return this.tdb.withTenant(user.tenantId, (tx) =>
      tx
        .select({ id: v.id, code: v.code, plate: v.plate, capacity: v.capacity, active: v.active, depotId: d.id, depot: d.name, depotAr: d.nameAr })
        .from(v)
        .leftJoin(d, eq(d.id, v.depotId))
        .orderBy(asc(v.code)),
    );
  }

  @Post("vehicles")
  @Roles("manager")
  createVehicle(@CurrentUser() user: AuthUser, @Body(new ZodPipe(vehicleCreateSchema)) body: VehicleCreateInput) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      const [row] = await tx.insert(v).values({ ...body, tenantId: user.tenantId }).returning();
      await audit(tx, user, "create", "vehicle", row!.id);
      return row!;
    });
  }

  @Get("depots")
  depots(@CurrentUser() user: AuthUser) {
    return this.tdb.withTenant(user.tenantId, (tx) => tx.select().from(d).orderBy(asc(d.code)));
  }

  /** Active drivers, for assigning routes. */
  @Get("drivers")
  @Roles("manager", "dispatcher")
  drivers(@CurrentUser() user: AuthUser) {
    return this.tdb.withTenant(user.tenantId, (tx) =>
      tx.select({ id: u.id, name: u.name, email: u.email }).from(u).where(sql`${u.role} = 'driver' and ${u.active}`).orderBy(asc(u.name)),
    );
  }
}
