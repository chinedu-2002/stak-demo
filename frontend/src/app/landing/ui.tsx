import { type ButtonHTMLAttributes, type CSSProperties, createContext, type ReactNode, useContext } from "react";
import { FRAME, type Layout, SECTION_HEIGHT, type SectionKey } from "./frames";

/** The landing's shared assets (downloaded from the NEDU-WEBSITE Figma file into /public/images/landing-2026-11/). */
export const LANDING_ASSET = "/images/landing-2026-11";

/** The page background every section paints (Figma #0a1020). */
export const PAGE_BG = "#0a1020";

const SECTION_ID: Record<SectionKey, string> = {
	hero: "home",
	problem: "problem",
	howItWorks: "how-it-works",
	features: "features",
	earlyMomentum: "early-momentum",
	faq: "faq",
	community: "community",
	footer: "footer",
};

/** The id of each section's heading, as on the owner's test site: the section is named by it (aria-labelledby). */
export const HEADING_ID: Record<Exclude<SectionKey, "footer">, string> = {
	hero: "hero-title",
	problem: "problem-title",
	howItWorks: "how-title",
	features: "features-title",
	earlyMomentum: "em-title",
	faq: "faq-title",
	community: "com-title",
};

/**
 * The side areas' width, in frame px each side (frames.ts sideWidth): the window's room left and right of the canvas, 0
 * wherever the frame fills the window (phones, tablets, laptops up to 1400). routes/welcome.tsx provides it with the
 * canvas's --lp-side and data-bleed; a piece that runs to the window's edges and needs it as a number (how many copies a
 * photo row carries) reads it here, CSS reads the variable.
 */
export const SideContext = createContext(0);

export function useSide(): number {
	return useContext(SideContext);
}

/**
 * A section's root: its Figma frame's width and height in the active layout, on the page background, clipping what
 * bleeds past it (Figma frames clip; landing.css .lp-section). Wider than 1400 (the canvas has side areas) it clips only
 * its top and bottom, so the window's side areas show the design's own continuation (glows fading out, the photo rows
 * running on), never a straight edge at the frame's (the owner's pick of 2026-12-06, BRIEF N17). `height="auto"` lets
 * content size it (the FAQ grows as answers open). The page scrolls to a section by its data-section attribute.
 *
 * Its name, as on the owner's test site: `labelledBy` (the id of the section's own heading, HEADING_ID) wins over `label`
 * (kept for the placeholder a failed section leaves). `as="footer"` renders the page's <footer> (contentinfo), unnamed.
 */
export function SectionFrame({
	layout,
	section,
	label,
	labelledBy,
	as: Tag = "section",
	height,
	className,
	style,
	children,
}: {
	layout: Layout;
	section: SectionKey;
	label?: string;
	labelledBy?: string;
	as?: "section" | "footer";
	height?: number | "auto";
	className?: string;
	style?: CSSProperties;
	children?: ReactNode;
}) {
	const h = height ?? SECTION_HEIGHT[layout][section];
	return (
		<Tag
			id={SECTION_ID[section]}
			data-section={section}
			aria-labelledby={Tag === "section" ? labelledBy : undefined}
			aria-label={Tag === "section" && !labelledBy && label ? label : undefined}
			className={`lp-section relative shrink-0${className ? ` ${className}` : ""}`}
			style={{ width: FRAME[layout].width, height: h === "auto" ? undefined : h, background: PAGE_BG, ...style }}
		>
			{children}
		</Tag>
	);
}
/** The md arrow is the lg vector drawn at the md size (Figma's 963c2.svg is the same path, scaled). */
const ARROW = {
	lg: { src: `${LANDING_ASSET}/shared/cta-arrow-lg.svg`, width: 19.006, height: 15.839 },
	md: { src: `${LANDING_ASSET}/shared/cta-arrow-lg.svg`, width: 14.48, height: 12.067 },
	sm: { src: `${LANDING_ASSET}/shared/cta-arrow-sm.svg`, width: 13.775, height: 11.48 },
};

type CtaProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "children"> & {
	label: string;
	/** "lg": 18 px label + the 19 x 15.8 arrow (desktop "Get started ->", "Explore STAK ->", "Join our Community ->");
	 *  "md": the lg button scaled by 13.714 / 18 (the tablet / phone "Explore STAK ->" and "Join our Community ->");
	 *  "sm": 14.453 px label, arrow optional ("Get started" in the nav, the menus and on phone / tablet, "Email Us ->",
	 *  "Subscribe"). */
	size?: "lg" | "md" | "sm";
	arrow?: boolean;
	/** Figma's label box width (Figma rounds a text box up to whole pixels, Chrome sets the text a fraction narrower): the
	 *  label keeps it, left-aligned as in Figma, so the arrow and the button's edges land where Figma draws them. */
	labelWidth?: number;
};

/**
 * Every gradient button of the landing (Figma Frame 261 1:2335 and the Buttons board 1:2556): one look, five states
 * (default, hover, pressed, keyboard focus, disabled / sending) from landing.css. Position it with className / style.
 */
export function LandingButton({ label, size = "lg", arrow = size !== "sm", labelWidth, className, type = "button", ...rest }: CtaProps) {
	const icon = ARROW[size];
	return (
		<button type={type} className={`lp-cta lp-cta-${size}${className ? ` ${className}` : ""}`} {...rest}>
			<span style={labelWidth === undefined ? undefined : { width: labelWidth, textAlign: "left" }}>{label}</span>
			{arrow && <img src={icon.src} alt="" aria-hidden="true" width={icon.width} height={icon.height} style={{ width: icon.width, height: icon.height }} />}
		</button>
	);
}

/** The section label chip at the top of every section, per frame (desktop 1:446; tablet 1:1260 and phone 1:1828 share a size). */
const SECTION_PILL = {
	desktop: { bg: "rgba(23,32,56,0.73)", radius: 10, gap: 12, padY: 6, padX: 10, dot: 12, dotSrc: "pill-dot-12.svg", font: 14, leading: 45 },
	compact: { bg: "rgba(36,43,61,0.79)", radius: 28.196, gap: 6.266, padY: 4.699, padX: 7.832, dot: 9.399, dotSrc: "pill-dot-9.svg", font: 12, leading: 35.245 },
} as const;

/** `labelFont` / `labelLeading` override the layout's label size where a frame draws the chip with another (Community's
 *  tablet / phone chips 1:1611 / 1:2171: the compact chip with the desktop's 14 px label in its 45 px line). */
export function SectionPill({
	layout,
	label,
	labelWidth,
	labelFont,
	labelLeading,
	className,
	style,
}: {
	layout: Layout;
	label: string;
	labelWidth?: number;
	labelFont?: number;
	labelLeading?: number;
	className?: string;
	style?: CSSProperties;
}) {
	const s = SECTION_PILL[layout === "desktop" ? "desktop" : "compact"];
	return (
		<div
			className={`flex shrink-0 items-center${layout === "desktop" ? "" : " justify-center"}${className ? ` ${className}` : ""}`}
			style={{ background: s.bg, borderRadius: s.radius, gap: s.gap, padding: `${s.padY}px ${s.padX}px`, ...style }}
		>
			<img src={`${LANDING_ASSET}/shared/${s.dotSrc}`} alt="" aria-hidden="true" className="block shrink-0" style={{ width: s.dot, height: s.dot }} />
			<p
				className="lp-sora lp-trim m-0 shrink-0 text-center font-light whitespace-nowrap text-white"
				style={{ fontSize: labelFont ?? s.font, lineHeight: `${labelLeading ?? s.leading}px`, width: labelWidth }}
			>
				{label}
			</p>
		</div>
	);
}

/**
 * The hero's "Get early access ->" pill (1:2686 and its states): a button that opens sign-up. The desktop values are the
 * Buttons board's and the hero's 1:328; "compact" is the tablet / phone pill, confirmed against 1:1214 / 1:1780
 * (145.93 x 18.8). `textW` is Figma's label box (115 / 98: Figma rounds the auto width up to whole pixels, Chrome sets the
 * text 114.25 / 97.9 wide), so the pill is Figma's width and its dot and arrow sit where Figma draws them.
 */
const EARLY_PILL = {
	desktop: { radius: 36, gap: 8, padY: 6, padX: 10, dot: 12, dotSrc: "pill-dot-12.svg", font: 14, leading: 45, textW: 115, arrowW: 13.199, arrowH: 10.999 },
	compact: { radius: 28.196, gap: 6.266, padY: 4.699, padX: 7.832, dot: 9.399, dotSrc: "pill-dot-9.svg", font: 12, leading: 35.245, textW: 98, arrowW: 10.338, arrowH: 8.615 },
} as const;

export function EarlyAccessPill({ layout, onClick, className, style }: { layout: Layout; onClick: () => void; className?: string; style?: CSSProperties }) {
	const s = EARLY_PILL[layout === "desktop" ? "desktop" : "compact"];
	return (
		<button
			type="button"
			onClick={onClick}
			className={`lp-pill${className ? ` ${className}` : ""}`}
			style={{ borderRadius: s.radius, gap: s.gap, padding: `${s.padY}px ${s.padX}px`, ...style }}
		>
			<img src={`${LANDING_ASSET}/shared/${s.dotSrc}`} alt="" aria-hidden="true" style={{ width: s.dot, height: s.dot }} />
			<span className="lp-sora lp-trim block shrink-0 text-center font-light" style={{ fontSize: s.font, lineHeight: `${s.leading}px`, width: s.textW }}>
				Get early access
			</span>
			<img src={`${LANDING_ASSET}/shared/pill-arrow.svg`} alt="" aria-hidden="true" style={{ width: s.arrowW, height: s.arrowH }} />
		</button>
	);
}

/**
 * A Figma glow (an ellipse with a layer blur, exported as an SVG that carries its own blur): `box` is the ellipse's frame
 * in its section, `inset` the export's bleed as Figma gives it (e.g. "-179.01% -108.2%"). Decorative, never hit-tested.
 */
export function Glow({ src, box, inset, flipY, className }: { src: string; box: { left: number | string; top: number; width: number; height: number }; inset: string; flipY?: boolean; className?: string }) {
	return (
		<div
			aria-hidden="true"
			className={`pointer-events-none absolute${className ? ` ${className}` : ""}`}
			style={{ left: box.left, top: box.top, width: box.width, height: box.height, transform: flipY ? "scaleY(-1)" : undefined }}
		>
			<div className="absolute" style={{ inset }}>
				<img src={src} alt="" className="block size-full max-w-none" />
			</div>
		</div>
	);
}
