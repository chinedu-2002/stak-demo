import { useQueries } from "@tanstack/react-query";
import { useMemo } from "react";
import { normalizeTicker, type PositionRow, type SoldEntry, useApiHealth } from "@/app/live";
import { type ChartRange, getStockChart } from "@/lib/api";

/** The range buttons of the "Mini chart" (2:650), in Figma's order; 1M is the frames' selected range. */
export const RANGES = ["1D", "1W", "1M", "1Y"] as const;
export type Range = (typeof RANGES)[number];
export const DEFAULT_RANGE: Range = "1M";

const API_RANGE: Record<Range, ChartRange> = { "1D": "1d", "1W": "1w", "1M": "1m", "1Y": "1y" };
const DAY = 86_400_000;

/** Where each range starts: the API's own windows (today from midnight, 7, 35 and 365 days back). */
function rangeStart(range: Range, now: number): number {
	if (range === "1D") {
		const d = new Date(now);
		d.setHours(0, 0, 0, 0);
		return d.getTime();
	}
	return now - (range === "1W" ? 7 : range === "1M" ? 35 : 365) * DAY;
}

/**
 * The portfolio line for a range:
 * - `off`: nothing to ask (the API is unreachable, or the caller draws the frame's own line);
 * - `loading`: the price history is on its way;
 * - `none`: the API had no history for one of the companies, so there is no honest line to draw;
 * - `ok`: `values` is the account's value at each point of the range.
 */
export type PortfolioHistory = { status: "off" | "loading" | "none" | "ok"; values: number[] };

type Point = { t: number; close: number };

const timeout = (ms: number) => new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));

/** The last close at or before `t` (the first close for a moment before the series starts). */
function closeAt(series: Point[], t: number): number {
	let lo = 0;
	let hi = series.length - 1;
	if (t <= series[0]!.t) return series[0]!.close;
	while (lo < hi) {
		const mid = (lo + hi + 1) >> 1;
		if (series[mid]!.t <= t) lo = mid;
		else hi = mid - 1;
	}
	return series[lo]!.close;
}

/**
 * The account's value over the range, from the STAK API's price history (`/api/stock/:symbol/chart`) of every
 * company it held during the range. At each moment: today's cash, plus every open position at that moment's close
 * (or, before it was bought, the cash its stake still was), plus every sale of the range at its close until the sale
 * (less the proceeds today's cash already counts). At the last point this is today's portfolio value.
 */
export function usePortfolioHistory(
	range: Range,
	active: boolean,
	positions: readonly PositionRow[],
	sold: readonly SoldEntry[],
	cash: number,
): PortfolioHistory {
	const healthy = useApiHealth();
	const now = useMemo(() => Date.now(), [range]); // eslint-disable-line react-hooks/exhaustive-deps
	const from = rangeStart(range, now);
	const sales = useMemo(() => sold.filter((s) => s.soldAt >= from), [sold, from]);
	const tickers = useMemo(
		() => [...new Set([...positions.map((p) => normalizeTicker(p.ticker)), ...sales.map((s) => normalizeTicker(s.ticker))])].sort(),
		[positions, sales],
	);
	const enabled = active && healthy && tickers.length > 0;
	const results = useQueries({
		queries: tickers.map((t) => ({
			queryKey: ["stock-chart", t, API_RANGE[range]],
			queryFn: () => Promise.race([getStockChart(t, API_RANGE[range]), timeout(8000)]),
			enabled,
			staleTime: 5 * 60_000,
			gcTime: 30 * 60_000,
			retry: 0,
		})),
	});

	const loading = enabled && results.some((r) => r.isPending);
	const failed = enabled && results.some((r) => r.isError || (r.isSuccess && !(r.data?.prices?.length ?? 0)));
	const stamp = results.map((r) => r.dataUpdatedAt).join(",");

	return useMemo<PortfolioHistory>(() => {
		if (!enabled) return { status: "off", values: [] };
		if (loading) return { status: "loading", values: [] };
		if (failed) return { status: "none", values: [] };
		const series = new Map<string, Point[]>();
		tickers.forEach((t, i) => {
			const prices = results[i]?.data?.prices ?? [];
			const points = prices
				.map((p) => ({ t: Date.parse(p.ts), close: p.close }))
				.filter((p) => Number.isFinite(p.t) && Number.isFinite(p.close))
				.sort((a, b) => a.t - b.t);
			series.set(t, points);
		});
		if ([...series.values()].some((s) => s.length === 0)) return { status: "none", values: [] };
		const all = [...new Set([...series.values()].flatMap((s) => s.map((p) => p.t)))].sort((a, b) => a - b);
		// a 672px line needs no more than ~2 points a pixel; keep the first and the last moment
		const stride = Math.ceil(all.length / 1200);
		const grid = stride > 1 ? all.filter((_, i) => i % stride === 0 || i === all.length - 1) : all;
		const values = grid.map((t) => {
			let v = cash;
			for (const p of positions) {
				const s = series.get(normalizeTicker(p.ticker))!;
				v += t >= p.addedAt ? p.shares * closeAt(s, t) : p.stake;
			}
			for (const sale of sales) {
				if (t >= sale.soldAt) continue;
				const s = series.get(normalizeTicker(sale.ticker))!;
				const held = sale.addedAt === undefined || t >= sale.addedAt;
				v += (held ? sale.shares * closeAt(s, t) : sale.stake) - sale.proceeds;
			}
			return v;
		});
		return { status: "ok", values };
		// `stamp` stands for the query results, which are a new array every render
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [enabled, loading, failed, stamp, tickers, positions, sales, cash]);
}
