import { type ChangeEvent, Fragment, type MouseEvent, type ReactNode } from "react";
import type { Layout, SectionKey } from "../frames";
import { isPlainClick } from "../Nav";
import { EMAIL_FIELD, NEWSLETTER_FORM, TRAP_FIELD, useNewsletter } from "../newsletter";
import type { SectionProps } from "../types";
import { LANDING_ASSET, LandingButton, SectionFrame } from "../ui";
import "./Footer.css";

/**
 * Footer: desktop 1:1059 (1400 x 683: "Frame 99" 1:1060 above, the STAK wordmark band "Frame 162" 1:1165 below), tablet
 * 1:1664 (810 x 589.48) + "Footer Wordmark" 1:1731 (810 x 251) under it, phone 1:2225 (390 x 1229.93) + 1:2290 (390 x 115).
 * One section holds the footer and its band. Not drawn, as in Figma: the hidden "Gradient 3" groups and
 * "phone_transparent 1" rectangles.
 *
 * Assets: the logo is the hero's (hero/nav-logo-*.svg: the same vectors Figma returns here, drawn at the same size). The
 * store badges are Figma's SVG exports of 1:1123 / 1:1132 - their "GET IT ON" (Product Sans), "Download on the" and
 * "App Store" (SF Compact) come outlined, as the site has neither font. The wordmark is Figma's SVG export of each
 * frame's text node (1:1207 / 1:1773 / 1:2332): its fill is a vertical gradient from white to rgba(10,16,32,0.02), which
 * Figma and SVG blend un-premultiplied and a CSS text gradient would not; each export starts at the glyphs' top-left,
 * placed where Figma puts them (from the export's own frame offset).
 *
 * As on the owner's test site (PARITY.md "Footer"; nothing moves here): the page's <footer> (contentinfo, unnamed); the
 * three titles are h2 (same look), the two link lists' navs named by theirs; Home / How it works / Features are links to
 * #home / #how-it-works / #features that scroll the page on a plain click; the text links turn #bee9f5 on hover and take
 * the site's focus rings, as do the store badges; the newsletter form is the site's (newsletter.ts): Subscribe always
 * enabled, the browser's email check on press, the hidden trap, a visually hidden label, the field ringed on focus.
 */
const FT = `${LANDING_ASSET}/footer`;
const LOGO_MARK = `${LANDING_ASSET}/hero/nav-logo-mark.svg`;
const LOGO_WORD = `${LANDING_ASSET}/hero/nav-logo-word.svg`;

/** Figma's line breaks of the blurb in each frame (363 / 686 / 310 px boxes) */
const BLURB: Record<Layout, readonly string[]> = {
	desktop: [
		"Everyone says invest early. Nobody shows you how.",
		"Other platforms throw charts and jargon at you",
		"until you feel lost. STAK gives you a risk-free place",
		"to practice and learn as you go.",
	],
	tablet: [
		"Everyone says invest early. Nobody shows you how. Other platforms throw charts and jargon at",
		"you until you feel lost. STAK gives you a risk-free place to practice and learn as you go.",
	],
	phone: [
		"Everyone says invest early. Nobody shows",
		"you how. Other platforms throw charts and",
		"jargon at you until you feel lost. STAK gives",
		"you a risk-free place to practice and learn as",
		"you go.",
	],
};

/** "Useful Links": the first three scroll the page (their hash is the section's id); Terms and Privacy have no destination yet */
const USEFUL: readonly { label: string; to?: SectionKey; hash?: string }[] = [
	{ label: "Home", to: "hero", hash: "#home" },
	{ label: "How it works", to: "howItWorks", hash: "#how-it-works" },
	{ label: "Features", to: "features", hash: "#features" },
	{ label: "Terms of service" },
	{ label: "Privacy policy" },
];
const SOCIAL: readonly string[] = ["Facebook", "Instagram", "X", "TikTok", "Discord"];

/**
 * Sora on a 25 px line: Chrome puts the baseline at floor(half-leading) + round(ascent), Figma at the exact half-leading
 * + ascent (Sora: ascent 0.97, descent 0.29 em). Measured 2026-11-28, the 18 px titles sat 1 px above Figma's and the
 * 14 px lines a pixel above wherever Figma's baseline falls past a half pixel; these nudges (Figma's offset less Chrome's:
 * 18.62 - 18, 17.26 - 17) put the baseline back on Figma's. 16 px lines differ by 0.06 px and are left as they are.
 */
const NUDGE_18 = 0.62;
const NUDGE_14 = 0.26;

/**
 * The link columns: desktop 1:1139 / 1:1147 (title Sora Regular 18, 49 to the list, 18 between links); tablet / phone
 * 1:1704 / 1:2263 (title Sora SemiBold 16, 30 to the list, 14 between links, and "Home" set at 14 px - Figma's own size).
 */
const COLUMN = {
	desktop: { title: "font-normal text-[18px]", titleNudge: NUDGE_18, gap: 49, listGap: 18, home: 16, homeNudge: 0 },
	compact: { title: "font-semibold text-[16px]", titleNudge: 0, gap: 30, listGap: 14, home: 14, homeNudge: NUDGE_14 },
} as const;
type ColumnLook = (typeof COLUMN)[keyof typeof COLUMN];

/** The wordmark band: its top in the section, its height, and the export's box in the band. The -clean exports are
 *  Figma's SVGs without the page / frame backgrounds Figma bakes under the art (#1E1E1E, the page fill and border, the
 *  #0A1020 frame): their edges blended into a grey hairline round the box at fractional scales (the owner, 2026-12-06:
 *  "i see transparent lines around it. remove it"). The art draws over the page colour exactly as it did over its own. */
const BAND: Record<Layout, { top: number; height: number; src: string; x: number; y: number; w: number; h: number }> = {
	desktop: { top: 335, height: 348, src: "wordmark-desktop-clean.svg", x: 75.8174, y: 43.3008, w: 1289, h: 242 },
	tablet: { top: 589.4783935546875, height: 251, src: "wordmark-tablet-clean.svg", x: 58.4541, y: 55.7227, w: 716, h: 135 },
	phone: { top: 1229.9310302734375, height: 115, src: "wordmark-phone-clean.svg", x: 28.918, y: 32.5469, w: 344, h: 65 },
};

/** The links without a destination yet (the owner's test site points them at "#" too): no navigation, no URL change */
function noDestination(e: MouseEvent<HTMLAnchorElement>) {
	e.preventDefault();
}

/** The site's hash links (Nav.tsx isPlainClick): a plain left click scrolls the page (the shell puts the hash in the URL);
 *  Ctrl / Meta / Shift / Alt clicks and other buttons are the browser's */
function sectionClick(e: MouseEvent<HTMLAnchorElement>, go: () => void) {
	if (!isPlainClick(e)) return;
	e.preventDefault();
	go();
}

/** The titles' ids (site): the two navs are named by them */
const TITLE_ID = { useful: "footer-useful", social: "footer-social" } as const;
/** The newsletter field's id (site), named by a visually hidden label */
const FIELD_ID = "footer-email";

export function Footer({ layout, actions }: SectionProps) {
	return (
		<SectionFrame layout={layout} section="footer" as="footer">
			{layout === "desktop" ? (
				<Desktop onScrollTo={actions.scrollTo} onSubscribe={actions.subscribe} />
			) : layout === "tablet" ? (
				<Tablet onScrollTo={actions.scrollTo} onSubscribe={actions.subscribe} />
			) : (
				<Phone onScrollTo={actions.scrollTo} onSubscribe={actions.subscribe} />
			)}
			<WordmarkBand layout={layout} />
		</SectionFrame>
	);
}

interface FrameProps {
	onScrollTo: (key: SectionKey) => void;
	onSubscribe: (email: string) => void;
}

/* ---- Desktop 1:1060 (1400 x 335): "Frame 160" 1:1102, 1228 x 271 at 85.95, 32 ---- */

function Desktop({ onScrollTo, onSubscribe }: FrameProps) {
	return (
		<div className="absolute top-[32px] left-[85.95263671875px] flex w-[1228px] items-start gap-[58px]">
			<div className="flex w-[530px] shrink-0 flex-col items-start justify-center gap-[59px]">
				<div className="flex w-full shrink-0 flex-col items-start gap-[40px]">
					<Logo />
					<Blurb lines={BLURB.desktop} width={363} />
				</div>
				<StoreBadges />
			</div>
			<UsefulLinks look={COLUMN.desktop} onScrollTo={onScrollTo} />
			<SocialLinks look={COLUMN.desktop} />
			<div className="flex w-[254px] shrink-0 flex-col items-start justify-center gap-[135px]">
				<Newsletter layout="desktop" onSubscribe={onSubscribe} />
				<Copyright />
			</div>
		</div>
	);
}

/* ---- Tablet 1:1664 (810 x 589.48): "Frame 160" 1:1665, 762 wide at 24, 40 px above and below ---- */

function Tablet({ onScrollTo, onSubscribe }: FrameProps) {
	return (
		<div className="absolute top-0 left-[24px] flex w-[762px] flex-col items-start gap-[58px] py-[40px]">
			<div className="flex w-[686px] shrink-0 flex-col items-start justify-center gap-[59px]">
				<div className="flex w-full shrink-0 flex-col items-start gap-[40px]">
					<Logo />
					<Blurb lines={BLURB.tablet} width={686} />
				</div>
				<StoreBadges />
			</div>
			<div className="flex shrink-0 items-start gap-[134px]">
				<div className="flex shrink-0 items-start gap-[58px]">
					<UsefulLinks look={COLUMN.compact} onScrollTo={onScrollTo} />
					<SocialLinks look={COLUMN.compact} />
				</div>
				<div className="flex w-[225px] shrink-0 flex-col items-start justify-center gap-[93px]">
					<Newsletter layout="tablet" onSubscribe={onSubscribe} />
					<Copyright />
				</div>
			</div>
		</div>
	);
}

/* ---- Phone 1:2225 (390 x 1229.93): "Frame 160" 1:2226, 342 wide at 24, 40 px above and below ---- */

function Phone({ onScrollTo, onSubscribe }: FrameProps) {
	return (
		<div className="absolute top-0 left-[24px] flex w-[342px] flex-col items-start gap-[58px] py-[40px]">
			<div className="flex w-[310px] shrink-0 flex-col items-start justify-center gap-[59px]">
				<div className="flex w-full shrink-0 flex-col items-start gap-[40px]">
					<Logo />
					<Blurb lines={BLURB.phone} width={310} />
				</div>
				<StoreBadges />
			</div>
			<UsefulLinks look={COLUMN.compact} onScrollTo={onScrollTo} />
			<SocialLinks look={COLUMN.compact} />
			<div className="flex w-[225px] shrink-0 flex-col items-start justify-center gap-[51px]">
				<Newsletter layout="phone" onSubscribe={onSubscribe} />
				<Copyright />
			</div>
		</div>
	);
}

/* ---- Shared parts ---- */

/**
 * The STAK logo (Figma "Group" 1:1105 / 1:1668 / 1:2229): the mark 26.478 square, the word 78.163 x 14.983 at 30.97, 5.76.
 * Chrome draws an image in a whole-pixel box, which made the mark 26 px (measured 2026-11-28: its right edge half a pixel
 * short); it is laid out at 26 px and scaled to Figma's 26.478, so the vector is drawn at the full size.
 */
const MARK_SIZE = 26.478378295898438;

function Logo() {
	return (
		<div role="img" aria-label="STAK" className="relative h-[26.478378295898438px] w-[109.13494873046875px] shrink-0">
			<img
				src={LOGO_MARK}
				alt=""
				className="absolute top-0 left-0 block size-[26px] max-w-none origin-top-left"
				style={{ transform: `scale(${MARK_SIZE / 26})` }}
			/>
			<img src={LOGO_WORD} alt="" className="absolute top-[5.76px] left-[30.97px] block h-[14.983px] w-[78.163px] max-w-none" />
		</div>
	);
}

/** The blurb (1:1121 / 1:1684 / 1:2245): Sora Light 14 on 25 px lines, broken where Figma breaks it */
function Blurb({ lines, width }: { lines: readonly string[]; width: number }) {
	return (
		<p className="lp-sora relative m-0 shrink-0 text-[14px] leading-[25px] font-light whitespace-nowrap text-white" style={{ width, top: NUDGE_14 }}>
			{lines.map((line, i) => (
				<Fragment key={line}>
					{i > 0 && <br />}
					{line}
					{i < lines.length - 1 && " "}
				</Fragment>
			))}
		</p>
	);
}

/** The Google Play and App Store badges (1:1122: 120 x 40 each, 15 apart) */
function StoreBadges() {
	return (
		<div className="flex shrink-0 items-center gap-[15px]">
			<a href="#" onClick={noDestination} className="ft-badge">
				<img src={`${FT}/badge-google-play-clean.svg`} alt="Get it on Google Play" width={120} height={40} />
			</a>
			<a href="#" onClick={noDestination} className="ft-badge">
				<img src={`${FT}/badge-app-store-clean.svg`} alt="Download on the App Store" width={120} height={40} />
			</a>
		</div>
	);
}

function LinkColumn({ title, titleId, look, children }: { title: string; titleId: string; look: ColumnLook; children: ReactNode }) {
	return (
		<nav aria-labelledby={titleId} className="flex w-[135px] shrink-0 flex-col items-start leading-[25px] text-white" style={{ gap: look.gap }}>
			<h2 id={titleId} className={`lp-sora relative m-0 shrink-0 whitespace-nowrap ${look.title}`} style={{ top: look.titleNudge }}>
				{title}
			</h2>
			<ul className="lp-sora m-0 flex w-full shrink-0 list-none flex-col items-start justify-center p-0 text-[16px] font-light" style={{ gap: look.listGap }}>
				{children}
			</ul>
		</nav>
	);
}

function UsefulLinks({ look, onScrollTo }: { look: ColumnLook; onScrollTo: (key: SectionKey) => void }) {
	return (
		<LinkColumn title="Useful Links" titleId={TITLE_ID.useful} look={look}>
			{USEFUL.map(({ label, to, hash }) => (
				<li key={label} className="relative shrink-0" style={label === "Home" ? { fontSize: look.home, top: look.homeNudge } : undefined}>
					{to && hash ? (
						<a href={hash} className="ft-link lp-link" onClick={(e) => sectionClick(e, () => onScrollTo(to))}>
							{label}
						</a>
					) : (
						<a href="#" className="ft-link lp-link" onClick={noDestination}>
							{label}
						</a>
					)}
				</li>
			))}
		</LinkColumn>
	);
}

function SocialLinks({ look }: { look: ColumnLook }) {
	return (
		<LinkColumn title="Social Links" titleId={TITLE_ID.social} look={look}>
			{SOCIAL.map((label) => (
				<li key={label} className="shrink-0">
					<a href="#" className="ft-link lp-link" onClick={noDestination}>
						{label}
					</a>
				</li>
			))}
		</LinkColumn>
	);
}

/**
 * "Subscribe to our newsletter" and its form. Desktop 1:1156: the field and Subscribe share one pill (1:1158, radius 13,
 * 11 / 9 / 8 px in, 14 between), the placeholder left. Tablet 1:1721 / phone 1:2280: a 225 x 32 field (radius 5.78) with
 * the placeholder centred, and a 225 px Subscribe 15 px under it. Subscribe is the landing's small button with Figma's
 * 75 px label box. As on the owner's test site (owner pick 2026-11-29, "Enabled, check on press"; newsletter.ts):
 * Subscribe is always enabled, the browser checks the required email field on press (an empty or malformed address gets
 * its own message and nothing is sent), the hidden "company" trap drops bot submits, a valid press sends the address to
 * the page's subscribe action. The title is an h2; the form is unnamed (site). The visually hidden label and the trap
 * take no room (absolutely placed / not rendered), so the pill and the stack keep Figma's geometry.
 */
function Newsletter({ layout, onSubscribe }: { layout: Layout; onSubscribe: (email: string) => void }) {
	const form = useNewsletter(onSubscribe);
	const field = {
		...EMAIL_FIELD,
		id: FIELD_ID,
		value: form.email,
		onChange: (e: ChangeEvent<HTMLInputElement>) => form.setEmail(e.target.value),
	};
	const extras = (
		<>
			<label htmlFor={FIELD_ID} className="sr-only">
				Email address
			</label>
			<input {...TRAP_FIELD} value={form.trap} onChange={(e) => form.setTrap(e.target.value)} />
		</>
	);
	const button = <LandingButton label="Subscribe" size="sm" arrow={false} type="submit" className={layout === "desktop" ? "[&>span]:w-[75px]" : "w-[225px] [&>span]:w-[75px]"} />;

	if (layout === "desktop") {
		return (
			<div className="flex shrink-0 flex-col items-start gap-[48px]">
				<h2 className="lp-sora relative m-0 shrink-0 text-[18px] leading-[25px] font-normal whitespace-nowrap text-white" style={{ top: NUDGE_18 }}>
					Subscribe to our newsletter
				</h2>
				<form {...NEWSLETTER_FORM} onSubmit={form.onSubmit} className="relative flex shrink-0 items-center gap-[14px] rounded-[13px] bg-[rgba(255,255,255,0.07)] py-[8px] pr-[9px] pl-[11px]">
					{extras}
					<input {...field} className="ft-input lp-sora h-[32.4526252746582px] w-[114px] shrink-0 bg-transparent p-0 text-left text-[12px] leading-[normal] font-light placeholder:text-[rgba(255,255,255,0.3)]" />
					{button}
				</form>
			</div>
		);
	}
	const phone = layout === "phone";
	return (
		<div className="flex w-[225px] shrink-0 flex-col items-start gap-[24px]">
			<h2 className="lp-sora m-0 shrink-0 text-[16px] leading-[25px] font-normal whitespace-nowrap text-white">
				{phone ? (
					<>
						<span className="block whitespace-pre">{"Subscribe to our  "}</span>
						<span className="block whitespace-pre">newsletter</span>
					</>
				) : (
					"Subscribe to our newsletter"
				)}
			</h2>
			<form {...NEWSLETTER_FORM} onSubmit={form.onSubmit} className="relative flex shrink-0 flex-col items-start gap-[15px]" style={{ width: phone ? 188.0947265625 : 225 }}>
				{extras}
				<input
					{...field}
					className={`ft-input lp-sora h-[32px] w-[225px] shrink-0 rounded-[5.78px] bg-[rgba(255,255,255,0.07)] py-[8px] pr-[9px] pl-[11px] text-center text-[12px] leading-[normal] font-light ${
						phone ? "placeholder:text-[rgba(255,255,255,0.3)]" : "placeholder:text-[rgba(255,255,255,0.53)]"
					}`}
				/>
				{button}
			</form>
		</div>
	);
}

/** "© 2026 STAK. All rights reserved." (1:1164 / 1:1730 / 1:2289): Sora Light 12, trimmed to its cap height as in Figma */
function Copyright() {
	return (
		<div className="flex shrink-0 flex-col items-start">
			<p className="lp-sora lp-trim m-0 shrink-0 text-[12px] leading-[25px] font-light whitespace-nowrap text-white">© 2026 STAK. All rights reserved.</p>
		</div>
	);
}

/**
 * The wordmark band (desktop 1:1165, tablet 1:1731, phone 1:2290): the STAK wordmark, then "Vector 14" - a 0.5 px line of
 * white at 47% across the top (y 5.5, x -0.5, 1402 wide). The line is a 1 px box scaled to 0.5 px rather than an image or
 * a 0.5 px box: Chrome snaps those to a whole pixel at full strength, the scaled box keeps Figma's half-pixel coverage.
 * Wider than 1400 the line runs on across the side areas (--lp-side) to the window's edges, as the owner's test site draws
 * its footer's top border (the owner's pick of 2026-12-06, BRIEF N17); the wordmark stays centred at its designed size.
 * There the band clips only its top and bottom (Footer.css .ft-band), so the line's ends are the window's.
 */
function WordmarkBand({ layout }: { layout: Layout }) {
	const b = BAND[layout];
	return (
		<div aria-hidden="true" className="ft-band pointer-events-none absolute left-0 w-full" style={{ top: b.top, height: b.height }}>
			<img src={`${FT}/${b.src}`} alt="" width={b.w} height={b.h} className="absolute block max-w-none" style={{ left: b.x, top: b.y, width: b.w, height: b.h }} />
			<div
				className="absolute top-[5.25px] h-px origin-top-left bg-[rgba(255,255,255,0.47)]"
				style={{ left: "calc(-0.5px - var(--lp-side, 0px))", width: "calc(1402px + 2 * var(--lp-side, 0px))", transform: "scaleY(0.5)" }}
			/>
		</div>
	);
}
