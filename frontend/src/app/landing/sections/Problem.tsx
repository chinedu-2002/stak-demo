import { Reveal, RevealLine } from "../motion";
import type { SectionProps } from "../types";
import { Glow, HEADING_ID, LANDING_ASSET, LandingButton, SectionFrame, SectionPill } from "../ui";

/**
 * "The Problem": desktop 1:402, tablet 1:1257, phone 1:1823. The Home screen mockup is one image (Figma's
 * "Frame 1618869122 1", 850 x 1712, drawn at 328 x 661 / 172 x 347), so it stays sharp; its bottom melts into the page
 * under Figma's gradient veil.
 *
 * As on the owner's test site (MOTION.md 4 / 12, PARITY.md "The Problem"): the pill, the paragraph and "Get started" rise
 * in 16 px, the heading's lines slide up out of their clips (2 lines; the phone's 4), the mockup rises 40 px; the
 * section is named by its heading; the phone picture carries the site's description (the veil stays decorative); on the
 * phone "Get started" comes after the copy in the reading order (it overlaps nothing, so the paint is unchanged).
 */
const P = `${LANDING_ASSET}/problem`;
const PHONE_IMG = `${P}/phone.png`;
/** The test site's alt for its Home screen picture, character for character (parity/audit-result.json, alt-problem-phone) */
const PHONE_ALT = "STAK Home screen: a Good Morning greeting, a Market Mood gauge reading high volatility, and a stack of plain-English news cards.";
/**
 * The glows (Figma's blurred ellipses, "Ellipse 109"): the exported SVGs (problem/*.svg, kept) rasterised 1:1 by hidden
 * Chrome on a transparent page (2026-12-06). Drawn as SVG, their 194 px blur was re-rendered on the first frame after a
 * scroll jump (117 + 117 ms of frame gaps, measured) and held the reveals ~0.3 s behind the site's; the PNGs paint the
 * same pixels. The tablet's first glow, problem/glow-t-359x148.svg, the same way (2026-12-06; pixel for pixel the How It
 * Works rasterisation of that ellipse, now kept in this section's own folder).
 */
const GLOW = {
	big: `${P}/glow-359x217.png`,
	phone: `${P}/glow-p-359x115.png`,
	tablet: `${P}/glow-t-359x148.png`,
};
/** Figma's layer blur values as given: measured 2026-11-28, half these values renders the same within 0.1 (the gradient is already soft) */
const VEIL_BLUR = { wide: 12.798, phone: 8.453 };
const VEIL = "linear-gradient(to top, #0a1020 30.374%, rgba(10,16,32,0) 96.262%)";

export function Problem({ layout, actions }: SectionProps) {
	return (
		<SectionFrame layout={layout} section="problem" labelledBy={HEADING_ID.problem}>
			{layout === "desktop" ? <Desktop onSignup={actions.signup} /> : layout === "tablet" ? <Tablet onSignup={actions.signup} /> : <Phone onSignup={actions.signup} />}
		</SectionFrame>
	);
}

function Desktop({ onSignup }: { onSignup: () => void }) {
	return (
		<>
			<div className="absolute top-[70px] left-1/2 flex w-[926px] -translate-x-1/2 flex-col items-center">
				<div className="flex w-full flex-col items-center gap-[77px]">
					<Reveal kind="up" className="flex shrink-0">
						<SectionPill layout="desktop" label="The Problem" />
					</Reveal>
					<div className="flex w-full flex-col items-center gap-[20px] text-center leading-[0] text-white [word-break:break-word]">
						<Reveal kind="lines" as="h2" id={HEADING_ID.problem} className="lp-squarish m-0 w-[min-content] min-w-full shrink-0 text-[40px]">
							<RevealLine className="block leading-[45px]">The Market Isn’t Hard.</RevealLine>
							<RevealLine className="block leading-[45px]">It’s Just Been Made That Way.</RevealLine>
						</Reveal>
						<Reveal kind="up" className="lp-sora w-[720px] shrink-0 text-[20px] font-light">
							<p className="m-0 leading-[25px]">You’ve heard the advice: invest early, invest often.</p>
							<p className="m-0 leading-[25px]">But nobody tells you how. Here’s how.</p>
						</Reveal>
					</div>
				</div>
			</div>
			<Reveal kind="rise" className="absolute top-[311px] left-[calc(50%-0.02px)] h-[767px] w-[1237.95px] -translate-x-1/2">
				<img
					src={PHONE_IMG}
					alt={PHONE_ALT}
					decoding="async"
					className="absolute top-[93.58px] left-1/2 h-[660.721px] w-[328.045px] max-w-none -translate-x-1/2 object-cover"
				/>
				<div aria-hidden="true" className="absolute bottom-[-19px] left-[-84px] h-[214px] w-[1400px]" style={{ backgroundImage: VEIL, filter: `blur(${VEIL_BLUR.wide}px)` }} />
			</Reveal>
			<Reveal kind="up" className="absolute top-[1130px] left-[calc(50%-0.43px)] flex -translate-x-1/2">
				<LandingButton label="Get started" onClick={onSignup} />
			</Reveal>
			<Glow src={GLOW.big} box={{ left: 469, top: 539, width: 359, height: 217 }} inset="-179.01% -108.2%" />
		</>
	);
}

function Tablet({ onSignup }: { onSignup: () => void }) {
	return (
		<>
			<Glow src={GLOW.tablet} box={{ left: 231, top: 201, width: 359, height: 148 }} inset="-262.47% -108.2%" />
			<div className="absolute top-[110px] left-1/2 flex -translate-x-1/2 flex-col items-center gap-[60px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="tablet" label="The Problem" labelWidth={80} />
				</Reveal>
				<div className="flex w-full flex-col items-center gap-[15px] text-center leading-[0] [word-break:break-word]">
					<Reveal kind="lines" as="h2" id={HEADING_ID.problem} className="lp-squarish m-0 w-[min-content] min-w-full shrink-0 text-[32px] text-white">
						<RevealLine className="block leading-[45px]">The Market Isn’t Hard.</RevealLine>
						<RevealLine className="block leading-[45px]">It’s Just Been Made That Way.</RevealLine>
					</Reveal>
					<Reveal kind="up" className="lp-sora w-[601px] shrink-0 text-[16px] font-light text-[rgba(255,255,255,0.8)]">
						<p className="m-0 leading-[25px]">You’ve heard the advice: invest early, invest often.</p>
						<p className="m-0 leading-[25px]">But nobody tells you how. Here’s how.</p>
					</Reveal>
				</div>
			</div>
			<Glow src={GLOW.big} box={{ left: "calc(50% + 0.5px - 179.5px)", top: 512, width: 359, height: 217 }} inset="-179.01% -108.2%" />
			<Reveal kind="rise" className="absolute top-[calc(50%+121.5px)] left-[calc(50%+0.5px)] h-[598px] w-[611px] -translate-x-1/2 -translate-y-1/2 overflow-clip">
				<div className="absolute top-[calc(50%-10px)] left-[calc(50%+0.5px)] h-[746px] w-[1238px] -translate-x-1/2 -translate-y-1/2">
					<img
						src={PHONE_IMG}
						alt={PHONE_ALT}
						decoding="async"
						className="absolute top-[132.09px] left-[calc(50%+1.46px)] h-[660.721px] w-[328.045px] max-w-none -translate-x-1/2 object-cover"
					/>
					<div aria-hidden="true" className="absolute bottom-[31px] left-[-84px] h-[214px] w-[1400px]" style={{ backgroundImage: VEIL, filter: `blur(${VEIL_BLUR.wide}px)` }} />
				</div>
			</Reveal>
			<Reveal kind="up" className="absolute bottom-[44.55px] left-[calc(50%+0.45px)] flex -translate-x-1/2">
				<LandingButton label="Get started" size="sm" onClick={onSignup} />
			</Reveal>
		</>
	);
}

function Phone({ onSignup }: { onSignup: () => void }) {
	return (
		<>
			<div className="absolute top-[70px] left-[calc(50%+0.5px)] flex -translate-x-1/2 flex-col items-center gap-[60px]">
				<Reveal kind="up" className="flex shrink-0">
					<SectionPill layout="phone" label="The Problem" />
				</Reveal>
				<div className="flex w-full flex-col items-center gap-[15px] text-center leading-[0] text-white [word-break:break-word]">
					<Reveal kind="lines" as="h2" id={HEADING_ID.problem} className="lp-squarish m-0 shrink-0 text-[30px] whitespace-nowrap">
						<RevealLine className="block leading-[35px] whitespace-pre">{"The Market Isn’t "}</RevealLine>
						<RevealLine className="block leading-[35px] whitespace-pre">{"Hard. "}</RevealLine>
						<RevealLine className="block leading-[35px] whitespace-pre">{"It’s Just Been "}</RevealLine>
						<RevealLine className="block leading-[35px] whitespace-pre">Made That Way.</RevealLine>
					</Reveal>
					<Reveal kind="up" className="lp-sora w-[308px] shrink-0 text-[16px] font-light">
						<p className="m-0 leading-[25px]">You’ve heard the advice: invest early, invest often.</p>
						<p className="m-0 leading-[25px]">But nobody tells you how.</p>
						<p className="m-0 leading-[25px]">Here’s how.</p>
					</Reveal>
				</div>
			</div>
			<Glow src={GLOW.phone} box={{ left: "calc(50% + 0.5px - 179.5px)", top: 267, width: 359, height: 115 }} inset="-337.79% -108.2%" flipY />
			<Reveal kind="rise" className="absolute top-[calc(50%+128.5px)] left-[calc(50%-0.21px)] h-[395px] w-[403.587px] -translate-x-1/2 -translate-y-1/2 overflow-clip">
				<div className="absolute top-[calc(50%-6.61px)] left-[calc(50%+0.33px)] h-[492.759px] w-[817.742px] -translate-x-1/2 -translate-y-1/2">
					<img
						src={PHONE_IMG}
						alt={PHONE_ALT}
						decoding="async"
						className="absolute top-[94.56px] left-[calc(50%-0.22px)] h-[346.816px] w-[172.192px] max-w-none -translate-x-1/2 object-cover"
					/>
					<div aria-hidden="true" className="absolute bottom-[20.27px] left-[204.75px] h-[142px] w-[410px]" style={{ backgroundImage: VEIL, filter: `blur(${VEIL_BLUR.phone}px)` }} />
				</div>
			</Reveal>
			{/* after the copy in the reading order (site); Figma paints it first, but it overlaps nothing */}
			<Reveal kind="up" className="absolute bottom-[51.55px] left-[138.63px] flex">
				<LandingButton label="Get started" size="sm" onClick={onSignup} />
			</Reveal>
		</>
	);
}
