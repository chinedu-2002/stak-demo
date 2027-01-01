import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { type MouseEvent, type ReactNode, useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { colPlus } from "@/app/FitCanvas";
import { type ChartRange, getStockChart } from "@/lib/api";
import {
	changeLine,
	companyInitial,
	companyName,
	dayLabel,
	money,
	normalizeTicker,
	pct1,
	round4,
	shares4,
	signedMoney,
	signedPct,
	splitMoney,
	useApiHealth,
	usePortfolio,
	useShowcase,
	useQuote,
	type PositionRow,
} from "@/app/live";
import { cn } from "@/lib/utils";
import { pickDetail, stocks } from "./data";
import { SellConfirmSheet, SellSuccessSheet } from "./sheets";
import { stockFor } from "./SimulateHome";
import { hairline } from "@/app/ui/Button";
import { Avatar, BackHeader, Card, Eyebrow, GhostButton, SellButton } from "./ui";
import { useTradeRequest } from "./useTradeRequest";

export type PickDetailSearch = { modal?: "sell-confirm" | "sell-success"; portion?: number };

/** "$100" — stakes and gains read as whole dollars in the copy. */
const whole = (n: number) => `$${Math.abs(Math.round(n)).toLocaleString("en-US")}`;
/** The demo proxy for the market's move when no SPY quote exists. */
const DEMO_MARKET_PCT = 0.4;
/** A figure with no source here (the My STAK cards use the same dash). */
const NONE = "—";
const DAY = 86_400_000;

/** Figma's auto-width text boxes are whole pixels wide ("+$24" is 97), Chrome's fractional: the box rounds up the same way so ".00" lands 7px after it. */
const WHOLE_PX = "w-[calc-size(max-content,round(up,size,1px))]";

/**
 * Figma's own exports of this frame's vectors (download_assets on 2:850, 2026-10-11), saved under public/figma/portfolio
 * and byte-identical to the app-assets copies the Simulate screens share (516e2.svg, f268b.svg).
 */
const PF = {
	/** 2:880 "Chart line": the 769.346 x 165 vector plus half its 2px stroke on every side (771.346 x 167) */
	chartLine: "/figma/portfolio/chart-line__2-880.svg",
	/** 2:892 icon/sparkle, 16px, Inactive state in #69b3ca */
	sparkle: "/figma/portfolio/icon-sparkle__2-892.svg",
} as const;

type Range = (typeof pickDetail.hero.ranges)[number];

/**
 * "Range tabs" 2:881 as the frame lays them out with 3M on: label boxes 13 · 16 · 16 · [the 39-wide pill 2:885] · 22 · 12,
 * 90px apart and centred (1D at x 70 of the 708 chart frame, 1W 173, 1M 279, the pill 385, YTD 514, 1Y 626). Every tab
 * keeps that slot whichever range is on, so no label moves when the selection does: the selected tab is the pill,
 * 39 wide and centred on its own slot (negative margins hand the extra width back to the gaps).
 */
const TAB_SLOT: Record<Range, number> = { "1D": 13, "1W": 16, "1M": 16, "3M": 39, YTD: 22, "1Y": 12 };
const PILL_W = 39;

/** "Chart line" 2:880: a 769.346 × 165 vector centred under the 708 chart frame (it overhangs 30.67px a side and the card clips it). */
const CHART_W = 769.346;
const CHART_H = 165;
/** Figma's export of it (516e2.svg) is 771.346 × 167: the box plus half the 2px stroke on every side, one export unit. */
const EXPORT_INSET = `calc(-100% / ${CHART_H}) calc(-100% / ${CHART_W})`;

/** Figma's six range tabs are the STAK API's six chart windows (`/api/stock/:symbol/chart?range=`). */
const API_RANGE: Record<Range, ChartRange> = { "1D": "1d", "1W": "1w", "1M": "1m", "3M": "3m", YTD: "ytd", "1Y": "1y" };

const timeout = (ms: number) => new Promise<never>((_, reject) => setTimeout(() => reject(new Error("timeout")), ms));

/**
 * A range's closes from the STAK API, under the same cache entry the stock detail and Simulate charts use for that
 * company and window. The previous range stays drawn while the next one loads; null when there is no series.
 */
function useRangeCloses(symbol: string, range: Range, enabled: boolean): { closes: number[] | null; pending: boolean } {
	const q = useQuery({
		queryKey: ["stock-chart", symbol, API_RANGE[range]],
		queryFn: () => Promise.race([getStockChart(symbol, API_RANGE[range]), timeout(8000)]),
		enabled,
		staleTime: 5 * 60_000,
		retry: 0,
		placeholderData: keepPreviousData,
	});
	const closes = useMemo(() => (q.data?.prices ?? []).map((p) => p.close).filter((c) => Number.isFinite(c)), [q.data]);
	return { closes: enabled && closes.length > 1 ? closes : null, pending: enabled && q.isPending };
}

/** The closes as Figma draws "Chart line": evenly spaced across the vector box, the lowest close on its bottom edge, the highest on its top. */
function linePath(closes: readonly number[]): string {
	const lo = Math.min(...closes);
	const hi = Math.max(...closes);
	const step = CHART_W / (closes.length - 1);
	return closes
		.map((v, i) => `${i ? "L" : "M"}${(i * step).toFixed(2)} ${(hi > lo ? ((hi - v) / (hi - lo)) * CHART_H : CHART_H / 2).toFixed(2)}`)
		.join("");
}

/**
 * What the chart draws for the selected range:
 * - `figma`: Figma's own "Chart line" (NVDA's 3M line): the frame's state, and NVDA's 3M range when the API has no series;
 * - `series`: the range's closes from the API, in the vector's stroke;
 * - `pending`: the range is on its way (the line on screen stays while it loads);
 * - `none`: no price history for this company and range here, said in words rather than drawn.
 */
type ChartLine = { kind: "figma" } | { kind: "series"; closes: number[] } | { kind: "pending" } | { kind: "none" };

const markupCache = new Map<string, Promise<string>>();

/** Figma's exported SVG as markup, so the page can draw the file itself inline (the same bytes, the same drawing). */
function useSvgMarkup(url: string): string | null {
	const [markup, setMarkup] = useState<string | null>(null);
	useEffect(() => {
		let alive = true;
		let p = markupCache.get(url);
		if (!p) {
			p = fetch(url).then((r) => (r.ok ? r.text() : Promise.reject(new Error(String(r.status)))));
			p.catch(() => markupCache.delete(url));
			markupCache.set(url, p);
		}
		p.then((text) => {
			// only a plain SVG document from our own folder is ever inlined
			if (alive && /^\s*<svg[\s>]/.test(text) && !/<script|<foreignObject|\son[a-z]+\s*=/i.test(text)) setMarkup(text);
		}).catch(() => {
			/* the <img> keeps drawing the file */
		});
		return () => {
			alive = false;
		};
	}, [url]);
	return markup;
}

/**
 * Figma's "Chart line" file. Above 1440 the card stretches and Figma would move the vector's points while its stroke
 * stays 2px; an <img> would widen the stroke with the points, so the file is drawn inline with a non-scaling stroke
 * once it has loaded (the <img> draws it until then; at 1440 the two are the same picture).
 */
function FigmaChartLine() {
	const markup = useSvgMarkup(PF.chartLine);
	return (
		<div className="absolute" style={{ inset: EXPORT_INSET }}>
			{markup ? (
				<div
					className="size-full [&>svg]:block [&>svg]:size-full [&_path]:[vector-effect:non-scaling-stroke]"
					// biome-ignore lint/security/noDangerouslySetInnerHtml: Figma's exported chart file, same origin, checked above
					dangerouslySetInnerHTML={{ __html: markup }}
				/>
			) : (
				<img alt="" src={PF.chartLine} className="block size-full max-w-none" />
			)}
		</div>
	);
}

/**
 * Figma's screen transitions, as view-transition types on the router's navigation (TanStack `viewTransition`):
 * 2:1730 "Back to Simulate" PUSH LEFT 0.3 s ease-out, "View portfolio" DISSOLVE 0.3 s ease-out, and the phone's
 * "Confirm sell" (1:5238 → 1:5242) SMART_ANIMATE 0.35 s ease-out, drawn as a 0.35 s cross-fade of the sheet.
 * Every other edge of these screens is INSTANT in the prototype (`viewTransition: false`). The rules behind these
 * types (keyframes, durations, easing, the reduced-motion guard) live in src/styles.css next to the ::view-transition rules.
 */
export const PUSH_LEFT = { types: ["stak-push-left"] };
export const DISSOLVE = { types: ["stak-dissolve"] };
export const SMART = { types: ["stak-smart"] };

/**
 * The Back chevron (BackHeader, ui.tsx) of Portfolio, Pick detail and Leaderboard leaves INSTANT in the prototype
 * (phone 1:4997, 1:5019 and 1:4526 carry no transition), but its <Link> takes the router's default cross-fade. This
 * catches a plain click on it first and makes the same navigation without a view transition; the Link stays a real
 * link (new tab, copy address), and Enter on it is a click like any other.
 */
export function InstantBack({ to, children }: { to: "/simulate" | "/simulate/portfolio"; children: ReactNode }) {
	const navigate = useNavigate();
	const onClickCapture = (e: MouseEvent<HTMLDivElement>) => {
		if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.altKey || e.ctrlKey || e.shiftKey) return;
		if (!(e.target instanceof Element) || !e.target.closest('a[aria-label="Back"]')) return;
		e.preventDefault();
		navigate({ to, viewTransition: false });
	};
	return (
		<div className="contents" onClickCapture={onClickCapture}>
			{children}
		</div>
	);
}

/**
 * The position's move over the trailing week (cell 2:897 "This week"): a pick younger than a week moved by its whole
 * gain since the pick; an older one by its shares times the change from the week's first close (the API's 1W series,
 * the 1W chart's own cache entry). null when neither source exists here (the API is unreachable).
 */
function useWeekMove(symbol: string, pos: PositionRow | undefined, price: number, enabled: boolean): number | null {
	const young = !!pos && pos.addedAt > Date.now() - 7 * DAY;
	const week = useRangeCloses(symbol, "1W", enabled && !!pos && !young);
	if (!pos) return null;
	if (young) return pos.gain;
	const first = week.closes?.[0];
	return first !== undefined && first > 0 ? Math.round(pos.shares * (price - first) * 100) / 100 : null;
}

/**
 * What the page and its Sell sheet showed when Confirm was pressed: the page keeps it under the receipt (2:1730 draws
 * the receipt over the pre-sale page) and the receipt repeats the sheet's own figures (a 50% sale promised $62.00 and
 * must not receipt $61.98), until the receipt closes.
 */
export type Frozen = { fig: boolean; pos: PositionRow; shares: number; stake: number; value: number };

/**
 * The figures the portfolio's Sell sheet (2:1116) promised, handed to the pick page that opens next with the receipt:
 * the phone's "Confirm sell" morphs the sheet into the receipt over the same list (1:5238 → 1:5242), so the page under
 * the receipt keeps the pre-sale position and the receipt repeats the sheet. Read once, by the next mount.
 */
let handoff: { symbol: string; frozen: Frozen } | null = null;
export function handOffSale(symbol: string, frozen: Frozen) {
	handoff = { symbol, frozen };
}

/** 2:850 "Desktop · Pick detail" (+ 2:1458 Sell confirm, 2:1730 Sell success as ?modal=), on the live position. */
export function PickDetail({ symbol: raw, search }: { symbol: string; search: PickDetailSearch }) {
	const symbol = normalizeTicker(raw);
	const navigate = useNavigate();
	const pf = usePortfolio();
	const live = pf.live;
	const quote = useQuote(symbol);
	const spy = useQuote("SPY");
	const healthy = useApiHealth();
	const showcase = useShowcase();
	const d = pickDetail;
	// opening and closing the sheets is INSTANT in the prototype (1:5066 Sell, 1:5240 Back); confirming morphs (SMART)
	const router = useRouter();
	const sheetPath = `/simulate/picks/${symbol}`;
	const pushed = useLocation({ select: (location) => location.state.simSheet === true && location.state.simSheetPath === sheetPath });
	const setSearch = (next: PickDetailSearch, viewTransition: false | typeof SMART = false) => {
		if (!next.modal && pushed) return router.history.back();
		return navigate({ to: "/simulate/picks/$symbol", params: { symbol }, search: next, replace: !next.modal || !!search.modal, viewTransition,
			state: (prev) => ({ ...prev, simSheet: !!next.modal, simSheetPath: sheetPath }) });
	};
	const trade = useTradeRequest(`${live.uid ?? "guest"}:${symbol}:${search.modal ?? "page"}`);

	// A sale changes the position (and ends the showcase) before the receipt replaces the Sell sheet; from then until
	// the receipt closes the page and the sheets keep what was on screen, so the prototype's sheet-to-receipt morph
	// starts from it and the receipt sits over the page that promised it. A receipt arriving from the portfolio's
	// sheet brings that sheet's figures along (handOffSale).
	const [frozen, setFrozen] = useState<Frozen | null>(() => {
		const h = handoff;
		return search.modal === "sell-success" && h && h.symbol === symbol ? h.frozen : null;
	});
	useEffect(() => {
		// the hand-off was for this mount only (read in the initializer, without side effects)
		if (handoff?.symbol === symbol) handoff = null;
	}, [symbol]);
	useEffect(() => {
		if (!search.modal) setFrozen(null);
	}, [search.modal]);

	/** the untouched demo persona on the frame's own pick shows the frame's figures verbatim (live/showcase.ts) */
	const fig = (frozen ? frozen.fig : showcase) && symbol === d.symbol;
	const held = pf.positions.find((p) => p.ticker === symbol);
	const pos = frozen?.pos ?? held;

	// the chart's timeline (Range tabs 2:881): the frame selects 3M and draws Figma's own line there; every other range,
	// and every range outside the showcase, plots the API's closes. Without a series, NVDA's 3M keeps Figma's line (the
	// stock detail's rule for its authored range) and any other company or range says there is nothing to draw.
	const [range, setRange] = useState<Range>(d.hero.activeRange);
	const isDefaultRange = range === d.hero.activeRange;
	const series = useRangeCloses(symbol, range, healthy && !(fig && isDefaultRange));
	const line: ChartLine =
		fig && isDefaultRange
			? { kind: "figma" }
			: series.closes
			? { kind: "series", closes: series.closes }
			: series.pending
			? { kind: "pending" }
			: isDefaultRange && symbol === d.symbol
			? { kind: "figma" }
			: { kind: "none" };

	// the most recent sale of this company (the sold log is newest first)
	const lastSold = live.sold.find((s) => s.ticker === symbol);
	const closedView = !pos && search.modal === "sell-success" && !!lastSold;
	const week = useWeekMove(symbol, pos, quote?.price ?? pos?.price ?? 0, healthy && !fig);

	useEffect(() => {
		if (live.ready && !pos && !closedView) navigate({ to: "/simulate/portfolio", replace: true, viewTransition: false });
	}, [live.ready, pos, closedView, navigate]);

	if (!pos && !closedView) return null;

	// a pick that was just closed is shown from its sale record
	const view: PositionRow = pos ?? {
		ticker: symbol,
		shares: lastSold!.shares,
		priceAtAdd: lastSold!.shares > 0 ? lastSold!.stake / lastSold!.shares : null,
		addedAt: lastSold!.addedAt ?? lastSold!.soldAt,
		quote,
		price: lastSold!.shares > 0 ? lastSold!.proceeds / lastSold!.shares : 0,
		value: lastSold!.proceeds,
		stake: lastSold!.stake,
		gain: lastSold!.pnl,
		pct: lastSold!.stake > 0 ? (lastSold!.pnl / lastSold!.stake) * 100 : 0,
		today: 0,
	};
	const name = stocks[symbol]?.name ?? companyName(symbol);
	const stock = stockFor(symbol, view.price, quote?.changePercent ?? 0);
	const up = view.gain >= 0;
	const gain = fig ? { whole: d.hero.gainWhole, cents: d.hero.gainCents } : splitMoney(view.gain);
	const marketPct = healthy && spy ? spy.changePercent : DEMO_MARKET_PCT;
	// today's move against the market's (SPY when the API is up): like for like, not the all-time gain against one day
	const vsMarket = (quote?.changePercent ?? 0) - marketPct;
	const stats = fig
		? d.stats
		: [
				[
					// Figma's "This week" cell, from the week's own figures (useWeekMove), a dash where there are none
					{ label: d.stats[0][0].label, value: week === null ? NONE : signedMoney(week), up: week !== null && week >= 0 },
					{ label: "vs the market", value: `${signedPct(vsMarket)} ${vsMarket >= 0 ? "ahead" : "behind"}`, up: vsMarket >= 0 },
				],
				[
					{ label: "Price then", value: money(view.priceAtAdd ?? 0), up: false },
					{ label: "Price now", value: money(quote?.price ?? view.price), up: false },
				],
			];
	const note = fig
		? d.position.note
		: up
		? `Selling returns ${money(view.value)} to your cash: the ${whole(view.stake)} stake plus the ${whole(view.gain)} gain, locked in for good.`
		: `Selling returns ${money(view.value)} to your cash: the ${whole(view.stake)} stake minus the ${whole(view.gain)} loss, locked in for good.`;
	const insight = fig
		? d.insight.text
		: up
		? `Your stake tracks the move live. If ${symbol} gives back gains, the dollars follow it down.`
		: `Your stake tracks the move live. If ${symbol} recovers, the dollars follow it back up.`;

	// the success sheet repeats what the Sell sheet promised for the portion sold (the frozen figures); without them
	// (a reload on the receipt) it shows the sale that just happened, or a preview of selling the whole position. The
	// stake it names is the position's whole stake, as the frame's sentence does ("from your $100 stake"): a sale of half
	// the shares is still a sale from that stake (the sold log keeps the sold part's cost, the rest is still held)
	const justSold = lastSold && (!held || lastSold.soldAt > Date.now() - 60_000) ? lastSold : null;
	const portion = search.portion ?? 1;
	const sale = frozen
		? { shares: frozen.shares * portion, stake: frozen.stake, proceeds: frozen.value * portion, pnl: (frozen.value - frozen.stake) * portion }
		: justSold
			? { ...justSold, stake: justSold.stake + (held?.stake ?? 0) }
			: fig
				? { shares: d.position.shares * portion, stake: d.position.stake, proceeds: d.position.value * portion, pnl: (d.position.value - d.position.stake) * portion }
				: { shares: view.shares * portion, stake: view.stake, proceeds: view.value * portion, pnl: view.gain * portion };

	// the Sell sheet reads the frame's figures in the showcase (1.0152 shares, $100 stake, $124.00), the position's otherwise
	const sheetShares = frozen ? frozen.shares : fig ? d.position.shares : (held?.shares ?? 0);
	const sheetStake = frozen ? frozen.stake : fig ? d.position.stake : (held?.stake ?? 0);
	const sheetValue = frozen ? frozen.value : fig ? d.position.value : (held?.value ?? 0);

	const confirmSell = async (frac: number) => {
		if (!held) return;
		const request = trade.begin();
		if (!request) return;
		setFrozen({ fig, pos: held, shares: sheetShares, stake: sheetStake, value: sheetValue });
		try {
			await live.actions.sell(symbol, round4(held.shares * frac), held.price);
			if (!request.isCurrent()) return;
			// the receipt is the confirmation (2:1730): no toast over it
			setSearch({ modal: "sell-success", portion: frac }, SMART);
		} catch {
			if (!request.isCurrent()) return;
			setFrozen(null);
			toast.error("Could not sell. Try again."); // the position and cash are unchanged
			setSearch({});
		} finally {
			request.finish();
		}
	};

	return (
		<div className="sim-responsive flex flex-col items-start gap-[14px]" style={{ width: colPlus(23), minHeight: 1004 }}>
			<div className="flex w-[222px] flex-col items-start gap-[24px] max-lg:w-full">
				{/* phone 1:5019 "Back" → 1:4876 Portfolio, INSTANT */}
				<InstantBack to="/simulate/portfolio">
					<BackHeader crumb={`Simulate  /  Portfolio  /  ${symbol}`} to="/simulate/portfolio" />
				</InstantBack>
				<div className="sim-copy flex flex-col items-start gap-[4px] whitespace-nowrap">
					<div className="flex flex-col items-start gap-[4px]">
						<div className="flex flex-col items-start gap-[4px] text-[#819abb]">
							<Eyebrow>{fig ? d.eyebrow : `PICKED ${dayLabel(view.addedAt).toUpperCase()} · ${whole(view.stake)} STAKE`}</Eyebrow>
							<p className="font-geist text-[12px] leading-[16px]">{`${symbol} · ${name}`}</p>
						</div>
						<p className="font-sora text-[34px] font-semibold leading-[43px] text-[#f2f6fc]">{fig ? d.price : money(quote?.price ?? view.price)}</p>
					</div>
					<p className={cn("font-geist text-[13px] font-medium leading-[17px]", (quote?.changePercent ?? 0) >= 0 ? "text-[#2fd08a]" : "text-[#e5484d]")}>
						{fig ? d.change : changeLine(quote?.changePercent ?? 0)}
					</p>
				</div>
			</div>

			<div className="sim-columns flex w-full items-start gap-[23px]">
				<div className="flex min-w-0 flex-col items-start gap-[30px]" style={{ flex: "744 1 0" }}>
					<div className="flex w-full flex-col items-start gap-[14px]">
						<section className="flex w-full flex-col items-start gap-[11px] overflow-clip rounded-[16px] bg-[#181f30] p-[18px]">
							<div className="flex items-center gap-[9px] overflow-clip">
								<Avatar letter={stocks[symbol]?.initial ?? companyInitial(symbol)} size={38} radius={19} bg="#242b3d" />
								<p className="sim-copy whitespace-nowrap font-geist text-[12px] leading-[16px] text-[#819abb]">{fig ? d.hero.picked : `Picked ${dayLabel(view.addedAt)} at ${money(view.priceAtAdd ?? 0)}`}</p>
							</div>
							<div className="flex items-baseline gap-[7px] overflow-clip whitespace-nowrap font-sora font-semibold">
								<p className={cn(WHOLE_PX, "text-[38px] leading-[48px]", up ? "text-white" : "text-[#ff5a6a]")}>{gain.whole}</p>
								<p className="text-[16px] leading-[20px] text-[#819abb]">{gain.cents}</p>
							</div>
							<p className="sim-copy whitespace-nowrap font-geist text-[12px] font-light leading-[16px] text-[#819abb]">
								{fig ? d.hero.caption : `That is ${up ? "up" : "down"} ${pct1(view.pct)} on a ${whole(view.stake)} paper stake`}
							</p>
							<div className="flex w-full flex-col items-center gap-[40px]">
								<div
									role="img"
									aria-label={
										line.kind === "figma" || line.kind === "series"
											? `${symbol} price, ${range}`
											: line.kind === "pending"
											? `Loading ${symbol} prices, ${range}`
											: `No ${range} price history for ${symbol} right now`
									}
									className="relative h-[165px] w-[108.665%] shrink-0 max-lg:w-full"
								>
									{line.kind === "figma" && <FigmaChartLine />}
									{line.kind === "series" && (
										<svg
											aria-hidden="true"
											viewBox={`0 0 ${CHART_W} ${CHART_H}`}
											preserveAspectRatio="none"
											className="absolute inset-0 block size-full overflow-visible"
										>
											<path
												d={linePath(line.closes)}
												fill="none"
												stroke="#69b3ca"
												strokeWidth={2}
												strokeLinecap="round"
												strokeLinejoin="round"
												vectorEffect="non-scaling-stroke"
											/>
										</svg>
									)}
									{line.kind === "none" && (
										// the frame draws no empty chart: the card says so in its own secondary text (Geist 12 #819abb)
										<div className="absolute inset-0 flex items-center justify-center">
											<p className="sim-copy whitespace-nowrap text-center font-geist text-[12px] leading-[16px] text-[#819abb]">{`No ${range} price history to show right now`}</p>
										</div>
									)}
								</div>
								<div role="group" aria-label="Chart range" className="sim-range flex h-[22.5px] w-full items-center justify-center gap-[90px]">
									{d.hero.ranges.map((r) => {
										const on = r === range;
										return (
											<button
												key={r}
												type="button"
												aria-pressed={on}
												onClick={() => setRange(r)}
												className={cn(
													// the hit area runs past the label (a 13px "1D" is too small to aim at); the layout box stays Figma's. No hover or
													// pressed look: the tabs are plain frames in Figma (no variant, no reaction), only the selection moves
													"relative flex shrink-0 cursor-pointer items-center justify-center before:absolute before:inset-x-[-14px] before:inset-y-[-8px] before:content-['']",
													on
														? "h-[22.5px] rounded-[11.25px] bg-[rgba(44,157,188,0.16)] px-[7px] pt-[3px] pb-[5px]"
														: "h-[16px]",
												)}
												style={
													on
														? { width: PILL_W, marginInline: (TAB_SLOT[r] - PILL_W) / 2, boxShadow: hairline(0.75, "rgba(44,157,188,0.4)") }
														: { width: TAB_SLOT[r] }
												}
											>
												{on ? (
													<span className="whitespace-nowrap text-center font-geist text-[12px] font-medium leading-[16px] text-[#69b3ca] [text-box-edge:cap_alphabetic] [text-box-trim:trim-both]">
														{r}
													</span>
												) : (
													<span className="whitespace-nowrap text-center font-geist text-[12px] leading-[16px] text-[#819abb]">{r}</span>
												)}
											</button>
										);
									})}
								</div>
							</div>
						</section>

						<section className="flex w-full items-baseline overflow-clip rounded-[12px] bg-[#181f30] px-[12px] py-[10px]">
							<div className="flex w-full flex-col items-start gap-[8px]">
								<div className="flex items-start gap-[7px] overflow-clip">
									<img alt="" src={PF.sparkle} className="size-[16px] shrink-0" />
									<p className="whitespace-nowrap font-geist text-[10px] font-medium leading-[13px] tracking-[0.9px] text-[#5c6b85]">{d.insight.label}</p>
								</div>
								<p className="w-full font-geist text-[12px] leading-[17px] text-[#c8d2e0]">{insight}</p>
							</div>
						</section>
					</div>

					<div className="flex w-full flex-col items-start gap-[10px] overflow-clip whitespace-nowrap font-geist">
						{stats.map((row) => (
							<div key={row[0]!.label} className="sim-stats flex w-full items-start gap-[10px] overflow-clip">
								{row.map((cell) => (
									<div key={cell.label} className="flex min-w-px flex-1 flex-col items-start gap-[4px] overflow-clip rounded-[14px] bg-[#181f30] px-[14px] py-[13px]">
										<p className="text-[10px] leading-[13px] text-[#819abb]">{cell.label}</p>
										<p className={cn("text-[14px] leading-[18px]", cell.up ? "text-[#2fd08a]" : "text-white")}>{cell.value}</p>
									</div>
								))}
							</div>
						))}
					</div>
				</div>

				<div className="flex min-w-0 flex-col items-start overflow-clip" style={{ flex: "390 1 0" }}>
					<Card className="w-full">
						<Eyebrow>{d.position.eyebrow}</Eyebrow>
						<p className="sim-copy whitespace-nowrap font-geist text-[13px] font-medium leading-[17px] text-[#f2f6fc]">{fig ? d.position.line : `${shares4(view.shares)} shares · worth ${money(view.value)}`}</p>
						<div className="flex w-full flex-col items-start gap-[16px]">
							<SellButton onClick={() => setSearch({ modal: "sell-confirm" })} disabled={!held}>
								{d.position.sell}
							</SellButton>
							{/* phone 1:5068 "Back" → 1:4876 Portfolio, INSTANT */}
							<GhostButton height={51} radius={6} fontSize={14} onClick={() => navigate({ to: "/simulate/portfolio", viewTransition: false })}>
								{d.position.back}
							</GhostButton>
						</div>
						{/* 2:919 is a fixed 320-wide text (not a fill): it keeps its two lines when the card stretches, so the card stays 253 tall */}
						<p className="w-[320px] font-geist text-[11px] leading-[14px] text-[#819abb] max-lg:w-full max-lg:max-w-[320px]">{note}</p>
					</Card>
				</div>
			</div>

			{search.modal === "sell-confirm" && (held || frozen) && (
				<SellConfirmSheet symbol={symbol} stock={stock} shares={sheetShares} value={sheetValue} pending={trade.pending} onConfirm={confirmSell} onClose={() => setSearch({})} />
			)}
			{search.modal === "sell-success" && (
				<SellSuccessSheet
					stock={stock}
					shares={sale.shares}
					stake={sale.stake}
					proceeds={sale.proceeds}
					pnl={sale.pnl}
					// 2:1730: "Back to Simulate" (2:1825) PUSH LEFT, "View portfolio" (2:1827) DISSOLVE, both 0.3 s ease-out
					onPrimary={() => navigate({ to: "/simulate", viewTransition: PUSH_LEFT })}
					onSecondary={() => navigate({ to: "/simulate/portfolio", viewTransition: DISSOLVE })}
					onClose={() => (held ? setSearch({}) : navigate({ to: "/simulate/portfolio", viewTransition: false }))}
				/>
			)}
		</div>
	);
}
