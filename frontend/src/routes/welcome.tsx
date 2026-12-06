import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { type CSSProperties, type MouseEvent, type ReactNode, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import "../app/landing/landing.css";
import { canvasScale, FRAME, layoutFor, SECTION_TOP, type SectionKey, sideWidth } from "../app/landing/frames";
import { motionAllowed } from "../app/landing/motion";
import { HEADER_OFFSET, HeaderBoundary, isPlainClick, LandingNav, type LandingNavHandle, navScrollTo, stopNavScroll, useSmoothWheel } from "../app/landing/Nav";
import { Community } from "../app/landing/sections/Community";
import { EarlyMomentum } from "../app/landing/sections/EarlyMomentum";
import { Faq } from "../app/landing/sections/Faq";
import { Features } from "../app/landing/sections/Features";
import { Footer } from "../app/landing/sections/Footer";
import { Hero } from "../app/landing/sections/Hero";
import { HowItWorks } from "../app/landing/sections/HowItWorks";
import { Problem } from "../app/landing/sections/Problem";
import { SectionBoundary } from "../app/landing/SectionBoundary";
import type { LandingActions, SectionProps } from "../app/landing/types";
import { PAGE_BG, SideContext } from "../app/landing/ui";
import { useAuth } from "../context/AuthContext";

export const Route = createFileRoute("/welcome")({
	component: LandingPage,
});

const CONTACT = "hello@stakstocks.com";

type SectionEntry = readonly [SectionKey, (props: SectionProps) => ReactNode];

/** The page's sections in <main>, top to bottom (Figma's order in every frame). */
const MAIN_SECTIONS: readonly SectionEntry[] = [
	["hero", Hero],
	["problem", Problem],
	["howItWorks", HowItWorks],
	["features", Features],
	["earlyMomentum", EarlyMomentum],
	["faq", Faq],
	["community", Community],
];
/** The footer, after <main> (outside it, as on the site). */
const FOOTER_SECTION: SectionEntry = ["footer", Footer];

/** The id of the page's main landmark (the skip link's target) */
const MAIN_ID = "main";

/** What the canvas is drawn at for a window `w` x `h`: the width it was measured at, its scale and its side areas */
interface View {
	w: number;
	s: number;
	side: number;
}
const viewOf = (w: number, h: number): View => ({ w, s: canvasScale(w, h), side: sideWidth(w, h) });
/** The window height assumed before anything is measured (no window: server render) */
const DEFAULT_HEIGHT = 900;

/** The scale of the canvas in a scroll container (its clientWidth / clientHeight, as the page measures it) */
const scaleIn = (el: HTMLElement) => canvasScale(el.clientWidth, el.clientHeight);

/**
 * The marketing landing page: the owner's NEDU-WEBSITE design (Figma YYfzsWLXL9Kd7ZRbTnyJXr, picked 2026-11-28), drawn
 * in app/landing/. One of three fixed-width Figma frames (phone 390 below 600 px, tablet 810 up to 1024 px, desktop 1400
 * above), scaled by frames.ts canvasScale: phones, tablets and laptops up to 1400 fill the window's width; wider, the
 * desktop frame keeps its designed size, centred, and grows evenly only past 2560 (the owner's pick of 2026-12-06, BRIEF
 * N17). The side areas left and right of the canvas are the page colour; the canvas tells its sections their width
 * (SideContext in frame px, and, only when there are any, --lp-side and data-bleed; whatever reads --lp-side falls back to
 * 0px) so glows, the Community photo rows and the footer's line run on to the window's edges. Without side areas the
 * canvas and its wrapper are exactly what they were before. The page scrolls inside its own container. The header (app/landing/Nav.tsx) sits
 * outside the scaled canvas so it stays at the top of the window, as on the owner's test site, scaled like the canvas.
 *
 * The page's outline is the test site's (PARITY.md "Shell and header", owner 2026-11-29: "the test site decides
 * everything else"): "Skip to content" first, then the header (the banner), then <main id="main"> holding the seven
 * sections inside the canvas, then the footer; routes/__root.tsx wraps the page in a plain div so this main is the
 * page's only one. Every scroll to a section puts its #id in the URL through the router, so Back / Forward walk the
 * sections and a link can be copied, as on the site.
 */
function LandingPage() {
	const { user, loading, onboardingCompleted } = useAuth();
	const navigate = useNavigate();
	const scrollRef = useRef<HTMLDivElement>(null);
	const canvasRef = useRef<HTMLDivElement>(null);
	const mainRef = useRef<HTMLElement>(null);
	const navRef = useRef<LandingNavHandle>(null);
	const wheel = useSmoothWheel(scrollRef);
	const [view, setView] = useState<View>(() =>
		typeof window !== "undefined" ? viewOf(window.innerWidth, window.innerHeight) : viewOf(FRAME.desktop.width, DEFAULT_HEIGHT),
	);

	useEffect(() => {
		if (!loading && user) {
			// Onboarding's Welcome step sends its Back here with this history-state mark (routes/onboarding.tsx): a signed-in
			// person who has not finished onboarding stays on the landing page then, instead of being forwarded straight
			// back to the step they just left (user ruling 2026-10-18). Every other arrival forwards as before.
			const fromOnboarding = typeof window !== "undefined" && (window.history.state as { fromOnboarding?: boolean } | null)?.fromOnboarding === true;
			if (!fromOnboarding) navigate({ to: onboardingCompleted ? "/" : "/onboarding" });
		}
	}, [user, loading, navigate, onboardingCompleted]);

	useEffect(() => {
		/* Measure the scroll container's clientWidth - NOT window.innerWidth - so the canvas is sized to the area the
		   visitor actually sees (innerWidth includes a vertical scrollbar). ResizeObserver also catches scrollbar and OS zoom
		   changes, not just window resizes. The height only matters past 2560 wide (canvasScale): a change that leaves the
		   scale and the side areas as they were (a phone browser's bars sliding in and out) keeps the same state, so the
		   page does not re-render for it. */
		const compute = () => {
			const el = scrollRef.current;
			const next = el ? viewOf(el.clientWidth, el.clientHeight) : viewOf(window.innerWidth, window.innerHeight);
			setView((v) => (v.w === next.w && v.s === next.s && v.side === next.side ? v : next));
		};
		compute();
		window.addEventListener("resize", compute);
		const ro = typeof ResizeObserver !== "undefined" && scrollRef.current ? new ResizeObserver(compute) : null;
		if (ro && scrollRef.current) ro.observe(scrollRef.current);
		return () => {
			window.removeEventListener("resize", compute);
			if (ro) ro.disconnect();
		};
	}, []);

	/* While the landing is up, the document takes the page colour (site: html background and <meta name="theme-color">
	   #0a1020; the app's are black and #0b1121): Nav.css html.lp-page. Both are put back on leaving. */
	useEffect(() => {
		const root = document.documentElement;
		root.classList.add("lp-page");
		let meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]');
		const created = !meta;
		if (!meta) {
			meta = document.createElement("meta");
			meta.name = "theme-color";
			document.head.append(meta);
		}
		const before = meta.content;
		meta.content = PAGE_BG;
		return () => {
			root.classList.remove("lp-page");
			if (created) meta.remove();
			else meta.content = before;
		};
	}, []);

	/* The router keeps, per history entry, where each scroller was when the entry was left (Back, Forward and a reload go
	   back there: src/main.tsx scrollRestoration), from the scroll events it has seen since it last drew a page. A jump
	   (motion off) can scroll before the router has drawn the entry it belongs to, and that event is then forgotten, so
	   the page tells the router where it is at each moment an entry is left: its own pushes (below), a step through the
	   history and a reload (capture: before the router's own listeners), and sign-up. A step through the history also
	   stops a nav scroll still running (the router puts the page back). */
	const reportScroll = useCallback(() => {
		scrollRef.current?.dispatchEvent(new Event("scroll"));
	}, []);
	/* a hash push waiting for the first frame after its click to be drawn (goTo below); a newer scroll, a step through
	   the history, sign-up and leaving call it off */
	const pendingPush = useRef({ frame: 0, task: 0 });
	const cancelPush = useCallback(() => {
		const p = pendingPush.current;
		if (p.frame) cancelAnimationFrame(p.frame);
		if (p.task) window.clearTimeout(p.task);
		pendingPush.current = { frame: 0, task: 0 };
	}, []);
	useEffect(() => {
		const onPop = () => {
			cancelPush();
			reportScroll();
			stopNavScroll();
		};
		window.addEventListener("popstate", onPop, true);
		window.addEventListener("pagehide", reportScroll, true);
		return () => {
			cancelPush();
			window.removeEventListener("popstate", onPop, true);
			window.removeEventListener("pagehide", reportScroll, true);
		};
	}, [reportScroll, cancelPush]);

	const layout = layoutFor(view.w);
	const frame = FRAME[layout];
	const scale = view.s;
	const side = view.side;

	/* The canvas is scaled with a transform, which does not change its layout box, so the wrapper takes the scaled height.
	   The canvas's own height follows its content (the FAQ grows as answers open), starting from the Figma frame's. */
	const [canvasHeight, setCanvasHeight] = useState(frame.height);
	useLayoutEffect(() => {
		const el = canvasRef.current;
		if (!el) return;
		const update = () => setCanvasHeight(el.offsetHeight || FRAME[layout].height);
		update();
		const ro = typeof ResizeObserver !== "undefined" ? new ResizeObserver(update) : null;
		ro?.observe(el);
		return () => ro?.disconnect();
	}, [layout]);

	/**
	 * The test site's hash-link click (SiteNav): the target's #id goes into the URL (a new history entry, only when the
	 * URL shows another hash), then the nav scroll, then the target takes focus without scrolling. The URL goes through
	 * the router, which neither restores a place nor scrolls the hash into view for this entry (resetScroll /
	 * hashScrollIntoView false, both kept in the entry, so Back and a reload never scroll it into view either: they
	 * return to where the page was) and keeps the entry's history state (Onboarding's fromOnboarding mark) and search.
	 *
	 * With motion on the push waits until the first frame after the click has been drawn (the task after that frame):
	 * the router redraws the page's root on a push (4-12 ms on a production build, 30-70 ms on the dev server with its
	 * devtools), and done inside the click, or in that frame, that work held back the frame that marks the link
	 * (measured: the mark landed one or two frames after the site's). That first frame moves the scroll by less than a
	 * pixel (ease-in), so the entry being left is still filed at the click's place (reported at the click and again just
	 * before the push). With motion off the jump is at once, so the push is too.
	 */
	const goTo = useCallback(
		(target: HTMLElement | null, top: number, key: SectionKey | null) => {
			const el = scrollRef.current;
			if (!el) return;
			cancelPush();
			const hash = target?.id;
			if (hash && window.location.hash !== `#${hash}`) {
				const path = window.location.pathname;
				const push = () => {
					pendingPush.current = { frame: 0, task: 0 };
					if (window.location.pathname !== path || window.location.hash === `#${hash}`) return;
					reportScroll();
					void navigate({ hash, hashScrollIntoView: false, resetScroll: false, search: true, state: (s) => s });
				};
				reportScroll();
				if (motionAllowed()) {
					pendingPush.current.frame = requestAnimationFrame(() => {
						pendingPush.current = { frame: 0, task: window.setTimeout(push, 0) };
					});
				} else push();
			}
			/* The test site's nav scroll (SiteNav O()): eased in-out over 450-1000 ms by distance and stopped by a wheel, a
			   touch or a scrolling key; a wheel scroll in progress gives way; the link is marked at once and the header stays
			   while it runs */
			wheel.stop();
			const done = navScrollTo(el, top);
			navRef.current?.navScroll(key, done);
			if (target) {
				if (!target.hasAttribute("tabindex")) {
					target.setAttribute("tabindex", "-1");
					target.style.outline = "none";
				}
				target.focus({ preventScroll: true });
			}
		},
		[navigate, reportScroll, cancelPush, wheel],
	);

	const scrollTo = useCallback(
		(key: SectionKey) => {
			const el = scrollRef.current;
			if (!el) return;
			const active = layoutFor(el.clientWidth);
			const s = scaleIn(el);
			/* The section's place in the active canvas (it moves when FAQ answers open); the Figma frame's when nothing was
			   laid out (jsdom), and for the hero, which is always at the top. */
			const section = canvasRef.current?.querySelector<HTMLElement>(`[data-section="${key}"]`) ?? null;
			const top = section && section.offsetTop > 0 ? section.offsetTop : SECTION_TOP[active][key];
			/* the section's top lands under the header (the site's scroll-padding-top, 66 / 72 frame px), home at 0 */
			goTo(section, key === "hero" ? 0 : (top - HEADER_OFFSET[active]) * s, key);
		},
		[goTo],
	);

	/* "Skip to content" (site: the same hash-link click to #main): main takes focus; the page scrolls to main's top under
	   the header, which is the top of the page */
	const onSkip = useCallback(
		(e: MouseEvent<HTMLAnchorElement>) => {
			if (!isPlainClick(e)) return;
			e.preventDefault();
			const el = scrollRef.current;
			const main = mainRef.current;
			if (!el || !main) return;
			const s = scaleIn(el);
			goTo(main, Math.max(0, (main.offsetTop - HEADER_OFFSET[layoutFor(el.clientWidth)]) * s), null);
		},
		[goTo],
	);

	const actions = useMemo<LandingActions>(
		() => ({
			signup: () => {
				cancelPush();
				reportScroll();
				navigate({ to: "/signup" });
			},
			scrollTo,
			email: () => {
				window.location.href = `mailto:${CONTACT}`;
			},
			subscribe: (email: string) => {
				if (!email) return;
				window.location.href = `mailto:${CONTACT}?subject=Newsletter%20signup&body=${encodeURIComponent(email)}`;
			},
		}),
		[navigate, reportScroll, cancelPush, scrollTo],
	);

	const section = ([key, Section]: SectionEntry) => (
		<SectionBoundary key={`${layout}-${key}`} layout={layout} section={key}>
			<Section layout={layout} actions={actions} />
		</SectionBoundary>
	);

	/* scroll-padding-top: what the browser keeps clear under the header when it scrolls focus or a found word into view
	   (site: 72 px, 66 px on its desktop header), in frame px. The height is the window's dynamic height (Nav.css
	   .landing-scroll: 100dvh, 100vh where dvh is unknown), so a phone browser's bars never hide the page's bottom. */
	return (
		<div
			ref={scrollRef}
			className="landing-scroll"
			style={{ background: PAGE_BG, overflowY: "auto", overflowX: "hidden", scrollPaddingTop: HEADER_OFFSET[layout] * scale }}
		>
			<a href={`#${MAIN_ID}`} className="lp-skip" style={{ "--lp-scale": scale } as CSSProperties} onClick={onSkip}>
				Skip to content
			</a>
			<HeaderBoundary key={layout}>
				<LandingNav ref={navRef} layout={layout} scale={scale} actions={actions} scrollerRef={scrollRef} wheel={wheel} />
			</HeaderBoundary>
			{/* The wrapper clips at the window's edges and centres the canvas, whose side areas show the page colour behind it.
			    With side areas it clips with overflow: clip, not hidden: the sections then let their glows and rows run sideways
			    past the frame, and a clip is no scroll box, so nothing (a focused element past the edge) can scroll the page
			    sideways. Without them (phones, tablets, laptops up to 1400) nothing runs past the window and it stays hidden, as
			    it always was: clip there changed how Chrome rasterised the scaled-down canvas (1-level differences in the hero
			    glows at 1280 x 800, measured 2026-12-06, big-1206/progress.md). */}
			<div
				className="landing-wrapper"
				style={{ width: "100%", height: canvasHeight * scale, overflow: side > 0 ? "clip" : "hidden", display: "flex", justifyContent: "center", alignItems: "flex-start" }}
			>
				<div
					ref={canvasRef}
					className="landing-canvas"
					data-layout={layout}
					data-bleed={side > 0 ? "" : undefined}
					style={
						{
							width: frame.width,
							position: "relative",
							flexShrink: 0,
							display: "flex",
							flexDirection: "column",
							background: PAGE_BG,
							transform: `scale(${scale})`,
							transformOrigin: "top center",
							...(side > 0 ? { "--lp-side": `${side}px` } : {}),
						} as CSSProperties
					}
				>
					<SideContext.Provider value={side}>
						{/* A flex column of the frame's width, not positioned: the sections lie exactly as they did in the canvas, and
						    their offsetTop stays measured from the canvas (scrollTo above) */}
						<main ref={mainRef} id={MAIN_ID} tabIndex={-1} style={{ display: "flex", flexDirection: "column", width: frame.width, flexShrink: 0, outline: "none" }}>
							{MAIN_SECTIONS.map(section)}
						</main>
						{section(FOOTER_SECTION)}
					</SideContext.Provider>
				</div>
			</div>
		</div>
	);
}
