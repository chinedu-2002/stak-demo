import { type CSSProperties, type ReactNode, useCallback } from "react";
import { type DeckPlace, deckStyle, EASE, motionAllowed, onReducedMotionChange, Reveal, RevealLine, useDeckLoop } from "../motion";
import type { SectionProps } from "../types";
import { Glow, HEADING_ID, LANDING_ASSET, LandingButton, SectionFrame, SectionPill } from "../ui";
import "./HowItWorks.css";

/**
 * "How It Works": desktop 1:461, tablet 1:1275, phone 1:1839. Three step cards: 01 and 03 show phone screenshots (Figma's
 * source images, 850 x 1712, drawn 130-175 px wide, so they stay sharp), 02 the swipe deck, built from its Figma layers
 * (three cards, the box and glass-coin art, the 2.5-7 px copy) so it stays sharp at any scale. Each picture is clipped by
 * its "Mask group" rectangle (Figma's mask frame is a plain white rectangle) and melts into its card under Figma's fade.
 *
 * Owner's rule of 2026-11-29: Figma decides positions and sizes, the owner's test site everything else. So the steps are
 * the site's list (`<ol role="list">`, step numbers aria-hidden), the pictures carry its alt texts, the deck is its
 * `role="img"` with its label, the NVDA card shows its price ($122.10), the Save chips its bookmark, and "Explore STAK"
 * opens sign-up in every layout.
 *
 * Motion (the owner's pick of 2026-11-28, "Copy the test site's motion"; values in MOTION.md and ../motion.ts): the pill,
 * the heading and "Explore STAK" reveal as the section scrolls in and the cards rise in one after another; the deck loops
 * (hold, Save on every second card with "Saved to My STAK", swipe) and the two phone screens play the test site's demos:
 * brands picked one by one (card 01) and a collection, then a stock with its chart, opened in My STAK (card 03). The
 * pictures those demos need and Figma does not have (the unpicked brand tiles, the two pushed pages, the chart line, the
 * Save / Saved chips' and toast's bookmarks) are the test site's own, in how-it-works/. Everything rests on the Figma
 * frames: the demo layers are hidden at rest and the deck's cards rest on Figma's boxes. As on the site, the cards are
 * plain list items and their loops never pause on hover or focus. The two phone demos, once started (within a window of
 * the view), keep running on screen or off until the tab is hidden (the owner, 2026-12-06: "it should be active always
 * and running"); nothing moves under reduced motion. The demo layers are cut from OUR screenshots (no box shows around
 * them at any scale: "i dont like this visible boxes", 2026-12-06).
 */
const A = `${LANDING_ASSET}/how-it-works`;
const PHONE = { brands: `${A}/phone-brands.png`, myStak: `${A}/phone-my-stak.png` };
/** The test site's alt texts (its card 01 / 03 pictures) and the deck's label (its role="img" box) */
const ALT = {
	brands: "STAK onboarding screen asking which brands you know or use, with a grid of brand logos to pick from.",
	myStak: "STAK My STAK screen showing your saved stocks grouped into collections such as AI and Tech, Finance and Healthcare.",
	deck: "STAK Discover deck: a stack of stock cards with NVIDIA on top, showing a short explanation, the price, a tip, a Save button and a Swipe down hint.",
};
/**
 * One drawing each: Figma exports the deck's box, light beam and chevron at every card's size; these are the same vectors.
 *
 * The worst frame of every first visit is the one that first draws card 02: the GPU process compiles a program for
 * every new kind of draw in it, 18-19 of them in one raster flush (a 180-250 ms frame at 2560 x 1440, 222-444 ms on a
 * phone; perf-1212/baseline.md C1, BRIEF N21 R2). Measured by swapping pictures into the same build
 * (perf-1212/howItWorks-progress.md, second pass): the box's 13 vector polygons under the deck's clips are about 5 of
 * those programs, the beam's 5-stop gradient path about 2; the box's live feGaussianBlur is none of them (the box with
 * only its blur baked compiles as many as the live file).
 *
 * The BOX stays Figma's live vector (deck-box.svg). As a bitmap it compiled nothing of its own (it shares the coin
 * pictures' programs: 11-12 programs in that frame), but it changed what a visitor sees: Chrome antialiases each
 * polygon at the device pixel, which draws a dark hairline along every fold between two faces, and a bitmap of any size
 * (2 to 8 times the frame was tried) drawn in the card loses 21-87 % of that line's contrast, at every viewport (the
 * review, 2026-12-15: perf-1212/review-howItWorks/seam.txt). Only the polygons as vectors keep the lines, and vectors
 * keep their programs. The rejected bitmaps are kept outside the site, in
 * .claude/tools/landing-2026-11/perf-1212/hiw/rejected (Figma itself draws no fold line there, so they are nearer the
 * design and further from this build: the owner's call, not a silent swap).
 *
 * The BEAM is a bitmap: deck-beam.svg (a curved path filled with a 5-stop gradient at 10 % opacity, no hard edge) as
 * Chrome itself rasterises it (GPU raster, on a transparent page; perf-1212/hiw/bake.mjs) at 4 times Figma's desktop
 * frame (188 x 202), drawn in the same frame with the same bleed (Vec), one file for every screen. Against the live
 * SVG, at 13 viewports from 390 to 2560 px and 1x to 3x, at rest and mid-swipe: no pixel is more than 3 levels off (the
 * beam itself is about 10 levels of light), none outside the beam's own box.
 */
const ART = {
	box: `${A}/deck-box.svg`,
	beam: `${A}/deck-beam-4x.png`,
	chevron: `${A}/deck-chevron.svg`,
	/** the test site's outlined bookmark of its "Save" chip (stroke #aeaeae, its span.deck-save[data-state=save] svg) */
	save: `${A}/deck-save-bookmark.svg`,
	/** the test site's filled bookmark of its "Saved" chip (#d9d9d9) and of "Saved to My STAK" (white) */
	saved: `${A}/deck-saved.svg`,
	toast: `${A}/deck-saved-toast.svg`,
};
/**
 * The section's glows (Figma's blurred ellipses: Ellipse 109 at 359 x 217 and 359 x 109 on desktop, 359 x 148 on tablet).
 * Figma exports them as SVGs that blur the ellipse themselves (feGaussianBlur, stdDeviation 194.227, 1136 px wide); these
 * PNGs are those very SVGs as Chrome rasterises them at 1:1 (on a transparent page, at the same size), drawn in the same
 * box with the same bleed. A bitmap costs nothing to redraw, while the SVG re-ran its blur whenever anything above it
 * changed (a reveal, a deck or demo step): 100-420 ms frames that delayed the reveals after a jump. No layer is needed,
 * so the text over them keeps its static antialiasing with motion on.
 *
 * The section cuts two of them (the big desktop one at its bottom and the frame's right edge, the tablet one at its top and
 * both sides), where they still add 1-3 levels: a straight step across the page. Their "-fade" pictures are the same pixels
 * faded to nothing before each cut edge (over 40-96 px, dithered as Figma dithers its blur; polish-1206/howItWorks/
 * build_glow_fade.py), so no glow ends in a straight edge. The small desktop glow is already 0 at the edges that cut it.
 */
const GLOW = { big: `${A}/glow-359x217-fade.png`, small: `${A}/glow-359x109.png`, tablet: `${A}/glow-t-359x148-fade.png` };
const COIN = { google:`${A}/coin-google.png`, apple: `${A}/coin-apple.png`, nvidia: `${A}/coin-nvidia.png` };
/**
 * Figma's mask frame, a plain white rectangle (how-it-works/mask.svg), as a one-colour gradient tile at the same place and
 * size: the same mask with nothing to load. As an SVG file the mask is fetched only once the card is first painted, and a
 * hidden capture on a busy machine twice drew both phone screens blank (the masked pictures waited on it). Only the deck
 * is masked now; the phone pictures are clipped by the same rectangle (Picture).
 */
const MASK = "linear-gradient(#fff, #fff)";
/** The export bleed of the box art (its layer blur) and of the light beam behind each coin, as Figma gives them */
const BOX_BLEED = "0 -7.17% -13.17% -4.34%";
const BEAM_BLEED = "0 0.39% 0 0.37%";
/** Figma "Frame 173": the fade that melts each picture into its card */
const FADE = "linear-gradient(to bottom, rgba(16,23,42,0) 40.429%, #10172a 73.762%)";
const deckCard = (top: string) => `linear-gradient(to bottom, ${top}, #0c1526)`;
/**
 * The step numbers are "Squarish Sans CT" Regular, not the headings' small-caps cut. Figma sets it on its hhea metrics
 * (ascent 2086, descent 728 per 2048), Chrome on its typo metrics (1560 / 488): in the same line box Chrome's glyphs sit
 * about 2 px higher, so they are moved down by the difference of the two baselines (see baselineGap).
 */
const NUM_FONT = '"Squarish Sans CT", sans-serif';
const NUM_FIGMA = [2086 / 2048, 728 / 2048] as const;
const NUM_CHROME = [1560 / 2048, 488 / 2048] as const;
/** Ascent / descent per em of Geist and Sora (their hhea and typo metrics agree, so Figma and Chrome use the same ones) */
const GEIST = [1.005, 0.295] as const;
const SORA = [0.97, 0.29] as const;
/**
 * How far Figma's baseline sits below Chrome's in the same line box: Figma puts it at ascent + half the leading, exactly;
 * Chrome rounds the ascent and descent to whole pixels and floors the half-leading (the model of the site's .stak-figma
 * rule). At the deck's 2-7 px sizes that rounding is up to 0.7 px, so its visible copy is moved by this (a relative offset,
 * the boxes stay put); the step numbers also differ in the metrics themselves.
 */
function baselineGap(size: number, lh: number, figma: readonly [number, number], chrome: readonly [number, number] = figma) {
	const a = Math.round(chrome[0] * size);
	const d = Math.round(chrome[1] * size);
	return figma[0] * size + (lh - (figma[0] + figma[1]) * size) / 2 - (a + Math.floor((lh - a - d) / 2 + 0.01));
}

const STEPS = [
	{ num: "01 /", title: "Tell Us Who You Are", body: "Pick brands you know, then take a quick risk quiz. STAK learns your goals and your vibe. No spreadsheets. No jargon." },
	{ num: "02 /", title: "Swipe Through Stocks", body: "Swipe down for the next stock. Like one? Tap Save and it lands in My STAK. It’s that simple." },
	{ num: "03 /", title: "STAK Before You Spend", body: "Practice with real market data and zero real money. Build confidence before you commit a single dollar." },
] as const;

/** The steps list (the site's `<ol role="list">` of 3 `<li>`; Tailwind's preflight drops the markers and spacing) */
const LIST = "m-0 list-none p-0";
/**
 * Each card is its own stacking context, so its z-index 1 layers (picture, deck, fade) paint over its text inside the
 * card, in the card's turn. Without it they joined the page's stacking context and painted after every card: while
 * cards 02 and 03 rose in (a transform transition), Chrome assumed they could overlap anything painted after them and
 * gave card 01's picture a layer of its own, drawn soft until card 03 had landed (the still screenshot snapped sharp
 * 0.8 s after card 01 stopped moving; fix round 2026-12-06). The rest state is the same paint order.
 */
const CARD = "relative isolate shrink-0 overflow-clip bg-[#10172a]";

export function HowItWorks({ layout, actions }: SectionProps) {
	return (
		<SectionFrame layout={layout} section="howItWorks" labelledBy={HEADING_ID.howItWorks}>
			{layout === "desktop" ? (
				<Desktop onExplore={actions.signup} />
			) : layout === "tablet" ? (
				<Tablet onExplore={actions.signup} />
			) : (
				<Phone onExplore={actions.signup} />
			)}
		</SectionFrame>
	);
}

function Desktop({ onExplore }: { onExplore: () => void }) {
	const card = `${CARD} h-[391px] w-[389px] rounded-[12px]`;
	const text = { left: 30, top: 213, width: 330 };
	const body = { width: 330, height: 54 };
	return (
		<>
			<Glow src={GLOW.big} box={{ left: 839, top: 529, width: 359, height: 217 }} inset="-179.01% -108.2%" />
			<Glow src={GLOW.small} box={{ left: 329, top: 368, width: 359, height: 109 }} inset="-356.38% -108.2%" />
			<div className="absolute top-[70px] left-[100px] flex w-[1201px] flex-col items-center gap-[159px]">
				<div className="flex w-[926px] shrink-0 flex-col items-center gap-[77px]">
					<Reveal kind="up" className="flex shrink-0">
						<SectionPill layout="desktop" label="How It Works" labelWidth={94} />
					</Reveal>
					<Reveal kind="lines" as="h2" id={HEADING_ID.howItWorks} className="lp-squarish m-0 w-full shrink-0 text-center text-[40px] leading-[45px] text-white">
						<RevealLine className="block leading-[45px]">Pick. Save. Practice.</RevealLine>
					</Reveal>
				</div>
				<div className="flex w-full shrink-0 flex-col items-center gap-[110px]">
					<Reveal kind="stagger" as="ol" role="list" className={`${LIST} flex w-full shrink-0 items-center gap-[17px]`}>
						<li className={card}>
							<Picture src={PHONE.brands} alt={ALT.brands} box={[106.571, 14.345, 175.322, 353.119]} mask={[-10.079, -6.719, 191.509, 193.749]}>
								<BrandsSteps />
							</Picture>
							<StepText step={STEPS[0]} at={text} body={body} />
							<Fade className="top-[174px] left-0 h-[45px] w-[389px] rounded-[6.598px]" />
						</li>
						<li className={card}>
							<Deck spec={DESKTOP_DECK} />
							<StepText step={STEPS[1]} at={text} body={body} />
							<Fade className="top-[174px] left-0 h-[45px] w-[389px] rounded-[6.598px]" />
						</li>
						<li className={card}>
							<Picture src={PHONE.myStak} alt={ALT.myStak} box={[106.572, 17.345, 175.32, 353.115]} mask={[-10.08, -1.719, 191.509, 193.749]}>
								<MyStakSteps />
							</Picture>
							<StepText step={STEPS[2]} at={text} body={body} />
							<Fade className="top-[174px] left-0 h-[45px] w-[389px] rounded-[6.598px]" />
						</li>
					</Reveal>
					<Reveal kind="up" className="flex">
						<LandingButton label="Explore STAK" labelWidth={121} onClick={onExplore} />
					</Reveal>
				</div>
			</div>
		</>
	);
}

function Tablet({ onExplore }: { onExplore: () => void }) {
	const card = `${CARD} h-[297.889px] w-[296.366px] rounded-[9.142px]`;
	const body = { width: 251.415, height: 45 };
	return (
		<>
			{/* Ellipse 109 (1:1276): the same glow as The Problem's tablet frame (its problem/glow-t-359x148.svg, rasterised) */}
			<Glow src={GLOW.tablet} box={{ left: 231, top: 201, width: 359, height: 148 }} inset="-262.47% -108.2%" />
			<div className="absolute top-[110px] left-[104.5px] flex w-[601px] flex-col items-center gap-[60px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="tablet" label="How It Works" labelWidth={80} />
				</Reveal>
				<Reveal kind="lines" as="h2" id={HEADING_ID.howItWorks} className="lp-squarish m-0 w-full shrink-0 text-center text-[32px] leading-[45px] text-white">
					<RevealLine className="block leading-[45px]">Pick. Save. Practice.</RevealLine>
				</Reveal>
			</div>
			<div className="absolute top-[387px] left-[102.656px] flex flex-col items-center gap-[83.805px]">
				{/* Figma's row (01, 02) over the wide 03, as a two-column grid (03 spans both), so the steps stay one list; the
				    cards rise in reading order: 01 and 02, then 03 */}
				<Reveal kind="stagger" as="ol" role="list" className={`${LIST} grid shrink-0 grid-cols-[296.366px_296.366px] items-start gap-[12.952px]`}>
					<li className={card}>
						<Picture src={PHONE.brands} alt={ALT.brands} box={[80.462, 13.601, 129.801, 261.435]} mask={[-7.462, -4.975, 141.785, 143.444]}>
							<BrandsSteps />
						</Picture>
						<StepText step={STEPS[0]} compact at={{ left: 22.858, top: 155.606, width: 251.415 }} body={body} />
						<Fade className="top-[131.803px] left-0 h-[33.316px] w-[288px] rounded-[4.885px]" />
					</li>
					{/* card 02's fade (1:1422) is hidden in this frame, so "Swipe down" shows under the deck */}
					<li className={card}>
						<Deck spec={TABLET_DECK} />
						<StepText step={STEPS[1]} compact at={{ left: 22.858, top: 155.61, width: 251.415 }} body={body} />
					</li>
					<li className={`${CARD} col-span-2 h-[297.889px] w-[605.683px] rounded-[9.142px]`}>
						<Picture src={PHONE.myStak} alt={ALT.myStak} box={[330.194, 57.919, 172.329, 347.092]} mask={[-9.909, -1.69, 188.242, 190.444]}>
							<MyStakSteps />
						</Picture>
						<StepText step={STEPS[2]} compact titleHeight={22.856} at={{ left: 28.953, top: 92.039, width: 251.415 }} body={{ width: 204.942, height: 41.141 }} />
						<Fade className="top-[213.084px] left-[229.661px] h-[41.673px] w-[360.243px] rounded-[6.111px]" />
					</li>
				</Reveal>
				<Reveal kind="up" className="flex">
					<LandingButton label="Explore STAK" size="md" labelWidth={92} onClick={onExplore} />
				</Reveal>
			</div>
		</>
	);
}

function Phone({ onExplore }: { onExplore: () => void }) {
	const card = `${CARD} h-[297.889px] w-[296.366px] rounded-[9.142px]`;
	const text = { left: 22.858, top: 155.606, width: 251.415 };
	const body = { width: 251.415, height: 45 };
	return (
		<div className="absolute top-[70px] left-[41.5px] flex w-[308px] flex-col items-center gap-[70px]">
			<div className="flex w-full shrink-0 flex-col items-center gap-[60px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="phone" label="How It Works" labelWidth={80} />
				</Reveal>
				<Reveal kind="lines" as="h2" id={HEADING_ID.howItWorks} className="lp-squarish m-0 shrink-0 text-center text-[30px] whitespace-nowrap text-white">
					<RevealLine className="block leading-[35px] whitespace-pre">{"Pick. Save. "}</RevealLine>
					<RevealLine className="block leading-[35px] whitespace-pre">Practice.</RevealLine>
				</Reveal>
			</div>
			<div className="flex shrink-0 flex-col items-center gap-[83.805px]">
				<Reveal kind="stagger" as="ol" role="list" className={`${LIST} flex shrink-0 flex-col items-start gap-[12.952px]`}>
					<li className={card}>
						<Picture src={PHONE.brands} alt={ALT.brands} box={[80.462, 13.601, 129.801, 261.435]} mask={[-7.462, -4.975, 141.785, 143.444]}>
							<BrandsSteps />
						</Picture>
						<StepText step={STEPS[0]} compact at={text} body={body} />
						<Fade className="top-[131.803px] left-0 h-[33.316px] w-[288px] rounded-[4.885px]" />
					</li>
					<li className={card}>
						<Deck spec={PHONE_DECK} />
						<StepText step={STEPS[1]} compact at={text} body={body} />
						<Fade className="top-[131.803px] left-0 h-[33.316px] w-[288px] rounded-[4.885px]" />
					</li>
					<li className={card}>
						<Picture src={PHONE.myStak} alt={ALT.myStak} box={[80.372, 13.351, 137.77, 277.486]} mask={[-7.921, -1.351, 150.492, 152.252]}>
							<MyStakSteps />
						</Picture>
						<StepText step={STEPS[2]} compact at={text} body={body} />
						<Fade className="top-[131.803px] left-0 h-[33.316px] w-[288px] rounded-[4.885px]" />
					</li>
				</Reveal>
				<Reveal kind="up" className="flex">
					<LandingButton label="Explore STAK" size="md" labelWidth={92} onClick={onExplore} />
				</Reveal>
			</div>
		</div>
	);
}

/**
 * A card's copy: the step number (aria-hidden, as on the site: the list numbers the steps), the title (Sora SemiBold) and
 * the body (Sora Light, 62% white), each in Figma's own line box.
 */
function StepText({
	step,
	at,
	body,
	compact,
	titleHeight,
}: {
	step: (typeof STEPS)[number];
	at: { left: number; top: number; width: number };
	body: { width: number; height: number };
	compact?: boolean;
	/** the tablet's wide card 03 sets its title in a 22.856 px box (Figma; its Regular weight is the site's SemiBold, PARITY) */
	titleHeight?: number;
}) {
	const t = compact
		? { num: 22.856, numLh: 33, title: 16, titleLh: 20, gap: 6.095, size: 12, lh: 15 }
		: { num: 30, numLh: 44, title: 20, titleLh: 25, gap: 8, size: 14, lh: 18 };
	return (
		<div className="absolute flex flex-col items-start gap-[10px]" style={{ left: at.left, top: at.top, width: at.width }}>
			<p
				aria-hidden="true"
				className="relative m-0 shrink-0 font-normal whitespace-nowrap text-white"
				style={{ fontFamily: NUM_FONT, fontSize: t.num, lineHeight: `${t.numLh}px`, top: baselineGap(t.num, t.numLh, NUM_FIGMA, NUM_CHROME) }}
			>
				{step.num}
			</p>
			<div className="flex w-full shrink-0 flex-col items-start" style={{ gap: t.gap }}>
				<h3
					className="lp-sora m-0 shrink-0 font-semibold whitespace-nowrap text-white"
					style={{ fontSize: t.title, lineHeight: `${t.titleLh}px`, height: titleHeight }}
				>
					{step.title}
				</h3>
				<p className="lp-sora m-0 shrink-0 font-light text-[rgba(255,255,255,0.62)]" style={{ fontSize: t.size, lineHeight: `${t.lh}px`, width: body.width, height: body.height }}>
					{step.body}
				</p>
			</div>
		</div>
	);
}

/**
 * Figma's "Mask group": its mask frame is a white rectangle, so the content shows through that rectangle only. `clip`
 * "border-box" also cuts whatever lies outside the element's box (Chrome leaves content outside the box unmasked under
 * mask-clip: no-clip): the deck, whose box is its mask rectangle, so a card swiping out is cut at its edge as on the site.
 * Only the deck is masked (its 2-7 px copy needs the mask's greyscale antialiasing); the phone pictures are clipped by
 * the same rectangle (see Picture).
 */
function maskStyle(x: number, y: number, width: number, height: number, clip: "no-clip" | "border-box" = "no-clip"): CSSProperties {
	return {
		maskImage: MASK,
		maskMode: "alpha",
		maskComposite: "intersect",
		maskClip: clip,
		maskRepeat: "no-repeat",
		maskPosition: `${x}px ${y}px`,
		maskSize: `${width}px ${height}px`,
	};
}

/**
 * A phone screenshot at its Figma box, clipped by its mask group (mask = [x, y, width, height] from the picture's corner),
 * with the site's alt text. `children` (a step demo, decorative) are laid over the screenshot in the same box and clipped
 * by the same rectangle.
 *
 * Figma's mask frame is a plain rectangle, so it is applied as that rectangle's clip-path (negative insets where it
 * reaches past the picture), not as a CSS mask: a masked box is drawn into a separate surface whenever something inside
 * it animates, and that surface resampled the screenshot about 0.25 px off and softer, so the whole phone screen went
 * soft and snapped sharp again with every demo step (review 2026-12-06: still parts changed by up to 85-151 levels
 * between frames at 1920 and 2560). A rectangular clip needs no surface: the screenshot is drawn the same way, still
 * or animating.
 *
 * In each card the picture (or deck) comes first, the site's reading order (alt, then the step), but it still paints over
 * the step's text as in Figma's layers (text, picture, fade): the picture, the deck and the fade are z-index 1. Its box
 * reaches under the text (the mask cuts it above), and text painted over it would be pulled into its compositing layer
 * whenever a demo runs and lose its normal antialiasing.
 */
function Picture({
	src,
	alt,
	box,
	mask,
	children,
}: {
	src: string;
	alt: string;
	box: [number, number, number, number];
	mask: [number, number, number, number];
	children?: ReactNode;
}) {
	const [left, top, width, height] = box;
	const [x, y, w, h] = mask;
	const px = (v: number) => `${Number(v.toFixed(4))}px`;
	const clipPath = `inset(${px(y)} ${px(width - (x + w))} ${px(height - (y + h))} ${px(x)})`;
	return (
		<div className="absolute z-[1]" style={{ left, top, width, height, clipPath }}>
			<img alt={alt} src={src} decoding="async" className="pointer-events-none absolute inset-0 size-full max-w-none object-cover" />
			{children}
		</div>
	);
}

function Fade({ className }: { className: string }) {
	return <div aria-hidden="true" className={`absolute z-[1] overflow-clip ${className}`} style={{ backgroundImage: FADE }} />;
}

/**
 * A vector layer Figma exports with a bleed: the layer's frame [left, top, width, height], then the export's inset. The
 * picture (the SVG, or a bitmap of it: see ART) is stretched to that box whatever its own pixel size
 * (preserveAspectRatio="none" in the SVGs; an <img>'s default fill for the bitmap).
 */
function Vec({ src, box, inset }: { src: string; box: readonly [number, number, number, number]; inset: string }) {
	const [left, top, width, height] = box;
	return (
		<div className="absolute" style={{ left, top, width, height }}>
			<div className="absolute" style={{ inset }}>
				<img alt="" src={src} className="block size-full max-w-none" />
			</div>
		</div>
	);
}

/**
 * One run of the deck's visible copy (Geist, or Sora for the price) in Figma's box - width and height in whole pixels, the
 * height the line height unless given ("auto": as many lines as it takes) - with its glyphs on Figma's baseline.
 */
function Copy({
	size,
	lh,
	w,
	h,
	sora,
	className,
	style,
	children,
}: {
	size: number;
	lh: number;
	w?: number;
	h?: number | "auto";
	sora?: boolean;
	className: string;
	style?: CSSProperties;
	children: ReactNode;
}) {
	return (
		<p
			className={`relative m-0 shrink-0 ${sora ? "lp-sora" : "font-geist"} ${className}`}
			style={{ fontSize: size, lineHeight: `${lh}px`, width: w, height: h === "auto" ? undefined : (h ?? lh), top: baselineGap(size, lh, sora ? SORA : GEIST), ...style }}
		>
			{children}
		</p>
	);
}

/* ───────────────────────────── The deck (card 02) ───────────────────────────── */

type Box = readonly [number, number, number, number];
type DeckId = "nvda" | "aapl" | "googl";
/** Figma's paint order: GOOGL at the back, AAPL in the middle, NVDA in front (the loop's [front, mid, back] is the reverse) */
const DECK_ORDER: readonly DeckId[] = ["googl", "aapl", "nvda"];
const DECK_IDS = ["nvda", "aapl", "googl"] as const;

/** The three stocks, with Figma's copy (each card's own frame: 1:608 NVDA, 1:573 AAPL, 1:536 GOOGL); NVDA's price is the
 *  test site's ($122.10, PARITY nvda-price; Figma $438.20) */
const DECK_CARD: Record<DeckId, { ticker: string; blurb: string; price: string; change: string; tip: string; coin: string }> = {
	nvda: {
		ticker: "NVDA · NVIDIA Corp",
		blurb: "Chip demand is outrunning supply, and NVIDIA sets the prices.",
		price: "$122.10",
		change: "▲ 2.4% today",
		tip: "Chip stocks swing hard. Small stakes, long views.",
		coin: COIN.nvidia,
	},
	aapl: {
		ticker: "AAPL · Apple Inc",
		blurb: "Two billion devices, and every one of them keeps paying Apple.",
		price: "$232.40",
		change: "▲ 0.8% today",
		tip: "Steady giants move slower. Stable stocks often do.",
		coin: COIN.apple,
	},
	googl: {
		ticker: "GOOGL · Alphabet Inc",
		blurb: "Search pays for everything, and nine billion-user products ride behind it.",
		price: "$186.90",
		change: "▲ 1.2% today",
		tip: "Ad money moves with the economy, so some quarters just drift.",
		coin: COIN.google,
	},
};

/** The mid / back places' colours (a tint layer over the front card's own, shown at that place) */
const DECK_TINT = { mid: { card: "#283e5d", pic: "#253a59" }, back: { card: "#263d5d", pic: "#2f486e" } } as const;

/**
 * One frame's deck, in that frame's px. Every card is built at the front card's size (Figma's front NVDA card) and moved
 * into the mid / back places by a turn and a scale, so any card can take any place. `rest` holds what Figma draws on each
 * card at its own place, divided by that place's scale: its top padding, its Save chip's top and its height (the back and
 * mid cards are not exact scaled copies of the front one: the back card keeps a 1.398 px top padding, both put their chip
 * 0.35 deck units higher). With those heights the scaled boxes are Figma's boxes, whose centres are `places`.
 */
interface DeckSpec {
	/** the front card's width / 122.281 (desktop 1, tablet 0.7858213, phone 0.8468278) */
	unit: number;
	/** the stack (cards + hint) in the card, and its "Mask group" rectangle [x, y, width, height] from the stack's corner */
	stack: { top: number; left: number; width: number; height?: number; gap: number; mask: Box };
	cardsHeight: number;
	frontTop: number;
	card: { width: number; gap: number; radius: number };
	pic: { width: number; height: number; radius: number };
	art: { top: number; width: number; height: number };
	box: Box;
	beam: Box;
	coin: { top: number; left: number; size: number };
	/** GOOGL's coin, turned -49.53deg in its square */
	turn: { top: number; left: number; square: number; size: number };
	/** the Save chip: left (card px), Figma's width, and its padding / label box / plus icon */
	chip: { left: number; width: number; gap: number; radius: number; px: number; py: number; size: number; label: readonly [number, number]; icon: number };
	body: { px: number; pb: number; gap: number; head: number };
	ticker: { size: number; lh: number };
	blurb: { size: number; lh: number; h: number };
	price: { size: number; lh: number; gap: number };
	change: { size: number; lh: number; mt: number };
	tip: { gap: number; radius: number; px: number; py: number; label: { size: number; lh: number; w: number; tracking: number }; text: { size: number; lh: number } };
	/**
	 * NVDA's whole-pixel copy boxes (Figma's front card). Figma hugs a text box to its text and rounds it up to whole
	 * pixels: its "$438.20" boxes (30 / 24 / 26) are Chrome's text widths (29.656 / 23.328 / 25.109) rounded up. The
	 * price is now the site's "$122.10" (26.391 / 20.766 / 22.344 in Chrome), so its box is that rounded up the same way
	 * (27 / 21 / 23) and "▲ 2.4% today" follows it at Figma's gap.
	 */
	nvda: { tickerW: number; priceW: number; changeW: number; tipH: number };
	gesture: { gap: number; chevron: readonly [number, number]; chevronGap: number; size: number; label: readonly [number, number] };
	places: { back: DeckPlace; mid: DeckPlace };
	rest: Record<DeckId, { padTop: number; chipTop: number; height: number }>;
}

/** A value Figma draws on a card scaled by `scale`, in the full-size card's px */
const full = (scale: number, v: number) => v / scale;

/** Desktop deck (1:534 in mask group 1:532). Back (GOOGL) 1:536 at 0.7194491, mid (AAPL) 1:573 at 0.8557581. */
const DESKTOP_DECK: DeckSpec = (() => {
	const B = 0.7194491;
	const M = 0.8557581;
	const card = 122.281;
	const pic = 118.788;
	const chipLeft = (card - pic) / 2 + 93.982;
	return {
		unit: 1,
		stack: { top: 19.176, left: 129.719, width: card, gap: 3.494, mask: [-33.227, -3.55, 191.509, 193.749] },
		cardsHeight: 169.325,
		frontTop: 19.094,
		card: { width: card, gap: 8.734, radius: 7.686 },
		pic: { width: pic, height: 80.007, radius: 6.289 },
		art: { top: 11.79, width: 69.875, height: 94.512 },
		box: [-5.24, 25.88, 80.356, 72.301],
		beam: [12.06, -1.75, 47.337, 50.506],
		coin: { top: 6.03, left: 10.48, size: 48.563 },
		turn: { top: full(B, -3.14), left: full(B, 0.5), square: full(B, 49.256), size: full(B, 34.939) },
		chip: { left: chipLeft, width: 24.1497, gap: 2.096, radius: 5.59, px: 4.542, py: 2.446, size: 4.193, label: [10, 5], icon: 2.97 },
		body: { px: 6.289, pb: 5.59, gap: 6.638, head: 2.795 },
		ticker: { size: 3.494, lh: 5 },
		blurb: { size: 5.59, lh: 8.036, h: 17 },
		price: { size: 6.988, lh: 9, gap: 3.144 },
		change: { size: 3.843, lh: 5, mt: 3 },
		tip: { gap: 2.795, radius: 3.494, px: 4.193, py: 3.144, label: { size: 3.494, lh: 5, w: 6, tracking: 0.3144 }, text: { size: 3.843, lh: 5.241 } },
		nvda: { tickerW: 32, priceW: 27, changeW: 25, tipH: 6 },
		gesture: { gap: 1.747, chevron: [5.59, 2.795], chevronGap: 0.349, size: 3.494, label: [20, 5] },
		places: { back: { x: 61.241, y: 39.653, rotate: 4.03, scale: B }, mid: { x: 61.162, y: 56.422, rotate: -2.33, scale: M } },
		rest: {
			nvda: { padTop: 1.398, chipTop: 1.398 + 2.0966, height: 152.6433 },
			aapl: { padTop: full(M, 1.196), chipTop: full(M, 2.6903), height: full(M, 129.961) },
			googl: { padTop: full(B, 1.398), chipTop: full(B, 2.2621), height: full(B, 111.587) },
		},
	};
})();

/** Tablet deck (1:1305 in mask group 1:1303). Back 1:1307 at 0.7194427, mid 1:1344 at 0.8557614. */
const TABLET_DECK: DeckSpec = (() => {
	const B = 0.7194427;
	const M = 0.8557614;
	const card = 96.091;
	const pic = 93.346;
	const chipLeft = (card - pic) / 2 + 73.8527;
	return {
		unit: card / 122.281,
		stack: { top: 14.164, left: 98.619, width: card, height: 145.774, gap: 2.745, mask: [-26.11, -2.79, 150.491, 152.251] },
		cardsHeight: 133.059,
		frontTop: 15.004,
		card: { width: card, gap: 6.864, radius: 6.04 },
		pic: { width: pic, height: 62.871, radius: 4.942 },
		art: { top: 9.26, width: 54.909, height: 74.269 },
		box: [-4.12, 20.34, 63.146, 56.815],
		beam: [9.47, -1.37, 37.198, 39.689],
		coin: { top: 4.74, left: 8.24, size: 38.162 },
		turn: { top: full(B, -2.47), left: full(B, 0.39), square: full(B, 38.706), size: full(B, 27.455) },
		chip: { left: chipLeft, width: 19.1191, gap: 1.647, radius: 4.393, px: 3.569, py: 1.922, size: 3.295, label: [8, 4], icon: 2.334 },
		body: { px: 4.942, pb: 4.393, gap: 5.216, head: 2.196 },
		ticker: { size: 2.745, lh: 4 },
		blurb: { size: 4.393, lh: 6.315, h: 13 },
		price: { size: 5.491, lh: 7, gap: 2.471 },
		change: { size: 3.02, lh: 4, mt: 2 },
		tip: { gap: 2.196, radius: 2.745, px: 3.295, py: 2.471, label: { size: 2.745, lh: 4, w: 5, tracking: 0.2471 }, text: { size: 3.02, lh: 4.118 } },
		nvda: { tickerW: 25, priceW: 21, changeW: 19, tipH: 5 },
		gesture: { gap: 1.373, chevron: [4.393, 2.196], chevronGap: 0.275, size: 2.745, label: [16, 4] },
		places: { back: { x: 48.1655, y: 31.765, rotate: 4.03, scale: B }, mid: { x: 48.0515, y: 44.16, rotate: -2.33, scale: M } },
		rest: {
			nvda: { padTop: 1.098, chipTop: 1.098 + 1.6477, height: 119.8748 },
			aapl: { padTop: full(M, 0.94), chipTop: full(M, 2.1139), height: full(M, 101.767) },
			googl: { padTop: full(B, 1.098), chipTop: full(B, 1.7776), height: full(B, 88.897) },
		},
	};
})();

/** Phone deck (1:1870 in mask group 1:1868). Back 1:1872 at 0.7194425, mid 1:1909 at 0.8557521. */
const PHONE_DECK: DeckSpec = (() => {
	const B = 0.7194425;
	const M = 0.8557521;
	const card = 103.551;
	const pic = 100.592;
	const chipLeft = (card - pic) / 2 + 79.5859;
	return {
		unit: card / 122.281,
		stack: { top: 6.381, left: 94.82, width: card, height: 157.09, gap: 2.959, mask: [-28.137, -3.006, 162.174, 164.071] },
		cardsHeight: 143.389,
		frontTop: 16.169,
		card: { width: card, gap: 7.396, radius: 6.509 },
		pic: { width: pic, height: 67.752, radius: 5.325 },
		art: { top: 9.98, width: 59.172, height: 80.035 },
		box: [-4.44, 21.91, 68.047, 61.226],
		beam: [10.21, -1.48, 40.086, 42.77],
		coin: { top: 5.11, left: 8.88, size: 41.124 },
		turn: { top: full(B, -2.66), left: full(B, 0.43), square: full(B, 41.711), size: full(B, 29.587) },
		chip: { left: chipLeft, width: 20.9823, gap: 1.775, radius: 4.734, px: 3.846, py: 2.071, size: 3.55, label: [9, 5], icon: 2.515 },
		body: { px: 5.325, pb: 4.734, gap: 5.621, head: 2.367 },
		ticker: { size: 2.959, lh: 4 },
		blurb: { size: 4.734, lh: 6.805, h: 14 },
		price: { size: 5.917, lh: 7, gap: 2.663 },
		change: { size: 3.254, lh: 4, mt: 3 },
		tip: { gap: 2.367, radius: 2.959, px: 3.55, py: 2.663, label: { size: 2.959, lh: 4, w: 5, tracking: 0.2663 }, text: { size: 3.254, lh: 4.438 } },
		nvda: { tickerW: 27, priceW: 23, changeW: 21, tipH: 5 },
		gesture: { gap: 1.479, chevron: [4.734, 2.367], chevronGap: 0.296, size: 2.959, label: [17, 4] },
		places: { back: { x: 51.8745, y: 33.8, rotate: 4.03, scale: B }, mid: { x: 51.7635, y: 47.1505, rotate: -2.33, scale: M } },
		rest: {
			nvda: { padTop: 1.183, chipTop: 1.183 + 1.7756, height: 127.9294 },
			aapl: { padTop: full(M, 1.013), chipTop: full(M, 2.2781), height: full(M, 108.805) },
			googl: { padTop: full(B, 1.183), chipTop: full(B, 1.9156), height: full(B, 94.935) },
		},
	};
})();

type CardData = ReturnType<ReturnType<typeof useDeckLoop>["cardProps"]>;

/**
 * Chrome lays boxes out in 1/64 px units, flooring each offset. The stack now sits inside the clip box instead of
 * directly in the card, so its offset inside the box is the difference of the two floored offsets: the stack lands on
 * the very 1/64 px it had in the card (a plain difference of Figma's values can land 1/64 px off, which re-antialiases
 * all of the deck's 2-7 px copy).
 */
const layoutUnit = (v: number) => Math.floor(v * 64) / 64;

/**
 * Card 02's deck: Figma's three cards at rest, looping as on the test site (../motion.ts useDeckLoop, the site's k():
 * hold, Save on every second card, swipe; only while 35% of the box is in view, the tab is visible and motion is allowed;
 * never paused by hover or focus). The deck element is the site's [data-deck] box, Figma's "Mask group" rectangle (a
 * plain white rectangle, so it clips: a card swiping out is cut at its edge): `role="img"` with the site's label, the
 * stack inside it (cards, toast, hint) aria-hidden at Figma's place. It clips with Figma's mask (mask-clip: border-box,
 * so nothing outside the box is drawn), not overflow: a masked box draws its copy with greyscale antialiasing, as Figma
 * does (overflow clipping gave the 2-7 px copy colour fringes).
 */
function Deck({ spec }: { spec: DeckSpec }) {
	const deck = useDeckLoop(DECK_IDS, { saveBeat: true });
	const s = spec;
	const [mx, my, mw, mh] = s.stack.mask;
	const box = { left: s.stack.left + mx, top: s.stack.top + my };
	return (
		<div
			role="img"
			aria-label={ALT.deck}
			{...deck.deckProps}
			className="lp-deck absolute z-[1] select-none"
			style={{ ...box, width: mw, height: mh, ...maskStyle(0, 0, mw, mh, "border-box"), ...deckStyle(s.unit, s.places.back, s.places.mid) }}
		>
			<div
				aria-hidden="true"
				className="absolute flex flex-col items-start"
				style={{
					left: layoutUnit(s.stack.left) - layoutUnit(box.left),
					top: layoutUnit(s.stack.top) - layoutUnit(box.top),
					width: s.stack.width,
					height: s.stack.height,
					gap: s.stack.gap,
				}}
			>
				<div className="relative w-full shrink-0" style={{ height: s.cardsHeight }}>
					{DECK_ORDER.map((id) => (
						<DeckCard key={id} id={id} spec={s} data={deck.cardProps(id)} />
					))}
				</div>
				<Toast unit={s.unit} />
				<Gesture {...s.gesture} />
			</div>
		</div>
	);
}

/** One stock card at the front card's size, placed by its data-pos (motion.css .lp-deck-card), coloured for its place. */
function DeckCard({ id, spec, data }: { id: DeckId; spec: DeckSpec; data: CardData }) {
	const s = spec;
	const c = DECK_CARD[id];
	const rest = s.rest[id];
	const nvda = id === "nvda";
	return (
		<div
			className="lp-deck-card hiw-deck-card absolute left-0 flex flex-col items-center overflow-clip"
			{...data}
			style={{ top: s.frontTop, width: s.card.width, height: rest.height, gap: s.card.gap, borderRadius: s.card.radius, paddingTop: rest.padTop }}
		>
			<span className="lp-deck-tint hiw-deck-tint" data-tint="mid" style={{ backgroundImage: deckCard(DECK_TINT.mid.card) }} />
			<span className="lp-deck-tint hiw-deck-tint" data-tint="back" style={{ backgroundImage: deckCard(DECK_TINT.back.card) }} />
			<div className="hiw-deck-pic relative isolate shrink-0 overflow-clip" style={{ width: s.pic.width, height: s.pic.height, borderRadius: s.pic.radius }}>
				<span className="lp-deck-tint hiw-deck-tint" data-tint="mid" style={{ backgroundColor: DECK_TINT.mid.pic }} />
				<span className="lp-deck-tint hiw-deck-tint" data-tint="back" style={{ backgroundColor: DECK_TINT.back.pic }} />
				<div className="absolute left-1/2 -translate-x-1/2" style={{ top: s.art.top, width: s.art.width, height: s.art.height }}>
					<Vec src={ART.box} box={s.box} inset={BOX_BLEED} />
					<Vec src={ART.beam} box={s.beam} inset={BEAM_BLEED} />
					{id === "googl" ? (
						<div className="absolute flex items-center justify-center" style={{ top: s.turn.top, left: s.turn.left, width: s.turn.square, height: s.turn.square }}>
							<img alt="" src={c.coin} className="block max-w-none flex-none rotate-[-49.53deg] object-cover" style={{ width: s.turn.size, height: s.turn.size }} />
						</div>
					) : (
						<img alt="" src={c.coin} className="absolute max-w-none object-cover" style={{ top: s.coin.top, left: s.coin.left, width: s.coin.size, height: s.coin.size }} />
					)}
				</div>
			</div>
			<div className="relative flex w-full shrink-0 flex-col items-start overflow-clip" style={{ padding: `0 ${s.body.px}px ${s.body.pb}px` }}>
				<div className="flex w-full shrink-0 flex-col items-start" style={{ gap: s.body.gap }}>
					<div className="flex w-full shrink-0 flex-col items-start" style={{ gap: s.body.head }}>
						<Copy size={s.ticker.size} lh={s.ticker.lh} w={nvda ? s.nvda.tickerW : undefined} className="font-normal whitespace-nowrap text-[#819abb]">
							{c.ticker}
						</Copy>
						<div className="flex w-full shrink-0 flex-col items-start" style={{ gap: s.body.head }}>
							<Copy size={s.blurb.size} lh={s.blurb.lh} h={s.blurb.h} className="w-full font-normal text-white">
								{c.blurb}
							</Copy>
							<div className="flex shrink-0 items-start overflow-clip whitespace-nowrap" style={{ gap: s.price.gap }}>
								<Copy sora size={s.price.size} lh={s.price.lh} w={nvda ? s.nvda.priceW : undefined} className="font-semibold text-white">
									{c.price}
								</Copy>
								<Copy
									size={s.change.size}
									lh={s.change.lh}
									w={nvda ? s.nvda.changeW : undefined}
									className="font-medium text-[#2fd08a]"
									style={{ marginTop: s.change.mt }}
								>
									{c.change}
								</Copy>
							</div>
						</div>
					</div>
					<div
						className="flex w-full shrink-0 items-center overflow-clip bg-[rgba(105,179,202,0.1)]"
						style={{ gap: s.tip.gap, borderRadius: s.tip.radius, padding: `${s.tip.py}px ${s.tip.px}px` }}
					>
						<Copy
							size={s.tip.label.size}
							lh={s.tip.label.lh}
							w={s.tip.label.w}
							className="font-medium whitespace-nowrap text-[#69b3ca]"
							style={{ letterSpacing: s.tip.label.tracking }}
						>
							TIP
						</Copy>
						<Copy size={s.tip.text.size} lh={s.tip.text.lh} h={nvda ? s.nvda.tipH : "auto"} className="min-w-px flex-[1_0_0] font-normal text-[#c8d2e0]">
							{c.tip}
						</Copy>
					</div>
				</div>
			</div>
			<SaveChip spec={s} top={rest.chipTop} />
			<SaveChip spec={s} top={rest.chipTop} saved />
		</div>
	);
}

/**
 * The card's Save chip: Figma's chip (its top, padding, gap, radius, label box, and its right edge: the chip ends where
 * Figma's ends) with the test site's icon, a bookmark one label-size square (4.193 deck units; Figma draws a 2.97 plus, so
 * the chip is 1.223 units wider, to the left, as the site's right-anchored chip). "Save" has the outlined bookmark;
 * "Saved" (the site's state, no Figma frame has it) the filled one, shown while the loop has saved the card (motion.css
 * .lp-deck-save[data-state]).
 */
function SaveChip({ spec, top, saved }: { spec: DeckSpec; top: number; saved?: boolean }) {
	const c = spec.chip;
	return (
		<div
			className="lp-deck-save absolute flex items-center justify-center overflow-clip bg-[rgba(255,255,255,0.09)]"
			data-state={saved ? "saved" : "save"}
			style={{ right: spec.card.width - c.left - c.width, top, gap: c.gap, padding: `${c.py}px ${c.px}px`, borderRadius: c.radius }}
		>
			<Copy size={c.size} lh={c.label[1]} w={saved ? undefined : c.label[0]} className="font-medium whitespace-nowrap text-white">
				{saved ? "Saved" : "Save"}
			</Copy>
			<img alt="" src={saved ? ART.saved : ART.save} className="block max-w-none shrink-0" style={{ width: c.size, height: c.size }} />
		</div>
	);
}

/**
 * "Saved to My STAK" (the test site's toast, no Figma frame has it): centred 60.09 deck units from the stack's left, 3.05
 * above it, Geist Medium 4.193 units on the app's pill colour at 48%; shown for 1.3 s after a Save (motion.css).
 */
function Toast({ unit: u }: { unit: number }) {
	return (
		<span
			className="lp-deck-toast font-geist absolute z-[5] flex items-center font-medium whitespace-nowrap text-white"
			style={{
				left: 60.09 * u,
				top: -3.05 * u,
				gap: 3.144 * u,
				padding: `${3.843 * u}px ${5.59 * u}px`,
				borderRadius: 6.289 * u,
				background: "rgba(36,43,61,0.48)",
				fontSize: 4.193 * u,
				lineHeight: 1.3,
			}}
		>
			<img alt="" src={ART.toast} className="block max-w-none shrink-0" style={{ width: 5.939 * u, height: 5.939 * u }} />
			<span>Saved to My STAK</span>
		</span>
	);
}

/** The deck's "Swipe down" hint: two chevrons at half opacity over the label (the chevrons dip while a card swipes). */
function Gesture({ gap, chevron, chevronGap, size, label }: DeckSpec["gesture"]) {
	return (
		<div className="flex w-full shrink-0 flex-col items-center justify-center overflow-clip" style={{ gap }}>
			<div className="lp-deck-hint-chevrons flex shrink-0 flex-col items-start opacity-50" style={{ gap: chevronGap }}>
				<img alt="" src={ART.chevron} className="block max-w-none shrink-0" style={{ width: chevron[0], height: chevron[1] }} />
				<img alt="" src={ART.chevron} className="block max-w-none shrink-0" style={{ width: chevron[0], height: chevron[1] }} />
			</div>
			<Copy size={size} lh={label[1]} w={label[0]} className="text-center font-normal whitespace-nowrap text-[#5c6b85]">
				Swipe down
			</Copy>
		</div>
	);
}

/* ───────────────────────────── The phone screens' demos (cards 01 and 03) ───────────────────────────── */

/**
 * The test site's step demos (its F() in SiteNav and the `w` timings in its constants module; MOTION.md 9.8), seconds.
 * Positions are % of the phone screenshot (850 x 1712), the site's own.
 */
const STEP = {
	brands: { loop: 7.4, firstTap: 1, gapMin: 0.7, gapMax: 1.1, select: 0.22, clearAt: 6.2, clear: 0.4 },
	mystak: { loop: 10, tapCollection: 1.4, pushCollection: 1.65, tapStock: 3.9, pushStock: 4.15, push: 0.5, popStock: 7.6, popCollection: 8.1, pop: 0.4, drawChart: 4.7, draw: 1.3 },
	/** a tap ring: 0.5 s, scale 0.4 -> 0.7 (at 5%, opacity 0.85) -> 1.6 */
	tap: 0.5,
	pushCss: "cubic-bezier(0.32, 0.72, 0, 1)",
	drawCss: "cubic-bezier(0.45, 0, 0.25, 1)",
	/** the tap ring's width, % of the screen's width (site .step-tap) */
	tapSize: 3.765,
	/** the screenshot's height / width */
	aspect: 1712 / 850,
	/**
	 * A demo starts (its pictures load, then its loop) once it comes within one window of the view, and from then on it
	 * keeps running, on screen or not, until the tab is hidden (the owner, 2026-12-06: "it should be active always and
	 * running"; N15). The site ran them within rootMargin 10% 0px only, so they paused and resumed while scrolling.
	 */
	margin: "100% 0px",
	/**
	 * Its pictures are fetched and decoded earlier than that: when the demo is within three windows of the view (as
	 * Features loads its demo pictures), or once the page has loaded and the browser is idle, whichever comes first. On
	 * most screens the demos already sit 1.9-3.3 windows below the top of the page (390 x 844, 1440 x 900, 2560 x 1440), so
	 * the three-windows watcher reports in the first frames after the section mounts, while the hero's entrance is starting;
	 * the idle request is what fetches them in a short window (1366 x 600), where they sit further down. Measured on cold
	 * phone loads at CPU x4, three runs each way: the frames the hero's entrance draws and drops do not differ beyond the
	 * run-to-run spread with this early loading on or off (349-359 drawn / 20-28 dropped on, 350-362 / 17-29 off; the
	 * review's A/B, perf-1212/review-howItWorks/load). On a slow network a first visit then finds the pictures
	 * ready when the loop starts. Only the pictures: the loop still starts within one window (`margin`), and under reduced
	 * motion none is fetched.
	 */
	preload: "300% 0px",
} as const;

/**
 * Card 01's unpicked tiles, laid over the picked ones in Figma's screenshot (Apple, Tesla, Nike, Spotify), and where each is
 * tapped. They come from OUR screenshot itself (polish-1206/howItWorks/build_brand_patches.py): for each picked tile, the
 * unpicked tile of the same column (same box, edges and fill, no stroke) with the picked tile's own logo and its label
 * re-coloured to the unpicked #819abb. All four are in ONE picture the screenshot's size (850 x 1712, only the tile rows
 * kept), drawn in the screenshot's own box, so the browser snaps and resamples it exactly as the screenshot (a small
 * picture per tile got its own pixel-snapped box and landed up to 0.5 px off); each tile shows through its own window
 * (clip-path), the tile out to the middle of the gaps around it, in the screenshot's px [x, y, w, h]. Outside the tile the
 * picture IS the screenshot, so no window ever shows as a box, at any scale; the windows never overlap.
 */
const BRANDS_UNPICKED = `${A}/step-brands-unpicked.webp`;
const BRAND_PATCH = [
	{ name: "apple", win: [72, 518, 234, 178], tap: { left: "22.2746%", top: "35.4556%" } },
	{ name: "tesla", win: [306, 518, 235, 178], tap: { left: "49.8824%", top: "35.4556%" } },
	{ name: "nike", win: [541, 518, 235, 178], tap: { left: "77.4904%", top: "35.4556%" } },
	{ name: "spotify", win: [72, 696, 234, 178], tap: { left: "22.2746%", top: "45.8528%" } },
] as const;
/** A window [x, y, w, h] of the 850 x 1712 screenshot as a clip-path of a picture that fills the screenshot's box */
const shotWindow = ([x, y, w, h]: readonly [number, number, number, number]) =>
	`inset(${(y / 1712) * 100}% ${(1 - (x + w) / 850) * 100}% ${(1 - (y + h) / 1712) * 100}% ${(x / 850) * 100}%)`;

const MYSTAK = { collection: `${A}/step-mystak-collection.webp`, detail: `${A}/step-mystak-detail.webp`, chart: `${A}/step-mystak-chart-line.webp` };
/**
 * The pushed pages' box is the test site's (x 34-814 of the 850 px screenshot: their content then lines up with OUR screen's,
 * x 74-774), but our screenshot's screen is x 51-799 (its bezel is wider than the site's): clipped to the screen, 3 px
 * inside its edge (x 54-796, still page colour on both: the resampled bezel edge stays the screenshot's own), so the pages'
 * margins never paint over the bezel (two page-coloured strips, a box at the owner's 2560 screen).
 */
const MYSTAK_SCREEN = `inset(0 ${(18 / 780) * 100}% 0 ${(20 / 780) * 100}%)`;

/** Card 01: the brand tiles get picked one by one, in a new random order every loop (7.4 s), then all clear */
function BrandsSteps() {
	const ref = useStepLoop("brands");
	return (
		<div ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0" data-steps="brands">
			{BRAND_PATCH.map((p) => (
				<img
					key={p.name}
					alt=""
					data-src={BRANDS_UNPICKED}
					width={850}
					height={1712}
					decoding="async"
					className="hiw-step-patch absolute inset-0 size-full max-w-none object-cover"
					style={{ clipPath: shotWindow(p.win) }}
					data-step-patch={p.name}
				/>
			))}
			{BRAND_PATCH.map((p) => (
				<span key={p.name} className="hiw-step-tap" style={p.tap} data-step-tap="" />
			))}
		</div>
	);
}

/**
 * Card 03: a tap opens the "AI & Tech" collection, a second tap opens AAPL, its chart line draws, then both pages close
 * (10 s). The pages slide in below the status bar (44 points), so the bar stays still, as in iOS.
 */
function MyStakSteps() {
	const ref = useStepLoop("mystak");
	return (
		<div ref={ref} aria-hidden="true" className="pointer-events-none absolute inset-0" data-steps="mystak">
			<div className="absolute overflow-hidden" style={{ left: "4%", top: "7.7103%", width: "91.7647%", height: "51.4019%", clipPath: MYSTAK_SCREEN }}>
				<img
					alt=""
					data-src={MYSTAK.collection}
					width={1170}
					height={1320}
					decoding="async"
					className="hiw-step-page absolute inset-x-0 top-0 h-auto w-full max-w-none"
					data-step-page="collection"
				/>
				<div className="hiw-step-page absolute inset-x-0 top-0 w-full" data-step-page="detail">
					<img alt="" data-src={MYSTAK.detail} width={1170} height={1320} decoding="async" className="block h-auto w-full max-w-none" />
					<div className="hiw-step-wipe absolute overflow-hidden" style={{ left: "5.4701%", top: "32.0455%", width: "90.5983%", height: "17.6515%" }} data-step-wipe="">
						<img alt="" data-src={MYSTAK.chart} width={1060} height={233} decoding="async" className="block h-full w-full max-w-none" data-step-wipe-in="" />
					</div>
				</div>
			</div>
			<span className="hiw-step-tap" style={{ left: "28.7059%", top: "26.7523%" }} data-step-tap="" />
			<span className="hiw-step-tap" style={{ left: "71.0588%", top: "44.8598%" }} data-step-tap="" />
		</div>
	);
}

type StepKind = "brands" | "mystak";
/** The properties the demos animate; a finished move leaves its last frame on the element (site: P) */
const STEP_PROPS = ["opacity", "translate", "transform", "rotate"];

interface StepMove {
	el: HTMLElement;
	at: number;
	dur: number;
	easing?: string;
	frames: Keyframe[];
}
interface StepPlan {
	loop: number;
	init: Array<[HTMLElement, Keyframe]>;
	moves: StepMove[];
}
interface StepRun {
	plan: StepPlan;
	/** when the loop's second 0 was (performance.now() ms), moved on by pauses */
	t0: number;
	pausedAt: number | null;
	timers: number[];
	anims: Set<Animation>;
	started: Set<StepMove>;
}

/**
 * Runs one demo on its overlay (the site's F() for one [data-steps] element): its pictures load when it is within three
 * windows of the view (on most screens that is at once), or once the page is loaded and idle, whichever comes first
 * (STEP.preload; at the latest when the loop is due);
 * the loop starts the first time it comes within one window of the view (with the pictures decoded): its moves play as
 * Web Animations from second 0 of the loop and the loop starts over
 * at its end (brands with a new order). Once started it ALWAYS runs (N15): scrolling it out of view never pauses or
 * restarts it; only a hidden tab holds it where it is (animations paused, its timers re-armed on resuming, so the phase is
 * kept); it never pauses on hover or focus; reduced motion stops it and puts every layer back at rest (switched off again,
 * it starts over at once if it had started before).
 */
function runSteps(root: HTMLElement, kind: StepKind): { dispose: () => void } {
	const q = (sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));
	const touched = new Set<HTMLElement>();
	let allowed = motionAllowed();
	/** true once the demo has come within one window of the view: from then on it runs whatever the scroll */
	let reached = false;
	/** true once its pictures have been asked for (the page idle after its load, or three windows ahead): pictures only */
	let wanted = false;
	let images: "idle" | "loading" | "ready" = "idle";
	let run: StepRun | null = null;
	let lastOrder = "";
	let disposed = false;

	const set = (el: HTMLElement, frame: Keyframe) => {
		for (const [k, v] of Object.entries(frame)) if (STEP_PROPS.includes(k) && v != null) el.style.setProperty(k, String(v));
		touched.add(el);
	};
	const last = (m: StepMove) => m.frames[m.frames.length - 1];
	const fade = (el: HTMLElement, from: number, to: number, at: number, dur: number, easing: string): StepMove => ({
		el,
		at,
		dur,
		easing,
		frames: [{ opacity: from }, { opacity: to }],
	});
	/** a shuffled order of n items, never in place nor the last loop's order (site: f) */
	const order = (n: number) => {
		const inPlace = [...Array(n).keys()].join();
		for (;;) {
			const a = [...Array(n).keys()];
			for (let t = n - 1; t > 0; t--) {
				const j = Math.floor(Math.random() * (t + 1));
				[a[t], a[j]] = [a[j], a[t]];
			}
			const key = a.join();
			if (n < 3 || (key !== inPlace && key !== lastOrder)) {
				lastOrder = key;
				return a;
			}
		}
	};
	/** tap rings: the first ring, moved onto ring i (site: p) */
	const taps = (rings: HTMLElement[], list: Array<{ i: number; t: number }>): StepMove[] => {
		const first = rings[0];
		if (!first) return [];
		const x0 = Number.parseFloat(first.style.left);
		const y0 = Number.parseFloat(first.style.top);
		const to = (i: number, k: number) => {
			const ring = rings[i] ?? first;
			const dx = ((Number.parseFloat(ring.style.left) - x0) / STEP.tapSize) * 100;
			const dy = (((Number.parseFloat(ring.style.top) - y0) * STEP.aspect) / STEP.tapSize) * 100;
			return `translate(${dx.toFixed(2)}%, ${dy.toFixed(2)}%) scale(${k})`;
		};
		return list.map(({ i, t }) => ({
			el: first,
			at: Math.max(0, t),
			dur: STEP.tap,
			frames: [
				{ opacity: 0, transform: to(i, 0.4) },
				{ offset: 0.05, opacity: 0.85, transform: to(i, 0.7), easing: "ease-out" },
				{ opacity: 0, transform: to(i, 1.6) },
			],
		}));
	};

	/**
	 * One loop's plan. `fresh`: the layers are at rest (the demo's first start, or a start after reduced motion was switched
	 * off), so card 01 still shows Figma's picked tiles: the unpicked ones fade in with the loop's own clear move (0.4 s,
	 * over by the first tap at 1 s) instead of replacing the picked look in one frame (seen after a nav jump or a reload with
	 * the section in view). A loop that follows a loop starts with the tiles already unpicked (its clear move).
	 */
	const build = (fresh: boolean): StepPlan => {
		const rings = q("[data-step-tap]");
		const init: Array<[HTMLElement, Keyframe]> = [];
		const moves: StepMove[] = [];
		if (kind === "brands") {
			const b = STEP.brands;
			const patches = q("[data-step-patch]");
			for (const p of patches) {
				init.push([p, { opacity: fresh ? 0 : 1 }]);
				if (fresh) moves.push(fade(p, 0, 1, 0, b.clear, "ease-in-out"));
			}
			if (rings[0]) init.push([rings[0], { opacity: 0 }]);
			const list: Array<{ i: number; t: number }> = [];
			let at: number = b.firstTap;
			order(patches.length).forEach((n, r) => {
				if (r > 0) at += b.gapMin + Math.random() * (b.gapMax - b.gapMin);
				const p = patches[n];
				if (!p) return;
				moves.push(fade(p, 1, 0, at, b.select, "ease-out"), fade(p, 0, 1, b.clearAt, b.clear, "ease-in-out"));
				list.push({ i: n, t: at - 0.08 });
			});
			moves.push(...taps(rings, list));
			return { loop: b.loop, init, moves };
		}
		const m = STEP.mystak;
		const off = "calc(100% + 2px) 0";
		const page = (el: HTMLElement | undefined, push: number, pop: number) => {
			if (!el) return;
			init.push([el, { translate: off }]);
			moves.push(
				{ el, at: push, dur: m.push, easing: STEP.pushCss, frames: [{ translate: off }, { translate: "0 0" }] },
				{ el, at: pop, dur: m.pop, easing: EASE.out, frames: [{ translate: "0 0" }, { translate: off }] },
			);
		};
		page(q('[data-step-page="collection"]')[0], m.pushCollection, m.popCollection);
		page(q('[data-step-page="detail"]')[0], m.pushStock, m.popStock);
		/* the chart line draws: its clip slides in from the left while the line slides the other way, so it stays put */
		for (const [sel, from] of [
			["[data-step-wipe]", "-100% 0"],
			["[data-step-wipe-in]", "100% 0"],
		] as const) {
			const el = q(sel)[0];
			if (!el) continue;
			init.push([el, { translate: from }]);
			moves.push({ el, at: m.drawChart, dur: m.draw, easing: STEP.drawCss, frames: [{ translate: from }, { translate: "0 0" }] });
		}
		if (rings[0]) init.push([rings[0], { opacity: 0 }]);
		moves.push(
			...taps(rings, [
				{ i: 0, t: m.tapCollection },
				{ i: 1, t: m.tapStock },
			]),
		);
		return { loop: m.loop, init, moves };
	};

	const play = (r: StepRun, m: StepMove, offset = 0) => {
		r.started.add(m);
		const a = m.el.animate(m.frames, { duration: m.dur * 1000, easing: m.easing ?? "linear", fill: "forwards" });
		if (offset) a.currentTime = offset;
		r.anims.add(a);
		a.onfinish = () => {
			set(m.el, last(m));
			a.cancel();
			r.anims.delete(a);
		};
	};
	const clearTimers = (r: StepRun) => {
		for (const t of r.timers) window.clearTimeout(t);
		r.timers = [];
	};
	const stop = (r: StepRun) => {
		clearTimers(r);
		for (const a of r.anims) a.cancel();
		r.anims.clear();
	};
	/** arms the moves not yet started and the loop's end, from second `phase` of the loop */
	const schedule = (r: StepRun, phase: number) => {
		const due = new Map<number, StepMove[]>();
		for (const m of r.plan.moves) if (!r.started.has(m)) due.set(m.at, [...(due.get(m.at) ?? []), m]);
		due.forEach((ms, at) => {
			r.timers.push(
				window.setTimeout(
					() => {
						for (const m of ms) if (!r.started.has(m)) play(r, m);
					},
					Math.max(0, at - phase) * 1000,
				),
			);
		});
		r.timers.push(
			window.setTimeout(
				() => {
					stop(r);
					run = null;
					start(kind === "brands" ? undefined : r.plan);
				},
				Math.max(0, r.plan.loop - phase) * 1000,
			),
		);
	};
	/** a loop from second 0: the given plan again (My STAK), or a new one (brands: a new order); `fresh` see build */
	const start = (plan?: StepPlan, fresh = false) => {
		const p = plan ?? build(fresh);
		const r: StepRun = { plan: p, t0: performance.now(), pausedAt: null, timers: [], anims: new Set(), started: new Set() };
		run = r;
		for (const [el, frame] of p.init) set(el, frame);
		schedule(r, 0);
	};
	const pause = (r: StepRun) => {
		if (r.pausedAt !== null) return;
		r.pausedAt = performance.now();
		clearTimers(r);
		for (const a of r.anims) a.pause();
	};
	const resume = (r: StepRun) => {
		if (r.pausedAt === null) return;
		r.t0 += performance.now() - r.pausedAt;
		r.pausedAt = null;
		for (const a of r.anims) a.play();
		schedule(r, (performance.now() - r.t0) / 1000);
	};
	/** reduced motion: nothing runs and every layer is back at its rest (the CSS: hidden) */
	const reset = () => {
		if (run) stop(run);
		run = null;
		for (const el of touched) for (const p of STEP_PROPS) el.style.removeProperty(p);
		touched.clear();
	};
	const load = () => {
		if (images !== "idle") return;
		images = "loading";
		const imgs = Array.from(root.querySelectorAll<HTMLImageElement>("img[data-src]"));
		for (const img of imgs) {
			const src = img.dataset.src;
			if (src && !img.getAttribute("src")) img.setAttribute("src", src);
		}
		Promise.all(imgs.map((img) => (typeof img.decode === "function" ? img.decode().catch(() => undefined) : undefined))).then(() => {
			images = "ready";
			update();
		});
	};
	const update = () => {
		if (disposed) return;
		if (!allowed) {
			reset();
			return;
		}
		if (!reached) {
			/* not within a window yet: the pictures only, once asked for; no loop, and every layer stays at rest */
			if (wanted) load();
			return;
		}
		if (images !== "ready") {
			load();
			return;
		}
		if (document.hidden) {
			if (run) pause(run);
			return;
		}
		/* no run yet, or none since reduced motion reset the layers: they are at rest */
		if (!run) start(undefined, true);
		else resume(run);
	};

	const scroller = root.closest<HTMLElement>(".landing-scroll");
	/* The pictures, early (STEP.preload): three windows ahead (usually true from the start: the watcher's first report),
	   or at the page's first idle moment after its load. Each watcher lets go once the pictures have been asked for,
	   whichever way. */
	let idleId: number | undefined;
	let idleTimer: number | undefined;
	const onLoad = () => {
		if (typeof window.requestIdleCallback === "function") idleId = window.requestIdleCallback(() => preload(), { timeout: 3000 });
		else idleTimer = window.setTimeout(() => preload(), 1500);
	};
	const preloadIo = new IntersectionObserver(
		(entries) => {
			if (entries.some((e) => e.isIntersecting)) preload();
		},
		{ root: scroller, rootMargin: STEP.preload },
	);
	const stopPreload = () => {
		preloadIo.disconnect();
		window.removeEventListener("load", onLoad);
		if (idleId !== undefined && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
		if (idleTimer !== undefined) window.clearTimeout(idleTimer);
		idleId = idleTimer = undefined;
	};
	const preload = () => {
		stopPreload();
		if (disposed || wanted) return;
		wanted = true;
		update();
	};
	preloadIo.observe(root);
	if (document.readyState === "complete") onLoad();
	else window.addEventListener("load", onLoad, { once: true });
	const io = new IntersectionObserver(
		(entries) => {
			if (!entries.some((e) => e.isIntersecting)) return;
			/* reached once: the demo never waits on the observer again (a late callback on a busy frame was a visible stall) */
			reached = true;
			io.disconnect();
			/* the loop is due: it loads the pictures itself if nothing has yet */
			wanted = true;
			stopPreload();
			/* the phone screenshot under the demo is decoded now, a window ahead: after a jump to the section (a nav link) its
			   first frames at 2560 x 1440 were drawn without it (decoding="async") and it popped in */
			const shot = root.parentElement?.querySelector<HTMLImageElement>(":scope > img");
			if (shot && typeof shot.decode === "function") shot.decode().catch(() => undefined);
			update();
		},
		{ root: scroller, rootMargin: STEP.margin },
	);
	io.observe(root);
	document.addEventListener("visibilitychange", update);
	const stopReduce = onReducedMotionChange((reduced) => {
		allowed = !reduced;
		update();
	});
	return {
		dispose: () => {
			disposed = true;
			io.disconnect();
			stopPreload();
			document.removeEventListener("visibilitychange", update);
			stopReduce();
			if (run) stop(run);
			run = null;
		},
	};
}

/** A ref (React 19 callback ref with cleanup) for a demo's overlay ([data-steps]) that runs it */
function useStepLoop(kind: StepKind) {
	return useCallback(
		(el: HTMLDivElement | null) => {
			if (!el || typeof IntersectionObserver === "undefined" || typeof el.animate !== "function") return;
			const steps = runSteps(el, kind);
			return () => steps.dispose();
		},
		[kind],
	);
}
