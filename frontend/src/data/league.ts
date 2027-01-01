import type { BrandSummary } from "@stak/shared";
import type { LeagueBoardResponse, LeagueMeResponse, LeagueOrderResponse } from "@/lib/api";

/** A lineup slot: a stock saved to the Stak, or a practice position held on the server. */
export type LineupPick = Pick<BrandSummary, "id" | "ticker" | "name">;

export interface LeagueLineup {
	starters: LineupPick[];
	locked: boolean;
	weekStartDate: string;
}

export interface LeaguePerformance {
	userReturn: number;
	marketReturn: number;
	percentile: number;
	isWin: boolean;
}

export interface LeagueStats {
	xp: number;
	currentStreak: number;
	longestStreak: number;
	totalWins: number;
	totalWeeks: number;
	badges: string[];
}

export interface LeagueState {
	hasJoined: boolean;
	currentLineup: LeagueLineup | null;
	stats: LeagueStats;
	weeklyResults: Record<string, LeaguePerformance>;
}

export const INITIAL_LEAGUE_STATE: LeagueState = {
	hasJoined: false,
	currentLineup: null,
	stats: {
		xp: 0,
		currentStreak: 0,
		longestStreak: 0,
		totalWins: 0,
		totalWeeks: 0,
		badges: [],
	},
	weeklyResults: {},
};

export function getWeekKey(): string {
	const now = new Date();
	const year = now.getFullYear();
	const week = Math.ceil(
		(now.getTime() - new Date(year, 0, 1).getTime()) / (7 * 24 * 60 * 60 * 1000),
	);
	return `${year}-W${week}`;
}

export function getDayOfWeek(): number {
	return new Date().getDay(); // 0 = Sunday, 1 = Monday, etc.
}

export function getLeagueButtonState(): {
	label: string;
	action: "set-lineup" | "view-performance" | "view-results";
} {
	const day = getDayOfWeek();

	if (day === 1) {
		return { label: "Set Lineup", action: "set-lineup" };
	}
	if (day === 5) {
		return { label: "View Results", action: "view-results" };
	}
	return { label: "View Performance", action: "view-performance" };
}

export function getWinMessage(percentile: number): string {
	if (percentile >= 90) {
		return "You absolutely crushed it this week! 🔥";
	}
	if (percentile >= 70) {
		return "Solid picks! You're on fire! 🚀";
	}
	if (percentile >= 50) {
		return "Not bad at all! You beat the majority! 💪";
	}
	return "You tried! Better luck next week! 😅";
}

export function getLossMessage(percentile: number): string {
	if (percentile < 20) {
		return "Oof. Maybe let the algorithm pick next time? 😬";
	}
	if (percentile < 40) {
		return "The market was not your friend this week. Next! ⏭️";
	}
	return "Close call! You almost had it! 🎯";
}

// ── The live League (one competition with the apps' Simulate ranking) ─────────

/** For a player with no practice trade yet: not on the board, so no percentile. */
export function getUnrankedMessage(): string {
	return "Make your first practice trade to get on this week's board! 🏁";
}

/**
 * Orders fill in the regular US session only (no extended-hours fills). The
 * apps' failed sheet says the same (owner decision O3, 2026-11-16).
 */
export const MARKET_CLOSED_MESSAGE = "The market is closed. Orders open at 9:30 ET.";

/** Rounds, and turns -0 (a tiny loss that rounds away) into 0 so it never prints as "-0.0". */
function roundTo(value: number, decimals: number): number {
	const factor = 10 ** decimals;
	const rounded = Math.round(value * factor) / factor;
	return rounded === 0 ? 0 : rounded;
}

/** "4.20" / "-3.05": the results page's two-decimal return figures (the page adds the "+"). */
export function returnFixed2(pct: number): string {
	return roundTo(pct, 2).toFixed(2);
}

/** "+9.4%" / "-3.0%": a board row's return, one decimal with a sign (the apps' leaderboard format). */
export function formatBoardReturn(pct: number): string {
	const rounded = roundTo(pct, 1);
	return `${rounded >= 0 ? "+" : ""}${rounded.toFixed(1)}%`;
}

/** "$10,240.32" */
export function formatCash(dollars: number): string {
	return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(dollars);
}

/** Standing among the players: 100 for #1, 100 x (1 - (rank - 1) / playerCount); null when unranked. */
export function rankPercentile(rank: number | null, playerCount: number): number | null {
	if (rank === null || playerCount <= 0) return null;
	return Math.round(100 * (1 - (rank - 1) / playerCount));
}

export interface WeekResult {
	/** On the board: at least one practice trade. */
	ranked: boolean;
	userReturn: number;
	/** The S&P 500 (SPY) over the same trailing 7 days; null while unknown, never guessed. */
	marketReturn: number | null;
	percentile: number | null;
	isWin: boolean;
}

/**
 * This week's result from the live week board (the trailing 7 days). A win is
 * beating the market at the precision shown; while the market's figure is
 * unknown (no base close stored yet), finishing in the top half counts
 * instead. A player who is not on the board has no win and no percentile.
 */
export function weekResult(board: Pick<LeagueBoardResponse, "me" | "benchmark" | "playerCount">): WeekResult {
	const ranked = board.me.listed && board.me.rank !== null;
	const userReturn = board.me.returnPct;
	const marketReturn = board.benchmark.returnPct;
	const percentile = ranked ? rankPercentile(board.me.rank, board.playerCount) : null;
	const isWin = ranked && (marketReturn !== null
		? roundTo(userReturn, 2) > roundTo(marketReturn, 2)
		: (percentile ?? 0) >= 50);
	return { ranked, userReturn, marketReturn, percentile, isWin };
}

/** What a failed League call means for the player (the API's error codes). */
export function leagueErrorMessage(error: unknown): string {
	const e = (error ?? {}) as { status?: unknown; code?: unknown };
	const status = typeof e.status === "number" ? e.status : null;
	const code = typeof e.code === "string" ? e.code : null;
	// No HTTP status: the request never got an answer.
	if (status === null) return "Couldn't reach STAK. Check your connection.";
	switch (code) {
		case "market_closed":
			return MARKET_CLOSED_MESSAGE;
		case "quote_unavailable":
			return "Prices are refreshing. Your practice cash wasn't touched.";
		case "insufficient_cash":
			return "Not enough practice cash for that trade.";
		case "not_held":
			return "You don't hold that stock anymore.";
		case "insufficient_value":
			return "That's more than the position is worth.";
		case "order_limit":
			return "You've reached today's practice trade limit. Try again tomorrow.";
		case "invalid_symbol":
			return "That stock can't be traded in the League.";
		case "invalid_amount":
			return "That amount can't be traded. The smallest practice buy is $1.";
		case "email_not_verified":
			return "Verify your email to join the League.";
	}
	if (status === 401) return "Your session expired. Sign in again.";
	if (status === 429) return "Too many requests. Try again in a minute.";
	return "Something went wrong on our side. Try again.";
}

/**
 * Whether a failed order was refused before anything was written. Every 4xx is
 * (validation, a closed market, cash, limits), and so is a failure that carries
 * one of the API's own refusal codes (503 quote_unavailable). A 5xx without one
 * (500 internal, a 502 or 504 from the proxy) says nothing about the order, and
 * neither does no answer at all: it may have filled, so the next confirm goes
 * out under the same key and the server replays it instead of filling twice.
 */
export function orderWasRefused(error: unknown): boolean {
	const e = (error ?? {}) as { status?: unknown; code?: unknown };
	if (typeof e.status !== "number") return false;
	if (e.status >= 400 && e.status < 500) return true;
	return typeof e.code === "string" && e.code !== "internal";
}

/** A stock's key in the lineup: its ticker, trimmed and upper-cased (the server's symbol form). */
export function tickerKey(pick: Pick<LineupPick, "ticker">): string {
	return pick.ticker.trim().toUpperCase();
}

/**
 * The caller's move on the board since the last close, as the apps' You card
 * words it: "▲ 12 spots" (up, green), "▼ 3 spots" (down, the down red; owner
 * decision O4), "new this week" when they had no rank at the last close, and
 * nothing when they held their place.
 */
export function rankChangeText(change: number | null): { text: string; up: boolean } | null {
	if (change === null) return { text: "new this week", up: true };
	if (change === 0) return null;
	const spots = Math.abs(change);
	return { text: `${change > 0 ? "▲" : "▼"} ${spots} ${spots === 1 ? "spot" : "spots"}`, up: change > 0 };
}

/** "1.0152" / "10": shares to at most 4 decimals, as the apps show them. */
export function formatShares(shares: number): string {
	return shares.toLocaleString("en-US", { maximumFractionDigits: 4 });
}

/** Dollars typed into an order ("25", "$1,250.50", ".5"); null unless it is a number with at most 2 decimals. */
export function parseDollarAmount(text: string): number | null {
	const cleaned = text.replace(/[\s$,]/g, "");
	if (!/^(\d+(\.\d{0,2})?|\.\d{1,2})$/.test(cleaned)) return null;
	const value = Number(cleaned);
	return Number.isFinite(value) ? value : null;
}

const ENTER_AN_AMOUNT = "Enter a dollar amount, like 25 or 25.50.";

/** Why a buy amount can't be sent (the API's buy rules: $1 to $1,000,000, at most the cash); null when it can. */
export function buyAmountProblem(amount: number | null, cash: number): string | null {
	if (amount === null) return ENTER_AN_AMOUNT;
	if (amount < 1) return "The smallest practice buy is $1.";
	if (amount > 1_000_000) return "The largest practice buy is $1,000,000.";
	if (amount > cash) return "Not enough practice cash for that trade.";
	return null;
}

/** Why a sell amount can't be sent (at least a cent, at most the position's value); null when it can. */
export function sellAmountProblem(amount: number | null, positionValue: number): string | null {
	if (amount === null) return ENTER_AN_AMOUNT;
	if (amount < 0.01) return "Enter an amount above $0.";
	// The server sells everything for an amount within half a cent of the value.
	if (amount > positionValue + 0.005) return "That's more than the position is worth.";
	return null;
}

/**
 * The practice account after a fill, from the order's own answer (the account
 * and the position after it), so the page needs no extra GET (design 9.13).
 * Positions stay newest trade first; a sell that closed one drops it.
 */
export function applyOrderToMe(
	me: LeagueMeResponse | undefined,
	filled: LeagueOrderResponse,
): LeagueMeResponse | undefined {
	if (!me) return me;
	const others = me.positions.filter((position) => position.symbol !== filled.trade.symbol);
	return {
		...me,
		joined: true,
		account: filled.account,
		positions: filled.position ? [filled.position, ...others] : others,
		market: filled.market,
	};
}
