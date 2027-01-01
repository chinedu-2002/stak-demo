import { Link } from "@tanstack/react-router";
import type { NewsCardData } from "./data";

/**
 * A text box as wide as Figma's hug text: Figma sizes an auto-width text box to whole pixels (the "In your STAK"
 * label is 47 wide in a 63 pill, Chrome lays the same glyphs out in 46.92), so pills and "Read ›" land where the
 * frame puts them.
 */
export const HUG_WIDTH = "w-[calc-size(fit-content,round(up,size,1px))]";

// below 1024 the card is as wide as the column and grows with a headline that wraps there (R3, R9); 1024+ unchanged
const CARD = "flex h-[100px] w-full items-center gap-[14px] overflow-clip rounded-[14px] bg-[#181f30] px-[16px] py-[14px] max-lg:h-auto max-lg:min-h-[100px]";

/**
 * "News card" (Figma 2:4408 and its five siblings): 552x100 at 1440, #181f30, radius 14, 14/16 padding, 14 gap,
 * the 66px "Thumb" (its image fill, FILL mode, radius 11), the "In your STAK" pill (#242b3d, 3/8 padding, Geist
 * Medium 8 #5bd7e4), the title (Geist Medium 13, 430 of the 440 column) and the source (Geist 11 #819abb).
 *
 * The prototype wires one story: the Apple one opens its article with no transition (phone "Story tile" 1:1220 ->
 * "News detail page unsaved" 1:1319, INSTANT; the only article Figma draws, 2:4453). The other cards carry no reaction
 * on the desktop or the phone and Figma has no article for them, so they are not links. Figma defines no hover or
 * pressed look for a card (a plain frame, no variants, no "change to"), so the link keeps only the cursor and the
 * canvas's keyboard focus ring.
 */
export function NewsCard({ card, opensArticle }: { card: NewsCardData; opensArticle: boolean }) {
	const body = (
		<>
			<img alt="" src={card.thumb} width={66} height={66} decoding="async" className="size-[66px] shrink-0 rounded-[11px] object-cover" />
			<div className="flex h-[60px] min-w-0 flex-1 flex-col items-start gap-[5px] overflow-clip max-lg:h-auto max-lg:min-h-[60px]">
				<span className="flex items-start overflow-clip rounded-[999px] bg-[#242b3d] px-[8px] py-[3px]">
					<span className={`${HUG_WIDTH} whitespace-nowrap font-geist text-[8px] font-medium leading-[10px] text-[#5bd7e4]`}>{card.tag}</span>
				</span>
				<span className="w-[calc(100%-10px)] font-geist text-[13px] font-medium leading-[17px] text-[#f2f6fc]">{card.title}</span>
				<span className="whitespace-nowrap font-geist text-[11px] leading-[14px] text-[#819abb]">{card.source}</span>
			</div>
		</>
	);
	if (!opensArticle) return <div className={CARD}>{body}</div>;
	return (
		<Link to="/news/$id" params={{ id: card.id }} viewTransition={false} className={`cursor-pointer ${CARD}`}>
			{body}
		</Link>
	);
}

/**
 * "Frame 1618869219" / "Frame 1618869221": the 18px Sora heading, 15 above three cards 16 apart. One of the two
 * 552 columns of the listing's story row; below 1024 the row stacks and the section is the column (R2, R3).
 */
export function NewsColumn({ title, cards, articleId }: { title: string; cards: readonly NewsCardData[]; articleId: string }) {
	return (
		<section className="flex min-w-0 flex-1 flex-col items-start gap-[15px] max-lg:w-full max-lg:flex-none">
			<h2 className="w-full font-sora text-[18px] font-semibold leading-[23px] text-[#f2f6fc]">{title}</h2>
			<div className="flex w-full flex-col items-start gap-[16px]">
				{cards.map((card) => (
					<NewsCard key={card.id} card={card} opensArticle={card.id === articleId} />
				))}
			</div>
		</section>
	);
}
