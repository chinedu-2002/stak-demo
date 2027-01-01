import { createFileRoute, Link } from "@tanstack/react-router";
import { col, useSizeClass } from "@/app/FitCanvas";
import { type AllocationRow, type CollectionGroup, countLabel, useCollections } from "@/app/live/collections";
import { useDeck } from "@/app/live/deck";
import { useShowcase } from "@/app/live/showcase";
import { MS } from "@/app/mystak/assets";
import {
	ALLOCATION_DOTS,
	ALLOCATION_TRACK,
	COLLECTION_ICONS,
	DEFAULT_RANGE,
	DISCOVER_CTA,
	EMPTY,
	FRAME_BOTTOM,
	INSIGHT_HEADING,
	OVERVIEW,
	RANGES,
	type Range,
	SHOWCASE,
} from "@/app/mystak/data";
import { PerformanceCard } from "@/app/mystak/PerformanceCard";
import { PrimaryButton } from "@/app/ui/Button";
import { cn } from "@/lib/utils";

type MyStakSearch = { state?: "empty"; range?: Range };

export const Route = createFileRoute("/_app/my-stak/")({
	validateSearch: (search: Record<string, unknown>): MyStakSearch => ({
		state: search.state === "empty" ? "empty" : undefined,
		// the performance card's selected tab (2:4804); absent = 3M, the tab the frame selects
		range: RANGES.includes(search.range as Range) && search.range !== DEFAULT_RANGE ? (search.range as Range) : undefined,
	}),
	component: MyStakPage,
});

/**
 * The collection grid below 1024 (SPEC R2 / R3): Figma's cards (2:4748 …, 265.5 wide at 1440) fill the column, two per
 * row where two fit (a card needs 240: its 19 padding, the 55.851 icon, the 16 gaps, "Green Energy" at 14.03 and the
 * chevron), else one per row; never more than the frame's two columns. 16 gaps as the frame's (2:4748 -> 2:4754).
 */
const COMPACT_COLLECTION_COLUMNS = "repeat(auto-fill, minmax(min(100%, max(240px, calc(50% - 8px))), 1fr))";

function Header() {
	return (
		<div className="flex flex-col items-start gap-[4px] overflow-clip whitespace-nowrap max-lg:max-w-full max-lg:whitespace-normal">
			<h1 className="font-sora text-[26px] font-semibold leading-[33px] text-[#f2f6fc]">{OVERVIEW.title}</h1>
			<p className="font-geist text-[13px] leading-[17px] text-[#819abb]">{OVERVIEW.subtitle}</p>
		</div>
	);
}

/**
 * Figma 2:1830 "Desktop · My STAK · Empty" (10 States): the header, then a 640px stage with the empty-box block.
 * Below 1024 (SPEC R3 / R6) the body text fills the column up to its 460, the stage is the window's remaining height
 * (the phone top bar / tablet band, the header, the 38 gap and the shell's 32 bottom gutter taken out: the block stays
 * centred in what is left, as the phone frame 1:6002 centres its empty state) and the frame's bottom padding goes
 * (the shell's own gutter ends the page there, CORE-API section 4).
 */
function MyStakEmpty({ remaining }: { remaining: number }) {
	return (
		<div className="flex flex-col items-start gap-[38px] max-lg:pb-0!" style={{ width: col(932), paddingBottom: FRAME_BOTTOM.empty }}>
			<Header />
			<div className="flex h-[640px] w-full flex-col items-center justify-center overflow-clip max-lg:h-auto max-lg:min-h-[calc(100svh-212px)] max-sm:min-h-[calc(100svh-204px)]">
				<div className="flex flex-col items-center overflow-clip">
					{/* 2:1838: a 121.143 x 151 box; the export (2:1839) runs past it for the blurred base shadow */}
					<div className="relative h-[151px] w-[121.143px]">
						<img alt="" src={MS.emptyBox} className="absolute left-[-5.26px] top-0 block h-[165.355px] w-[135.091px] max-w-none" />
					</div>
					<div className="h-[28px] w-[10px]" />
					<p className="whitespace-nowrap text-center font-sora text-[26px] font-semibold leading-[33px] text-white">{EMPTY.title}</p>
					<div className="size-[10px]" />
					<p className="w-[460px] text-center font-geist text-[15px] leading-[22px] text-[#819abb] max-lg:w-full max-lg:max-w-[460px]">{EMPTY.body}</p>
					<div className="h-[28px] w-[10px]" />
					{/* "Go to today's deck": no prototype wiring on either page; the label names the deck (/discover), reached
					    at once like every page-to-page edge of the prototype */}
					<Link to="/discover" viewTransition={false} className="block w-[240px]">
						<PrimaryButton as="span">{EMPTY.cta}</PrimaryButton>
					</Link>
					<div className="h-[14px] w-[10px]" />
					<p className="whitespace-nowrap text-center font-geist text-[13px] leading-[17px] text-[#819abb] max-lg:max-w-full max-lg:whitespace-normal">{EMPTY.caption(remaining)}</p>
				</div>
			</div>
		</div>
	);
}

/**
 * Figma 2:4667 "Desktop · My STAK Overview · synced" (1440x1096): 547px main column + 350px rail.
 * Everything on it is read from the saves: the collections and their counts, the move across them over the
 * selected range, the best and worst movers, the allocation and the "Your read" insight.
 *
 * Below 1024 (SPEC R2: a two-column row stacks) the two columns become ONE column of the same pieces, 20 apart, in the
 * SECTION ORDER of the phone frame of this screen (page "mobile updated" 1:3501 "My STAK Overview · corrected", read
 * 2026-10-25: Collections and the grid, Add more, Your read, the performance card, Breakdown and the allocation, the
 * Discover CTA; its visuals are not used). The sections are RENDERED in that order (`useSizeClass`), so the DOM, the
 * reading order and the Tab sequence are the order the eye sees (the R10 ruling of 2026-10-25: never a CSS `order`
 * that leaves the keyboard jumping backwards); the focus order inside each section stays as at 1440. Every card fills
 * the column (R3); Add more keeps its 350 as a maximum, centred like the phone frame centres it. From 1024 up the tree
 * is the approved two-column one, element for element.
 */
function MyStakPage() {
	const { state, range = DEFAULT_RANGE } = Route.useSearch();
	const navigate = Route.useNavigate();
	const c = useCollections();
	const deck = useDeck();
	const remaining = Math.max(0, deck.total - deck.decided.size);
	/** the untouched demo persona shows the frame's own figures (live/showcase.ts) */
	const showcase = useShowcase();
	const size = useSizeClass();
	const compact = size === "phone" || size === "tablet";
	if (state === "empty" || c.total === 0) return <MyStakEmpty remaining={remaining} />;
	const allocation = showcase ? SHOWCASE.allocation : c.allocation;
	const insight = showcase ? SHOWCASE.insight : c.insight;
	const rows: CollectionGroup[][] = [];
	for (let i = 0; i < c.visible.length; i += 2) rows.push(c.visible.slice(i, i + 2));
	const setRange = (next: Range) =>
		navigate({
			search: (prev) => ({ ...prev, range: next === DEFAULT_RANGE ? undefined : next }),
			replace: true,
			resetScroll: false,
			viewTransition: false,
		});

	const collections = (
		<div className="flex w-full flex-col items-start gap-[13px]">
			<SectionHeader title={OVERVIEW.collections} size="sm" />
			{/* "grid" / "gr" clip their contents like Figma's frames; while a card has keyboard focus the clip widens by
			    the ring's reach (2px ring at 2px offset) so the ring shows whole; resting pixels are unchanged */}
			{compact ? (
				<div
					className="grid w-full gap-[16px] overflow-clip [&:has(:focus-visible)]:[overflow-clip-margin:4px]"
					style={{ gridTemplateColumns: COMPACT_COLLECTION_COLUMNS }}
				>
					{c.visible.map((g) => (
						<CollectionCard key={g.slug} group={g} />
					))}
				</div>
			) : (
				<div className="flex w-full flex-col items-start gap-[16px] overflow-clip [&:has(:focus-visible)]:[overflow-clip-margin:4px]">
					{rows.map((row) => (
						<div key={row[0]!.slug} className="flex w-full items-start gap-[16px] overflow-clip [&:has(:focus-visible)]:[overflow-clip-margin:4px]">
							{row.map((g) => (
								<CollectionCard key={g.slug} group={g} />
							))}
							{row.length === 1 && <div className="min-w-px flex-1" aria-hidden="true" />}
						</div>
					))}
				</div>
			)}
		</div>
	);
	const performance = (
		<PerformanceCard
			range={range}
			onRange={setRange}
			tickers={c.tickers}
			today={{
				avgChange: c.avgChange,
				best: c.best,
				worst: c.worst,
				count: c.tickers.filter((t) => c.quotes[t]).length,
				live: c.tickers.length > 0 && c.tickers.every((t) => c.quotes[t]?.live === true),
			}}
			showcase={showcase}
		/>
	);
	const insightCard = insight && (
		<div className="flex w-full flex-col items-start gap-[7px] overflow-clip rounded-[14px] bg-[#181f30] p-[16px]">
			<div className="flex items-center gap-[8px] overflow-clip">
				<img alt="" src={MS.sparkle} className="size-[24px]" />
				<span className="whitespace-nowrap font-sora text-[14px] font-semibold leading-[18px] text-white">{INSIGHT_HEADING}</span>
			</div>
			<p className="whitespace-nowrap font-sora text-[15px] font-semibold leading-[19px] text-white max-lg:whitespace-normal">{insight.title}</p>
			<p className="w-full font-geist text-[13px] leading-[19px] text-[#c8d2e0]">{insight.body}</p>
		</div>
	);
	// "Add more": no prototype wiring; saves are added from the deck (/discover), reached at once like every
	// page-to-page edge of the prototype
	const addMore = (
		<Link to="/discover" viewTransition={false} className={cn("block w-full", compact && "mx-auto max-w-[350px]")}>
			<PrimaryButton as="span">
				{/* 2:4676's text box is 64 wide: the label and the plus sit where Figma centres them */}
				<span className="w-[64px]">{OVERVIEW.addMore}</span>
				<img alt="" src={MS.plus} className="size-[14px]" />
			</PrimaryButton>
		</Link>
	);
	const breakdown = (
		<div className="flex w-full flex-col items-start gap-[14px]">
			<SectionHeader title={OVERVIEW.breakdown} size="md" />
			<div className="flex w-full flex-col items-center gap-[16px] overflow-clip rounded-[16px] bg-[#181f30] p-[18px]">
				<p className="whitespace-nowrap font-sora text-[15px] font-semibold leading-[19px] text-white">{OVERVIEW.allocation}</p>
				<img alt="" src={MS.donut} className="size-[150px]" />
				<div className="flex w-full flex-col items-start gap-[12px] overflow-clip">
					{allocation.map((row) => (
						<AllocationLine key={row.key} row={row} labelWidth={showcase ? SHOWCASE.allocationLabelWidths[row.key] : undefined} />
					))}
				</div>
			</div>
		</div>
	);
	// "Discover CTA" / "Start swiping ›": no prototype wiring; the card names the deck (/discover), reached at once;
	// no hover or pressed look (Figma defines none)
	const cta = (
		<Link
			to="/discover"
			viewTransition={false}
			className="flex w-full cursor-pointer flex-col items-start gap-[9px] overflow-clip rounded-[16px] bg-[#69b3ca] p-[18px]"
		>
			<span className="whitespace-nowrap font-geist text-[10px] font-medium leading-[13px] tracking-[0.6px] text-[#0e162b]">{DISCOVER_CTA.eyebrow}</span>
			<span className="whitespace-nowrap font-sora text-[18px] font-semibold leading-[23px] text-[#0e162b]">{DISCOVER_CTA.title}</span>
			<span className="w-full font-geist text-[12px] leading-[17px] text-[#0e162b]">{showcase ? SHOWCASE.discoverBody : DISCOVER_CTA.body(remaining)}</span>
			<span className="flex items-center gap-[4px] overflow-clip whitespace-nowrap pt-[4px] font-geist font-medium">
				<span className="w-[82px] text-[13px] leading-[17px] text-[rgba(10,16,32,0.72)]">{DISCOVER_CTA.cta}</span>
				{/* 2:4739: a decorative glyph inside the link (the label already names the action) */}
				<span aria-hidden="true" className="text-[14px] leading-[18px] text-[#0e162b]">
					›
				</span>
			</span>
		</Link>
	);

	if (compact) {
		return (
			<div className="flex flex-col items-start gap-[38px]" style={{ width: col(932) }}>
				<Header />
				<div className="flex w-full flex-col gap-[20px]">
					{collections}
					{addMore}
					{insightCard}
					{performance}
					{breakdown}
					{cta}
				</div>
			</div>
		);
	}
	return (
		<div className="flex flex-col items-start gap-[38px]" style={{ width: col(932), paddingBottom: FRAME_BOTTOM.overview }}>
			<Header />
			<div className="flex w-full items-start gap-[35px]">
				<div className="flex min-w-0 flex-col items-start gap-[20px]" style={{ flex: "547 1 0" }}>
					<div className="flex w-full flex-col items-end gap-[20px]">
						{collections}
						{performance}
					</div>
					{insightCard}
				</div>

				<div className="mt-[33px] flex min-w-0 flex-col items-end gap-[31px]" style={{ flex: "350 1 0" }}>
					{addMore}
					{breakdown}
					{cta}
				</div>
			</div>
		</div>
	);
}

function SectionHeader({ title, size }: { title: string; size: "sm" | "md" }) {
	return (
		<div className="flex w-full items-center justify-between overflow-clip">
			<h2 className={cn("whitespace-nowrap font-sora font-semibold text-[#d3d3dd]", size === "sm" ? "text-[14.584px] leading-[18px]" : "text-[16px] leading-[20px]")}>
				{title}
			</h2>
			<div className={cn("w-0", size === "sm" ? "h-[18.23px]" : "h-[20px]")} />
		</div>
	);
}

/**
 * "cc" (2:4748 …): the phone prototype opens the collection from this card at once (1:3509 -> 1:3680, instant).
 * No hover or pressed look: Figma defines none for the card.
 */
function CollectionCard({ group }: { group: CollectionGroup }) {
	const icon = COLLECTION_ICONS[group.slug];
	return (
		<Link
			to="/my-stak/$collection"
			params={{ collection: group.slug }}
			viewTransition={false}
			className="flex min-w-px flex-1 cursor-pointer items-center gap-[16px] overflow-clip rounded-[12.467px] bg-[#181f30] p-[19px]"
		>
			<img alt="" src={icon.icon} className="shrink-0 object-cover" style={{ width: icon.iconSize, height: icon.iconSize }} />
			<span className="flex min-w-px flex-1 flex-col items-start gap-[3px] overflow-clip whitespace-nowrap">
				<span className="font-sora text-[14.026px] font-semibold leading-[18px] text-white">{group.name}</span>
				<span className="font-geist text-[10.909px] leading-[14px] text-[#819abb]">{group.countLabel}</span>
			</span>
			{/* 2:4753 …: a decorative glyph inside the link (the name and the count are the card's accessible name) */}
			<span aria-hidden="true" className="w-[9px] whitespace-nowrap font-geist text-[24.823px] leading-[32px] text-[#5c6b85]">
				›
			</span>
		</Link>
	);
}

/** "sector" (2:4693 …): the bar is a share of the 314px track (2:4699), so it keeps its proportion when the rail widens. */
function AllocationLine({ row, labelWidth }: { row: AllocationRow; labelWidth?: number }) {
	const dot = ALLOCATION_DOTS[row.slug];
	return (
		<div className="flex w-full flex-col items-start gap-[6px] overflow-clip">
			<div className="flex w-full items-center justify-between overflow-clip max-lg:flex-wrap max-lg:gap-x-[12px] max-lg:gap-y-[4px]">
				<div className="flex items-center gap-[8px] overflow-clip">
					{dot ? <img alt="" src={dot} className="size-[9px]" /> : <span className="size-[9px] rounded-full" style={{ backgroundColor: row.color }} />}
					<span className="whitespace-nowrap font-geist text-[13px] leading-[17px] text-white">{row.name}</span>
				</div>
				<span className="whitespace-nowrap font-geist text-[12px] font-medium leading-[16px] text-[#819abb]" style={labelWidth ? { width: labelWidth } : undefined}>
					{row.share}% · {countLabel(row.count)}
				</span>
			</div>
			<div className="relative h-[7px] w-full overflow-clip rounded-[4px] bg-[#2a3346]">
				<div
					className="absolute left-0 top-0 h-[7px] rounded-[4px] transition-[width] duration-300"
					style={{ width: `${(row.width / ALLOCATION_TRACK) * 100}%`, backgroundColor: row.color }}
				/>
			</div>
		</div>
	);
}
