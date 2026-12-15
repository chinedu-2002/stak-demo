/**
 * How It Works (app/landing/sections/HowItWorks.tsx), the parts that cost a first visit (BRIEF N21 R2, 2026-12-15):
 *
 * - the deck's light beam is a bitmap of Figma's vector (Chrome's own pixels of deck-beam.svg, 4 times the frame), in
 *   the same frame with the same bleed: the live 5-stop gradient path was about 2 of the 18-19 GPU programs compiled in
 *   the one frame that first draws card 02. The box stays Figma's live vector (deck-box.svg), as committed: as a bitmap
 *   the dark fold lines between its faces came out 21-87 % fainter (the review, 2026-12-15), and a visitor must see no
 *   change;
 * - the two phone demos' pictures are fetched and decoded early (three windows ahead, which on most screens is true as
 *   soon as the section mounts, or once the page has loaded and is idle, whichever comes first), while their loops
 *   still start only within one window of the view, never under reduced motion, and never again once started (the
 *   owner, 2026-12-06: "it should be active always and running").
 *
 * jsdom lays nothing out and plays no animation: IntersectionObserver, requestIdleCallback, img.decode() and
 * el.animate() are stood in for here; the pixels and the motion are checked in Chrome (perf-1212/hiw).
 */
import { act, cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Layout } from "../frames";
import { HowItWorks } from "../sections/HowItWorks";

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

async function setReduced(value: boolean) {
	reduced = value;
	await act(async () => {
		for (const l of [...mqListeners]) l({ matches: value } as MediaQueryListEvent);
	});
}

/* ───── IntersectionObserver, fired by hand ───── */

class MockIO {
	static all: MockIO[] = [];
	readonly targets = new Set<Element>();
	readonly callback: IntersectionObserverCallback;
	readonly options: IntersectionObserverInit;
	constructor(callback: IntersectionObserverCallback, options: IntersectionObserverInit = {}) {
		this.callback = callback;
		this.options = options;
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
	/** the observer watching `el` with this rootMargin, or none (never made, or it has let go) */
	static find(el: Element, margin: string): MockIO | undefined {
		return MockIO.all.find((o) => o.targets.has(el) && o.options.rootMargin === margin);
	}
}

/** brings `el` within the observer's margin, as the browser would report it */
async function reach(el: Element, margin: string) {
	const io = MockIO.find(el, margin);
	if (!io) throw new Error(`no observer with rootMargin ${margin} watches this element`);
	await act(async () => {
		io.callback([{ target: el, isIntersecting: true } as unknown as IntersectionObserverEntry], io as unknown as IntersectionObserver);
	});
}

/* ───── the page's load, the browser's idle time, decodes and Web Animations ───── */

let readyState: DocumentReadyState = "complete";
let idle: Map<number, () => void>;
let idleSeq = 0;
let animated: Element[];
let decoded: HTMLImageElement[];

async function pageLoads() {
	readyState = "complete";
	await act(async () => {
		window.dispatchEvent(new Event("load"));
	});
}
async function browserIdles() {
	await act(async () => {
		for (const [id, run] of [...idle]) {
			idle.delete(id);
			run();
		}
	});
}

const MARGIN = { start: "100% 0px", preload: "300% 0px" };

beforeEach(() => {
	reduced = false;
	mqListeners.clear();
	MockIO.all = [];
	readyState = "complete";
	idle = new Map();
	animated = [];
	decoded = [];
	vi.useFakeTimers();
	vi.stubGlobal("IntersectionObserver", MockIO);
	vi.stubGlobal("requestIdleCallback", (run: () => void) => {
		idle.set(++idleSeq, run);
		return idleSeq;
	});
	vi.stubGlobal("cancelIdleCallback", (id: number) => {
		idle.delete(id);
	});
	Object.defineProperty(document, "readyState", { configurable: true, get: () => readyState });
	Object.defineProperty(HTMLImageElement.prototype, "decode", {
		configurable: true,
		value(this: HTMLImageElement) {
			decoded.push(this);
			return Promise.resolve();
		},
	});
	Object.defineProperty(Element.prototype, "animate", {
		configurable: true,
		value(this: Element) {
			animated.push(this);
			return { cancel() {}, pause() {}, play() {}, onfinish: null, currentTime: 0 };
		},
	});
});
afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.unstubAllGlobals();
	Reflect.deleteProperty(document, "readyState");
	Reflect.deleteProperty(HTMLImageElement.prototype, "decode");
	Reflect.deleteProperty(Element.prototype, "animate");
});

const actions = { signup: vi.fn(), scrollTo: vi.fn(), email: vi.fn(), subscribe: vi.fn() };

function mount(layout: Layout = "desktop") {
	const view = render(
		<div className="landing-scroll">
			<HowItWorks layout={layout} actions={actions} />
		</div>,
	);
	const demo = (kind: "brands" | "mystak") => {
		const el = view.container.querySelector<HTMLElement>(`[data-steps="${kind}"]`);
		if (!el) throw new Error(`no ${kind} demo`);
		return el;
	};
	const pictures = () => Array.from(view.container.querySelectorAll<HTMLImageElement>("[data-steps] img[data-src]"));
	return { ...view, demo, pictures, loaded: () => pictures().filter((img) => img.getAttribute("src")) };
}

const file = (img: HTMLImageElement) => (img.getAttribute("src") ?? "").split("/").pop();
/** the inset of the bleed box round a deck picture ("0px" and "0" are the same length) */
const insetOf = (img: HTMLImageElement) => (img.parentElement?.style.inset ?? "").replace(/0px/g, "0");
const inline = (el: HTMLElement | null | undefined, prop: string) => el?.style.getPropertyValue(prop) ?? "";

describe.each<Layout>(["desktop", "tablet", "phone"])("the deck's art on the %s frame", (layout) => {
	const art = (container: HTMLElement) => Array.from(container.querySelectorAll<HTMLImageElement>(".lp-deck img"));
	const named = (container: HTMLElement, name: string) => art(container).filter((img) => file(img) === name);

	it("draws each card's box from Figma's live vector and its light beam from the bitmap", () => {
		const { container } = mount(layout);
		const files = art(container).map(file);
		/* the box keeps its vector edges: a bitmap of it softens the fold lines between its faces */
		expect(files.filter((f) => f === "deck-box.svg")).toHaveLength(3);
		expect(files.filter((f) => f?.startsWith("deck-box-"))).toEqual([]);
		/* the beam (a path filled at 10 % opacity, no hard edge) is the bitmap: one file for every screen density */
		expect(files.filter((f) => f === "deck-beam-4x.png")).toHaveLength(3);
		expect(files.filter((f) => f === "deck-beam.svg" || f === "deck-beam-2x.png")).toEqual([]);
		/* one coin per card stays */
		expect(files.filter((f) => f?.startsWith("coin-"))).toHaveLength(3);
	});

	it("keeps both pictures in the vector's own frame with Figma's export bleed, stretched to it", () => {
		const { container } = mount(layout);
		const boxes = named(container, "deck-box.svg");
		const beams = named(container, "deck-beam-4x.png");
		/* three of each, or the loops below would check nothing */
		expect(boxes).toHaveLength(3);
		expect(beams).toHaveLength(3);
		for (const img of boxes) expect(insetOf(img)).toBe("0 -7.17% -13.17% -4.34%");
		for (const img of beams) expect(insetOf(img)).toBe("0 0.39% 0 0.37%");
		for (const img of [...boxes, ...beams]) {
			/* one file each, whatever the screen: no srcset picks another by density */
			expect(img.hasAttribute("srcset")).toBe(false);
			/* fills the bleed box whatever the file's pixel size (object-fit stays the default, fill) */
			expect(img.className).toContain("size-full");
			expect(img.className).toContain("max-w-none");
			expect(img.className).not.toMatch(/object-(cover|contain|none)/);
			expect(img.getAttribute("alt")).toBe("");
		}
	});
});

describe("the phone demos' pictures", () => {
	it("are not fetched before the page has loaded", async () => {
		readyState = "loading";
		const { pictures, loaded } = mount();
		await browserIdles();
		expect(pictures()).toHaveLength(7);
		expect(loaded()).toEqual([]);
		expect(idle.size).toBe(0);
	});

	it("are fetched and decoded once the page has loaded and the browser is idle, without starting a loop", async () => {
		readyState = "loading";
		const { pictures, loaded } = mount();
		await pageLoads();
		/* loaded, but not idle yet (and, in this test, never within three windows) */
		expect(loaded()).toEqual([]);
		expect(idle.size).toBe(2);
		await browserIdles();
		expect(loaded()).toHaveLength(7);
		/* the three-windows watchers have let go too */
		expect(MockIO.all.filter((o) => o.options.rootMargin === MARGIN.preload && o.targets.size > 0)).toEqual([]);
		for (const img of pictures()) expect(img.getAttribute("src")).toBe(img.dataset.src);
		expect(new Set(decoded)).toEqual(new Set(pictures()));
		/* no loop: nothing animates, no layer has left its rest */
		vi.advanceTimersByTime(20000);
		expect(animated).toEqual([]);
		for (const el of Array.from(document.querySelectorAll<HTMLElement>("[data-step-patch], [data-step-page], [data-step-tap], [data-step-wipe]"))) {
			expect(inline(el, "opacity")).toBe("");
			expect(inline(el, "translate")).toBe("");
		}
	});

	it("asks for idle time at once when the page had already loaded", async () => {
		const { loaded } = mount();
		expect(idle.size).toBe(2);
		expect(loaded()).toEqual([]);
		await browserIdles();
		expect(loaded()).toHaveLength(7);
	});

	it("waits 1.5 s after the load where the browser has no idle callback", async () => {
		vi.stubGlobal("requestIdleCallback", undefined);
		readyState = "loading";
		const { loaded } = mount();
		await pageLoads();
		await act(async () => {
			vi.advanceTimersByTime(1400);
		});
		expect(loaded()).toEqual([]);
		await act(async () => {
			vi.advanceTimersByTime(200);
		});
		expect(loaded()).toHaveLength(7);
	});

	it("are fetched three windows ahead, before the page has loaded or gone idle (the usual case: the demos start that near)", async () => {
		readyState = "loading";
		const { demo, loaded } = mount();
		await reach(demo("brands"), MARGIN.preload);
		expect(loaded().map(file)).toEqual(Array(4).fill("step-brands-unpicked.webp"));
		expect(animated).toEqual([]);
		await reach(demo("mystak"), MARGIN.preload);
		expect(loaded()).toHaveLength(7);
		/* each watcher lets go after its one report, and the idle request is not made any more */
		expect(MockIO.find(demo("brands"), MARGIN.preload)).toBeUndefined();
		expect(MockIO.find(demo("mystak"), MARGIN.preload)).toBeUndefined();
		await pageLoads();
		expect(idle.size).toBe(0);
	});

	it("leave the loop's start where it was: within one window of the view, and then at once", async () => {
		const { demo, container } = mount();
		await browserIdles();
		const patches = Array.from(container.querySelectorAll<HTMLElement>("[data-step-patch]"));
		expect(patches.map((p) => inline(p, "opacity"))).toEqual(["", "", "", ""]);
		await reach(demo("brands"), MARGIN.start);
		/* the pictures were ready: the loop is at its second 0 in the same task (its first move is the tiles' fade) */
		expect(patches.map((p) => inline(p, "opacity"))).toEqual(["0", "0", "0", "0"]);
		await act(async () => {
			vi.advanceTimersByTime(50);
		});
		expect(patches.every((p) => animated.includes(p))).toBe(true);
		/* card 03's demo has not been reached: it rests */
		expect(inline(container.querySelector<HTMLElement>('[data-step-page="collection"]'), "translate")).toBe("");
		expect(MockIO.find(demo("brands"), MARGIN.start)).toBeUndefined();
	});

	it("still load on reaching the demo when the page never went idle", async () => {
		readyState = "loading";
		const { demo, loaded, container } = mount();
		await reach(demo("mystak"), MARGIN.start);
		expect(loaded().map(file)).toEqual(["step-mystak-collection.webp", "step-mystak-detail.webp", "step-mystak-chart-line.webp"]);
		expect(inline(container.querySelector<HTMLElement>('[data-step-page="collection"]'), "translate")).toBe("calc(100% + 2px) 0");
	});

	it("are fetched once only, whichever of idle, three windows and one window comes first", async () => {
		const { demo, pictures } = mount();
		await reach(demo("brands"), MARGIN.preload);
		await browserIdles();
		await reach(demo("brands"), MARGIN.start);
		await reach(demo("mystak"), MARGIN.start);
		expect(decoded.filter((img) => pictures().includes(img))).toHaveLength(7);
	});

	it("are not fetched under reduced motion, and are once it is switched off", async () => {
		reduced = true;
		const { demo, loaded } = mount();
		await reach(demo("brands"), MARGIN.preload);
		await browserIdles();
		expect(loaded()).toEqual([]);
		await setReduced(false);
		/* both demos had been asked for (three windows ahead, idle), neither reached: pictures only, no loop */
		expect(loaded()).toHaveLength(7);
		expect(animated).toEqual([]);
	});

	it("ask for nothing after the section is gone", async () => {
		readyState = "loading";
		const { unmount, pictures } = mount();
		const imgs = pictures();
		unmount();
		await pageLoads();
		expect(idle.size).toBe(0);
		expect(imgs.filter((img) => img.getAttribute("src"))).toEqual([]);
	});

	it("cancel their idle request when the section goes first", async () => {
		const { unmount, pictures } = mount();
		const imgs = pictures();
		expect(idle.size).toBe(2);
		unmount();
		expect(idle.size).toBe(0);
		expect(imgs.filter((img) => img.getAttribute("src"))).toEqual([]);
	});
});
