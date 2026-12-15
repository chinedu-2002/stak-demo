import { type CSSProperties, Fragment, type ReactNode, useCallback } from "react";
import { EASE, motionAllowed, onReducedMotionChange, Reveal, RevealLine, useReveal } from "../motion";
import type { SectionProps } from "../types";
import { HEADING_ID, LANDING_ASSET, LandingButton, SectionFrame, SectionPill } from "../ui";
import "./Features.css";

/**
 * "Features": desktop 1:667, tablet 1:1438, phone 1:2003. Four cards, each a phone mockup (one raster screenshot from
 * Figma, drawn at its Figma box so it stays sharp) melting into the card under Figma's veil ("Frame 173"), a title and
 * its copy in Figma's lines. Not drawn, as in Figma: the hidden "Gradient 3" background and "phone_transparent 1", and the
 * "Group 8248" card stacks, which sit wholly outside their clipping cards. Positions are the frames' own (get_metadata).
 *
 * Motion (the owner's pick of 2026-11-28, "Copy the test site's motion"; MOTION.md 4 and 9.8, the site's values): the pill
 * and the button rise in, the heading's two lines slide up out of their own clips, the cards rise in one by one, and the
 * cards play the site's 6.4 s demo loop over their screenshots (the Discover deck's Save tapped to "Saved", the two charts
 * drawing in, the Risk fit marker sliding to its place, the Market Mood needle swinging up). News & Trends also swipes its
 * Today's Brief card through four stories (the owner, 2026-12-06: "there should be motion here news swiping"). The loop's
 * pictures are cut from, or coloured from, our own screenshots, so none shows as a box; it starts at the one moment of the
 * loop that looks exactly like the screenshots, and once started it always runs (BRIEF N15). With motion off nothing moves
 * and every card is exactly the frame.
 *
 * Parity with the test site (PARITY.md "Features", 2026-12-04; Figma decides positions and sizes, the site the rest): curly
 * apostrophes, the site's four screenshot alts, the cards as a `<ul role="list">` of four `<li>`, the section named by its
 * h2 (`features-title`), "Explore STAK" opening sign-up on every layout, and the site's Discover screenshot at Figma's box.
 */
const F = `${LANDING_ASSET}/features`;
const SHOT = {
	/* the test site's Discover screenshot (its feature-discover source, 1254 x 2525: NVDA $122.10, the bookmark Save chips,
	   "Practice buy"), drawn at Figma's "Frame 1618869128 1" box (PARITY.md discover-screenshot) */
	discover: `${F}/discover-site.webp`,
	practice: `${F}/practice.png`, // "Frame 1618869122 (5) 1", 850 x 1712
	/* "Frame 1618869122 1" and "Frame 1618869122 (1) 1" (850 x 1712), each with 14 transparent columns added on the right
	   (864 wide, a multiple of 16): Chrome draws a scaled picture from halved copies of it, and 850 halves unevenly, so the
	   loop's pictures over these two (cut in 16-px boxes) drifted up to a pixel from them on tablets and phones */
	insights: `${F}/insights-864.png`,
	news: `${F}/news-864.png`,
} as const;
/** The test site's alts on the four screenshots (PARITY.md alt-features); the demo loop's overlays stay decorative */
const SHOT_ALT: Record<Shot, string> = {
	discover: "STAK Discover screen showing an NVDA card in the deck with a short explanation, the price and a Save button.",
	practice: "STAK Simulate screen showing a practice score of 1,240 points, a performance chart and saved stocks.",
	insights: "STAK stock detail screen for AAPL with a price chart, Risk fit and Numbers that matter.",
	news: "STAK News screen with a Market Mood reading and a Today’s Brief news card.",
};
/** The screenshots' pixel sizes (what Figma's box shows: the scale and place of ShotFrame) */
const SHOT_SIZE: Record<Shot, { w: number; h: number }> = {
	discover: { w: 1254, h: 2525 },
	practice: { w: 850, h: 1712 },
	insights: { w: 850, h: 1712 },
	news: { w: 850, h: 1712 },
};
/** The files' widths where they differ (the padded two) */
const SHOT_FILE_W: Partial<Record<Shot, number>> = { insights: 864, news: 864 };

const CARD_BG = "#10172a";
/** The veil of desktop cards 3-4 and of every tablet and phone card (#10172a, transparent to solid) */
const VEIL = "linear-gradient(to bottom, rgba(16,23,42,0) 40.429%, #10172a 73.762%)";

type Shot = keyof typeof SHOT;
type Box = { x: number; y: number; w: number; h: number };

/** One frame's card: size, corner radii, the copy's type (size / leading) and the title-to-copy gap */
interface CardLook {
	w: number;
	h: number;
	radius: number;
	veilRadius: number;
	title: { size: number; leading: number };
	body: { size: number; leading: number };
	gap: number;
	/** where the card's background rectangle sits in the card frame (the phone cards' "Frame 168" is 0.27 / 0.2 px in) */
	bg?: { x: number; y: number };
}

/** One card: its mockup box, veil box (and gradient when not VEIL), copy position, and whether its frame clips */
interface CardSpec {
	shot: Shot;
	title: string;
	lines: readonly string[];
	img: Box;
	veil: Box;
	gradient?: string;
	text: { x: number; y: number; w: number };
	clip?: boolean;
}

const TITLE: Record<Shot, string> = {
	discover: "Discover Deck",
	practice: "Practice Trading",
	insights: "Stock Insights",
	news: "News & Trends",
};

/** Figma's line breaks: desktop and tablet wrap alike; the phone's narrower copy box wraps its own way */
const WIDE_LINES: Record<Shot, readonly string[]> = {
	discover: ["Discover stocks one card at a time. Swipe down to", "move on, tap Save to keep it. Your feed, your pace."],
	practice: ["Buy. Sell. Watch. Learn. All with practice money,", "real market data. Zero risk, full experience. Build", "your portfolio before it counts."],
	insights: ["Plain-English context on every stock, right where", "you need it. No textbooks, no boring lectures.", "Just what makes you smarter."],
	news: ["See what’s moving, what’s hot, and what the", "market is actually doing, in plain English. Stay in", "the loop without the noise."],
};
const PHONE_LINES: Record<Shot, readonly string[]> = {
	discover: ["Discover stocks one card at a time. Swipe", "down to move on, tap Save to keep it. Your", "feed, your pace."],
	practice: ["Buy. Sell. Watch. Learn. All with practice", "money, real market data. Zero risk, full", "experience. Build your portfolio before it", "counts."],
	news: ["See what’s moving, what’s hot, and what the", "market is actually doing, in plain English. Stay", "in the loop without the noise."],
	insights: ["Plain-English context on every stock, right", "where you need it. No textbooks, no boring", "lectures. Just what makes you smarter."],
};

export function Features({ layout, actions }: SectionProps) {
	return (
		<SectionFrame layout={layout} section="features" labelledBy={HEADING_ID.features}>
			{/* "Explore STAK" opens sign-up on every layout, like every other CTA (PARITY.md explore-stak-desktop) */}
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

/**
 * A card (one `<li>` of the site's card list) in Figma's layer order: background, mockup (with the demo loop's pictures
 * over it), veil, copy. The screenshot decodes off the main thread (`decoding="async"`, as on the site; BRIEF N7): decoding
 * it on first paint made one long frame that held back the reveals.
 */
function Card({ look, card }: { look: CardLook; card: CardSpec }) {
	const box = (b: Box) => ({ left: b.x, top: b.y, width: b.w, height: b.h });
	return (
		<li
			className={`relative shrink-0${card.clip ? " overflow-clip" : ""}`}
			style={{ width: look.w, height: look.h, borderRadius: card.clip ? look.radius : undefined, background: card.clip ? CARD_BG : undefined }}
		>
			{!card.clip && (
				<div aria-hidden="true" className="absolute" style={{ left: look.bg?.x ?? 0, top: look.bg?.y ?? 0, width: look.w, height: look.h, borderRadius: look.radius, background: CARD_BG }} />
			)}
			<ShotFrame shot={card.shot} img={card.img} />
			<div aria-hidden="true" className="absolute" style={{ ...box(card.veil), borderRadius: look.veilRadius, backgroundImage: card.gradient ?? VEIL }} />
			<div className="absolute flex flex-col items-start" style={{ left: card.text.x, top: card.text.y, width: card.text.w, gap: look.gap }}>
				<h3 className="lp-sora m-0 font-semibold whitespace-nowrap text-white" style={{ fontSize: look.title.size, lineHeight: `${look.title.leading}px` }}>
					{card.title}
				</h3>
				<p
					className="lp-sora m-0 font-light whitespace-nowrap text-[rgba(255,255,255,0.62)]"
					style={{ fontSize: look.body.size, lineHeight: `${look.body.leading}px` }}
				>
					{card.lines.map((line, i) => (
						<Fragment key={line}>
							{i > 0 && <br />}
							{line}
							{i < card.lines.length - 1 && " "}
						</Fragment>
					))}
				</p>
			</div>
		</li>
	);
}

/*
 * ---- The demo loop's pictures ----
 * The two chart covers are flat pictures in their chart's own colour with the site's 16 px feather. Every other picture is
 * cut from OUR screenshot under it, in that screenshot's own pixel grid, in boxes of whole multiples of 16 px of it
 * (2026-12-06, the owner: "i told you to remove the transparent boxes that around it"; BRIEF N16): a patch is the
 * screenshot with only its element painted out and is transparent everywhere else, the needle / marker / Saved chip / brief
 * dots are the element alone with real alpha, so nothing but the element can differ from the picture under it, at any
 * size. A layer the browser composites draws its see-through edge pixels a level or two darker than the same colour under
 * it, so no such edge is left standing in a flat area: the patches have no animation of their own, a cover's edges are its
 * clip's, and a moving element shows only while it is away from its place. The build scripts and their numbers:
 * .claude/tools/landing-2026-11/polish-1206/features/build/build_assets.py and ../fix2/build2.py.
 */

const STEP_IMG = {
	/** The "Saved" chip in three layers, each 336 x 192 at (832, 624) of discover-site.webp, so only a label is ever
	 *  half-transparent (no "SSaved", no pill inside a pill): our Save pill with its label painted out (the "Save" label
	 *  fades out under it), the Saved pill with no label (21 px longer to the left, for the site's longer label), and the
	 *  "Saved" label with its filled bookmark alone */
	saveBlank: `${F}/step-discover-save-blank.webp`,
	savedBlank: `${F}/step-discover-saved-blank.webp`,
	savedLabel: `${F}/step-discover-saved-label.webp`,
	/** 744 x 190: the score chart without its line, in practice.png's own chart colour (24, 31, 48), opaque 16 px past
	 *  its clip on every side (so only the clip draws its edges) and feathered over 16 px beyond that on its leading edge */
	practiceCover: `${F}/step-practice-cover-x.webp`,
	/** 720 x 187: the price chart without its line (the screen colour 10, 16, 32), the same way */
	insightsCover: `${F}/step-insights-cover-x.webp`,
	/** 96 x 80 at (256, 752) of insights.png: the Risk fit marker painted out, and the marker alone */
	markerPatch: `${F}/step-insights-marker-patch-own.webp`,
	marker: `${F}/step-insights-marker-own.webp`,
	/** 96 x 80 at (640, 352) of news.png: the Market Mood needle painted out (the arc's edge under its tip redrawn), and
	 *  the needle alone */
	needlePatch: `${F}/step-news-needle-patch-own.webp`,
	needle: `${F}/step-news-needle-own.webp`,
	/** the Today's Brief cards, each in the 752 x 432 box at (48, 464) of news.png: story 1 is news.png's own card; 2-4
	 *  are the same card (the app's BriefCard, NewsView.swift) with the website's own news (src/app/news), drawn at 2x */
	briefs: [
		{ src: `${F}/step-news-brief-1.webp`, w: 752, h: 432 },
		{ src: `${F}/step-news-brief-2.webp`, w: 1504, h: 864 },
		{ src: `${F}/step-news-brief-3.webp`, w: 1504, h: 864 },
		{ src: `${F}/step-news-brief-4.webp`, w: 1504, h: 864 },
	],
	/** news.png's own pager dot (8 px in) and active pill (4 px in), each in a 96 x 64 box: smaller pictures were drawn
	 *  softer than the screenshot by Chrome at tablet and phone scales */
	briefDot: `${F}/step-news-brief-dot.webp`,
	briefPill: `${F}/step-news-brief-pill.webp`,
} as const;

type Feat =
	| "save-blank"
	| "saved-blank"
	| "saved-label"
	| "tap"
	| "cover"
	| "show"
	| "patch"
	| "marker"
	| "needle"
	| "brief"
	| "brief-patch"
	| "brief-card"
	| "brief-dot"
	| "brief-pill";

/** A box in the screenshot's own pixels (whole pixels: see ShotFrame) */
const px = (x: number, y: number, w: number, h: number): CSSProperties => ({ left: x, top: y, width: w, height: h });

/**
 * One of the loop's pictures. It loads only when the loop first starts (data-src, as on the site) and rests invisible
 * (Features.css), so a card that never plays is exactly the frame. `from` is where the marker / needle arrives from;
 * `index` numbers the brief's cards and dots.
 */
function StepImg({
	src,
	feat,
	w,
	h,
	from,
	index,
	className = "lp-feat-fade absolute max-w-none",
	style,
}: {
	src: string;
	feat: Feat;
	w: number;
	h: number;
	from?: string;
	index?: number;
	className?: string;
	style: CSSProperties;
}) {
	return <img alt="" data-src={src} data-lp-feat={feat} data-lp-feat-from={from} data-lp-brief={index} width={w} height={h} decoding="async" className={className} style={style} />;
}

/**
 * A chart's cover in its clip (`clip`, the site's box): it waits right of the clip and wipes off it to draw the line in
 * (site: .feat-cover). The picture is opaque 16 px past the clip on every side (2 device px even on a phone), its 16 px
 * feathered leading edge beyond that on the left, so while it covers the chart the clip alone draws its edges (a
 * see-through edge pixel on a compositing layer comes out a level or two darker than the same colour under it: a faint
 * box).
 */
function StepCover({ src, w, h, clip }: { src: string; w: number; h: number; clip: readonly [x: number, y: number, w: number, h: number] }) {
	return (
		<div className="absolute overflow-hidden" style={px(...clip)}>
			<StepImg src={src} feat="cover" w={w} h={h} className="lp-feat-cover absolute max-w-none" style={px(-32, -16, w, h)} />
		</div>
	);
}

/**
 * A moving element with the patch that hides its screenshot copy, shown only while the element is away from its place
 * (`until` s into the loop, and again from the fade-out at 5.6 s): at its place the screenshot's own pixels show, so the
 * moving copy never sits over them. The patch is a plain picture (no animation of its own), drawn with the screenshot.
 * The element moves inside a clip (`clip`) that holds its whole path, which keeps the browser's layers for it small.
 * The group is shown and hidden by the loop itself (runFeatureSteps, Group), in the frame the element arrives in and in
 * the frame its fade-out starts in.
 */
function Mover({ until, patch, clip, children }: { until: number; patch: ReactNode; clip: readonly [x: number, y: number, w: number, h: number]; children: ReactNode }) {
	return (
		<div data-lp-feat="show" data-lp-feat-until={until} className="lp-feat-hide absolute inset-0">
			{patch}
			<div className="absolute overflow-hidden" style={px(...clip)}>
				{children}
			</div>
		</div>
	);
}

/** The needle turns about its own round tail (news.png 676.37, 401.60), arriving from the site's -153.8deg; the patch under
 *  it reaches 12 px around the needle, so its edge lies where the screenshot is the card colour alone. Its box is 96 x 80
 *  at (640, 352); its clip (616..760 x 336..448) holds the whole swing. */
const NEEDLE_CLIP = [616, 336, 144, 112] as const;
const NEEDLE_BOX: CSSProperties = { ...px(640 - NEEDLE_CLIP[0], 352 - NEEDLE_CLIP[1], 96, 80), transformOrigin: "37.8871% 62.0053%" };
/** The marker slides in from 167 px of insights.png to its left (the site's distance): 167 / 96 of its 96 x 80 box at
 *  (256, 752); its clip (80..360 x 744..840) holds the whole slide */
const MARKER_CLIP = [80, 744, 280, 96] as const;
const MARKER_BOX = px(256 - MARKER_CLIP[0], 752 - MARKER_CLIP[1], 96, 80);
/** The tap ring's point on discover-site.webp (the site's 83.373% / 28.4241%), in a clip that holds its widest ring */
const TAP_CLIP = [992, 664, 112, 112] as const;

/* ---- News & Trends: the Today's Brief carousel (the owner, 2026-12-06: "there should be motion here news swiping") ---- */

/** news.png's screen colour: one patch over its card and dots (it hides the screenshot's own while the copies move), its
 *  edges halfway between them and the next things drawn (the bezel at 51 / 799, Market Mood above 440, the tiles from
 *  986), so no blur of either reaches across an edge. It has no animation of its own, so it is drawn with the screenshot. */
const SCREEN = "#0a1020";
/** The cards' clip: the phone's screen between its bezels (news.png 51..799, its hard edges), 1 px in on each side, so a
 *  card slides out under the bezel the way a paging carousel does (never cut inside the screen) and no card colour can
 *  reach the bezel's edge pixel; a card is its 752 x 432 box at (48, 464), the card itself 74..774 x 484..876 */
const BRIEF_CLIP = [52, 480, 746, 400] as const;
const BRIEF_CARD = px(48 - BRIEF_CLIP[0], 464 - BRIEF_CLIP[1], 752, 432);
/** The pager dots' boxes (96 x 64 at y 896, the 12 px dot 8 px in) at the first story: dot 1 waits under the pill. Their
 *  clip (344..504 x 888..924) holds every dot and pill position */
const BRIEF_DOTS = [374, 408, 432, 456] as const;
const DOTS_CLIP = [344, 888, 160, 36] as const;

/**
 * The brief's moving parts over news.png's own card: the screen-coloured patch (it hides the screenshot's card and dots
 * while the copies move), the four cards in the screen's clip, the dots and the active pill. The whole group rests hidden
 * (visibility, so it adds no layer of its own) and is shown once, by the loop (Group), during the first story's hold,
 * 1.6 s before the first swipe (story 1 and the dots then sit exactly on the screenshot's own).
 */
function NewsBrief() {
	return (
		<div data-lp-feat="brief" className="lp-feat-hide absolute inset-0">
			<div data-lp-feat="brief-patch" className="absolute" style={{ ...px(62, 462, 724, 486), backgroundColor: SCREEN }} />
			<div className="absolute overflow-hidden" style={px(...BRIEF_CLIP)}>
				{STEP_IMG.briefs.map((card, i) => (
					<StepImg key={card.src} src={card.src} feat="brief-card" index={i} w={card.w} h={card.h} className="absolute max-w-none" style={BRIEF_CARD} />
				))}
			</div>
			<div className="absolute overflow-hidden" style={px(...DOTS_CLIP)}>
				{BRIEF_DOTS.map((x, i) => (
					<StepImg
						key={x}
						src={STEP_IMG.briefDot}
						feat="brief-dot"
						index={i}
						w={96}
						h={64}
						className="absolute max-w-none"
						style={px(x - DOTS_CLIP[0], 896 - DOTS_CLIP[1], 96, 64)}
					/>
				))}
				<StepImg src={STEP_IMG.briefPill} feat="brief-pill" w={96} h={64} className="absolute max-w-none" style={px(368 - DOTS_CLIP[0], 896 - DOTS_CLIP[1], 96, 64)} />
			</div>
		</div>
	);
}

/** Each screenshot's loop pictures (site: the [data-feat] layers of each card) */
const SAVED_BOX = px(832, 624, 336, 192);
const STEP_PICTURES: Record<Shot, ReactNode> = {
	discover: (
		<>
			<StepImg src={STEP_IMG.saveBlank} feat="save-blank" w={336} h={192} style={SAVED_BOX} />
			<StepImg src={STEP_IMG.savedBlank} feat="saved-blank" w={336} h={192} style={SAVED_BOX} />
			<StepImg src={STEP_IMG.savedLabel} feat="saved-label" w={336} h={192} style={SAVED_BOX} />
			<div className="absolute overflow-hidden" style={px(...TAP_CLIP)}>
				<span data-lp-feat="tap" className="lp-feat-tap" style={{ left: 1045.4974 - TAP_CLIP[0], top: 717.7085 - TAP_CLIP[1] }} />
			</div>
		</>
	),
	practice: <StepCover src={STEP_IMG.practiceCover} w={744} h={190} clip={[76, 689, 696, 158]} />,
	insights: (
		<>
			<StepCover src={STEP_IMG.insightsCover} w={720} h={187} clip={[89, 397, 672, 155]} />
			<Mover until={1.6} clip={MARKER_CLIP} patch={<StepImg src={STEP_IMG.markerPatch} feat="patch" w={96} h={80} className="absolute max-w-none" style={px(256, 752, 96, 80)} />}>
				<StepImg src={STEP_IMG.marker} feat="marker" w={96} h={80} from="-173.9583% 0" style={MARKER_BOX} />
			</Mover>
		</>
	),
	news: (
		<>
			<NewsBrief />
			<Mover until={1.9} clip={NEEDLE_CLIP} patch={<StepImg src={STEP_IMG.needlePatch} feat="patch" w={96} h={80} className="absolute max-w-none" style={px(640, 352, 96, 80)} />}>
				<StepImg src={STEP_IMG.needle} feat="needle" w={96} h={80} from="-153.8deg" style={NEEDLE_BOX} />
			</Mover>
		</>
	),
};

/**
 * A card's screenshot with the loop's pictures over it (under the veil), all in the screenshot's own pixels: one box of
 * the screenshot's pixel size, scaled and placed by a single transform onto Figma's box (object-fit: cover, centred, as
 * before). Chrome paints every <img> at whole CSS pixels of its own box, so a small picture placed in % of the scaled
 * screenshot landed up to half a pixel off the pixels under it (a visible box at 2560, BRIEF N16); inside this transform
 * every picture's box is whole pixels of the screenshot and lines up with it exactly (measured: the Risk fit marker went
 * from inside max 77 to max 2).
 */
function ShotFrame({ shot, img }: { shot: Shot; img: Box }) {
	const n = SHOT_SIZE[shot];
	const s = Math.max(img.w / n.w, img.h / n.h);
	const x = img.x + (img.w - n.w * s) / 2;
	const y = img.y + (img.h - n.h * s) / 2;
	return (
		<div className="pointer-events-none absolute top-0 left-0" style={{ width: n.w, height: n.h, transformOrigin: "0 0", transform: `matrix(${s}, 0, 0, ${s}, ${x}, ${y})` }}>
			<img src={SHOT[shot]} alt={SHOT_ALT[shot]} decoding="async" className="absolute top-0 left-0 max-w-none" style={{ width: SHOT_FILE_W[shot] ?? n.w, height: n.h }} />
			<div aria-hidden="true" className="absolute inset-0">
				{STEP_PICTURES[shot]}
			</div>
		</div>
	);
}

/* ---- The demo loop (the test site's F() with its "features" plan; smooth-scroll.js `w.features`; MOTION.md 9.8) ---- */

/** The site's values (s): the loop, the Saved beat, the charts' wipe, the marker / needle arriving, the fade-out */
const STEP = {
	loop: 6.4,
	tap: 1.2,
	savedIn: 0.22,
	savedOut: 4.9,
	savedFade: 0.3,
	/** the "Save" label fades out in the first 0.07 s of the Saved chip's 0.22 s; the pill then takes the Saved length at
	 *  once (blank) and the "Saved" label fades in; on the way out the same in reverse, halfway through the 0.3 s */
	saveOut: 0.07,
	draw: 0.6,
	drawFor: 1.5,
	enter: 0.35,
	enterFor: 0.2,
	move: 0.6,
	slideFor: 1,
	swingFor: 1.3,
	out: 5.6,
	outFor: 0.35,
	/**
	 * How long before a group's flip (Group) its timer wakes the page; from then on the page asks for every frame until
	 * the one the flip falls in, so a timer may run late by as much as its lead and the flip still comes with its frame.
	 * A mover's show has 0.3 s: it must come with the start of the fade-out, since the resting copy over its patch is not
	 * the screenshot's own element pixel for pixel (measured on GPU raster: up to 48 levels on some 60-140 px), which the
	 * fade's first frame hides and a still card would not. The other flips (a mover's hide as it arrives, the brief's one
	 * show) lose nothing by coming late, so 0.05 s (a few frames) is enough for them.
	 */
	showLead: 0.3,
	restLead: 0.05,
	/** the tap ring's pulse (w.tap), starting this much before the Saved chip */
	ring: 0.5,
	ringLead: 0.08,
	drawEase: "cubic-bezier(0.45, 0, 0.25, 1)",
	swingEase: "cubic-bezier(0.34, 1.32, 0.64, 1)",
	/** the loop starts once the cards come within one window of the view (BRIEF N15), and then never stops; its pictures
	 *  load and decode from three windows away, so a fast jump never waits for them */
	start: "100% 0px",
	preload: "300% 0px",
	/**
	 * Where the loop starts (s into it): 5.25 s is the one moment of the loop when every card looks exactly like its
	 * screenshot (the lines drawn, the needle and marker in place, the Saved chip gone), so the first frame of the loop
	 * changes nothing, even on a card already in view; 0.35 s later the loop's own fade-out runs and it goes round.
	 */
	startAt: 5.25,
} as const;

/**
 * The Today's Brief carousel (ours; the site's card has none): each story holds 2.6 s, then the card swipes left to the
 * next in 0.6 s on cubic-bezier(0.22, 1, 0.36, 1) (the site's reveal curve) and the pager's pill moves with it; after the
 * fourth story the first swipes in again. 4 x 3.2 s = 12.8 s, two of the 6.4 s demo loops, so the two stay in step. The
 * pill moves by one dot (24 px) = 25% of its 96 px box.
 */
const BRIEF = {
	stories: 4,
	hold: 2.6,
	swipe: 0.6,
	ease: "cubic-bezier(0.22, 1, 0.36, 1)",
	/** a swipe moves a card by its width and a 28 px gap (728 px = 96.8085% of its 752 px box), a paging carousel's step:
	 *  the card that has just left, and the one about to come in, then lie wholly outside the screen's clip (52..798);
	 *  between swipes they wait further off (200%) */
	card: "96.8085%",
	/** the group is shown this long into the first story's hold (a second before the first swipe) */
	show: 1,
	away: "200% 0",
	pill: 25,
	/** each dot's offset (% of its 96 px box) while story 1..4 shows: it slides 10 px left under the pill it meets, and 10
	 *  more out of it when the pill moves on; the dot under the pill is hidden */
	dots: [
		[0, -10.4167, -10.4167, -10.4167],
		[0, -10.4167, -20.8333, -20.8333],
		[0, 0, -10.4167, -20.8333],
		[0, 0, 0, -10.4167],
	],
} as const;

/** A property's path through one loop: [time (s), value, easing of the move that starts there (default linear)] */
type Stop = readonly [t: number, value: string | number, easing?: string];
interface Track {
	el: HTMLElement;
	prop: "opacity" | "translate" | "rotate" | "transform";
	stops: readonly Stop[];
}
interface Loop {
	period: number;
	/** where this loop's time 0 lies after the shared clock's origin (ms) */
	offset: number;
	tracks: Track[];
}
/**
 * A group shown and hidden whole (`visibility`) on the loops' shared clock, by the loop's own code and never by an
 * animation: an animation of visibility cannot run on the compositor, and as long as one runs the browser makes a
 * main-thread frame on every screen refresh, wherever the page is scrolled (measured 2026-12-15: 136 frames a second
 * with the loop's two infinite ones, about 20 without; BRIEF N21 R1). The flips still fall in the frames such an
 * animation flipped in (runFeatureSteps). Times in ms of the group's own loop.
 */
interface Group {
	el: HTMLElement;
	/** where the group's time 0 lies after the shared clock's origin (ms) */
	offset: number;
	/** its loop; null: shown once at `showAt` and for good (the brief) */
	period: number | null;
	showAt: number;
	/** hidden from here to `showAt` in every loop (before `showAt`; at or past it: never hidden) */
	hideAt: number;
	/** how long before a show / a hide the page is woken to ask for frames (ms; STEP.showLead, STEP.restLead) */
	lead: { show: number; hide: number };
}

/** Whether a group is shown at `t` (ms after the shared clock's origin), and when its next flip is due (null: never) */
function groupAt(g: Group, t: number): { shown: boolean; next: number | null } {
	const local = t - g.offset;
	if (g.period === null) return local >= g.showAt ? { shown: true, next: null } : { shown: false, next: g.offset + g.showAt };
	if (g.hideAt >= g.showAt) return { shown: true, next: null };
	const phase = ((local % g.period) + g.period) % g.period;
	const loopStart = t - phase;
	if (phase < g.hideAt) return { shown: true, next: loopStart + g.hideAt };
	if (phase < g.showAt) return { shown: false, next: loopStart + g.showAt };
	return { shown: true, next: loopStart + g.period + g.hideAt };
}

/** Holds 0, fades to 1, holds, fades back to 0 (the Saved chip, the marker, the needle) */
const fadeInOut = (inAt: number, inFor: number, inEase: string, outAt: number, outFor: number, outEase: string): Stop[] => [
	[0, 0],
	[inAt, 0, inEase],
	[inAt + inFor, 1],
	[outAt, 1, outEase],
	[outAt + outFor, 0],
];

/**
 * The plan (site: h() for "features", plus the brief): every picture's paths through its loop, and the groups shown and
 * hidden whole (a mover with its patch, every loop; the brief, once, during the first story's hold). The site's moves
 * and times: the Saved chip in at 1.2 s (0.22 s) and out at 4.9 s (0.3 s) with the tap ring 0.08 s before it; the covers
 * wipe off at 0.6 s for 1.5 s and fade back at 5.6 s; the marker / needle fade in at 0.35 s, slide / swing from 0.6 s,
 * fade out at 5.6 s. Ours on top of them (the 2026-12-06 review): the Saved chip changes its label without a see-through
 * pill (the "Save" label out, the pill longer, the "Saved" label in); a cover is transparent while it waits outside its
 * clip; a patch and its element show only while the element is away from its place (from the fade-out at 5.6 s until it
 * arrives), so at its place the screenshot's own pixels show.
 */
function featurePlan(root: HTMLElement): { loops: Loop[]; groups: Group[] } {
	const find = (feat: Feat) => Array.from(root.querySelectorAll<HTMLElement>(`[data-lp-feat="${feat}"]`));
	const steps: Track[] = [];
	const swapIn = STEP.tap + STEP.saveOut;
	const swapOut = STEP.savedOut + STEP.savedFade / 2;
	const savedEnd = STEP.savedOut + STEP.savedFade;
	/* "Save" fades out under its blank pill, which then becomes the longer blank Saved pill at once */
	for (const el of find("save-blank"))
		steps.push({ el, prop: "opacity", stops: [[0, 0], [STEP.tap, 0, "ease-out"], [swapIn, 1], [swapIn, 0], [swapOut, 0], [swapOut, 1, "ease-in-out"], [savedEnd, 0]] });
	for (const el of find("saved-blank")) steps.push({ el, prop: "opacity", stops: [[0, 0], [swapIn, 0], [swapIn, 1], [swapOut, 1], [swapOut, 0]] });
	for (const el of find("saved-label"))
		steps.push({ el, prop: "opacity", stops: [[0, 0], [swapIn, 0, "ease-out"], [STEP.tap + STEP.savedIn, 1], [STEP.savedOut, 1, "ease-in-out"], [swapOut, 0]] });
	for (const el of find("tap")) {
		const t0 = STEP.tap - STEP.ringLead;
		const peak = t0 + STEP.ring * 0.05;
		const end = t0 + STEP.ring;
		steps.push(
			{ el, prop: "opacity", stops: [[0, 0], [t0, 0], [peak, 0.85, "ease-out"], [end, 0]] },
			{ el, prop: "transform", stops: [[0, "scale(0.4)"], [t0, "scale(0.4)"], [peak, "scale(0.7)", "ease-out"], [end, "scale(1.6)"]] },
		);
	}
	const drawn = STEP.draw + STEP.drawFor;
	for (const el of find("cover")) {
		steps.push(
			{ el, prop: "translate", stops: [[0, "0 0"], [STEP.draw, "0 0", STEP.drawEase], [drawn, "100% 0"], [STEP.out, "100% 0"], [STEP.out, "0 0"]] },
			{ el, prop: "opacity", stops: [[0, 1], [drawn, 1], [drawn, 0], [STEP.out, 0, "ease-in-out"], [STEP.out + STEP.outFor, 1]] },
		);
	}
	const ms = (seconds: number) => Math.round(seconds * 1000);
	const groups: Group[] = [];
	for (const el of find("show")) {
		const until = Number(el.dataset.lpFeatUntil ?? STEP.out);
		groups.push({ el, offset: 0, period: ms(STEP.loop), showAt: ms(STEP.out), hideAt: ms(until), lead: { show: ms(STEP.showLead), hide: ms(STEP.restLead) } });
	}
	const arrive = (el: HTMLElement, prop: "translate" | "rotate", rest: string, easing: string, dur: number) => {
		const from = el.dataset.lpFeatFrom ?? rest;
		steps.push(
			{ el, prop: "opacity", stops: fadeInOut(STEP.enter, STEP.enterFor, "ease-out", STEP.out, STEP.outFor, "ease-in-out") },
			{ el, prop, stops: [[0, from], [STEP.move, from, easing], [STEP.move + dur, rest]] },
		);
	};
	for (const el of find("marker")) arrive(el, "translate", "0 0", EASE.out, STEP.slideFor);
	for (const el of find("needle")) arrive(el, "rotate", "0deg", STEP.swingEase, STEP.swingFor);

	/* the brief: swipe j (1..4) starts at swipeAt(j) and turns story j - 1 into story j (mod 4) */
	const n = BRIEF.stories;
	const swipeAt = (j: number) => BRIEF.hold + (j - 1) * (BRIEF.hold + BRIEF.swipe);
	const byState = (values: readonly (string | number)[]): Stop[] => {
		const stops: Stop[] = [[0, values[0]!]];
		for (let j = 1; j <= n; j++) stops.push([swipeAt(j), values[j - 1]!, BRIEF.ease], [swipeAt(j) + BRIEF.swipe, values[j % n]!]);
		return stops;
	};
	const index = (el: HTMLElement) => Number(el.dataset.lpBrief ?? 0);
	const brief: Track[] = [];
	const left = `-${BRIEF.card} 0`;
	const right = `${BRIEF.card} 0`;
	for (const el of find("brief-card")) {
		const k = index(el);
		/* in at swipe k (story 1: at the loop's start), out at swipe k + 1; the rest of the loop it waits well off the column */
		const inAt = k === 0 ? swipeAt(n) : swipeAt(k);
		const outAt = swipeAt(k + 1);
		const come: Stop[] = [[inAt, BRIEF.away], [inAt, right, BRIEF.ease], [inAt + BRIEF.swipe, "0 0"]];
		const go: Stop[] = [[outAt, "0 0", BRIEF.ease], [outAt + BRIEF.swipe, left], [outAt + BRIEF.swipe, BRIEF.away]];
		brief.push({ el, prop: "translate", stops: k === 0 ? [[0, "0 0"], ...go, ...come] : [[0, BRIEF.away], ...come, ...go] });
	}
	for (const el of find("brief-dot")) {
		const j = index(el);
		brief.push({ el, prop: "translate", stops: byState((BRIEF.dots[j] ?? [0, 0, 0, 0]).map((v) => `${v}% 0`)) });
		brief.push({ el, prop: "opacity", stops: byState(Array.from({ length: n }, (_, s) => (s === j ? 0 : 1))) });
	}
	for (const el of find("brief-pill")) brief.push({ el, prop: "translate", stops: byState(Array.from({ length: n }, (_, s) => `${s * BRIEF.pill}% 0`)) });
	/* the brief's first story starts where the demo loop starts (STEP.startAt), so the first frame changes nothing there
	   either; it keeps that place against the demo loop for good */
	const briefOffset = ms(STEP.startAt);
	const rest = ms(STEP.restLead);
	for (const el of find("brief")) groups.push({ el, offset: briefOffset, period: null, showAt: ms(BRIEF.show), hideAt: 0, lead: { show: rest, hide: rest } });
	return {
		loops: [
			{ period: STEP.loop, offset: 0, tracks: steps },
			{ period: n * (BRIEF.hold + BRIEF.swipe), offset: briefOffset, tracks: brief },
		],
		groups,
	};
}

/** A track as one loop's keyframes: offsets in whole ms of the loop, held at its first value before and its last after */
function keyframesOf(track: Track, period: number): Keyframe[] {
	const ms = Math.round(period * 1000);
	const frames: Keyframe[] = track.stops.map(([t, value, easing]) => ({
		offset: Math.min(1, Math.max(0, Math.round(t * 1000) / ms)),
		[track.prop]: value,
		easing: easing ?? "linear",
	}));
	const first = frames[0]!;
	const last = frames[frames.length - 1]!;
	if ((first.offset ?? 0) > 0) frames.unshift({ ...first, offset: 0, easing: "linear" });
	if ((last.offset ?? 1) < 1) frames.push({ ...last, offset: 1 });
	return frames;
}

/**
 * The loops' shared clock (document-timeline ms of their start), kept for the page's life: a layout switch mounts new
 * cards that join the loops where they are, so a loop never restarts. Time spent in a hidden tab is added to it.
 */
const stepClock: { origin: number | null; hiddenAt: number | null } = { origin: null, hiddenAt: null };
const timelineNow = () => {
	const t = document.timeline?.currentTime;
	return typeof t === "number" ? t : performance.now();
};
/**
 * Now on that clock outside a frame (a timer, the loop's start): there the document timeline stands at its last tick
 * (measured in Chrome: 0 to 16.7 ms behind performance.now(), which counts from the same zero), so the later of the two.
 * Inside a frame the timeline alone is the frame's time, the one the animations are drawn at.
 */
const clockNow = () => Math.max(timelineNow(), performance.now());

/**
 * Runs the demo loop on the cards' column (site: F() on its [data-steps] list) and returns the stop. Its pictures load
 * and decode once the page is loaded and idle (or the column comes within three windows of the view, if sooner), and the
 * loop starts once it comes within one
 * (observed in the page's scroller), at the loop's one moment that looks exactly like the screenshots (STEP.startAt), so
 * starting never changes a card in view. From then on it ALWAYS runs (the owner, 2026-12-06: "it should be active always
 * and running"; BRIEF N15): scrolling it out of view, the pointer and focus never pause it. Only a hidden tab pauses it
 * (it resumes where it was), and reduced motion returns every picture to rest (and loads none of them). Each picture's
 * whole loop is one infinite Web Animation of opacity / translate / rotate / transform, all on one shared clock, so the
 * compositor plays them in step even while the page's main thread is busy, and none of them needs a main-thread frame.
 * The shows and hides of whole groups (Group) are plain style flips, each made in the first frame whose own time has
 * reached the flip's moment on the shared clock: the frame the committed loop's animation of visibility flipped in (a
 * mover's show with the first frame of its fade-out, its hide with its arrival). So that the page need not make a frame
 * on every screen refresh for it, a timer set from the clock wakes it a lead before the moment (STEP.showLead /
 * restLead), and only from then until the flip does it ask for frames. Every step reads the clock anew, so a late timer
 * never shifts the next flip; one later than its lead flips at once, as late as a blocked main thread made the animation.
 * Timers and frames stop with the animations (hidden tab, reduced motion, unmount) and start with them.
 */
function runFeatureSteps(root: HTMLElement): () => void {
	if (typeof IntersectionObserver === "undefined" || typeof root.animate !== "function") return () => {};
	let anims: Array<{ anim: Animation; offset: number }> = [];
	let groups: Group[] = [];
	/* per group, what it waits for: its wake-up timer, or the next frame */
	const timers = new Map<Group, number>();
	const frames = new Map<Group, number>();
	let near = false;
	let wanted = false;
	let loaded = false;
	let loading = false;
	let alive = true;
	let allowed = motionAllowed();

	const align = (origin: number) => {
		for (const { anim, offset } of anims) anim.startTime = origin + offset;
	};
	/* gives a group what the loop shows at `now` on the clock (shown: inline `visibility: visible`; hidden: none,
	   Features.css's rest), then waits for its next flip: by a timer until the flip's lead, by frames from there. `now`
	   is the frame's own time in a frame (the timeline) and the clock's latest reading anywhere else. */
	const flip = (g: Group, now: number) => {
		if (stepClock.origin === null) return;
		const t = now - stepClock.origin;
		const { shown, next } = groupAt(g, t);
		if (shown !== (g.el.style.visibility === "visible")) {
			if (shown) g.el.style.visibility = "visible";
			else g.el.style.removeProperty("visibility");
		}
		if (next === null) return;
		const wait = next - (shown ? g.lead.hide : g.lead.show) - t;
		if (wait >= 1) {
			const id = window.setTimeout(() => {
				timers.delete(g);
				flip(g, clockNow());
			}, Math.ceil(wait));
			timers.set(g, id);
		} else {
			const id = window.requestAnimationFrame(() => {
				frames.delete(g);
				flip(g, timelineNow());
			});
			frames.set(g, id);
		}
	};
	const stopFlips = () => {
		for (const id of timers.values()) window.clearTimeout(id);
		timers.clear();
		for (const id of frames.values()) window.cancelAnimationFrame(id);
		frames.clear();
	};
	const startFlips = () => {
		stopFlips();
		const now = clockNow();
		for (const g of groups) flip(g, now);
	};
	const begin = () => {
		if (!alive || !allowed || !near || !loaded || anims.length || document.hidden) return;
		stepClock.origin ??= timelineNow() - STEP.startAt * 1000;
		const plan = featurePlan(root);
		for (const loop of plan.loops)
			for (const track of loop.tracks)
				anims.push({ anim: track.el.animate(keyframesOf(track, loop.period), { duration: loop.period * 1000, iterations: Infinity }), offset: loop.offset });
		groups = plan.groups;
		align(stepClock.origin);
		startFlips();
		root.dataset.lpStepsRun = "";
	};
	const halt = () => {
		stopFlips();
		for (const g of groups) g.el.style.removeProperty("visibility");
		groups = [];
		for (const { anim } of anims) anim.cancel();
		anims = [];
		delete root.dataset.lpStepsRun;
	};
	/* once, while motion is allowed: load and decode the pictures, then start when near */
	const arm = () => {
		if (!alive || !allowed) return;
		if (loaded || loading) return begin();
		loading = true;
		const imgs = Array.from(root.querySelectorAll<HTMLImageElement>("img[data-src]"));
		for (const img of imgs) if (!img.getAttribute("src") && img.dataset.src) img.src = img.dataset.src;
		Promise.all(imgs.map((img) => (typeof img.decode === "function" ? img.decode().catch(() => undefined) : undefined))).then(() => {
			loading = false;
			loaded = true;
			begin();
		});
	};

	const scroller = root.closest(".landing-scroll");
	const watchOnce = (rootMargin: string, then: () => void) => {
		const io = new IntersectionObserver(
			(entries) => {
				if (!entries.some((e) => e.isIntersecting)) return;
				io.disconnect();
				then();
			},
			{ root: scroller, rootMargin },
		);
		io.observe(root);
		return io;
	};
	const preload = () => {
		wanted = true;
		arm();
	};
	const preloadIo = watchOnce(STEP.preload, preload);
	/* and once the page has loaded and the browser is idle (about 120 KB of small pictures), so a jump to the cards (the
	   nav's Features link) finds them decoded and the loop starts while the cards are still rising in */
	let idleId: number | undefined;
	let idleTimer: number | undefined;
	const onLoad = () => {
		if (typeof window.requestIdleCallback === "function") idleId = window.requestIdleCallback(preload, { timeout: 3000 });
		else idleTimer = window.setTimeout(preload, 1500);
	};
	if (document.readyState === "complete") onLoad();
	else window.addEventListener("load", onLoad, { once: true });
	const startIo = watchOnce(STEP.start, () => {
		near = wanted = true;
		arm();
	});
	const onVisibility = () => {
		if (document.hidden) {
			if (!anims.length) return;
			stepClock.hiddenAt = performance.now();
			for (const { anim } of anims) anim.pause();
			stopFlips();
			return;
		}
		if (stepClock.hiddenAt !== null && stepClock.origin !== null) stepClock.origin += performance.now() - stepClock.hiddenAt;
		stepClock.hiddenAt = null;
		if (!anims.length || stepClock.origin === null) return begin();
		align(stepClock.origin);
		startFlips();
	};
	document.addEventListener("visibilitychange", onVisibility);
	const stopReduce = onReducedMotionChange((reduced) => {
		allowed = !reduced;
		if (reduced) halt();
		else if (wanted) arm();
	});
	return () => {
		alive = false;
		preloadIo.disconnect();
		startIo.disconnect();
		window.removeEventListener("load", onLoad);
		if (idleId !== undefined && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idleId);
		if (idleTimer !== undefined) window.clearTimeout(idleTimer);
		document.removeEventListener("visibilitychange", onVisibility);
		stopReduce();
		halt();
	};
}

/**
 * The cards' list (the site's `<ul role="list" data-reveal="stagger" data-steps="features">` of 4 `<li>`): its cards rise
 * in one by one, 0.4 s apart, and play the demo loop, which once started runs always (BRIEF N15): only a hidden tab pauses
 * it and reduced motion stops it; never the view, hover or focus.
 */
function useCards() {
	const reveal = useReveal<HTMLUListElement>("stagger");
	return useCallback(
		(el: HTMLUListElement | null) => {
			if (!el) return;
			const undoReveal = reveal(el);
			const stopSteps = runFeatureSteps(el);
			return () => {
				stopSteps();
				undoReveal?.();
			};
		},
		[reveal],
	);
}

/** The heading's two lines, each sliding up out of its own clip (all frames: "Everything You Need." / "Nothing You Don’t.") */
function Heading({ className, leading }: { className: string; leading: string }) {
	return (
		<Reveal kind="lines" as="h2" id={HEADING_ID.features} className={className}>
			<RevealLine className={`block ${leading}`}>Everything You Need.</RevealLine>
			<RevealLine className={`block ${leading}`}>Nothing You Don’t.</RevealLine>
		</Reveal>
	);
}

/* ---- Desktop 1:667 (1400 x 1788) ---- */

const DESKTOP_LOOK: CardLook = { w: 575.935, h: 548.033, radius: 11.895, veilRadius: 10.647, title: { size: 20, leading: 25 }, body: { size: 14, leading: 18 }, gap: 18.087 };
const DESKTOP_VEIL: Box = { x: 30.229, y: 28.7646, w: 515.4767, h: 490.504 };
const DESKTOP_ROWS: readonly (readonly CardSpec[])[] = [
	[
		{
			shot: "discover",
			title: TITLE.discover,
			lines: WIDE_LINES.discover,
			img: { x: 176.9355, y: 32.9185, w: 222.9996, h: 449.0223 },
			veil: DESKTOP_VEIL,
			gradient: "linear-gradient(179.83662868528688deg, rgba(16,23,42,0) 40.457%, rgb(16,23,42) 67.39%)",
			text: { x: 117, y: 376.0703, w: 366 },
			clip: true,
		},
		{
			shot: "practice",
			title: TITLE.practice,
			lines: WIDE_LINES.practice,
			img: { x: 176, y: 36.8365, w: 223, h: 449 },
			veil: DESKTOP_VEIL,
			gradient: "linear-gradient(179.87341440773474deg, rgba(16,23,42,0) 40.451%, rgb(16,23,42) 69.232%)",
			text: { x: 116.6563, y: 376.2031, w: 342.7468 },
			clip: true,
		},
	],
	[
		{
			shot: "insights",
			title: TITLE.insights,
			lines: WIDE_LINES.insights,
			img: { x: 169.8746, y: 35.9472, w: 223, h: 449 },
			veil: { x: 29.846, y: -0.0011, w: 515.4767, h: 490.504 },
			text: { x: 116.6602, y: 376.2031, w: 342.7468 },
		},
		{
			shot: "news",
			title: TITLE.news,
			lines: WIDE_LINES.news,
			img: { x: 176, y: 26.1436, w: 223, h: 449 },
			veil: { x: 29.843, y: 0, w: 515.4767, h: 490.504 },
			text: { x: 116.6602, y: 376.2, w: 342.7468 },
		},
	],
];

/** The card list: Figma's two rows of two, as a two-column grid of the four `<li>` (same boxes as the rows' flex) */
const LIST = "m-0 list-none p-0";

function Desktop({ onExplore }: { onExplore: () => void }) {
	const cards = useCards();
	return (
		<>
			<div className="absolute top-[70px] left-[237.5px] flex w-[926px] flex-col items-center gap-[77px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="desktop" label="Features" labelWidth={61} />
				</Reveal>
				<Heading className="lp-squarish m-0 w-full text-center text-[40px] leading-[0] text-white" leading="leading-[45px]" />
			</div>
			<ul
				ref={cards}
				role="list"
				data-lp-reveal="stagger"
				data-lp-steps="features"
				className={`${LIST} absolute top-[420px] left-[111px] grid grid-cols-[575.935px_575.935px] gap-[27.13px]`}
			>
				{DESKTOP_ROWS.flat().map((card) => (
					<Card key={card.shot} look={DESKTOP_LOOK} card={card} />
				))}
			</ul>
			<Reveal kind="up" className="absolute top-[1653.1967px] left-[700.5px] flex -translate-x-1/2">
				<LandingButton label="Explore STAK" labelWidth={121} onClick={onExplore} />
			</Reveal>
		</>
	);
}

/**
 * The tablet / phone button, centred on `left` (Figma centres it in its column). Figma's label box is 92 px wide (Chrome's
 * text runs 91.9), so the label keeps that width and the button is Figma's 134.007 wide. The wrapper is what rises in.
 */
function SmallExplore({ onClick, className }: { onClick: () => void; className: string }) {
	return (
		<Reveal kind="up" className={`absolute flex -translate-x-1/2 ${className}`}>
			<LandingButton label="Explore STAK" size="md" labelWidth={92} onClick={onClick} />
		</Reveal>
	);
}

/* ---- Tablet 1:1438 (810 x 1185) ---- */

const TABLET_LOOK: CardLook = { w: 295.5391, h: 281.2214, radius: 6.104, veilRadius: 5.463, title: { size: 10.263, leading: 13 }, body: { size: 7.184, leading: 9 }, gap: 10 };
const TABLET_VEIL: Box = { x: 15.5119, y: 14.7604, w: 264.5152, h: 251.7005 };
const TABLET_ROWS: readonly (readonly CardSpec[])[] = [
	[
		{
			shot: "discover",
			title: TITLE.discover,
			lines: WIDE_LINES.discover,
			img: { x: 91.5415, y: 14.6484, w: 113.28, h: 228.0957 },
			veil: TABLET_VEIL,
			text: { x: 55.8066, y: 193.0474, w: 184 },
			clip: true,
		},
		{
			shot: "practice",
			title: TITLE.practice,
			lines: WIDE_LINES.practice,
			img: { x: 91.0024, y: 13.6563, w: 113.28, h: 228.1593 },
			veil: TABLET_VEIL,
			text: { x: 59.8672, y: 193.0547, w: 175.8794 },
			clip: true,
		},
	],
	[
		{
			shot: "insights",
			title: TITLE.insights,
			lines: WIDE_LINES.insights,
			img: { x: 90.5416, y: 19.0977, w: 113.28, h: 228.1592 },
			veil: { x: 15.3204, y: 0.007, w: 264.5152, h: 251.7005 },
			text: { x: 59.8682, y: 192.6406, w: 175.8794 },
		},
		{
			shot: "news",
			title: TITLE.news,
			lines: WIDE_LINES.news,
			img: { x: 91.0025, y: 17.0902, w: 113.2755, h: 228.1501 },
			veil: { x: 15.3137, y: -0.0003, w: 264.5152, h: 251.7005 },
			text: { x: 60, y: 192.6406, w: 175.8794 },
		},
	],
];

function Tablet({ onExplore }: { onExplore: () => void }) {
	const cards = useCards();
	return (
		<>
			<div className="absolute top-[110px] left-[102.6563px] flex w-[605.6827px] flex-col items-center gap-[60px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="tablet" label="Features" labelWidth={52} />
				</Reveal>
				<Heading className="lp-squarish m-0 w-full text-center text-[32px] leading-[0] text-white" leading="leading-[45px]" />
			</div>
			<ul
				ref={cards}
				role="list"
				data-lp-reveal="stagger"
				data-lp-steps="features"
				className={`${LIST} absolute top-[386.7975px] left-[102.9976px] grid grid-cols-[295.5391px_295.5391px] gap-[13.922px]`}
			>
				{TABLET_ROWS.flat().map((card) => (
					<Card key={card.shot} look={TABLET_LOOK} card={card} />
				))}
			</ul>
			<SmallExplore onClick={onExplore} className="top-[1046.9675px] left-[405.4976px]" />
		</>
	);
}

/* ---- Phone 1:2003 (390 x 1934) ---- */

const PHONE_LOOK: CardLook = { w: 295, h: 338, radius: 6.104, veilRadius: 5.246, title: { size: 16, leading: 20 }, body: { size: 11, leading: 14 }, gap: 10, bg: { x: 0.2734, y: 0.2031 } };
const PHONE_TEXT = { x: 18.2734, y: 224.6406, w: 259 };
const PHONE_CARDS: readonly CardSpec[] = [
	{
		shot: "discover",
		title: TITLE.discover,
		lines: PHONE_LINES.discover,
		img: { x: 90.9999, y: 17.9999, w: 113.28, h: 228.0957 },
		veil: { x: 21, y: 29.2813, w: 253.9798, h: 242.6755 },
		text: PHONE_TEXT,
	},
	{
		shot: "practice",
		title: TITLE.practice,
		lines: PHONE_LINES.practice,
		img: { x: 91, y: 18, w: 113.28, h: 228.1593 },
		veil: { x: 21, y: 50.2813, w: 253.9798, h: 241.6755 },
		text: PHONE_TEXT,
	},
	{
		shot: "news",
		title: TITLE.news,
		lines: PHONE_LINES.news,
		img: { x: 90.7246, y: 18, w: 113.2755, h: 228.1501 },
		veil: { x: 20.2734, y: 24.2031, w: 253.9798, h: 241.6755 },
		text: PHONE_TEXT,
	},
	{
		shot: "insights",
		title: TITLE.insights,
		lines: PHONE_LINES.insights,
		img: { x: 91, y: 18, w: 113.28, h: 228.1592 },
		veil: { x: 20.2734, y: 44.2031, w: 253.9798, h: 241.6755 },
		text: PHONE_TEXT,
	},
];

function Phone({ onExplore }: { onExplore: () => void }) {
	const cards = useCards();
	return (
		<>
			<div className="absolute top-[70px] left-[41.5px] flex w-[308px] flex-col items-center gap-[60px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="phone" label="Features" labelWidth={52} />
				</Reveal>
				<Heading className="lp-squarish m-0 w-[298px] text-center text-[30px] leading-[0] text-white" leading="leading-[35px]" />
			</div>
			<ul
				ref={cards}
				role="list"
				data-lp-reveal="stagger"
				data-lp-steps="features"
				className={`${LIST} absolute top-[358.7975px] left-[48px] flex flex-col gap-[13.922px]`}
			>
				{PHONE_CARDS.map((card) => (
					<Card key={card.shot} look={PHONE_LOOK} card={card} />
				))}
			</ul>
			<SmallExplore onClick={onExplore} className="top-[1836.3684px] left-[195.5px]" />
		</>
	);
}
