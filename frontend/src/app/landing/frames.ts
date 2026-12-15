/**
 * The landing page's geometry - the owner's NEDU-WEBSITE design (Figma YYfzsWLXL9Kd7ZRbTnyJXr, section 1:276 "Landing page",
 * picked 2026-11-28: "Build it into the STAK website"). Three fixed-width frames (below 600 the phone frame, 600-1024 the
 * tablet frame, from 1025 the desktop frame), each scaled to the window by canvasScale: the phone, tablet and laptop sizes
 * fill the window's width as the landing always has; wider than 1400 the desktop frame keeps its designed size, centred
 * (the owner's pick of 2026-12-06, BRIEF N17), and only very large screens grow it evenly.
 */
export type Layout = "desktop" | "tablet" | "phone";

export type SectionKey = "hero" | "problem" | "howItWorks" | "features" | "earlyMomentum" | "faq" | "community" | "footer";

export const SECTION_ORDER: readonly SectionKey[] = ["hero", "problem", "howItWorks", "features", "earlyMomentum", "faq", "community", "footer"];

/**
 * What the Community section's newsletter form took of each Figma frame's height: the form and the gap above it, in
 * whole pixels. The owner, 2026-12-15, on that form: "remove this. we already have down right" (the footer's form is the
 * page's one, in every frame). Without it the section ends as far under its photo rows as Figma ends it under the form
 * (168 px on desktop and tablet, 39 px on the phone). Whole pixels, so that at the frame's own width (scale 1) the
 * footer keeps the sub-pixel place it was drawn at: measured 2026-12-15, it moves up by exactly this much in every FAQ
 * state at 1400 / 810 / 390 and differs only by gradient dither. At scaled widths (laptops below 1400, other phone and
 * tablet widths) the move is a fraction of a pixel off whole, as the footer's place already was there.
 * Figma: rows end at 1104 / 956.88 / 871.65, the form at 1262.07 / 1067.66 / 1027.66.
 */
const COMMUNITY_FORM: Record<Layout, number> = { desktop: 158, tablet: 111, phone: 156 };

/** The Figma frame each layout draws: its width, the page's full height (Figma's, less COMMUNITY_FORM) and its node. */
export const FRAME: Record<Layout, { width: number; height: number; node: string }> = {
	desktop: { width: 1400, height: 9487.453125 - COMMUNITY_FORM.desktop, node: "1:277" },
	tablet: { width: 810, height: 8553.478515625 - COMMUNITY_FORM.tablet, node: "1:1209" },
	phone: { width: 390, height: 9664.9306640625 - COMMUNITY_FORM.phone, node: "1:1775" },
};

/**
 * Each section's height in its Figma frame. The tablet and phone frames draw the big STAK wordmark as a separate band
 * ("Footer Wordmark" 1:1731 / 1:2290) under the footer; here it belongs to the footer section, so those footers are
 * the footer band plus the wordmark band. Community is Figma's 1430 / 1236 / 1067 less COMMUNITY_FORM (1272 / 1125 /
 * 911): the one section drawn shorter than its frame.
 */
export const SECTION_HEIGHT: Record<Layout, Record<SectionKey, number>> = {
	desktop: { hero: 1052, problem: 1263, howItWorks: 1062, features: 1788, earlyMomentum: 990, faq: 1219.45263671875, community: 1430 - COMMUNITY_FORM.desktop, footer: 683 },
	tablet: { hero: 924, problem: 1041, howItWorks: 1218, features: 1185, earlyMomentum: 873, faq: 1236, community: 1236 - COMMUNITY_FORM.tablet, footer: 589.4783935546875 + 251 },
	phone: { hero: 925, problem: 924, howItWorks: 1390, features: 1934, earlyMomentum: 883, faq: 1197, community: 1067 - COMMUNITY_FORM.phone, footer: 1229.9310302734375 + 115 },
};

/** The Figma node of every section in every frame (for the people and tools that compare the page with the design). */
export const SECTION_NODE: Record<Layout, Record<SectionKey, string>> = {
	desktop: { hero: "1:278", problem: "1:402", howItWorks: "1:461", features: "1:667", earlyMomentum: "1:764", faq: "1:898", community: "1:962", footer: "1:1059" },
	tablet: { hero: "1:1210", problem: "1:1257", howItWorks: "1:1275", features: "1:1438", earlyMomentum: "1:1494", faq: "1:1585", community: "1:1608", footer: "1:1664" },
	phone: { hero: "1:1776", problem: "1:1823", howItWorks: "1:1839", features: "1:2003", earlyMomentum: "1:2055", faq: "1:2146", community: "1:2168", footer: "1:2225" },
};

/**
 * Where each section starts in the page, from the heights above (the default page: the FAQ's first answer open). Figma's
 * own place for every section but the footer, which starts COMMUNITY_FORM higher than in its frame.
 */
export const SECTION_TOP: Record<Layout, Record<SectionKey, number>> = (() => {
	const tops = {} as Record<Layout, Record<SectionKey, number>>;
	for (const layout of Object.keys(SECTION_HEIGHT) as Layout[]) {
		let y = 0;
		const row = {} as Record<SectionKey, number>;
		for (const key of SECTION_ORDER) {
			row[key] = y;
			y += SECTION_HEIGHT[layout][key];
		}
		tops[layout] = row;
	}
	return tops;
})();

/** The landing's three frames by window width: the size behaviour of the old landing, unchanged. */
export function layoutFor(width: number): Layout {
	if (width < 600) return "phone";
	if (width <= 1024) return "tablet";
	return "desktop";
}

/**
 * The screen the desktop design is drawn at its own size on, at most (the website's ruling of 2026-10-24: beyond 2560 the
 * page grows evenly, by the smaller of the width and height shares, so it never looks tiny on a 4K / 5K screen).
 */
export const DESIGN_SCREEN = { width: 2560, height: 1440 } as const;

/**
 * Page px per frame px for a window `width` x `height` (the page's scroll container: its clientWidth / clientHeight).
 * Phone and tablet frames, and the desktop frame up to 1400, fill the window's width (width / frame width, as always).
 * The owner's pick of 2026-12-06 (BRIEF N17), verbatim: "Wider than 1400: the design stays at its designed size, centred
 * like your test site, with the glows and the Community photo rows running to the screen edges (no boxes). Very large
 * 4K/5K screens grow evenly so it never looks tiny (your website's rule)." So 1 from 1400 to 2560, then
 * max(1, min(width / 2560, height / 1440)): 3840 x 2160 -> 1.5, 3440 x 1440 -> 1, 5120 x 2880 -> 2, 5120 x 1440 -> 1.
 */
export function canvasScale(width: number, height: number): number {
	const layout = layoutFor(width);
	const frame = FRAME[layout].width;
	if (layout !== "desktop" || width <= frame) return width / frame;
	if (width <= DESIGN_SCREEN.width) return 1;
	return Math.max(1, Math.min(width / DESIGN_SCREEN.width, height / DESIGN_SCREEN.height));
}

/**
 * The width of each side area (frame px): the window's room left and right of the scaled canvas, 0 wherever the frame
 * fills the width (phone, tablet, laptops up to 1400). The page colour fills it, and the pieces that run to the window's
 * edges (glows, the Community photo rows, the footer's line) or fade out in it (Early Momentum's bubbles) read it as
 * the canvas's --lp-side.
 */
export function sideWidth(width: number, height: number): number {
	const layout = layoutFor(width);
	if (layout !== "desktop") return 0;
	return Math.max(0, (width / canvasScale(width, height) - FRAME[layout].width) / 2);
}
