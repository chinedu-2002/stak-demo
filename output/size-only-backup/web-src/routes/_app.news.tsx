import { createFileRoute } from "@tanstack/react-router";
import type { CSSProperties } from "react";
import { colPlus, useSizeClass } from "@/app/FitCanvas";
import { useShowcase } from "@/app/live/showcase";
import { useLive } from "@/app/live/store";
import { N } from "@/app/news/assets";
import { article, CHEVRON, type NewsCardData, newsListing, TAGS } from "@/app/news/data";
import { HUG_WIDTH, NewsColumn } from "@/app/news/NewsCard";
import { usePreloadNext } from "@/app/news/preload";

/** The one story the prototype wires (the Apple card -> its article); loaded ahead so the first click is instant like the prototype. */
const NEXT = [{ to: "/news/$id", params: { id: article.id } }] as const;

/** "Frame 1618869217" 2:4371: the brief (744) and the Market Mood column (360) share the row's width less its 40 gap, 744 : 360. */
const BRIEF_SHARE = "calc((100% - 40px) * 744 / 1104)";
const MOOD_SHARE = "calc((100% - 40px) * 360 / 1104)";

export const Route = createFileRoute("/_app/news")({
	component: NewsPage,
});

/**
 * Figma 2:4359 "Desktop · News listing" (1440x1120): a 1144 column (the 1134 content column + 10) of a header
 * row, the brief / Market Mood / Mini · Markets row (744 + 40 + 360) and the For You / Markets columns
 * (552 + 40 + 552). Above 1440 the column widths keep their share of the real column; the search button stays
 * at the right edge, 3px in, as in the frame, also with the navigation closed (the stories then keep their width).
 *
 * Below 1024 (SPEC R2, R3; the phone frame "News listing tab" 1:1186 on page 0:1 gives the ORDER): both rows stack
 * into one column of the same pieces, each as wide as the column, in the phone frame's order: Market Mood, the
 * brief, the Mini story, then For You and Markets. The stacked blocks are rendered in that order (useSizeClass), so
 * the DOM and the Tab order are what the eye sees (R10's ruling); at 1024 and above the DOM is the approved one.
 * The brief and the cards hug their wrapped copy there instead of clipping it (R9).
 *
 * What the prototype wires (the desktop frame has no reactions; the phone's "News listing tab" 1:1186 carries them):
 * the Apple story opens its article (1:1220 -> 1:1319, INSTANT). Nothing else on the page reacts: the brief, the
 * Market Mood chip, the Mini story, the other five cards and the Search button have no reaction on either page, and
 * Figma draws no article, brief or search screen for them, so they are not controls here either.
 *
 * The stories are the authored demo feed. A signed-out visitor who has not acted yet sees the frame verbatim (every
 * card "In your STAK"); after the first action (the showcase rule) a card keeps "In your STAK" only when its company
 * is in the person's STAK and otherwise wears Figma's general news tag ("Markets").
 */
function NewsPage() {
	const { forYou, markets } = newsListing;
	usePreloadNext(NEXT);
	const live = useLive();
	const showcase = useShowcase();
	const size = useSizeClass();
	const compact = size === "phone" || size === "tablet";

	const tagged = (cards: readonly NewsCardData[]): NewsCardData[] =>
		cards.map((card) => ({
			...card,
			tag: showcase || (card.ticker && live.savedTickers.has(card.ticker)) ? TAGS.inYourStak : TAGS.other,
		}));
	const forYouColumn = <NewsColumn title={forYou.title} cards={tagged(forYou.cards)} articleId={article.id} />;
	const marketsColumn = <NewsColumn title={markets.title} cards={tagged(markets.cards)} articleId={article.id} />;

	return (
		<div className="stak-news flex min-h-[1032px] w-full flex-col items-start gap-[24px] max-lg:min-h-0">
			{/* "Frame 1618869181": title block left, the 40px Search button at x 1101 of 1144 (the row runs 10 past the
			    column). It spans the shell's whole content box, so when the navigation closes the Search button stays at
			    the right edge (as the bell does in 2:8435) while the stories below keep their width. Below 1024 the row is
			    the column and the button sits on its right edge. */}
			<div className="flex h-[58px] items-center justify-between max-lg:w-full!" style={{ width: "calc(100% + 10px)" }}>
				<div className="flex flex-col items-start gap-[6px] overflow-clip whitespace-nowrap">
					<h1 className="font-sora text-[28px] font-semibold leading-[35px] text-[#f2f6fc]">{newsListing.title}</h1>
					<p className="font-geist text-[13px] leading-[17px] text-[#819abb]">{newsListing.date}</p>
				</div>
				{/* "Search" 2:4366: #181f30, radius 20, the 20px magnifier (2:4367) centred. No reaction on the desktop or the
				    phone and no search screen in Figma, so it is drawn as the frame draws it, not as a control. */}
				<div aria-hidden="true" className="mr-[3px] flex size-[40px] shrink-0 items-center justify-center overflow-clip rounded-[20px] bg-[#181f30] max-lg:mr-0">
					<img alt="" src={N.search} width={20} height={20} className="size-[20px]" />
				</div>
			</div>

			{compact ? (
				// one column in the phone frame's order; the Market Mood column's own 22 between its blocks, the frame's 50
				// before the story sections, and the story row's 40 between For You and Markets
				<div className="flex w-full flex-col items-start gap-[50px]">
					<div className="flex w-full flex-col items-start gap-[22px]">
						<MoodChip />
						<BriefCard />
						<MiniCard />
					</div>
					<div className="flex w-full flex-col items-start gap-[40px]">
						{forYouColumn}
						{marketsColumn}
					</div>
				</div>
			) : (
				<div className="flex flex-col items-start gap-[50px]" style={{ width: colPlus(10) }}>
					<div className="flex w-full items-start gap-[40px]">
						<BriefCard style={{ flex: `0 0 ${BRIEF_SHARE}` }} />
						<div className="flex min-w-0 flex-col items-start gap-[22px]" style={{ flex: `0 0 ${MOOD_SHARE}` }}>
							<MoodChip />
							<MiniCard />
						</div>
					</div>

					<div className="flex w-full items-start gap-[40px]">
						{forYouColumn}
						{marketsColumn}
					</div>
				</div>
			)}
		</div>
	);
}

/**
 * "Todays brief" 2:4372: 744x250, #69b3ca, radius 16, 24/26/20/26 padding. In its row it splits 744 : 360 around the
 * 40 gap (1104 of 1144); above 1440 both cards keep that exact share of the real row, the gap stays 40. Below 1024 it
 * is as wide as the column and grows with its wrapped title and dek (its Read row and dots stay below them, R9).
 */
function BriefCard({ style }: { style?: CSSProperties }) {
	const { brief } = newsListing;
	return (
		<div
			className="flex h-[250px] min-w-0 flex-col items-start overflow-clip rounded-[16px] bg-[#69b3ca] px-[26px] pb-[20px] pt-[24px] max-lg:h-auto max-lg:min-h-[250px] max-lg:w-full"
			style={style}
		>
			<div className="flex w-full flex-col items-start gap-[12px]">
				<div className="flex w-full flex-col items-start gap-[45px]">
					<div className="flex w-full flex-col items-start gap-[12px]">
						<p className="whitespace-nowrap font-geist text-[10px] font-medium leading-[13px] tracking-[0.8px] text-[rgba(14,22,43,0.7)]">{brief.kicker}</p>
						<div className="flex w-full flex-col items-start gap-[12px]">
							<p className="w-full font-sora text-[22px] font-semibold leading-[28px] text-[#0e162b]">{brief.title}</p>
							<p className="w-full font-geist text-[14px] leading-[18px] text-[rgba(14,22,43,0.8)]">{brief.dek}</p>
						</div>
					</div>
					{/* "Frame" 2:4380: 667 wide (the 692 column less 25), Read › left, the source right */}
					<div className="flex h-[20px] w-[calc(100%-25px)] items-center justify-between overflow-clip whitespace-nowrap">
						<span className="flex items-center gap-[6px] overflow-clip font-geist text-[13px] font-medium leading-[17px] text-[#0e162b]">
							<span className={HUG_WIDTH}>{brief.read}</span>
							<span className={HUG_WIDTH}>{CHEVRON}</span>
						</span>
						<span className={`${HUG_WIDTH} font-geist text-[11px] leading-[14px] text-[rgba(14,22,43,0.6)]`}>{brief.source}</span>
					</div>
				</div>
				<img alt="" src={N.dots} width={30} height={6} className="h-[6px] w-[30px]" />
			</div>
		</div>
	);
}

/**
 * "Market Mood chip" 2:4390: 95 tall, the gauge (Group 314) 17.97 from the right edge; the subtitle names the reading
 * the gauge art shows, as on Home's Market Mood card.
 */
function MoodChip() {
	const { mood } = newsListing;
	return (
		<div className="relative flex h-[95px] w-full items-center overflow-clip rounded-[12px] bg-[#181f30] px-[16px] py-[10px]">
			<div className="flex flex-col items-start gap-[2px] overflow-clip whitespace-nowrap">
				<span className="font-geist text-[13px] font-medium leading-[17px] text-[#f2f6fc]">{mood.title}</span>
				<span className="font-geist text-[11px] leading-[14px] text-[#819abb]">{mood.subtitle}</span>
			</div>
			{/* the 3x export is 202x101 (67.03x33.62 rounded up at 3x, drawn from its top-left): 67.33x33.67 from x 275 */}
			<img alt="" src={N.gauge} width={67.333} height={33.667} className="absolute right-[17.667px] top-[30.692px] h-[33.667px] w-[67.333px] max-w-none" />
		</div>
	);
}

/** "Mini · Markets" 2:4397: 129 tall (it grows with its copy below 1024, where the column may be narrower than its 360). */
function MiniCard() {
	const { mini } = newsListing;
	return (
		<div className="flex h-[129px] w-full flex-col items-start overflow-clip rounded-[12px] bg-[#181f30] px-[18px] pb-[14px] pt-[16px] max-lg:h-auto max-lg:min-h-[129px]">
			<div className="flex w-full flex-col items-start gap-[21px]">
				<div className="flex w-full flex-col items-start gap-[8px]">
					<p className="whitespace-nowrap font-geist text-[9px] font-medium leading-[12px] tracking-[0.72px] text-[#5bd7e4]">{mini.kicker}</p>
					<p className="w-full font-geist text-[13px] font-medium leading-[17px] text-[#f2f6fc]">{mini.title}</p>
					<p className="w-full font-geist text-[12px] leading-[16px] text-[#819abb]">{mini.body}</p>
				</div>
				<p className="whitespace-nowrap font-geist text-[10px] leading-[13px] text-[#819abb]">{mini.source}</p>
			</div>
		</div>
	);
}
