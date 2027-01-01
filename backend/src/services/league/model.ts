// In-memory shapes of the league documents (design.md section 4). Firestore stores
// times as Timestamps; these models carry epoch milliseconds so the pure logic
// (ledger, valuation, board) never touches the SDK. store.ts converts both ways.
import type { LeagueSession } from "./marketHours.js";

export type Period = "week" | "allTime";
export const PERIODS: Period[] = ["week", "allTime"];

export interface Counter {
	key: string;
	count: number;
}

/** Ranks the account held on a close board. */
export interface CloseMark {
	dayKey: string;
	rankWeek: number | null;
	rankAllTime: number | null;
}

export interface Pos {
	shares: number;
	costBasisCents: number;
	firstBoughtAtMs: number;
	lastTradeAtMs: number;
	/** SPY's price when the position opened, for vsMarketPct. */
	spyAtFirstBuy: number | null;
	/** The last real fill price of this symbol in this account (valuation fallback). */
	lastFillPrice: number | null;
}

export interface RealizedRec {
	tradeId: string;
	symbol: string;
	soldAtMs: number;
	shares: number;
	price: number;
	amountCents: number;
	realizedPnlCents: number;
	closedPosition: boolean;
}

export interface Account {
	uid: string;
	publicId: string;
	startingCashCents: number;
	cashCents: number;
	positions: Record<string, Pos>;
	tradeCount: number;
	firstTradeAtMs: number | null;
	lastTradeAtMs: number | null;
	ordersDay: Counter | null;
	nameChangesDay: Counter | null;
	photoChangesHour: Counter | null;
	/** Close value in cents per trading day (rolling, newest CLOSES_KEEP). */
	closes: Record<string, number>;
	lastClose: CloseMark | null;
	/** The close before lastClose: the "since" point while a close board is current. */
	prevClose: CloseMark | null;
	realized: RealizedRec[];
	hidden: boolean;
	photoHidden: boolean;
	nameOverride: string | null;
	photoId: string | null;
	version: number;
	createdAtMs: number;
	updatedAtMs: number;
}

export type QuoteSource = "finnhub" | "yahoo_ext";

export interface TradeRec {
	id: string;
	side: "buy" | "sell";
	symbol: string;
	shares: number;
	price: number;
	amountCents: number;
	realizedPnlCents: number | null;
	cashAfterCents: number;
	closedPosition: boolean;
	filledAtMs: number;
	quote: { source: QuoteSource; session: LeagueSession; atMs: number };
}

export type BoardPhoto = { own: string } | { url: string };

export interface BoardRow {
	rank: number;
	/** Server-side only: never sent to clients. */
	uid: string;
	publicId: string;
	name: string;
	initial: string;
	photo: BoardPhoto | null;
	returnPct: number;
	picks: number;
	firstTradeAtMs: number;
}

export type RankInput = Omit<BoardRow, "rank">;

export interface Board {
	period: Period;
	kind: "intraday" | "close";
	dayKey: string;
	asOfMs: number;
	computedAtMs: number;
	nextUpdateAtMs: number | null;
	playerCount: number;
	benchmarkPct: number | null;
	stale: boolean;
	version: number;
	lastCloseDay: string | null;
	rows: BoardRow[];
}

export interface PricePoint {
	price: number;
	atMs: number;
	source: "finnhub" | "yahoo_ext" | "last_fill";
	changePct: number | null;
}

export interface Market {
	session: LeagueSession;
	tradable: boolean;
	nextOpen: string | null;
}

export interface AuthProfile {
	displayName: string | null;
	photoURL: string | null;
}
