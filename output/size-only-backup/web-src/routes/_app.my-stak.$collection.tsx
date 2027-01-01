import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";
import { col } from "@/app/FitCanvas";
import { COLLECTION_DESCRIPTIONS, companyInitial, companyName } from "@/app/live/catalog";
import { useCollections } from "@/app/live/collections";
import { changeShort, money, signedPct } from "@/app/live/format";
import { type Quote, useQuotes } from "@/app/live/quotes";
import { useShowcase } from "@/app/live/showcase";
import { MS } from "@/app/mystak/assets";
import { COLLECTION_ICONS, COLLECTION_PAGE, FRAME_BOTTOM, SHOWCASE } from "@/app/mystak/data";
import { DashedOutline } from "@/app/mystak/DashedOutline";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_app/my-stak/$collection")({
	component: CollectionPage,
});

/**
 * Figma 2:4830 "Desktop · Collection · AI & Tech" (1440x1092): the collection's saves as 300-wide cards,
 * three per row, the dashed "Add stock" tile closing the last row. Prices and moves are today's quotes.
 *
 * Below 1024 (SPEC R3 / R7): the hero block (49.142 % of the frame's column) fills the column up to its 458, the crumb
 * may wrap instead of running past the window, and the card grid keeps the frame's three columns while three fit, then
 * two, then one (a card needs 150: its 20 padding, the 50.4 badge and the widest move "▼ 0.4%" at 16.8); the frame's
 * bottom padding goes (the shell's own 32 gutter ends the page there, CORE-API section 4). The phone frame of this
 * screen (page "mobile updated" 1:3680) keeps the desktop's order: hero, then the grid with the Add card last.
 */
function CollectionPage() {
	const { collection: slug } = Route.useParams();
	const navigate = useNavigate();
	const c = useCollections();
	const group = c.byPath(slug);
	/** the untouched demo persona sees the frame's own AI & Tech collection (2:4830, live/showcase.ts) */
	const showcase = useShowcase();
	const authored = showcase && group ? SHOWCASE.collections[group.slug] : undefined;
	const authoredQuotes = useQuotes(authored ? authored.stocks.map((s) => s.ticker) : []);
	useEffect(() => {
		if (!group) navigate({ to: "/my-stak", replace: true });
	}, [group, navigate]);
	if (!group) return null;

	// 2:4910: the collection's own cover (the card's image fill, transparent around the subject) at 54px, radius 12,
	// straight on the page; Figma draws AI & Tech's, every other collection shows its card icon the same way
	const icon = COLLECTION_ICONS[group.slug].icon;
	const tickers = authored ? authored.stocks.map((s) => s.ticker) : group.tickers;
	const names: Record<string, string> = Object.fromEntries((authored?.stocks ?? []).map((s) => [s.ticker, s.name]));
	const changeWidths: Record<string, number> = Object.fromEntries((authored?.stocks ?? []).map((s) => [s.ticker, s.changeWidth]));
	const quoteOf = (t: string) => authoredQuotes[t] ?? c.quotes[t] ?? null;

	return (
		<div className="flex flex-col items-start gap-[37px] max-lg:pb-0!" style={{ width: col(932), paddingBottom: FRAME_BOTTOM.collection }}>
			<div className="flex flex-col items-start gap-[31px]">
				{/* "Back" (2:4904): the phone prototype sends it to the overview at once (1:3697 -> 1:3501, instant); Figma
				    defines no hover or pressed look for it (no variant, no "change to"), so none is drawn */}
				<Link
					to="/my-stak"
					viewTransition={false}
					aria-label={COLLECTION_PAGE.back}
					className="flex size-[40px] cursor-pointer items-center justify-center overflow-clip rounded-[20px] bg-[#192238]"
				>
					<img alt="" src={MS.back} className="size-[22px]" width={22} height={22} />
				</Link>
				<p className="whitespace-pre font-geist text-[16px] font-medium leading-[21px] text-[#819abb] max-lg:whitespace-pre-wrap">{COLLECTION_PAGE.crumb(group.name)}</p>
			</div>
			<div className="flex w-full flex-col items-start gap-[30px]">
				<div className="flex w-[49.142%] flex-col items-start gap-[17px] max-lg:w-full max-lg:max-w-[458px]">
					<img alt="" src={icon} className="size-[54px] rounded-[12px] object-cover" />
					<div className="flex w-full flex-col items-start gap-[10px]">
						<div className="flex w-full flex-col items-start gap-[4px] overflow-clip whitespace-nowrap">
							<h1 className="font-sora text-[26px] font-semibold leading-[33px] text-[#f2f6fc]">{group.name}</h1>
							<div className="flex items-center gap-[7px] overflow-clip text-[13px] leading-[17px]">
								<span className="font-geist text-[#819abb]" style={authored ? { width: authored.metaWidths[0] } : undefined}>
									{authored ? `${authored.stocks.length} stocks` : group.countLabel}
								</span>
								{authored ? (
									<>
										<span className="font-geist text-[#5c6b85]" style={{ width: authored.metaWidths[1] }}>
											·
										</span>
										<span className="font-geist font-medium text-[#2fd08a]">{authored.meta}</span>
									</>
								) : (
									group.avgChange !== null && (
										<>
											<span className="font-geist text-[#5c6b85]">·</span>
											<span className={cn("font-geist font-medium", group.avgChange < 0 ? "text-[#ff5a6a]" : "text-[#2fd08a]")}>
												{signedPct(group.avgChange)} today
											</span>
										</>
									)
								)}
							</div>
						</div>
						<p className="w-full font-geist text-[13px] leading-[17px] text-[#c8d2e0]">{COLLECTION_DESCRIPTIONS[group.slug]}</p>
					</div>
				</div>
				{/* three 300px columns with 16px gaps (2:4830); the dashed "Add stock" tile closes the list. Below 1024 the
				    columns are as many as fit at 150 or more, three at most */}
				<div className="grid w-full grid-cols-3 gap-[16px] max-lg:[grid-template-columns:repeat(auto-fill,minmax(min(100%,max(150px,calc(33.333%_-_10.667px))),1fr))]">
					{tickers.map((ticker, i) => (
						<StockCard
							key={ticker}
							ticker={ticker}
							name={names[ticker]}
							changeWidth={changeWidths[ticker]}
							quote={quoteOf(ticker)}
							first={i === 0}
							collection={group.slug}
						/>
					))}
					<AddStockTile />
				</div>
			</div>
		</div>
	);
}

/**
 * "Stock card" (2:4921 …): the phone prototype opens the saved stock's detail at once (1:3723 -> 1:3846, instant), as a
 * My STAK entry (My STAK stays highlighted, its Back returns here: phone 1:4029 -> 1:3680). No hover or pressed look:
 * Figma defines none for the card.
 */
function StockCard({
	ticker,
	name,
	changeWidth,
	quote,
	first,
	collection,
}: { ticker: string; name?: string; changeWidth?: number; quote: Quote | null; first: boolean; collection: string }) {
	const up = (quote?.changePercent ?? 0) >= 0;
	return (
		<Link
			to="/stocks/$symbol"
			params={{ symbol: ticker }}
			search={{ saved: 1, from: "my-stak", collection }}
			viewTransition={false}
			className="flex h-[195px] min-w-0 cursor-pointer flex-col items-start gap-[14px] overflow-clip rounded-[22.4px] bg-[#181f30] p-[20px] max-lg:h-auto max-lg:min-h-[195px]"
		>
			<span className="flex w-full items-center justify-between overflow-clip max-lg:flex-wrap max-lg:gap-[8px]">
				<LetterBadge ticker={ticker} />
				{quote && (
					<span
						className={cn("whitespace-nowrap font-geist text-[16.8px] font-medium leading-[22px]", up ? "text-[#2fd08a]" : "text-[#e5484d]")}
						style={changeWidth ? { width: changeWidth } : undefined}
					>
						{changeShort(quote.changePercent)}
					</span>
				)}
			</span>
			<span className="flex w-full flex-col items-start gap-[3px] overflow-clip whitespace-nowrap">
				<span className="font-sora text-[22.4px] font-semibold leading-[28px] text-white">{ticker}</span>
				<span className="w-full truncate font-geist text-[15.4px] leading-[20px] text-[#819abb] max-lg:whitespace-normal max-lg:[overflow-wrap:anywhere]">{name ?? companyName(ticker)}</span>
			</span>
			{/* 2:4929 is Sora SemiBold in a 26px box, the other prices (2:4938 …) Sora Medium in 26.6px boxes */}
			<span className={cn("whitespace-nowrap font-sora text-[21px] text-white", first ? "font-semibold leading-[26px]" : "font-medium leading-[26.6px]")}>
				{quote ? money(quote.price) : "—"}
			</span>
		</Link>
	);
}

/**
 * "B" (2:4923 …): the company's initial in a 50.4px circle, a text layer in a filled frame, so it is code with the
 * frame's values: circle #242B3D radius 25.2, Sora SemiBold 19.6 #9EADC7 centred by auto layout (the "N" text box
 * 17 x 25 sits at 16.7 / 12.7 inside the badge). The frame's letters (N, A, M, G, A) are the catalog's company
 * initials. Decorative: the ticker and the company name follow it.
 */
function LetterBadge({ ticker }: { ticker: string }) {
	return (
		<span aria-hidden="true" className="flex size-[50.4px] shrink-0 items-center justify-center overflow-clip rounded-[25.2px] bg-[#242b3d]">
			<span className="whitespace-nowrap font-sora text-[19.6px] font-semibold leading-[25px] text-[#9eadc7]">{companyInitial(ticker)}</span>
		</span>
	);
}

/**
 * "Add card" (2:4967): a 2.1px INSIDE stroke #2A3346, dash pattern 8.4 / 7 (read from the layer), around a
 * radius-22.4 tile, laid out like Figma lays it (DashedOutline); its icon and label are centred with an 11px gap.
 * No prototype wiring on either page; the label names the deck, where stocks are saved (/discover), reached at
 * once like every page-to-page edge of the prototype. No hover or pressed look: Figma defines none.
 */
function AddStockTile() {
	return (
		<Link
			to="/discover"
			viewTransition={false}
			className="relative flex h-[195px] min-w-0 cursor-pointer flex-col items-center justify-center gap-[11px] overflow-clip rounded-[22.4px] p-[20px]"
		>
			<DashedOutline />
			<img alt="" src={MS.plusCircle} className="size-[33.6px]" />
			<span className="whitespace-nowrap font-geist text-[18.2px] font-medium leading-[24px] text-[#819abb]">{COLLECTION_PAGE.addStock}</span>
		</Link>
	);
}
