import { Body, ConflictException, Controller, Get, HttpCode, Inject, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Query } from "@nestjs/common";
import bcrypt from "bcryptjs";
import { and, asc, eq, sql } from "drizzle-orm";
import { schema } from "@water-os/db";
import {
  driverCreateSchema, driverListQuerySchema, driverUpdateSchema, passwordResetSchema, vehicleCreateSchema,
  type DriverCreateInput, type DriverUpdateInput, type PasswordResetInput, type VehicleCreateInput,
} from "@water-os/validation";
import { addDays, uaeToday } from "../common/dates.js";
import { audit } from "../common/audit.js";
import { CurrentUser, Roles, type AuthUser } from "../common/auth-context.js";
import { ZodPipe } from "../common/zod.pipe.js";
import { TenantDb, type Tx } from "../db/db.module.js";

const { vehicles: v, depots: d, users: u, deliveryRoutes: r } = schema;

/** Postgres unique violation, also when Drizzle wraps the driver error. */
const isUnique = (e: unknown) => {
  const err = e as { code?: string; cause?: { code?: string } };
  return (err.code ?? err.cause?.code) === "23505";
};

const driverColumns = { id: u.id, name: u.name, email: u.email, phone: u.phone, active: u.active, createdAt: u.createdAt };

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

  /**
   * Drivers. By default only active ones, for assigning routes. With
   * ?status=all (managers) also inactive ones, plus their last 30 days of work.
   */
  @Get("drivers")
  @Roles("manager", "dispatcher")
  drivers(@CurrentUser() user: AuthUser, @Query(new ZodPipe(driverListQuerySchema)) q: { status: "active" | "all" }) {
    const today = uaeToday();
    const from = addDays(today, -29);
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      if (q.status === "active") {
        return tx.select({ id: u.id, name: u.name, email: u.email, phone: u.phone }).from(u).where(sql`${u.role} = 'driver' and ${u.active}`).orderBy(asc(u.name));
      }
      const rows = await tx.execute(sql`
        select users.id, users.name, users.email, users.phone, users.active, users.created_at as "createdAt",
               (select count(*) from delivery_routes where delivery_routes.driver_id = users.id and delivery_routes.route_date between ${from} and ${today})::int as "routes30",
               (select count(*) from route_stops join delivery_routes on delivery_routes.id = route_stops.route_id join orders on orders.id = route_stops.order_id
                  where delivery_routes.driver_id = users.id and delivery_routes.route_date between ${from} and ${today} and orders.status = 'delivered')::int as "delivered30",
               (select count(*) from route_stops join delivery_routes on delivery_routes.id = route_stops.route_id join orders on orders.id = route_stops.order_id
                  where delivery_routes.driver_id = users.id and delivery_routes.route_date between ${from} and ${today} and orders.status = 'failed')::int as "failed30",
               (select to_char(max(delivery_routes.route_date), 'YYYY-MM-DD') from delivery_routes where delivery_routes.driver_id = users.id and delivery_routes.route_date <= ${today}) as "lastRouteDate",
               (select count(*) from delivery_routes where delivery_routes.driver_id = users.id and (delivery_routes.status = 'in_progress' or (delivery_routes.status = 'planned' and delivery_routes.route_date >= ${today})))::int as "openRoutes"
        from users
        where users.role = 'driver'
        order by users.active desc, users.name`);
      return rows.rows;
    });
  }

  @Post("drivers")
  @Roles("manager")
  async createDriver(@CurrentUser() user: AuthUser, @Body(new ZodPipe(driverCreateSchema)) body: DriverCreateInput) {
    const passwordHash = await bcrypt.hash(body.password, 10);
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      try {
        const [row] = await tx
          .insert(u)
          .values({ tenantId: user.tenantId, role: "driver", name: body.name, email: body.email, phone: body.phone ?? null, passwordHash })
          .returning(driverColumns);
        await audit(tx, user, "create", "driver", row!.id, { name: body.name, email: body.email });
        return row!;
      } catch (e) {
        if (isUnique(e)) throw new ConflictException("Someone in your company already uses that email");
        throw e;
      }
    });
  }

  @Patch("drivers/:id")
  @Roles("manager")
  updateDriver(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodPipe(driverUpdateSchema)) body: DriverUpdateInput) {
    return this.tdb.withTenant(user.tenantId, async (tx) => {
      await this.findDriver(tx, id);
      if (body.active === false) {
        // A driver with a route still to drive (or still on the road from an earlier day) would leave customers waiting.
        const [open] = await tx
          .select({ n: sql<number>`count(*)::int` })
          .from(r)
          .where(and(eq(r.driverId, id), sql`(${r.status} = 'in_progress' or (${r.status} = 'planned' and ${r.routeDate} >= ${uaeToday()}))`));
        if ((open?.n ?? 0) > 0) throw new ConflictException("This driver still has routes to drive. Give them to another driver first.");
      }
      try {
        const [row] = await tx
          .update(u)
          .set({ name: body.name, email: body.email, active: body.active, ...(body.phone !== undefined ? { phone: body.phone || null } : {}) })
          .where(eq(u.id, id))
          .returning(driverColumns);
        await audit(tx, user, body.active === false ? "deactivate" : body.active === true ? "activate" : "update", "driver", id, { ...body });
        return row!;
      } catch (e) {
        if (isUnique(e)) throw new ConflictException("Someone in your company already uses that email");
        throw e;
      }
    });
  }

  /** Sets a new password. The driver signs in with it next time; it is never shown again. */
  @Post("drivers/:id/password")
  @HttpCode(204)
  @Roles("manager")
  async resetPassword(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string, @Body(new ZodPipe(passwordResetSchema)) body: PasswordResetInput) {
    const passwordHash = await bcrypt.hash(body.password, 10);
    await this.tdb.withTenant(user.tenantId, async (tx) => {
      await this.findDriver(tx, id);
      await tx.update(u).set({ passwordHash }).where(eq(u.id, id));
      await audit(tx, user, "password_reset", "driver", id);
    });
  }

  private async findDriver(tx: Tx, id: string) {
    const [row] = await tx.select({ id: u.id }).from(u).where(and(eq(u.id, id), eq(u.role, "driver")));
    if (!row) throw new NotFoundException("Driver not found");
    return row;
  }
}
