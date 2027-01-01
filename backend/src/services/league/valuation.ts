// Valuation and returns (design.md 6.1) plus the JSON views of accounts, positions,
// trades and sells (contract 9.1). Pure: prices come in as a map of real prices.
import { START_CASH_CENTS, dollars, iso, round2, round4, round8 } from "./constants.js";
import { catalogName } from "./ledger.js";
import { etDayKey } from "./marketHours.js";
import type { Account, Pos, PricePoint, RealizedRec, TradeRec } from "./model.js";

export interface Valuation {
	cashCents: number;
	positionsValueCents: number;
	valueCents: number;
}

export interface WeekBase {
	baseCents: number;
	/** The day whose close is the base; null = the $10,000 start ("since joining"). */
	baseDay: string | null;
}

export interface RankInfo {
	week: number | null;
	allTime: number | null;
	weekChange: number | null;
	allTimeChange: number | null;
	provisional: boolean;
}

/** The position's average fill price (cost basis / shares). */
export function avgPrice(pos: Pos): number {
	return pos.shares > 0 ? pos.costBasisCents / 100 / pos.shares : 0;
}

/**
 * The price a position is valued at: the live/stored real price when there is one,
 * else this account's last real fill price for it (never an invented price).
 */
export function priceOf(symbol: string, pos: Pos, prices: Map<string, PricePoint>): PricePoint {
	const known = prices.get(symbol);
	if (known) return known;
	return { price: pos.lastFillPrice ?? avgPrice(pos), atMs: pos.lastTradeAtMs, source: "last_fill", changePct: null };
}

export function positionValueCents(pos: Pos, price: number): number {
	return Math.round(pos.shares * price * 100);
}

export function valueAccount(account: Account, prices: Map<string, PricePoint>): Valuation {
	let positionsValueCents = 0;
	for (const [symbol, pos] of Object.entries(account.positions)) {
		positionsValueCents += positionValueCents(pos, priceOf(symbol, pos, prices).price);
	}
	return { cashCents: account.cashCents, positionsValueCents, valueCents: account.cashCents + positionsValueCents };
}

/** Percent return of `valueCents` over `baseCents` (9.4321 = +9.4321 %). */
export function returnPct(valueCents: number, baseCents: number): number {
	return baseCents > 0 ? (valueCents / baseCents - 1) * 100 : 0;
}

/**
 * Trailing-7-day base: the account's close value on `baseDay`, or the $10,000 start
 * when it has none (it joined later, so its week is "since joining"). When the base
 * day's close was never recorded (the close job missed that day) but the account has
 * an earlier close, it was already playing then: its latest earlier close is the base,
 * so a missed snapshot never turns its week into its all-time return.
 */
export function weekBase(account: Pick<Account, "closes" | "startingCashCents"> | null, baseDay: string): WeekBase {
	const closes = account?.closes ?? {};
	const close = closes[baseDay];
	if (typeof close === "number" && close > 0) return { baseCents: close, baseDay };
	let earlier: string | null = null;
	for (const [day, cents] of Object.entries(closes)) {
		if (day < baseDay && typeof cents === "number" && cents > 0 && (earlier === null || day > earlier)) earlier = day;
	}
	if (earlier !== null) return { baseCents: closes[earlier], baseDay: earlier };
	return { baseCents: account?.startingCashCents ?? START_CASH_CENTS, baseDay: null };
}

export const NO_RANK: RankInfo = { week: null, allTime: null, weekChange: null, allTimeChange: null, provisional: false };

/** AccountSummary (9.1). Pass `account` null (or one with no trades) for the pre-trade summary. */
export function summaryJson(account: Account | null, valuation: Valuation | null, base: WeekBase, rank: RankInfo) {
	const startCents = account?.startingCashCents ?? START_CASH_CENTS;
	if (!account || account.tradeCount === 0 || !valuation) {
		return {
			startingCash: dollars(startCents),
			cash: dollars(startCents),
			positionsValue: 0,
			value: dollars(startCents),
			allTime: { change: 0, pct: 0 },
			week: { change: 0, pct: 0, baseValue: dollars(startCents), baseDay: null },
			rank: { ...NO_RANK },
			picks: 0,
			tradeCount: 0,
			firstTradeAt: null,
		};
	}
	return {
		startingCash: dollars(startCents),
		cash: dollars(valuation.cashCents),
		positionsValue: dollars(valuation.positionsValueCents),
		value: dollars(valuation.valueCents),
		allTime: { change: dollars(valuation.valueCents - startCents), pct: round4(returnPct(valuation.valueCents, startCents)) },
		week: {
			change: dollars(valuation.valueCents - base.baseCents),
			pct: round4(returnPct(valuation.valueCents, base.baseCents)),
			baseValue: dollars(base.baseCents),
			baseDay: base.baseDay,
		},
		rank,
		picks: Object.keys(account.positions).length,
		tradeCount: account.tradeCount,
		firstTradeAt: account.firstTradeAtMs == null ? null : iso(account.firstTradeAtMs),
	};
}

export interface PositionContext {
	/** The trailing week's base day (weekBaseDay(now)). */
	baseDay: string;
	/** Closes of held symbols on baseDay (leagueSymbolCloses), when known. */
	baseCloses: Record<string, number> | null;
	/** SPY now, for vsMarketPct. */
	spyNow: number | null;
}

/** Position (9.1) valued at `price`. */
export function positionJson(symbol: string, pos: Pos, price: PricePoint, ctx: PositionContext) {
	const valueCents = positionValueCents(pos, price.price);
	const gainCents = valueCents - pos.costBasisCents;
	const gainPct = pos.costBasisCents > 0 ? (gainCents / pos.costBasisCents) * 100 : 0;
	const avg = avgPrice(pos);
	// Opened after the base day: its week started at its own fills.
	const openedAfterBase = etDayKey(new Date(pos.firstBoughtAtMs)) > ctx.baseDay;
	const basePrice = openedAfterBase ? avg : (ctx.baseCloses?.[symbol] ?? null);
	const spyMovePct = pos.spyAtFirstBuy && ctx.spyNow ? (ctx.spyNow / pos.spyAtFirstBuy - 1) * 100 : null;
	return {
		symbol,
		name: catalogName(symbol),
		shares: round8(pos.shares),
		avgPrice: round2(avg),
		costBasis: dollars(pos.costBasisCents),
		price: round2(price.price),
		priceAt: iso(price.atMs),
		priceSource: price.source,
		value: dollars(valueCents),
		gain: dollars(gainCents),
		gainPct: round4(gainPct),
		dayChangePct: price.changePct == null ? null : round4(price.changePct),
		weekChange: basePrice == null ? null : round2(pos.shares * (price.price - basePrice)),
		vsMarketPct: spyMovePct == null ? null : round4(gainPct - spyMovePct),
		firstBoughtAt: iso(pos.firstBoughtAtMs),
		lastTradeAt: iso(pos.lastTradeAtMs),
	};
}

/** Trade (9.1). */
export function tradeJson(t: TradeRec) {
	return {
		id: t.id,
		side: t.side,
		symbol: t.symbol,
		shares: round8(t.shares),
		price: round2(t.price),
		amount: dollars(t.amountCents),
		realizedPnl: t.realizedPnlCents == null ? null : dollars(t.realizedPnlCents),
		cashAfter: dollars(t.cashAfterCents),
		closedPosition: t.closedPosition,
		filledAt: iso(t.filledAtMs),
		quote: { source: t.quote.source, session: t.quote.session, at: iso(t.quote.atMs) },
	};
}

/** Realized (9.1): one of the 20 latest sells. */
export function realizedJson(r: RealizedRec) {
	return {
		tradeId: r.tradeId,
		symbol: r.symbol,
		soldAt: iso(r.soldAtMs),
		shares: round8(r.shares),
		price: round2(r.price),
		amount: dollars(r.amountCents),
		realizedPnl: dollars(r.realizedPnlCents),
		closedPosition: r.closedPosition,
	};
}
