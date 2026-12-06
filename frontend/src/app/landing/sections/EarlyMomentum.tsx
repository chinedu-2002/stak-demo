import type { CSSProperties } from "react";
import type { Layout } from "../frames";
import { CountUp, MARQUEE, MarqueeBox, MarqueeRow, mqClone, Reveal, RevealLine } from "../motion";
import type { SectionProps } from "../types";
import { HEADING_ID, LANDING_ASSET, LandingButton, SectionFrame, SectionPill, useSide } from "../ui";
import "./EarlyMomentum.css";

/**
 * "Early Momentum": desktop 1:764, tablet 1:1494, phone 1:2055. Two stats beside (phone: under) three rows of chat
 * bubbles that melt into the page under Figma's dark veil at the cluster's left edge. "Join our Community" opens sign-up.
 *
 * Markup, the owner's test site (PARITY.md "Early Momentum"): the section is named by its heading (em-title); the stats
 * are a list of two, each bubble row a list of its five bubbles (the loop copies are aria-hidden items), the rows in the
 * DOM top, middle, bottom; the reading / tab order is pill, heading, stats, bubbles, then "Join our Community" (paint is
 * unchanged: none of these boxes overlap).
 *
 * Motion, the owner's test site (MOTION.md 4, 5, 7.1, through motion.ts): the pill, the stats + bubbles row (phone: the
 * bubbles box, and the stats row) and the button rise in as they scroll into view, the heading slides up out of its line
 * clip (desktop and phone one block, tablet two lines), the 50M+ / 30M+ count up from 0 with their block, and the three
 * rows drift left at the site's seconds per period (43.87 / 33.75 / 48.74 s), from Figma's places, from when the box
 * first comes within a window of the view, for good (owner 2026-12-06, BRIEF N15: the mouse never pauses them); only a
 * keyboard user who tabs into the box pauses them while its ring shows. With reduced motion nothing moves and the section
 * is the frame.
 */
const E = `${LANDING_ASSET}/early-momentum`;

/** Figma's "Squarish_Sans_CT:Regular": the stats use the regular cut, not the headings' small caps */
const NUMBER_FONT: CSSProperties = { fontFamily: '"Squarish Sans CT", sans-serif', fontWeight: 400 };

type Bubble = { text: string; avatar: string; dark?: boolean };

/** The three rows (Figma "Frame 96" top, "Frame 97" middle, "Frame 104" bottom): the same bubbles in every frame */
const TOP: readonly Bubble[] = [
	{ text: "Let’s STAK it!", avatar: "lets-stak-it" },
	{ text: "My first portfolio!", avatar: "my-first-portfolio", dark: true },
	{ text: "First trade, no risk", avatar: "first-trade" },
	{ text: "Paper trading rocks", avatar: "paper-trading" },
	{ text: "Up 4% this week!", avatar: "up-4" },
];
const MIDDLE: readonly Bubble[] = [
	{ text: "What’s the buzz?", avatar: "whats-the-buzz", dark: true },
	{ text: "Is $TSLA a good buy?", avatar: "tsla" },
	{ text: "Top 10 this week!", avatar: "top-10", dark: true },
	{ text: "ETFs or stocks?", avatar: "etfs-or-stocks" },
	{ text: "Learning as I go", avatar: "learning-as-i-go" },
];
const BOTTOM: readonly Bubble[] = [
	{ text: "Bullish on the S&P!", avatar: "bullish" },
	{ text: "Picks paying off!", avatar: "picks-paying-off", dark: true },
	{ text: "Gold or Google?", avatar: "gold-or-google" },
	{ text: "Practice pays off", avatar: "practice-pays-off" },
	{ text: "Who else is new?", avatar: "who-else-is-new" },
];

type RowKey = keyof typeof MARQUEE.earlyMomentum;
const ROW_BUBBLES: Record<RowKey, readonly Bubble[]> = { top: TOP, middle: MIDDLE, bottom: BOTTOM };

/** A bubble: desktop "Frame 91" 1:835 (wide), tablet 1:1519 / phone 1:2067 (compact) */
const BUBBLE = {
	wide: { w: 249.91, h: 70.682, radius: 53.011, gap: 13.309, top: 11.36, innerGap: 25.243, avatar: 47.963, avatarRadius: 63.109, font: 10.351, leading: 13 },
	compact: { w: 197.542, h: 55.871, radius: 41.903, gap: 10.52, top: 8.98, innerGap: 19.954, avatar: 37.912, avatarRadius: 49.884, font: 8.182, leading: 10 },
} as const;
type BubbleSize = keyof typeof BUBBLE;

/** Each bubble's avatar + text group from its left edge, as Figma gives it per bubble (top / middle / bottom row) */
const INNER_X: Record<BubbleSize, Record<RowKey, readonly number[]>> = {
	wide: { top: [15.15, 15.14, 15.14, 15.15, 15.15], middle: [15.15, 15.15, 15.14, 15.15, 15.15], bottom: [15.14, 15.14, 15.15, 15.15, 15.15] },
	compact: { top: [11.97, 11.97, 11.96, 11.97, 11.97], middle: [11.97, 11.97, 11.97, 11.97, 11.97], bottom: [11.97, 11.97, 11.97, 11.98, 11.97] },
};

/**
 * The avatar's drawn width (the site's srcset + sizes, so the browser decodes the smallest copy that is sharp). Up to
 * 1400 the canvas is scaled to the window, so the avatar is BUBBLE.avatar / frame width of it - desktop 47.963 / 1400,
 * tablet 37.912 / 810, phone 37.912 / 390 - unchanged. Wider than 1400 the desktop canvas follows BRIEF N17's scale
 * (frames.ts canvasScale: 1 up to 2560, then max(1, min(vw / 2560, vh / 1440))), so the avatar is 47.963 px times that:
 * max(47.963px, min(47.963 / 2560 vw, 47.963 / 1440 vh)). At 2560 it asks for 48 px, as the 1400 frame does, and draws
 * the 1400 frame's pixels (the window-width share asked for 88 px there and drew the 96 px copy shrunk: the 2026-12-06
 * review measured 1933 avatar pixels >= 8 levels off the 1400 frame). The copies are Figma's 512 x 512 export resized
 * (LANCZOS).
 */
export const AVATAR_SIZES: Record<Layout, string> = {
	desktop: "(min-width: 1401px) max(47.963px, min(1.8736vw, 3.3308vh)), 3.4259vw",
	tablet: "4.6805vw",
	phone: "9.7210vw",
};
const avatarSrcSet = (name: string) => [48, 96, 192].map((w) => `${E}/avatar-${name}-${w}.webp ${w}w`).join(", ");

/** The box the rows drift in, for screen readers (the site's aria-label) */
const ROWS_LABEL = "What new investors are saying";

/**
 * The moving rows end 2 px inside the veil's left edge (owner, 2026-12-06: "remove this line"). The box clips the rows
 * and the veil starts on the same edge, so at a scaled size both edges land on one part-covered pixel column and a 1 px
 * sliver of every bubble sliding out showed as a bright vertical line (measured at 2560 wide: column 791, the box's left
 * edge 792.26). Cut 2 px further in, the rows end under the veil's solid band (its first 8.46% is the page colour). At
 * rest nothing sits there, so the frame is unchanged.
 */
const rowsClip = (veilLeft: number): CSSProperties => ({ clipPath: `inset(0 0 0 ${veilLeft + 2}px)` });

/**
 * The veil over the rows' left ends (desktop "Frame 105" 1:897, tablet 1:1581, phone 1:2129), flipped left-right: the
 * page colour #0a1020 at 8.4558% fading to nothing at 94.346%, as the owner's test site draws it (its
 * `linear-gradient(90deg, rgb(10,16,32) 8.4558%, rgba(0,0,0,0) 94.346%)`, read 2026-12-06). Figma's own stops end on
 * rgba(42,67,134,0) and Figma mixes them un-premultiplied, which tints the middle of the fade blue: over the bare page
 * between the bubbles that tint showed as a blue box with straight top and bottom edges (up to (17,27,55) on the page's
 * (10,16,32) at 2560 wide), the "transparent boxes" the owner asked to be removed (2026-12-06, BRIEF N16: no fade may
 * end in a straight edge). Fading to the page colour itself, the veil is invisible over bare page and still darkens the
 * bubbles' left ends. Two stops also draw with the page's common gradient pipeline (a 13-stop gradient needed its own
 * GPU pipeline, compiled the first time the section scrolled in: up to 486 ms on a first visit at 2560 x 1440).
 */
function veil(angle: number): string {
	return `linear-gradient(${angle}deg, rgba(10, 16, 32, 1) 8.4558%, rgba(10, 16, 32, 0) 94.346%)`;
}
const VEIL = { desktop: veil(-89.87766624427039), tablet: veil(-89.91679540942513), phone: veil(-89.91724849903864) };

/**
 * The stat arrows, drawn inline (the site's inline <svg>): Figma's "Frame 179" vectors, the same paths as the exported
 * stat-arrow-*.svg files, at the same boxes. An <img> SVG is a separate document Chrome rasterises when the section first
 * paints; inline paths paint with the rest, so the first frame after a jump is not held up by them.
 */
const ARROW = {
	desktop: { viewBox: "0 0 30.0025 36.0015", d: "M29.5621 16.0624C29.4228 16.2019 29.2573 16.3125 29.0752 16.388C28.8931 16.4635 28.698 16.5024 28.5008 16.5024C28.3037 16.5024 28.1085 16.4635 27.9264 16.388C27.7443 16.3125 27.5789 16.2019 27.4396 16.0624L16.5008 5.12181V34.5012C16.5008 34.899 16.3428 35.2805 16.0615 35.5618C15.7802 35.8431 15.3987 36.0012 15.0008 36.0012C14.603 36.0012 14.2215 35.8431 13.9402 35.5618C13.6589 35.2805 13.5008 34.899 13.5008 34.5012V5.12181L2.56208 16.0624C2.28062 16.3439 1.89888 16.502 1.50083 16.502C1.10279 16.502 0.721045 16.3439 0.439584 16.0624C0.158123 15.781 2.96567e-09 15.3992 0 15.0012C-2.96567e-09 14.6031 0.158123 14.2214 0.439584 13.9399L13.9396 0.43993C14.0789 0.300465 14.2443 0.189827 14.4264 0.11434C14.6085 0.038854 14.8037 0 15.0008 0C15.198 0 15.3931 0.038854 15.5752 0.11434C15.7573 0.189827 15.9228 0.300465 16.0621 0.43993L29.5621 13.9399C29.7016 14.0792 29.8122 14.2447 29.8877 14.4268C29.9632 14.6089 30.002 14.8041 30.002 15.0012C30.002 15.1983 29.9632 15.3935 29.8877 15.5756C29.8122 15.7577 29.7016 15.9231 29.5621 16.0624Z" },
	t50: { viewBox: "0 0 23.7162 28.4588", d: "M23.3675 12.6981C23.2573 12.8084 23.1266 12.8958 22.9826 12.9555C22.8387 13.0152 22.6844 13.0459 22.5286 13.0459C22.3728 13.0459 22.2185 13.0152 22.0745 12.9555C21.9306 12.8958 21.7998 12.8084 21.6897 12.6981L13.0431 4.05009V27.2731C13.0431 27.5876 12.9182 27.8892 12.6959 28.1115C12.4735 28.3339 12.1719 28.4588 11.8575 28.4588C11.543 28.4588 11.2414 28.3339 11.0191 28.1115C10.7967 27.8892 10.6718 27.5876 10.6718 27.2731V4.05009L2.02521 12.6981C1.80273 12.9206 1.50098 13.0456 1.18634 13.0456C0.871703 13.0456 0.569952 12.9206 0.347471 12.6981C0.124989 12.4757 2.34423e-09 12.1739 0 11.8593C-2.34423e-09 11.5446 0.124989 11.2429 0.347471 11.0204L11.0186 0.349281C11.1287 0.239041 11.2595 0.151586 11.4034 0.091918C11.5474 0.0322494 11.7016 0.00153718 11.8575 0.00153718C12.0133 0.00153718 12.1676 0.0322494 12.3115 0.091918C12.4554 0.151586 12.5862 0.239041 12.6963 0.349281L23.3675 11.0204C23.4777 11.1305 23.5651 11.2613 23.6248 11.4052C23.6845 11.5492 23.7152 11.7035 23.7152 11.8593C23.7152 12.0151 23.6845 12.1694 23.6248 12.3133C23.5651 12.4573 23.4777 12.588 23.3675 12.6981Z" },
	t30: { viewBox: "0 0 23.7162 28.4602", d: "M23.3675 12.6995C23.2573 12.8097 23.1266 12.8972 22.9826 12.9569C22.8387 13.0165 22.6844 13.0472 22.5286 13.0472C22.3728 13.0472 22.2185 13.0165 22.0745 12.9569C21.9306 12.8972 21.7998 12.8097 21.6897 12.6995L13.0431 4.05145V27.2745C13.0431 27.5889 12.9182 27.8905 12.6959 28.1129C12.4735 28.3352 12.1719 28.4602 11.8575 28.4602C11.543 28.4602 11.2414 28.3352 11.0191 28.1129C10.7967 27.8905 10.6718 27.5889 10.6718 27.2745V4.05145L2.02521 12.6995C1.80273 12.922 1.50098 13.047 1.18634 13.047C0.871703 13.047 0.569952 12.922 0.347471 12.6995C0.124989 12.477 2.34423e-09 12.1753 0 11.8606C-2.34423e-09 11.546 0.124989 11.2442 0.347471 11.0218L11.0186 0.350645C11.1287 0.240405 11.2595 0.152951 11.4034 0.093282C11.5474 0.0336135 11.7016 0.00290125 11.8575 0.00290125C12.0133 0.00290125 12.1676 0.0336135 12.3115 0.093282C12.4554 0.152951 12.5862 0.240405 12.6963 0.350645L23.3675 11.0218C23.4777 11.1319 23.5651 11.2627 23.6248 11.4066C23.6845 11.5505 23.7152 11.7048 23.7152 11.8606C23.7152 12.0165 23.6845 12.1707 23.6248 12.3147C23.5651 12.4586 23.4777 12.5894 23.3675 12.6995Z" },
	p50: { viewBox: "0 0 16.347 19.618", d: "M16.1073 8.75182C16.0314 8.82781 15.9412 8.88809 15.842 8.92922C15.7428 8.97035 15.6364 8.99152 15.529 8.99152C15.4216 8.99152 15.3153 8.97035 15.2161 8.92922C15.1168 8.88809 15.0267 8.82781 14.9508 8.75182L8.99069 2.79068V18.7984C8.99069 19.0152 8.90458 19.2231 8.75131 19.3763C8.59804 19.5296 8.39016 19.6157 8.1734 19.6157C7.95664 19.6157 7.74875 19.5296 7.59548 19.3763C7.44221 19.2231 7.3561 19.0152 7.3561 18.7984V2.79068L1.39598 8.75182C1.24263 8.90518 1.03463 8.99133 0.817749 8.99133C0.600868 8.99133 0.392871 8.90518 0.239513 8.75182C0.0861553 8.59846 1.62316e-09 8.39047 0 8.17359C-1.60861e-09 7.95671 0.0861553 7.74871 0.239513 7.59535L7.59516 0.239701C7.67106 0.163712 7.7612 0.10343 7.86042 0.0622999C7.95964 0.0211701 8.06599 0 8.1734 0C8.2808 0 8.38715 0.0211701 8.48637 0.0622999C8.58559 0.10343 8.67573 0.163712 8.75163 0.239701L16.1073 7.59535C16.1833 7.67125 16.2436 7.76139 16.2847 7.86061C16.3258 7.95983 16.347 8.06618 16.347 8.17359C16.347 8.28099 16.3258 8.38734 16.2847 8.48656C16.2436 8.58578 16.1833 8.67592 16.1073 8.75182Z" },
	p30: { viewBox: "0 0 16.349 19.618", d: "M16.1093 8.75182C16.0334 8.82781 15.9432 8.88809 15.844 8.92922C15.7448 8.97035 15.6384 8.99152 15.531 8.99152C15.4236 8.99152 15.3173 8.97035 15.218 8.92922C15.1188 8.88809 15.0287 8.82781 14.9528 8.75182L8.99267 2.79068V18.7984C8.99267 19.0152 8.90656 19.2231 8.75329 19.3763C8.60001 19.5296 8.39213 19.6157 8.17537 19.6157C7.95861 19.6157 7.75073 19.5296 7.59746 19.3763C7.44419 19.2231 7.35808 19.0152 7.35808 18.7984V2.79068L1.39796 8.75182C1.2446 8.90518 1.0366 8.99133 0.819724 8.99133C0.602844 8.99133 0.394846 8.90518 0.241489 8.75182C0.0881309 8.59846 0.00197556 8.39047 0.00197556 8.17359C0.00197555 7.95671 0.0881309 7.74871 0.241489 7.59535L7.59714 0.239701C7.67304 0.163712 7.76318 0.10343 7.8624 0.0622999C7.96161 0.0211701 8.06797 0 8.17537 0C8.28278 0 8.38913 0.0211701 8.48835 0.0622999C8.58756 0.10343 8.6777 0.163712 8.75361 0.239701L16.1093 7.59535C16.1852 7.67125 16.2455 7.76139 16.2867 7.86061C16.3278 7.95983 16.349 8.06618 16.349 8.17359C16.349 8.28099 16.3278 8.38734 16.2867 8.48656C16.2455 8.58578 16.1852 8.67592 16.1093 8.75182Z" },
} as const;
type ArrowKey = keyof typeof ARROW;

/** One stat arrow: the exported file's viewBox stretched to the box (its preserveAspectRatio="none"), white */
function StatArrow({ arrow, className }: { arrow: ArrowKey; className: string }) {
	const a = ARROW[arrow];
	return (
		<svg aria-hidden="true" focusable="false" viewBox={a.viewBox} preserveAspectRatio="none" overflow="visible" fill="none" className={className}>
			<path d={a.d} fill="white" />
		</svg>
	);
}

export function EarlyMomentum({ layout, actions }: SectionProps) {
	return (
		<SectionFrame layout={layout} section="earlyMomentum" labelledBy={HEADING_ID.earlyMomentum}>
			{layout === "desktop" ? <Desktop onSignup={actions.signup} /> : layout === "tablet" ? <Tablet onSignup={actions.signup} /> : <Phone onSignup={actions.signup} />}
		</SectionFrame>
	);
}

function Desktop({ onSignup }: { onSignup: () => void }) {
	const side = useSide();
	return (
		<>
			<div className="absolute top-[70px] left-[96px] h-[615.698px] w-[1747.269px]">
				<div className="absolute top-0 left-[calc(50%-269.63px)] flex w-[926px] -translate-x-1/2 flex-col items-center">
					<div className="flex w-full flex-col items-center gap-[77px]">
						<Reveal kind="up" className="flex shrink-0">
							<SectionPill layout="desktop" label="Early Momentum" />
						</Reveal>
						<div className="flex w-full flex-col items-center">
							{/* the site's desktop heading has no line break: its two lines slide up as one block */}
							<Reveal kind="lines" as="h2" id={HEADING_ID.earlyMomentum} className="lp-squarish m-0 w-full shrink-0 text-center text-[40px] text-white">
								<RevealLine>
									<span className="block leading-[45px]">Join the Next Generation of</span>
									<span className="block leading-[45px]">Investors.</span>
								</RevealLine>
							</Reveal>
						</div>
					</div>
				</div>
				{/* the stats and the bubbles rise in together (the site's "wall"), and the numbers count with it */}
				<Reveal kind="up" className="absolute top-[350px] left-0 flex items-center justify-center gap-[85px]">
					<ul role="list" className="flex w-[252.275px] shrink-0 flex-col items-start gap-[50px]">
						<StatDesktop value="50M+" label="Millennials & Gen Z already investing" />
						<StatDesktop value="30M+" label="Investors are seeking better tools" />
					</ul>
					{/* the box keeps Figma's 265 px height (the veil's, which set it) now that the veil is drawn outside it */}
					<MarqueeBox
						label={ROWS_LABEL}
						className="em-box relative inline-grid h-[265px] w-[1410.267px] shrink-0 grid-cols-[max-content] grid-rows-[max-content] place-items-start overflow-clip leading-[0]"
					>
						<div className="col-1 row-1 mt-0 ml-0 inline-grid grid-cols-[max-content] grid-rows-[max-content] place-items-start pl-[32.81px]" style={rowsClip(0)}>
							<Row layout="desktop" row="top" className="relative col-1 row-1 mt-0 ml-[8.13px]" />
							<Row layout="desktop" row="middle" className="relative col-1 row-1 mt-[96.86px] ml-[74.68px]" />
							<Row layout="desktop" row="bottom" className="relative col-1 row-1 mt-[193.72px] ml-0" />
						</div>
					</MarqueeBox>
					{/* the box's keyboard ring (EarlyMomentum.css): Figma's box runs 444 px past the frame's right edge, so its own
					    outline would lose its right side; this outline follows the box's left, top and bottom and closes 4.7 px
					    inside the frame (the box starts 337.275 px into this row; the outer ring edge lands on frame x 1395.3).
					    Wider than 1400 the rows run on into the side area under RightFade, so the ring runs on with them (ringStyle)
					    and closes where the fade is solid, or 4.7 px inside the window's edge if that comes first. */}
					<span aria-hidden="true" className="em-ring pointer-events-none absolute inset-y-0 left-[337.275px] w-[957.325px]" style={ringStyle(side)} />
					{/* The veil, over the box (desktop "Frame 105" at the box's top-left, 311 x 265), drawn 2 px taller at the top
					    and the bottom (VEIL_BLEED). Here the top row starts on the box's top edge and the bottom row ends 0.6 px above
					    its bottom, so inside the box the veil's edges fell on the same part-covered pixel rows as the bubbles' edges
					    and the bubbles' anti-aliased top row showed through as a 1 px light line along the veil's solid part
					    ((36,42,57) on the page's (10,16,32) at 2560 wide, 2026-12-06). Past the bubbles the veil is the page colour
					    over the page, so the bleed draws nothing; the gradient runs left-right, so its colours are unchanged. */}
					<Veil w={311} h={265 + 2 * VEIL_BLEED} gradient={VEIL.desktop} className="absolute left-[337.275px]" style={{ top: -VEIL_BLEED }} />
					<RightFade />
				</Reveal>
			</div>
			{/* after the bubbles in the DOM (the site's reading and tab order); the boxes do not overlap, so paint is the same */}
			<Reveal kind="up" className="absolute top-[795.7px] left-[calc(50%-0.5px)] flex -translate-x-1/2">
				<LandingButton label="Join our Community" onClick={onSignup} />
			</Reveal>
		</>
	);
}

/**
 * The desktop stat labels sit 1.2 px lower than their box: measured 2026-11-28, Figma draws these 11.852 px Sora lines
 * about 1 px under where Chrome lays them out (Chrome rounds Sora's 11.496 px ascent down to 11 and floors the 0.5 px
 * half-leading), and Chrome then snaps the baseline to a whole pixel; 1.2 lands both labels on Figma's pixel rows
 * (baselines 524.7 -> 525 and 658.06 -> 658, clear of the rounding edges).
 */
function StatDesktop({ value, label }: { value: string; label: string }) {
	return (
		<li className="flex w-full shrink-0 flex-col items-center justify-center gap-[25.397px]">
			<div className="flex shrink-0 items-center">
				<StatArrow arrow="desktop" className="block h-[36.001px] w-[30.002px] max-w-none shrink-0" />
				<CountUp value={value} className="lp-trim m-0 w-[261px] shrink-0 text-[80px] leading-[normal] whitespace-nowrap text-white" style={NUMBER_FONT} />
			</div>
			<p className="lp-sora relative top-[1.2px] m-0 shrink-0 text-center text-[11.852px] leading-[15px] font-semibold whitespace-nowrap text-[#f5f1f1]">{label}</p>
		</li>
	);
}

function Tablet({ onSignup }: { onSignup: () => void }) {
	return (
		<>
			<div className="absolute top-[110px] left-[102.66px] flex w-[605.683px] flex-col items-center gap-[60px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="tablet" label="Early Momentum" />
				</Reveal>
				{/* the site's tablet heading breaks after "Generation": two lines, 0.08 s apart */}
				<Reveal kind="lines" as="h2" id={HEADING_ID.earlyMomentum} className="lp-squarish m-0 shrink-0 text-center text-[32px] whitespace-nowrap text-white">
					<RevealLine className="block leading-[45px] whitespace-pre">{"Join the Next Generation "}</RevealLine>
					<RevealLine className="block leading-[45px] whitespace-pre">of Investors.</RevealLine>
				</Reveal>
			</div>
			<Reveal kind="up" className="absolute top-[402px] left-[49px] flex items-center justify-center gap-[67.189px]">
				<ul role="list" className="flex w-[199.412px] shrink-0 flex-col items-start gap-[39.523px]">
					<StatTablet value="50M+" label="Millennials & Gen Z already investing" arrow="t50" />
					<StatTablet value="30M+" label="Investors are seeking better tools" arrow="t30" />
				</ul>
				<MarqueeBox
					label={ROWS_LABEL}
					className="relative inline-grid w-[1088.822px] shrink-0 grid-cols-[max-content] grid-rows-[max-content] place-items-start overflow-clip leading-[0]"
				>
					<div className="col-1 row-1 mt-[4.93px] ml-0 inline-grid grid-cols-[max-content] grid-rows-[max-content] place-items-start" style={rowsClip(0.4)}>
						<Row layout="tablet" row="top" className="relative col-1 row-1 mt-0 ml-[6.43px]" />
						<Row layout="tablet" row="middle" className="relative col-1 row-1 mt-[76.56px] ml-[59.03px]" />
						<Row layout="tablet" row="bottom" className="relative col-1 row-1 mt-[153.12px] ml-0" />
					</div>
					<Veil w={178} h={223} gradient={VEIL.tablet} className="relative col-1 row-1 mt-0 ml-[0.4px]" />
				</MarqueeBox>
			</Reveal>
			<Reveal kind="up" className="absolute top-[735.3px] left-[312px] flex">
				<LandingButton label="Join our Community" size="md" labelWidth={143} onClick={onSignup} />
			</Reveal>
		</>
	);
}

function StatTablet({ value, label, arrow }: { value: string; label: string; arrow: ArrowKey }) {
	return (
		<li className="flex w-full shrink-0 flex-col items-center justify-center gap-[20.075px]">
			<div className="flex shrink-0 items-center">
				<StatArrow arrow={arrow} className="block h-[28.457px] w-[23.715px] max-w-none shrink-0" />
				<CountUp value={value} className="lp-trim m-0 w-[206.372px] shrink-0 text-[63.256px] leading-[normal] whitespace-nowrap text-white" style={NUMBER_FONT} />
			</div>
			<p className="lp-sora m-0 w-[199px] shrink-0 text-center text-[9.368px] leading-[12px] font-semibold text-[#f5f1f1]">{label}</p>
		</li>
	);
}

function Phone({ onSignup }: { onSignup: () => void }) {
	return (
		<>
			<div className="absolute top-[70px] left-[41.5px] flex w-[308px] flex-col items-center gap-[60px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="phone" label="Early Momentum" />
				</Reveal>
				<div className="flex w-full shrink-0 flex-col items-center">
					{/* the site's phone heading has no line break: its three lines slide up as one block */}
					<Reveal kind="lines" as="h2" id={HEADING_ID.earlyMomentum} className="lp-squarish m-0 w-[298px] shrink-0 text-center text-[30px] text-white">
						<RevealLine>
							<span className="block leading-[35px]">Join the Next</span>
							<span className="block leading-[35px]">Generation of</span>
							<span className="block leading-[35px]">Investors.</span>
						</RevealLine>
					</Reveal>
				</div>
			</div>
			{/* Figma's "Group 8249" (1:2064) at 19, 350.07: the rows (1:2066 / 1:2087 / 1:2108) sit at their Figma spots less that
			    origin. On the phone the bubbles box and the stats row below it rise in separately (the site's). */}
			<Reveal kind="up" className="absolute top-[350.0703px] left-[19px]">
				<MarqueeBox label={ROWS_LABEL} className="relative h-[228px] w-[1093.762px] overflow-clip">
					<div className="absolute inset-0" style={rowsClip(0)}>
						<Row layout="phone" row="top" className="absolute top-[8.7266px] left-[11.369px]" />
						<Row layout="phone" row="middle" className="absolute top-[85.2886px] left-[63.9706px]" />
						<Row layout="phone" row="bottom" className="absolute top-[161.8507px] left-[4.9401px]" />
					</div>
					<Veil w={181} h={228} gradient={VEIL.phone} className="absolute top-0 left-0" />
				</MarqueeBox>
			</Reveal>
			<Reveal kind="up" as="ul" role="list" className="absolute top-[635.22px] left-[calc(50%-0.03px)] flex -translate-x-1/2 items-start gap-[27.243px]">
				<li className="flex shrink-0 flex-col items-center justify-center gap-[13.838px]">
					<StatNumberPhone value="50M+" arrow="p50" />
					<div className="lp-sora w-[150px] shrink-0 text-center text-[11px] font-normal whitespace-pre-wrap text-[#f5f1f1]">
						<p className="m-0 leading-[14px]">{"Millennials & Gen Z "}</p>
						<p className="m-0 leading-[14px]">already investing</p>
					</div>
				</li>
				<li className="flex shrink-0 flex-col items-center justify-center gap-[13.838px]">
					<StatNumberPhone value="30M+" arrow="p30" />
					<p className="lp-sora m-0 w-[150px] shrink-0 text-center text-[11px] leading-[14px] font-normal text-[#f5f1f1]">Investors are seeking better tools</p>
				</li>
			</Reveal>
			<Reveal kind="up" className="absolute top-[785.1px] left-[102px] flex">
				<LandingButton label="Join our Community" size="md" labelWidth={143} onClick={onSignup} />
			</Reveal>
		</>
	);
}

function StatNumberPhone({ value, arrow }: { value: string; arrow: ArrowKey }) {
	return (
		<div className="flex shrink-0 items-center">
			<StatArrow arrow={arrow} className="block h-[19.616px] w-[16.347px] max-w-none shrink-0" />
			<CountUp value={value} className="lp-trim m-0 w-[139.605px] shrink-0 text-[42.791px] leading-[normal] whitespace-nowrap text-white" style={NUMBER_FONT} />
		</div>
	);
}

/**
 * One drifting row (the site's [data-mq] list, MOTION.md 7.1): Figma's five bubbles at Figma's place (className), five
 * copies after them, and five more in a strip just left of the row, each strip one period (five bubbles + five gaps)
 * wide. The row moves one period left per loop (translate 0 -> MARQUEE distance, linear, the site's seconds), so every
 * loop starts on the frame and the copies keep the box covered at both ends. The copies are hidden from assistive tech,
 * and from view while nothing moves (mqClone), so the rest is exactly the frame.
 *
 * Markup, the site's: the row is a list (`ul role="list"`) whose visible items are Figma's five bubbles; the five copies
 * after them are aria-hidden items, and the strip before them is one aria-hidden item holding its five copies.
 */
function Row({ layout, row, className }: { layout: Layout; row: RowKey; className: string }) {
	const size: BubbleSize = layout === "desktop" ? "wide" : "compact";
	const s = BUBBLE[size];
	const bubbles = ROW_BUBBLES[row];
	const xs = INNER_X[size][row];
	const { distance, duration } = MARQUEE.earlyMomentum[row];
	/* the gap between the bubbles and the same gap after the last one: each strip is exactly one period wide */
	const strip: CSSProperties = { gap: s.gap, paddingRight: s.gap };
	return (
		<MarqueeRow as="ul" role="list" distance={distance[layout]} duration={duration} className={`flex items-center ${className}`} style={strip}>
			<li {...mqClone("absolute top-0 right-full flex")} style={strip}>
				{bubbles.map((bubble, i) => (
					<ChatBubble key={bubble.avatar} as="div" bubble={bubble} x={xs[i]} size={size} sizes={AVATAR_SIZES[layout]} />
				))}
			</li>
			{bubbles.map((bubble, i) => (
				<ChatBubble key={bubble.avatar} as="li" bubble={bubble} x={xs[i]} size={size} sizes={AVATAR_SIZES[layout]} />
			))}
			{bubbles.map((bubble, i) => (
				<ChatBubble key={`copy-${bubble.avatar}`} as="li" bubble={bubble} x={xs[i]} size={size} sizes={AVATAR_SIZES[layout]} clone />
			))}
		</MarqueeRow>
	);
}

/**
 * One bubble (a list item, or a div inside the "before" strip's item); `clone` marks a loop copy Figma does not draw
 * (aria-hidden, hidden while nothing moves). The avatar picks a 48 / 96 / 192 px copy of Figma's 512 x 512 export by its
 * drawn size (`sizes`, the site's srcset: a 48 px decode at 1x, 192 still sharp to 4x / 5x), loaded only near the view
 * (`loading="lazy"`, BRIEF N13: the hero's pictures load first) and decoded off the main thread (`decoding="async"`, the
 * site's), so a first decode never holds up the frame that starts the reveal and the rows.
 */
function ChatBubble({ as: Tag, bubble, x, size, sizes, clone = false }: { as: "li" | "div"; bubble: Bubble; x: number; size: BubbleSize; sizes: string; clone?: boolean }) {
	const s = BUBBLE[size];
	const box = "relative shrink-0 overflow-clip";
	return (
		<Tag
			{...(clone ? mqClone(box) : { className: box })}
			style={{ width: s.w, height: s.h, borderRadius: s.radius, background: bubble.dark ? "rgba(169,191,254,0.37)" : "#fff" }}
		>
			<div className="absolute flex items-center" style={{ left: x, top: s.top, gap: s.innerGap }}>
				<div className="relative shrink-0" style={{ width: s.avatar, height: s.avatar, borderRadius: s.avatarRadius }}>
					<img
						src={`${E}/avatar-${bubble.avatar}-192.webp`}
						srcSet={avatarSrcSet(bubble.avatar)}
						sizes={sizes}
						alt=""
						aria-hidden="true"
						loading="lazy"
						decoding="async"
						className="pointer-events-none absolute inset-0 size-full max-w-none object-cover"
						style={{ borderRadius: s.avatarRadius }}
					/>
				</div>
				<p className="lp-sora m-0 shrink-0 font-normal whitespace-nowrap" style={{ fontSize: s.font, lineHeight: `${s.leading}px`, color: bubble.dark ? "#fff" : "#323232" }}>
					{bubble.text}
				</p>
			</div>
		</Tag>
	);
}

/** How far the desktop veil reaches above and below the bubbles' box (frame px), so its edges never share a pixel row with theirs */
const VEIL_BLEED = 2;

/**
 * The desktop rows' right end (frame px, in the stats + bubbles row, which starts at frame x 96). Figma's box runs from
 * frame x 433.275 to 1843.542, past the frame's right edge: at 1400 the rows run to the frame's (the window's) edge as
 * Figma draws them; wider, the side area shows them going on, under RightFade.
 */
const RIGHT_END = {
	/** the frame's right edge in the row */
	frameEdge: 1400 - 96,
	/** the box's right edge in the row (337.275 + 1410.267): where the rows are cut, under the fade's solid part */
	boxEnd: 337.275 + 1410.267,
	/** the fade reaches this far past the cut, so its own end lies over the bare page (where it draws nothing) */
	pastEnd: 8,
} as const;

/**
 * How far past the frame's right edge the rows take to fade out (frame px): clear at the edge, the page colour this far
 * on. A fixed length, whatever the side area's width (the 2026-12-06 review of the first build, which faded across the
 * whole side area): at 2560 the cluster ran 430 px into the side area and sat ~255 px right of the page's centre, not
 * the test site's contained cluster; and at 1440 (a 20 px side area) the whole fade was squeezed against the window's
 * edge, a dark smear. Fixed, the cluster ends 120 px past the frame at every width (fully inside the side area from a
 * 1640 px window up), and on a narrower side area the fade simply runs on past the window, as the rows do at 1400
 * (1440: the window's edge is 17 % veiled). 120 keeps the cluster near the centre (measured at 2560: the stats + bubbles
 * span frame x 77 to 1518, centre 97 px right of the page's, was 252; Figma's frame alone puts it 48 px right at 1400)
 * and is still a soft fade, not a cut (big-1206/fix/exp/sheet-L.png: 120 / 180 / 270 tried).
 */
export const RIGHT_FADE_PX = 120;

/**
 * The keyboard ring wider than 1400: it runs on with the rows to where RightFade is solid (or to 4.7 px inside the
 * window's edge, as at 1400, while the side area is narrower than the fade), and draws over the fade, which comes after
 * it and would otherwise hide its right side. Up to 1400 nothing is set: the ring is the frame's.
 */
function ringStyle(side: number): CSSProperties | undefined {
	if (side <= 0) return undefined;
	return { width: Math.round((957.325 + Math.min(side, RIGHT_FADE_PX)) * 1000) / 1000, zIndex: 1 };
}

/**
 * The bubbles fading out on the right, wider than 1400 (the owner's pick of 2026-12-06, BRIEF N17: "Early Momentum's
 * bubble cluster stays a contained cluster with soft fades at both ends", as on the owner's test site, never a hard cut).
 * A veil like the left one (the page colour fading in over two stops, so it draws nothing over the bare page between the
 * bubbles and its edges never show), from the frame's edge: clear there, solid RIGHT_FADE_PX on, and solid from there to
 * just past the box's cut, so the cut itself is never seen. Its top and bottom reach VEIL_BLEED past the box, as the left
 * veil's. Drawn only when there are side areas: up to 1400 the frame's edge is the window's and nothing changes.
 */
function RightFade() {
	const side = useSide();
	if (side <= 0) return null;
	return (
		<div
			aria-hidden="true"
			className="em-fade-r pointer-events-none absolute"
			style={{
				left: RIGHT_END.frameEdge,
				top: -VEIL_BLEED,
				width: RIGHT_END.boxEnd - RIGHT_END.frameEdge + RIGHT_END.pastEnd,
				height: 265 + 2 * VEIL_BLEED,
				backgroundImage: `linear-gradient(90deg, rgba(10, 16, 32, 0) 0px, rgba(10, 16, 32, 1) ${RIGHT_FADE_PX}px)`,
			}}
		/>
	);
}

/** Figma's veil frame: a w x h box whose gradient is drawn flipped left-right (Figma's -scale-y-100 rotate-180) */
function Veil({ w, h, gradient, className, style }: { w: number; h: number; gradient: string; className: string; style?: CSSProperties }) {
	return (
		<div aria-hidden="true" className={`pointer-events-none flex items-center justify-center ${className}`} style={{ ...style, width: w, height: h }}>
			<div className="flex-none -scale-y-100 rotate-180">
				<div className="relative" style={{ width: w, height: h, backgroundImage: gradient }} />
			</div>
		</div>
	);
}
