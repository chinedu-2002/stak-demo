import { type CSSProperties, type ReactNode, useId } from "react";
import { BackCrumb } from "@/app/discover/BackCrumb";
import { GhostButton } from "@/app/discover/Button";
import { PrimaryButton } from "@/app/ui/Button";
import { colPlus, useSizeClass } from "@/app/FitCanvas";
import { cn } from "@/lib/utils";
import { S } from "./assets";
import type { StockDetailData } from "./data";
import { PerformanceChart } from "./PerformanceChart";
import { StatGrid } from "./StatGrid";
import { MORPH } from "./transitions";

/**
 * How the page is painted:
 * - `base`: cards and tiles #181f30, as in every frame without a ticket, and under the sheet of 2:5247;
 * - `dim`: under the ticket of 2:4007 / 2:4161 / 2:5402, cards #0e1a36, tiles, articles and tracks #12203e.
 */
export type StockTone = "base" | "dim";

export type StockDetailProps = {
	stock: StockDetailData;
	saved: boolean;
	open: boolean;
	tone: StockTone;
	from: "discover" | "my-stak";
	onBack: () => void;
	onToggleSaved: () => void;
	onToggleOpen: () => void;
	onPracticeBuy: () => void;
};

type Colors = { card: string; inner: string; track: string };

/**
 * The risk track is #293144 on a Discover entry (2:3457 … 2:3891) and the card's own #181f30 on a saved My STAK
 * entry (2:4970 / 2:5130 / 2:5247), where only its marker shows; under the ticket it is #12203e.
 */
const colorsFor = (tone: StockTone, myStakSaved: boolean): Colors =>
	tone === "dim"
		? { card: "#0e1a36", inner: "#12203e", track: "#12203e" }
		: { card: "#181f30", inner: "#181f30", track: myStakSaved ? "#181f30" : "#293144" };

/** Figma's widths for the news tone chips (label box = text width rounded, plus 8px a side). */
const TONE_WIDTH: Record<string, number> = { Neutral: 51, Positive: 54, Negative: 59 };

/** A px offset authored on a track of the given width, kept at the same fraction when the track stretches. */
const pct = (px: number, of: number) => `${((px / of) * 100).toFixed(4)}%`;

/** A text in Figma's auto-width box: its glyph run rounded up to a whole pixel, left-aligned (as the ticket's labels). */
const FIT = "w-[calc-size(max-content,round(up,size,1px))] text-left";

/** Fixed 326 text boxes of the frames (news lines, benchmarks): the column's width below 1024, never wider than Figma's (R3). */
const BOX_326 = "max-lg:w-full max-lg:max-w-[326px]";

/** The eight cards of the page, built once and placed by `StockDetail` in the tree the window's size asks for. */
type Cards = Record<"chart" | "intro" | "risk" | "numbers" | "news" | "cta" | "analyst" | "compare", ReactNode>;

/**
 * Stock detail (Figma "Desktop · Stock detail · …", 1440 × 1200). Two columns, 744 + 40 + 360.
 * Entered from Discover the back block floats at (1, −44) and the columns start 72px into the
 * content box; a SAVED stock entered from My STAK flows top-down instead (back, 24px gap, columns:
 * 2:4970 / 2:5130 / 2:5247 put the cards at y 204), while the unsaved My STAK ticket frame 2:5402
 * keeps the floating back block (cards at y 160) like every Discover frame.
 *
 * Below 1024 (SPEC R2 / R3 / R6; CORE-API: a 744 : 360 row stacks) the page is as tall as its content (the shell follows
 * the window, CORE-API section 4) and the two columns become ONE column of the eight cards, the column's width, 14 apart,
 * in the SECTION ORDER of the phone frames of these screens (page "mobile updated" 1:2496 / 1:2685 / 1:3846 / 1:4035,
 * their "Modules" group read 2026-10-25: Price + chart, Since you saved, Risk fit, Numbers that matter, Analyst view,
 * News signal, Compare and learn, then the CTA last: Save / Practice buy with the cash line). The cards are RENDERED in
 * that order (`useSizeClass`), so the DOM, the reading order and the Tab sequence are the order the eye sees (the R10
 * ruling of 2026-10-25: never a CSS `order` that leaves the keyboard jumping backwards); the focus order inside each card
 * stays as at 1440. From 1024 up the tree is the approved two-column one, card for card.
 *
 * The one column below 1024 IS the content column of the two-column tree (the same element, the rail column is simply
 * not rendered there), and every card carries a key: when the window crosses 1024 React keeps the content column's cards
 * mounted and only inserts or removes the rail's three (keyed siblings of one parent are matched by key, not rebuilt), so
 * what the person did on the page survives the reflow (R10: a chart range they chose, a Benchmarks line they revealed,
 * the focus they hold in those cards; the analyst view's open state is the route's). The rail cards (CTA, Analyst view,
 * Compare) hold no state of their own. (The headlines row's sideways scroll offset is the one thing Chrome may trim at
 * the crossing: for one frame the window's new media query meets the canvas's previous `--stak-vw`, the row is briefly
 * wider than its content allows and the offset is clamped; measured 120 -> 25 at 1100 -> 800.)
 *
 * On a tablet the Discover entry keeps its floating back block at y 44 (the 88 top band is there as on the desktop) over
 * the column in flow at y 160; on a phone the back block goes into flow too (R6: the phone top bar covers the desktop's
 * top band), 24 above the cards as the My STAK entry flows it.
 */
export function StockDetail(p: StockDetailProps) {
	const c = colorsFor(p.tone, p.from === "my-stak" && p.saved);
	const crumb = p.from === "my-stak" ? `My STAK  /  ${p.stock.symbol}` : `Discover  /  ${p.stock.symbol}`;
	// the analyst card's disclosure: both toggle buttons announce their state and name the panel they unfold
	const panelId = useId();
	const size = useSizeClass();
	const compact = size === "phone" || size === "tablet";
	const k = cards(p, c, panelId);
	// the content column's cards: the approved five from 1024 up, all eight in the phone frames' order below
	const main = compact ? [k.chart, k.intro, k.risk, k.numbers, k.analyst, k.news, k.compare, k.cta] : [k.chart, k.intro, k.risk, k.numbers, k.news];
	const columns = (
		<div className="flex items-start justify-center gap-[40px]" style={{ width: colPlus(10) }}>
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
	);
	if (p.from === "my-stak" && p.saved) {
		return (
			<div className="flex min-h-[1112px] flex-col items-start gap-[24px] max-lg:min-h-0">
				<BackCrumb crumb={crumb} onBack={p.onBack} className={MORPH.back} />
				{columns}
			</div>
		);
	}
	return (
		<div className="relative min-h-[1112px] max-lg:min-h-0 max-sm:flex max-sm:flex-col max-sm:items-start max-sm:gap-[24px]">
			<BackCrumb crumb={crumb} onBack={p.onBack} className={cn("absolute left-[1px] top-[-44px] max-sm:static", MORPH.back)} />
			<div className="absolute left-0 top-[72px] max-lg:static max-lg:pt-[72px] max-sm:pt-0">{columns}</div>
		</div>
	);
}

function Card({ className, style, children, c }: { className?: string; style?: CSSProperties; children: ReactNode; c: Colors }) {
	return (
		<div className={cn("overflow-clip rounded-[16px]", className)} style={{ background: c.card, ...style }}>
			{children}
		</div>
	);
}

/**
 * The cards of both columns, each exactly as its frame draws it, in no particular order: `StockDetail` places them. Each
 * carries a key (the chart's names the stock too, so another symbol starts on its own range): the content column keeps
 * its cards across the reflow at 1024 by those keys.
 */
function cards({ stock, saved, open, onToggleSaved, onToggleOpen, onPracticeBuy }: StockDetailProps, c: Colors, panelId: string): Cards {
	const an = stock.analyst;
	return {
		/* Performance chart (the range buttons switch the line) */
		chart: <PerformanceChart key={`chart:${stock.symbol}`} stock={stock} card={c.card} selected={c.inner} />,

		/* Save intro (its one-line body wraps in the narrower compact card: R9, nothing cut) */
		intro: saved ? (
			<Card key="intro" c={c} className={cn("flex w-full flex-col items-start gap-[10px] px-[16px] py-[12px]", MORPH.intro)}>
				<div className="flex items-center gap-[8px] overflow-clip">
					<img alt="" src={S.bookmarkSaved} className="size-[12px]" />
					<p className="whitespace-nowrap font-geist text-[10px] font-medium leading-[13px] tracking-[0.8px] text-[#819abb]">
						{stock.saveIntro.saved}
					</p>
					<p className="whitespace-nowrap font-geist text-[12px] font-medium leading-[16px] text-[#2fd08a]">{stock.saveIntro.delta}</p>
				</div>
				<p className="whitespace-nowrap font-geist text-[11px] leading-[14px] text-[#819abb] max-lg:whitespace-normal">{stock.saveIntro.body}</p>
			</Card>
		) : (
			<Card key="intro" c={c} className={cn("flex w-full flex-col items-start px-[16px] py-[12px]", MORPH.intro)}>
				<div className="flex h-[22px] w-full items-center justify-between overflow-clip">
					<div className="flex items-center gap-[8px] overflow-clip">
						<img alt="" src={S.bookmark} className="size-[12px]" />
						<p className="whitespace-nowrap font-geist text-[10px] font-medium leading-[13px] tracking-[0.8px] text-[#819abb]">
							{stock.saveIntro.unsaved}
						</p>
					</div>
				</div>
				<p className="whitespace-nowrap font-geist text-[11px] leading-[14px] text-[#819abb] max-lg:whitespace-normal">{stock.saveIntro.body}</p>
			</Card>
		),

		/* Risk fit */
		risk: (
			<Card key="risk" c={c} className={cn("flex w-full flex-col items-start gap-[12px] px-[16px] py-[14px]", MORPH.risk)}>
				<div className="flex h-[24px] w-full items-center justify-between overflow-clip">
					<p className="whitespace-nowrap font-sora text-[15px] font-semibold leading-[19px] text-[#f2f6fc]">{stock.risk.title}</p>
					<div className="flex items-start overflow-clip rounded-[999px] bg-[rgba(93,168,191,0.12)] px-[10px] py-[4px]">
						<p className="whitespace-nowrap font-geist text-[11px] font-medium leading-[14px] text-[#a6e4f7]" style={{ minWidth: stock.risk.badgeW }}>
							{stock.risk.badge}
						</p>
					</div>
				</div>
				<div className="relative h-[8px] w-full overflow-clip rounded-[4px]" style={{ background: c.track }}>
					<img alt="" src={S.marker} className="absolute top-[-3px] size-[14px]" style={{ left: pct(stock.risk.markerLeft, 712) }} />
				</div>
				<div className="flex h-[14px] w-full items-start justify-between overflow-clip whitespace-nowrap font-geist text-[10px] leading-[13px] text-[#819abb]">
					<p>{stock.risk.low}</p>
					<p>{stock.risk.high}</p>
				</div>
				<p className="whitespace-nowrap font-geist text-[11px] leading-[14px] text-[#819abb] max-lg:whitespace-normal">{stock.risk.note}</p>
			</Card>
		),

		/* Numbers that matter */
		numbers: (
			<Card key="numbers" c={c} className={cn("flex w-full flex-col items-start gap-[12px] whitespace-nowrap px-[16px] py-[14px]", MORPH.numbers)}>
				<p className="font-sora text-[15px] font-semibold leading-[19px] text-[#f2f6fc]">{stock.numbers.title}</p>
				<StatGrid stats={stock.numbers.stats} footer={stock.numbers.footer} benchmarks={stock.numbers.benchmarks} inner={c.inner} />
			</Card>
		),

		/* News signal */
		news: (
			<Card key="news" c={c} className={cn("flex w-full flex-col items-start gap-[12px] px-[16px] py-[14px]", MORPH.news)}>
				<p className="whitespace-nowrap font-sora text-[15px] font-semibold leading-[19px] text-[#f2f6fc]">{stock.news.title}</p>
				<p className={cn("whitespace-nowrap font-geist text-[11px] font-medium leading-[14px]", stock.news.move.startsWith("▼") ? "text-[#e5484d]" : "text-[#2fd08a]")}>{stock.news.move}</p>
				{stock.news.lines.map((l) => (
					// a fixed 326 box that grows downwards (Figma: width FIXED, auto height), as the frames set it
					<p key={l} className={cn("w-[45.787%] font-geist text-[11px] leading-[14px] text-[#819abb]", BOX_326)}>
						{l}
					</p>
				))}
				{/* "Frame 3": the 856-wide article row runs past the card, which cuts the fourth article at its edge. The row
				    scrolls sideways (the phone frame 1:3846 marks it HORIZONTAL); it spans the card edge to edge with the
				    card's 16px inset, so at rest it shows exactly what the frames show. */}
				{/* a tab stop with a name, so the row also scrolls from the keyboard (arrow keys); the house focus ring
				    (2px #69b3ca) is drawn inside, where the card's clip cannot cut it */}
				{/* the four cards keep one bottom edge (Figma: four 205 x 102 cards, bottoms level at y 1004). They hug their
				    headlines, so where a wider card lets one headline wrap to fewer lines than its neighbour's (measured at
				    2560: two one-line and two two-line headlines) the row stretches every card to the tallest; at 1440 all four
				    wrap to three lines and nothing changes */}
				<div
					role="region"
					aria-label={`${stock.symbol} headlines`}
					tabIndex={0}
					className="-mx-[16px] flex w-[calc(100%+32px)] items-stretch gap-[12px] overflow-x-auto overscroll-x-contain px-[16px] [scrollbar-width:none] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[#69b3ca] [&::-webkit-scrollbar]:hidden"
				>
					{stock.news.articles.map((a) => (
						// below 1024 each card keeps Figma's own 205 (the row scrolls sideways, R5) instead of a share of a narrow row
						<div
							key={a.source}
							className="flex w-[28.792%] shrink-0 flex-col items-start gap-[8px] overflow-clip rounded-[12px] p-[12px] max-lg:w-[205px]"
							style={{ background: c.inner }}
						>
							<div className="flex h-[22px] w-full items-center justify-between overflow-clip">
								<p className="whitespace-nowrap font-geist text-[10px] leading-[13px] text-[#819abb]">{a.source}</p>
								{/* the label starts at the chip's 8px padding, as Figma's hug chip places its text box */}
								<div className="flex items-start overflow-clip rounded-[999px] bg-[rgba(255,255,255,0.08)] px-[8px] py-[3px]" style={{ width: TONE_WIDTH[a.tone] }}>
									<p className="whitespace-nowrap font-geist text-[10px] font-medium leading-[13px] text-[#819abb]">{a.tone}</p>
								</div>
							</div>
							{/* 173 of the 181 inner width, growing downwards like the frames' text box */}
							<p className="w-[calc(100%-8px)] font-geist text-[12px] font-normal leading-[16px] text-[#f2f6fc]">{a.text}</p>
						</div>
					))}
				</div>
			</Card>
		),

		/* CTA card (the last card of the stacked page, as the phone frames place Save / Practice buy) */
		cta: (
			<Card key="cta" c={c} className={cn("flex w-full flex-col items-start gap-[10px] p-[16px]", MORPH.cta)}>
				<div className="flex w-full flex-col items-start gap-[10px]">
					{saved ? (
						<>
							<PrimaryButton onClick={onPracticeBuy}>{stock.cta.buy}</PrimaryButton>
							<GhostButton onClick={onToggleSaved}>{stock.cta.unsave}</GhostButton>
						</>
					) : (
						<>
							<PrimaryButton onClick={onToggleSaved}>{stock.cta.save}</PrimaryButton>
							<GhostButton onClick={onPracticeBuy}>{stock.cta.buy}</GhostButton>
						</>
					)}
				</div>
				<p className="whitespace-pre font-geist text-[11px] leading-[14px] text-[#819abb] max-lg:whitespace-pre-wrap">{stock.cta.cash}</p>
			</Card>
		),

		/* Analyst view (between Numbers that matter and News signal in the stacked page) */
		analyst: (
			<Card key="analyst" c={c} className={cn("flex w-full flex-col items-start gap-[12px] px-[16px] py-[14px]", MORPH.analyst)}>
				{!an ? (
					<>
						<p className="whitespace-nowrap font-sora text-[15px] font-semibold leading-[19px] text-[#f2f6fc]">Analyst view</p>
						<p className="whitespace-nowrap font-geist text-[11px] font-medium leading-[14px] text-[#819abb]">No analyst coverage yet</p>
					</>
				) : open ? (
					<>
						<button type="button" onClick={onToggleOpen} aria-expanded={open} aria-controls={panelId} className="flex cursor-pointer items-start">
							<p className="whitespace-nowrap font-sora text-[15px] font-semibold leading-[19px] text-[#f2f6fc]">{an.title}</p>
						</button>
						{/* display: contents — the panel's children stay the card's own flex items, so the layout is untouched */}
						<div id={panelId} className="contents">
							<p className="whitespace-nowrap font-geist text-[10px] leading-[13px] tracking-[0.8px] text-[#819abb]">{an.rangeLabel}</p>
							<div className="relative h-[8px] w-full overflow-clip rounded-[4px]" style={{ background: c.inner }}>
								<div className="absolute left-0 top-0 h-[8px] rounded-[4px] bg-[rgba(93,168,191,0.55)]" style={{ width: pct(an.rangeFill, 328) }} />
								<img alt="" src={S.rangeMarker} className="absolute top-[-3px] size-[14px]" style={{ left: pct(an.rangeMarker, 328) }} />
							</div>
							{/*
							 * "Low / Avg / High" (2:3680-2:3687): three hug columns spread over the 328 row, each as wide as its figure's
							 * text box ($180 28, $248 31, $300 32), the label centred / right-anchored inside it. Figma's boxes are the
							 * glyph run rounded up, glyphs flush left; Chrome's runs measure up to 1.3px narrower, so the figure takes
							 * Figma's box (left-aligned: "$248" lands at x 1202.5, not centred 0.55px right of it) and the label its own
							 * run rounded up to the pixel, which centres and right-anchors it where the frames put it.
							 */}
							<div className="flex h-[30px] w-full items-start justify-between overflow-clip whitespace-nowrap">
								{[an.low, an.avg, an.high].map(([k, v], i) => (
									<div
										key={k}
										className={cn("flex flex-col gap-px overflow-clip", i === 0 ? "items-start" : i === 1 ? "items-center" : "items-end")}
										style={{ minWidth: an.boxes?.cols[i] }}
									>
										<p className={cn("font-geist text-[10px] leading-[13px] text-[#819abb]", FIT)}>{k}</p>
										<p className="font-geist text-[12px] font-medium leading-[16px] text-[#f2f6fc]" style={{ minWidth: an.boxes?.cols[i] }}>
											{v}
										</p>
									</div>
								))}
							</div>
							<p className="whitespace-nowrap font-geist text-[11px] font-medium leading-[14px] text-[#2fd08a]">{an.upside}</p>
							<p className="whitespace-nowrap font-geist text-[10px] font-medium leading-[13px] tracking-[0.8px] text-[#819abb]">
								{an.consensusLabel}
							</p>
							<div className="relative h-[8px] w-full overflow-clip rounded-[4px]" style={{ background: c.inner }}>
								<div className="absolute left-0 top-0 h-[8px] rounded-[4px] bg-[#2fd08a]" style={{ width: pct(an.consensusFill, 328) }} />
							</div>
							<div className="flex h-[16px] w-full items-start justify-between overflow-clip whitespace-nowrap font-geist text-[11px] font-medium leading-[14px]">
								{an.counts.map((t, i) => (
									<p key={t} className={i === 0 ? "text-[#2fd08a]" : "text-[#819abb]"} style={{ minWidth: an.boxes?.counts[i] }}>
										{t}
									</p>
								))}
							</div>
							<p className="whitespace-nowrap font-geist text-[10px] font-medium leading-[13px] tracking-[0.8px] text-[#819abb]">
								{an.recentLabel}
							</p>
							{an.actions.map((a) => (
								<div
									key={a.firm}
									className={cn(
										"flex w-full items-center justify-between overflow-clip whitespace-nowrap rounded-[10px] px-[12px] py-[9px] font-geist font-medium max-lg:h-auto max-lg:min-h-[38px] max-lg:flex-wrap max-lg:gap-x-[12px] max-lg:gap-y-[8px] max-lg:whitespace-normal",
										!a.hug && "h-[38px]",
									)}
									style={{ background: c.inner }}
								>
									<p className="text-[12px] leading-[16px] text-[#f2f6fc]">{a.firm}</p>
									<div className="flex items-center gap-[10px] overflow-clip">
										<p
											className={cn("text-[11px] leading-[14px]", a.rating === "Buy" ? "text-[#2fd08a]" : "text-[#819abb]")}
											style={{ minWidth: an.boxes?.rating[a.rating] }}
										>
											{a.rating}
										</p>
										<p className="text-[12px] leading-[16px] text-[#f2f6fc]" style={{ minWidth: an.boxes?.target }}>
											{a.target}
										</p>
									</div>
								</div>
							))}
						</div>
					</>
				) : (
					<>
						<button type="button" onClick={onToggleOpen} aria-expanded={open} aria-controls={panelId} className="flex w-full cursor-pointer items-start justify-between">
							<p className="whitespace-nowrap font-sora text-[15px] font-semibold leading-[19px] text-[#f2f6fc]">{an.title}</p>
							<img alt="" src={S.caret} className="size-[20px] shrink-0" />
						</button>
						<p className="whitespace-nowrap font-geist text-[11px] font-medium leading-[14px] text-[#2fd08a]">{an.upside}</p>
						{/* the folded panel: present for aria-controls, display: none so the card's gaps ignore it */}
						<div id={panelId} hidden />
					</>
				)}
			</Card>
		),

		/* Compare teaser (after News signal in the stacked page) */
		compare: (
			<Card key="compare" c={c} className={cn("flex h-[52px] w-full items-center justify-between whitespace-nowrap px-[16px] py-[14px] max-lg:h-auto max-lg:min-h-[52px] max-lg:gap-[12px] max-lg:whitespace-normal", MORPH.compare)}>
				<div className="flex flex-col items-start gap-[2px] overflow-clip">
					<p className="font-sora text-[14px] font-semibold leading-[18px] text-[#f2f6fc]">{stock.compare.title}</p>
					<p className="font-geist text-[11px] leading-[14px] text-[#819abb]">{stock.compare.sub}</p>
				</div>
				{open ? (
					<p className="font-geist text-[14px] font-medium leading-[18px] text-[#819abb]">›</p>
				) : (
					<img alt="" src={S.caret} className="size-[20px] shrink-0" />
				)}
			</Card>
		),
	};
}
