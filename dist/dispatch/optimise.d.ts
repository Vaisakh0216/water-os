/**
 * Stop ordering for a van route. Pure functions with no database access, so the
 * planning rules can be tested on their own.
 *
 * Distances are straight-line (great-circle) kilometres. That is good enough
 * for ordering stops within a city; it is not a driving-distance estimate.
 */
export interface Point {
    lat: number;
    lng: number;
}
export interface PlanStop {
    id: string;
    point: Point | null;
    slot: string | null;
}
export declare function km(a: Point, b: Point): number;
/** Length of a path that starts at `start` (if known), visits `points` in order and returns to `start`. */
export declare function pathKm(start: Point | null, points: Point[]): number;
/** Start hour of a delivery slot such as "8-10" or "14:00-16:00"; null when there is no slot. */
export declare function slotStart(slot: string | null): number | null;
/**
 * Orders stops to shorten the drive while keeping delivery-slot promises:
 * stops are visited slot by slot (earliest first), shortest path within each slot.
 * Stops with no slot are slotted in wherever they add the least distance.
 * Stops with no known location go last, in their current order, for the driver to place.
 */
export declare function planRoute(start: Point | null, stops: PlanStop[]): {
    order: string[];
    km: number;
};
/** Distance of the stops in their given order, skipping stops with no location. */
export declare function routeKm(start: Point | null, stops: PlanStop[]): number;
