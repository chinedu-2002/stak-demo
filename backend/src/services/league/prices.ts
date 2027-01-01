// Real prices for League valuations and the tradable-session gate.
import { getQuote, getUsMarketStatus } from "../finnhubService.js";
import { VALUE_QUOTE_MAX_AGE_MS, mapLimit } from "./constants.js";
import { marketSession, nextRegularOpen, type LeagueSession } from "./marketHours.js";
import type { Market, PricePoint } from "./model.js";
import { readLastPrices } from "./store.js";

export interface PriceBook {
	prices: Map<string, PricePoint>;
	/** Oldest fetch time of the live quotes used (the valuation's asOf); null when none was used. */
	oldestQuoteAt: number | null;
}

/**
 * Prices `symbols` from live quotes (<= 60 s old); a symbol with no live quote keeps
 * its last real price from leaguePrices. Symbols with neither are left out (callers
 * then fall back to the account's own last fill, see valuation.priceOf).
 */
export async function priceBook(symbols: string[], overrides?: Map<string, PricePoint>): Promise<PriceBook> {
	const prices = new Map<string, PricePoint>(overrides ?? []);
	const need = [...new Set(symbols)].filter((s) => !prices.has(s));
	const quotes = await mapLimit(need, 5, (s) => getQuote(s, { maxAgeMs: VALUE_QUOTE_MAX_AGE_MS }));
	let oldestQuoteAt: number | null = null;
	const missing: string[] = [];
	need.forEach((symbol, i) => {
		const q = quotes[i];
		if (!q) {
			missing.push(symbol);
			return;
		}
		prices.set(symbol, { price: q.price, atMs: q.tradeTime ?? q.fetchedAt, source: "finnhub", changePct: q.changePct });
		oldestQuoteAt = oldestQuoteAt === null ? q.fetchedAt : Math.min(oldestQuoteAt, q.fetchedAt);
	});
	if (missing.length > 0) {
		for (const [symbol, stored] of await readLastPrices(missing)) {
			prices.set(symbol, { price: stored.price, atMs: stored.atMs, source: "finnhub", changePct: null });
		}
	}
	return { prices, oldestQuoteAt };
}

/**
 * The market as the League sees it. Tradable = the regular session only (the
 * recommended default of decision O3). The calendar decides first; inside its regular
 * hours Finnhub's live status can still say closed (half day, unscheduled closure).
 */
export async function marketNow(now: Date): Promise<Market> {
	let session: LeagueSession = marketSession(now);
	if (session === "regular") {
		const status = await getUsMarketStatus();
		if (status) {
			const regular = status.session !== null ? status.session === "regular" : status.isOpen;
			if (!regular) session = status.session ?? "closed";
		}
	}
	const tradable = session === "regular";
	return { session, tradable, nextOpen: tradable ? null : nextRegularOpen(now).toISOString() };
}
