import { describe, expect, it } from "vitest";
import { planRoute, routeKm, slotStart, type PlanStop } from "../src/dispatch/optimise.js";

const depot = { lat: 25.139, lng: 55.228 }; // Al Quoz
const at = (id: string, lat: number, lng: number, slot: string | null = null): PlanStop => ({ id, point: { lat, lng }, slot });

describe("route planning", () => {
  it("reads slot start times", () => {
    expect(slotStart("8-10")).toBe(8);
    expect(slotStart("14:30-16:00")).toBe(14.5);
    expect(slotStart(null)).toBeNull();
    expect(slotStart("anytime")).toBeNull();
  });

  it("finds a shorter order than a zig-zag", () => {
    // Along Sheikh Zayed Road, given out of order.
    const stops = [at("marina", 25.08, 55.14), at("tc", 25.224, 55.283), at("barsha", 25.106, 55.2), at("jlt", 25.07, 55.144), at("bb", 25.19, 55.27)];
    const plan = planRoute(depot, stops);
    expect(plan.km).toBeLessThan(routeKm(depot, stops));
    expect(new Set(plan.order)).toEqual(new Set(stops.map((s) => s.id)));
  });

  it("keeps slot order and fits unslotted stops in between", () => {
    const stops = [at("late", 25.224, 55.283, "14-16"), at("early", 25.07, 55.144, "8-10"), at("any", 25.106, 55.2)];
    const plan = planRoute(depot, stops);
    expect(plan.order.indexOf("early")).toBeLessThan(plan.order.indexOf("late"));
    expect(plan.order).toHaveLength(3);
  });

  it("puts stops with no location last, in their current order", () => {
    const stops: PlanStop[] = [{ id: "x", point: null, slot: null }, at("a", 25.1, 55.2), { id: "y", point: null, slot: "8-10" }];
    expect(planRoute(depot, stops).order).toEqual(["a", "x", "y"]);
  });

  it("works without a depot location", () => {
    expect(planRoute(null, [at("a", 25.1, 55.2), at("b", 25.2, 55.3)]).order).toHaveLength(2);
  });
});
