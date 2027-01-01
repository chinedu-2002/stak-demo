import { type CSSProperties, type ReactNode, useState } from "react";
import { colPlus, useSizeClass } from "@/app/FitCanvas";
import { PrimaryButton } from "@/app/ui/Button";
import { ExampleTopBar } from "@/app/ui/ExampleTopBar";
import { cn } from "@/lib/utils";
import { SL } from "./assets";
import { type StockDetailData, stockDetails } from "./data";
import { type ChartLine, chartPoints, useStockChart } from "./live";
import { StatGrid } from "./StatGrid";
import "./ticket.css";

export type ExampleDetailProps = {
	stock: StockDetailData;
	saved: boolean;
	onToggleSaved: () => void;
	onPracticeBuy: () => void;
};

/**
 * Figma's own exports of the frame's vector layers (design context / download_assets of 2:6315 and 2:6399, each file
 * byte-identical to Figma's current export, re-checked 2026-10-18), kept in /figma/ref-examples: the chart line
 * "Vector" 2:6321, the filled 12px "icon/bookmark" 2:6333 of SINCE YOU SAVED, the 14px risk "Marker" 2:6344, the
 * analyst range's 14px "Ellipse" 2:6401 (its own export: the same circle, its own layer id), and the 12px outline
 * "icon/bookmark" of the EXAMPLE set (2:6462, the deck's Save chip), drawn where the unsaved card names the stock.
 */
const X = {
	chart: "/figma/ref-examples/vector__2-6321.svg",
	bookmarkSaved: "/figma/ref-examples/icon-bookmark__2-6333.svg",
	bookmark: "/figma/ref-examples/icon-bookmark__2-6462.svg",
	marker: "/figma/ref-examples/marker__2-6344.svg",
	ellipse: "/figma/ref-examples/ellipse__2-6401.svg",
} as const;

/** The example frames paint every card #0e1a36 with #12203e insets (the product frames' ticket palette). */
const CARD = "#0e1a36";
const INNER = "#12203e";
const RAIL_TRACK = 328;
const RISK_TRACK = 712;

/** "Frame" 2:6323 / 2:6325 / 2:6327 / 2:6329: each range button hugs its label (Figma's box) with 10px a side. */
const RANGE_WIDTH: Record<string, number> = { "1D": 33, "1W": 36, "1M": 35, "1Y": 31 };
/** The range in words, for the screen-reader status line. */
const RANGE_NAME: Record<string, string> = { "1D": "1 day", "1W": "1 week", "1M": "1 month", "3M": "3 month", YTD: "year to date", "1Y": "1 year" };
/** "Tone · bullish (neutral chip)" 2:6380 / 2:6386: Figma's hug width (label box + 8px a side). */
const TONE_WIDTH: Record<string, number> = { Neutral: 51, Positive: 54, Negative: 59 };
/** A text in Figma's auto-width box: its glyph run rounded up to a whole pixel, left-aligned (Figma "1 / 12" 32, "Save" 32 …). */
const FIT = "w-[calc-size(max-content,round(up,size,1px))] text-left";

/** A px offset authored on a track of the given width, kept at the same fraction when the track stretches. */
const pct = (px: number, of: number) => `${((px / of) * 100).toFixed(4)}%`;

/** The frames' fixed 326 text boxes: the card's width below 1024, never wider than Figma's (R3). */
const BOX_326 = "max-lg:w-full max-lg:max-w-[326px]";

/** The blocks of both columns, built once and placed by `ExampleDetail` in the tree the window's size asks for. */
type Cards = Record<"price" | "chart" | "intro" | "risk" | "numbers" | "news" | "cta" | "analyst" | "compare", ReactNode>;

/**
 * Figma 2:6311 "EXAMPLE · Desktop · Stock detail · Saved (two-column)", 1440 × 1128: the breadcrumb top bar, the price
 * block above the chart, the chart's range buttons top-left, and the analyst view always unfolded in the rail. Two
 * columns of 744 + 40 + 360 from (256, 88), on the live detail data; every card stretches with the real column and the
 * two keep their 744 : 360 ratio. `/stocks/$symbol?variant=example` (`&saved=1` previews the frame's saved state);
 * the product frames keep their own layout. The frame carries no reactions: the controls follow the product's wiring
 * (phone page) for the same layers, see the route.
 *
 * Below 1024 (SPEC R2 / R3 / R6) the two columns become one, exactly as the product StockDetail does: one column of the
 * blocks in the phone frames' section order (page "mobile updated" 1:2496 / 1:3846: price, chart, Since you saved, Risk
 * fit, Numbers that matter, Analyst view, News signal, Compare and learn, the CTA last), RENDERED in that order
 * (`useSizeClass`) so the DOM and the Tab sequence are what the eye sees (the R10 ruling of 2026-10-25); the page is as
 * tall as its content there (the shell follows the window). From 1024 up the tree is the approved two-column one.
 *
 * As on the product page, the one column below 1024 IS the content column of the two-column tree (the rail column is not
 * rendered there) and every block carries a key, so a window crossing 1024 keeps the content column's blocks mounted
 * (React matches keyed siblings of one parent by key) and only inserts or removes the rail's three: the chart's range,
 * the Benchmarks line and the headline dot in use survive the reflow (R10). The rail blocks hold no state.
 */
export function ExampleDetail({ stock, saved, onToggleSaved, onPracticeBuy }: ExampleDetailProps) {
	const size = useSizeClass();
	const compact = size === "phone" || size === "tablet";
	const k = cards(stock, saved, onToggleSaved, onPracticeBuy);
	// the content column's blocks: the approved six from 1024 up, all nine in the phone frames' order below
	const main = compact
		? [k.price, k.chart, k.intro, k.risk, k.numbers, k.analyst, k.news, k.compare, k.cta]
		: [k.price, k.chart, k.intro, k.risk, k.numbers, k.news];
	return (
		<>
			<ExampleTopBar crumb={`Discover  /  ${stock.symbol}`} />
			{/* the 1128 frame: 88 above the columns, the News card ends at 1068, 60 below it; below 1024 the content's own height */}
			<div className="flex min-h-[1040px] items-start justify-center gap-[40px] max-lg:min-h-0" style={{ width: colPlus(10) }}>
				<div className="flex min-w-0 flex-col items-start gap-[14px] overflow-clip" style={{ flex: "744 1 0" }}>
					{main}
				</div>
				{!compact && (
					<div className="flex min-w-0 flex-col items-start gap-[14px] overflow-clip" style={{ flex: "360 1 0" }}>
						{k.cta}
						{k.analyst}
						{k.compare}
					</div>
				)}
			</div>
		</>
	);
}

function Card({ className, style, children }: { className?: string; style?: CSSProperties; children: ReactNode }) {
	return (
		<div className={cn("overflow-clip rounded-[16px]", className)} style={{ background: CARD, ...style }}>
			{children}
		</div>
	);
}

/**
 * "Performance chart" 2:6320: 744 × 220, r16. The line "Vector" 2:6321 (692 × 122) starts at the card's top-left corner.
 * Figma's export is the stroke's own box: the 2.5 stroke overhangs the layer by 0.4117 on the left, 0.2235 on the right,
 * 1.3054 above and 1.1834 below, so the 692.635 × 124.484 file is laid exactly that far out of the layer (and keeps
 * 51.365 of the card's width to its right as the card stretches), and the line lands on the layer with no squeeze. The
 * range row "Frame" 2:6322 sits at (20, 16), 1M selected (#12203e fill, #f2f6fc label). The ranges are a real choice,
 * as on the product chart: the clicked one takes the selected look and the line redraws that range (`useStockChart`:
 * the frame's own line for the frame's range, the STAK API's closes for the others, nothing when a range has no data,
 * announced to screen readers).
 */
function ExampleChart({ stock }: { stock: StockDetailData }) {
	const [range, setRange] = useState(stock.activePeriod);
	const fetched = useStockChart(stock.symbol, range, stock.activePeriod);
	// the frame's line is AAPL's month (2:6321): another company without live closes draws nothing rather than AAPL's shape
	const line: ChartLine = fetched.kind === "design" && !stockDetails[stock.symbol] ? { kind: "none" } : fetched;
	return (
		<Card className="relative h-[220px] w-full">
			{(line.kind === "design" || line.kind === "loading") && (
				// the layer's own 692 x 122 box (stretching with the card), the export laid in it at its sub-pixel offset: an <img>
				// is drawn on whole pixels (Chrome snapped the 692.635 x 124.484 file into 692 x 124 and the line drifted up to
				// 0.37px from Figma's), an SVG <image> keeps the fractions
				<svg aria-hidden="true" className="absolute left-0 top-0 h-[122px] w-[calc(100%-52px)] overflow-visible" viewBox="0 0 692 122" preserveAspectRatio="none">
					<image href={line.kind === "design" ? X.chart : SL.chartDim} x={-0.4117} y={-1.3054} width={692.635} height={124.484} preserveAspectRatio="none" />
				</svg>
			)}
			{line.kind === "live" && (
				// the closes in the vector's box and stroke (#5da8bf, 2.5, centred); the stroke keeps its width when the card stretches
				<svg aria-hidden="true" className="absolute left-0 top-0 h-[122px] w-[calc(100%-52px)] overflow-visible" viewBox="0 0 692 122" preserveAspectRatio="none">
					<polyline points={chartPoints(line.closes)} fill="none" stroke="#5da8bf" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
				</svg>
			)}
			{/* the row clips like Figma's frame, 4px out, so a focused button's ring shows whole */}
			<div role="group" aria-label="Chart range" className="absolute left-[20px] top-[16px] flex items-start gap-[8px] overflow-clip [overflow-clip-margin:4px]">
				{stock.periods.map((per) => {
					const on = per === range;
					return (
						<button
							key={per}
							type="button"
							aria-pressed={on}
							onClick={() => setRange(per)}
							// a plain frame in Figma: no hover or pressed state, the cursor and the focus ring only
							className="flex shrink-0 cursor-pointer items-start overflow-clip rounded-[8px] px-[10px] py-[4px]"
							style={{ width: RANGE_WIDTH[per], ...(on ? { background: INNER } : {}) }}
						>
							<span className={cn("whitespace-nowrap font-geist text-[11px] font-medium leading-[14px]", on ? "text-[#f2f6fc]" : "text-[#819abb]")}>{per}</span>
						</button>
					);
				})}
			</div>
			<p className="sr-only" aria-live="polite">
				{line.kind === "none" ? `No ${RANGE_NAME[range] ?? range} price history to show` : line.kind === "loading" ? `Loading ${RANGE_NAME[range] ?? range} prices` : ""}
			</p>
		</Card>
	);
}

/**
 * "News signal" 2:6366: the move, two headlines (fixed 326 boxes that wrap), the dots, two article cards in view. Its own
 * component: the dot in use is its state, kept whichever tree the card is placed in.
 */
function ExampleNews({ stock }: { stock: StockDetailData }) {
	/*
	 * "Frame 4" 2:6371: one dot per headline, the filled one the dot in use (the frame fills the second, 2:6373, with
	 * articles 1-2 in view). A dot brings its headline in as the second card of the pair (the first card for headline 1),
	 * and turns filled itself, so every dot can be the current one.
	 */
	const [current, setCurrent] = useState(1);
	const articles = stock.news.articles;
	// a refresh can bring fewer headlines than the dot in use: keep the dot and the window inside the list
	const dot = Math.max(0, Math.min(current, articles.length - 1));
	const start = Math.max(0, Math.min(dot - 1, articles.length - 2));
	const visible = articles.slice(start, start + 2);
	return (
		<Card className="relative flex w-full flex-col items-start gap-[12px] px-[16px] py-[14px]">
			<h2 className="whitespace-nowrap font-sora text-[15px] font-semibold leading-[19px] text-[#f2f6fc]">{stock.news.title}</h2>
			<p className={cn("whitespace-nowrap font-geist text-[11px] font-medium leading-[14px]", stock.news.move.startsWith("▼") ? "text-[#e5484d]" : "text-[#2fd08a]")}>{stock.news.move}</p>
			{stock.news.lines.map((l) => (
				<p key={l} className={cn("w-[45.787%] font-geist text-[11px] leading-[14px] text-[#819abb]", BOX_326)}>
					{l}
				</p>
			))}
			{/* "Frame 4" (absolute at 291, 101 of the 744 card: 8px dots 4 apart, outlined 1px white inside, the current one
			    filled #d9d9d9); the pager the dots draw, inferred from the layer (no reaction in Figma). Below 1024 the frame's
			    position would land on the wrapped headlines (R6): the dots sit in flow between the headlines and the cards they
			    page, centred in the card. There the dots keep Figma's 8px but stand 8 apart (SPEC R8: at least 8px between
			    adjacent touch targets) and their targets are the dots themselves, 24 tall; at 1440 each dot's transparent 12 x 24
			    margin takes the pointer as before (the 12px pitch leaves no room between them: the frame's own geometry). */}
			{articles.length > 0 && (
				<div className="absolute left-[39.1129%] top-[101px] flex items-center gap-[4px] max-lg:static max-lg:gap-[8px] max-lg:self-center" role="group" aria-label="Headlines">
					{articles.map((a, i) => {
						const on = i === dot;
						return (
							<button
								key={a.source + a.text}
								type="button"
								aria-label={`Headline ${i + 1} of ${articles.length}`}
								aria-current={on ? "true" : undefined}
								onClick={() => setCurrent(i)}
								// the outlined dots' margin is measured from inside their 1px border
								className={cn(
									"relative size-[8px] shrink-0 cursor-pointer rounded-[200px] after:absolute after:content-['']",
									on
										? "bg-[#d9d9d9] after:-inset-x-[2px] after:-inset-y-[8px] max-lg:after:inset-x-0"
										: "border border-solid border-white after:-inset-x-[3px] after:-inset-y-[9px] max-lg:after:-inset-x-px",
								)}
							/>
						);
					})}
				</div>
			)}
			{/* with no articles the card ends on its lines, whose fallback ("No fresh headlines today.") says so once, as the
			    product StockDetail prints it */}
			{/* the pair fills the compact card: side by side on a tablet, one under the other on a phone (R2, R3: cards fill the column) */}
			{visible.length > 0 && (
				<div className="flex w-full items-start gap-[12px] max-sm:flex-col">
					{visible.map((a) => (
						<div
							key={a.source + a.text}
							className="flex w-[28.792%] shrink-0 flex-col items-start gap-[8px] overflow-clip rounded-[12px] p-[12px] max-lg:w-auto max-lg:flex-1 max-sm:w-full max-sm:flex-none"
							style={{ background: INNER }}
						>
							<div className="flex h-[22px] w-full items-center justify-between overflow-clip">
								<p className="whitespace-nowrap font-geist text-[10px] leading-[13px] text-[#819abb]">{a.source}</p>
								{/* the label starts at the chip's 8px padding, as Figma's hug chip places its text box */}
								<div className="flex shrink-0 items-start overflow-clip rounded-[999px] bg-[rgba(255,255,255,0.08)] px-[8px] py-[3px]" style={{ width: TONE_WIDTH[a.tone] }}>
									<p className="whitespace-nowrap font-geist text-[10px] font-medium leading-[13px] text-[#819abb]">{a.tone}</p>
								</div>
							</div>
							{/* 173 of the 181 inner width, growing downwards like the frame's text box */}
							<p className="w-[calc(100%-8px)] font-geist text-[12px] leading-[16px] text-[#f2f6fc]">{a.text}</p>
						</div>
					))}
				</div>
			)}
		</Card>
	);
}

/**
 * The blocks of both columns, each exactly as the frame draws it, in no particular order: `ExampleDetail` places them.
 * Each carries a key (the chart's names the stock too, so another symbol starts on its own range): the content column
 * keeps its blocks across the reflow at 1024 by those keys.
 */
function cards(stock: StockDetailData, saved: boolean, onToggleSaved: () => void, onPracticeBuy: () => void): Cards {
	const down = stock.change.startsWith("▼");
	const an = stock.analyst;
	return {
		/* "Frame" 2:6316: ticker line, price, today's move, 4 apart; the ticker line names the page (h1 for assistive tech) */
		price: (
			<div key="price" className="flex flex-col items-start gap-[4px] overflow-clip whitespace-nowrap">
				<h1 className="font-geist text-[12px] leading-[16px] text-[#819abb]">{stock.ticker}</h1>
				<p className="font-sora text-[34px] font-semibold leading-[43px] text-[#f2f6fc]">{stock.price}</p>
				<p className={cn("font-geist text-[13px] font-medium leading-[17px]", down ? "text-[#e5484d]" : "text-[#2fd08a]")}>{stock.change}</p>
			</div>
		),

		chart: <ExampleChart key={`chart:${stock.symbol}`} stock={stock} />,

		/* "Since you saved" 2:6331 (px 16, py 14, 12 apart; the body a fixed 326 box that wraps). The frame draws the saved
		   state; the unsaved one names the stock the way the product's "Save intro" does (NOT SAVED YET, the outline glyph) */
		intro: (
			<Card key="intro" className="flex w-full flex-col items-start gap-[12px] px-[16px] py-[14px]">
				{/* "Frame" 2:6332: 16 tall (the +4.6% line box), in both states, so the card keeps Figma's 84 and nothing below moves */}
				<div className="flex h-[16px] items-center gap-[8px] overflow-clip">
					<img alt="" src={saved ? X.bookmarkSaved : X.bookmark} className="size-[12px] shrink-0" />
					<p className="whitespace-nowrap font-geist text-[10px] font-medium leading-[13px] tracking-[0.8px] text-[#819abb]">
						{saved ? stock.saveIntro.saved : stock.saveIntro.unsaved}
					</p>
					{saved && <p className="whitespace-nowrap font-geist text-[12px] font-medium leading-[16px] text-[#2fd08a]">{stock.saveIntro.delta}</p>}
				</div>
				<p className={cn("w-[45.787%] font-geist text-[11px] leading-[14px] text-[#819abb]", BOX_326)}>{stock.saveIntro.body}</p>
			</Card>
		),

		/* "Risk fit" 2:6338 */
		risk: (
			<Card key="risk" className="flex w-full flex-col items-start gap-[12px] px-[16px] py-[14px]">
				<div className="flex h-[24px] w-full items-center justify-between overflow-clip">
					<h2 className="whitespace-nowrap font-sora text-[15px] font-semibold leading-[19px] text-[#f2f6fc]">{stock.risk.title}</h2>
					{/* "Badge · Matches you" 2:6341: the label in Figma's 66 box, 10px a side */}
					<div className="flex items-start overflow-clip rounded-[999px] bg-[rgba(93,168,191,0.12)] px-[10px] py-[4px]">
						<p className="whitespace-nowrap font-geist text-[11px] font-medium leading-[14px] text-[#a6e4f7]" style={{ minWidth: stock.risk.badgeW }}>
							{stock.risk.badge}
						</p>
					</div>
				</div>
				<div className="relative h-[8px] w-full overflow-clip rounded-[4px]" style={{ background: INNER }}>
					<img alt="" src={X.marker} className="absolute top-[-3px] size-[14px]" style={{ left: pct(stock.risk.markerLeft, RISK_TRACK) }} />
				</div>
				{/* "Frame" 2:6345: Low / High spaced out, each an auto-width box rounded up to a whole pixel (20 / 21), so "High"
				    ends on the track's right edge at Figma's 963 rather than Chrome's 20.88 run */}
				<div className="flex h-[14px] w-full items-start justify-between overflow-clip whitespace-nowrap font-geist text-[10px] leading-[13px] text-[#819abb]">
					<p className={FIT}>{stock.risk.low}</p>
					<p className={FIT}>{stock.risk.high}</p>
				</div>
				<p className="whitespace-nowrap font-geist text-[11px] leading-[14px] text-[#819abb] max-lg:whitespace-normal">{stock.risk.note}</p>
			</Card>
		),

		/* "Numbers that matter" 2:6349 (the stat tiles reveal the frame's hidden "Benchmarks" line 2:6364) */
		numbers: (
			<Card key="numbers" className="flex w-full flex-col items-start gap-[12px] whitespace-nowrap px-[16px] py-[14px]">
				<h2 className="font-sora text-[15px] font-semibold leading-[19px] text-[#f2f6fc]">{stock.numbers.title}</h2>
				<StatGrid stats={stock.numbers.stats} footer={stock.numbers.footer} benchmarks={stock.numbers.benchmarks} inner={INNER} />
			</Card>
		),

		news: <ExampleNews key="news" stock={stock} />,

		/* "CTA card" 2:6390: Practice buy (the canon, 328 × 52), the 44px "Save" row, the cash line, 10 apart; the last
		   card of the stacked page, as the phone frames place Save / Practice buy */
		cta: (
			<Card key="cta" className="flex w-full flex-col items-start gap-[10px] p-[16px]">
				<PrimaryButton onClick={onPracticeBuy}>{stock.cta.buy}</PrimaryButton>
				{/*
				 * "Save" 2:6393: 44 tall, r6, a 1px INSIDE stroke of white at 14 %, Sora 13 #819abb centred in Figma's 32 box. The
				 * button does what it says: Save, or Unsave once the stock is saved, as the product's saved frames print it
				 * (2:3891 / 2:3732; coordinator's ruling 2026-10-18: the EXAMPLE frames' "Save" under SINCE YOU SAVED is not
				 * followed). Its radius stays 6 under the ticket too (2:6393; 2:6568 draws 14, ruled the same day). A plain
				 * frame: no hover or pressed look.
				 */}
				<button
					type="button"
					onClick={onToggleSaved}
					className="flex h-[44px] w-full cursor-pointer items-center justify-center overflow-clip rounded-[6px] shadow-[inset_0_0_0_1px_rgba(255,255,255,0.14)]"
				>
					<span className={cn("whitespace-nowrap font-sora text-[13px] leading-[16px] text-[#819abb]", FIT)}>{saved ? stock.cta.unsave : stock.cta.save}</span>
				</button>
				<p className="whitespace-pre font-geist text-[11px] leading-[14px] text-[#819abb] max-lg:whitespace-pre-wrap">{stock.cta.cash}</p>
			</Card>
		),

		/* "Analyst view" 2:6396, unfolded (between Numbers that matter and News signal in the stacked page) */
		analyst: (
			<Card key="analyst" className="flex w-full flex-col items-start gap-[12px] px-[16px] py-[14px]">
				<h2 className="whitespace-nowrap font-sora text-[15px] font-semibold leading-[19px] text-[#f2f6fc]">{an?.title ?? "Analyst view"}</h2>
				{!an ? (
					<p className="whitespace-nowrap font-geist text-[11px] font-medium leading-[14px] text-[#819abb]">No analyst coverage yet</p>
				) : (
					<>
						<p className="whitespace-nowrap font-geist text-[10px] leading-[13px] tracking-[0.8px] text-[#819abb]">{an.rangeLabel}</p>
						{/* "Range track" 2:6399: the 180 fill (#5da8bf 55 %) and the "Ellipse" 2:6401 at 173 of the 328 track */}
						<div className="relative h-[8px] w-full overflow-clip rounded-[4px]" style={{ background: INNER }}>
							<div className="absolute left-0 top-0 h-[8px] rounded-[4px] bg-[rgba(93,168,191,0.55)]" style={{ width: pct(an.rangeFill, RAIL_TRACK) }} />
							<img alt="" src={X.ellipse} className="absolute top-[-3px] size-[14px]" style={{ left: pct(an.rangeMarker, RAIL_TRACK) }} />
						</div>
						{/*
						 * "Frame" 2:6402: Low / Avg / High, spaced out. Each column hugs its figure (2:6403 / 2:6406 / 2:6409: 28 / 31 / 32
						 * wide, the figure's own box) and aligns its label left / centre / right. Figma's text boxes are left-aligned
						 * runs on whole pixels: the labels' boxes are their runs rounded up (Low 20, Avg 18, High 21, so Avg starts
						 * 6.5 into its column and High 11), the figures fill their column (so "$248" starts at the column's 1202.5,
						 * not centred by Chrome's 29.9 run); a live figure without authored boxes hugs its rounded-up run.
						 */}
						<div className="flex h-[30px] w-full items-start justify-between overflow-clip whitespace-nowrap">
							{[an.low, an.avg, an.high].map(([k, v], i) => (
								<div
									key={k}
									className={cn("flex flex-col gap-px overflow-clip", i === 0 ? "items-start" : i === 1 ? "items-center" : "items-end")}
									style={{ minWidth: an.boxes?.cols[i] }}
								>
									<p className={cn("font-geist text-[10px] leading-[13px] text-[#819abb]", FIT)}>{k}</p>
									<p className={cn("text-left font-geist text-[12px] font-medium leading-[16px] text-[#f2f6fc]", !an.boxes && FIT)} style={an.boxes ? { width: an.boxes.cols[i] } : undefined}>
										{v}
									</p>
								</div>
							))}
						</div>
						<p className={cn("whitespace-nowrap font-geist text-[11px] font-medium leading-[14px]", an.upside.startsWith("↓") ? "text-[#e5484d]" : "text-[#2fd08a]")}>{an.upside}</p>
						<p className="whitespace-nowrap font-geist text-[10px] font-medium leading-[13px] tracking-[0.8px] text-[#819abb]">{an.consensusLabel}</p>
						{/* "Consensus bar" 2:6414: the 212 fill of the 328 bar */}
						<div className="relative h-[8px] w-full overflow-clip rounded-[4px]" style={{ background: INNER }}>
							<div className="absolute left-0 top-0 h-[8px] rounded-[4px] bg-[#2fd08a]" style={{ width: pct(an.consensusFill, RAIL_TRACK) }} />
						</div>
						{/* "Counts" 2:6416, spaced out in Figma's boxes (49 / 38 / 30) */}
						<div className="flex h-[16px] w-full items-start justify-between overflow-clip whitespace-nowrap font-geist text-[11px] font-medium leading-[14px]">
							{an.counts.map((t, i) => (
								<p key={t} className={i === 0 ? "text-[#2fd08a]" : "text-[#819abb]"} style={{ minWidth: an.boxes?.counts[i] }}>
									{t}
								</p>
							))}
						</div>
						<p className="whitespace-nowrap font-geist text-[10px] font-medium leading-[13px] tracking-[0.8px] text-[#819abb]">{an.recentLabel}</p>
						{/* the rows (38 tall, Goldman Sachs hugs at 34): the rating and target right-anchored in Figma's boxes */}
						{an.actions.map((a) => (
							<div
								key={a.firm}
								className={cn(
									"flex w-full items-center justify-between overflow-clip whitespace-nowrap rounded-[10px] px-[12px] py-[9px] font-geist font-medium max-lg:h-auto max-lg:min-h-[38px] max-lg:flex-wrap max-lg:gap-x-[12px] max-lg:gap-y-[8px] max-lg:whitespace-normal",
									!a.hug && "h-[38px]",
								)}
								style={{ background: INNER }}
							>
								<p className="text-[12px] leading-[16px] text-[#f2f6fc]">{a.firm}</p>
								<div className="flex items-center gap-[10px] overflow-clip">
									<p className={cn("text-[11px] leading-[14px]", a.rating === "Buy" ? "text-[#2fd08a]" : "text-[#819abb]")} style={{ minWidth: an.boxes?.rating[a.rating] }}>
										{a.rating}
									</p>
									<p className="text-[12px] leading-[16px] text-[#f2f6fc]" style={{ minWidth: an.boxes?.target }}>
										{a.target}
									</p>
								</div>
							</div>
						))}
					</>
				)}
			</Card>
		),

		/* "Compare teaser" 2:6446: no reaction and no destination frame in Figma, so it stays a static card (after News
		   signal in the stacked page) */
		compare: (
			<Card key="compare" className="flex h-[52px] w-full items-center justify-between whitespace-nowrap px-[16px] py-[14px] max-lg:h-auto max-lg:min-h-[52px] max-lg:gap-[12px] max-lg:whitespace-normal">
				<div className="flex flex-col items-start gap-[2px] overflow-clip">
					<h2 className="font-sora text-[14px] font-semibold leading-[18px] text-[#f2f6fc]">{stock.compare.title}</h2>
					<p className="font-geist text-[11px] leading-[14px] text-[#819abb]">{stock.compare.sub}</p>
				</div>
				{/* "›" 2:6450: a 5-wide auto-width box at the card's right padding (1379), not Chrome's 4.88 run */}
				<p className={cn("font-geist text-[14px] font-medium leading-[18px] text-[#819abb]", FIT)}>›</p>
			</Card>
		),
	};
}
