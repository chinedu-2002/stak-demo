import { useQuery } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { type CSSProperties, type RefObject, useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { D } from "@/app/discover/assets";
import { colPlus, useSizeClass } from "@/app/FitCanvas";
import { financialsOf } from "@/app/live/catalog";
import { money, signedPct } from "@/app/live/format";
import { type Quote, stockDataQuery, useApiHealth, useQuote } from "@/app/live/quotes";
import { useLive } from "@/app/live/store";
import { N } from "@/app/news/assets";
import { article } from "@/app/news/data";
import { EASE_OUT, PUSH_FORWARD, SMART_MS as MORPH_MS } from "@/app/news/motion";
import { HUG_WIDTH } from "@/app/news/NewsCard";
import { usePreloadNext } from "@/app/news/preload";
import { TickerLine } from "@/app/news/TickerLine";
import { PrimaryButton } from "@/app/ui/Button";

/** `?saved=1` / `?saved=true`: the Saved frame (2:4555) without saving anything. */
type DetailSearch = { saved?: 1 | true };

export const Route = createFileRoute("/_app/news_/$id")({
	// the value stays as the URL wrote it: rewriting ?saved=1 to ?saved=true re-navigates while the page loads
	validateSearch: (search: Record<string, unknown>): DetailSearch => ({
		saved: search.saved === 1 || search.saved === "1" ? 1 : search.saved === true || search.saved === "true" ? true : undefined,
	}),
	component: NewsDetailPage,
});

const SYMBOL = article.ticker.symbol;

/** The screens this page leads to (Back, View AAPL in My STAK), loaded ahead so the first click does not wait. */
const NEXT = [{ to: "/news" }, { to: "/stocks/$symbol", params: { symbol: SYMBOL } }] as const;

/** Figma 2:4453 / 2:4555: the frame is 2050 tall, the content column ends at 1630, so the page keeps 420 below it. */
const FRAME_BOTTOM_SPACE = 420;

/** "Frame 1618869184": the 740 article box (720 + 10 padding each side) and the 360 rail, 30 apart, split the 1130 row 740 : 360. */
const ARTICLE_SHARE = "calc((100% - 30px) * 740 / 1100)";
const RAIL_SHARE = "calc((100% - 30px) * 360 / 1100)";

/**
 * Figma's GLASS effect on the hero toasts (2:4466, 2:4568, 2:4571: radius 0, refraction 0.15, depth 10.5, light 246°
 * at 0.5, dispersion 0.21): no frost, only the light the rim catches. CSS has no glass shader, so the rim is drawn the
 * way the frames' render shows it over this hero (measured edge by edge): a soft highlight along the top and the
 * right end, a soft shade along the left end and the bottom, and a faint 1px light on both ends.
 */
const GLASS_RIM =
	"inset 0 8px 8px -8px rgba(255,255,255,0.08), inset -9px 0 9px -9px rgba(255,255,255,0.12), inset 8px 0 8px -8px rgba(0,0,0,0.06), inset 0 -7px 7px -7px rgba(0,0,0,0.035), inset 1px 0 0 rgba(255,255,255,0.2), inset -1px 0 0 rgba(255,255,255,0.2)";

/**
 * Figma 2:4453 "Desktop · News detail · Unsaved" and 2:4555 "Saved" (1440x2050): a 1130 column (the 1134
 * content column less 4) of the Back / breadcrumb header and a row, aligned right, of the 720 article (inside
 * 10px of padding) and the 360 rail, 30 apart. Above 1440 the article and the rail keep their 720 : 360 share, and
 * the graphics (the hero's device, the play mark, the ticker line, icons) keep their Figma size.
 *
 * Below 1024 (SPEC R2, R3, R6; the phone frames' order, "News detail page unsaved" 1:1319 / "saved" 1:1603 on page
 * 0:1): the row stacks into one column of Figma's pieces in the order the phone frames draw them: hero, title, dek,
 * byline, Add to STAK (the primary action right after the content it acts on), the ticker card, The gist, the body,
 * Source, Key stats, the divider, the chip and Read next. The DOM of that column IS that order (the sections are
 * rendered per size class, so Tab follows what the eye sees: R10's ruling); at 1024 and above the DOM is the
 * approved one. Every card fills the column; the hero scales as one unit (R4) once the column is narrower than its
 * 720 (its two toasts keep Figma's type size and stay pinned to the hero's corners).
 *
 * The story is the demo article; the rail is live — today's quote, the catalog's financial snapshot (plus the
 * API's day / 52-week ranges when it answers) — and a signed-out visitor reads the frame's own figures. The hero
 * bookmark and Add to STAK write a real save; the page then shows the Saved frame (2:4555): the hero's "Saved to
 * My STAK" toast, the ticker card's "View AAPL in My STAK" row, no Add to STAK, plus the one toast pill the desktop
 * frames draw (2:3234, the app's toaster), since the desktop has no success sheet (ruling of 2026-10-08). Add to
 * STAK gets there with the prototype's Smart Animate (the card grows, Add to STAK dissolves where it stands, the new
 * layers fade in); the bookmark is instant.
 *
 * The controls are the prototype's (the desktop frames carry no reactions, read again 2026-10-18: 0 in 170 / 179
 * nodes; the phone's News detail frames do): Back -> News (1:1445 / 1:1735, INSTANT), the bookmark -> saved
 * (1:1326 -> 1:1603, INSTANT), Add to STAK -> saved (1:1337, SMART_ANIMATE 0.35 ease-out), "View AAPL in My STAK" ->
 * the saved stock detail entered from My STAK (2:5130; the phone's "View in My STAK" 1:1599 -> 1:3501 is a PUSH left
 * 0.3 ease-out, kept; the destination is the 2026-10-08 prototype cross-check's ruling), and Source, the publisher's
 * page in a new tab (its "external link" icon). The ticker card, the chip and the Read next cards have no reaction on
 * either page (and Figma draws no article for the Read next stories): not controls. No layer of these frames has a
 * hover or pressed variant or a "change to" reaction, so no control answers the pointer: cursor and focus ring only.
 */
function NewsDetailPage() {
	const { saved: preview } = Route.useSearch();
	usePreloadNext(NEXT);
	const live = useLive();
	const quote = useQuote(SYMBOL);
	/** a signed-out visitor reads the frame's own rail (AAPL $308.63, +4.84%, $4.58T ...); accounts get the live one */
	const authoredRail = !live.signedIn;
	const saved = Boolean(preview) || live.savedTickers.has(SYMBOL);
	const [busy, setBusy] = useState(false);
	const morph = useSaveMorph(saved);
	const size = useSizeClass();
	const compact = size === "phone" || size === "tablet";
	const rail = useRailMorph(saved, morph, compact);
	const liveRows = useKeyStats();
	const a = article;
	const save = async (smart: boolean) => {
		if (saved || busy) return;
		setBusy(true);
		if (smart) morph.arm();
		try {
			await live.actions.save(SYMBOL, quote?.price ?? null);
			// the frames' one toast pill (2:3234 "Saved to My STAK" with its 17px bookmark 2:3235), as the stock page raises it
			toast(a.savedToast, { icon: <img alt="" src={D.toastBookmark} className="size-[17px]" /> });
		} catch {
			morph.disarm();
			toast("Could not save right now. Try again.");
		} finally {
			setBusy(false);
		}
	};

	/* The pieces, Figma's layers of both frames; the two arrangements below only order them. */

	// "Frame 1618869185": the 40px Back button (#192238), 31 above the breadcrumb
	const header = (
		<div className="flex flex-col items-start gap-[31px]">
			<Link
				to="/news"
				viewTransition={false}
				aria-label="Back to News"
				className="flex size-[40px] cursor-pointer items-center justify-center overflow-clip rounded-[20px] bg-[#192238]"
			>
				<img alt="" src={N.back} width={22} height={22} className="size-[22px]" />
			</Link>
			<p className="whitespace-pre font-geist text-[16px] font-medium leading-[21px] text-[#819abb]">{a.breadcrumb}</p>
		</div>
	);
	const hero = <Hero saved={saved} morph={morph} compact={compact} onBookmark={() => save(false)} />;
	// the head of "Article column" 2:4472: kicker, title, dek, byline
	const head = (
		<>
			<p className="whitespace-nowrap font-geist text-[11px] font-medium leading-[14px] tracking-[0.88px] text-[#5bd7e4]">{a.category}</p>
			<h1 className="w-full font-sora text-[30px] font-semibold leading-[38px] text-[#f2f6fc]">{a.title}</h1>
			<p className="w-full font-geist text-[16px] leading-[21px] text-[#819abb]">{a.dek}</p>
			<div className="flex items-center gap-[10px] overflow-clip">
				<span className="flex size-[26px] items-center justify-center overflow-clip rounded-[13px] bg-[#242b3d]">
					<span className="whitespace-nowrap font-geist text-[10px] font-medium leading-[13px] text-[#f2f6fc]">{a.publisherInitial}</span>
				</span>
				<span className="whitespace-nowrap font-geist text-[12px] leading-[16px] text-[#819abb]">{a.byline}</span>
			</div>
		</>
	);
	// "The gist" 2:4480: #242b3d, radius 14, 20/22 padding, 12 apart (a line that wraps in a narrow column grows its row: R9)
	const gist = (
		<div className="flex w-full flex-col items-start gap-[12px] overflow-clip rounded-[14px] bg-[#242b3d] px-[22px] py-[20px]">
			<div className="flex items-center gap-[8px] overflow-clip">
				<img alt="" src={N.sparkle} width={16} height={16} className="size-[16px]" />
				<span className="whitespace-nowrap font-sora text-[15px] font-semibold leading-[19px] text-[#f2f6fc]">{a.gistTitle}</span>
			</div>
			{a.gist.map((line) => (
				<div key={line} className="flex h-[20px] w-full items-center gap-[10px] overflow-clip max-lg:h-auto max-lg:min-h-[20px]">
					<img alt="" src={N.check} width={18.4} height={18.4} className="size-[18.4px] shrink-0" />
					<span className="min-w-0 flex-1 font-geist text-[13px] leading-[17px] text-[#f2f6fc]">{line}</span>
				</div>
			))}
		</div>
	);
	const paragraphs = (ps: readonly string[]) =>
		ps.map((p) => (
			<p key={p.slice(0, 32)} className="w-full font-geist text-[15px] leading-[20px] text-[#f2f6fc]">
				{p}
			</p>
		));
	// the pull quote (2:4495): a 3x56 #5da8bf bar, 16 from the 660 quote (in a narrow column the quote wraps and the bar runs its height)
	const quoteBlock = (
		<div className="flex h-[60px] w-full items-start gap-[16px] overflow-clip max-lg:h-auto">
			<div className="h-[56px] w-[3px] shrink-0 bg-[#5da8bf] max-lg:h-auto max-lg:min-h-[56px] max-lg:self-stretch" />
			<p className="w-[calc(100%-60px)] font-sora text-[19px] font-semibold leading-[24px] text-[#a6e4f7] max-lg:w-auto max-lg:min-w-0 max-lg:max-w-[660px] max-lg:flex-1">{a.quote}</p>
		</div>
	);
	// "New to this" 2:4498: #181f30, radius 12, 16/20 padding, 80 tall
	const newToThis = (
		<div className="flex h-[80px] w-full flex-col items-start gap-[8px] overflow-clip rounded-[12px] bg-[#181f30] px-[20px] py-[16px] max-lg:h-auto max-lg:min-h-[80px]">
			<p className="whitespace-nowrap font-geist text-[13px] font-medium leading-[17px] text-[#5bd7e4]">{a.newToThis.title}</p>
			<p className="w-full font-geist text-[13px] leading-[17px] text-[#819abb]">{a.newToThis.body}</p>
		</div>
	);
	// "Frame 1618869135" 2:4503: Source (Sora 13) and the 19px external link, 81 wide
	const source = (
		<a href={a.sourceUrl} target="_blank" rel="noreferrer" className="flex w-[81px] cursor-pointer items-center justify-between">
			<span className="whitespace-nowrap font-sora text-[13px] leading-[16px] text-white">{a.sourceLabel}</span>
			<img alt="" src={N.externalLink} width={19} height={19} className="size-[19px]" />
		</a>
	);
	const tickerCard = <TickerCard saved={saved} preview={Boolean(preview)} quote={authoredRail ? null : quote} rail={rail} />;
	const keyStats = <KeyStats rows={authoredRail ? article.keyStats.rows : liveRows} />;
	// "Add to STAK" 2:4541 (unsaved): the canon primary button, as wide as the rail (360: its Figma width is the most it takes below 1024)
	const addToStak = (!saved || morph.running) && (
		<div ref={rail.addRef} className="w-full shrink-0 max-lg:max-w-[360px]">
			<PrimaryButton onClick={() => save(true)} tabIndex={saved ? -1 : undefined} aria-busy={busy} className={busy ? "cursor-wait opacity-80" : undefined}>
				<img alt="" src={N.plus} width={12.6} height={12.6} className="size-[12.6px]" />
				{a.addToStak}
			</PrimaryButton>
		</div>
	);
	const divider = <div className="h-px w-full shrink-0 bg-[#2a3346]" />;
	const chip = (
		<span className="flex items-start overflow-clip rounded-[999px] bg-[#242b3d] px-[14px] py-[6px]">
			<span className={`${HUG_WIDTH} whitespace-nowrap font-geist text-[11px] font-medium leading-[14px] text-[#819abb]`}>{a.chip}</span>
		</span>
	);
	// "Read next" 2:4547: two 60px cards (2:4549 / 2:4552) the prototype leaves unwired (their one-line titles wrap in a narrow column: R9)
	const readNext = (
		<div className="flex h-[153px] w-full flex-col items-start gap-[10px] overflow-clip whitespace-nowrap max-lg:h-auto max-lg:whitespace-normal">
			<p className="font-geist text-[10px] font-medium leading-[13px] tracking-[0.8px] text-[#5bd7e4]">{a.readNext.kicker}</p>
			{a.readNext.items.map((item, i) => (
				<div
					// the two cards are the same story in the frame
					// biome-ignore lint/suspicious/noArrayIndexKey: a fixed list of two authored cards
					key={i}
					className="flex h-[60px] w-full shrink-0 flex-col items-start gap-[5px] overflow-clip rounded-[12px] bg-[#181f30] px-[16px] py-[14px] max-lg:h-auto max-lg:min-h-[60px]"
				>
					<span className="font-geist text-[10px] leading-[13px] text-[#819abb]">{item.source}</span>
					<span className="w-full font-geist text-[13px] font-medium leading-[17px] text-[#f2f6fc]">{item.title}</span>
				</div>
			))}
		</div>
	);

	if (compact) {
		// one column in the phone frames' order (1:1319 / 1:1603); the shell's 32px bottom gutter ends the page
		return (
			<div className="stak-news flex flex-col items-start gap-[24px]" style={{ width: colPlus(-4) }}>
				{header}
				<article className="flex w-full flex-col items-start gap-[28px]">
					{hero}
					<div className="flex w-full flex-col items-start gap-[18px]">
						{head}
						{addToStak}
						{tickerCard}
						{gist}
						{paragraphs(a.paragraphs1)}
						{quoteBlock}
						{newToThis}
						{paragraphs(a.paragraphs2)}
					</div>
					{source}
					<div className="flex w-full flex-col items-start gap-[16px]">
						{keyStats}
						{divider}
						{chip}
						{readNext}
					</div>
				</article>
			</div>
		);
	}
	return (
		<div className="stak-news flex flex-col items-start gap-[24px]" style={{ width: colPlus(-4), paddingBottom: FRAME_BOTTOM_SPACE }}>
			{header}

			<div className="flex w-full items-start justify-end gap-[30px]">
				{/* "Frame 1618869184" 2:4461: the 740 article box and the 360 rail share the row less its 30 gap, 740 : 360 (exact
				    at 1440, the same split of the wider row above it; the gap stays 30) */}
				<div className="flex min-w-0 items-center p-[10px]" style={{ flex: `0 0 ${ARTICLE_SHARE}` }}>
					<article className="flex w-full flex-col items-start gap-[28px]">
						{hero}

						{/* "Article column" 2:4472: 18 apart */}
						<div className="flex w-full flex-col items-start gap-[18px] overflow-clip">
							{head}
							{gist}
							{paragraphs(a.paragraphs1)}
							{quoteBlock}
							{newToThis}
							{paragraphs(a.paragraphs2)}
						</div>

						{source}
					</article>
				</div>

				{/* "Rail" 2:4507 / 2:4612, 16 apart, clipped sideways like Figma's Rail (clipsContent: Add to STAK spans its 360
				    width, so Figma cuts the button's outside hairline and glow at the rail's sides) except while a control inside
				    has keyboard focus, so the focus ring shows whole */}
				<aside className="flex min-w-0 flex-col items-start gap-[16px] [&:not(:has(:focus-visible))]:overflow-x-clip" style={{ flex: `0 0 ${RAIL_SHARE}` }}>
					{tickerCard}
					{keyStats}
					{addToStak}
					{divider}
					{chip}
					{readNext}
				</aside>
			</div>
		</div>
	);
}

type Morph = {
	/** true from the Add to STAK click until the save lands (it arms the transitions on the elements that stay) */
	armed: boolean;
	/** true for the 0.35 s after an armed save landed: the leaving layers stay mounted to dissolve */
	running: boolean;
	arm: () => void;
	disarm: () => void;
};

/**
 * Smart Animate for the unsaved -> saved switch: the frame-to-frame morph the prototype plays on Add to STAK.
 * Matching layers move (the ticker card grows 229.8 -> 296, the rail below follows), new layers fade in (the
 * "Saved to My STAK" toast, the "View AAPL in My STAK" row), removed layers fade out (the bookmark, Add to STAK).
 */
function useSaveMorph(saved: boolean): Morph {
	const [armed, setArmed] = useState(false);
	const armedRef = useRef(false);
	const [running, setRunning] = useState(false);
	const was = useRef(saved);
	// before paint: the frame that first shows the saved state already starts the morph
	useLayoutEffect(() => {
		const before = was.current;
		was.current = saved;
		if (!saved || before || !armedRef.current) return;
		armedRef.current = false;
		setArmed(false);
		if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return;
		setRunning(true);
	}, [saved]);
	useEffect(() => {
		if (!running) return;
		const t = window.setTimeout(() => setRunning(false), MORPH_MS + 50);
		return () => window.clearTimeout(t);
	}, [running]);
	const arm = useCallback(() => {
		armedRef.current = true;
		setArmed(true);
	}, []);
	const disarm = useCallback(() => {
		armedRef.current = false;
		setArmed(false);
	}, []);
	return { armed, running, arm, disarm };
}

/** Plays a one-off Web Animation on the element while `active` (mounting with it, so new and leaving layers animate too). */
function useMorphAnimation(ref: RefObject<HTMLElement | null>, active: boolean, keyframes: Keyframe[], fill: FillMode = "both") {
	useLayoutEffect(() => {
		const el = ref.current;
		if (!active || !el || typeof el.animate !== "function") return;
		const animation = el.animate(keyframes, { duration: MORPH_MS, easing: EASE_OUT, fill });
		return () => animation.cancel();
		// the keyframes are literals of the caller; the animation runs once per activation
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, [active]);
}

const FADE_IN: Keyframe[] = [{ opacity: 0 }, { opacity: 1 }];
const FADE_OUT: Keyframe[] = [{ opacity: 1 }, { opacity: 0 }];

/** The ticker card's height in the two frames: hugging its content unsaved (2:4508), fixed with the CTA saved (2:4613). */
const CARD_UNSAVED = 229.8;
const CARD_SAVED = 296;

type RailRefs = {
	cardRef: RefObject<HTMLDivElement | null>;
	ctaRef: RefObject<HTMLDivElement | null>;
	ctaLinkRef: RefObject<HTMLAnchorElement | null>;
	addRef: RefObject<HTMLDivElement | null>;
};

/**
 * The rail's part of the Smart Animate and its focus hand-off, on the elements of both arrangements: the ticker card
 * grows into the saved one, its CTA row fades in, and Add to STAK dissolves where it stands. In the rail (1024+) Add
 * to STAK has no match in the saved frame, so its slot closes (52 + the 16 gap) while Key stats slides down under
 * it: as the card above grows 66.2 the divider goes 526.8 -> 525 like the frames, and the button rides back up by
 * the card's growth to stay in place. Below 1024 the button sits ABOVE the card (the phone frames' order), so only
 * its own slot closes (52 + the column's 18 gap) and nothing rides.
 */
function useRailMorph(saved: boolean, morph: Morph, compact: boolean): RailRefs {
	const cardRef = useRef<HTMLDivElement>(null);
	const ctaRef = useRef<HTMLDivElement>(null);
	const ctaLinkRef = useRef<HTMLAnchorElement>(null);
	const addRef = useRef<HTMLDivElement>(null);
	// the control that saved (the hero bookmark or Add to STAK) leaves the page: keyboard focus moves to the new
	// "View AAPL in My STAK" row instead of falling back to the top of the document
	const wasSaved = useRef(saved);
	useLayoutEffect(() => {
		const before = wasSaved.current;
		wasSaved.current = saved;
		if (saved && !before && (!document.activeElement || document.activeElement === document.body)) ctaLinkRef.current?.focus({ preventScroll: true });
	}, [saved]);
	useMorphAnimation(cardRef, morph.running, [{ height: `${CARD_UNSAVED}px` }, { height: `${CARD_SAVED}px` }], "backwards");
	useMorphAnimation(ctaRef, morph.running, FADE_IN);
	useMorphAnimation(
		addRef,
		morph.running,
		[
			{ height: "52px", marginBottom: "0px", opacity: 1, transform: "translateY(0px)" },
			{
				height: "0px",
				marginBottom: compact ? "-18px" : "-16px",
				opacity: 0,
				transform: compact ? "translateY(0px)" : `translateY(${CARD_UNSAVED - CARD_SAVED}px)`,
			},
		],
		"forwards",
	);
	return { cardRef, ctaRef, ctaLinkRef, addRef };
}

/**
 * "Hero image" 2:4464: 720x416, #c4c4c4, radius 20, clipping "phone_centered_gradient 1" (an 814x542.37 image fill,
 * centred 1px left and 33.18 down: CENTER / CENTER constraints, so it keeps its size when the hero widens), the
 * "Tech & Ai" glass toast (18, 350), the play polygon (centred, 25 down) and, unsaved, the 33px bookmark 56 from
 * the right edge; saved, the "Saved to My STAK" toast 251 from the right edge.
 * Wider than 720 the image's own side columns (a plain vertical gradient, 177 columns wide on each side of the
 * device) continue it to the hero's edges, so the device stays the frame's size in the middle with no seam.
 * Below 1024 the hero fills its column; narrower than 720 it keeps its 720 : 416 shape and the illustration (the
 * image and the play mark) scales down with it as one unit (R4: every length a share of the hero's box, as the
 * phone frame 1:1320 draws it at half size), while the toasts and the bookmark keep Figma's size, pinned to the
 * hero's corners (the "Tech & Ai" toast by its 20.75 / 20 from the bottom, where 350 from the top puts it).
 */
function Hero({ saved, morph, compact, onBookmark }: { saved: boolean; morph: Morph; compact: boolean; onBookmark: () => void }) {
	const a = article;
	const side = { backgroundImage: `url(${N.hero})`, backgroundRepeat: "no-repeat", backgroundSize: "2000% 542.3679px" } as const;
	const toast: CSSProperties = { paddingTop: saved ? 10 : 9.625, paddingBottom: saved ? 10 : 9.625, boxShadow: GLASS_RIM };
	if (compact) toast.bottom = saved ? 20 : 20.75;
	return (
		<div className="relative h-[416px] w-full overflow-clip rounded-[20px] bg-[#c4c4c4] max-lg:@container max-lg:aspect-[720/416] max-lg:h-auto max-lg:max-h-[416px]">
			<div aria-hidden="true" className="absolute inset-y-0 left-0" style={{ ...side, width: "max(0px, calc(50% - 407px))", backgroundPosition: "0 -30px" }} />
			<div aria-hidden="true" className="absolute inset-y-0 right-0" style={{ ...side, width: "max(0px, calc(50% - 405px))", backgroundPosition: "100% -30px" }} />
			<img
				alt=""
				src={N.hero}
				width={908}
				height={605}
				fetchPriority="high"
				className="absolute left-[calc(50%-1px)] top-[calc(50%+33.18px)] h-[542.3679px] w-[814px] max-w-none -translate-x-1/2 -translate-y-1/2 object-cover max-lg:@max-[720px]:left-[calc(50%-0.13889%)] max-lg:@max-[720px]:top-[calc(50%+7.976%)] max-lg:@max-[720px]:h-[130.3769%] max-lg:@max-[720px]:w-[113.0556%]"
			/>
			<div
				className={`absolute left-[18px] top-[350px] flex items-center overflow-clip rounded-[15.75px] bg-[rgba(36,43,61,0.25)] px-[14px] max-lg:top-auto ${morph.armed || morph.running ? "transition-[padding] duration-[350ms] ease-[cubic-bezier(0,0,0.58,1)]" : ""}`}
				style={toast}
			>
				<span className={`${HUG_WIDTH} whitespace-nowrap font-geist text-[20px] font-medium leading-[26px] text-white`}>{a.category}</span>
			</div>
			{saved && <SavedToast animate={morph.running} />}
			<div className="absolute left-[calc(50%-1px)] top-[calc(50%+25px)] flex size-[162px] -translate-x-1/2 -translate-y-1/2 items-center justify-center max-lg:@max-[720px]:left-[calc(50%-0.13889%)] max-lg:@max-[720px]:top-[calc(50%+6.0096%)] max-lg:@max-[720px]:h-[38.9423%] max-lg:@max-[720px]:w-[22.5%]">
				<div className="flex-none rotate-90 max-lg:@max-[720px]:size-full">
					<div className="relative size-[162px] max-lg:@max-[720px]:size-full">
						<div className="absolute bottom-1/4 left-[13.01%] right-[13.01%] top-[8.64%]">
							<img alt="" src={N.polygon} className="block size-full max-w-none" />
						</div>
					</div>
				</div>
			</div>
			{(!saved || morph.running) && <Bookmark leaving={saved} onClick={onBookmark} />}
		</div>
	);
}

/** The saved hero's toast (2:4571): glass #242b3d @ 25%, radius 15.75, 10/14 padding, the 25.25 filled bookmark 8 from the text. */
function SavedToast({ animate }: { animate: boolean }) {
	const ref = useRef<HTMLDivElement>(null);
	useMorphAnimation(ref, animate, FADE_IN);
	return (
		<div
			ref={ref}
			role="status"
			className="absolute left-[calc(100%-251px)] top-[20px] flex items-center gap-[8px] overflow-clip rounded-[15.75px] bg-[rgba(36,43,61,0.25)] px-[14px] py-[10px]"
			style={{ boxShadow: GLASS_RIM }}
		>
			<img alt="" src={N.bookmarkSaved} width={25.25} height={25.25} className="size-[25.25px] shrink-0" />
			<span className={`${HUG_WIDTH} whitespace-nowrap font-geist text-[20px] font-medium leading-[26px] text-white`}>{article.savedToast}</span>
		</div>
	);
}

/** The unsaved hero's bookmark (2:4470, 33.125 square, its stroke drawn 0.88 past the bottom): saves, instantly. */
function Bookmark({ leaving, onClick }: { leaving: boolean; onClick: () => void }) {
	const ref = useRef<HTMLButtonElement>(null);
	useMorphAnimation(ref, leaving, FADE_OUT, "forwards");
	return (
		<button
			ref={ref}
			type="button"
			aria-label="Save to My STAK"
			tabIndex={leaving ? -1 : undefined}
			onClick={onClick}
			className="absolute left-[calc(100%-56px)] top-[16px] size-[33.125px] cursor-pointer"
		>
			<span className="absolute inset-[0_0_-2.66%_0]">
				<img alt="" src={N.bookmark} className="block size-full max-w-none" />
			</span>
		</button>
	);
}

function TickerHead({ quote }: { quote: Quote | null }) {
	const t = article.ticker;
	return (
		<>
			<div className="flex items-center gap-[10px] overflow-clip">
				<span className="flex size-[30px] items-center justify-center overflow-clip rounded-[15px] bg-[#242b3d]">
					<span className="whitespace-nowrap font-sora text-[14px] font-semibold leading-[18px] text-[#f2f6fc]">{t.initial}</span>
				</span>
				<span className="flex flex-col items-start gap-px overflow-clip whitespace-nowrap">
					<span className="font-geist text-[15px] font-medium leading-[20px] text-[#f2f6fc]">{t.name}</span>
					<span className="font-geist text-[12px] leading-[16px] text-[#819abb]">{t.symbol}</span>
				</span>
			</div>
			<p className="whitespace-nowrap font-sora text-[26px] font-semibold leading-[33px] text-[#f2f6fc]">{quote ? money(quote.price) : t.price}</p>
		</>
	);
}

function ChangeLine({ quote }: { quote: Quote | null }) {
	const down = (quote?.changePercent ?? 0) < 0;
	return (
		<p className={`whitespace-nowrap font-geist text-[13px] font-medium leading-[17px] ${down ? "text-[#ff5a6a]" : "text-[#2fd08a]"}`}>
			{quote ? `${signedPct(quote.changePercent)} today` : article.ticker.change}
		</p>
	);
}

const withDollar = (v: string) => (v.startsWith("$") ? v : `$${v}`);
const range = (lo: number, hi: number) => `${money(lo)}–${money(hi)}`;

/** Key stats: the catalog's snapshot for cap / P/E / yield, the API's ranges when it answers, the authored values as the last resort. */
function useKeyStats() {
	const healthy = useApiHealth();
	const data = useQuery(stockDataQuery(SYMBOL, healthy)); // the same request the rail's quote already made
	const fin = financialsOf(SYMBOL);
	const m = data.data?.metrics;
	const q = data.data?.quote;
	const [[cap, pe], [day, vol], [wk, dy]] = article.keyStats.rows;
	return [
		[
			{ label: cap.label, value: m?.marketCap ? withDollar(m.marketCap) : fin?.marketCap.value ? withDollar(fin.marketCap.value) : cap.value },
			{ label: pe.label, value: m?.peRatio != null ? String(m.peRatio) : (fin?.peRatio.value ?? pe.value) },
		],
		[
			{ label: day.label, value: q && q.low > 0 && q.high > 0 ? range(q.low, q.high) : day.value },
			{ label: vol.label, value: vol.value },
		],
		[
			{ label: wk.label, value: m?.week52Low != null && m?.week52High != null ? range(m.week52Low, m.week52High) : wk.value },
			{ label: dy.label, value: m?.dividendYield ?? fin?.dividendYield.value ?? dy.value },
		],
	];
}

type StatRows = readonly (readonly { label: string; value: string }[])[];

/**
 * "Ticker card" 2:4508 / 2:4613: one element in both states (the Smart Animate grows it): unsaved it hugs to 229.8;
 * saved it is 296 with the divider and "View AAPL in My STAK" 27 below the line. The head, price, change and line sit
 * at the same places in both cards, so one card grows into the other. The only control in the card is the saved one's
 * CTA row (2:4629, 320x21): the saved stock detail entered from My STAK (2:5130, `from=my-stak`; `saved=1` travels only
 * when the page itself is the `?saved=1` preview, a real save is in the store already) with the 300 ms push to the left
 * of the phone's "View in My STAK" (1:1599).
 */
function TickerCard({ saved, preview, quote, rail }: { saved: boolean; preview: boolean; quote: Quote | null; rail: RailRefs }) {
	const a = article;
	return (
		<div
			ref={rail.cardRef}
			className="flex w-full shrink-0 flex-col items-start overflow-clip rounded-[16px] bg-[#181f30] p-[20px]"
			style={saved ? { height: CARD_SAVED } : undefined}
		>
			<div className="flex w-full flex-col items-start gap-[10px]">
				<TickerHead quote={quote} />
				<ChangeLine quote={quote} />
				<TickerLine src={saved ? N.chartSaved : N.chart} />
			</div>
			{saved && (
				<div ref={rail.ctaRef} className="mt-[27px] flex w-full flex-col items-start gap-[13px]">
					<div className="h-px w-full shrink-0 bg-[#2a3346]" />
					{/* "CTA" 2:4629: the text left, the chevron (2:4631, drawn pointing down, turned -90deg) at the right end */}
					<Link
						ref={rail.ctaLinkRef}
						to="/stocks/$symbol"
						params={{ symbol: SYMBOL }}
						search={{ from: "my-stak", saved: preview ? 1 : undefined }}
						viewTransition={PUSH_FORWARD}
						className="flex w-full cursor-pointer items-center justify-between overflow-clip py-[2px]"
					>
						<span className="whitespace-nowrap font-geist text-[13px] font-medium leading-[17px] text-[#aeaeae]">{a.ticker.viewInStak}</span>
						<span className="flex h-[6.875px] w-[3.75px] shrink-0 items-center justify-center">
							<span className="block flex-none -rotate-90">
								<img alt="" src={N.chevron} width={6.875} height={3.75} className="block h-[3.75px] w-[6.875px] max-w-none" />
							</span>
						</span>
					</Link>
				</div>
			)}
		</div>
	);
}

/**
 * "Key stats" 2:4518: three rows 34 tall, two 150 cells 20 apart (each cell 30 tall: label 14, 2, value 17). Below
 * 1024 the cells keep their two columns while they fit and otherwise take a second line inside the row (R7), so no
 * figure is ever cut.
 */
function KeyStats({ rows }: { rows: StatRows }) {
	return (
		<div className="flex w-full flex-col items-start gap-[12px] overflow-clip whitespace-nowrap rounded-[16px] bg-[#181f30] p-[20px]">
			<p className="font-sora text-[15px] font-semibold leading-[19px] text-[#f2f6fc]">{article.keyStats.title}</p>
			{rows.map((row) => (
				<div key={row[0]!.label} className="flex h-[34px] w-full items-start gap-[20px] overflow-clip max-lg:h-auto max-lg:flex-wrap max-lg:gap-y-[12px]">
					{row.map((stat) => (
						// Figma clips the 33px cell content at 30; its glyphs end above that line, so the cell does not clip
						// (Chrome's zoomed text below 1440 would otherwise lose the value's bottom pixel row)
						<div key={stat.label} className="flex h-[30px] min-w-0 flex-1 flex-col items-start gap-[2px] max-lg:min-w-[112px]">
							<span className="font-geist text-[11px] leading-[14px] text-[#819abb]">{stat.label}</span>
							<span className="font-geist text-[13px] font-medium leading-[17px] text-[#f2f6fc]">{stat.value}</span>
						</div>
					))}
				</div>
			))}
		</div>
	);
}
