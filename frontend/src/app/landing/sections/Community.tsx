import { type ChangeEvent, type CSSProperties, useLayoutEffect, useRef } from "react";
import { FRAME, type Layout } from "../frames";
import { MARQUEE, MarqueeBox, MarqueeRow, marqueeCopies, mqClone, Reveal, RevealLine } from "../motion";
import { EMAIL_FIELD, NEWSLETTER_FORM, TRAP_FIELD, useNewsletter } from "../newsletter";
import type { SectionProps } from "../types";
import { HEADING_ID, LANDING_ASSET, LandingButton, PAGE_BG, SectionFrame, SectionPill, useSide } from "../ui";
import "./Community.css";

/**
 * "Our Growing Community": desktop 1:962, tablet 1:1608, phone 1:2168. The heading, three rows of photo tiles with the
 * words STAK / IT / UP set as tiles, and the newsletter form (its Subscribe sends the typed address). Each row is one
 * absolutely placed strip ("Frame 142" / "Frame 143" / "Frame 144") holding its tiles at Figma's place, running on to the
 * window's edges (up to 1400 wide those are the frame's). The rows drift and the copy rises in as on the owner's test
 * site (PhotoRows, Reveal). Not drawn, as in Figma: the hidden "Gradient 3", "phone_transparent 1"
 * and ellipse glows, and the empty "Mask group" layers inside the mockup tiles.
 */
const C = `${LANDING_ASSET}/community`;

/**
 * The photos: Figma's source files (layer name, source size) with Figma's image adjustment baked in (the -look files,
 * below), so the drifting tiles draw plain pictures.
 */
const PHOTO = {
	wink: `${C}/photo-wink-look.jpg`, // "9eae41856228f97dac00826f027d7e97 1", 640 x 958
	thinkBigger: `${C}/photo-think-bigger-look.jpg`, // "85ba8b96457e357e5ca5ff8b2cbfdeda 1", 474 x 711
	earrings: `${C}/photo-earrings-look.jpg`, // "c5f4fee433a21310effc080c14a180a1 1", 1199 x 1591
	stairs: `${C}/photo-stairs-look.jpg`, // "f79452036378cbd536c8ece39a284e6d 1", 1200 x 1197
	friends: `${C}/photo-friends-look.jpg`, // "024a5cb90864ce6b2cff573495a18cf8 1", 1080 x 1080
	money: `${C}/photo-money-look.jpg`, // "e0ab21b47d90b06ac367f56c17f67b87 1", 750 x 750
	phoneGirl: `${C}/photo-phone-girl-look.jpg`, // "bb2035ef1f9313c494519062ae32e3bf 1", 736 x 1050
} as const;
type Photo = keyof typeof PHOTO;
const IPHONE = `${C}/iphone-mockup.png`; // "Dark-Iphone-17-Pro-Mockup-1-Mockupcloud 1", 512 x 384
const MACBOOK = `${C}/macbook-mockup.png`; // "Macbook-Pro-16-Bench-Series-Free-Mockup-Mockupcloud 1", 512 x 384

/*
 * Figma draws every photo with a -31% saturation image adjustment (measured 2026-11-28 against Figma's own renders of
 * the photo layers: a linear-light saturate of 0.69 with Rec. 709 weights reproduces them to 0.5 of a colour level on
 * flat areas; the get_design_context code does not carry image adjustments). It used to be a live SVG filter
 * (feColorMatrix saturate 0.69, linearRGB) on the 42 drifting photo tiles, which the browser re-applied whenever a tile
 * was drawn anew, mid-scroll (BRIEF N15: about 3 s of drawing per scroll down the page at 2560 x 1440 without a GPU). The
 * same matrix is now baked into the -look files once (.claude/tools/landing-2026-11/polish-1206/smooth/bake_photos.py);
 * the 18% rgba(24,44,90) fill on each photo layer sits on top as before. The mockups have no adjustment.
 */

/** [x, y, width, height] of a layer in its parent, as Figma places it */
type Box = readonly [number, number, number, number];

type Tile =
	/** "Frame 151": the white "Frame 1618869286" (rounded, clipped) holding the iPhone mockup */
	| { kind: "iphone"; frame: Box; radius: number; img: Box }
	/** A word tile ("Frame 139" / "Frame 140" / "Frame 141"): the word's centre and top in the tile */
	| { kind: "word"; word: "STAK" | "IT" | "UP"; cx: number; top: number }
	/** A photo: in a #172037 frame, or (masked) a "Mask group" clipped by the rounded "Frame 140" mask */
	| { kind: "photo"; photo: Photo; img: Box; masked?: boolean }
	/** "Frame 149": the MacBook mockup */
	| { kind: "macbook"; img: Box };

/** One frame's tile: size, corner radius (also the mask groups' mask: a rounded rectangle), the strip's gap, the words' type */
interface Look {
	w: number;
	h: number;
	radius: number;
	gap: number;
	font: number;
	leading: number;
	/** the words' whole-pixel correction (see BASELINE below) */
	wordDy: number;
}

/**
 * BASELINE (measured 2026-11-28 on vertical stems against Figma's render). Chrome sets Squarish on its OS/2 "typo"
 * metrics (ascent rounded, half-leading floored) and snaps glyphs to whole pixels; Figma uses the hhea metrics,
 * unrounded. Where that leaves a line off Figma's pixel rows, the line moves by exactly 1 px:
 * - tablet STAK / IT / UP: 1 px low, so wordDy -1 (now within 0.3 px of Figma);
 * - desktop heading and STAK / IT / UP: Figma draws them on half-pixel rows (the section starts at y 7374.45), so
 *   Chrome is half a pixel off either way; HEADING_DY (+1 px) and wordDy -1 are the sides closer to Figma's render.
 * Every other line already sits within half a pixel of Figma's.
 */
const HEADING_DY = "relative top-[1px]";

/** A row strip: its marquee (MARQUEE.community), its place in the section and its tiles in order */
interface Row {
	key: keyof typeof MARQUEE.community;
	x: number;
	y: number;
	tiles: readonly Tile[];
}

/* ---- Desktop 1:962 (1400 x 1430) ---- */

const DESKTOP_LOOK: Look = { w: 347, h: 186, radius: 12, gap: 20, font: 80, leading: 45, wordDy: -1 };
const DESKTOP_ROWS: readonly Row[] = [
	{
		key: "stak",
		x: 110.5,
		y: 490,
		tiles: [
			{ kind: "iphone", frame: [-44, -13, 435, 212.6293487548828], radius: 11.085, img: [55.08869934082031, -19.146760940551758, 325.04632568359375, 243.78475952148438] },
			{ kind: "word", word: "STAK", cx: 173.5, top: 71 },
			{ kind: "photo", photo: "wink", img: [-3, -111, 352.7348937988281, 528], masked: true },
			{ kind: "photo", photo: "thinkBigger", img: [-14, -163, 375.3333435058594, 563] },
		],
	},
	{
		key: "it",
		x: -155,
		y: 704,
		tiles: [
			{ kind: "photo", photo: "phoneGirl", img: [-23, -130, 392, 559.2391357421875] },
			{ kind: "photo", photo: "earrings", img: [-11.89453125, -35, 375.89453125, 498.7891540527344], masked: true },
			{ kind: "photo", photo: "stairs", img: [-53, -63, 452.13031005859375, 451] },
			{ kind: "word", word: "IT", cx: 173.5, top: 70 },
			{ kind: "macbook", img: [-64, -87, 464, 348] },
		],
	},
	{
		key: "up",
		x: -49,
		y: 918,
		tiles: [
			{ kind: "photo", photo: "friends", img: [-70, -24, 454, 454] },
			{ kind: "word", word: "UP", cx: 173.5, top: 71 },
			{ kind: "photo", photo: "money", img: [-33, -125, 414, 414] },
			{ kind: "photo", photo: "phoneGirl", img: [-23, -130, 392, 559.2391357421875] },
			{ kind: "photo", photo: "earrings", img: [-11.89453125, -35, 375.89453125, 498.7891540527344], masked: true },
		],
	},
];

/* ---- Tablet 1:1608 (810 x 1236) ---- */

const TABLET_LOOK: Look = { w: 273.4616394042969, h: 146.58175659179688, radius: 9.457, gap: 15.761, font: 63.046, leading: 35.463, wordDy: -1 };
const TABLET_ROWS: readonly Row[] = [
	{
		key: "stak",
		x: -149.7636260986328,
		y: 472.99978317364,
		tiles: [
			{
				kind: "iphone",
				frame: [-34.675201416015625, -10.24517822265625, 342.8121643066406, 167.56764221191406],
				radius: 8.736,
				img: [43.41419219970703, -15.089290618896484, 256.1605224609375, 192.1204071044922],
			},
			{ kind: "word", word: "STAK", cx: 136.5908, top: 55.9509 },
			{ kind: "photo", photo: "wink", img: [-2.364, -87.476, 277.9811706542969, 416.10302734375], masked: true },
			{ kind: "photo", photo: "thinkBigger", img: [-11.033031463623047, -128.45626831054688, 295.7904052734375, 443.68560791015625] },
		],
	},
	{
		key: "it",
		x: -358.99724609374243,
		y: 641.6475982666016,
		tiles: [
			{ kind: "photo", photo: "phoneGirl", img: [-18.125732421875, -102.44960021972656, 308.92498779296875, 440.7217712402344] },
			{ kind: "photo", photo: "earrings", img: [-9.374, -27.583, 296.232666015625, 393.0827331542969], masked: true },
			{ kind: "photo", photo: "stairs", img: [-41.768123626708984, -49.64851760864258, 356.3121032714844, 355.42132568359375] },
			{ kind: "word", word: "IT", cx: 136.81, top: 55.17 },
			{ kind: "macbook", img: [-50.43672561645508, -68.56228637695312, 365.6662902832031, 274.2497253417969] },
		],
	},
	{
		key: "up",
		x: -275.46141052246094,
		y: 810.29541015625,
		tiles: [
			{ kind: "photo", photo: "friends", img: [-55.165157318115234, -18.91376304626465, 357.7855529785156, 357.7855529785156] },
			{ kind: "word", word: "UP", cx: 136.7908, top: 55.9509 },
			{ kind: "photo", photo: "money", img: [-26.00645637512207, -98.50923156738281, 326.2626037597656, 326.2626037597656] },
			{ kind: "photo", photo: "phoneGirl", img: [-18.125732421875, -102.44960021972656, 308.92498779296875, 440.7217712402344] },
			{ kind: "photo", photo: "earrings", img: [-9.374, -27.583, 296.232666015625, 393.0827331542969], masked: true },
		],
	},
];

/* ---- Phone 1:2168 (390 x 1067) ---- */

const PHONE_LOOK: Look = { w: 207.54969787597656, h: 111.25143432617188, radius: 7.178, gap: 11.963, font: 47.85, leading: 26.916, wordDy: 0 };
const PHONE_ROWS: readonly Row[] = [
	{
		key: "stak",
		x: -130.19754028320312,
		y: 504.3984924011602,
		tiles: [
			{
				kind: "iphone",
				frame: [-26.317363739013672, -7.775701522827148, 260.184814453125, 127.17913055419922],
				radius: 6.63,
				img: [32.9500732421875, -11.452219009399414, 194.41864013671875, 145.81399536132812],
			},
			{ kind: "word", word: "STAK", cx: 103.8048, top: 42.4657 },
			{ kind: "photo", photo: "wink", img: [-1.795, -66.392, 210.9799041748047, 315.8105163574219], masked: true },
			{ kind: "photo", photo: "thinkBigger", img: [-8.374061584472656, -97.4944839477539, 224.49661254882812, 336.7449035644531] },
		],
	},
	{
		key: "it",
		x: -288.99981689453125,
		y: 632.3971786499023,
		tiles: [
			{ kind: "photo", photo: "phoneGirl", img: [-13.756604194641113, -77.75621032714844, 234.46539306640625, 334.4954528808594] },
			{ kind: "photo", photo: "earrings", img: [-7.114, -20.934, 224.832275390625, 298.3387451171875], masked: true },
			{ kind: "photo", photo: "stairs", img: [-31.700532913208008, -37.68156433105469, 270.4308776855469, 269.7547912597656] },
			{ kind: "word", word: "IT", cx: 104.05, top: 41.87 },
			{ kind: "macbook", img: [-38.27994918823242, -52.03680419921875, 277.53045654296875, 208.14784240722656] },
		],
	},
	{
		key: "up",
		x: -225.5986099243164,
		y: 760.396240234375,
		tiles: [
			{ kind: "photo", photo: "friends", img: [-41.868690490722656, -14.354632377624512, 271.5491943359375, 271.5491943359375] },
			{ kind: "word", word: "UP", cx: 103.9948, top: 42.4657 },
			{ kind: "photo", photo: "money", img: [-19.737991333007812, -74.76553344726562, 247.6241455078125, 247.6241455078125] },
			{ kind: "photo", photo: "phoneGirl", img: [-13.756604194641113, -77.75621032714844, 234.46539306640625, 334.4954528808594] },
			{ kind: "photo", photo: "earrings", img: [-7.114, -20.934, 224.832275390625, 298.3387451171875], masked: true },
		],
	},
];

export function Community({ layout, actions }: SectionProps) {
	return (
		<SectionFrame layout={layout} section="community" labelledBy={HEADING_ID.community}>
			{layout === "desktop" ? (
				<Desktop onSubscribe={actions.subscribe} />
			) : layout === "tablet" ? (
				<Tablet onSubscribe={actions.subscribe} />
			) : (
				<Phone onSubscribe={actions.subscribe} />
			)}
		</SectionFrame>
	);
}

/**
 * The 14 px chip label's trimmed box is 10.22 px tall in Chrome (Sora's 0.73 cap height) where Figma rounds it to 10,
 * so the chip keeps Figma's 19.399 px height (1:1611 / 1:2171) and the heading below starts where Figma puts it.
 */
const PILL_14_HEIGHT: CSSProperties = { height: 19.398780822753906 };

/*
 * The DOM is in reading order in every frame, as on the owner's test site: pill, heading, paragraph, the photo rows,
 * then the form. (Figma's desktop layers draw the form first; nothing overlaps it, so the paint is unchanged.)
 */

function Desktop({ onSubscribe }: { onSubscribe: (email: string) => void }) {
	return (
		<>
			<div className="absolute top-[70px] left-1/2 flex w-[926px] -translate-x-1/2 flex-col items-center gap-[77px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="desktop" label="Our Growing Community" labelWidth={177} />
				</Reveal>
				<div className="flex w-full flex-col items-center gap-[20px] text-center leading-[0] text-white">
					<Reveal kind="lines" as="h2" id={HEADING_ID.community} className={`lp-squarish m-0 w-full text-[40px] ${HEADING_DY}`}>
						{/* Figma counts the space before the paragraph break when it centres the line */}
						<RevealLine className="block leading-[45px] whitespace-pre">{"Our Community of Fast-Rising "}</RevealLine>
						<RevealLine className="block leading-[45px]">Young Investors.</RevealLine>
					</Reveal>
					<Reveal kind="up" as="p" className="lp-sora m-0 w-[720px] text-[20px] font-light">
						<span className="block leading-[25px]">Join a generation that invests with confidence.</span>
						<span className="block leading-[25px]">Sign up free and start STAKing today.</span>
					</Reveal>
				</div>
			</div>
			<PhotoRows layout="desktop" look={DESKTOP_LOOK} rows={DESKTOP_ROWS} />
			<Reveal kind="up" className="absolute flex" style={{ left: 515, top: 1213.61767578125 }}>
				<SubscribeForm variant="row" onSubscribe={onSubscribe} />
			</Reveal>
		</>
	);
}

function Tablet({ onSubscribe }: { onSubscribe: (email: string) => void }) {
	return (
		<>
			<div className="absolute top-[110px] left-[102.65625px] flex w-[605.6827392578125px] flex-col items-center gap-[60px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="tablet" label="Our Growing Community" labelWidth={177} labelFont={14} labelLeading={45} style={PILL_14_HEIGHT} />
				</Reveal>
				<div className="flex w-full flex-col items-center gap-[20px] text-center leading-[0] text-white">
					<Reveal kind="lines" as="h2" id={HEADING_ID.community} className="lp-squarish m-0 w-full text-[32px]">
						<RevealLine className="block leading-[45px] whitespace-pre">{"Our Community of Fast-Rising "}</RevealLine>
						<RevealLine className="block leading-[45px]">Young Investors.</RevealLine>
					</Reveal>
					<Reveal kind="up" as="p" className="lp-sora m-0 text-[16px] font-light whitespace-nowrap">
						<span className="block leading-[25px]">Join a generation that invests with confidence.</span>
						<span className="block leading-[25px]">Sign up free and start STAKing today.</span>
					</Reveal>
				</div>
			</div>
			<PhotoRows layout="tablet" look={TABLET_LOOK} rows={TABLET_ROWS} />
			<Reveal kind="up" className="absolute flex" style={{ left: 249.45263671875, top: 1019.203125 }}>
				<SubscribeForm variant="row" onSubscribe={onSubscribe} />
			</Reveal>
		</>
	);
}

function Phone({ onSubscribe }: { onSubscribe: (email: string) => void }) {
	return (
		<>
			<div className="absolute top-[70px] left-[41.5px] flex w-[308px] flex-col items-center gap-[60px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="phone" label="Our Growing Community" labelWidth={177} labelFont={14} labelLeading={45} style={PILL_14_HEIGHT} />
				</Reveal>
				<div className="flex w-full flex-col items-center gap-[15px] text-center leading-[0] text-white">
					{/* Figma wraps the two paragraphs in 298 px: a space at a wrap does not count for centring, the space
					    before the paragraph break does. The site moves this heading as one block. */}
					<Reveal kind="lines" as="h2" id={HEADING_ID.community} className="lp-squarish m-0 w-[298px] text-[30px] whitespace-nowrap">
						<RevealLine className="block">
							<span className="block leading-[45px]">Our Community </span>
							<span className="block leading-[45px] whitespace-pre">{"of Fast-Rising "}</span>
							<span className="block leading-[45px]">Young </span>
							<span className="block leading-[45px]">Investors.</span>
						</RevealLine>
					</Reveal>
					<Reveal kind="up" as="p" className="lp-sora m-0 w-[308px] text-[16px] font-light whitespace-nowrap">
						<span className="block leading-[25px]">Join a generation that invests with </span>
						<span className="block leading-[25px]">confidence. Sign up free and start </span>
						<span className="block leading-[25px]">STAKing today.</span>
					</Reveal>
				</div>
			</div>
			<PhotoRows layout="phone" look={PHONE_LOOK} rows={PHONE_ROWS} />
			<Reveal kind="up" className="absolute flex" style={{ left: 82.45263671875, top: 948.203125 }}>
				<SubscribeForm variant="stack" onSubscribe={onSubscribe} />
			</Reveal>
		</>
	);
}

/**
 * The photo rows, drifting as on the owner's test site (MOTION.md 7.2, its recordings in motion-ref/<layout>/
 * marquee-community): row 1 one period LEFT every 48.93 s, row 2 RIGHT every 47.05 s, row 3 LEFT every 67.96 s, from
 * when the box first comes within a window of the view, for good (owner 2026-12-06, BRIEF N15: hover no longer pauses
 * them; a keyboard user's focus on the box does); it rises in like the copy.
 * Each strip holds whole periods of loop copies on both sides of Figma's tiles (marqueeCopies: one each side at the
 * frame widths) and starts that many periods left of Figma's x, so the tiles sit exactly where Figma draws them and every
 * loop ends where it began. The copies are hidden while nothing moves (mqClone), so at rest and under reduced motion the
 * rows are exactly the frame.
 * Wider than 1400 (the owner's pick of 2026-12-06, BRIEF N17: "the Community photo rows running to the screen edges", as
 * on the test site) the box spans the window, side areas included (--lp-side), the strips carry enough copies to cover
 * it at every moment of the loop, and the copies show at rest too (Community.css, the canvas's data-bleed), so the rows
 * run on unbroken to both edges also under reduced motion. Screen readers get the box's name only (the tiles, words
 * included, are aria-hidden, as on the site).
 */
function PhotoRows({ layout, look, rows }: { layout: Layout; look: Look; rows: readonly Row[] }) {
	const side = useSide();
	const top = rows[0]!.y;
	const height = rows[rows.length - 1]!.y + look.h - top;
	const pitch = look.w + look.gap;
	return (
		<Reveal kind="up" className="absolute" style={{ top, height, left: "calc(-1 * var(--lp-side, 0px))", width: "calc(100% + 2 * var(--lp-side, 0px))" }}>
			<MarqueeBox label="Photos from the STAK community" ring="inset" className="relative size-full">
				<div aria-hidden="true" className="cm-rows absolute inset-0">
					{rows.map((row, i) => {
						const drift = MARQUEE.community[row.key];
						// one period of this frame's tiles, in the site's direction (the table's distances are the same periods)
						const period = row.tiles.length * pitch;
						const distance = Math.sign(drift.distance[layout]) * period;
						const { before, after } = marqueeCopies({ x: row.x, period, distance, width: FRAME[layout].width, side });
						/* copy k of the side, counted outward from Figma's tiles, keeps its key when a resize adds copies */
						const copies = (where: "before" | "after", count: number) =>
							Array.from({ length: count }, (_, j) => (where === "before" ? count - j : j + 1)).flatMap((k) =>
								row.tiles.map((tile, t) => (
									<div key={`${where}-${k}-${t}`} {...mqClone("contents")}>
										<TileView look={look} tile={tile} />
									</div>
								)),
							);
						return (
							<MarqueeRow
								key={row.key}
								data-row={i + 1}
								distance={distance}
								duration={drift.duration}
								className="cm-strip absolute flex items-center"
								style={{ left: side + row.x - before * period, top: row.y - top, gap: look.gap }}
							>
								{copies("before", before)}
								{row.tiles.map((tile, t) => (
									<TileView key={`tile-${t}`} look={look} tile={tile} />
								))}
								{copies("after", after)}
							</MarqueeRow>
						);
					})}
				</div>
			</MarqueeBox>
		</Reveal>
	);
}

const box = ([x, y, w, h]: Box): CSSProperties => ({ left: x, top: y, width: w, height: h });

/**
 * The tiles' rounded corners (Figma: every tile is a frame with the look's corner radius that clips its content; the "Mask
 * group" tiles are clipped by "Frame 140", a plain rounded rectangle of the same size and radius, tile-mask-*.svg). Each
 * tile clips its picture to its plain rectangle and a cap on top paints the four corners outside the rounded rectangle
 * in the page colour (a ring of the page colour, box-shadow spread = the radius, clipped by the tile): over the plain
 * page behind the rows that is the same rounded tile, edge pixels included (the cap covers the picture by exactly what
 * the clip would have left out). Drawing the pictures through a rounded clip instead needed a GPU pipeline of its own,
 * compiled the first time Community scrolled in: 110-160 ms frames on a first visit at 2560 x 1440, 153-180 ms on the
 * phone with the CPU slowed 4x (2026-12-06, probe.mjs A/B: gone with the rounding removed, or with these caps). The CSS
 * mask-image the mask groups used before was a further mask layer per tile. The word tiles draw nothing near their
 * corners, so they clip to their rectangle and need no cap.
 */
function Corners({ radius }: { radius: number }) {
	return <span aria-hidden="true" className="pointer-events-none absolute inset-0" style={{ borderRadius: radius, boxShadow: `0 0 0 ${radius}px ${PAGE_BG}` }} />;
}

function TileView({ look, tile }: { look: Look; tile: Tile }) {
	const size: CSSProperties = { width: look.w, height: look.h };
	switch (tile.kind) {
		case "iphone":
			/* the white frame runs past the tile on every side, so its own rounded corners are never seen: a plain clip */
			return (
				<div className="relative shrink-0 overflow-clip" style={size}>
					<div className="absolute overflow-clip bg-white" style={box(tile.frame)}>
						<img src={IPHONE} alt="" aria-hidden="true" decoding="async" className="pointer-events-none absolute max-w-none object-cover" style={box(tile.img)} />
					</div>
					<Corners radius={look.radius} />
				</div>
			);
		case "word":
			return (
				<div className="relative shrink-0 overflow-clip" style={size}>
					<p
						className="lp-squarish absolute m-0 -translate-x-1/2 text-center whitespace-nowrap text-white"
						style={{ left: tile.cx, top: tile.top + look.wordDy, fontSize: look.font, lineHeight: `${look.leading}px` }}
					>
						{tile.word}
					</p>
				</div>
			);
		case "photo":
			/* a "Mask group" tile draws no frame fill under its photo; the others sit in a #172037 frame */
			return (
				<div className={tile.masked ? "relative shrink-0 overflow-clip" : "relative shrink-0 overflow-clip bg-[#172037]"} style={size}>
					<PhotoLayer photo={tile.photo} img={tile.img} />
					<Corners radius={look.radius} />
				</div>
			);
		case "macbook":
			return (
				<div className="relative shrink-0 overflow-clip" style={size}>
					<img src={MACBOOK} alt="" aria-hidden="true" decoding="async" className="pointer-events-none absolute max-w-none object-cover" style={box(tile.img)} />
					<Corners radius={look.radius} />
				</div>
			);
	}
}

/** A photo layer: the image (Figma's adjustment baked in) cover-fitted to Figma's box, and its 18% rgba(24,44,90) fill */
function PhotoLayer({ photo, img }: { photo: Photo; img: Box }) {
	return (
		<div aria-hidden="true" className="pointer-events-none absolute" style={box(img)}>
			<img src={PHOTO[photo]} alt="" decoding="async" className="absolute inset-0 size-full max-w-none object-cover" />
			<div className="absolute inset-0 bg-[rgba(24,44,90,0.18)]" />
		</div>
	);
}

/**
 * The newsletter form. "row" (desktop 1:1004 / tablet 1:1659 "Frame 152"): a 311 x 48.45 pill, 7% white, 13 px corners,
 * the placeholder where Figma sets it (11.6 px in, vertically centred on its 25 px line) and Subscribe 197.55 px in, 8 px
 * down. The field itself is the test site's text box, 171.45 x 25 at (11, 11.73) inside the pill (measured on the site at
 * 1400 and 810, 2026-12-06), so its focus ring sits 11 px inside the pill, as there; Figma draws no field box. "stack" (phone 1:2219): the 225 x 32 field box
 * (5.78 px corners, placeholder centred between its 11 / 9 px sides) over a full-width Subscribe, 15 px apart.
 * Subscribe is Figma's "Form submit (Subscribe)" button. As on the owner's test site (owner pick 2026-11-29, "Enabled,
 * check on press"; newsletter.ts): Subscribe is always enabled, the browser checks the required email field on press
 * (an empty or malformed address gets its own message and nothing is sent), the hidden "company" trap drops bot
 * submits, and a valid press sends the address to the page's subscribe action. The field is named by a visually hidden
 * label (id community-email) and rings itself on keyboard focus.
 */
function SubscribeForm({ variant, onSubscribe }: { variant: "row" | "stack"; onSubscribe: (email: string) => void }) {
	const form = useNewsletter(onSubscribe);
	const inputRef = useRef<HTMLInputElement>(null);
	const { setEmail } = form;
	useLayoutEffect(() => {
		const input = inputRef.current;
		if (performance.now() - draft.at < DRAFT_WINDOW_MS) {
			if (draft.email) setEmail(draft.email);
			if (draft.focused) input?.focus({ preventScroll: true });
		}
		// a layout effect's cleanup runs while the old form is still in the document, so its focus can be read
		return () => {
			draft.email = input?.value ?? "";
			draft.focused = input !== null && document.activeElement === input;
			draft.at = performance.now();
		};
	}, [setEmail]);
	const field = {
		...EMAIL_FIELD,
		ref: inputRef,
		id: FIELD_ID,
		value: form.email,
		onChange: (event: ChangeEvent<HTMLInputElement>) => form.setEmail(event.target.value),
	};
	const extras = (
		<>
			<label htmlFor={FIELD_ID} className="sr-only">
				Email address
			</label>
			<input {...TRAP_FIELD} value={form.trap} onChange={(event) => form.setTrap(event.target.value)} />
		</>
	);
	/* Figma's label box is 75 px wide (Chrome sets "Subscribe" ~74.7 px): the box keeps the label where Figma draws it */
	const button = "[&>span]:min-w-[75px] [&>span]:text-left";
	if (variant === "row") {
		return (
			<form {...NEWSLETTER_FORM} onSubmit={form.onSubmit} className="relative h-[48.4526252746582px] w-[311px] rounded-[13px] bg-[rgba(255,255,255,0.07)]">
				{extras}
				<input {...field} className="cm-input absolute top-[11.7263126373291px] left-[11px] h-[25px] w-[171.45px] p-0 pl-[0.6px] text-left" />
				<LandingButton label="Subscribe" size="sm" arrow={false} type="submit" className={`absolute top-[8px] left-[197.54737854003906px] ${button}`} />
			</form>
		);
	}
	return (
		<form {...NEWSLETTER_FORM} onSubmit={form.onSubmit} className="relative flex w-[225px] flex-col items-start gap-[15px]">
			{extras}
			<input {...field} className="cm-input cm-input-phone h-[32px] w-full rounded-[5.78px] bg-[rgba(255,255,255,0.07)] py-0 pr-[9px] pl-[11px] text-center" />
			<LandingButton label="Subscribe" size="sm" arrow={false} type="submit" className={`w-full ${button}`} />
		</form>
	);
}

/** The field's id, as on the site (one community form per page: only the active layout renders) */
const FIELD_ID = "community-email";

/**
 * The typed address and the field's focus survive a layout switch, as on the site (one fluid form there). The page keys
 * each section by its layout (routes/welcome.tsx), so crossing 600 / 1024 px remounts this form in the same commit: the
 * old form leaves its draft here and the new one takes it back. Only a remount within DRAFT_WINDOW_MS takes it, so
 * leaving the page and coming back later starts empty, as before.
 */
const draft = { email: "", focused: false, at: Number.NEGATIVE_INFINITY };
const DRAFT_WINDOW_MS = 1000;
