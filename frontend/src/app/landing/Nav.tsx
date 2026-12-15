/**
 * The landing's header: the desktop nav bar (Figma "Frame 1618869054" 1:336) and the tablet / phone taskbar with its menu
 * ("Tablet taskbar" 1:1256 and its board 1:2408, "mobile taskbar" 1:1822 and its board 1:2352), plus the page's smooth
 * wheel. The owner's pick of 2026-11-28 ("Copy the test site's motion": "... and the nav marking the current section")
 * brings the test site's header behaviour with it (MOTION.md 8, 9.1-9.3, copied from the site's SiteNav module and its
 * smooth-scroll / Lenis setup):
 *
 * - the header stays at the top of the window while the page scrolls, so routes/welcome.tsx draws it OUTSIDE the scaled
 *   canvas (a fixed layer inside a transformed ancestor would not stay put): a fixed layer, as on the site, holding a box
 *   of the frame's width scaled exactly like the canvas (same scale, origin top centre), so at scroll 0 the nav is where
 *   Figma draws it (desktop 84, 17; tablet 80.3672, 26; phone 29.7734, 26). A touch drag that starts on it scrolls the
 *   page; a mouse wheel over it reaches the smooth wheel by bubbling, and without the smooth wheel the header passes the
 *   wheel to the page itself (a fixed layer's wheel goes to the window, which does not scroll);
 * - it hides on scrolling down and returns on scrolling up, at the top, during a nav scroll, while the menu is open and
 *   when focus enters it (translateY(-100%), plus the desktop button glow's reach below it, 300 ms Tailwind ease-out;
 *   motion.css .lp-header);
 * - the links mark the section under a line 45% down the window (useCurrentSection: #bee9f5, 200 ms, aria-current),
 *   always, also with motion off (a state, not movement: PARITY.md current-link-reduced-motion); at the top that is Home;
 * - the menu opens with the site's clip-path reveal, its items fading and dropping in, the hamburger and X turning into
 *   each other, Escape closing it and the page held still while it is open (in place of Figma's Smart Animate; at rest
 *   both states are still the boards' frames);
 * - the wheel scrolls smoothly (an in-house copy of the site's Lenis: lerp 0.1, wheel multiplier 1) on desktop pointers
 *   with motion allowed; keys, find in page and focus scroll natively and take over at once.
 *
 * The site's markup (PARITY.md "Shell and header", owner 2026-11-29: "Figma decides positions and sizes; the test site
 * decides everything else"): the links are anchors to their sections (#home, #how-it-works, #features, #community) in
 * the site's order Home · How It Works · Features · Community (owner's pick "Test site order"; Figma's boxes and gaps
 * kept), in lists; the logo is a link to the top ("STAK home"); the menu toggle reads "Open menu" / "Close menu" and
 * controls #site-menu. A plain left click scrolls through the page (actions.scrollTo, which also puts the hash in the
 * URL through the router); a click with Ctrl / Meta / Shift / Alt or another button is the browser's (a new tab...).
 */
import {
	Component,
	type CSSProperties,
	type MouseEvent,
	type ReactNode,
	type Ref,
	type RefObject,
	useCallback,
	useEffect,
	useImperativeHandle,
	useLayoutEffect,
	useRef,
	useState,
} from "react";
import { FRAME, type Layout, type SectionKey } from "./frames";
import { EASE, motionAllowed, onReducedMotionChange, smoothScrollTo, useCurrentSection } from "./motion";
import type { LandingActions } from "./types";
import { Glow, LANDING_ASSET, LandingButton } from "./ui";
import "./Nav.css";

const H = `${LANDING_ASSET}/hero`;

/* ───────────────────────────── Values ───────────────────────────── */

/**
 * Where a nav scroll leaves its section's top, below the window's top (frame px): the site's scroll-padding-top, 72 px
 * and 66 px from 1200 px wide (its desktop header), which at our frame widths are Figma pixels. Home scrolls to 0.
 */
export const HEADER_OFFSET: Record<Layout, number> = { desktop: 66, tablet: 72, phone: 72 };

/**
 * The header's height (frame px): the nav's top plus the closed bar (desktop 17 + 48.452: the 32.452 "Get started" and
 * the bar's 8 px padding; tablet / phone 26 + 45.8993). Hiding moves the header up by this plus HEADER_OVERHANG.
 */
const HEADER_HEIGHT: Record<Layout, number> = { desktop: 17 + 48.452, tablet: 26 + 45.8993, phone: 26 + 45.8993 };

/**
 * How far the header's drawing reaches below its box (frame px), which hiding lifts out of view too: the desktop "Get
 * started" glow (landing.css .lp-cta, five drop-shadows offset up to 77 px under the button, the button's bottom 8 px
 * above the header's) peeked as a pill-shaped smudge at the top of the window while the header was hidden (240 x 80 px
 * at 2560 wide, review 2026-12-06: a stuck-on shape, BRIEF N11). The closed tablet / phone bars draw nothing below
 * themselves. motion.css .lp-header[data-hidden] reads it as --lp-header-overhang.
 */
const HEADER_OVERHANG: Record<Layout, number> = { desktop: 90, tablet: 0, phone: 0 };

/** site: h = 80 (the header only hides past 80 px) and a scroll counts when it moves more than 2 px a frame (frame px) */
const HIDE = { after: 80, jitter: 2 } as const;

/**
 * The site's menu motion (smooth-scroll.js C): open 0.32 s on the reveal curve, close 0.2 s on ease-out (s), each item
 * 0.26 s starting 0.06 s + 0.04 s per item before it, dropping 8 px; items fade out over 0.7 x close; icons 0.2 s.
 */
export const MENU = { open: 0.32, close: 0.2, item: 0.26, itemDelay: 0.06, stagger: 0.04, rise: 8, icon: 0.2 } as const;

/** The site's Lenis (smooth-scroll.js y + F()): { lerp: 0.1, wheelMultiplier: 1, smoothWheel, syncTouch: false }, only here */
export const SMOOTH_WHEEL = { lerp: 0.1, wheelMultiplier: 1, query: "(hover: hover) and (pointer: fine)", idleTimeout: 1500, fallbackDelay: 200 } as const;

/** Lenis's line height for a wheel in lines (deltaMode 1) */
const WHEEL_LINE = 100 / 6;

/** The keys that scroll the page (site: they stop a nav scroll; here they also stop a wheel scroll at once) */
const SCROLL_KEYS = ["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "];

/** The small "Get started" (Frame 45): Figma's label box is 84 wide (Chrome sets the text 83.45), so the button is Figma's 112.9053. */
export const SM_LABEL = 84;

/**
 * The links of the desktop nav and of the menus, the section each one scrolls to and its anchor (the section's id), in
 * the test site's order (owner's pick 2026-11-29, "Test site order"; Figma draws Home · Features · How It Works ·
 * Community). Only the order changes: each link keeps Figma's box and the row Figma's gaps and place.
 */
const LINKS: ReadonlyArray<readonly [label: string, key: SectionKey, id: string]> = [
	["Home", "hero", "home"],
	["How It Works", "howItWorks", "how-it-works"],
	["Features", "features", "features"],
	["Community", "community", "community"],
];
/** The sections the links mark, in the links' order (site: the first link whose section is under the line wins) */
const NAV_KEYS: readonly SectionKey[] = LINKS.map(([, key]) => key);
/**
 * Figma's text boxes for those links, in LINKS' order (Sora Regular 16, auto line height: 20 px boxes): the nav row
 * 1:357 (Home 49, How It Works 108, Features 70, Community 96), and the menus' Frame 1, whose "How It Works   " ends in
 * three spaces (119 wide).
 */
const LINK_WIDTH = { nav: [49, 108, 70, 96], menu: [49, 119, 70, 96] } as const;

/** The menu panel's id (site: #site-menu; one taskbar is mounted at a time) */
export const MENU_ID = "site-menu";

/**
 * The site's rule for its hash links (SiteNav: `a[href^="#"]` click): only a plain left click is the page's; a click
 * already handled, another button, or one with Ctrl / Meta / Shift / Alt (open in a new tab or window...) is the browser's.
 */
export function isPlainClick(e: { defaultPrevented: boolean; button: number; ctrlKey: boolean; metaKey: boolean; shiftKey: boolean; altKey: boolean }): boolean {
	return !e.defaultPrevented && e.button === 0 && !e.ctrlKey && !e.metaKey && !e.shiftKey && !e.altKey;
}

/** A hash link's click: a plain left click is kept from the browser and does `go` instead */
function hashClick(e: MouseEvent<HTMLAnchorElement>, go: () => void) {
	if (!isPlainClick(e)) return;
	e.preventDefault();
	go();
}

/* ───────────────────────────── The header ───────────────────────────── */

/**
 * The page's scroll container. In a layout effect of the header the page's ref is not attached yet (React attaches a
 * parent's ref after its children's layout effects run), but the DOM is in place: the header's own scroll container.
 */
function scroller(ref: RefObject<HTMLElement | null>, inside: Element | null): HTMLElement | null {
	return ref.current ?? inside?.closest<HTMLElement>(".landing-scroll") ?? null;
}

/**
 * A header that throws while rendering leaves the page without its header instead of taking the page down (the nav used
 * to sit inside the hero's SectionBoundary); the error still reaches the console. Key it by layout with the header.
 */
export class HeaderBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
	state = { failed: false };

	static getDerivedStateFromError() {
		return { failed: true };
	}

	componentDidCatch(error: unknown) {
		console.error("[landing] the header failed to render", error);
	}

	render() {
		return this.state.failed ? null : this.props.children;
	}
}

/** What the page tells the header (routes/welcome.tsx scrollTo) */
export interface LandingNavHandle {
	/**
	 * a nav scroll to `key` started: its link is marked at once (none for `null`, the skip link's scroll to main, or a
	 * section no link names) and the header stays until `done` settles (site: O(), F(u.includes(e) ? e : ""))
	 */
	navScroll(key: SectionKey | null, done: Promise<unknown>): void;
}

/**
 * The header layer. Render it first in the page's scroll container (before the canvas), in a HeaderBoundary keyed by
 * layout. `scale` is the canvas's; `wheel` the page's smooth wheel (paused while the menu is open).
 */
export function LandingNav({
	layout,
	scale,
	actions,
	scrollerRef,
	wheel,
	ref,
}: {
	layout: Layout;
	scale: number;
	actions: LandingActions;
	scrollerRef: RefObject<HTMLElement | null>;
	wheel: SmoothWheel;
	ref?: Ref<LandingNavHandle>;
}) {
	/* The current section's link is marked whatever the motion setting: on the site it is a colour and aria-current, a
	   state rather than movement (PARITY.md current-link-reduced-motion), so with motion off it is marked too. */
	const { current, pin } = useCurrentSection(NAV_KEYS);
	const headerRef = useRef<HTMLElement>(null);
	const hiddenRef = useRef(false);
	/* The header's data-hidden (motion.css .lp-header[data-hidden]) is written straight onto the element, in the
	   animation frame that read the scroll, as the site writes its transform there. It used to be React state committed
	   with flushSync in that frame: a whole header render inside the scroll's frame (24 ms with the CPU slowed 4x,
	   measured 2026-12-06), on every turn of direction. React never renders the attribute, so it never undoes it. */
	const setHidden = useCallback((next: boolean) => {
		if (hiddenRef.current === next) return;
		hiddenRef.current = next;
		headerRef.current?.toggleAttribute("data-hidden", next);
	}, []);
	/* what keeps the header shown whatever the scroll does (site: S, a nav scroll, and f(), the menu open) */
	const keep = useRef({ navScroll: false, menu: false });
	/* the scroll position the last frame compared against (site: o) */
	const lastY = useRef(0);
	const scaleRef = useRef(scale);
	scaleRef.current = scale;
	const navToken = useRef(0);

	/* site N(): once a frame while the page scrolls; distances in frame px */
	useLayoutEffect(() => {
		const el = scroller(scrollerRef, headerRef.current);
		if (!el) return;
		lastY.current = el.scrollTop;
		let queued = false;
		let raf = 0;
		const update = () => {
			queued = false;
			const y = el.scrollTop;
			const s = scaleRef.current;
			if (keep.current.navScroll || keep.current.menu || y <= HIDE.after * s) setHidden(false);
			else if (y > lastY.current + HIDE.jitter * s) setHidden(true);
			else if (y < lastY.current - HIDE.jitter * s) setHidden(false);
			lastY.current = y;
		};
		const onScroll = () => {
			if (queued) return;
			queued = true;
			raf = requestAnimationFrame(update);
		};
		el.addEventListener("scroll", onScroll, { passive: true });
		return () => {
			el.removeEventListener("scroll", onScroll);
			cancelAnimationFrame(raf);
		};
	}, [scrollerRef, setHidden]);

	useImperativeHandle(
		ref,
		() => ({
			navScroll(key, done) {
				const token = ++navToken.current;
				keep.current.navScroll = true;
				setHidden(false);
				pin(key, done);
				/* site D(): the scroll ended or was stopped; the next frame compares against where it stopped */
				const end = () => {
					if (navToken.current !== token) return;
					keep.current.navScroll = false;
					const el = scroller(scrollerRef, headerRef.current);
					if (el) lastY.current = el.scrollTop;
				};
				done.then(end, end);
			},
		}),
		[pin, scrollerRef, setHidden],
	);

	const onMenu = useCallback(
		(open: boolean) => {
			keep.current.menu = open;
			if (open) setHidden(false);
		},
		[setHidden],
	);

	/* A wheel over the header goes to the window, not to the page's scroll container (a fixed layer's scroll parent is the
	   window), so when the smooth wheel does not take it (it listens on the container, where the event bubbles: it is not
	   running, or the wheel is a trackpad's precise one, which it leaves native) the header scrolls the page by the
	   wheel's distance itself: a trackpad's steps as they come, a mouse notch smoothly; nothing while the menu is open. */
	useEffect(() => {
		const header = headerRef.current;
		if (!header) return;
		const onWheel = (e: WheelEvent) => {
			if (e.ctrlKey) return;
			const precise = isPreciseWheel(e);
			if (wheel.engaged() && !precise) return;
			const unit = e.deltaMode === 1 ? WHEEL_LINE : e.deltaMode === 2 ? window.innerHeight : 1;
			const delta = e.deltaY * unit;
			const el = scroller(scrollerRef, header);
			if (!delta || !el) return;
			e.preventDefault();
			if (keep.current.menu) return;
			el.scrollBy({ top: delta, behavior: precise || !motionAllowed() ? "instant" : "smooth" });
		};
		header.addEventListener("wheel", onWheel, { passive: false });
		return () => header.removeEventListener("wheel", onWheel);
	}, [scrollerRef, wheel]);

	const height = HEADER_HEIGHT[layout];
	return (
		<div className="lp-header-dock">
			{/* site: focusin on the header shows it */}
			<header
				ref={headerRef}
				className="lp-header lp-header-box"
				style={{ height: height * scale, "--lp-header-overhang": `${HEADER_OVERHANG[layout] * scale}px` } as CSSProperties}
				onFocus={() => setHidden(false)}
			>
				<div className="lp-header-frame" style={{ width: FRAME[layout].width, height, transform: `scale(${scale})` }}>
					{layout === "desktop" ? (
						<NavBar actions={actions} current={current} />
					) : (
						<Taskbar layout={layout} actions={actions} current={current} scrollerRef={scrollerRef} wheel={wheel} onMenu={onMenu} />
					)}
				</div>
			</header>
		</div>
	);
}

/**
 * A nav or menu link: an anchor to its section, white, #bee9f5 on hover and while its section is current (motion.css
 * .lp-nav-link, 200 ms). `onClick` gets every click (the menu closes on any); `go` runs for a plain left click only.
 */
function NavLink({
	label,
	id,
	width,
	active,
	item,
	onClick,
	go,
}: {
	label: string;
	id: string;
	width: number;
	active: boolean;
	item?: boolean;
	onClick?: () => void;
	go: () => void;
}) {
	return (
		<a
			href={`#${id}`}
			onClick={(e) => {
				onClick?.();
				hashClick(e, go);
			}}
			aria-current={active ? "true" : undefined}
			data-menu-item={item ? "" : undefined}
			className="lp-nav-link lp-sora block h-[20px] shrink-0 cursor-pointer text-left text-[16px] leading-[20px] font-normal whitespace-nowrap [-webkit-tap-highlight-color:transparent]"
			style={{ width }}
		>
			{label}
		</a>
	);
}

/**
 * The logo as a link to the top (site: `<a href="#home" aria-label="STAK home">`, its picture aria-hidden; ring 0.7 px
 * #bee9f5 at +4 px, Nav.css .lp-logo-link). The link is Figma's logo box; the clipping box inside it draws the logo, so
 * the ring's rounded corners never clip it.
 */
function LogoLink({
	className,
	style,
	logo,
	variant,
	onClick,
}: {
	className: string;
	style?: CSSProperties;
	logo: ReactNode;
	variant?: "closed" | "open";
	onClick: (e: MouseEvent<HTMLAnchorElement>) => void;
}) {
	return (
		<a
			href="#home"
			aria-label="STAK home"
			data-logo={variant}
			onClick={onClick}
			className={`lp-logo-link block [-webkit-tap-highlight-color:transparent] ${className}`}
			style={style}
		>
			<div aria-hidden="true" className="absolute inset-0 overflow-clip">
				{logo}
			</div>
		</a>
	);
}

/** The desktop nav bar "Frame 1618869054" 1:336: logo, the four links (scroll to their sections), "Get started" (sign-up). */
function NavBar({ actions, current }: { actions: LandingActions; current: SectionKey | null }) {
	return (
		<nav aria-label="Main" className="absolute top-[17px] left-1/2 flex w-[1232px] -translate-x-1/2 flex-col items-center rounded-[13px] bg-[#1a1d31] p-[8px]">
			<div className="flex shrink-0 items-center gap-[338px]">
				<LogoLink
					className="relative h-[26.4782px] w-[109.1306px] shrink-0"
					onClick={(e) => hashClick(e, () => actions.scrollTo("hero"))}
					logo={
						<>
							<div className="absolute inset-[0_75.74%_0_0]">
								<img src={`${H}/nav-logo-mark.svg`} alt="" className="absolute inset-0 block size-full max-w-none" />
							</div>
							<div className="absolute inset-[21.77%_0_21.64%_28.38%]">
								<img src={`${H}/nav-logo-word.svg`} alt="" className="absolute inset-0 block size-full max-w-none" />
							</div>
						</>
					}
				/>
				<div className="flex shrink-0 items-center gap-[211px]">
					<ul className="m-0 flex shrink-0 list-none items-center gap-[35.168px] p-0">
						{LINKS.map(([label, key, id], i) => (
							<li key={key} className="shrink-0">
								<NavLink label={label} id={id} width={LINK_WIDTH.nav[i]} active={current === key} go={() => actions.scrollTo(key)} />
							</li>
						))}
					</ul>
					<LandingButton label="Get started" size="sm" labelWidth={SM_LABEL} onClick={actions.signup} />
				</div>
			</div>
			{/* Figma paints the hero's Ellipse 108 glow (470 x 231 at 18, 193, layer blur 229.94) over the desktop nav, which
			    tints its left half by up to 5 levels. With the nav above the page that glow is under it, so its copy is drawn
			    over the nav, clipped to the nav's box, where it lies on the hero's own: the nav looks as Figma draws it. */}
			<div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-clip rounded-[13px]">
				<Glow src={`${H}/glow-470x231.svg`} box={{ left: 18 - 84, top: 193 - 17, width: 470, height: 231 }} inset="-199.08% -97.85%" />
			</div>
		</nav>
	);
}

/* ───────────────────────────── The tablet / phone taskbar and its menu ───────────────────────────── */

const TB = {
	mark: `${H}/taskbar-logo-mark.svg`,
	word: `${H}/taskbar-logo-word.svg`,
	menu: `${H}/taskbar-menu.svg`,
	close: `${H}/taskbar-close.svg`,
};

type TbBox = { x: number; y: number; w: number; h: number };
const HAMBURGER = { w: 31.9219, h: 14.1875 } as const;
const CLOSE_X = { w: 22.2688, h: 22.2656 } as const;

/**
 * The two variants (frame px, in the panel): closed phone "Frame 215" 1:2353 (330.1804 x 45.8993), tablet 1:2444 (650 x
 * 45.8993); open phone "Frame 240" 1:2376 (330 x 292), tablet 1:2409 (650 x 293.3519). `icon` is where the hamburger
 * (closed) and the X (open) sit in the panel; the menu ("Frame 241") is at `menu` when open.
 */
const TASKBAR = {
	phone: {
		left: 29.7734,
		closed: { w: 330.1804, h: 45.8993 },
		open: { w: 330, h: 292 },
		icon: { closed: { x: 10 + 278.2585, y: 12 + 3.8559, ...HAMBURGER }, open: { x: 9.9098 + 287.2585, y: 12, ...CLOSE_X } },
		menu: { left: 31, top: 72.2656 },
	},
	tablet: {
		left: 80.3672,
		closed: { w: 650, h: 45.8993 },
		open: { w: 650, h: 293.3519 },
		icon: { closed: { x: 16.4098 + 585.2585, y: 12 + 3.8559, ...HAMBURGER }, open: { x: 10 + 11.2363 + 585.2585, y: 12 + 12, ...CLOSE_X } },
		menu: { left: 22.8656, top: 82.8993 },
	},
} as const satisfies Record<"tablet" | "phone", { left: number; closed: { w: number; h: number }; open: { w: number; h: number }; icon: { closed: TbBox; open: TbBox }; menu: { left: number; top: number } }>;

/** The site's toggle is a 44 x 44 box around its icon (size-[44px], rounded 6, ring 0.7 px #bee9f5): same here, centred on ours */
const TOGGLE = 44;

/** `?menu=1` opens the taskbar menu on load (so the open state can be captured); read once per mount. */
function usePreviewParam(name: string, value: string): boolean {
	return useState(() => typeof window !== "undefined" && new URLSearchParams(window.location.search).get(name) === value)[0];
}

/**
 * "White Logo 1" (90.2585 x 21.8993, clips): the mark and the wordmark at Figma's insets, as the link to the top.
 * `variant` marks one of the tablet's two logos (closed bar / open panel), which cross-fade (Nav.css .lp-tb-logo; the
 * hidden one is not focusable).
 *
 * The box's classes are one plain string on purpose. Written with a template expression glued to the width class (no
 * space between the class's closing bracket and the dollar sign), Tailwind does not see that class, makes no rule for
 * it, and the logo is 0 px wide: the committed build drew no logo in the taskbar (found 2026-12-15; how the class came
 * to be glued after the 12-06 check is not known; __tests__/hero.unit.test.tsx keeps one from being glued again).
 */
const TB_LOGO_BOX = "absolute h-[21.8993px] w-[90.2585px]";
const TB_LOGO_BOX_FADING = "lp-tb-logo absolute h-[21.8993px] w-[90.2585px]";
function TaskbarLogo({ variant, style, onClick }: { variant?: "closed" | "open"; style?: CSSProperties; onClick: (e: MouseEvent<HTMLAnchorElement>) => void }) {
	return (
		<LogoLink
			variant={variant}
			className={variant ? TB_LOGO_BOX_FADING : TB_LOGO_BOX}
			style={style}
			onClick={onClick}
			logo={
				<>
					<div className="absolute inset-[-0.02%_75.75%_0.02%_-0.02%]">
						<img src={TB.mark} alt="" className="absolute inset-0 block size-full max-w-none" />
					</div>
					<div className="absolute inset-[21.77%_0.01%_21.65%_28.37%]">
						<img src={TB.word} alt="" className="absolute inset-0 block size-full max-w-none" />
					</div>
				</>
			}
		/>
	);
}

/** The hamburger ("open" the menu) or the X ("close" it): they turn into each other (Nav.css .lp-tb-icon, site 0.2 s) */
function TbIcon({ kind, x, y }: { kind: "open" | "close"; x: number; y: number }) {
	const size = kind === "open" ? HAMBURGER : CLOSE_X;
	return (
		<img
			src={kind === "open" ? TB.menu : TB.close}
			alt=""
			aria-hidden="true"
			data-icon={kind}
			className="lp-tb-icon absolute block max-w-none"
			style={{ left: x, top: y, width: size.w, height: size.h }}
		/>
	);
}

const inset = (bottom: number, radius: string) => `inset(0px 0px ${bottom}px 0px round ${radius})`;

type MenuState = "closed" | "open" | "closing";

/**
 * The taskbar (closed) and its menu (open), at the hero instance's place. One toggle (aria-label "Open menu" / "Close
 * menu", aria-expanded, aria-controls #site-menu) over the hamburger or the X; Escape closes and returns focus to it; a
 * menu link closes the menu on any click (site: its menu links' own listener) and scrolls to its section on a plain one;
 * the logo scrolls to the top and closes an open menu on a plain click (site: its hash-link handler); "Get started"
 * closes it and opens sign-up. Opening (site SiteNav b(true)): the panel takes
 * its open size at once and a clip-path reveals it down from the closed bar's height, 0.32 s; the items drop 8 px into
 * place and fade in, 0.06 s + 0.04 s apart. Closing: the clip rises back to the bar, 0.2 s, the items fade out, then the
 * panel is the closed bar again. The page does not scroll while the menu is open. Neither variant clips at rest, so the
 * button's glow spills below the open panel as in the boards.
 */
function Taskbar({
	layout,
	actions,
	current,
	scrollerRef,
	wheel,
	onMenu,
}: {
	layout: "tablet" | "phone";
	actions: LandingActions;
	current: SectionKey | null;
	scrollerRef: RefObject<HTMLElement | null>;
	wheel: SmoothWheel;
	onMenu: (open: boolean) => void;
}) {
	const g = TASKBAR[layout];
	const openOnLoad = usePreviewParam("menu", "1");
	const [menu, setMenu] = useState<MenuState>(openOnLoad ? "open" : "closed");
	const expanded = menu === "open";
	/* the open layout is drawn while open and while it closes */
	const shown = menu !== "closed";
	const toggleRef = useRef<HTMLButtonElement>(null);
	const panelRef = useRef<HTMLDivElement>(null);
	const anims = useRef<Animation[]>([]);
	const job = useRef<"open" | "close" | null>(null);
	/* site _: the panel's height when it last opened (0 until it opens: a menu open on load closes at once) */
	const fromHeight = useRef(0);

	const cancelAnims = useCallback(() => {
		for (const a of anims.current) a.cancel();
		anims.current = [];
	}, []);

	const open = () => {
		cancelAnims();
		fromHeight.current = menu === "closing" ? g.open.h : g.closed.h;
		job.current = "open";
		setMenu("open");
	};
	const close = useCallback(
		(focusToggle: boolean) => {
			if (menu !== "open") return;
			cancelAnims();
			/* site: at once with reduced motion or a menu that never animated open; also where the browser cannot animate */
			if (!motionAllowed() || !fromHeight.current || typeof panelRef.current?.animate !== "function") {
				job.current = null;
				setMenu("closed");
			} else {
				job.current = "close";
				setMenu("closing");
			}
			if (focusToggle) toggleRef.current?.focus({ preventScroll: true });
		},
		[menu, cancelAnims],
	);

	/* the animations start once the DOM shows the state they animate (before the frame is painted) */
	useLayoutEffect(() => {
		const panel = panelRef.current;
		const todo = job.current;
		job.current = null;
		if (!panel) return;
		/* closed: only now that the closed bar is drawn does the closing clip (fill: forwards) let go */
		if (menu === "closed") {
			cancelAnims();
			return;
		}
		if (!todo || !motionAllowed() || typeof panel.animate !== "function") return;
		const radius = getComputedStyle(panel).borderTopLeftRadius;
		const cut = Math.max(0, g.open.h - fromHeight.current);
		const items = Array.from(panel.querySelectorAll<HTMLElement>("[data-menu-item]"));
		if (todo === "open") {
			anims.current.push(panel.animate([{ clipPath: inset(cut, radius) }, { clipPath: inset(0, radius) }], { duration: MENU.open * 1000, easing: EASE.reveal }));
			items.forEach((item, i) => {
				anims.current.push(
					item.animate([{ opacity: 0, transform: `translateY(-${MENU.rise}px)` }, { opacity: 1, transform: "none" }], {
						duration: MENU.item * 1000,
						delay: (MENU.itemDelay + i * MENU.stagger) * 1000,
						easing: EASE.reveal,
						fill: "backwards",
					}),
				);
			});
		} else {
			const clip = panel.animate([{ clipPath: inset(0, radius) }, { clipPath: inset(cut, radius) }], { duration: MENU.close * 1000, easing: EASE.out, fill: "forwards" });
			anims.current.push(clip, ...items.map((item) => item.animate([{ opacity: 1 }, { opacity: 0 }], { duration: MENU.close * 700, easing: "ease-out", fill: "forwards" })));
			clip.onfinish = () => {
				if (anims.current.includes(clip)) setMenu("closed");
			};
		}
	}, [menu, g, cancelAnims]);
	useEffect(() => cancelAnims, [cancelAnims]);

	/* while open (site x()): Escape closes; the page holds still and the wheel does nothing; the header stays */
	useEffect(() => {
		if (!expanded) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.key === "Escape") close(true);
		};
		document.addEventListener("keydown", onKey);
		return () => document.removeEventListener("keydown", onKey);
	}, [expanded, close]);
	/* The page holds still (site: html { overflow: hidden } and Lenis stopped). Here the inputs that would scroll it are
	   refused (a wheel, a touch drag, the scrolling keys outside a field): switching the scroll container's own overflow
	   repaints the whole page (100-200 ms frames in Chrome, measured 2026-11-29), the site's root overflow does not. */
	useLayoutEffect(() => {
		if (!expanded) return;
		const el = scroller(scrollerRef, panelRef.current);
		wheel.setPaused(true);
		onMenu(true);
		const stopWheel = (e: WheelEvent) => {
			if (!e.ctrlKey) e.preventDefault();
		};
		const stopTouch = (e: TouchEvent) => {
			if (e.cancelable) e.preventDefault();
		};
		const stopKey = (e: KeyboardEvent) => {
			if (!SCROLL_KEYS.includes(e.key) || e.defaultPrevented) return;
			const at = e.target instanceof Element ? e.target : null;
			/* a field keeps its keys; Space on a button presses it */
			if (at?.closest("input, textarea, select, [contenteditable='true']")) return;
			if (e.key === " " && at?.closest("button, a[href], summary")) return;
			e.preventDefault();
		};
		el?.addEventListener("wheel", stopWheel, { passive: false });
		el?.addEventListener("touchmove", stopTouch, { passive: false });
		window.addEventListener("keydown", stopKey);
		return () => {
			el?.removeEventListener("wheel", stopWheel);
			el?.removeEventListener("touchmove", stopTouch);
			window.removeEventListener("keydown", stopKey);
			wheel.setPaused(false);
			onMenu(false);
		};
	}, [expanded, scrollerRef, wheel, onMenu]);

	const icon = g.icon[expanded ? "open" : "closed"];
	const toggle = (
		<button
			ref={toggleRef}
			type="button"
			aria-label={expanded ? "Close menu" : "Open menu"}
			aria-expanded={expanded}
			aria-controls={MENU_ID}
			onClick={() => (expanded ? close(false) : open())}
			className="lp-tb-toggle absolute z-[1] block cursor-pointer [-webkit-tap-highlight-color:transparent]"
			style={{ left: icon.x + icon.w / 2 - TOGGLE / 2, top: icon.y + icon.h / 2 - TOGGLE / 2, width: TOGGLE, height: TOGGLE }}
		/>
	);
	/* the logo (site: a hash link; a plain click closes an open menu without focusing the toggle, then scrolls) */
	const onLogo = (e: MouseEvent<HTMLAnchorElement>) =>
		hashClick(e, () => {
			close(false);
			actions.scrollTo("hero");
		});
	/* "Frame 241" (268 x 198.45): Frame 15 holding Frame 1's four links (a list), then 26 below it Frame 16 holding the
	   button. A link closes the menu on any click (site x(false): focus goes to the section a plain click scrolls to). */
	const items = (
		<div className="flex w-[268px] flex-col items-start gap-[26px]">
			<div className="flex w-[268px] items-center">
				<ul className="m-0 flex list-none flex-col items-start gap-[20px] p-0">
					{LINKS.map(([label, key, id], i) => (
						<li key={key}>
							<NavLink
								label={label}
								id={id}
								width={LINK_WIDTH.menu[i]}
								active={current === key}
								item
								onClick={() => close(false)}
								go={() => actions.scrollTo(key)}
							/>
						</li>
					))}
				</ul>
			</div>
			<div data-menu-item="" className="flex w-[268px] items-center">
				<LandingButton
					label="Get started"
					size="sm"
					labelWidth={SM_LABEL}
					onClick={() => {
						close(true);
						actions.signup();
					}}
				/>
			</div>
		</div>
	);
	const menuBox = (
		<div id={MENU_ID} hidden={!shown} className="absolute" style={{ left: g.menu.left, top: g.menu.top }}>
			{items}
		</div>
	);

	if (layout === "phone") {
		const size = shown ? g.open : g.closed;
		return (
			<nav aria-label="Main" className="lp-taskbar absolute top-[26px]" data-expanded={expanded ? "" : undefined} style={{ left: g.left }}>
				<div ref={panelRef} className="relative rounded-[10.752px] bg-[#1a1d31]" style={{ width: size.w, height: size.h }}>
					{/* Frame 14 (1:2354 closed, 1:2377 open: the same layer, 0.09 px apart) holds the logo, the hamburger and the X */}
					<div className="absolute" style={{ left: shown ? 9.9098 : 10, top: 12, width: 310.1804, height: shown ? 22.2656 : 21.8993 }}>
						<TaskbarLogo style={{ left: 0, top: shown ? 0.1832 : 0 }} onClick={onLogo} />
						<TbIcon kind="open" x={278.2585} y={3.8559} />
						<TbIcon kind="close" x={287.2585} y={0} />
					</div>
					{toggle}
					{menuBox}
				</div>
			</nav>
		);
	}
	return (
		<nav aria-label="Main" className="lp-taskbar absolute top-[26px]" data-expanded={expanded ? "" : undefined} style={{ left: g.left }}>
			<div ref={panelRef} className="relative w-[650px] rounded-[10.752px] bg-[#1a1d31]" style={{ height: shown ? g.open.h : g.closed.h }}>
				{/* The open variant's own 630 x 45.9 bar ("Tablet taskbar" 1:2410, #1a1d31, r 10.752: the panel's colour) */}
				{shown && <div className="absolute top-[12px] left-[10px] h-[45.8993px] w-[630px] rounded-[10.752px] bg-[#1a1d31]" />}
				{/* its Frame 14 1:2411: the logo and the X (gap 495) */}
				<div className="absolute top-[12px] left-[10px] h-[45.8993px] w-[630px]">
					<div className="absolute top-[12px] left-[11.2363px] h-[22.2656px] w-[607.5273px]">
						<TaskbarLogo variant="open" style={{ left: 0, top: 0.1832 }} onClick={onLogo} />
						<TbIcon kind="close" x={585.2585} y={0} />
					</div>
				</div>
				{/* the closed bar's Frame 14 1:2445: the logo and the hamburger (gap 495). The two logos sit 12 px apart in Figma's
				    two variants; they cross-fade with the icons (the site's bar keeps one logo, so it has no such move). */}
				<div className="absolute top-[12px] left-[16.4098px] h-[21.8993px] w-[617.1804px]">
					<TaskbarLogo variant="closed" style={{ left: 0, top: 0 }} onClick={onLogo} />
					<TbIcon kind="open" x={585.2585} y={3.8559} />
				</div>
				{toggle}
				{menuBox}
			</div>
		</nav>
	);
}

/* ───────────────────────────── Nav scrolling ───────────────────────────── */

/** the running nav scroll: its scroller, and what ends its promise (it was stopped: a newer nav scroll, a step through the history) */
let running: { scroller: HTMLElement; end: () => void } | null = null;

/**
 * A nav scroll (site O()): smoothScrollTo's duration (min(1000, max(450, 400 + 0.06 x px)) ms), ease-in-out cubic, a jump
 * with motion off, stopped by a wheel, a touch or a scrolling key. One at a time, as on the site (a click during a nav
 * scroll cancels the running one: cancelAnimationFrame(C)): smoothScrollTo stops the scroll running on the same scroller
 * (its frame loop and its listeners go at once, motion.ts N6) and that one's promise resolves. Resolves when it ends or
 * is stopped.
 */
export function navScrollTo(scroller: HTMLElement, top: number): Promise<void> {
	stopNavScroll();
	return new Promise<void>((resolve) => {
		const run = {
			scroller,
			end: () => {
				if (running === run) running = null;
				resolve();
			},
		};
		running = run;
		smoothScrollTo(scroller, top).then(run.end, run.end);
	});
}

/**
 * Stops the running nav scroll where it is (a step through the history: the router puts the page back). smoothScrollTo
 * stops the scroll running on a scroller when it is called again on it, and a scroll to where the page already is only
 * writes that same place (no scroll, no event): that call is the stop.
 */
export function stopNavScroll(): void {
	const run = running;
	if (!run) return;
	running = null;
	void smoothScrollTo(run.scroller, run.scroller.scrollTop);
	run.end();
}

/* ───────────────────────────── The smooth wheel ───────────────────────────── */

/** The page's smooth wheel, as the page and the header use it */
export interface SmoothWheel {
	/** drop a wheel scroll in progress where it is (a nav scroll takes over; site: lenis.scrollTo(.., { immediate, force })) */
	stop(): void;
	/** while the menu is open the wheel does nothing (site: lenis.stop() / start()) */
	setPaused(paused: boolean): void;
	/** the smooth wheel is running (a desktop pointer, motion allowed, set up): it takes every wheel over the page */
	engaged(): boolean;
}

interface WheelEngine extends Omit<SmoothWheel, "engaged"> {
	destroy(): void;
}

/**
 * A wheel that scrolls precisely on its own: a trackpad (or a free-spinning mouse wheel) sends many small pixel steps,
 * already smooth, with the OS's own momentum. Chrome, Edge and Safari report a classic mouse-wheel notch as wheelDelta
 * 120 (or a multiple); anything else in pixels is precise. Those are left to the browser, so trackpads and touch scroll
 * natively (the owner's brief 2026-12-06: "trackpads / touch must feel native"); the smooth wheel only glides notches.
 * Without wheelDelta (Firefox, jsdom) a wheel counts as a notch, as before.
 */
export function isPreciseWheel(e: WheelEvent): boolean {
	if (e.deltaMode !== 0) return false;
	const legacy = (e as WheelEvent & { wheelDeltaY?: number }).wheelDeltaY;
	if (typeof legacy !== "number" || !Number.isFinite(legacy) || legacy === 0) return false;
	return Math.abs(legacy) % 120 !== 0;
}

/** Lenis's damping: x moves towards y by 1 - e^(-lambda dt) */
export function damp(x: number, y: number, lambda: number, dt: number): number {
	const t = 1 - Math.exp(-lambda * dt);
	return (1 - t) * x + t * y;
}

/**
 * The site's Lenis 1.x as configured there (wheel only), on a scroll container: each wheel moves a target (whole px,
 * within the scroll range) by its delta (lines x 100/6, pages x the window's height); every frame the scroll moves
 * towards the target by 1 - e^(-6 dt) (lerp 0.1 at 60 fps) and stops when it rounds to it. A ctrl-wheel (zoom), a
 * sideways wheel and a trackpad's precise wheel (isPreciseWheel) are left to the browser. Anything else that scrolls the page (keys, find in page, focus, a nav scroll, a
 * touch) takes over at once: the next frame sees the page where something else put it and lets go.
 */
export function createSmoothWheel(el: HTMLElement): WheelEngine {
	let target = el.scrollTop;
	let animated = el.scrollTop;
	let running = false;
	let paused = false;
	let raf = 0;
	let lastTime = 0;
	/* where this engine last left the page, as the browser stored it */
	let written = Number.NaN;
	const lambda = SMOOTH_WHEEL.lerp * 60;

	const stop = () => {
		if (raf) cancelAnimationFrame(raf);
		raf = 0;
		running = false;
		lastTime = 0;
		written = Number.NaN;
		target = animated = el.scrollTop;
	};
	const tick = (time: number) => {
		raf = 0;
		if (!running) return;
		if (!Number.isNaN(written) && Math.abs(el.scrollTop - written) > 1) {
			stop();
			return;
		}
		const dt = lastTime ? (time - lastTime) / 1000 : 1 / 60;
		lastTime = time;
		animated = damp(animated, target, lambda, dt);
		let done = false;
		if (Math.round(animated) === target) {
			animated = target;
			done = true;
		}
		el.scrollTo({ top: animated, behavior: "instant" });
		written = el.scrollTop;
		if (done) {
			running = false;
			lastTime = 0;
			written = Number.NaN;
			return;
		}
		raf = requestAnimationFrame(tick);
	};
	const onWheel = (e: WheelEvent) => {
		if (e.ctrlKey) return;
		if (paused) {
			e.preventDefault();
			return;
		}
		/* a trackpad scrolls natively; a glide still running lets go where it is so the two never pull against each other */
		if (isPreciseWheel(e)) {
			if (running) stop();
			return;
		}
		const unit = e.deltaMode === 1 ? WHEEL_LINE : e.deltaMode === 2 ? window.innerHeight : 1;
		const delta = e.deltaY * unit * SMOOTH_WHEEL.wheelMultiplier;
		if (delta === 0) return;
		e.preventDefault();
		if (!running) target = animated = el.scrollTop;
		const limit = Math.max(0, el.scrollHeight - el.clientHeight);
		const next = Math.min(limit, Math.max(0, Math.round(target + delta)));
		if (next === target) return;
		target = next;
		if (!running) {
			running = true;
			lastTime = 0;
			written = Number.NaN;
			raf = requestAnimationFrame(tick);
		}
	};
	const onKey = (e: KeyboardEvent) => {
		if (running && SCROLL_KEYS.includes(e.key)) stop();
	};
	const onPointer = (e: PointerEvent) => {
		if (running && (e.pointerType === "touch" || e.button === 1)) stop();
	};
	const onTouch = () => {
		if (running) stop();
	};
	el.addEventListener("wheel", onWheel, { passive: false });
	el.addEventListener("pointerdown", onPointer);
	el.addEventListener("touchstart", onTouch, { passive: true });
	window.addEventListener("keydown", onKey);
	return {
		stop,
		setPaused(p) {
			paused = p;
			if (p && running) stop();
		},
		destroy() {
			stop();
			el.removeEventListener("wheel", onWheel);
			el.removeEventListener("pointerdown", onPointer);
			el.removeEventListener("touchstart", onTouch);
			window.removeEventListener("keydown", onKey);
		},
	};
}

/**
 * The page's smooth wheel (site: Lenis, loaded at idle once the page is up): on only while the visitor's pointer is a
 * mouse or trackpad that hovers ((hover: hover) and (pointer: fine)) and motion is allowed, both followed live. Returns a
 * stable handle.
 */
export function useSmoothWheel(scrollerRef: RefObject<HTMLElement | null>): SmoothWheel {
	const engine = useRef<WheelEngine | null>(null);
	const paused = useRef(false);
	const [handle] = useState<SmoothWheel>(() => ({
		stop: () => engine.current?.stop(),
		setPaused: (p: boolean) => {
			paused.current = p;
			engine.current?.setPaused(p);
		},
		engaged: () => engine.current !== null,
	}));

	useEffect(() => {
		const el = scrollerRef.current;
		if (!el || typeof window === "undefined" || typeof window.matchMedia !== "function") return;
		const pointer = window.matchMedia(SMOOTH_WHEEL.query);
		const wanted = () => pointer.matches && motionAllowed();
		const sync = () => {
			if (wanted()) {
				if (!engine.current) {
					engine.current = createSmoothWheel(el);
					engine.current.setPaused(paused.current);
				}
			} else if (engine.current) {
				engine.current.destroy();
				engine.current = null;
			}
		};
		let idle = 0;
		let timer = 0;
		if (wanted()) {
			if (typeof window.requestIdleCallback === "function") idle = window.requestIdleCallback(sync, { timeout: SMOOTH_WHEEL.idleTimeout });
			else timer = window.setTimeout(sync, SMOOTH_WHEEL.fallbackDelay);
		}
		const onPointerChange = () => sync();
		if (typeof pointer.addEventListener === "function") pointer.addEventListener("change", onPointerChange);
		else pointer.addListener(onPointerChange);
		const stopReduce = onReducedMotionChange(sync);
		return () => {
			if (idle && typeof window.cancelIdleCallback === "function") window.cancelIdleCallback(idle);
			window.clearTimeout(timer);
			if (typeof pointer.removeEventListener === "function") pointer.removeEventListener("change", onPointerChange);
			else pointer.removeListener(onPointerChange);
			stopReduce();
			engine.current?.destroy();
			engine.current = null;
		};
	}, [scrollerRef]);

	return handle;
}
