/** Dates for UAE businesses. All tenants run on Gulf Standard Time (UTC+4, no daylight saving). */
const fmt = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai", year: "numeric", month: "2-digit", day: "2-digit" });
/** Today's date in the UAE as YYYY-MM-DD. */
export function uaeToday(now = new Date()) {
    return fmt.format(now);
}
export function addDays(day, n) {
    const d = new Date(`${day}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + n);
    return d.toISOString().slice(0, 10);
}
/** 0 = Sunday ... 6 = Saturday. */
export function weekdayOf(day) {
    return new Date(`${day}T00:00:00Z`).getUTCDay();
}
/** The first date on or after `from` that falls on `weekday`. */
export function nextWeekday(from, weekday) {
    return addDays(from, (weekday - weekdayOf(from) + 7) % 7);
}
//# sourceMappingURL=dates.js.map