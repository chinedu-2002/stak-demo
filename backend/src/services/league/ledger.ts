// The paper ledger (design.md section 5): order validation and the cash/position
// maths of one fill. Pure functions -- the price comes from the server's quote, the
// caller runs them inside a Firestore transaction and writes what they return.
import { brands } from "@stak/shared/brands";
import { LeagueError, invalidRequest } from "./errors.js";
import {
	BUY_MIN_CENTS, DAILY_ORDER_CAP, ORDER_MAX_CENTS, REALIZED_KEEP, SELL_MIN_CENTS, SHARE_DUST,
	START_CASH_CENTS, dollars, round2, round8,
} from "./constants.js";
import type { LeagueSession } from "./marketHours.js";
import type { Account, Counter, QuoteSource, TradeRec } from "./model.js";

const CATALOG = new Map<string, string>(brands.map((b) => [b.ticker.toUpperCase(), b.name]));

export function isCatalogSymbol(symbol: string): boolean {
	return CATALOG.has(symbol);
}

export function catalogName(symbol: string): string {
	return CATALOG.get(symbol) ?? symbol;
}

// 8-64 characters of A-Z, a-z, 0-9, _ and - (contract 9.4). The id is the trade's Firestore
// doc id, and Firestore refuses ids of the form __x__: those are a bad request, not a 500.
export const ORDER_ID_RE = /^(?!__.*__$)[A-Za-z0-9_-]{8,64}$/;

export interface OrderRequest {
	clientOrderId: string;
	side: "buy" | "sell";
	symbol: string;
	/** buy: dollars to spend; sell by amount: dollars of position value. Null for a sell by portion. */
	amountCents: number | null;
	/** sell by portion only: 0 < portion <= 1 (1 = All, 0.5 = Half). */
	portion: number | null;
}

export interface Fill {
	price: number;
	atMs: number;
	source: QuoteSource;
	session: LeagueSession;
}

export interface OrderContext {
	nowMs: number;
	/** ET day key of now, for the daily order cap. */
	dayKey: string;
	/** ISO time the daily cap resets (next ET midnight). */
	resetsAt: string;
	/** SPY now, stored on a newly opened position for vsMarketPct. */
	spyPrice: number | null;
}

const present = (v: unknown): boolean => v !== undefined && v !== null;

/** Integer cents of a JSON number with at most 2 decimals, else null. */
function centsOf(v: number): number | null {
	if (!Number.isFinite(v)) return null;
	const cents = Math.round(v * 100);
	if (Math.abs(v * 100 - cents) > 1e-6) return null;
	return cents;
}

/** Validates a POST /api/league/orders body (contract 9.4). Throws LeagueError 400. */
export function parseOrder(body: unknown): OrderRequest {
	if (!body || typeof body !== "object" || Array.isArray(body)) throw invalidRequest("body", "Body must be a JSON object");
	const b = body as Record<string, unknown>;
	const clientOrderId = b.clientOrderId;
	if (typeof clientOrderId !== "string" || !ORDER_ID_RE.test(clientOrderId)) {
		throw invalidRequest("clientOrderId", "clientOrderId must be 8-64 characters of A-Z, a-z, 0-9, _ or -");
	}
	if (b.side !== "buy" && b.side !== "sell") throw invalidRequest("side", 'side must be "buy" or "sell"');
	if (typeof b.symbol !== "string" || !b.symbol.trim()) throw invalidRequest("symbol", "symbol is required");
	const symbol = b.symbol.trim().toUpperCase();
	if (!isCatalogSymbol(symbol)) throw new LeagueError(400, "invalid_symbol", `${symbol} is not in the catalog`);

	if (b.side === "buy") {
		if (present(b.portion)) throw invalidRequest("portion", "A buy takes amount, not portion");
		if (typeof b.amount !== "number") throw invalidRequest("amount", "amount must be a number");
		const cents = centsOf(b.amount);
		if (cents === null || cents < BUY_MIN_CENTS || cents > ORDER_MAX_CENTS) {
			throw new LeagueError(400, "invalid_amount", "Buy amounts are $1.00 to $1,000,000 with at most 2 decimals", {
				min: BUY_MIN_CENTS / 100,
				max: ORDER_MAX_CENTS / 100,
			});
		}
		return { clientOrderId, side: "buy", symbol, amountCents: cents, portion: null };
	}

	const hasPortion = present(b.portion);
	const hasAmount = present(b.amount);
	if (hasPortion && hasAmount) throw new LeagueError(400, "invalid_portion", "Send portion or amount, not both");
	if (!hasPortion && !hasAmount) throw invalidRequest("portion", "A sell needs portion or amount");
	if (hasPortion) {
		const p = b.portion;
		if (typeof p !== "number" || !Number.isFinite(p) || p <= 0 || p > 1) {
			throw new LeagueError(400, "invalid_portion", "portion must be above 0 and at most 1");
		}
		return { clientOrderId, side: "sell", symbol, amountCents: null, portion: p };
	}
	if (typeof b.amount !== "number") throw invalidRequest("amount", "amount must be a number");
	const cents = centsOf(b.amount);
	if (cents === null || cents < SELL_MIN_CENTS || cents > ORDER_MAX_CENTS) {
		throw new LeagueError(400, "invalid_amount", "Sell amounts are $0.01 to $1,000,000 with at most 2 decimals", {
			min: SELL_MIN_CENTS / 100,
			max: ORDER_MAX_CENTS / 100,
		});
	}
	return { clientOrderId, side: "sell", symbol, amountCents: cents, portion: null };
}

/** A fresh $10,000 account (created by the first order or the first profile write). */
export function newAccount(uid: string, publicId: string, nowMs: number): Account {
	return {
		uid,
		publicId,
		startingCashCents: START_CASH_CENTS,
		cashCents: START_CASH_CENTS,
		positions: {},
		tradeCount: 0,
		firstTradeAtMs: null,
		lastTradeAtMs: null,
		ordersDay: null,
		nameChangesDay: null,
		photoChangesHour: null,
		closes: {},
		lastClose: null,
		prevClose: null,
		realized: [],
		hidden: false,
		photoHidden: false,
		nameOverride: null,
		photoId: null,
		version: 0,
		createdAtMs: nowMs,
		updatedAtMs: nowMs,
	};
}

export function cloneAccount(a: Account): Account {
	const positions: Account["positions"] = {};
	for (const [symbol, pos] of Object.entries(a.positions)) positions[symbol] = { ...pos };
	return {
		...a,
		positions,
		closes: { ...a.closes },
		realized: a.realized.map((r) => ({ ...r })),
		ordersDay: a.ordersDay && { ...a.ordersDay },
		nameChangesDay: a.nameChangesDay && { ...a.nameChangesDay },
		photoChangesHour: a.photoChangesHour && { ...a.photoChangesHour },
		lastClose: a.lastClose && { ...a.lastClose },
		prevClose: a.prevClose && { ...a.prevClose },
	};
}

/** The counter after one more use under `key`, or null when `limit` is already reached. */
export function bumpCounter(counter: Counter | null, key: string, limit: number): Counter | null {
	const used = counter && counter.key === key ? counter.count : 0;
	if (used >= limit) return null;
	return { key, count: used + 1 };
}

/**
 * Applies one order at the fill price. Throws LeagueError for every refusal
 * (nothing is written then): 429 order_limit, 409 insufficient_cash / not_held /
 * insufficient_value, 400 invalid_amount / invalid_portion when the order rounds to no shares.
 */
export function applyOrder(account: Account, order: OrderRequest, fill: Fill, ctx: OrderContext): { account: Account; trade: TradeRec } {
	const ordersDay = bumpCounter(account.ordersDay, ctx.dayKey, DAILY_ORDER_CAP);
	if (!ordersDay) {
		throw new LeagueError(429, "order_limit", "Daily order limit reached", { limit: DAILY_ORDER_CAP, resetsAt: ctx.resetsAt });
	}
	if (!(fill.price > 0) || !Number.isFinite(fill.price)) throw new Error("applyOrder needs a positive fill price");

	const next = cloneAccount(account);
	const symbol = order.symbol;
	const pos = next.positions[symbol];
	const quote = { source: fill.source, session: fill.session, atMs: fill.atMs };
	let trade: TradeRec;

	if (order.side === "buy") {
		const amountCents = order.amountCents ?? 0;
		if (amountCents > next.cashCents) {
			throw new LeagueError(409, "insufficient_cash", "Not enough paper cash", { cash: dollars(next.cashCents) });
		}
		const shares = round8(amountCents / 100 / fill.price);
		if (!(shares > 0)) {
			throw new LeagueError(400, "invalid_amount", "That amount buys no shares at this price", { min: BUY_MIN_CENTS / 100, max: ORDER_MAX_CENTS / 100 });
		}
		next.cashCents -= amountCents;
		if (pos) {
			pos.shares = round8(pos.shares + shares);
			pos.costBasisCents += amountCents;
			pos.lastTradeAtMs = ctx.nowMs;
			pos.lastFillPrice = fill.price;
		} else {
			next.positions[symbol] = {
				shares,
				costBasisCents: amountCents,
				firstBoughtAtMs: ctx.nowMs,
				lastTradeAtMs: ctx.nowMs,
				spyAtFirstBuy: ctx.spyPrice,
				lastFillPrice: fill.price,
			};
		}
		trade = {
			id: order.clientOrderId, side: "buy", symbol, shares, price: fill.price, amountCents,
			realizedPnlCents: null, cashAfterCents: next.cashCents, closedPosition: false, filledAtMs: ctx.nowMs, quote,
		};
	} else {
		if (!pos || !(pos.shares > 0)) throw new LeagueError(409, "not_held", `No ${symbol} position to sell`);
		const value = pos.shares * fill.price;
		let sharesSold: number;
		let all: boolean;
		if (order.portion !== null) {
			all = order.portion >= 1;
			sharesSold = all ? pos.shares : round8(pos.shares * order.portion);
		} else {
			const amount = (order.amountCents ?? 0) / 100;
			if (amount > value + 0.005) {
				throw new LeagueError(409, "insufficient_value", "That amount is above the position value", { positionValue: round2(value) });
			}
			all = amount >= value - 0.005; // within half a cent of the value sells everything
			sharesSold = all ? pos.shares : Math.min(pos.shares, round8(amount / fill.price));
		}
		if (!all && pos.shares - sharesSold < SHARE_DUST) {
			all = true;
			sharesSold = pos.shares;
		}
		if (!(sharesSold > 0)) {
			if (order.portion !== null) throw new LeagueError(400, "invalid_portion", "That portion sells no shares");
			throw new LeagueError(400, "invalid_amount", "That amount sells no shares at this price", { min: SELL_MIN_CENTS / 100, max: ORDER_MAX_CENTS / 100 });
		}
		const proceedsCents = Math.round(sharesSold * fill.price * 100);
		const costPortionCents = all ? pos.costBasisCents : Math.round((pos.costBasisCents * sharesSold) / pos.shares);
		const realizedPnlCents = proceedsCents - costPortionCents;
		next.cashCents += proceedsCents;
		if (all) {
			delete next.positions[symbol];
		} else {
			pos.shares = round8(pos.shares - sharesSold);
			pos.costBasisCents -= costPortionCents;
			pos.lastTradeAtMs = ctx.nowMs;
			pos.lastFillPrice = fill.price;
		}
		trade = {
			id: order.clientOrderId, side: "sell", symbol, shares: sharesSold, price: fill.price, amountCents: proceedsCents,
			realizedPnlCents, cashAfterCents: next.cashCents, closedPosition: all, filledAtMs: ctx.nowMs, quote,
		};
		next.realized = [
			{
				tradeId: order.clientOrderId, symbol, soldAtMs: ctx.nowMs, shares: sharesSold, price: fill.price,
				amountCents: proceedsCents, realizedPnlCents, closedPosition: all,
			},
			...next.realized,
		].slice(0, REALIZED_KEEP);
	}

	next.tradeCount += 1;
	next.firstTradeAtMs = next.firstTradeAtMs ?? ctx.nowMs;
	next.lastTradeAtMs = ctx.nowMs;
	next.ordersDay = ordersDay;
	next.version += 1;
	next.updatedAtMs = ctx.nowMs;
	return { account: next, trade };
}
