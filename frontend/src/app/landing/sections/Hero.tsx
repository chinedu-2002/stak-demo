import type { CSSProperties } from "react";
import type { Layout } from "../frames";
import { type HeroCoin, heroCoinStyle, heroRise, useHeroEntrance } from "../motion";
import { SM_LABEL } from "../Nav";
import type { LandingActions, SectionProps } from "../types";
import { EarlyAccessPill, Glow, HEADING_ID, LANDING_ASSET, LandingButton, SectionFrame } from "../ui";
import "./Hero.css";

/**
 * Home: desktop 1:278, tablet 1:1210, phone 1:1776. Their nav bar ("Frame 1618869054" 1:336) and taskbars ("Tablet
 * taskbar" 1:1256, "mobile taskbar" 1:1822, with the menus of the boards 1:2408 / 1:2352) are the page's header, drawn by
 * ../Nav.tsx outside the scaled canvas at the same place, so it stays at the top of the window as the page scrolls (the
 * owner's test site's header). Not drawn: the desktop's hidden "Gradient 3" 1:279 and "Frame 109" 1:319, and
 * "phone_transparent 1" 1:335 (x 1902, outside the frame).
 *
 * The entrance is the test site's (MOTION.md section 3, motion.ts useHeroEntrance): the pill, the heading, the paragraph
 * and "Get started" rise in once the fonts are ready; the scene plays once its pictures are decoded and a quarter of it is
 * in view - the bloom flashes, the light beam fades in, the six coins rise out of the box. Once per page load; with
 * reduced motion nothing moves and the hero is Figma's frame.
 */
const H = `${LANDING_ASSET}/hero`;

type SceneProps = ReturnType<typeof useHeroEntrance>["sceneProps"];
type FrameProps = { actions: LandingActions; scene: SceneProps };

export function Hero({ layout, actions }: SectionProps) {
	const hero = useHeroEntrance();
	const Frame = layout === "desktop" ? Desktop : layout === "tablet" ? Tablet : Phone;
	/* The scene plays only while the entrance is on (lp-hero-anim). Once reduced motion has ended it, data-playing stays
	   off, so turning reduced motion off again does not replay the scene: one-shot, as on the site (MOTION.md 2). */
	const scene: SceneProps = hero.className ? hero.sceneProps : { ...hero.sceneProps, "data-playing": undefined };
	return (
		<SectionFrame layout={layout} section="hero" labelledBy={HEADING_ID.hero} className={hero.className || undefined}>
			<Frame actions={actions} scene={scene} />
		</SectionFrame>
	);
}

/* The glows paint over the box and the button (Figma draws them last). */
function Desktop({ actions, scene }: FrameProps) {
	return (
		<>
			<div className="absolute top-[110px] left-1/2 flex w-[926px] -translate-x-1/2 flex-col items-center gap-[30px]">
				<EarlyAccessPill layout="desktop" onClick={actions.signup} {...heroRise("pill")} />
				<div className="flex w-full flex-col items-center gap-[20px] text-center leading-[0] text-white [word-break:break-word]">
					<h1 id={HEADING_ID.hero} {...heroRise("title", "lp-squarish m-0 w-max shrink-0 text-[50px] whitespace-nowrap")}>
						<span className="block leading-[45px]">The Stock Market</span>
						<span className="block leading-[45px]">Finally Speaks Your Language.</span>
					</h1>
					<div {...heroRise("body", "lp-sora shrink-0 text-[20px] font-light whitespace-nowrap")}>
						<p className="m-0 leading-[25px]">STAK matches you with stocks you’ll actually understand, through swipes, smart insights</p>
						<p className="m-0 leading-[25px]">and zero pressure. Before you buy anything, STAK it.</p>
					</div>
				</div>
			</div>
			<Scene layout="desktop" props={scene} />
			<LandingButton label="Get started" onClick={actions.signup} {...heroRise("cta", "absolute top-[895px] left-[calc(50%-0.43px)] -translate-x-1/2")} />
			<Glows e108={{ left: 18, top: 193 }} e109={{ left: 879, top: 589 }} />
		</>
	);
}

function Tablet({ actions, scene }: FrameProps) {
	return (
		<>
			<Glows e108={{ left: -80, top: 206 }} e109={{ left: 531, top: 301 }} />
			<div className="absolute top-[110px] left-1/2 flex w-[587px] -translate-x-1/2 flex-col items-center gap-[30px]">
				<EarlyAccessPill layout="tablet" onClick={actions.signup} {...heroRise("pill")} />
				<div className="flex w-full flex-col items-center gap-[15px] text-center leading-[0] [word-break:break-word]">
					<h1 id={HEADING_ID.hero} {...heroRise("title", "lp-squarish m-0 w-max shrink-0 text-[32px] whitespace-nowrap text-white")}>
						<span className="block leading-[37px]">The Stock Market</span>
						<span className="block leading-[37px]">Finally Speaks Your Language.</span>
					</h1>
					<div {...heroRise("body", "lp-sora shrink-0 text-[16px] font-light whitespace-nowrap text-[rgba(255,255,255,0.8)]")}>
						<p className="m-0 leading-[25px]">STAK matches you with stocks you’ll actually understand, through swipes,</p>
						<p className="m-0 leading-[25px]">smart insights and zero pressure. Before you buy anything, STAK it.</p>
					</div>
				</div>
			</div>
			<Scene layout="tablet" props={scene} />
			<LandingButton
				label="Get started"
				size="sm"
				onClick={actions.signup}
				labelWidth={SM_LABEL}
				{...heroRise("cta", "absolute bottom-[39.55px] left-[calc(50%+0.45px)] -translate-x-1/2")}
			/>
		</>
	);
}

function Phone({ actions, scene }: FrameProps) {
	return (
		<>
			<Glows e108={{ left: -216, top: 180 }} e109={{ left: 191, top: 441 }} />
			<div className="absolute top-[110px] left-[calc(50%+0.5px)] flex w-[315px] -translate-x-1/2 flex-col items-center gap-[30px]">
				<EarlyAccessPill layout="phone" onClick={actions.signup} {...heroRise("pill")} />
				<div className="flex w-full flex-col items-center gap-[15px] text-center leading-[0] whitespace-nowrap [word-break:break-word]">
					{/* Figma's second line ends in a space, which it centres with the line (so does white-space: pre) */}
					<h1 id={HEADING_ID.hero} {...heroRise("title", "lp-squarish m-0 w-max shrink-0 text-[30px] text-white")}>
						<span className="block leading-[35px] whitespace-pre">The Stock Market</span>
						<span className="block leading-[35px] whitespace-pre">{"Finally Speaks "}</span>
						<span className="block leading-[35px] whitespace-pre">Your Language.</span>
					</h1>
					<div {...heroRise("body", "lp-sora shrink-0 text-[16px] font-light text-[rgba(255,255,255,0.8)]")}>
						<p className="m-0 leading-[25px]">STAK matches you with stocks you’ll</p>
						<p className="m-0 leading-[25px]">actually understand, through swipes,</p>
						<p className="m-0 leading-[25px]">smart insights and zero pressure.</p>
						<p className="m-0 leading-[25px]">Before you buy anything, STAK it.</p>
					</div>
				</div>
			</div>
			<Scene layout="phone" props={scene} />
			<LandingButton
				label="Get started"
				size="sm"
				onClick={actions.signup}
				labelWidth={SM_LABEL}
				{...heroRise("cta", "absolute bottom-[63.55px] left-[calc(50%+0.45px)] -translate-x-1/2")}
			/>
		</>
	);
}

/**
 * The two glows: Ellipse 108 (470 x 231, #9bcbf3 at 20 %, layer blur) and Ellipse 109 (359 x 217, #9365d3 at 25 %), as
 * Figma exports them. Ellipse 109's export is byte for byte the Problem section's glow-359x217.svg, so it is reused.
 * Desktop draws them last (over the box and the button), tablet and phone first (under everything).
 */
function Glows({ e108, e109 }: { e108: { left: number; top: number }; e109: { left: number; top: number } }) {
	return (
		<>
			<Glow src={`${H}/glow-470x231.svg`} box={{ ...e108, width: 470, height: 231 }} inset="-199.08% -97.85%" />
			<Glow src={`${LANDING_ASSET}/problem/glow-359x217.svg`} box={{ ...e109, width: 359, height: 217 }} inset="-179.01% -108.2%" />
		</>
	);
}

/* ───────────────────────────── The box scene ───────────────────────────── */

type Box = { left: number; top: number; width: number; height: number };

/** "Frame 1618869053" 1:364 (desktop), 1:1221 (tablet: the same group, the same size), 1:1787 (phone: scaled 0.77154) */
const SCENE_NODE: Record<Layout, Box> = {
	desktop: { left: 542, top: 386.765625, width: 316.4313049316406, height: 428 },
	tablet: { left: 247, top: 357.765625, width: 316.4313049316406, height: 428 },
	phone: { left: 73, top: 442.78125, width: 244.13912963867188, height: 330.21875 },
};

/** The tablet's scene is the desktop's (its export matches the desktop's to 8 levels in a few sparkle pixels, and it sits
 *  on the same pixel phase), so it draws the desktop's layers */
type LayerSet = "desktop" | "phone";
type LayerName = "box" | "light" | "faces" | HeroCoin;

/**
 * The scene's layers, in the scene node's coordinates. Each is a 2x RGBA picture on one shared 2x grid whose origin is a
 * whole page pixel (desktop and tablet -14, -87.765625 from the node's corner: page 528, 299 / 233, 270; phone -11,
 * -67.78125: page 62, 375), cut on whole pixels of it, so Chrome (which draws a picture on whole pixels) puts every layer
 * exactly where its pixels were made for. Figma's export of the scene starts at the node's corner minus Vector 68's and
 * Frame 113's blur spill (desktop -13.7383, -87.5688; phone -10.6006, -67.5629), a fraction of a pixel off that grid: the
 * layers were resampled onto it (Catmull-Rom), so the scene sits at Figma's place to the sub-pixel (the old flattened
 * picture was drawn up to 0.4 px up-left of it).
 * Rebuilt from Figma's own layers (download_assets of 1:364 / 1:1787, 2026-12-05; Figma's exports come back flattened
 * over the page colour #0a1020, so the alpha is taken from Figma's vectors and raw images):
 * - box: "Group 1000002777" without "5 amazon 1": Figma's export pixels where the box shows alone (below the beam), its
 *   flat vectors (Vector 57-66, 62, 63) where the beam lies over it. Opaque where the vectors are; Vector 68's glow keeps
 *   the least alpha that rebuilds it over the page colour.
 * - light: "Vector 7" + "Frame 115" (the beam, its blurred copy Frame 113 and the colour-dodge sparkles, at 40 %), as the
 *   least-alpha layer that turns the box (with amazon at rest) into Figma's export, so the beam needs no blend mode.
 * - coins: Figma's raw coin images in their object-cover boxes (google turned -49.53 deg), Figma's export pixels where a
 *   coin is opaque. Amazon sits under the light (in Figma it is inside the box group, under the beam); the other five
 *   paint in Figma's order (google, shopify, twitch, nvidia, apple).
 * - faces: Figma's export inside the box's two front walls (Vector 61 + 60, with the front flaps' parts over them): drawn
 *   over the coins, so a coin rising from inside the box comes up from behind its front. At rest no coin reaches the
 *   walls (apple's lowest point is 3 px above the rim; amazon's lower half is under the front flap in Figma too), so the
 *   faces cover only the box's own pixels.
 * The stack of these pictures over #0a1020 rebuilds Figma's 2x scene export (at the same sub-pixel place) to a mean
 * difference of 0.2 levels (desktop 0.19, phone 0.22; at 1x 0.12 / 0.14).
 * They stay PNG: lossless WebP copies (scene-*.webp beside them, pixel-equal when decoded exactly) halve the weight, but
 * Chrome's WebP decoder premultiplies the alpha with its own rounding, which put the scene 0.07-0.08 levels further from
 * Figma in every layout (2026-12-06 check); the least-alpha layers are tuned to the PNG path.
 */
const LAYER: Record<LayerSet, Record<LayerName, Box>> = {
	desktop: {
		box: { left: -5, top: 143.234375, width: 335, height: 317 },
		amazon: { left: 185, top: 215.234375, width: 45, height: 45 },
		light: { left: 2, top: -76.765625, width: 309, height: 304 },
		google: { left: 163, top: 113.234375, width: 80, height: 80 },
		shopify: { left: 155, top: 172.234375, width: 45, height: 45 },
		twitch: { left: 134, top: 43.234375, width: 65, height: 65 },
		nvidia: { left: 75, top: 110.234375, width: 79, height: 79 },
		apple: { left: 96, top: 190.234375, width: 50, height: 51 },
		faces: { left: 41, top: 214.234375, width: 241, height: 192 },
	},
	phone: {
		box: { left: -4, top: 109.21875, width: 259, height: 246 },
		amazon: { left: 142, top: 165.21875, width: 36, height: 36 },
		light: { left: 1, top: -59.78125, width: 239, height: 235 },
		google: { left: 125, top: 87.21875, width: 63, height: 62 },
		shopify: { left: 119, top: 132.21875, width: 36, height: 36 },
		twitch: { left: 103, top: 33.21875, width: 51, height: 50 },
		nvidia: { left: 58, top: 85.21875, width: 61, height: 61 },
		apple: { left: 74, top: 146.21875, width: 39, height: 40 },
		faces: { left: 31, top: 165.21875, width: 186, height: 149 },
	},
};

/** Each coin's Figma box (google: "Group 1000002782" 1:386 holding the turned image): the element that rises, by the
 *  site's % of its own height (heroCoinStyle). Corners on Chrome's 1/64 px layout unit (within 0.008 px of Figma), so
 *  the box plus its picture's offset is exactly the picture's whole-pixel place, also while the box is composited. */
const COIN: Record<LayerSet, Record<HeroCoin, { left: number; top: number; size: number }>> = {
	desktop: {
		google: { left: 136.15625, top: 87.390625, size: 135.231 },
		shopify: { left: 149.265625, top: 167.171875, size: 56.5915 },
		twitch: { left: 126.265625, top: 34.625, size: 80.9506 },
		nvidia: { left: 65.21875, top: 101.5, size: 98.6946 },
		apple: { left: 89.5625, top: 185.078125, size: 62.7704 },
		amazon: { left: 179.109375, top: 208.96875, size: 56.4139 },
	},
	phone: {
		google: { left: 105.046875, top: 67.421875, size: 104.336 },
		shopify: { left: 115.15625, top: 128.984375, size: 43.6625 },
		twitch: { left: 97.421875, top: 26.703125, size: 62.4566 },
		nvidia: { left: 50.3125, top: 78.3125, size: 76.1467 },
		apple: { left: 69.09375, top: 142.796875, size: 48.4298 },
		amazon: { left: 138.1875, top: 161.21875, size: 43.5255 },
	},
};

/** The test site's bloom (its own picture, 641 x 656: Figma has no such layer) at the site's place, 8.7734 % / -7.6816 % /
 *  84.4048 % of the scene. It flashes with the beam and comes to rest invisible (Hero.css), so the rest is Figma's frame. */
const BLOOM: Record<LayerSet, Box> = {
	desktop: { left: 27.7618, top: -32.8772, width: 267.0832, height: 273.3332 },
	phone: { left: 21.4193, top: -25.3661, width: 206.0651, height: 210.8873 },
};

/** The site's alt for its box picture (PARITY alt-hero-box); every other layer is decorative */
const BOX_ALT = "An open blue box with glass coins rising out of it, each showing a company logo: NVIDIA, Google, Apple, Shopify, Amazon and Twitch.";

const FRONT_COINS: HeroCoin[] = ["google", "shopify", "twitch", "nvidia", "apple"];

function px(b: Box): CSSProperties {
	return { left: b.left, top: b.top, width: b.width, height: b.height };
}

function Scene({ layout, props }: { layout: Layout; props: SceneProps }) {
	const set: LayerSet = layout === "phone" ? "phone" : "desktop";
	const L = LAYER[set];
	const src = (name: LayerName) => `${H}/scene-${set}-${name}@2x.png`;
	return (
		<div {...props} className="pointer-events-none absolute" style={px(SCENE_NODE[layout])}>
			<img src={`${H}/scene-bloom.png`} alt="" aria-hidden="true" decoding="async" className="lp-hero-bloom hero-bloom absolute block max-w-none" style={px(BLOOM[set])} />
			<img src={src("box")} alt={BOX_ALT} decoding="async" fetchPriority="high" className="absolute block max-w-none select-none" style={px(L.box)} />
			<Coin set={set} name="amazon" />
			<img src={src("light")} alt="" aria-hidden="true" decoding="async" className="lp-hero-light absolute block max-w-none" style={px(L.light)} />
			{FRONT_COINS.map((name) => (
				<Coin key={name} set={set} name={name} />
			))}
			<img src={src("faces")} alt="" aria-hidden="true" decoding="async" className="absolute block max-w-none" style={px(L.faces)} />
		</div>
	);
}

/** A coin: its Figma box rises (lp-hero-coin), holding its picture at the picture's own place on the scene's grid */
function Coin({ set, name }: { set: LayerSet; name: HeroCoin }) {
	const c = COIN[set][name];
	const l = LAYER[set][name];
	return (
		<div aria-hidden="true" className="lp-hero-coin absolute" style={{ left: c.left, top: c.top, width: c.size, height: c.size, ...heroCoinStyle(name) }}>
			<img
				src={`${H}/scene-${set}-${name}@2x.png`}
				alt=""
				decoding="async"
				className="absolute block max-w-none"
				style={{ left: l.left - c.left, top: l.top - c.top, width: l.width, height: l.height }}
			/>
		</div>
	);
}
