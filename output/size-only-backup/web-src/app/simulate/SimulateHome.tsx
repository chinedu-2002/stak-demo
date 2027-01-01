import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useRef, useState } from "react";
import { colPlus, DensityImg } from "@/app/FitCanvas";
import { changeLine, changeShort, companyInitial, companyName, type Fill, money, normalizeTicker, signedMoney, signedPct, usePortfolio, useQuotes, useShowcase, wholeMoney } from "@/app/live";
import { PrimaryButton } from "@/app/ui/Button";
import { cn } from "@/lib/utils";
import { SA } from "./assets";
import { cashAvailable, simulateEmpty, simulateHome, stocks, type Stock } from "./data";
import { DEFAULT_RANGE, type PortfolioHistory, RANGES, type Range, usePortfolioHistory } from "./history";
import { withMotion } from "./motion";
import { AddConfirmSheet, AddSuccessSheet, BuyFailedSheet } from "./sheets";
import { Avatar, box, Card, CardTitle, Eyebrow, GREEN, type Palette, RED, RED_ROW, SmallBuyButton, type Widths } from "./ui";
import { useTradeRequest } from "./useTradeRequest";

export type SimulateHomeSearch = {
	variant?: "alt";
	state?: "empty";
	modal?: "add-confirm" | "add-success" | "buy-failed";
	symbol?: string;
	amount?: number;
};

/** A sheet this page opened as its own history entry carries this mark, so closing it can step back to the page. */
declare module "@tanstack/history" {
	interface HistoryState {
		simSheet?: boolean;
		simSheetPath?: string;
	}
}

/** 2:634 "Desktop · Simulate home" (canonical) and 2:970 (alternate palette / spacing, ?variant=alt). */
const CANON: Palette = { card: "#181f30", inner: "#181f30" };
const ALT: Palette = { card: "#0e1a36", inner: "#12203e" };

/**
 * The frames' two columns: 744 cards on the left (Portfolio hero, Saved staks, Your picks) and 360 on the right (Cash,
 * How paper trading works, Leaderboard), `gap` apart (22 canonical, 40 alternate). Wider than 1440 the row grows with
 * the window; every left card takes the same 744 / 1104 share of it, so the three line up at any width, and the right
 * column fills the rest up to the frame's right margin.
 */
const leftWidth = (gap: number) => `calc((100% - ${gap}px) * 744 / 1104)`;

/**
 * Figma's text boxes for the frames' own figures (2:634, 2:970 and their sheet frames), by type style (ui.tsx `box`):
 * the saved rows' figures and the picks' pairs are right-aligned, the letters centred, so a box a pixel off moves them.
 */
const HW = {
	/** Geist Medium 13: the saved rows' prices, the picks' gains */
	figure: { "$28.40": 45, "$918.20": 50, "$41.90": 42, "+$24.00": 52, "+$18.00": 49, "-$3.00": 42 },
	/** Geist Regular 11: the saved rows' moves */
	move: { "▲ 1.1% today": 63, "▼ 0.4% today": 68, "▲ 2.2% today": 69 },
	/** Geist Medium 12: the leaderboard's returns */
	ret: { "+9.4%": 34, "+7.8%": 32, "+6.5%": 35, "+1.9%": 32 },
	/** Geist Regular 12: the picks' returns */
	pct: { "+24.0%": 41, "+18.0%": 39, "-3.0%": 33 },
	/** Geist Medium 13: the saved rows' letters, centred in their 36 tiles */
	letter: { P: 9, C: 10, H: 10 },
	/** Geist Medium 12: the cards' right-hand links */
	link: { "All saved staks ›": 92, "Open portfolio ›": 88 },
	/** Geist Medium 12: the hero's move line (2:648) */
	today: { "▲ +$186 (+1.9%) this week": 147 },
} satisfies Record<string, Widths>;

/** A sheet's stock line: the frames' demo names for their four tickers, the catalog's for the rest, live prices. */
export function stockFor(symbol: string, price: number, pct: number): Stock {
	const demo = stocks[symbol];
	const name = demo?.name ?? companyName(symbol);
	return { name, nameConfirm: demo?.nameConfirm ?? name, price, pct: changeShort(pct), up: pct >= 0, initial: demo?.initial ?? companyInitial(symbol) };
}

/** The range buttons' Figma widths (2:634: each label box is its text width rounded up, plus 10px a side). */
const RANGE_WIDTH: Record<Range, number> = { "1D": 33, "1W": 36, "1M": 35, "1Y": 31 };

/** "+$186" — the hero's whole-dollar move. */
const wholeMove = (n: number) => `${n < 0 ? "-" : "+"}$${Math.abs(Math.round(n)).toLocaleString("en-US")}`;

const round2 = (n: number) => Math.round(n * 100) / 100;

/** The order that just filled, and the cash the receipt shows after it. */
type Receipt = { fill: Fill; cash: number };

type SavedRow = { symbol: string; name: string; initial: string; price: string; change: string; up: boolean };
type PickRow = { symbol: string; gain: string; pct: string; up: boolean };

/** Everything the page and its sheets draw from the account, so a receipt can keep what its sheet confirmed. */
type View = {
	showcase: boolean;
	value: string;
	today: string;
	todayUp: boolean;
	allTime: string;
	cash: number;
	savedList: SavedRow[];
	pickList: PickRow[];
	youLabel: string;
	you: string;
	youUp: boolean;
	stock: Stock;
	price: number;
};

export function SimulateHome({ search }: { search: SimulateHomeSearch }) {
	const navigate = useNavigate();
	const router = useRouter();
	const pf = usePortfolio();
	const live = pf.live;
	/** the untouched demo persona shows the frames' own figures (see live/showcase.ts) */
	const showcase = useShowcase();
	const alt = search.variant === "alt";
	const p = alt ? ALT : CANON;
	const colGap = alt ? 40 : 22;

	// The prototype NAVIGATEs to a sheet (phone 1:4319 Buy -> 1:4609 Add confirm), so a sheet opened here is its own
	// history entry: the browser's Back closes it onto the page. Its next states (filled, failed, try again) replace
	// that entry, and closing steps back to the page it opened from (or, opened from a link, replaces it with the page).
	const pushed = useLocation({ select: (l) => l.state.simSheet === true && l.state.simSheetPath === "/simulate" });
	const openSheet = (next: SimulateHomeSearch) =>
		navigate({ to: "/simulate", search: { variant: search.variant, ...next }, state: (prev) => ({ ...prev, simSheet: true, simSheetPath: "/simulate" }) });
	const swapSheet = (next: SimulateHomeSearch) =>
		navigate({ to: "/simulate", search: { variant: search.variant, ...next }, replace: true, state: (prev) => ({ ...prev, simSheet: pushed }) });
	const closeSheet = () => (pushed ? router.history.back() : navigate({ to: "/simulate", search: { variant: search.variant }, replace: true }));
	// the browser's own Back closes a sheet Instant, as the sheet's Back does (unless a sheet button already chose a motion)
	useEffect(() => {
		if (!search.modal) return;
		const onPop = () => {
			if (!document.documentElement.dataset.stakMotion) void withMotion("instant", () => undefined);
		};
		window.addEventListener("popstate", onPop);
		return () => window.removeEventListener("popstate", onPop);
	}, [search.modal]);

	const symbol = normalizeTicker(search.symbol ?? (alt ? "PLTR" : "NVDA"));
	const trade = useTradeRequest(`${symbol}:${search.modal ?? "page"}`);
	const d = simulateHome;
	const [range, setRange] = useState<Range>(DEFAULT_RANGE);
	const history = usePortfolioHistory(range, !(showcase && range === DEFAULT_RANGE), pf.positions, pf.sold, pf.cash);

	// Saved staks: saved companies not yet held, the three moving most today
	const held = useMemo(() => new Set(pf.positions.map((x) => x.ticker)), [pf.positions]);
	const candidates = useMemo(() => [...live.savedTickers].filter((t) => !held.has(t)), [live.savedTickers, held]);
	const quotes = useQuotes([...candidates, symbol]);
	const savedRows = useMemo(
		() =>
			candidates
				.map((t) => ({ symbol: t, quote: quotes[t] }))
				.filter((r) => r.quote)
				.sort((a, b) => Math.abs(b.quote!.changePercent) - Math.abs(a.quote!.changePercent) || a.symbol.localeCompare(b.symbol))
				.slice(0, 3),
		[candidates, quotes],
	);
	const picks = useMemo(() => [...pf.positions].sort((a, b) => b.gain - a.gain).slice(0, 3), [pf.positions]);
	const savedList = showcase
		? d.saved.rows.map((r) => ({ symbol: r.symbol, name: stocks[r.symbol]?.name ?? companyName(r.symbol), initial: stocks[r.symbol]?.initial ?? companyInitial(r.symbol), price: r.price, change: r.change, up: r.up }))
		: savedRows.map((r) => ({
				symbol: r.symbol,
				name: stocks[r.symbol]?.name ?? companyName(r.symbol),
				initial: stocks[r.symbol]?.initial ?? companyInitial(r.symbol),
				price: money(r.quote!.price),
				change: changeLine(r.quote!.changePercent),
				up: r.quote!.changePercent >= 0,
			}));
	const pickList = showcase
		? d.picks.rows.map((r) => ({ symbol: r.symbol, gain: r.gain, pct: r.pct, up: r.up }))
		: picks.map((r) => ({ symbol: r.ticker, gain: signedMoney(r.gain), pct: signedPct(r.pct), up: r.gain >= 0 }));
	const cash = showcase ? cashAvailable : pf.cash;

	const price = (showcase ? stocks[symbol]?.price : undefined) ?? quotes[symbol]?.price ?? pf.quotes[symbol]?.price ?? stocks[symbol]?.price ?? 0;
	const pct = quotes[symbol]?.changePercent ?? pf.quotes[symbol]?.changePercent ?? 0;
	const stock = showcase && stocks[symbol] ? stocks[symbol] : stockFor(symbol, price, pct);
	const amount = search.amount ?? 25;
	// the order that actually filled: the receipt shows its quantity and cost, and the cash the confirm sheet showed
	// less that cost (2:1311 $8,800.00 -> 2:1589 $8,775.00), so the receipt never contradicts the sheet it confirms
	const [receipt, setReceipt] = useState<Receipt | null>(null);
	const filled = receipt?.fill.ticker === symbol ? receipt : null;

	const current: View = {
		showcase,
		value: showcase ? d.hero.value : money(pf.value),
		today: showcase ? d.hero.week : `${pf.today < 0 ? "▼" : "▲"} ${wholeMove(pf.today)} (${signedPct(pf.todayPct)}) today`,
		todayUp: showcase || pf.today >= 0,
		allTime: showcase ? d.hero.allTime : `${signedMoney(pf.allTime)} all time · #${pf.rank} on the leaderboard`,
		cash,
		savedList,
		pickList,
		youLabel: showcase ? d.leaderboard.you[0] : `#${pf.rank}  You`,
		you: showcase ? d.leaderboard.you[1] : signedPct(pf.allTimePct),
		youUp: showcase || pf.allTime >= 0,
		stock,
		price,
	};
	// The page as it was when Confirm was pressed stays under the receipt (and under a failure and its retry): the
	// trade ends the showcase and moves the ledger before the receipt replaces the sheet, while 2:1589 and 2:1863 draw
	// their sheets over the untouched 2:1311 page. So the sheet-to-receipt morph starts from that page, and the page
	// moves on to the account's figures once the receipt is closed.
	const [frozen, setFrozen] = useState<View | null>(null);
	useEffect(() => {
		if (!search.modal) setFrozen(null);
	}, [search.modal]);
	const view = frozen && (search.modal === "add-success" || search.modal === "buy-failed") ? frozen : current;

	const confirmBuy = async (dollars: number) => {
		const request = trade.begin();
		if (!request) return;
		const shown = current;
		setFrozen(shown);
		try {
			const result = await live.actions.buy(symbol, dollars, shown.price);
			if (!request.isCurrent()) return;
			setReceipt({ fill: result, cash: round2(shown.cash - result.cost) });
			await swapSheet({ modal: "add-success", symbol, amount: result.cost });
		} catch {
			if (request.isCurrent()) await swapSheet({ modal: "buy-failed", symbol, amount: dollars });
		} finally {
			request.finish();
		}
	};

	if (search.state === "empty" || (live.ready && pf.positions.length === 0)) return <SimulateEmpty budget={pf.budget} />;

	const youBox = box(HW.ret[view.you as keyof typeof HW.ret]);
	return (
		<div className="sim-responsive flex flex-col items-start gap-[22px]" style={{ width: colPlus(alt ? 10 : -8), marginTop: alt ? 4 : 0, minHeight: alt ? 965 : 969 }}>
			<PageHead />

			<div className="flex w-full flex-col items-start gap-[22px]">
				<div className="flex w-full flex-col items-start gap-[22px]">
					<div className="sim-columns flex w-full items-start" style={{ gap: colGap }}>
						<PortfolioHero
							palette={p}
							width={leftWidth(colGap)}
							value={view.value}
							today={view.today}
							todayUp={view.todayUp}
							allTime={view.allTime}
							range={range}
							onRange={setRange}
							line={view.showcase && range === DEFAULT_RANGE ? { kind: "figma" } : lineFor(history)}
						/>
						<div className="flex min-w-0 flex-1 flex-col items-start gap-[11px]">
							<Card palette={p} className="w-full">
								<Eyebrow>{d.cash.eyebrow}</Eyebrow>
								<p className="whitespace-nowrap font-sora text-[24px] font-semibold leading-[30px] text-[#f2f6fc]">{money(view.cash)}</p>
								<p className="w-full font-geist text-[11px] leading-[14px] text-[#819abb]">{d.cash.note}</p>
							</Card>
							<Card palette={p} className="w-full">
								<CardTitle>{d.how.title}</CardTitle>
								{d.how.lines.map((line) => (
									<p key={line} className="w-full font-geist text-[11px] leading-[14px] text-[#819abb]">
										{line}
									</p>
								))}
							</Card>
						</div>
					</div>

					<div className="sim-columns flex w-full items-end" style={{ gap: colGap }}>
						<Card palette={p} className="shrink-0" style={{ width: leftWidth(colGap) }}>
							<div className="sim-wrap flex h-[24px] w-full items-center justify-between overflow-clip whitespace-nowrap">
								<CardTitle>{d.saved.title}</CardTitle>
								{/* phone 1:4329 "All saved staks" -> My STAK overview, Instant */}
								<CardLink to="/my-stak">{d.saved.link}</CardLink>
							</div>
							{view.savedList.length === 0 && (
								<p className="w-full font-geist text-[11px] leading-[14px] text-[#819abb]">Save a company from today’s deck and it shows up here, ready to buy.</p>
							)}
							{view.savedList.map((row) => {
								const priceBox = box(HW.figure[row.price as keyof typeof HW.figure]);
								const moveBox = box(HW.move[row.change as keyof typeof HW.move]);
								return (
									// phone 1:4283: the row itself carries no reaction, only its Buy pill (1:4319) does. The row clips
									// like Figma's (cutting the pill's outside stroke at x 980) except while the pill has keyboard
									// focus, so its focus ring shows whole
									<div key={row.symbol} className="sim-saved-row flex h-[44px] w-full items-center gap-[12px] overflow-clip [&:has(>button:focus-visible)]:[overflow-clip-margin:4px]">
										<Avatar letter={row.initial} size={36} radius={10} bg={p.inner} letterWidth={HW.letter[row.initial as keyof typeof HW.letter]} />
										<div className="flex min-w-px flex-1 flex-col items-start gap-px overflow-clip whitespace-nowrap">
											<p className="font-geist text-[13px] font-medium leading-[17px] text-[#f2f6fc]">{row.symbol}</p>
											<p className="font-geist text-[11px] leading-[14px] text-[#819abb]">{row.name}</p>
										</div>
										<div className="flex flex-col items-end gap-px overflow-clip whitespace-nowrap">
											<p className={cn("font-geist text-[13px] font-medium leading-[17px] text-[#f2f6fc]", priceBox.className)} style={priceBox.style}>
												{row.price}
											</p>
											<p className={cn("font-geist text-[11px] leading-[14px]", moveBox.className)} style={{ color: row.up ? GREEN : RED_ROW, ...moveBox.style }}>
												{row.change}
											</p>
										</div>
										{/* phone 1:4319 "Buy" -> Add confirm, Instant */}
										<SmallBuyButton
											aria-label={`Buy ${row.symbol}`}
											labelWidth={23}
											onClick={() => void withMotion("instant", () => openSheet({ modal: "add-confirm", symbol: row.symbol }))}
										>
											{d.saved.buy}
										</SmallBuyButton>
									</div>
								);
							})}
						</Card>

						<Card palette={p} className="min-w-0 flex-1">
							<CardTitle>{d.leaderboard.title}</CardTitle>
							{d.leaderboard.rows.map(([name, pctText]) => {
								const ret = box(HW.ret[pctText as keyof typeof HW.ret]);
								return (
									<div key={name} className="flex h-[20px] w-full items-start justify-between overflow-clip text-[12px]">
										<p className="whitespace-pre font-geist leading-[16px] text-[#f2f6fc]">{name}</p>
										<p className={cn("whitespace-nowrap font-geist font-medium leading-[16px] text-[#2fd08a]", ret.className)} style={ret.style}>
											{pctText}
										</p>
									</div>
								);
							})}
							<div className="flex h-[30px] w-full items-center justify-between overflow-clip rounded-[8px] bg-[rgba(93,168,191,0.07)] px-[10px] py-[5px] font-geist text-[12px] font-medium leading-[16px]">
								<p className="whitespace-pre text-[#a6e4f7]">{view.youLabel}</p>
								<p className={cn("whitespace-nowrap", youBox.className)} style={{ color: view.youUp ? GREEN : RED, ...youBox.style }}>
									{view.you}
								</p>
							</div>
							{/* phone 1:4477 "Full leaderboard" -> Leaderboard, Instant */}
							<Link to="/simulate/leaderboard" viewTransition={false} className="stak-press whitespace-nowrap font-geist text-[12px] font-medium leading-[16px] text-[#819abb]">
								{d.leaderboard.link}
							</Link>
						</Card>
					</div>
				</div>

				<Card palette={p} className="sim-fill whitespace-nowrap" style={{ width: leftWidth(colGap) }}>
					<div className="sim-wrap flex h-[24px] w-full items-center justify-between overflow-clip">
						<CardTitle>{d.picks.title}</CardTitle>
						{/* phone 1:4402 "See all 12 picks" -> Portfolio, Instant */}
						<CardLink to="/simulate/portfolio">{d.picks.link}</CardLink>
					</div>
					{view.pickList.map((row) => {
						const gain = box(HW.figure[row.gain as keyof typeof HW.figure]);
						const ret = box(HW.pct[row.pct as keyof typeof HW.pct]);
						return (
							// phone 1:4375 "Pick" row -> Pick detail, Instant. Figma draws no pressed state: the row brightens on hover
							// and dims while pressed, without the canon's press scale (on a 704 row it slid the figures 5px)
							<Link
								key={row.symbol}
								to="/simulate/picks/$symbol"
								params={{ symbol: row.symbol }}
								viewTransition={false}
								className="flex h-[30px] w-full cursor-pointer items-center justify-between overflow-clip transition-[filter] duration-150 ease-out hover:brightness-[1.07] active:brightness-[0.9]"
							>
								<p className="font-geist text-[13px] font-medium leading-[17px] text-[#f2f6fc]">{row.symbol}</p>
								<div className="flex items-start gap-[12px] overflow-clip" style={{ color: row.up ? GREEN : RED }}>
									<p className={cn("font-geist text-[13px] font-medium leading-[17px]", gain.className)} style={gain.style}>
										{row.gain}
									</p>
									<p className={cn("font-geist text-[12px] leading-[16px]", ret.className)} style={ret.style}>
										{row.pct}
									</p>
								</div>
							</Link>
						);
					})}
				</Card>
			</div>

			{search.modal === "add-confirm" && (
				<AddConfirmSheet
					symbol={symbol}
					stock={view.stock}
					alt={alt}
					cash={view.cash}
					initialAmount={search.amount}
					pending={trade.pending}
					onConfirm={confirmBuy}
					onClose={closeSheet}
				/>
			)}
			{search.modal === "buy-failed" && (
				// Try again re-opens the order the visitor had chosen (the amount stays in the address)
				<BuyFailedSheet motion stock={view.stock} onRetry={() => swapSheet({ modal: "add-confirm", symbol, amount: search.amount })} onClose={closeSheet} />
			)}
			{search.modal === "add-success" && (
				<AddSuccessSheet
					symbol={symbol}
					stock={view.stock}
					amount={filled?.fill.cost ?? amount}
					shares={filled?.fill.shares ?? (view.price > 0 ? amount / view.price : 0)}
					cash={filled?.cash ?? (view.showcase ? cashAvailable - amount : view.cash)}
					// leaving through the receipt takes its place in the history: Back from My STAK returns to Simulate
					onPrimary={() => navigate({ to: "/my-stak", replace: pushed })}
					onClose={() => {
						setReceipt(null);
						closeSheet();
					}}
				/>
			)}
		</div>
	);
}

/** "All saved staks ›" / "Open portfolio ›": a card's right-hand link at Figma's box, Instant like the prototype's. */
function CardLink({ to, children }: { to: "/my-stak" | "/simulate/portfolio"; children: string }) {
	const fit = box(HW.link[children as keyof typeof HW.link]);
	return (
		<Link to={to} viewTransition={false} className={cn("stak-press font-geist text-[12px] font-medium leading-[16px] text-[#819abb]", fit.className)} style={fit.style}>
			{children}
		</Link>
	);
}

/** "Simulate" + the "Paper trading" pill (2:637; the label's box is 71 wide, so the pill is 95). */
function PageHead() {
	const d = simulateHome;
	return (
		<div className="flex h-[67px] flex-col items-start justify-between overflow-clip">
			<p className="whitespace-nowrap font-sora text-[26px] font-semibold leading-[33px] text-[#f2f6fc]">{d.title}</p>
			<div className="flex items-start overflow-clip rounded-[999px] bg-[rgba(255,255,255,0.08)] px-[12px] py-[5px]">
				<p className="w-[71px] whitespace-nowrap font-geist text-[11px] font-medium leading-[14px] text-[#819abb]">{d.badge}</p>
			</div>
		</div>
	);
}

/**
 * What the mini chart draws: Figma's own line (2:651), the account's history, the flat baseline (2:2269: a value that
 * did not move), nothing (no history to draw for that range), or, while a range loads, whatever was drawn before.
 */
type ChartLine = { kind: "figma" } | { kind: "series"; values: number[] } | { kind: "flat" } | { kind: "none" } | { kind: "pending" };

/**
 * The line for a range outside the frame's own (the frame's 1M is Figma's line, drawn by the caller). With the API's
 * price history it is the account's own; without it there is no honest line to draw, Figma's illustrative 1M line
 * included (it is not this account's history once the account has traded), so the panel says so.
 */
function lineFor(history: PortfolioHistory): ChartLine {
	if (history.status === "loading") return { kind: "pending" };
	if (history.status === "ok") {
		const v = history.values;
		return v.length > 1 && Math.max(...v) - Math.min(...v) >= 0.005 ? { kind: "series", values: v } : { kind: "flat" };
	}
	return { kind: "none" };
}

function PortfolioHero({
	palette,
	width,
	value,
	today,
	todayUp,
	allTime,
	range,
	onRange,
	line,
}: {
	palette: Palette;
	width: string;
	value: string;
	today: string;
	todayUp: boolean;
	allTime: string;
	range: Range;
	onRange: (r: Range) => void;
	line: ChartLine;
}) {
	const d = simulateHome.hero;
	// the frame's line sits in a 147-wide box (2:648), which puts the all-time text at x 161
	const todayBox = box(HW.today[today as keyof typeof HW.today]);
	return (
		<Card palette={palette} className="sim-fill shrink-0" style={{ width }}>
			<Eyebrow>{d.eyebrow}</Eyebrow>
			<p className="whitespace-nowrap font-sora text-[34px] font-semibold leading-[43px] text-[#f2f6fc]">{value}</p>
			<div className="sim-wrap flex items-center gap-[14px] overflow-clip whitespace-nowrap text-[12px] leading-[16px]">
				<p className={cn("font-geist font-medium", todayBox.className)} style={{ color: todayUp ? GREEN : RED, ...todayBox.style }}>
					{today}
				</p>
				<p className="font-geist text-[#819abb]">{allTime}</p>
			</div>
			<MiniChart inner={palette.inner} line={line} range={range} onRange={onRange} />
		</Card>
	);
}

/**
 * "Mini chart" (2:650): a 704x120 panel, the line in a 672x70 box at (10, 27), the range buttons 178px from its right
 * edge at y 86. The selected range has the panel's colour behind a #f2f6fc label; the others are #819abb. Each button
 * hugs its label with 10px a side (2:653: the label box starts at x 10), so the label sits at the left padding.
 */
function MiniChart({ inner, line, range, onRange }: { inner: string; line: ChartLine; range: Range; onRange: (r: Range) => void }) {
	// while a range's history loads, the line that was on screen stays, so the chart never blinks empty
	const shown = useRef<ChartLine>(line);
	if (line.kind !== "pending") shown.current = line;
	const draw = line.kind === "pending" ? shown.current : line;
	const label =
		line.kind === "pending" ? `Loading the ${range} chart` : draw.kind === "none" ? `No ${range} price history to show right now` : `Portfolio value, ${range}`;
	return (
		<div className="relative h-[120px] w-full overflow-clip rounded-[12px]" style={{ backgroundColor: inner }}>
			<div role="img" aria-label={label} className="absolute inset-0">
				{draw.kind === "figma" && (
					// "Vector" 672x70 at (10,27); the export is 672.38x72.489 and sits 1.81% above / 1.75% below its box
					<div className="absolute left-[10px] top-[27px] h-[70px] w-[calc(100%-32px)]">
						<div className="absolute" style={{ inset: "-1.81% 0 -1.75% 0" }}>
							<img alt="" src={SA.miniChart} className="block size-full max-w-none" />
						</div>
					</div>
				)}
				{draw.kind === "series" && <SeriesLine values={draw.values} />}
				{draw.kind === "flat" && <FlatBaseline />}
				{draw.kind === "none" && (
					// the frames draw no empty chart: the panel says so in the cards' secondary text, as the pick chart does
					<div className="absolute left-[10px] top-[27px] flex h-[70px] w-[calc(100%-32px)] items-center justify-center">
						<p className="whitespace-nowrap font-geist text-[12px] leading-[16px] text-[#819abb]">{`No ${range} price history to show right now`}</p>
					</div>
				)}
			</div>
			<RangeButtons active={range} inner={inner} onSelect={onRange} />
		</div>
	);
}

/** The account's history drawn with the Figma line's stroke (#5DA8BF, 2.5) in the same 672x70 box. */
function SeriesLine({ values }: { values: number[] }) {
	const min = Math.min(...values);
	const max = Math.max(...values);
	const last = values.length - 1;
	const points = values.map((v, i) => `${((i / last) * 672).toFixed(2)},${(70 - ((v - min) / (max - min)) * 70).toFixed(2)}`).join(" ");
	return (
		<svg
			aria-hidden
			className="absolute left-[10px] top-[27px] h-[70px] w-[calc(100%-32px)] overflow-visible"
			viewBox="0 0 672 70"
			preserveAspectRatio="none"
		>
			<polyline points={points} fill="none" stroke="#5DA8BF" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
		</svg>
	);
}

/** 2:2269 "flat baseline": 672x1 at (10, 77), rgba(129,154,187,0.35) — the frames' chart with no moves to draw. */
function FlatBaseline() {
	return <div className="absolute left-[10px] top-[77px] h-px w-[calc(100%-32px)] bg-[rgba(129,154,187,0.35)]" />;
}

function RangeButtons({ active, inner, onSelect }: { active: Range; inner: string; onSelect: (r: Range) => void }) {
	return (
		<div role="group" aria-label="Chart range" className="absolute left-[calc(100%-178px)] top-[86px] flex items-start gap-[8px]">
			{RANGES.map((r) => {
				const on = r === active;
				return (
					<button
						key={r}
						type="button"
						aria-pressed={on}
						onClick={() => onSelect(r)}
						className="stak-press flex cursor-pointer items-start overflow-clip rounded-[8px] px-[10px] py-[4px]"
						style={{ width: RANGE_WIDTH[r], ...(on ? { backgroundColor: inner } : {}) }}
					>
						<span className={cn("whitespace-nowrap font-geist text-[11px] font-medium leading-[14px]", on ? "text-[#f2f6fc]" : "text-[#819abb]")}>{r}</span>
					</button>
				);
			})}
		</div>
	);
}

/** 2:2255 "Desktop · Simulate · Empty" (10 · States): hero with a flat baseline, then the empty stage. */
function SimulateEmpty({ budget }: { budget: number }) {
	const e = simulateEmpty;
	const [range, setRange] = useState<Range>(DEFAULT_RANGE);
	return (
		<div className="sim-responsive flex flex-col items-start gap-[22px]" style={{ width: colPlus(-8) }}>
			<PageHead />
			<Card className="sim-fill shrink-0" style={{ width: leftWidth(22) }}>
				<Eyebrow>{e.hero.eyebrow}</Eyebrow>
				<p className="whitespace-nowrap font-sora text-[34px] font-semibold leading-[43px] text-[#f2f6fc]">{wholeMoney(budget)}</p>
				<div className="flex items-center gap-[14px] overflow-clip whitespace-nowrap text-[12px] leading-[16px] text-[#819abb]">
					{/* 2:2266 is a 77-wide box: "Unranked" starts at x 91 */}
					<p className="w-[77px] font-geist font-medium">{e.hero.moves}</p>
					<p className="font-geist">{e.hero.rank}</p>
				</div>
				{/* no holdings, no moves: every range draws the flat baseline */}
				<MiniChart inner="#181f30" line={{ kind: "flat" }} range={range} onRange={setRange} />
			</Card>
			{/* the stage and its column clip like the frame's, but leave 4px for the button's focus ring */}
			<div className="sim-fill flex flex-col items-center justify-center overflow-clip pt-[56px] [overflow-clip-margin:4px]" style={{ width: leftWidth(22) }}>
				<div className="sim-empty-copy flex flex-col items-center overflow-clip [overflow-clip-margin:4px]">
					<div className="relative h-[151px] w-[121.143px]">
						{/* Figma's render of 2:2283 (its render bounds start 5.26 left of the frame; the 1x render is 136 x 166) */}
						<DensityImg
							alt=""
							src={SA.emptyBox}
							srcSet={`${SA.emptyBox} 1x, ${SA.emptyBox2x} 2x`}
							width={136}
							height={166}
							className="absolute left-[-5.262px] top-0 block h-[166px] w-[136px] max-w-none"
						/>
					</div>
					<div className="h-[28px] w-[10px]" />
					{/* 2:2299 is 297 wide, centred at x 81.5 of the 460 column */}
					<p className="w-[297px] shrink-0 whitespace-nowrap text-center font-sora text-[26px] font-semibold leading-[33px] text-white">{e.title}</p>
					<div className="size-[10px]" />
					<p className="w-[460px] text-center font-geist text-[15px] leading-[22px] text-[#819abb]">{e.body}</p>
					<div className="h-[28px] w-[10px]" />
					{/* "See today's pick" (2:2303): no prototype wiring on either page; the label names today's deck (/discover), and
					    the move is Instant like every other Simulate link (Home's "See Todays Pick", phone 1:987 -> 1:1741, is Instant).
					    The link is the control: it takes the button's radius so its focus ring follows the button's corners. */}
					<Link to="/discover" viewTransition={false} className="block w-[240px] rounded-[6px]">
						<PrimaryButton as="span">
							<span className="w-[109px] shrink-0 text-left">{e.cta}</span>
						</PrimaryButton>
					</Link>
				</div>
			</div>
		</div>
	);
}
