/** Today's date in the UAE as YYYY-MM-DD. */
export declare function uaeToday(now?: Date): string;
export declare function addDays(day: string, n: number): string;
/** 0 = Sunday ... 6 = Saturday. */
export declare function weekdayOf(day: string): number;
/** The first date on or after `from` that falls on `weekday`. */
export declare function nextWeekday(from: string, weekday: number): string;
