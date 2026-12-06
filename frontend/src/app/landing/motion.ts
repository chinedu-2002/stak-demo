/**
 * The landing's motion: the owner's test site (stak-website-test.vercel.app, its SiteNav module and inline CSS) copied
 * value for value, on the owner's pick of 2026-11-28 ("Copy the test site's motion": the hero's entrance, sections
 * revealing as you scroll, the 50M+ / 30M+ count-up, the How It Works card stack looping, the bubble and photo rows
 * drifting, the nav marking the current section; everything comes to rest exactly on the Figma frames, and nothing
 * moves for visitors who turn motion off). Since the owner's word of 2026-12-06 (BRIEF N15: "it should be active always
 * and running") the loops and drifts never pause for the mouse or for leaving the view: only a hidden tab, and for the
 * rows a keyboard user's focus, hold them. MOTION.md in .claude/tools/landing-2026-11 quotes the source of every value
 * and says which section element takes which piece.
 *
 * Distances are frame pixels (the canvas's scale transform does the rest). The page scrolls inside `.landing-scroll`,
 * which fills the window, so viewport rectangles and IntersectionObservers with the default root behave as on the site
 * for zero or inward margins; an outward margin (the marquees' half window) needs the scroller as its root, because the
 * default root clips the target to the scroller first. The one place that measures sizes (the count-up) divides by the
 * canvas scale. Reveals, count-ups and the hero play once per page load: a layout switch remounts the sections but not
 * the scroll container, which keys what has played.
 */
import { type CSSProperties, createElement, type FocusEvent, type HTMLAttributes, type ReactNode, useCallback, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";
import { flushSync } from "react-dom";
import type { Layout, SectionKey } from "./frames";
import "./motion.css";

/* ───────────────────────────── Values (the site's constants module, smooth-scroll.CC_Vx9pj.js) ───────────────────────────── */

/** The site's easings (its `o` export) */
export const EASE = {
	reveal: "cubic-bezier(0.22, 1, 0.36, 1)",
	out: "cubic-bezier(0, 0, 0.58, 1)",
	coinRise: "cubic-bezier(0, 0, 0, 1)",
	beam: "cubic-bezier(0.37, 0, 0.63, 1)",
	deckExit: "cubic-bezier(0.55, 0, 0.75, 0.6)",
	deckMove: "cubic-bezier(0.22, 1, 0.36, 1)",
	/** Tailwind's ease-out, which the site's links and header use */
	tailwindOut: "cubic-bezier(0, 0, 0.2, 1)",
} as const;

/** Scroll reveals: duration and group stagger (s), line stagger (s), the trigger line (% from the bottom), rises (frame px) */
export const REVEAL = { duration: 0.6, stagger: 0.4, lineStagger: 0.08, fromBottom: 12, rise: 16, riseFar: 40 } as const;

/** The 50M+ / 30M+ count-up: 0 to the number over 2.2 s on the reveal easing */
export const COUNT_UP = { duration: 2.2, from: 0 } as const;

/** Nav-link scrolling: min(max, max(min, base + |distance| x msPerPx)) ms, ease-in-out cubic */
export const SCROLL = { minMs: 450, maxMs: 1000, baseMs: 400, msPerPx: 0.06 } as const;

/**
 * The How It Works deck loop (s; exitTravel in deck units, 1 unit = front card width / 122.281). `threshold` is the
 * site's (it ran the deck only while 35% of it was in view); ours starts once the deck is within `startMargin` of the
 * view and then never stops for leaving it (owner 2026-12-06, BRIEF N15). `late` (ms): a step whose timer fires later
 * than this (a stalled main thread) carries on from that moment instead of rushing the missed steps.
 */
export const DECK = {
	hold: 1.4,
	firstHold: 1.8,
	tap: 0.22,
	savedHold: 1.3,
	savedGap: 0.2,
	exit: 0.6,
	move: 0.6,
	enter: 0.5,
	exitTravel: 120,
	saveEvery: 2,
	threshold: 0.35,
	startMargin: "100% 0px",
	late: 200,
} as const;

/** Where a loop starts (the marquees and the deck): once it is within one window of the view, inside the page's scroller */
const START_MARGIN = "100% 0px";

/** The hero entrance: failsafe and font wait (ms), the scene's visibility threshold, the beam and text timings (s, frame px) */
export const HERO = {
	failsafeMs: 4000,
	fontWaitMs: 1500,
	sceneThreshold: 0.25,
	beamDelay: 0.1,
	beamDuration: 0.4,
	textDuration: 0.55,
	textRise: 16,
	/** the bloom's nine opacity steps (--hero-b0 ... --hero-b8); the last is its rest (--hero-bloom-end) */
	bloom: [0, 0.0089, 0.0331, 0.0623, 0.078, 0.0699, 0.0472, 0.0272, 0.0198],
} as const;

export type HeroCoin = "twitch" | "nvidia" | "google" | "shopify" | "apple" | "amazon";

/** Each coin: delay, rise duration and fade duration (s), and how far below its rest it starts (% of its own height) */
export const HERO_COINS: Record<HeroCoin, { delay: number; duration: number; fade: number; rise: number }> = {
	twitch: { delay: 1.189, duration: 1.25, fade: 0.5, rise: 285.78 },
	nvidia: { delay: 0.4, duration: 0.95, fade: 0.38, rise: 148.842 },
	google: { delay: 1.381, duration: 1.25, fade: 0.5, rise: 117.6146 },
	shopify: { delay: 0.901, duration: 1.25, fade: 0.5, rise: 178.0357 },
	apple: { delay: 0.775, duration: 1.25, fade: 0.5, rise: 111.8361 },
	amazon: { delay: 1.027, duration: 1.25, fade: 0.5, rise: 117.3678 },
};

/** The hero's four text blocks rise in this order (s after the fonts are ready) */
export const HERO_TEXT_DELAY = { pill: 0, title: 0.05, body: 0.35, cta: 0.45 } as const;

/**
 * The drifting rows: the site's duration per row (the same in every layout) and its distance, one period of the row as
 * each Figma frame draws it (desktop bubbles 5 x 263.219, tablet / phone 5 x 208.062; photo tiles 367 / 289.2231 /
 * 219.5122 a step). Negative moves left.
 */
export const MARQUEE = {
	earlyMomentum: {
		top: { duration: 43.87, distance: { desktop: -1316.095, tablet: -1040.31, phone: -1040.31 } },
		middle: { duration: 33.75, distance: { desktop: -1316.095, tablet: -1040.31, phone: -1040.31 } },
		bottom: { duration: 48.74, distance: { desktop: -1316.095, tablet: -1040.31, phone: -1040.31 } },
	},
	community: {
		stak: { duration: 48.93, distance: { desktop: -1468, tablet: -1156.8926, phone: -878.049 } },
		it: { duration: 47.05, distance: { desktop: 1835, tablet: 1446.1157, phone: 1097.5612 } },
		up: { duration: 67.96, distance: { desktop: -1835, tablet: -1446.1157, phone: -1097.5612 } },
	},
} as const satisfies Record<string, Record<string, { duration: number; distance: Record<Layout, number> }>>;

/* ───────────────────────────── Reduced motion ───────────────────────────── */

const REDUCE_QUERY = "(prefers-reduced-motion: reduce)";

function reduceQuery(): MediaQueryList | null {
	return typeof window !== "undefined" && typeof window.matchMedia === "function" ? window.matchMedia(REDUCE_QUERY) : null;
}

/** True when the visitor asks for reduced motion (read live, as the site does) */
export function prefersReducedMotion(): boolean {
	return reduceQuery()?.matches ?? false;
}

/** True when motion may run */
export function motionAllowed(): boolean {
	return !prefersReducedMotion();
}

/** Calls back with `reduced` whenever the setting changes; returns the unsubscribe */
export function onReducedMotionChange(listener: (reduced: boolean) => void): () => void {
	const mq = reduceQuery();
	if (!mq) return () => {};
	const handler = (e: MediaQueryListEvent) => listener(e.matches);
	if (typeof mq.addEventListener === "function") {
		mq.addEventListener("change", handler);
		return () => mq.removeEventListener("change", handler);
	}
	mq.addListener(handler);
	return () => mq.removeListener(handler);
}

const subscribeReduced = (onChange: () => void) => onReducedMotionChange(() => onChange());

/** Whether motion may run, live (re-renders when the visitor changes the setting) */
export function useMotionAllowed(): boolean {
	return useSyncExternalStore(subscribeReduced, motionAllowed, () => false);
}

/* ───────────────────────────── Easing ───────────────────────────── */

/** A CSS cubic-bezier as a function of progress, solved as the site's own helper does (Newton, then bisection) */
export function cubicBezier(x1: number, y1: number, x2: number, y2: number): (t: number) => number {
	const cx = 3 * x1;
	const bx = 3 * (x2 - x1) - cx;
	const ax = 1 - cx - bx;
	const cy = 3 * y1;
	const by = 3 * (y2 - y1) - cy;
	const ay = 1 - cy - by;
	const sampleX = (t: number) => ((ax * t + bx) * t + cx) * t;
	const sampleY = (t: number) => ((ay * t + by) * t + cy) * t;
	const slopeX = (t: number) => (3 * ax * t + 2 * bx) * t + cx;
	const solveX = (x: number) => {
		let t = x;
		for (let i = 0; i < 8; i++) {
			const err = sampleX(t) - x;
			if (Math.abs(err) < 1e-6) return t;
			const d = slopeX(t);
			if (Math.abs(d) < 1e-6) break;
			t -= err / d;
		}
		let lo = 0;
		let hi = 1;
		t = x;
		for (let i = 0; i < 40; i++) {
			const v = sampleX(t);
			if (Math.abs(v - x) < 1e-6) break;
			if (v < x) lo = t;
			else hi = t;
			t = (lo + hi) / 2;
		}
		return t;
	};
	return (t: number) => (t <= 0 ? 0 : t >= 1 ? 1 : sampleY(solveX(t)));
}

const easeReveal = cubicBezier(0.22, 1, 0.36, 1);

/* ───────────────────────────── The shared reveal observer ───────────────────────────── */

interface Watch {
	/** the element crossed the trigger line (12% above the window's bottom) */
	enter: () => void;
	/** reduced motion was switched on before it did */
	reduce?: () => void;
}

interface Watcher {
	io: IntersectionObserver;
	entries: Map<Element, Set<Watch>>;
	stopReduce: () => void;
}

/** One IntersectionObserver for every reveal and count-up on the page (site: D() and j(), rootMargin 0 0 -12% 0) */
let watcher: Watcher | null = null;

function dispose() {
	if (watcher && watcher.entries.size === 0) {
		watcher.io.disconnect();
		watcher.stopReduce();
		watcher = null;
	}
}

function getWatcher(): Watcher | null {
	if (watcher) return watcher;
	if (typeof IntersectionObserver === "undefined") return null;
	const entries = new Map<Element, Set<Watch>>();
	const io = new IntersectionObserver(
		(list) => {
			/* top to bottom, then left to right: the order the stagger delays are handed out in */
			list
				.filter((e) => e.isIntersecting)
				.sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top || a.boundingClientRect.left - b.boundingClientRect.left)
				.forEach((e) => {
					const set = entries.get(e.target);
					if (!set) return;
					entries.delete(e.target);
					io.unobserve(e.target);
					set.forEach((w) => w.enter());
				});
			dispose();
		},
		{ rootMargin: `0px 0px -${REVEAL.fromBottom}% 0px` },
	);
	const stopReduce = onReducedMotionChange((reduced) => {
		if (!reduced || !watcher || watcher.io !== io) return;
		const pending = [...entries.values()];
		entries.clear();
		io.disconnect();
		for (const set of pending) for (const w of set) w.reduce?.();
		dispose();
	});
	watcher = { io, entries, stopReduce };
	return watcher;
}

function watch(el: Element, w: Watch): () => void {
	const wt = getWatcher();
	if (!wt) return () => {};
	let set = wt.entries.get(el);
	if (!set) {
		set = new Set();
		wt.entries.set(el, set);
		wt.io.observe(el);
	}
	set.add(w);
	return () => {
		if (!watcher || watcher !== wt) return;
		const cur = wt.entries.get(el);
		if (!cur) return;
		cur.delete(w);
		if (cur.size === 0) {
			wt.entries.delete(el);
			wt.io.unobserve(el);
			dispose();
		}
	};
}

/** Below the fold when it mounts (site: getBoundingClientRect().top >= innerHeight at load); only those are hidden */
function belowFold(el: Element): boolean {
	return el.getBoundingClientRect().top >= window.innerHeight;
}

/* ───────────────────────────── Once per page load ───────────────────────────── */

/**
 * What has already played on one page (site: D() and j() arm once per load and its DOM never remounts). Ours remounts
 * every section when the window crosses 600 / 1024 px (welcome.tsx keys them by layout) while the scroll container
 * survives, so the record is keyed by the container, as the hero's heroDone is. Per section: `reveals` (a reveal in it
 * has played, or one was on screen at mount), `counts` (its count-ups have run, or showed their final text on screen);
 * `settled`: reduced motion was on at mount or switched on with motion pending, after which nothing arms again (site:
 * one-shot per load, never re-armed).
 */
interface Played {
	reveals: Set<string>;
	counts: Set<string>;
	settled: boolean;
}

const playedPages = new WeakMap<Element, Played>();

/** The page record and section key of an element inside the landing's scroll container (null elsewhere: no record) */
function playedFor(el: Element): { page: Played; section: string } | null {
	const scroller = el.closest(".landing-scroll");
	if (!scroller) return null;
	let page = playedPages.get(scroller);
	if (!page) {
		page = { reveals: new Set(), counts: new Set(), settled: false };
		playedPages.set(scroller, page);
	}
	return { page, section: el.closest("[data-section]")?.getAttribute("data-section") ?? "" };
}

/**
 * Records a section as played once the current commit is over: an element shown at mount marks its section for the NEXT
 * mount only, so its below-the-fold siblings mounting in the same commit still arm.
 */
function markLater(set: Set<string>, section: string) {
	queueMicrotask(() => set.add(section));
}

/** Whether a reveal or count-up can arm at all: motion on, a window and IntersectionObserver (else everything just shows) */
function canArm(): boolean {
	return typeof window !== "undefined" && typeof IntersectionObserver !== "undefined" && motionAllowed();
}

/* ───────────────────────────── Scroll reveals ───────────────────────────── */

/**
 * "up": fades in and rises 16 px. "rise": fades in and rises 40 px. "lines": every RevealLine inside slides up out of its
 * own clipped line box, 0.08 s apart. "stagger": every item (the element's children, or `items`) fades in and rises 40 px,
 * each at least 0.4 s after the one before it in the group. All 0.6 s on cubic-bezier(0.22, 1, 0.36, 1).
 */
export type RevealKind = "up" | "rise" | "lines" | "stagger";

const KIND_CLASS: Record<"up" | "rise", string> = { up: "lp-rv-up", rise: "lp-rv-far" };
const RV_CLASSES = ["lp-rv-wait", "lp-rv-up", "lp-rv-far", "lp-rv-mask", "lp-rv-shown"];

/**
 * Arms one reveal on an element (the imperative core of useReveal / Reveal). Does nothing when motion is off, when no
 * IntersectionObserver exists, when the element is not below the fold, or when its section has already played on this
 * page (a layout switch remounted it): such elements simply show. Returns the undo.
 */
export function armReveal(el: HTMLElement, kind: RevealKind, items?: string): () => void {
	const played = playedFor(el);
	if (!canArm()) {
		if (played && prefersReducedMotion()) played.page.settled = true;
		return () => {};
	}
	if (played && (played.page.settled || played.page.reveals.has(played.section))) return () => {};
	if (!belowFold(el)) {
		if (played) markLater(played.page.reveals, played.section);
		return () => {};
	}
	/* the first reveal of the section to play marks it, so a remount after a layout switch does not hide it again */
	const playedOnce = () => {
		if (played) played.page.reveals.add(played.section);
	};
	const settle = () => {
		if (played) played.page.settled = true;
	};
	const touched: HTMLElement[] = [];
	const stops: Array<() => void> = [];
	const hide = (node: HTMLElement, cls: string, delay?: number) => {
		node.classList.add("lp-rv-wait", cls);
		if (delay !== undefined) node.style.setProperty("--lp-rv-delay", `${delay.toFixed(3)}s`);
		touched.push(node);
	};
	const show = (nodes: readonly HTMLElement[]) => {
		for (const n of nodes) n.classList.add("lp-rv-shown");
	};
	const once = (target: HTMLElement, nodes: readonly HTMLElement[]) => {
		stops.push(
			watch(target, {
				enter: () => {
					playedOnce();
					show(nodes);
				},
				reduce: () => {
					settle();
					show(nodes);
				},
			}),
		);
	};

	if (kind === "lines") {
		const lines = Array.from(el.querySelectorAll<HTMLElement>(".lp-rv-in"));
		if (lines.length) {
			el.classList.add("lp-rv-lines");
			lines.forEach((line, i) => hide(line, "lp-rv-mask", i * REVEAL.lineStagger));
			once(el, lines);
		} else {
			/* no RevealLine inside: the heading rises as one block */
			hide(el, "lp-rv-up");
			once(el, [el]);
		}
	} else if (kind === "stagger") {
		let last = Number.NEGATIVE_INFINITY;
		const children = Array.from(el.querySelectorAll(items ?? ":scope > *")).filter((n): n is HTMLElement => n instanceof HTMLElement);
		for (const child of children) {
			hide(child, "lp-rv-far");
			stops.push(
				watch(child, {
					enter: () => {
						const now = performance.now() / 1000;
						const at = Math.max(now, last + REVEAL.stagger);
						last = at;
						child.style.setProperty("--lp-rv-delay", `${(at - now).toFixed(3)}s`);
						playedOnce();
						show([child]);
					},
					reduce: () => {
						settle();
						show([child]);
					},
				}),
			);
		}
	} else {
		hide(el, KIND_CLASS[kind]);
		once(el, [el]);
	}

	return () => {
		for (const stop of stops) stop();
		for (const n of touched) {
			n.classList.remove(...RV_CLASSES);
			n.style.removeProperty("--lp-rv-delay");
		}
		el.classList.remove("lp-rv-lines");
	};
}

/** A ref (React 19 callback ref with cleanup) that arms a reveal on the element it is given */
export function useReveal<T extends HTMLElement = HTMLElement>(kind: RevealKind, items?: string): (el: T | null) => (() => void) | undefined {
	return useCallback((el: T | null) => (el ? armReveal(el, kind, items) : undefined), [kind, items]);
}

type RevealTag = "div" | "span" | "p" | "h2" | "h3" | "ul" | "ol" | "li" | "section";

export interface RevealProps extends HTMLAttributes<HTMLElement> {
	kind: RevealKind;
	/** the element to render (default div) */
	as?: RevealTag;
	/** "stagger" only: which descendants are the items (default ":scope > *", the direct children) */
	items?: string;
	children?: ReactNode;
}

/**
 * An element that reveals as it scrolls in. It is the element that moves, so give it the positioning the wrapped content
 * had (an absolutely positioned child of a moving wrapper would move with it, but would lose its containing block while
 * the wrapper is transformed). Count-ups inside it start when it does.
 */
export function Reveal({ kind, as = "div", items, children, ...rest }: RevealProps) {
	const ref = useReveal<HTMLElement>(kind, items);
	return createElement(as, { ...rest, ref, "data-lp-reveal": kind }, children);
}

/**
 * One line of a "lines" reveal: a clipping line box around the line. `className` / `style` are the line's own (e.g.
 * "block leading-[45px]"); several spans inside one RevealLine move as one block (as the site does with a heading that
 * has no line break).
 */
export function RevealLine({ className, style, children }: { className?: string; style?: CSSProperties; children?: ReactNode }) {
	return createElement("span", { className: "lp-rv-line" }, createElement("span", { className: className ? `lp-rv-in ${className}` : "lp-rv-in", style }, children));
}

/* ───────────────────────────── Count-up ───────────────────────────── */

/** The canvas's scale (page px per frame px), to turn measured sizes back into frame px */
function layoutScale(el: Element): number {
	const canvas = el.closest<HTMLElement>(".landing-canvas");
	if (canvas && canvas.offsetWidth > 0) {
		const s = canvas.getBoundingClientRect().width / canvas.offsetWidth;
		if (s > 0) return s;
	}
	return 1;
}

/**
 * While the number counts, its final text's right edge stays put (site: width fixed to the final text in em, text
 * right-aligned): the box keeps its width and the text is right-aligned to where the final text ends. Returns the undo.
 */
function holdRightEdge(box: HTMLElement, text: HTMLElement): () => void {
	const rect = box.getBoundingClientRect();
	if (!rect.width) return () => {};
	const s = layoutScale(box);
	const range = document.createRange();
	range.selectNodeContents(text);
	if (typeof range.getBoundingClientRect !== "function") return () => {};
	const ink = range.getBoundingClientRect();
	const cs = getComputedStyle(box);
	const padRight = Number.parseFloat(cs.paddingRight) || 0;
	const borderRight = Number.parseFloat(cs.borderRightWidth) || 0;
	const contentRight = rect.right - (padRight + borderRight) * s;
	const extra = Math.max(0, (contentRight - ink.right) / s);
	const prev = { width: box.style.width, paddingRight: box.style.paddingRight, textAlign: box.style.textAlign };
	box.style.width = `${(rect.width / s).toFixed(4)}px`;
	box.style.paddingRight = `${(padRight + extra).toFixed(4)}px`;
	box.style.textAlign = "right";
	return () => {
		box.style.width = prev.width;
		box.style.paddingRight = prev.paddingRight;
		box.style.textAlign = prev.textAlign;
	};
}

export interface CountUpProps extends Omit<HTMLAttributes<HTMLElement>, "children"> {
	/** the final text, a whole number then a suffix: "50M+" */
	value: string;
	as?: "p" | "span" | "div";
}

/**
 * A stat that counts up from 0 (site: [data-count]): 2.2 s on cubic-bezier(0.22, 1, 0.36, 1), whole numbers, starting when
 * its Reveal (or itself) crosses the trigger line. Only a counter below the fold at mount counts; the others, and every
 * counter with motion off, show the final text. Screen readers get the final text only (the counting text is
 * aria-hidden, as on the site).
 */
export function CountUp({ value, as = "p", ...rest }: CountUpProps) {
	const [text, setText] = useState(value);
	const boxRef = useRef<HTMLElement | null>(null);
	const textRef = useRef<HTMLSpanElement | null>(null);

	useLayoutEffect(() => {
		const box = boxRef.current;
		const parsed = /^(\d+)(.*)$/.exec(value);
		setText(value);
		if (!box || !parsed) return;
		const played = playedFor(box);
		if (!canArm()) {
			if (played && prefersReducedMotion()) played.page.settled = true;
			return;
		}
		/* a hidden variant (another layout's) never counts and marks nothing */
		if (box.offsetParent === null) return;
		/* once per page: after a layout switch a count that has run (or was shown on screen) keeps its final text */
		if (played && (played.page.settled || played.page.counts.has(played.section))) return;
		if (!belowFold(box)) {
			if (played) markLater(played.page.counts, played.section);
			return;
		}
		const to = Number(parsed[1]);
		const suffix = parsed[2] ?? "";
		const from = COUNT_UP.from;
		setText(`${from}${suffix}`);

		let raf = 0;
		let release: (() => void) | null = null;
		let alive = true;
		/* Every value is written straight into the counting text node inside the frame that computes it, so that frame
		   paints it (site: textContent in its rAF), without a React render per value. React's state stays "0M+" while
		   counting (a re-render with the same state leaves the node alone) and takes the final text at the end. */
		const paint = (next: string) => {
			if (!alive) return;
			const node = textRef.current?.firstChild;
			if (node && node.nodeType === Node.TEXT_NODE) node.nodeValue = next;
			else flushSync(() => setText(next));
		};
		const finish = () => {
			cancelAnimationFrame(raf);
			raf = 0;
			release?.();
			release = null;
			paint(value);
			if (alive) setText(value);
		};
		const start = () => {
			if (!alive) return;
			if (played) played.page.counts.add(played.section);
			/* measure the final text where it will end, then count from 0 (site: a(e) in j()) */
			paint(value);
			if (textRef.current) release = holdRightEdge(box, textRef.current);
			paint(`${from}${suffix}`);
			const t0 = performance.now();
			let shown: number = from;
			const tick = (now: number) => {
				const p = Math.min(1, (now - t0) / (COUNT_UP.duration * 1000));
				const v = Math.round(from + (to - from) * easeReveal(p));
				if (p >= 1) {
					finish();
					return;
				}
				if (v !== shown) {
					shown = v;
					paint(`${v}${suffix}`);
				}
				raf = requestAnimationFrame(tick);
			};
			raf = requestAnimationFrame(tick);
		};
		const settle = () => {
			if (played) played.page.settled = true;
			finish();
		};
		const trigger = box.closest("[data-lp-reveal]") ?? box;
		const stopWatch = watch(trigger, { enter: start, reduce: settle });
		const stopReduce = onReducedMotionChange((reduced) => {
			if (reduced) settle();
		});
		return () => {
			alive = false;
			stopWatch();
			stopReduce();
			cancelAnimationFrame(raf);
			release?.();
		};
	}, [value]);

	return createElement(
		as,
		{ ...rest, ref: boxRef },
		createElement("span", { "aria-hidden": true, ref: textRef }, text),
		createElement("span", { className: "sr-only" }, value),
	);
}

/* ───────────────────────────── Marquees ───────────────────────────── */

/**
 * Props for a tile added only for the loop (a copy of one Figma draws): hidden from assistive tech, and from view while
 * nothing moves, so the rest is exactly the frame (site: data-mq-clone).
 */
export function mqClone(className?: string): { "aria-hidden": true; className: string } {
	return { "aria-hidden": true, className: className ? `lp-mq-clone ${className}` : "lp-mq-clone" };
}

export interface MarqueeBoxProps extends HTMLAttributes<HTMLDivElement> {
	/** what the rows are, for screen readers ("What new investors are saying", "Photos from the STAK community") */
	label: string;
	/** the keyboard-focus ring: "outset" 4 px outside, rounded 4 (the bubbles), "inset" 4 px inside (the photos) */
	ring?: "outset" | "inset";
}

/** The attribute a MarqueeBox carries while it holds a keyboard user's focus: its rows pause and its ring shows (motion.css) */
export const MQ_HOLD_ATTR = "data-mq-hold";

/** Whether an element's focus came from the keyboard (the browser's :focus-visible at the moment focus arrives) */
function keyboardFocused(el: Element): boolean {
	try {
		return el.matches(":focus-visible");
	} catch {
		/* a browser that does not know :focus-visible: no pause and no ring, the rows keep running */
		return false;
	}
}

/**
 * Gets the pictures inside a box ready before they scroll in: a lazy picture starts loading, and every picture is
 * decoded off the main thread (img.decode), so the first frames that draw them are not held up by a decode (measured
 * 2026-12-06 on a first visit: 25-46 ms decodes on the raster workers as Community scrolled in).
 */
function prepareImages(el: Element) {
	for (const img of el.querySelectorAll("img")) {
		if (img.getAttribute("loading") === "lazy") img.setAttribute("loading", "eager");
		if (typeof img.decode === "function") img.decode().catch(() => undefined);
	}
}

/**
 * The box around drifting rows (site: [data-mq-box]): focusable (tabindex 0, role group, aria-label). Its rows start
 * when the box first comes within one window of the view (the page's scroll container's margin; its pictures are
 * loaded and decoded then, prepareImages) and from then on drift for good, on or off screen, whatever the mouse does
 * (owner 2026-12-06: "it should be active always and running", BRIEF N15; the site paused them on hover and off screen).
 * A keyboard user who tabs into the box pauses them, and sees its ring, for as long as the focus stays in it (WCAG
 * 2.2.2). That hold is decided when the focus arrives (data-mq-hold, motion.css), not by :focus-visible itself: Chrome
 * turns :focus-visible on for a box focused by a mouse click as soon as a key is pressed, so a visitor who clicked a
 * photo and then scrolled on with the arrow keys or Space saw the rows stop dead and a ring appear (review 2026-12-06).
 * Nothing moves with reduced motion.
 */
export function MarqueeBox({ label, ring = "outset", className, children, onFocus, onBlur, ...rest }: MarqueeBoxProps) {
	const allowed = useMotionAllowed();
	const ref = useCallback((el: HTMLDivElement | null) => {
		if (!el) return;
		if (typeof IntersectionObserver === "undefined") {
			el.setAttribute("data-mq-run", "");
			return () => el.removeAttribute("data-mq-run");
		}
		/* The page scrolls inside .landing-scroll: with the default root the box is clipped to the scroller's visible area
		   before the margin applies, so the margin must be the scroller's (null outside it: the viewport). One-shot: once
		   started the rows never stop or restart, so the observer lets go. */
		const io = new IntersectionObserver(
			(entries) => {
				if (!entries.some((e) => e.isIntersecting)) return;
				io.disconnect();
				el.setAttribute("data-mq-run", "");
				prepareImages(el);
			},
			{ root: el.closest(".landing-scroll"), rootMargin: START_MARGIN },
		);
		io.observe(el);
		return () => io.disconnect();
	}, []);
	const cls = ["lp-mq-box", ring === "inset" ? "lp-mq-ring-inset" : "lp-mq-ring", allowed ? "lp-mq-on" : "", className ?? ""].filter(Boolean).join(" ");
	return createElement(
		"div",
		{
			...rest,
			ref,
			tabIndex: 0,
			role: "group",
			"aria-label": label,
			className: cls,
			/* focus arriving in the box (React's onFocus bubbles, like focusin): held only when it came from the keyboard */
			onFocus: (e: FocusEvent<HTMLDivElement>) => {
				onFocus?.(e);
				const box = e.currentTarget;
				if (e.target instanceof Element && keyboardFocused(e.target)) box.setAttribute(MQ_HOLD_ATTR, "");
				else box.removeAttribute(MQ_HOLD_ATTR);
			},
			/* focus leaving the box (not moving inside it) lets the rows go */
			onBlur: (e: FocusEvent<HTMLDivElement>) => {
				onBlur?.(e);
				const box = e.currentTarget;
				const next = e.relatedTarget;
				if (!(next instanceof Node && box.contains(next))) box.removeAttribute(MQ_HOLD_ATTR);
			},
		},
		children,
	);
}

export interface MarqueeRowProps extends HTMLAttributes<HTMLElement> {
	/** how far one loop moves it, frame px (negative = left): one period of its tiles (MARQUEE) */
	distance: number;
	/** seconds per loop (MARQUEE) */
	duration: number;
	as?: "div" | "ul";
}

/**
 * One drifting row (site: [data-mq], translate 0 -> --mq-to, linear, infinite). Lay it out at Figma's position (left /
 * top / margins, not a translate utility: the animation owns `translate`), holding its Figma tiles plus copies
 * (mqClone) on the side it moves away from, enough to keep the box covered for one period.
 */
export function MarqueeRow({ distance, duration, as = "div", className, style, children, ...rest }: MarqueeRowProps) {
	const vars = { "--lp-mq-to": `${distance}px`, "--lp-mq-dur": `${duration}s` } as CSSProperties;
	return createElement(as, { ...rest, className: className ? `lp-mq-row ${className}` : "lp-mq-row", style: { ...style, ...vars } }, children);
}

/**
 * How many loop copies (whole periods) a drifting row needs before and after its Figma tiles so that it covers the window
 * from edge to edge at every moment of its loop, moving or at rest (the owner's pick of 2026-12-06, BRIEF N17: "the
 * Community photo rows running to the screen edges"). `x` is where Figma's first tile starts and `period` one period of
 * tiles and gaps (frame px), `distance` the loop's move (MARQUEE: negative = left), `width` the frame's width and `side`
 * each side area's width (frame px, frames.ts sideWidth). A row moving left must reach the window's right edge a period
 * further, one moving right its left edge. Never fewer than one copy each side: at the frame widths (no side areas) that
 * is the DOM and motion the rows always had.
 */
export function marqueeCopies({ x, period, distance, width, side }: { x: number; period: number; distance: number; width: number; side: number }): {
	before: number;
	after: number;
} {
	/* how far the row's two ends must reach at the loop's start (frame px), given the way it moves */
	const left = -side - Math.max(0, distance);
	const right = width + side - Math.min(0, distance);
	/* a hair of tolerance, so a row that reaches an edge exactly (float noise) takes no extra period */
	const periods = (span: number) => Math.max(1, Math.ceil(span / period - 1e-9));
	return { before: periods(x - left), after: periods(right - (x + period)) };
}

/* ───────────────────────────── Hero entrance ───────────────────────────── */

/** Scroll containers (one per landing page mount) whose hero has already made its entrance */
const heroDone = new WeakSet<object>();

/** Style for a coin layer: its own delay, durations and starting offset (put class "lp-hero-coin" on it too) */
export function heroCoinStyle(coin: HeroCoin): CSSProperties {
	const c = HERO_COINS[coin];
	return { "--lp-hero-delay": `${c.delay}s`, "--lp-hero-dur": `${c.duration}s`, "--lp-hero-fade": `${c.fade}s`, "--lp-hero-rise": `${c.rise}%` } as CSSProperties;
}

/** className + style for one of the hero's four text blocks ("lp-hero-rise" with its delay) */
export function heroRise(part: keyof typeof HERO_TEXT_DELAY, className?: string): { className: string; style: CSSProperties } {
	return {
		className: className ? `lp-hero-rise ${className}` : "lp-hero-rise",
		style: { "--lp-hero-text-delay": `${HERO_TEXT_DELAY[part]}s` } as CSSProperties,
	};
}

/**
 * The hero's entrance (site: the head scripts' html.hero-anim / .fonts-ready and w() in SiteNav). Put `className` on the
 * hero's SectionFrame and spread `sceneProps` on the box scene (the element holding the bloom, light and coin layers).
 * The text blocks (heroRise) rise once the fonts are loaded (at most 1.5 s); the scene plays once its images are decoded
 * and a quarter of it is in view; if it has not started within 4 s, everything just shows. Once per page: a layout switch
 * that remounts the hero does not replay it.
 */
export function useHeroEntrance(): {
	className: string;
	playing: boolean;
	sceneProps: { ref: (el: HTMLElement | null) => void; "data-hero-scene": ""; "data-playing": "" | undefined };
} {
	const [anim, setAnim] = useState(() => motionAllowed());
	const [fontsReady, setFontsReady] = useState(false);
	const [playing, setPlaying] = useState(false);
	const scene = useRef<HTMLElement | null>(null);
	const sceneRef = useCallback((el: HTMLElement | null) => {
		scene.current = el;
	}, []);

	useLayoutEffect(() => {
		if (!anim) return;
		/* the page's scroll container is new on every visit to /welcome but survives a layout switch */
		const key: object = scene.current?.closest(".landing-scroll") ?? document.querySelector(".landing-scroll") ?? document;
		if (heroDone.has(key)) {
			setAnim(false);
			return;
		}
		let alive = true;
		let started = false;
		const end = (play: boolean) => {
			if (!alive || started) return;
			started = true;
			heroDone.add(key);
			if (play) setPlaying(true);
			else setAnim(false);
		};
		const failsafe = window.setTimeout(() => end(false), HERO.failsafeMs);

		const ready = () => {
			if (alive) setFontsReady(true);
		};
		const fonts = typeof document !== "undefined" ? document.fonts : undefined;
		if (!fonts || typeof fonts.load !== "function") ready();
		else {
			Promise.race([
				Promise.all([fonts.load('1em "Squarish Sans CT SC"'), fonts.load('300 1em "Sora"'), fonts.load('400 1em "Sora"')]),
				new Promise((r) => window.setTimeout(r, HERO.fontWaitMs)),
			]).then(ready, ready);
		}

		let io: IntersectionObserver | null = null;
		const el = scene.current;
		if (el) {
			const decoded = Promise.all(Array.from(el.querySelectorAll("img")).map((img) => (typeof img.decode === "function" ? img.decode().catch(() => undefined) : undefined)));
			const visible = new Promise<void>((resolve) => {
				if (typeof IntersectionObserver === "undefined") return resolve();
				io = new IntersectionObserver(
					(entries) => {
						if (entries.some((e) => e.isIntersecting)) {
							io?.disconnect();
							resolve();
						}
					},
					{ threshold: HERO.sceneThreshold },
				);
				io.observe(el);
			});
			Promise.all([decoded, visible]).then(() => end(true));
		}
		/* reduced motion switched on: everything shows at rest (site: hero-anim removed) */
		const stopReduce = onReducedMotionChange((reduced) => {
			if (!reduced) return;
			end(false);
			if (alive) setAnim(false);
		});
		return () => {
			alive = false;
			window.clearTimeout(failsafe);
			(io as IntersectionObserver | null)?.disconnect();
			stopReduce();
		};
		/* once per mount, as the site's head script runs once per load */
	}, []);

	return {
		className: anim ? (fontsReady ? "lp-hero-anim lp-fonts-ready" : "lp-hero-anim") : "",
		playing,
		sceneProps: { ref: sceneRef, "data-hero-scene": "", "data-playing": playing ? "" : undefined },
	};
}

/* ───────────────────────────── How It Works deck ───────────────────────────── */

export type DeckPos = "front" | "mid" | "back" | "out" | "in";

export interface DeckState {
	/** where each card is (front / mid / back at rest; "out" while it swipes away, "in" for the frame it re-enters at the back) */
	pos: Record<string, DeckPos>;
	/** the card whose Save chip is being tapped */
	tapped: string | null;
	/** the card showing "Saved" */
	saved: string | null;
	/** "Saved to My STAK" is showing */
	savedOn: boolean;
	/** a swipe is under way (the hint's chevrons dip) */
	swiping: boolean;
	/** the loop is on (transitions enabled) */
	loop: boolean;
}

type DeckIds = readonly [front: string, mid: string, back: string];

function restState(ids: DeckIds, loop: boolean): DeckState {
	return { pos: { [ids[0]]: "front", [ids[1]]: "mid", [ids[2]]: "back" }, tapped: null, saved: null, savedOn: false, swiping: false, loop };
}

const nextFrames = (fn: () => void) => requestAnimationFrame(() => requestAnimationFrame(fn));

export interface DeckMachine {
	readonly state: DeckState;
	/**
	 * the deck has come near the view: `true` starts the loop (once); after that it keeps running whether the deck is in
	 * view or not (owner 2026-12-06, BRIEF N15), so `false` changes nothing
	 */
	setVisible(visible: boolean): void;
	/** the tab was hidden or shown (document.hidden): the only pause */
	visibilityChanged(): void;
	setReduced(reduced: boolean): void;
	dispose(): void;
}

/**
 * The deck's loop as a timed state machine (site: k() in SiteNav): hold (1.8 s the first time, then 1.4 s); every second
 * card first gets its Save tapped (0.11 s), shows "Saved" with the toast for 1.3 s, then 0.2 s; then the front card
 * swipes out (0.6 s) while the others move up, and after the swipe it re-enters at the back (fading in over 0.5 s).
 * Once started it runs on, in view or not (owner 2026-12-06: "it should be active always and running"); it pauses only
 * while the tab is hidden and then resumes the step with the time it had left. Every step is due on the loop's own
 * clock (the previous step's due time + its wait), so a timer that fires a little late does not push the rest of the
 * loop back: the rhythm holds. It resets to rest when reduced motion is switched on.
 */
export function createDeckMachine(ids: DeckIds, onChange: (state: DeckState) => void, options: { saveBeat?: boolean } = {}): DeckMachine {
	const saveBeat = options.saveBeat ?? true;
	let reduced = prefersReducedMotion();
	let state = restState(ids, !reduced);
	let order: string[] = [...ids];
	let cycle = 0;
	let steps: Array<{ wait: number; run: () => void }> = [];
	let index = 0;
	let timer = 0;
	let started = false;
	let disposed = false;
	/* when the previous step was due (performance.now() ms); the next one is due `wait` after it */
	let anchor = 0;
	/* when the hidden tab paused the loop (null while it runs) */
	let pausedAt: number | null = null;

	const now = () => performance.now();
	const emit = (patch: Partial<DeckState>) => {
		state = { ...state, ...patch };
		onChange(state);
	};
	const pageHidden = () => typeof document !== "undefined" && document.hidden;

	const build = () => {
		const [front, mid, back] = order;
		const list: Array<{ wait: number; run: () => void }> = [{ wait: cycle === 0 ? DECK.firstHold : DECK.hold, run: () => {} }];
		if (saveBeat && cycle % DECK.saveEvery === 0) {
			list.push({ wait: 0, run: () => emit({ tapped: front }) });
			list.push({ wait: DECK.tap / 2, run: () => emit({ tapped: null, saved: front, savedOn: true }) });
			list.push({ wait: DECK.savedHold, run: () => emit({ savedOn: false }) });
			list.push({ wait: DECK.savedGap, run: () => {} });
		}
		list.push({
			wait: 0,
			run: () => {
				order = [mid, back, front];
				emit({ swiping: true, pos: { ...state.pos, [front]: "out", [mid]: "front", [back]: "mid" } });
			},
		});
		list.push({
			wait: Math.max(DECK.exit, DECK.move),
			run: () => {
				emit({ swiping: false, saved: state.saved === front ? null : state.saved, pos: { ...state.pos, [front]: "in" } });
				nextFrames(() => {
					if (!disposed && state.pos[front] === "in") emit({ pos: { ...state.pos, [front]: "back" } });
				});
			},
		});
		list.push({
			wait: DECK.enter,
			run: () => {
				cycle += 1;
			},
		});
		return list;
	};

	const clearTimer = () => {
		if (timer) {
			window.clearTimeout(timer);
			timer = 0;
		}
	};
	/* the hidden tab: hold the clock (the step keeps the time it had left) */
	const pause = () => {
		clearTimer();
		if (pausedAt === null) pausedAt = now();
	};
	const run = () => {
		timer = 0;
		for (;;) {
			if (disposed || reduced || !started) return;
			if (pageHidden()) {
				pause();
				return;
			}
			if (index >= steps.length) {
				steps = build();
				index = 0;
			}
			const step = steps[index];
			const due = anchor + step.wait * 1000;
			const wait = due - now();
			/* a zero wait runs at once (the site's setTimeout(0) only adds a task, at most a few ms) */
			if (wait > 0) {
				timer = window.setTimeout(run, wait);
				return;
			}
			/* on time (or a little late): the next step counts from when this one was due; after a stall, from now */
			anchor = wait < -DECK.late ? now() : due;
			step.run();
			index += 1;
		}
	};
	const resume = () => {
		if (pausedAt !== null) {
			anchor += now() - pausedAt;
			pausedAt = null;
		}
		if (!timer) run();
	};

	return {
		get state() {
			return state;
		},
		setVisible(v) {
			if (!v || started) return;
			started = true;
			anchor = now();
			pausedAt = null;
			run();
		},
		visibilityChanged() {
			if (pageHidden()) pause();
			else resume();
		},
		setReduced(r) {
			if (r) {
				reduced = true;
				clearTimer();
				pausedAt = null;
				order = [...ids];
				cycle = 0;
				steps = [];
				index = 0;
				state = restState(ids, false);
				onChange(state);
			} else {
				reduced = false;
				emit({ loop: true });
				/* starts over from the first hold */
				anchor = now();
				pausedAt = null;
				if (!timer) run();
			}
		},
		dispose() {
			disposed = true;
			clearTimer();
		},
	};
}

/** The attribute that tells the loop which card an element is (cardProps puts it on each card) */
const DECK_CARD_ATTR = "data-lp-deck-card";

/**
 * Writes a deck state onto the deck element and its cards (the attributes motion.css reads). The loop paints its steps
 * this way, straight onto the elements, so a step costs a few attribute writes and no React render (a render of the
 * three cards took 3 ms a step, 12 ms with the CPU slowed 4x, measured 2026-12-06; the loop now runs off screen too).
 */
function paintDeck(deck: HTMLElement, s: DeckState) {
	deck.toggleAttribute("data-loop", s.loop);
	deck.toggleAttribute("data-swiping", s.swiping);
	deck.toggleAttribute("data-saved-on", s.savedOn);
	for (const card of deck.querySelectorAll<HTMLElement>(`[${DECK_CARD_ATTR}]`)) {
		const id = card.getAttribute(DECK_CARD_ATTR) ?? "";
		const pos = s.pos[id];
		if (pos && card.getAttribute("data-pos") !== pos) card.setAttribute("data-pos", pos);
		card.toggleAttribute("data-tap", s.tapped === id);
		card.toggleAttribute("data-saved", s.saved === id);
	}
}

/**
 * The deck loop for React. `ids` are the three cards front, mid, back as Figma draws them at rest. Spread `deckProps` on
 * the deck element (class "lp-deck"; ideally the element with Figma's "Mask group" box, which is what the site watches)
 * with deckStyle(...) as its style, and `cardProps(id)` on each card (class "lp-deck-card"). The loop starts once the deck
 * is within a window of the view (the page's scroll container) and then runs on, in view or not; only a hidden tab
 * pauses it (owner 2026-12-06, BRIEF N15). React draws the rest state; every step after that is written straight onto
 * the elements (paintDeck), so the deck never re-renders while it loops (`state` is the state React drew). With motion
 * off the cards hold their rest places and nothing runs.
 */
export function useDeckLoop(ids: DeckIds, options: { saveBeat?: boolean } = {}) {
	const saveBeat = options.saveBeat ?? true;
	const [front, mid, back] = ids;
	const [state] = useState<DeckState>(() => restState(ids, motionAllowed()));
	const ref = useCallback(
		(el: HTMLElement | null) => {
			if (!el) return;
			const machine = createDeckMachine([front, mid, back], (s) => paintDeck(el, s), { saveBeat });
			paintDeck(el, machine.state);
			let io: IntersectionObserver | null = null;
			if (typeof IntersectionObserver === "undefined") machine.setVisible(true);
			else {
				/* one-shot, with the scroller's margin (the default root would clip the deck to the scroller first) */
				io = new IntersectionObserver(
					(entries) => {
						if (!entries.some((e) => e.isIntersecting)) return;
						io?.disconnect();
						machine.setVisible(true);
					},
					{ root: el.closest(".landing-scroll"), rootMargin: DECK.startMargin },
				);
				io.observe(el);
			}
			const onVisibility = () => machine.visibilityChanged();
			document.addEventListener("visibilitychange", onVisibility);
			const stopReduce = onReducedMotionChange((r) => machine.setReduced(r));
			return () => {
				io?.disconnect();
				document.removeEventListener("visibilitychange", onVisibility);
				stopReduce();
				machine.dispose();
			};
		},
		[front, mid, back, saveBeat],
	);
	const on = (flag: boolean) => (flag ? "" : undefined);
	return {
		state,
		deckProps: { ref, "data-loop": on(state.loop), "data-swiping": on(state.swiping), "data-saved-on": on(state.savedOn) },
		cardProps: (id: string) => ({ "data-pos": state.pos[id], "data-tap": on(state.tapped === id), "data-saved": on(state.saved === id), [DECK_CARD_ATTR]: id }),
	};
}

/** One place of the deck: the centre of Figma's card box from the front card's top-left corner (frame px), its turn and scale */
export interface DeckPlace {
	x: number;
	y: number;
	rotate: number;
	scale: number;
}

/**
 * The deck's geometry as the CSS variables motion.css reads: `unit` is the frame's deck unit (front card width / 122.281:
 * desktop 1, tablet 0.7858213, phone 0.8468278); the exit travel (120 units), the hint's dip (1.6) and the toast's
 * offset (-3) follow from it.
 */
export function deckStyle(unit: number, back: DeckPlace, mid: DeckPlace): CSSProperties {
	const px = (v: number) => `${Number(v.toFixed(4))}px`;
	return {
		"--lp-dk-back-x": px(back.x),
		"--lp-dk-back-y": px(back.y),
		"--lp-dk-back-r": `${back.rotate}deg`,
		"--lp-dk-back-s": `${back.scale}`,
		"--lp-dk-mid-x": px(mid.x),
		"--lp-dk-mid-y": px(mid.y),
		"--lp-dk-mid-r": `${mid.rotate}deg`,
		"--lp-dk-mid-s": `${mid.scale}`,
		"--lp-dk-exit": px(DECK.exitTravel * unit),
		"--lp-dk-hint": px(1.6 * unit),
		"--lp-dk-toast": px(-3 * unit),
	} as CSSProperties;
}

/* ───────────────────────────── Nav ───────────────────────────── */

/**
 * The nav's current section (site: _() in SiteNav): the first of `keys` (the nav's links, in their order) whose section
 * crosses a line 45% down the window (rootMargin -45% 0 -54% 0). `pin(key, until)` marks a link at once while the page
 * scrolls to it and ignores the observer until `until` settles (default: the longest scroll, 1 s). Put
 * aria-current={current === key ? "true" : undefined} and class "lp-nav-link" on each link.
 */
export function useCurrentSection(keys: readonly SectionKey[]): { current: SectionKey | null; pin: (key: SectionKey | null, until?: Promise<unknown>) => void } {
	const [current, setCurrent] = useState<SectionKey | null>(null);
	const inView = useRef(new Set<string>());
	const pinned = useRef(0);
	const keysKey = keys.join(",");
	const keysRef = useRef(keys);
	keysRef.current = keys;

	const recompute = useCallback(() => {
		if (pinned.current) return;
		setCurrent(keysRef.current.find((k) => inView.current.has(k)) ?? null);
	}, []);

	useLayoutEffect(() => {
		if (typeof IntersectionObserver === "undefined") return;
		const seen = inView.current;
		const io = new IntersectionObserver(
			(entries) => {
				for (const e of entries) {
					const key = (e.target as HTMLElement).dataset.section;
					if (!key) continue;
					if (e.isIntersecting) seen.add(key);
					else seen.delete(key);
				}
				recompute();
			},
			{ threshold: 0, rootMargin: "-45% 0px -54% 0px" },
		);
		/* every section, as the site observes them all: between the nav's sections nothing is current (layout effects run
		   after the whole page is in the DOM, so the sections after the nav are there) */
		for (const s of document.querySelectorAll("[data-section]")) io.observe(s);
		return () => {
			io.disconnect();
			seen.clear();
		};
	}, [keysKey, recompute]);

	const pin = useCallback(
		(key: SectionKey | null, until?: Promise<unknown>) => {
			const token = ++pinned.current;
			setCurrent(key !== null && keysRef.current.includes(key) ? key : null);
			const release = () => {
				if (pinned.current !== token) return;
				pinned.current = 0;
				recompute();
			};
			(until ?? new Promise((r) => window.setTimeout(r, SCROLL.maxMs))).then(release, release);
		},
		[recompute],
	);

	return { current, pin };
}

const INTERRUPT_KEYS = ["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "];
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

/** The site's nav-link scroll duration for a distance (px), or 0 with motion off */
export function scrollDuration(distance: number): number {
	if (prefersReducedMotion()) return 0;
	return Math.min(SCROLL.maxMs, Math.max(SCROLL.minMs, SCROLL.baseMs + Math.abs(distance) * SCROLL.msPerPx));
}

/** The scroll running on each scroller (its stop), so a new one cancels it (site: cancelAnimationFrame(C) in O()) */
const runningScroll = new WeakMap<object, () => void>();

/**
 * Scrolls `scroller` to `top` the way the site's nav links do (site: O() in SiteNav): ease-in-out cubic over
 * scrollDuration(distance); a wheel, a touch or a scrolling key stops it; with motion off it jumps. A new call on the
 * same scroller stops the running one first (that one resolves where it stopped). Resolves when done. It reads and
 * writes only `scrollHeight`, `clientHeight` and `scrollTop` of `scroller`.
 */
export function smoothScrollTo(scroller: HTMLElement, top: number): Promise<void> {
	runningScroll.get(scroller)?.();
	return new Promise((resolve) => {
		const max = Math.max(0, scroller.scrollHeight - scroller.clientHeight);
		const target = Math.max(0, Math.min(max, top));
		const from = scroller.scrollTop;
		const delta = target - from;
		const ms = scrollDuration(delta);
		if (ms === 0 || Math.abs(delta) < 1) {
			scroller.scrollTop = target;
			resolve();
			return;
		}
		let raf = 0;
		const t0 = performance.now();
		const stop = () => {
			cancelAnimationFrame(raf);
			if (runningScroll.get(scroller) === stop) runningScroll.delete(scroller);
			window.removeEventListener("wheel", stop);
			window.removeEventListener("touchstart", stop);
			window.removeEventListener("keydown", onKey);
			resolve();
		};
		runningScroll.set(scroller, stop);
		const onKey = (e: KeyboardEvent) => {
			if (INTERRUPT_KEYS.includes(e.key)) stop();
		};
		window.addEventListener("wheel", stop, { passive: true });
		window.addEventListener("touchstart", stop, { passive: true });
		window.addEventListener("keydown", onKey);
		const tick = (now: number) => {
			const p = Math.min(1, (now - t0) / ms);
			scroller.scrollTop = from + delta * easeInOutCubic(p);
			if (p < 1) raf = requestAnimationFrame(tick);
			else stop();
		};
		raf = requestAnimationFrame(tick);
	});
}
