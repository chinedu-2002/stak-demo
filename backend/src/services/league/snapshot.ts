// Board snapshots (design.md 6.3-6.4): value every player with at least one trade at
// real prices, rank both periods, write leagueBoards/{week,allTime} (+ pages of 500).
// The close run (16:10 ET) also stores each player's close value and ranks, which the
// trailing-7-day base and the "▲ N spots" change read later.
//
// Cloud Run idles instances, so this runs three ways: node-cron inside the process
// (best effort), stale-on-read from GET /me and GET /leaderboard, and the internal
// POST /api/league/internal/snapshot for Cloud Scheduler. A Firestore lease keeps it single-flight.
import cron from "node-cron";
import { adminDb } from "../../firebaseAdmin.js";
import { getFinnhubKeys, getQuote, type Quote } from "../finnhubService.js";
import { rankRows } from "./board.js";
import {
	BENCHMARK, CLOSES_KEEP, COLLECTIONS, FRESH_BOARD_MS, STALE_BOARD_MS, VALUE_QUOTE_MAX_AGE_MS, mapLimit,
} from "./constants.js";
import {
	closeReadyDay, etDayKey, etWallTime, marketSession, nextBoardUpdate, nextTradingDay, weekBaseDay,
} from "./marketHours.js";
import { PERIODS, type Account, type Board, type BoardRow, type Period, type PricePoint, type RankInput } from "./model.js";
import { boardPhoto, initialOf, publicName } from "./names.js";
import {
	accountFromDoc, accountRef, authProfiles, commitOps, loadBoard, loadSymbolCloses, markBoardsStale, readLastPrices,
	releaseLease, rememberBoard, rememberSymbolCloses, roster, takeLease, timestamp, writeBoards, writeLastPrices,
	type JobsMeta, type SymbolCloses, type WriteOp,
} from "./store.js";
import { positionValueCents, priceOf, returnPct, weekBase } from "./valuation.js";

export type SnapshotKind = "auto" | "intraday" | "close";

type Ran = { ran: true; kind: "intraday" | "close"; dayKey: string; players: number; symbols: number; stale: number };
type Skipped = { ran: false; reason: "lease_held" | "market_closed" | "no_quotes" | "fresh" };
export type SnapshotResult = (Ran & { durationMs: number }) | Skipped;

/**
 * A symbol's close on `dayKey` from a quote: `c` while the last trade is on that day (or
 * earlier, for a halted stock); `pc` once the next trading session has started; else unknown.
 */
export function closePriceFor(q: Quote, dayKey: string): number | null {
	if (q.tradeTime === null) return null;
	const tradeDay = etDayKey(new Date(q.tradeTime));
	if (tradeDay <= dayKey) return q.price;
	if (tradeDay === nextTradingDay(dayKey)) return q.prevClose;
	return null;
}

function trimCloses(closes: Record<string, number>): Record<string, number> {
	const keep = Object.keys(closes).sort().reverse().slice(0, CLOSES_KEEP);
	return Object.fromEntries(keep.map((day) => [day, closes[day]]));
}

interface Entry {
	account: Account;
	valueCents: number;
	positionsValueCents: number;
	weekPct: number;
	allTimePct: number;
}

/** A player's close is one op of two writes (the account update and the day doc): 225 ops stay under 500 writes a batch. */
const CLOSE_OPS_PER_BATCH = 225;
/** How often a run drops the players who left the roster and writes its boards again before it gives up. */
const ROSTER_RETRIES = 3;

// The Firestore lease lets the instance that holds it take it again, so it cannot keep
// two runs on one instance apart (Cloud Scheduler's call and the in-process cron land
// on the same quarter hour; the boot catch-up can meet a refresh-on-read). This can.
let runningHere = false;

/**
 * kind "intraday" computes a board now; "close" computes the latest due close
 * (closeReadyDay); "auto" catches up a missing close first, else refreshes an intraday
 * board during the regular session (or builds the first board at any time).
 */
export async function runSnapshot(kind: SnapshotKind = "auto", now: Date = new Date()): Promise<SnapshotResult> {
	if (runningHere) return { ran: false, reason: "lease_held" };
	runningHere = true;
	try {
		return await runSnapshotOnce(kind, now);
	} finally {
		runningHere = false;
	}
}

async function runSnapshotOnce(kind: SnapshotKind, now: Date): Promise<SnapshotResult> {
	const started = Date.now();
	const nowMs = now.getTime();
	const meta = await takeLease(nowMs);
	if (!meta) return { ran: false, reason: "lease_held" };
	const patch: Record<string, unknown> = { lastRunAt: timestamp(nowMs) };
	try {
		const closeDay = closeReadyDay(now);
		let mode: "intraday" | "close";
		if (kind !== "auto") {
			mode = kind;
		} else if (meta.lastCloseDay === null || meta.lastCloseDay < closeDay) {
			mode = "close";
		} else {
			const board = await loadBoard("week", nowMs);
			if (marketSession(now) === "regular") {
				if (board && board.kind === "intraday" && nowMs - board.asOfMs < FRESH_BOARD_MS) return { ran: false, reason: "fresh" };
			} else if (board) {
				return { ran: false, reason: "market_closed" };
			}
			mode = "intraday";
		}
		const result = await compute(mode, closeDay, now, meta);
		if (!result.ran) return result;
		if (mode === "close") patch.lastCloseDay = closeDay;
		else patch.lastIntradayAt = timestamp(nowMs);
		patch.lastError = null;
		return { ...result, durationMs: Date.now() - started };
	} catch (error) {
		patch.lastError = error instanceof Error ? error.message : String(error);
		throw error;
	} finally {
		await releaseLease(patch);
	}
}

async function compute(mode: "intraday" | "close", closeDay: string, now: Date, meta: JobsMeta): Promise<Ran | Skipped> {
	const nowMs = now.getTime();
	const accountsSnap = await adminDb.collection(COLLECTIONS.accounts).where("tradeCount", ">", 0).get();
	const accounts = accountsSnap.docs.map((d) => accountFromDoc(d.id, d.data()));
	const held = [...new Set(accounts.flatMap((a) => Object.keys(a.positions)))].sort();

	// Real prices only. No key, or no live price for any held symbol: keep the old board, flagged stale.
	if (held.length > 0 && getFinnhubKeys().length === 0) {
		await markBoardsStale();
		return { ran: false, reason: "no_quotes" };
	}
	const wanted = held.includes(BENCHMARK) ? held : [...held, BENCHMARK];
	const quotes = await mapLimit(wanted, 5, (s) => getQuote(s, { maxAgeMs: VALUE_QUOTE_MAX_AGE_MS }));
	const live = new Map<string, number>();
	const seen: Array<{ symbol: string; price: number; atMs: number; prevClose: number | null }> = [];
	wanted.forEach((symbol, i) => {
		const q = quotes[i];
		if (!q) return;
		seen.push({ symbol, price: q.price, atMs: q.tradeTime ?? q.fetchedAt, prevClose: q.prevClose });
		const price = mode === "close" ? closePriceFor(q, closeDay) : q.price;
		if (price !== null && price > 0) live.set(symbol, price);
	});
	const missing = held.filter((s) => !live.has(s));
	if (held.length > 0 && missing.length === held.length) {
		await markBoardsStale();
		return { ran: false, reason: "no_quotes" };
	}
	const prices = new Map<string, PricePoint>();
	for (const [symbol, price] of live) prices.set(symbol, { price, atMs: nowMs, source: "finnhub", changePct: null });
	for (const [symbol, stored] of await readLastPrices(missing)) {
		prices.set(symbol, { price: stored.price, atMs: stored.atMs, source: "finnhub", changePct: null });
	}

	// Names and photos from Firebase Auth; a deleted Auth user drops off the board.
	const profiles = await authProfiles(accounts.map((a) => a.uid));

	const asOfMs = mode === "close" ? etWallTime(closeDay, 16, 0).getTime() : nowMs;
	const dayKey = mode === "close" ? closeDay : etDayKey(now);
	const baseDay = weekBaseDay(new Date(asOfMs));
	const baseCloses = await loadSymbolCloses(baseDay, nowMs);
	const spyNow = live.get(BENCHMARK) ?? null;
	const benchmarkPct = spyNow !== null && baseCloses?.spy ? (spyNow / baseCloses.spy - 1) * 100 : null;

	const entries: Entry[] = accounts
		.filter((a) => profiles.has(a.uid))
		.map((account) => {
			let positionsValueCents = 0;
			for (const [symbol, pos] of Object.entries(account.positions)) {
				positionsValueCents += positionValueCents(pos, priceOf(symbol, pos, prices).price);
			}
			const valueCents = account.cashCents + positionsValueCents;
			return {
				account,
				valueCents,
				positionsValueCents,
				weekPct: returnPct(valueCents, weekBase(account, baseDay).baseCents),
				allTimePct: returnPct(valueCents, account.startingCashCents),
			};
		});
	const identity = (a: Account): Omit<RankInput, "returnPct"> => {
		const profile = profiles.get(a.uid);
		const name = publicName(a.nameOverride ?? profile?.displayName);
		return {
			uid: a.uid,
			publicId: a.publicId,
			name,
			initial: initialOf(name),
			photo: boardPhoto(profile?.photoURL, a),
			picks: Object.keys(a.positions).length,
			firstTradeAtMs: a.firstTradeAtMs ?? a.createdAtMs,
		};
	};
	const rank = (players: Entry[]): Record<Period, BoardRow[]> => ({
		week: rankRows(players.map((e) => ({ ...identity(e.account), returnPct: e.weekPct }))),
		allTime: rankRows(players.map((e) => ({ ...identity(e.account), returnPct: e.allTimePct }))),
	});
	let listed = entries.filter((e) => !e.account.hidden);
	let rows = rank(listed);

	// 1. The close: each player's close value, ranks and day doc, plus the symbols' closes.
	if (mode === "close") {
		const weekRanks = new Map(rows.week.map((r) => [r.uid, r.rank]));
		const allTimeRanks = new Map(rows.allTime.map((r) => [r.uid, r.rank]));
		const playerCount = listed.length;
		const ops: WriteOp[] = [];
		for (const e of entries) {
			const a = e.account;
			const mark = { dayKey: closeDay, rankWeek: weekRanks.get(a.uid) ?? null, rankAllTime: allTimeRanks.get(a.uid) ?? null };
			const prevClose = a.lastClose?.dayKey === closeDay ? a.prevClose : a.lastClose;
			const closes = trimCloses({ ...a.closes, [closeDay]: e.valueCents });
			// One op, so the two land together or not at all: when the account was deleted after
			// this run read it the update fails, and no day doc is left under an account that is gone.
			// Both name the account they are for (its public id): a new account started under the
			// same uid meanwhile does not take the old one's closes for its own (store.ts accountFromDoc).
			ops.push((b) => {
				b.update(accountRef(a.uid), { closes, closesFor: a.publicId, lastClose: mark, prevClose });
				b.set(accountRef(a.uid).collection("daily").doc(closeDay), {
					dayKey: closeDay,
					publicId: a.publicId,
					valueCents: e.valueCents,
					cashCents: a.cashCents,
					positionsValueCents: e.positionsValueCents,
					returnPctWeek: e.weekPct,
					returnPctAllTime: e.allTimePct,
					rankWeek: mark.rankWeek,
					rankAllTime: mark.rankAllTime,
					playerCount,
					computedAt: timestamp(nowMs),
				});
			});
		}
		const symbolCloses: SymbolCloses = {
			prices: Object.fromEntries(held.filter((s) => live.has(s)).map((s) => [s, live.get(s) as number])),
			spy: live.get(BENCHMARK) ?? null,
		};
		ops.push((b) => b.set(adminDb.collection(COLLECTIONS.symbolCloses).doc(closeDay), {
			dayKey: closeDay, ...symbolCloses, computedAt: timestamp(nowMs),
		}));
		await commitOps(ops, CLOSE_OPS_PER_BATCH);
		rememberSymbolCloses(closeDay, symbolCloses, nowMs);
	}

	// 2. Both boards, pages and roots in one transaction (500 rows a page). It writes nothing when
	// a player was deleted or hidden while this run was valuing them: they are dropped here and
	// the boards go out without them, so a board written a moment after a delete never lists them again.
	const nextUpdateAtMs = nextBoardUpdate(now).getTime();
	const draft = (): Array<Omit<Board, "version">> => PERIODS.map((period) => ({
		period,
		kind: mode,
		dayKey,
		asOfMs,
		computedAtMs: nowMs,
		nextUpdateAtMs,
		playerCount: rows[period].length,
		benchmarkPct: period === "week" ? benchmarkPct : null,
		stale: missing.length > 0,
		lastCloseDay: mode === "close" ? closeDay : meta.lastCloseDay,
		rows: rows[period],
	}));
	let boards = draft();
	let outcome = await writeBoards(boards, missing.length, meta.removals, nowMs);
	for (let retry = 0; !outcome.written; retry++) {
		if (retry === ROSTER_RETRIES) throw new Error("League boards not written: players kept leaving the roster");
		const onRoster = await roster();
		listed = listed.filter((e) => onRoster.get(e.account.uid) === e.account.publicId);
		rows = rank(listed);
		boards = draft();
		outcome = await writeBoards(boards, missing.length, outcome.removals, nowMs);
	}
	const { version } = outcome;
	for (const board of boards) rememberBoard({ ...board, version }, nowMs);

	// 3. The last real price of every symbol quoted.
	await writeLastPrices(seen);

	return { ran: true, kind: mode, dayKey, players: listed.length, symbols: held.length, stale: missing.length };
}

// ── Stale-on-read ─────────────────────────────────────────────────────────────

/**
 * Automatic snapshots (cron, boot catch-up, stale-on-read) write to whatever Firestore
 * the credentials point at, so they are on by default only in the deployed image
 * (NODE_ENV=production). LEAGUE_SNAPSHOTS=on|off overrides; the internal route always works.
 */
export function autoSnapshotsEnabled(): boolean {
	const flag = (process.env.LEAGUE_SNAPSHOTS ?? "").trim().toLowerCase();
	if (flag === "on") return true;
	if (flag === "off") return false;
	return process.env.NODE_ENV === "production";
}

let lazyRunning = false;
let lazyNextAt = 0;

/**
 * Called by GET /me and GET /leaderboard (never awaited): starts one background
 * snapshot when there is no board yet, a close is missing, or the session is open and
 * the board is older than 20 minutes. At most one per instance per minute.
 */
export function maybeRefreshBoards(board: Board | null, now: Date = new Date()): void {
	const nowMs = now.getTime();
	if (!autoSnapshotsEnabled() || lazyRunning || nowMs < lazyNextAt) return;
	const needed = !board
		|| (board.lastCloseDay ?? "") < closeReadyDay(now)
		|| (marketSession(now) === "regular" && nowMs - board.asOfMs > STALE_BOARD_MS);
	if (!needed) return;
	lazyRunning = true;
	lazyNextAt = nowMs + 60_000;
	runSnapshot("auto", now)
		.then((result) => {
			if (!result.ran && result.reason === "no_quotes") lazyNextAt = Date.now() + 10 * 60_000;
		})
		.catch((error) => console.error("[League] Background snapshot failed:", error))
		.finally(() => {
			lazyRunning = false;
		});
}

// ── Schedules (node-cron, the house pattern in index.ts) ──────────────────────

async function scheduledRun(kind: SnapshotKind): Promise<void> {
	try {
		const result = await runSnapshot(kind);
		if (result.ran) {
			console.log(`[League] ${result.kind} snapshot: ${result.players} players, ${result.symbols} symbols, ${result.stale} stale, ${result.durationMs} ms`);
		}
	} catch (error) {
		console.error("[League] Snapshot failed:", error);
	}
}

/** Every 15 min 09:00-15:45 ET on weekdays ("auto" skips outside the session) and the 16:10 ET close. */
export function scheduleLeagueJobs(): void {
	if (!autoSnapshotsEnabled()) {
		console.log("[League] In-process snapshots off (NODE_ENV is not production; LEAGUE_SNAPSHOTS=on turns them on)");
		return;
	}
	const options = { timezone: "America/New_York", noOverlap: true };
	// The callbacks return the run's promise so noOverlap sees it (scheduledRun never rejects).
	cron.schedule("*/15 9-15 * * 1-5", () => scheduledRun("auto"), { ...options, name: "league-intraday" });
	cron.schedule("10 16 * * 1-5", () => scheduledRun("close"), { ...options, name: "league-close" });
	// Catch-up on boot: a close missed while no instance was running.
	setTimeout(() => void scheduledRun("auto"), 20_000).unref();
	console.log("[League] Cron scheduled — snapshots every 15 min in the session and at 16:10 ET");
}
