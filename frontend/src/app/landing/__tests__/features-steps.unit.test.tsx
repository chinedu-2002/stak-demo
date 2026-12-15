/**
 * Features' demo loop (sections/Features.tsx, runFeatureSteps): the groups it shows and hides whole (a moving element
 * with the patch under it; the Today's Brief carousel). They are never flipped by an animation of `visibility`: such an
 * animation cannot run on the compositor, so it made the page produce a main-thread frame on every screen refresh for
 * good (BRIEF N21 R1; 136 frames a second measured, about 20 without). A group flips in the first frame whose own time
 * has reached the flip's moment on the loop's shared clock (what the animation did, to the frame: the mover's show with
 * the start of its fade-out, its hide with its arrival); a timer wakes the page a lead before that moment, and only from
 * then on does the page ask for frames.
 *
 * jsdom draws nothing and has no Web Animations: `animate` is a recorder here, the clock is `document.timeline` on fake
 * timers (with a skew a test can add, to make a timer late against the loop's clock), frames come on a grid the test
 * sets, and a group's state is its inline `visibility` ("visible" = shown; none = at rest, hidden by Features.css).
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Layout } from "../frames";

/* ───── prefers-reduced-motion, switchable ───── */

let reduced = false;
const mqListeners = new Set<(e: MediaQueryListEvent) => void>();
window.matchMedia = ((query: string) => {
	const isReduce = query.includes("prefers-reduced-motion: reduce");
	return {
		media: query,
		get matches() {
			return isReduce ? reduced : false;
		},
		onchange: null,
		addEventListener: (_type: string, l: (e: MediaQueryListEvent) => void) => {
			if (isReduce) mqListeners.add(l);
		},
		removeEventListener: (_type: string, l: (e: MediaQueryListEvent) => void) => {
			mqListeners.delete(l);
		},
		addListener: (l: (e: MediaQueryListEvent) => void) => {
			if (isReduce) mqListeners.add(l);
		},
		removeListener: (l: (e: MediaQueryListEvent) => void) => {
			mqListeners.delete(l);
		},
		dispatchEvent: () => true,
	};
}) as unknown as typeof window.matchMedia;

function setReduced(value: boolean) {
	reduced = value;
	act(() => {
		for (const l of [...mqListeners]) l({ matches: value } as MediaQueryListEvent);
	});
}

/* ───── IntersectionObserver, fired by hand ───── */

class MockIO {
	static all: MockIO[] = [];
	readonly targets = new Set<Element>();
	constructor(
		readonly callback: IntersectionObserverCallback,
		readonly options: IntersectionObserverInit = {},
	) {
		MockIO.all.push(this);
	}
	observe(el: Element) {
		this.targets.add(el);
	}
	unobserve(el: Element) {
		this.targets.delete(el);
	}
	disconnect() {
		this.targets.clear();
	}
	takeRecords() {
		return [];
	}
	/** the cards' list comes within `margin` of the view */
	static enter(el: Element, margin: string) {
		const io = MockIO.all.filter((o) => o.options.rootMargin === margin && o.targets.has(el)).at(-1);
		if (!io) throw new Error(`no observer with rootMargin ${margin} watches the list`);
		io.callback([{ target: el, isIntersecting: true } as unknown as IntersectionObserverEntry], io as unknown as IntersectionObserver);
	}
}

/* ───── Web Animations, recorded ───── */

interface Made {
	target: Element;
	keyframes: Keyframe[];
	options: KeyframeAnimationOptions;
	startTime: number | null;
	state: "running" | "paused" | "idle";
}
let made: Made[] = [];
const proto = HTMLElement.prototype as unknown as { animate?: unknown };
const imgProto = HTMLImageElement.prototype as unknown as { decode?: unknown };

/* ───── the loop's clock: document.timeline on the fake timers, plus a skew; frames on a grid ───── */

let skew = 0;
let tabHidden = false;
/** frames come every `frameEvery` ms of the fake clock, `frameShift` ms after the grid's zero (where the fake clock starts) */
let frameEvery = 10;
let frameShift = 0;
let frameZero = 0;
/** how many frames the page has asked for */
let frameAsks = 0;
const FAKE = ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "performance", "Date"] as const;
const actions = { signup: vi.fn(), scrollTo: vi.fn(), email: vi.fn(), subscribe: vi.fn() };
const realFrame = { request: window.requestAnimationFrame, cancel: window.cancelAnimationFrame };

beforeEach(() => {
	reduced = false;
	mqListeners.clear();
	MockIO.all = [];
	made = [];
	skew = 0;
	tabHidden = false;
	frameEvery = 10;
	frameShift = 0;
	frameAsks = 0;
	vi.stubGlobal("IntersectionObserver", MockIO);
	vi.useFakeTimers({ toFake: [...FAKE] });
	frameZero = performance.now();
	/* frames on the fake clock, through the fake timers themselves (so a test that wraps setTimeout never sees them) */
	const setTimer = window.setTimeout;
	const clearTimer = window.clearTimeout;
	window.requestAnimationFrame = (callback: FrameRequestCallback) => {
		frameAsks++;
		const now = performance.now();
		const zero = frameZero + frameShift;
		const next = zero + (Math.floor((now - zero) / frameEvery) + 1) * frameEvery;
		return setTimer(() => callback(performance.now()), next - now) as unknown as number;
	};
	window.cancelAnimationFrame = (id: number) => clearTimer(id);
	proto.animate = function (this: Element, keyframes: Keyframe[], options: KeyframeAnimationOptions) {
		const a: Made & { pause: () => void; cancel: () => void } = {
			target: this,
			keyframes,
			options,
			startTime: null,
			state: "running",
			pause: () => {
				a.state = "paused";
			},
			cancel: () => {
				a.state = "idle";
			},
		};
		made.push(a);
		return a;
	};
	imgProto.decode = () => Promise.resolve();
	Object.defineProperty(document, "timeline", { configurable: true, value: { get currentTime() { return performance.now() + skew; } } });
	Object.defineProperty(document, "hidden", { configurable: true, get: () => tabHidden });
	/* a fresh copy of the section for every test: its loop clock lives for the page's life (module state) */
	vi.resetModules();
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.unstubAllGlobals();
	window.requestAnimationFrame = realFrame.request;
	window.cancelAnimationFrame = realFrame.cancel;
	delete proto.animate;
	delete imgProto.decode;
	delete (document as unknown as { timeline?: unknown }).timeline;
	delete (document as unknown as { hidden?: unknown }).hidden;
});

const advance = (ms: number) =>
	act(() => {
		vi.advanceTimersByTime(ms);
	});
const flush = () => act(async () => {});
function setTabHidden(value: boolean) {
	tabHidden = value;
	act(() => {
		document.dispatchEvent(new Event("visibilitychange"));
	});
}

/**
 * The site's loop (ms): it starts 5.25 s in. A mover's group is shown with the start of its fade-out (5.6 s) and hidden
 * as its element arrives (the marker at 1.6 s, the needle at 1.9 s); the page is woken 0.3 s before a show and 0.05 s
 * before a hide, and asks for frames from then until the flip.
 */
const LOOP = 6400;
const START = 5250;
const SHOW_AT = 5600;
const SHOW_LEAD = 300;
const MARKER_HIDE = 1600;
const NEEDLE_HIDE = 1900;
const REST_LEAD = 50;
/** the brief's group is shown 1 s into its first story, which starts where the loop starts (6.25 s on the loop's clock) */
const BRIEF_SHOW = 1000;

const list = (c: HTMLElement) => c.querySelector<HTMLElement>('[data-lp-steps="features"]')!;
const group = (c: HTMLElement, sel: string) => {
	const el = c.querySelector<HTMLElement>(sel);
	if (!el) throw new Error(`no group ${sel}`);
	return el;
};
const marker = (c: HTMLElement) => group(c, '[data-lp-feat="show"][data-lp-feat-until="1.6"]');
const needle = (c: HTMLElement) => group(c, '[data-lp-feat="show"][data-lp-feat-until="1.9"]');
const brief = (c: HTMLElement) => group(c, '[data-lp-feat="brief"]');
const shown = (el: HTMLElement) => el.style.visibility === "visible";
/** [marker group, needle group, brief group] */
const states = (c: HTMLElement) => [shown(marker(c)), shown(needle(c)), shown(brief(c))];

/** Mounts the section and starts its loop (the list comes within a window of the view, its pictures decode) */
async function start(layout: Layout = "desktop") {
	const { Features } = await import("../sections/Features");
	const view = render(<Features layout={layout} actions={actions} />);
	MockIO.enter(list(view.container), "100% 0px");
	await flush();
	const t0 = performance.now();
	/** runs the timers (and frames) up to `ms` on the loop's clock as it was at the start (no skew, no hidden time) */
	const to = (ms: number) => advance(t0 - START + ms - performance.now());
	return { ...view, Features, to };
}

describe("Features demo loop: groups shown and hidden from the loop's clock", () => {
	it("starts every track as an animation on the shared clock, and none of them animates visibility", async () => {
		const { container } = await start();
		expect(list(container)).toHaveAttribute("data-lp-steps-run");
		/* Saved chip 3, tap ring 2, two covers 2 each, marker 2, needle 2; the brief: 4 cards, 4 dots x 2, the pill */
		expect(made).toHaveLength(26);
		for (const a of made) for (const k of a.keyframes) expect(k).not.toHaveProperty("visibility");
		for (const a of made) expect(a.options.iterations).toBe(Number.POSITIVE_INFINITY);
		const origin = performance.now() - START;
		const starts = new Set(made.map((a) => a.startTime));
		expect([...starts].sort()).toEqual([origin, origin + START].sort());
		/* the loop starts at the moment that looks like the screenshots: every group still at rest */
		expect(states(container)).toEqual([false, false, false]);
	});

	it("shows a mover's group in the frame its fade-out starts in and hides it in the frame its element arrives in, every loop", async () => {
		const { container, to } = await start();
		/* hidden all the way up to the fade-out, also while the page already asks for frames (from 5.3 s) */
		for (const t of [SHOW_AT - SHOW_LEAD, 5450, 5590, SHOW_AT - 1]) {
			to(t);
			expect(states(container)).toEqual([false, false, false]);
		}
		to(SHOW_AT);
		expect(states(container)).toEqual([true, true, false]);
		/* into the next loop: the marker arrives at 1.6 s, the needle at 1.9 s */
		to(LOOP + MARKER_HIDE - 1);
		expect(states(container)).toEqual([true, true, true]);
		to(LOOP + MARKER_HIDE);
		expect(states(container)).toEqual([false, true, true]);
		to(LOOP + NEEDLE_HIDE - 1);
		expect(states(container)).toEqual([false, true, true]);
		to(LOOP + NEEDLE_HIDE);
		expect(states(container)).toEqual([false, false, true]);
		to(LOOP + SHOW_AT - 1);
		expect(states(container)).toEqual([false, false, true]);
		to(LOOP + SHOW_AT);
		expect(states(container)).toEqual([true, true, true]);
		/* and the same ten loops on: nothing has drifted */
		to(12 * LOOP + MARKER_HIDE - 1);
		expect(states(container)).toEqual([true, true, true]);
		to(12 * LOOP + MARKER_HIDE);
		expect(states(container)).toEqual([false, true, true]);
		to(12 * LOOP + SHOW_AT - 1);
		expect(states(container)).toEqual([false, false, true]);
		to(12 * LOOP + SHOW_AT);
		expect(states(container)).toEqual([true, true, true]);
	});

	it("flips with a frame, the first whose own time has reached the moment, not with the timer", async () => {
		/* frames at 7, 17, 27 ... ms after the loop's start: 5.6 s falls between two of them */
		frameShift = 7;
		const { container, to } = await start();
		to(SHOW_AT + 6);
		expect(states(container)).toEqual([false, false, false]);
		to(SHOW_AT + 7);
		expect(states(container)).toEqual([true, true, false]);
		to(LOOP + MARKER_HIDE + 6);
		expect(shown(marker(container))).toBe(true);
		to(LOOP + MARKER_HIDE + 7);
		expect(shown(marker(container))).toBe(false);
	});

	it("asks for frames only from a lead before a flip until the flip: none while the cards rest or play", async () => {
		const { container, to } = await start();
		to(SHOW_AT - SHOW_LEAD - 1);
		expect(frameAsks).toBe(0);
		/* both movers ask for every frame of the 0.3 s before their show (10 ms frames) and stop with it */
		to(SHOW_AT);
		expect(frameAsks).toBe(2 * (SHOW_LEAD / frameEvery));
		/* the brief: 0.05 s before its one show at 6.25 s */
		to(START + BRIEF_SHOW - REST_LEAD - 1);
		expect(frameAsks).toBe(2 * (SHOW_LEAD / frameEvery));
		to(START + BRIEF_SHOW);
		expect(states(container)).toEqual([true, true, true]);
		let asked = frameAsks;
		expect(asked).toBe(2 * (SHOW_LEAD / frameEvery) + REST_LEAD / frameEvery);
		/* nothing until 0.05 s before the marker's arrival, then 5 frames; the same for the needle */
		to(LOOP + MARKER_HIDE - REST_LEAD - 1);
		expect(frameAsks).toBe(asked);
		to(LOOP + MARKER_HIDE);
		expect(frameAsks).toBe((asked += REST_LEAD / frameEvery));
		to(LOOP + NEEDLE_HIDE - REST_LEAD - 1);
		expect(frameAsks).toBe(asked);
		to(LOOP + NEEDLE_HIDE);
		expect(frameAsks).toBe((asked += REST_LEAD / frameEvery));
		/* and none for the 3.4 s until the next show's lead */
		to(LOOP + SHOW_AT - SHOW_LEAD - 1);
		expect(frameAsks).toBe(asked);
	});

	it("shows the brief's group once, 1 s into its first story, and keeps it shown", async () => {
		const { container, to } = await start();
		to(START + BRIEF_SHOW - 1);
		expect(shown(brief(container))).toBe(false);
		to(START + BRIEF_SHOW);
		expect(shown(brief(container))).toBe(true);
		advance(5 * 12800);
		expect(shown(brief(container))).toBe(true);
	});

	it("a wake-up timer 200 ms late still shows in the frame the fade-out starts in, and never shifts the next flip", async () => {
		const { container } = await start();
		/* the show's timer (due in 50 ms) runs 200 ms late against the loop's clock: 5.5 s, 0.1 s to go */
		skew += 200;
		advance(SHOW_AT - SHOW_LEAD - START);
		expect(states(container)).toEqual([false, false, false]);
		advance(99);
		expect(states(container)).toEqual([false, false, false]);
		advance(1);
		expect(states(container)).toEqual([true, true, false]);
		/* the loop's clock now reads 5.6 s: the marker's hide is due 6.4 - 5.6 + 1.6 s later, not 200 ms after that */
		advance(LOOP - SHOW_AT + MARKER_HIDE - 1);
		expect(shown(marker(container))).toBe(true);
		advance(1);
		expect(shown(marker(container))).toBe(false);
	});

	it("a wake-up timer later than its lead flips at once, without waiting for a frame", async () => {
		frameShift = 7;
		const { container } = await start();
		/* the show's timer runs 400 ms late: the clock already reads 5.65 s, the fade-out has begun */
		skew += 400;
		advance(SHOW_AT - SHOW_LEAD - START - 1);
		expect(states(container)).toEqual([false, false, false]);
		advance(1);
		expect(states(container)).toEqual([true, true, false]);
		expect(frameAsks).toBe(0);
	});

	it("a timer that runs early changes nothing and waits for its moment on the clock", async () => {
		/* the timers set as the loop starts run 30 ms before their time */
		const set = window.setTimeout;
		const asked: number[] = [];
		let early = true;
		window.setTimeout = ((fn: TimerHandler, ms = 0, ...rest: unknown[]) => {
			asked.push(ms);
			return set(fn, early ? Math.max(0, ms - 30) : ms, ...rest);
		}) as typeof window.setTimeout;
		try {
			const { container, to } = await start();
			early = false;
			asked.length = 0;
			to(SHOW_AT - SHOW_LEAD - 30);
			/* both show timers ran, at 5.27 s on the clock: no frame asked for, each asked for the 30 ms still to go */
			expect(asked).toEqual([30, 30]);
			expect(frameAsks).toBe(0);
			to(SHOW_AT - 1);
			expect(states(container)).toEqual([false, false, false]);
			expect(frameAsks).toBe(2 * (SHOW_LEAD / frameEvery));
			to(SHOW_AT);
			expect(states(container)).toEqual([true, true, false]);
		} finally {
			window.setTimeout = set;
		}
	});

	it("a timer a whole phase late applies what the clock says now", async () => {
		const { container } = await start();
		advance(SHOW_AT - START);
		expect(shown(marker(container))).toBe(true);
		/* the marker's hide timer runs 4 s late: the clock is already at 5.55 s, close to the next show */
		skew += 4000;
		advance(LOOP - SHOW_AT + MARKER_HIDE - REST_LEAD);
		expect(shown(marker(container))).toBe(false);
		/* the show is 50 ms away: it comes with its frame */
		advance(49);
		expect(shown(marker(container))).toBe(false);
		advance(1);
		expect(shown(marker(container))).toBe(true);
		/* clock: 5.6 s. The next hide comes 6.4 - 5.6 + 1.6 s later */
		advance(LOOP - SHOW_AT + MARKER_HIDE - 1);
		expect(shown(marker(container))).toBe(true);
		advance(1);
		expect(shown(marker(container))).toBe(false);
	});

	it("a timer reads the later of the timeline and performance.now(); a frame is judged by the timeline, as the animations are", async () => {
		/* outside a frame the document timeline stands at its last tick: here 16 ms behind performance.now() */
		skew = -16;
		const set = window.setTimeout;
		const asked: number[] = [];
		window.setTimeout = ((fn: TimerHandler, ms = 0, ...rest: unknown[]) => {
			asked.push(ms);
			return set(fn, ms, ...rest);
		}) as typeof window.setTimeout;
		try {
			const { container } = await start();
			/* the loop started at 5.25 s on the timeline = 5.266 s by performance.now(): the show's timers wait the 34 ms to 5.3 s */
			expect(asked.filter((ms) => ms === 34)).toHaveLength(2);
			asked.length = 0;
			advance(34);
			/* on time by performance.now(): straight to frames, not a second timer for the 16 ms the timeline is behind */
			expect(asked).toEqual([]);
			expect(frameAsks).toBe(2);
			/* 5.6 s on the timeline is 350 ms after the start; performance.now() passes 5.6 s 16 ms sooner and flips nothing */
			advance(340 - 34);
			expect(states(container)).toEqual([false, false, false]);
			advance(9);
			expect(states(container)).toEqual([false, false, false]);
			advance(1);
			expect(states(container)).toEqual([true, true, false]);
		} finally {
			window.setTimeout = set;
		}
	});

	it("a hidden tab stops the flips with the animations, and both resume on the shifted clock", async () => {
		const { container } = await start();
		advance(SHOW_AT - START + 200);
		expect(states(container)).toEqual([true, true, false]);
		const origin = performance.now() - 5800;
		setTabHidden(true);
		expect(made.every((a) => a.state === "paused")).toBe(true);
		advance(60_000);
		/* nothing flipped while hidden: the brief (due 0.45 s in) and the hides (due 2.2 s in) all waited */
		expect(states(container)).toEqual([true, true, false]);
		setTabHidden(false);
		expect(states(container)).toEqual([true, true, false]);
		expect(new Set(made.map((a) => a.startTime))).toEqual(new Set([origin + 60_000, origin + 60_000 + START]));
		/* the loop is still 5.8 s in: the brief shows 0.45 s later, the marker hides 2.2 s later */
		advance(START + BRIEF_SHOW - 5800 - 1);
		expect(shown(brief(container))).toBe(false);
		advance(1);
		expect(shown(brief(container))).toBe(true);
		advance(LOOP + MARKER_HIDE - (START + BRIEF_SHOW) - 1);
		expect(shown(marker(container))).toBe(true);
		advance(1);
		expect(shown(marker(container))).toBe(false);
	});

	it("a tab hidden while the page asks for frames stops asking, and the show still comes with its frame on the shifted clock", async () => {
		const { container } = await start();
		/* 5.45 s: 0.15 s into the show's lead */
		advance(200);
		expect(states(container)).toEqual([false, false, false]);
		expect(frameAsks).toBeGreaterThan(0);
		setTabHidden(true);
		const asked = frameAsks;
		advance(60_000);
		expect(frameAsks).toBe(asked);
		expect(states(container)).toEqual([false, false, false]);
		setTabHidden(false);
		expect(states(container)).toEqual([false, false, false]);
		advance(149);
		expect(states(container)).toEqual([false, false, false]);
		advance(1);
		expect(states(container)).toEqual([true, true, false]);
	});

	it("reduced motion returns every group to rest and stops the timers; motion back on joins the loop where it is", async () => {
		const { container } = await start();
		advance(START + BRIEF_SHOW - START);
		expect(states(container)).toEqual([true, true, true]);
		const origin = performance.now() - (START + BRIEF_SHOW);
		const before = made.length;
		setReduced(true);
		expect(made.every((a) => a.state === "idle")).toBe(true);
		expect(states(container)).toEqual([false, false, false]);
		expect(list(container)).not.toHaveAttribute("data-lp-steps-run");
		expect(marker(container).getAttribute("style") ?? "").not.toContain("visibility");
		advance(3 * LOOP);
		expect(states(container)).toEqual([false, false, false]);
		/* 6.25 + 19.2 s on the clock = 6.25 s into a loop: both movers are shown, the brief long since */
		setReduced(false);
		await flush();
		expect(list(container)).toHaveAttribute("data-lp-steps-run");
		expect(states(container)).toEqual([true, true, true]);
		const again = made.slice(before);
		expect(again).toHaveLength(26);
		expect(new Set(again.map((a) => a.startTime))).toEqual(new Set([origin, origin + START]));
		/* and the next hide is where the clock puts it: 0.15 + 1.6 s later */
		advance(LOOP - 6250 + MARKER_HIDE - 1);
		expect(shown(marker(container))).toBe(true);
		advance(1);
		expect(shown(marker(container))).toBe(false);
	});

	it("reduced motion while the page asks for frames stops the asking", async () => {
		const { container } = await start();
		advance(200);
		expect(frameAsks).toBeGreaterThan(0);
		setReduced(true);
		const asked = frameAsks;
		advance(3 * LOOP);
		expect(frameAsks).toBe(asked);
		expect(states(container)).toEqual([false, false, false]);
	});

	it("unmounting clears the timers and the frames asked for, and leaves the groups at rest", async () => {
		const { container, unmount } = await start();
		advance(SHOW_AT - START);
		const groups = [marker(container), needle(container), brief(container)];
		expect(groups.map(shown)).toEqual([true, true, false]);
		/* on to 0.02 s before the brief's show: its frames are being asked for */
		advance(BRIEF_SHOW - (SHOW_AT - START) - 20);
		const asked = frameAsks;
		unmount();
		expect(made.every((a) => a.state === "idle")).toBe(true);
		expect(groups.map(shown)).toEqual([false, false, false]);
		expect(vi.getTimerCount()).toBe(0);
		advance(3 * LOOP);
		expect(groups.map(shown)).toEqual([false, false, false]);
		expect(frameAsks).toBe(asked);
	});

	it("a layout switch mounts new cards that join the loop where it is, with that moment's visibility", async () => {
		const { container, rerender, Features, to } = await start("desktop");
		const origin = performance.now() - START;
		/* to 6.3 s of the loop: the movers shown, the brief shown */
		to(6300);
		expect(states(container)).toEqual([true, true, true]);
		const old = marker(container);
		const before = made.length;
		rerender(<Features key="tablet" layout="tablet" actions={actions} />);
		expect(marker(container)).not.toBe(old);
		expect(states(container)).toEqual([false, false, false]);
		MockIO.enter(list(container), "100% 0px");
		await flush();
		expect(states(container)).toEqual([true, true, true]);
		expect(new Set(made.slice(before).map((a) => a.startTime))).toEqual(new Set([origin, origin + START]));
		/* the old cards' timers are gone: only the new ones flip, at the loop's own times */
		to(LOOP + MARKER_HIDE - 1);
		expect(states(container)).toEqual([true, true, true]);
		to(LOOP + MARKER_HIDE);
		expect(states(container)).toEqual([false, true, true]);
		/* and a switch while the movers are hidden (3 s in) mounts them hidden, the brief shown */
		to(LOOP + 3000);
		rerender(<Features key="phone" layout="phone" actions={actions} />);
		MockIO.enter(list(container), "100% 0px");
		await flush();
		expect(states(container)).toEqual([false, false, true]);
		to(LOOP + SHOW_AT - 1);
		expect(states(container)).toEqual([false, false, true]);
		to(LOOP + SHOW_AT);
		expect(states(container)).toEqual([true, true, true]);
	});

	it("starts nothing under reduced motion: no animation, no timer, no frame, every group at rest", async () => {
		reduced = true;
		const { container } = await start();
		expect(made).toHaveLength(0);
		expect(list(container)).not.toHaveAttribute("data-lp-steps-run");
		advance(3 * LOOP);
		expect(states(container)).toEqual([false, false, false]);
		expect(frameAsks).toBe(0);
	});
});
