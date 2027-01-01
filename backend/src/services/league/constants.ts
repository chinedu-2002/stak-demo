// League constants and number helpers. Money is stored as integer cents, shares as
// numbers rounded to 8 decimals; the JSON contract sends dollars (<= 2 decimals),
// percent units (<= 4 decimals) and shares (<= 8 decimals) -- design.md sections 4 and 9.0.

export const START_CASH_CENTS = 1_000_000; // $10,000, the same fixed start for everyone
export const BUY_MIN_CENTS = 100; // $1.00
export const SELL_MIN_CENTS = 1; // $0.01
export const ORDER_MAX_CENTS = 100_000_000; // $1,000,000

export const DAILY_ORDER_CAP = 200; // per ET day, per player (Firestore counter)
export const NAME_CHANGES_PER_DAY = 10;
export const PHOTO_CHANGES_PER_HOUR = 6;

export const FILL_QUOTE_MAX_AGE_MS = 15_000; // a fill needs a quote fetched in the last 15 s
export const VALUE_QUOTE_MAX_AGE_MS = 60_000; // valuations use quotes up to 60 s old
export const TRADE_TIME_MAX_AGE_MS = 10 * 60_000; // in the regular session the last trade must be < 10 min old
export const QUOTE_RETRY_AFTER_SEC = 30;

export const SHARE_DUST = 1e-8; // fewer shares than this closes the position
export const REALIZED_KEEP = 20; // the account keeps its 20 latest sells
export const CLOSES_KEEP = 10; // rolling trading-day close values per account

export const BOARD_PAGE_SIZE = 500;
export const BOARD_RECHECK_MS = 30_000; // an instance re-reads the board root at most every 30 s
export const STALE_BOARD_MS = 20 * 60_000; // a read during the session refreshes a board older than this
export const FRESH_BOARD_MS = 10 * 60_000; // "auto" skips an intraday run when the board is younger
export const LEASE_MS = 5 * 60_000;

export const BENCHMARK = "SPY";

export const COLLECTIONS = {
	accounts: "leagueAccounts",
	boards: "leagueBoards",
	photos: "leaguePhotos",
	prices: "leaguePrices",
	symbolCloses: "leagueSymbolCloses",
	meta: "leagueMeta",
} as const;

export const round2 = (x: number): number => Math.round(x * 100) / 100;
export const round4 = (x: number): number => Math.round(x * 1e4) / 1e4;
export const round8 = (x: number): number => Math.round(x * 1e8) / 1e8;
/** Integer cents -> dollars (exact for integer input). */
export const dollars = (cents: number): number => Math.round(cents) / 100;

export const iso = (ms: number): string => new Date(ms).toISOString();

/** Runs `fn` over `items` with at most `limit` calls in flight; keeps the input order. */
export async function mapLimit<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
	const out = new Array<R>(items.length);
	let next = 0;
	const worker = async (): Promise<void> => {
		while (next < items.length) {
			const i = next++;
			out[i] = await fn(items[i]);
		}
	};
	await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
	return out;
}
