/**
 * Stop ordering for a van route. Pure functions with no database access, so the
 * planning rules can be tested on their own.
 *
 * Distances are straight-line (great-circle) kilometres. That is good enough
 * for ordering stops within a city; it is not a driving-distance estimate.
 */
const R_KM = 6371;
const rad = (d) => (d * Math.PI) / 180;
export function km(a, b) {
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 2 * R_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}
/** Length of a path that starts at `start` (if known), visits `points` in order and returns to `start`. */
export function pathKm(start, points) {
    const all = start ? [start, ...points, start] : points;
    let total = 0;
    for (let i = 1; i < all.length; i++)
        total += km(all[i - 1], all[i]);
    return total;
}
/** Start hour of a delivery slot such as "8-10" or "14:00-16:00"; null when there is no slot. */
export function slotStart(slot) {
    const m = slot?.match(/^\s*(\d{1,2})(?::(\d{2}))?/);
    return m ? Number(m[1]) + Number(m[2] ?? 0) / 60 : null;
}
/** Nearest-neighbour tour from `from`, then 2-opt to remove crossings. */
function tour(from, stops) {
    const left = [...stops];
    const out = [];
    let at = from;
    while (left.length) {
        let best = 0;
        if (at) {
            let bestD = Infinity;
            left.forEach((s, i) => {
                const d = km(at, s.point);
                if (d < bestD) {
                    bestD = d;
                    best = i;
                }
            });
        }
        const [next] = left.splice(best, 1);
        out.push(next);
        at = next.point;
    }
    // 2-opt on the open path from `from` (the group's end is free; the next group continues from there).
    const cost = (seq) => {
        let total = 0;
        let prev = from;
        for (const s of seq) {
            if (prev)
                total += km(prev, s.point);
            prev = s.point;
        }
        return total;
    };
    let improved = true;
    let best = cost(out);
    for (let pass = 0; improved && pass < 50; pass++) {
        improved = false;
        for (let i = 0; i < out.length - 1; i++) {
            for (let j = i + 1; j < out.length; j++) {
                const cand = [...out.slice(0, i), ...out.slice(i, j + 1).reverse(), ...out.slice(j + 1)];
                const c = cost(cand);
                if (c + 1e-9 < best) {
                    out.splice(0, out.length, ...cand);
                    best = c;
                    improved = true;
                }
            }
        }
    }
    return out;
}
/**
 * Orders stops to shorten the drive while keeping delivery-slot promises:
 * stops are visited slot by slot (earliest first), shortest path within each slot.
 * Stops with no slot are slotted in wherever they add the least distance.
 * Stops with no known location go last, in their current order, for the driver to place.
 */
export function planRoute(start, stops) {
    const located = stops.filter((s) => !!s.point);
    const unlocated = stops.filter((s) => !s.point);
    const slotted = located.filter((s) => slotStart(s.slot) !== null);
    const flexible = located.filter((s) => slotStart(s.slot) === null);
    const groups = new Map();
    for (const s of slotted) {
        const k = slotStart(s.slot);
        groups.set(k, [...(groups.get(k) ?? []), s]);
    }
    const seq = [];
    let at = start;
    for (const k of [...groups.keys()].sort((a, b) => a - b)) {
        const part = tour(at, groups.get(k));
        seq.push(...part);
        at = part.at(-1).point;
    }
    if (!seq.length) {
        seq.push(...tour(start, flexible));
    }
    else {
        // Cheapest insertion for stops that can go any time.
        for (const s of flexible) {
            let bestAt = seq.length;
            let bestAdd = Infinity;
            for (let i = 0; i <= seq.length; i++) {
                const prev = i === 0 ? start : seq[i - 1].point;
                const next = i === seq.length ? start : seq[i].point;
                const add = (prev ? km(prev, s.point) : 0) + (next ? km(s.point, next) : 0) - (prev && next ? km(prev, next) : 0);
                if (add < bestAdd) {
                    bestAdd = add;
                    bestAt = i;
                }
            }
            seq.splice(bestAt, 0, s);
        }
    }
    return { order: [...seq.map((s) => s.id), ...unlocated.map((s) => s.id)], km: pathKm(start, seq.map((s) => s.point)) };
}
/** Distance of the stops in their given order, skipping stops with no location. */
export function routeKm(start, stops) {
    return pathKm(start, stops.flatMap((s) => (s.point ? [s.point] : [])));
}
//# sourceMappingURL=optimise.js.map