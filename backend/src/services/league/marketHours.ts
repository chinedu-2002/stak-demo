// US market calendar for the League, in America/New_York. Weekends and the NYSE
// holidays from @stak/shared's getNYSEHolidays are closed; 04:00-09:30 is pre,
// 09:30-16:00 regular, 16:00-20:00 post. Half days and unscheduled closures are
// caught at order time by Finnhub's live market status (prices.ts marketNow).
import { getNYSEHolidays } from "@stak/shared";

export type LeagueSession = "pre" | "regular" | "post" | "closed";

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const PRE_OPEN = 4 * 60;
const OPEN = 9 * 60 + 30;
const CLOSE = 16 * 60;
const POST_END = 20 * 60;
const CLOSE_JOB = 16 * 60 + 10;

const etFormat = new Intl.DateTimeFormat("en-US", {
	timeZone: "America/New_York",
	hourCycle: "h23",
	weekday: "short",
	year: "numeric",
	month: "2-digit",
	day: "2-digit",
	hour: "2-digit",
	minute: "2-digit",
	second: "2-digit",
});

export interface EtParts {
	dayKey: string;
	year: number;
	month: number;
	day: number;
	hour: number;
	minute: number;
	second: number;
	weekday: number;
	/** Minutes since ET midnight. */
	minutes: number;
}

const pad2 = (n: number): string => String(n).padStart(2, "0");

export function etParts(date: Date): EtParts {
	const parts = etFormat.formatToParts(date);
	const get = (type: Intl.DateTimeFormatPartTypes): string => parts.find((p) => p.type === type)?.value ?? "0";
	const year = Number(get("year"));
	const month = Number(get("month"));
	const day = Number(get("day"));
	const hour = Number(get("hour")) % 24;
	const minute = Number(get("minute"));
	const second = Number(get("second"));
	return {
		dayKey: `${year}-${pad2(month)}-${pad2(day)}`,
		year, month, day, hour, minute, second,
		weekday: WEEKDAYS.indexOf(get("weekday")),
		minutes: hour * 60 + minute,
	};
}

/** YYYY-MM-DD of `date` in America/New_York. */
export const etDayKey = (date: Date): string => etParts(date).dayKey;

export function addDays(dayKey: string, days: number): string {
	const d = new Date(`${dayKey}T12:00:00Z`);
	d.setUTCDate(d.getUTCDate() + days);
	return d.toISOString().slice(0, 10);
}

const holidayCache = new Map<number, Set<string>>();
function holidays(year: number): Set<string> {
	let set = holidayCache.get(year);
	if (!set) {
		set = getNYSEHolidays(year);
		holidayCache.set(year, set);
	}
	return set;
}

export function isTradingDay(dayKey: string): boolean {
	const dow = new Date(`${dayKey}T12:00:00Z`).getUTCDay();
	if (dow === 0 || dow === 6) return false;
	return !holidays(Number(dayKey.slice(0, 4))).has(dayKey);
}

/** The trading day strictly before `dayKey`. */
export function previousTradingDay(dayKey: string): string {
	let d = addDays(dayKey, -1);
	while (!isTradingDay(d)) d = addDays(d, -1);
	return d;
}

/** The trading day strictly after `dayKey`. */
export function nextTradingDay(dayKey: string): string {
	let d = addDays(dayKey, 1);
	while (!isTradingDay(d)) d = addDays(d, 1);
	return d;
}

export function tradingDayOnOrBefore(dayKey: string): string {
	return isTradingDay(dayKey) ? dayKey : previousTradingDay(dayKey);
}

export function marketSession(now: Date): LeagueSession {
	const p = etParts(now);
	if (!isTradingDay(p.dayKey)) return "closed";
	if (p.minutes < PRE_OPEN) return "closed";
	if (p.minutes < OPEN) return "pre";
	if (p.minutes < CLOSE) return "regular";
	if (p.minutes < POST_END) return "post";
	return "closed";
}

function etOffsetMinutes(date: Date): number {
	const p = etParts(date);
	const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
	return Math.round((asUtc - Math.floor(date.getTime() / 1000) * 1000) / 60_000);
}

/** The UTC instant of an America/New_York wall time (DST-aware). */
export function etWallTime(dayKey: string, hour: number, minute: number): Date {
	const [y, m, d] = dayKey.split("-").map(Number);
	const guess = Date.UTC(y, m - 1, d, hour, minute);
	let ts = guess - etOffsetMinutes(new Date(guess)) * 60_000;
	const corrected = guess - etOffsetMinutes(new Date(ts)) * 60_000;
	if (corrected !== ts) ts = corrected;
	return new Date(ts);
}

/** The next regular-session open (09:30 ET) at or after `now`'s day. */
export function nextRegularOpen(now: Date): Date {
	const p = etParts(now);
	if (isTradingDay(p.dayKey) && p.minutes < OPEN) return etWallTime(p.dayKey, 9, 30);
	return etWallTime(nextTradingDay(p.dayKey), 9, 30);
}

/** The latest trading day whose close snapshot is due by `now` (16:10 ET on that day). */
export function closeReadyDay(now: Date): string {
	const p = etParts(now);
	if (isTradingDay(p.dayKey) && p.minutes >= CLOSE_JOB) return p.dayKey;
	return previousTradingDay(p.dayKey);
}

/**
 * Base day of "This week" (the trailing 7 days): the latest trading day whose ET day
 * key is <= today - 7 calendar days (Mon 2026-11-16 -> Mon 2026-11-09).
 */
export function weekBaseDay(now: Date): string {
	return tradingDayOnOrBefore(addDays(etDayKey(now), -7));
}

export function nextEtMidnight(now: Date): Date {
	return etWallTime(addDays(etDayKey(now), 1), 0, 0);
}

/** When the next board is expected: the next quarter hour in the session, the 16:10 close, else the next open. */
export function nextBoardUpdate(now: Date): Date {
	const p = etParts(now);
	if (isTradingDay(p.dayKey)) {
		if (p.minutes < OPEN) return etWallTime(p.dayKey, 9, 30);
		if (p.minutes < CLOSE) {
			const next = (Math.floor(p.minutes / 15) + 1) * 15;
			return next >= CLOSE ? etWallTime(p.dayKey, 16, 10) : etWallTime(p.dayKey, Math.floor(next / 60), next % 60);
		}
		if (p.minutes < CLOSE_JOB) return etWallTime(p.dayKey, 16, 10);
	}
	return etWallTime(nextTradingDay(p.dayKey), 9, 30);
}
