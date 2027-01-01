/**
 * The figures behind the performance card's range tabs (Figma 2:4804: 1D · 1W · 1M · 3M · YTD · 1Y).
 *
 * Sources, in the order the card uses them (nothing here is invented):
 * - 1D: today's quotes (useCollections: the equal-weight average change across the saves, the best and the
 *   worst mover); its line is the STAK API's intraday series when the API answers and the quotes behind the
 *   figures are live ones (the signed-out demo prices its frame tickers from the demo table, which has no
 *   intraday history, so a live line would contradict its figures: the 1D line is left out there).
 * - 1W · 1M · 3M · YTD · 1Y: the STAK API's price series (`/api/stock/:symbol/chart?range=`), one per saved
 *   ticker: each ticker's move from the range's first close to its last, their equal-weight average, the best
 *   and worst ticker, and the equal-weight index as the line.
 * - Without the API (offline, or the demo without a backend) those five ranges have no source: the card says
 *   so with an em dash instead of a number. The untouched demo persona's 3M tab is the frame itself
 *   (SHOWCASE.performance and Figma's own chart line) and never reaches this module.
 */
import { useQueries } from "@tanstack/react-query";
import { useApiHealthState } from "@/app/live/quotes";
import { type ChartRange, getStockChart, type StockChartPoint } from "@/lib/api";
import type { Range } from "./data";

export type Mover = { ticker: string; changePercent: number };

export type RangeFigures = {
	/** "ready": the figures exist; "loading": waiting for the API; "none": nothing serves this range */
	status: "ready" | "loading" | "none";
	/** equal-weight % change across the saves over the range */
	value: number | null;
	/** how many saves the figure covers */
	count: number;
	best: Mover | null;
	worst: Mover | null;
	/** the saves' equal-weight index over the range, oldest first (first point = 100); null without a price series */
	series: number[] | null;
};

/** Today's figures, from the quotes (live/collections); `live`: every quote behind them is a live one. */
export type TodayFigures = { avgChange: number | null; best: Mover | null; worst: Mover | null; count: number; live: boolean };

export const API_RANGE: Record<Range, ChartRange> = { "1D": "1d", "1W": "1w", "1M": "1m", "3M": "3m", YTD: "ytd", "1Y": "1y" };

/** The most points a line needs: the frame's own line has 45 vertices over 547px. */
export const MAX_POINTS = 200;

const usable = (prices: readonly StockChartPoint[]) =>
	prices.filter((p) => typeof p.close === "number" && Number.isFinite(p.close) && p.close > 0 && !Number.isNaN(Date.parse(p.ts)));

/** % change from the first to the last close of a series; null without two usable points. */
export function seriesReturn(prices: readonly StockChartPoint[]): number | null {
	const ok = usable(prices);
	if (ok.length < 2) return null;
	const sorted = [...ok].sort((a, b) => Date.parse(a.ts) - Date.parse(b.ts));
	return (sorted[sorted.length - 1]!.close / sorted[0]!.close - 1) * 100;
}

/**
 * The equal-weight index of several price series (first point = 100), on the timeline of the series with the
 * most points: at each of its times every ticker contributes its close at or just before that time (half a
 * step of slack, for feeds a few seconds apart), normalised to its own first close, and the average is taken.
 */
export function equalWeightIndex(seriesList: readonly (readonly StockChartPoint[])[]): number[] | null {
	const lists = seriesList
		.map((s) => [...usable(s)].map((p) => ({ t: Date.parse(p.ts), close: p.close })).sort((a, b) => a.t - b.t))
		.filter((s) => s.length >= 2);
	if (lists.length === 0) return null;
	const anchor = lists.reduce((a, b) => (b.length > a.length ? b : a));
	let step = Number.POSITIVE_INFINITY;
	for (let i = 1; i < anchor.length; i++) step = Math.min(step, anchor[i]!.t - anchor[i - 1]!.t || step);
	const slack = Number.isFinite(step) ? step / 2 : 0;
	const cursor = lists.map(() => 0);
	const last = lists.map(() => 1);
	const out: number[] = [];
	for (const { t } of anchor) {
		let sum = 0;
		lists.forEach((s, i) => {
			while (cursor[i]! < s.length && s[cursor[i]!]!.t <= t + slack) {
				last[i] = s[cursor[i]!]!.close / s[0]!.close;
				cursor[i]!++;
			}
			sum += last[i]!;
		});
		out.push((sum / lists.length) * 100);
	}
	return out.length >= 2 ? out : null;
}

/** At most `max` points, evenly picked, always keeping the first and the last. */
export function downsample(values: readonly number[], max = MAX_POINTS): number[] {
	if (values.length <= max) return [...values];
	const out: number[] = [];
	for (let i = 0; i < max; i++) out.push(values[Math.round((i * (values.length - 1)) / (max - 1))]!);
	return out;
}

/** Best and worst of a list of moves. */
export function extremes(moves: readonly Mover[]): { best: Mover | null; worst: Mover | null } {
	if (moves.length === 0) return { best: null, worst: null };
	const sorted = [...moves].sort((a, b) => b.changePercent - a.changePercent);
	return { best: sorted[0]!, worst: sorted[sorted.length - 1]! };
}

/** The figures of one range from the per-ticker series (tickers without a usable series are left out). */
export function figuresFromSeries(byTicker: readonly { ticker: string; prices: readonly StockChartPoint[] }[]): RangeFigures {
	const moves: Mover[] = [];
	for (const { ticker, prices } of byTicker) {
		const r = seriesReturn(prices);
		if (r !== null) moves.push({ ticker, changePercent: r });
	}
	if (moves.length === 0) return { status: "none", value: null, count: 0, best: null, worst: null, series: null };
	const value = moves.reduce((s, m) => s + m.changePercent, 0) / moves.length;
	const index = equalWeightIndex(byTicker.filter((b) => moves.some((m) => m.ticker === b.ticker)).map((b) => b.prices));
	return { status: "ready", value, count: moves.length, ...extremes(moves), series: index ? downsample(index) : null };
}

const timeout = <T>(p: Promise<T>, ms: number) =>
	Promise.race([p, new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms))]);

/**
 * The card's figures for one range. `skip` is the untouched demo persona on its authored tab (no fetch).
 * Charts are fetched only for the selected range, once per ticker, and kept for five minutes.
 */
export function useRangeFigures(range: Range, tickers: readonly string[], today: TodayFigures, skip: boolean): RangeFigures {
	const health = useApiHealthState();
	const api = API_RANGE[range];
	// 1D asks the API only for the line, and only when the line can agree with the figures (live quotes)
	const enabled = health.healthy && !skip && tickers.length > 0 && (range !== "1D" || today.live);
	const results = useQueries({
		queries: tickers.map((ticker) => ({
			queryKey: ["mystak-chart", ticker, api],
			queryFn: () => timeout(getStockChart(ticker, api), 8000),
			enabled,
			staleTime: 5 * 60_000,
			gcTime: 30 * 60_000,
			retry: 0,
		})),
	});

	const fetching = enabled && results.some((q) => q.isLoading);
	const fromApi = enabled && !fetching ? figuresFromSeries(results.flatMap((q, i) => (q.data?.prices ? [{ ticker: tickers[i]!, prices: q.data.prices }] : []))) : null;

	if (range === "1D") {
		// the figures are today's quotes; the line is the intraday series when the API has one for live quotes
		const ready = today.avgChange !== null;
		return {
			status: ready ? "ready" : fetching || !health.settled ? "loading" : "none",
			value: today.avgChange,
			count: today.count,
			best: today.best,
			worst: today.worst,
			series: today.live ? (fromApi?.series ?? null) : null,
		};
	}
	if (!health.settled || fetching) return { status: "loading", value: null, count: tickers.length, best: null, worst: null, series: null };
	if (!fromApi || fromApi.status === "none") return { status: "none", value: null, count: tickers.length, best: null, worst: null, series: null };
	return fromApi;
}
