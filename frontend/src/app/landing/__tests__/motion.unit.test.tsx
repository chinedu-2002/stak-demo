/**
 * The landing's motion hooks (app/landing/motion.ts): the test site's reveal, count-up, marquee, hero, deck and nav
 * logic, in jsdom with a controllable IntersectionObserver, prefers-reduced-motion, element positions and fake clocks.
 * The motion itself (CSS) is not rendered by jsdom; these tests pin the state each piece puts on the page and when.
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { type ReactNode, StrictMode } from "react";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import {
	CountUp,
	createDeckMachine,
	cubicBezier,
	type DeckState,
	deckStyle,
	heroCoinStyle,
	heroRise,
	MARQUEE,
	MarqueeBox,
	MarqueeRow,
	marqueeCopies,
	mqClone,
	Reveal,
	RevealLine,
	scrollDuration,
	smoothScrollTo,
	useCurrentSection,
	useDeckLoop,
	useHeroEntrance,
	useMotionAllowed,
} from "../motion";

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

interface EntryInit {
	target: Element;
	isIntersecting: boolean;
	top?: number;
	left?: number;
}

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
	fire(list: EntryInit[]) {
		const entries = list.map((e) => ({ target: e.target, isIntersecting: e.isIntersecting, boundingClientRect: { top: e.top ?? 0, left: e.left ?? 0 } }) as unknown as IntersectionObserverEntry);
		this.callback(entries, this as unknown as IntersectionObserver);
	}
	/** the newest observer watching `el` */
	static watching(el: Element): MockIO {
		const io = MockIO.all.filter((o) => o.targets.has(el)).at(-1);
		if (!io) throw new Error("no observer watches this element");
		return io;
	}
	static withMargin(margin: string): MockIO {
		const io = MockIO.all.filter((o) => o.options.rootMargin === margin).at(-1);
		if (!io) throw new Error(`no observer with rootMargin ${margin}`);
		return io;
	}
}

/* ───── element positions: data-top is the element's top in the window (jsdom lays nothing out) ───── */

const realRect = Element.prototype.getBoundingClientRect;
const realOffsetParent = Object.getOwnPropertyDescriptor(HTMLElement.prototype, "offsetParent");

const FAKE = ["setTimeout", "clearTimeout", "setInterval", "clearInterval", "requestAnimationFrame", "cancelAnimationFrame", "performance", "Date"] as const;

beforeEach(() => {
	reduced = false;
	mqListeners.clear();
	MockIO.all = [];
	vi.stubGlobal("IntersectionObserver", MockIO);
	Element.prototype.getBoundingClientRect = function (this: Element) {
		const top = Number(this.getAttribute("data-top") ?? 0);
		return { top, bottom: top, left: 0, right: 0, width: 0, height: 0, x: 0, y: top, toJSON: () => ({}) } as DOMRect;
	};
	Object.defineProperty(HTMLElement.prototype, "offsetParent", {
		configurable: true,
		get() {
			return document.body;
		},
	});
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.unstubAllGlobals();
	Element.prototype.getBoundingClientRect = realRect;
	if (realOffsetParent) Object.defineProperty(HTMLElement.prototype, "offsetParent", realOffsetParent);
});

const advance = (ms: number) =>
	act(() => {
		vi.advanceTimersByTime(ms);
	});

/* ───────────────────────────── */

describe("cubicBezier (the site's solver)", () => {
	it("solves the reveal curve cubic-bezier(0.22, 1, 0.36, 1)", () => {
		const ease = cubicBezier(0.22, 1, 0.36, 1);
		expect(ease(0)).toBe(0);
		expect(ease(1)).toBe(1);
		expect(ease(0.5)).toBeCloseTo(0.9614, 3);
		let prev = 0;
		for (let t = 0.05; t < 1; t += 0.05) {
			const v = ease(t);
			expect(v).toBeGreaterThanOrEqual(prev);
			prev = v;
		}
	});
	it("is the identity for a straight curve", () => {
		const linear = cubicBezier(0, 0, 1, 1);
		expect(linear(0.3)).toBeCloseTo(0.3, 5);
		expect(linear(0.8)).toBeCloseTo(0.8, 5);
	});
});

describe("useMotionAllowed", () => {
	function Probe() {
		return <span>{useMotionAllowed() ? "motion" : "still"}</span>;
	}
	it("follows prefers-reduced-motion live", () => {
		render(<Probe />);
		expect(screen.getByText("motion")).toBeInTheDocument();
		setReduced(true);
		expect(screen.getByText("still")).toBeInTheDocument();
		setReduced(false);
		expect(screen.getByText("motion")).toBeInTheDocument();
	});
});

describe("Reveal", () => {
	it("hides an element below the fold and shows it once it crosses the line 12% above the bottom", () => {
		render(
			<Reveal kind="up" data-testid="r" data-top="2000">
				x
			</Reveal>,
		);
		const el = screen.getByTestId("r");
		expect(el).toHaveAttribute("data-lp-reveal", "up");
		expect(el.className).toBe("lp-rv-wait lp-rv-up");
		const io = MockIO.watching(el);
		expect(io.options.rootMargin).toBe("0px 0px -12% 0px");
		io.fire([{ target: el, isIntersecting: true }]);
		expect(el).toHaveClass("lp-rv-shown");
		expect(io.targets.has(el)).toBe(false);
	});

	it("leaves an element that is in view at mount alone", () => {
		render(
			<Reveal kind="up" data-testid="r" data-top="300">
				x
			</Reveal>,
		);
		expect(screen.getByTestId("r").className).toBe("");
		expect(MockIO.all).toHaveLength(0);
	});

	it("rises 40 px for 'rise' (the far class)", () => {
		render(
			<Reveal kind="rise" data-testid="r" data-top="2000">
				x
			</Reveal>,
		);
		expect(screen.getByTestId("r").className).toBe("lp-rv-wait lp-rv-far");
	});

	it("does nothing with reduced motion on", () => {
		reduced = true;
		render(
			<Reveal kind="up" data-testid="r" data-top="2000">
				x
			</Reveal>,
		);
		expect(screen.getByTestId("r").className).toBe("");
	});

	it("shows everything still waiting when reduced motion is switched on", () => {
		render(
			<>
				<Reveal kind="up" data-testid="a" data-top="2000" />
				<Reveal kind="rise" data-testid="b" data-top="3000" />
			</>,
		);
		setReduced(true);
		expect(screen.getByTestId("a")).toHaveClass("lp-rv-shown");
		expect(screen.getByTestId("b")).toHaveClass("lp-rv-shown");
	});

	it("survives StrictMode's double ref attach (armed once, still watched)", () => {
		render(
			<StrictMode>
				<Reveal kind="up" data-testid="r" data-top="2000" />
			</StrictMode>,
		);
		const el = screen.getByTestId("r");
		expect(el.className).toBe("lp-rv-wait lp-rv-up");
		MockIO.watching(el).fire([{ target: el, isIntersecting: true }]);
		expect(el).toHaveClass("lp-rv-shown");
	});

	it("'lines' masks each RevealLine, 0.08 s apart, and clips them only while armed", () => {
		render(
			<Reveal kind="lines" as="h2" data-testid="h" data-top="3000">
				<RevealLine className="block leading-[45px]">The Market Isn't Hard.</RevealLine>
				<RevealLine className="block leading-[45px]">It's Just Been Made That Way.</RevealLine>
				<RevealLine className="block">Third</RevealLine>
			</Reveal>,
		);
		const h = screen.getByTestId("h");
		expect(h.tagName).toBe("H2");
		expect(h).toHaveClass("lp-rv-lines");
		expect(h).not.toHaveClass("lp-rv-wait");
		const lines = Array.from(h.querySelectorAll<HTMLElement>(".lp-rv-in"));
		expect(lines.map((n) => n.style.getPropertyValue("--lp-rv-delay"))).toEqual(["0.000s", "0.080s", "0.160s"]);
		for (const n of lines) {
			expect(n).toHaveClass("lp-rv-wait", "lp-rv-mask", "block");
			expect(n.parentElement).toHaveClass("lp-rv-line");
		}
		MockIO.watching(h).fire([{ target: h, isIntersecting: true }]);
		for (const n of lines) expect(n).toHaveClass("lp-rv-shown");
	});

	it("a heading in view keeps its RevealLine wrappers but gets no reveal classes", () => {
		render(
			<Reveal kind="lines" as="h2" data-testid="h" data-top="10">
				<RevealLine className="block">Pick. Save. Practice.</RevealLine>
			</Reveal>,
		);
		const h = screen.getByTestId("h");
		expect(h.className).toBe("");
		expect(h.querySelector(".lp-rv-in")?.className).toBe("lp-rv-in block");
	});

	it("'stagger' hands out delays 0.4 s apart in reading order, and never less than 0.4 s after the last", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		render(
			<Reveal kind="stagger" as="ul" data-testid="g" data-top="2500">
				<li data-top="2600">01</li>
				<li data-top="2600">02</li>
				<li data-top="3200">03</li>
			</Reveal>,
		);
		const [a, b, c] = Array.from(screen.getByTestId("g").querySelectorAll("li"));
		for (const n of [a, b, c]) expect(n.className).toBe("lp-rv-wait lp-rv-far");
		const io = MockIO.watching(a);
		/* the observer reports them out of order; the left one goes first */
		io.fire([
			{ target: b, isIntersecting: true, top: 100, left: 400 },
			{ target: a, isIntersecting: true, top: 100, left: 0 },
		]);
		expect(a.style.getPropertyValue("--lp-rv-delay")).toBe("0.000s");
		expect(b.style.getPropertyValue("--lp-rv-delay")).toBe("0.400s");
		vi.advanceTimersByTime(100);
		io.fire([{ target: c, isIntersecting: true, top: 500 }]);
		expect(c.style.getPropertyValue("--lp-rv-delay")).toBe("0.700s");
		for (const n of [a, b, c]) expect(n).toHaveClass("lp-rv-shown");
	});

	it("'stagger' can take its items deeper than the direct children", () => {
		render(
			<Reveal kind="stagger" items=":scope > * > *" data-testid="g" data-top="2500">
				<div>
					<article>1</article>
					<article>2</article>
				</div>
				<div>
					<article>3</article>
				</div>
			</Reveal>,
		);
		const g = screen.getByTestId("g");
		expect(Array.from(g.querySelectorAll("article")).every((n) => n.classList.contains("lp-rv-far"))).toBe(true);
		expect(Array.from(g.children).some((n) => n.classList.contains("lp-rv-far"))).toBe(false);
	});
});

describe("CountUp", () => {
	const visible = (el: HTMLElement) => el.querySelector('[aria-hidden="true"]')?.textContent;

	it("waits at 0M+, then counts to 50M+ over 2.2 s once its Reveal crosses the line", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		render(
			<Reveal kind="up" data-testid="wall" data-top="2000">
				<CountUp value="50M+" data-testid="n" data-top="2100" />
			</Reveal>,
		);
		const n = screen.getByTestId("n");
		expect(n.tagName).toBe("P");
		expect(visible(n)).toBe("0M+");
		expect(n.querySelector(".sr-only")?.textContent).toBe("50M+");
		const wall = screen.getByTestId("wall");
		act(() => MockIO.watching(wall).fire([{ target: wall, isIntersecting: true }]));
		expect(wall).toHaveClass("lp-rv-shown");
		advance(300);
		const mid = Number.parseInt(visible(n) ?? "", 10);
		expect(mid).toBeGreaterThan(0);
		expect(mid).toBeLessThan(50);
		expect(visible(n)).toMatch(/^\d+M\+$/);
		advance(2000);
		expect(visible(n)).toBe("50M+");
	});

	it("follows the reveal curve: whole numbers, never down, 30 at the end", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		render(<CountUp value="30M+" as="span" data-testid="n" data-top="2100" />);
		const n = screen.getByTestId("n");
		act(() => MockIO.watching(n).fire([{ target: n, isIntersecting: true }]));
		const seen: number[] = [];
		for (let t = 0; t < 2300; t += 100) {
			advance(100);
			seen.push(Number.parseInt(visible(n) ?? "", 10));
		}
		expect(seen.every((v, i) => i === 0 || v >= seen[i - 1])).toBe(true);
		expect(seen.at(-1)).toBe(30);
		/* the curve is front-loaded: past half-way after a fifth of the time */
		expect(seen[4]).toBeGreaterThan(15);
	});

	it("paints each value in the frame that computes it (the site writes the text inside its rAF), not in a later React task", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		render(<CountUp value="50M+" data-testid="n" data-top="2100" />);
		const n = screen.getByTestId("n");
		act(() => MockIO.watching(n).fire([{ target: n, isIntersecting: true }]));
		const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
		const prev = env.IS_REACT_ACT_ENVIRONMENT;
		/* frames run outside act, as in a browser: whatever React has not committed by the end of the frame is not painted */
		env.IS_REACT_ACT_ENVIRONMENT = false;
		const seen: string[] = [];
		try {
			for (let i = 0; i < 40; i++) {
				vi.advanceTimersByTime(16);
				const painted = visible(n) ?? "";
				seen.push(painted);
				/* nothing is left pending: flushing React changes nothing */
				act(() => {});
				expect(visible(n)).toBe(painted);
				env.IS_REACT_ACT_ENVIRONMENT = false;
			}
		} finally {
			env.IS_REACT_ACT_ENVIRONMENT = prev;
		}
		const values = seen.map((v) => Number.parseInt(v, 10));
		expect(values.some((v) => v > 0 && v < 50)).toBe(true);
		expect(values.every((v, i) => i === 0 || v >= values[i - 1])).toBe(true);
		advance(3000);
		expect(visible(n)).toBe("50M+");
	});

	it("shows the final text at once when in view at mount or with reduced motion", () => {
		render(<CountUp value="50M+" data-testid="a" data-top="200" />);
		expect(visible(screen.getByTestId("a"))).toBe("50M+");
		cleanup();
		reduced = true;
		render(<CountUp value="30M+" data-testid="b" data-top="2200" />);
		expect(visible(screen.getByTestId("b"))).toBe("30M+");
	});

	it("jumps to the final text when reduced motion is switched on mid-count", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		render(<CountUp value="50M+" data-testid="n" data-top="2100" />);
		const n = screen.getByTestId("n");
		act(() => MockIO.watching(n).fire([{ target: n, isIntersecting: true }]));
		advance(200);
		expect(visible(n)).not.toBe("50M+");
		setReduced(true);
		expect(visible(n)).toBe("50M+");
		advance(3000);
		expect(visible(n)).toBe("50M+");
	});
});

describe("Marquee", () => {
	it("is a focusable, labelled group whose rows run near the view and carry the site's distance and duration", () => {
		const row = MARQUEE.earlyMomentum.top;
		render(
			<MarqueeBox label="What new investors are saying" data-testid="box">
				<MarqueeRow as="ul" distance={row.distance.desktop} duration={row.duration} data-testid="row">
					<li>Let's STAK it!</li>
					<li {...mqClone("shrink-0")}>Let's STAK it!</li>
				</MarqueeRow>
			</MarqueeBox>,
		);
		const box = screen.getByTestId("box");
		expect(box).toHaveAttribute("tabindex", "0");
		expect(box).toHaveAttribute("role", "group");
		expect(box).toHaveAttribute("aria-label", "What new investors are saying");
		expect(box.className).toBe("lp-mq-box lp-mq-ring lp-mq-on");
		const r = screen.getByTestId("row");
		expect(r.tagName).toBe("UL");
		expect(r).toHaveClass("lp-mq-row");
		expect(r.style.getPropertyValue("--lp-mq-to")).toBe("-1316.095px");
		expect(r.style.getPropertyValue("--lp-mq-dur")).toBe("43.87s");
		const clone = r.querySelectorAll("li")[1];
		expect(clone).toHaveAttribute("aria-hidden", "true");
		expect(clone.className).toBe("lp-mq-clone shrink-0");

		const io = MockIO.watching(box);
		expect(io.options.rootMargin).toBe("100% 0px");
		expect(box).not.toHaveAttribute("data-mq-run");
		io.fire([{ target: box, isIntersecting: true }]);
		expect(box).toHaveAttribute("data-mq-run");
	});

	it("once started, keeps its rows running out of view: no pause, no restart (owner 2026-12-06, BRIEF N15)", () => {
		render(
			<MarqueeBox label="What new investors are saying" data-testid="box">
				<MarqueeRow distance={-100} duration={10} />
			</MarqueeBox>,
		);
		const box = screen.getByTestId("box");
		const io = MockIO.watching(box);
		io.fire([{ target: box, isIntersecting: true }]);
		/* started once: the observer lets go, so leaving the view (or coming back) changes nothing */
		expect(io.targets.has(box)).toBe(false);
		io.fire([{ target: box, isIntersecting: false }]);
		expect(box).toHaveAttribute("data-mq-run");
		io.fire([{ target: box, isIntersecting: true }]);
		expect(box).toHaveAttribute("data-mq-run");
	});

	it("holds the rows and rings only when focus arrives by keyboard; a click's focus, and the keys pressed after it, never do (review 2026-12-06)", () => {
		const onFocus = vi.fn();
		const onBlur = vi.fn();
		render(
			<MarqueeBox label="Photos from the STAK community" ring="inset" data-testid="box" onFocus={onFocus} onBlur={onBlur}>
				<MarqueeRow distance={-100} duration={10} />
			</MarqueeBox>,
		);
		const box = screen.getByTestId("box");
		MockIO.watching(box).fire([{ target: box, isIntersecting: true }]);
		/* the browser's :focus-visible, by hand: false for a mouse click's focus; Chrome turns it on for that same focus at
		   the next key press (and it is on for a Tab's focus) */
		const realMatches = Element.prototype.matches;
		let visible = false;
		Element.prototype.matches = function (this: Element, selector: string) {
			return selector === ":focus-visible" ? visible && document.activeElement === this : realMatches.call(this, selector);
		} as typeof realMatches;
		try {
			/* a mouse click focuses the box: the rows keep running, no ring */
			act(() => box.focus());
			expect(document.activeElement).toBe(box);
			expect(box).not.toHaveAttribute("data-mq-hold");
			/* the visitor scrolls on with the arrow keys / Space: :focus-visible turns on, nothing else changes */
			visible = true;
			fireEvent.keyDown(box, { key: "ArrowDown" });
			fireEvent.keyDown(box, { key: " " });
			expect(box).not.toHaveAttribute("data-mq-hold");
			expect(box).toHaveAttribute("data-mq-run");
			/* focus leaves, then a Tab brings it back: held (paused, ring) while it stays */
			act(() => box.blur());
			act(() => box.focus());
			expect(box).toHaveAttribute("data-mq-hold");
			/* Tab out: let go */
			act(() => box.blur());
			expect(box).not.toHaveAttribute("data-mq-hold");
			/* the box's own focus handlers still run */
			expect(onFocus).toHaveBeenCalledTimes(2);
			expect(onBlur).toHaveBeenCalledTimes(2);
		} finally {
			Element.prototype.matches = realMatches;
		}
	});

	it("a browser without :focus-visible never holds the rows", () => {
		render(<MarqueeBox label="Photos from the STAK community" data-testid="box" />);
		const box = screen.getByTestId("box");
		const realMatches = Element.prototype.matches;
		Element.prototype.matches = function (this: Element, selector: string) {
			if (selector === ":focus-visible") throw new SyntaxError("unknown pseudo-class");
			return realMatches.call(this, selector);
		} as typeof realMatches;
		try {
			act(() => box.focus());
			expect(box).not.toHaveAttribute("data-mq-hold");
		} finally {
			Element.prototype.matches = realMatches;
		}
	});

	it("gets its pictures loaded and decoded when it starts (one window ahead), not as they scroll in", () => {
		render(
			<MarqueeBox label="What new investors are saying" data-testid="box">
				<img alt="" src="a.webp" loading="lazy" data-testid="lazy" />
				<img alt="" src="b.jpg" data-testid="plain" />
			</MarqueeBox>,
		);
		const box = screen.getByTestId("box");
		const lazy = screen.getByTestId("lazy") as HTMLImageElement;
		const plain = screen.getByTestId("plain") as HTMLImageElement;
		const decodes = [lazy, plain].map((img) => {
			const decode = vi.fn(() => Promise.resolve());
			Object.defineProperty(img, "decode", { configurable: true, value: decode });
			return decode;
		});
		expect(lazy).toHaveAttribute("loading", "lazy");
		expect(decodes[0]).not.toHaveBeenCalled();
		MockIO.watching(box).fire([{ target: box, isIntersecting: true }]);
		expect(lazy).toHaveAttribute("loading", "eager");
		expect(plain).not.toHaveAttribute("loading");
		for (const decode of decodes) expect(decode).toHaveBeenCalledTimes(1);
	});

	it("observes with the page's scroll container as the root, so the one-window start margin reaches past the view", () => {
		render(
			<div className="landing-scroll" data-testid="scroller">
				<section data-section="earlyMomentum">
					<MarqueeBox label="What new investors are saying" data-testid="box" />
				</section>
			</div>,
		);
		const box = screen.getByTestId("box");
		const io = MockIO.watching(box);
		expect(io.options.root).toBe(screen.getByTestId("scroller"));
		expect(io.options.rootMargin).toBe("100% 0px");
		cleanup();
		/* outside the landing's scroller (no such ancestor): the viewport */
		render(<MarqueeBox label="Photos from the STAK community" data-testid="box" />);
		expect(MockIO.watching(screen.getByTestId("box")).options.root ?? null).toBeNull();
	});

	it("drops lp-mq-on with reduced motion (rows hold Figma's places, copies hide)", () => {
		render(<MarqueeBox label="Photos from the STAK community" ring="inset" data-testid="box" />);
		const box = screen.getByTestId("box");
		expect(box).toHaveClass("lp-mq-ring-inset", "lp-mq-on");
		setReduced(true);
		expect(box).not.toHaveClass("lp-mq-on");
	});

	it("maps every row to its frame: one period of Figma's tiles, the site's seconds", () => {
		expect(MARQUEE.earlyMomentum.middle.duration).toBe(33.75);
		expect(MARQUEE.earlyMomentum.bottom.duration).toBe(48.74);
		expect(MARQUEE.earlyMomentum.top.distance.phone).toBeCloseTo(-5 * (197.542 + 10.52), 6);
		expect(MARQUEE.community.stak.distance.desktop).toBe(-4 * 367);
		expect(MARQUEE.community.it.distance.desktop).toBe(5 * 367);
		expect(MARQUEE.community.it.distance.tablet).toBeCloseTo(5 * 289.2231, 3);
		expect(MARQUEE.community.up.distance.phone).toBeCloseTo(-5 * 219.5122, 3);
	});
});

describe("marqueeCopies: photo rows that run to the window's edges (owner 2026-12-06, BRIEF N17)", () => {
	/* The Community rows as each frame places them: Figma's x of the first tile, one period (tiles + gaps) and the loop's
	   move (MARQUEE.community), per layout */
	const ROWS: Array<[string, number, number, number, number]> = [
		/* [name, frame width, x, period, distance] */
		["desktop stak", 1400, 110.5, 4 * 367, MARQUEE.community.stak.distance.desktop],
		["desktop it", 1400, -155, 5 * 367, MARQUEE.community.it.distance.desktop],
		["desktop up", 1400, -49, 5 * 367, MARQUEE.community.up.distance.desktop],
		["tablet stak", 810, -149.7636260986328, -MARQUEE.community.stak.distance.tablet, MARQUEE.community.stak.distance.tablet],
		["tablet it", 810, -358.99724609374243, MARQUEE.community.it.distance.tablet, MARQUEE.community.it.distance.tablet],
		["phone up", 390, -225.5986099243164, -MARQUEE.community.up.distance.phone, MARQUEE.community.up.distance.phone],
	];
	/** the strip's ends at the loop's start, and whether it covers [-side, width + side] at every moment of the loop */
	function covers(width: number, x: number, period: number, distance: number, side: number, before: number, after: number): boolean {
		const a = x - before * period;
		const b = x + (1 + after) * period;
		/* the move is linear, so its two ends are the worst moments */
		return [0, distance].every((t) => a + t <= -side + 1e-6 && b + t >= width + side - 1e-6);
	}

	it("keeps one copy on each side at the frame widths (the DOM and the motion the static checks measured)", () => {
		for (const [, width, x, period, distance] of ROWS) {
			expect(marqueeCopies({ x, period, distance, width, side: 0 })).toEqual({ before: 1, after: 1 });
		}
	});

	it("covers the window at every moment of the loop, moving or at rest, for every side area up to a 7680 px screen", () => {
		for (const [name, width, x, period, distance] of ROWS) {
			for (const side of [0, 0.5, 50, 260, 580, 1020, 1860, 3140]) {
				const { before, after } = marqueeCopies({ x, period, distance, width, side });
				expect(covers(width, x, period, distance, side, before, after), `${name} side ${side}`).toBe(true);
				/* and no more copies than that (one fewer on either side leaves a gap, unless it is the one kept) */
				if (before > 1) expect(covers(width, x, period, distance, side, before - 1, after), `${name} side ${side} before`).toBe(false);
				if (after > 1) expect(covers(width, x, period, distance, side, before, after - 1), `${name} side ${side} after`).toBe(false);
			}
		}
	});

	it("the desktop rows at 7680 wide: a few periods each way, not hundreds of tiles", () => {
		const stak = marqueeCopies({ x: 110.5, period: 1468, distance: -1468, width: 1400, side: 3140 });
		expect(stak).toEqual({ before: 3, after: 4 });
		const itRow = marqueeCopies({ x: -155, period: 1835, distance: 1835, width: 1400, side: 3140 });
		expect(itRow).toEqual({ before: 3, after: 2 });
	});
});

describe("useHeroEntrance", () => {
	function Hero() {
		const hero = useHeroEntrance();
		return (
			<section data-testid="hero" className={hero.className}>
				<h1 data-testid="title" {...heroRise("title", "m-0")}>
					The Stock Market
				</h1>
				<div data-testid="scene" {...hero.sceneProps}>
					<img alt="" className="lp-hero-coin" style={heroCoinStyle("nvidia")} />
				</div>
			</section>
		);
	}
	function Page({ k = 0 }: { k?: number }) {
		return (
			<div className="landing-scroll">
				<Hero key={k} />
			</div>
		);
	}

	it("hides the text until the fonts are ready, then plays the scene once its images decode and a quarter is in view", async () => {
		render(<Page />);
		const hero = screen.getByTestId("hero");
		/* jsdom has no document.fonts: ready at once */
		expect(hero.className).toBe("lp-hero-anim lp-fonts-ready");
		const scene = screen.getByTestId("scene");
		expect(scene).toHaveAttribute("data-hero-scene", "");
		expect(scene).not.toHaveAttribute("data-playing");
		const io = MockIO.watching(scene);
		expect(io.options.threshold).toBe(0.25);
		await act(async () => {
			io.fire([{ target: scene, isIntersecting: true }]);
		});
		expect(scene).toHaveAttribute("data-playing", "");
		expect(hero.className).toBe("lp-hero-anim lp-fonts-ready");
	});

	it("waits at most 1.5 s for the fonts", async () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		Object.defineProperty(document, "fonts", { configurable: true, value: { load: () => new Promise(() => {}) } });
		try {
			render(<Page />);
			const hero = screen.getByTestId("hero");
			expect(hero.className).toBe("lp-hero-anim");
			await act(async () => {
				vi.advanceTimersByTime(1499);
			});
			expect(hero.className).toBe("lp-hero-anim");
			await act(async () => {
				vi.advanceTimersByTime(1);
			});
			expect(hero.className).toBe("lp-hero-anim lp-fonts-ready");
		} finally {
			Reflect.deleteProperty(document, "fonts");
		}
	});

	it("shows everything at rest if the scene has not started within 4 s", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		render(<Page />);
		const hero = screen.getByTestId("hero");
		advance(3999);
		expect(hero).toHaveClass("lp-hero-anim");
		advance(1);
		expect(hero.className).toBe("");
		expect(screen.getByTestId("scene")).not.toHaveAttribute("data-playing");
	});

	it("plays once per page: a remount (layout switch) shows the hero at rest", async () => {
		const { rerender } = render(<Page k={0} />);
		const scene = screen.getByTestId("scene");
		await act(async () => {
			MockIO.watching(scene).fire([{ target: scene, isIntersecting: true }]);
		});
		expect(scene).toHaveAttribute("data-playing");
		rerender(<Page k={1} />);
		expect(screen.getByTestId("hero").className).toBe("");
	});

	it("does nothing with reduced motion, and stops when it is switched on", () => {
		reduced = true;
		render(<Page />);
		expect(screen.getByTestId("hero").className).toBe("");
		cleanup();
		reduced = false;
		render(<Page />);
		expect(screen.getByTestId("hero")).toHaveClass("lp-hero-anim");
		setReduced(true);
		expect(screen.getByTestId("hero").className).toBe("");
	});

	it("gives the coins and text blocks the site's timings", () => {
		render(<Page />);
		const coin = screen.getByTestId("scene").querySelector("img") as HTMLImageElement;
		expect(coin.style.getPropertyValue("--lp-hero-delay")).toBe("0.4s");
		expect(coin.style.getPropertyValue("--lp-hero-dur")).toBe("0.95s");
		expect(coin.style.getPropertyValue("--lp-hero-fade")).toBe("0.38s");
		expect(coin.style.getPropertyValue("--lp-hero-rise")).toBe("148.842%");
		const title = screen.getByTestId("title");
		expect(title.className).toBe("lp-hero-rise m-0");
		expect(title.style.getPropertyValue("--lp-hero-text-delay")).toBe("0.05s");
		expect(heroRise("pill").style).toEqual({ "--lp-hero-text-delay": "0s" });
		expect(heroRise("body").style).toEqual({ "--lp-hero-text-delay": "0.35s" });
		expect(heroRise("cta").style).toEqual({ "--lp-hero-text-delay": "0.45s" });
	});
});

describe("createDeckMachine (the card stack loop)", () => {
	const IDS = ["nvda", "aapl", "googl"] as const;

	it("runs the site's first cycle: hold 1.8 s, tap Save, Saved for 1.3 s, swipe, re-enter at the back", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const m = createDeckMachine(IDS, () => {});
		expect(m.state).toEqual({ pos: { nvda: "front", aapl: "mid", googl: "back" }, tapped: null, saved: null, savedOn: false, swiping: false, loop: true });
		m.setVisible(true);
		vi.advanceTimersByTime(1799);
		expect(m.state.tapped).toBeNull();
		vi.advanceTimersByTime(1);
		expect(m.state.tapped).toBe("nvda");
		vi.advanceTimersByTime(110);
		expect(m.state).toMatchObject({ tapped: null, saved: "nvda", savedOn: true });
		vi.advanceTimersByTime(1300);
		expect(m.state.savedOn).toBe(false);
		expect(m.state.swiping).toBe(false);
		vi.advanceTimersByTime(200);
		expect(m.state).toMatchObject({ swiping: true, pos: { nvda: "out", aapl: "front", googl: "mid" } });
		vi.advanceTimersByTime(600);
		expect(m.state).toMatchObject({ swiping: false, saved: null, pos: { nvda: "in", aapl: "front", googl: "mid" } });
		vi.advanceTimersByTime(40);
		expect(m.state.pos.nvda).toBe("back");
		m.dispose();
	});

	it("then holds 1.4 s and swipes without the Save beat on the second card", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const seen: DeckState[] = [];
		const m = createDeckMachine(IDS, (s) => seen.push(s));
		m.setVisible(true);
		vi.advanceTimersByTime(1800 + 110 + 1300 + 200 + 600); // first swipe done, nvda "in"
		const after = seen.length;
		vi.advanceTimersByTime(500 + 1399);
		expect(m.state.pos).toEqual({ nvda: "back", aapl: "front", googl: "mid" });
		vi.advanceTimersByTime(1);
		expect(m.state.pos).toEqual({ nvda: "mid", aapl: "out", googl: "front" });
		expect(seen.slice(after).some((s) => s.tapped !== null || s.savedOn)).toBe(false);
		m.dispose();
	});

	it("waits until it is first near the view, then keeps running off screen (owner 2026-12-06: active always, BRIEF N15)", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const m = createDeckMachine(IDS, () => {});
		vi.advanceTimersByTime(10000);
		expect(m.state.tapped).toBeNull();
		m.setVisible(true);
		vi.advanceTimersByTime(1500);
		/* scrolled out of view: the loop does not stop, it taps at 1.8 s as if nothing happened */
		m.setVisible(false);
		vi.advanceTimersByTime(299);
		expect(m.state.tapped).toBeNull();
		vi.advanceTimersByTime(1);
		expect(m.state.tapped).toBe("nvda");
		vi.advanceTimersByTime(110 + 1300 + 200);
		expect(m.state.pos.nvda).toBe("out");
		/* back in view: no restart either */
		m.setVisible(true);
		expect(m.state.pos.nvda).toBe("out");
		m.dispose();
	});

	it("pauses only while the tab is hidden, and keeps its rhythm: the step resumes with the time it had left", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const m = createDeckMachine(IDS, () => {});
		m.setVisible(true);
		vi.advanceTimersByTime(1500);
		const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
		m.visibilityChanged();
		vi.advanceTimersByTime(5000);
		expect(m.state.tapped).toBeNull();
		hidden.mockReturnValue(false);
		m.visibilityChanged();
		/* 0.3 s of the 1.8 s hold were left */
		vi.advanceTimersByTime(299);
		expect(m.state.tapped).toBeNull();
		vi.advanceTimersByTime(1);
		expect(m.state.tapped).toBe("nvda");
		hidden.mockRestore();
		m.dispose();
	});

	it("schedules every step on the loop's own clock, so a late timer does not push the next steps back", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const m = createDeckMachine(IDS, () => {});
		m.setVisible(true);
		/* the tap is due at 1.8 s; its timer fires 60 ms late (a busy frame) */
		const late = 60;
		const realNow = performance.now.bind(performance);
		const spy = vi.spyOn(performance, "now").mockImplementation(() => realNow() + late);
		vi.advanceTimersByTime(1800);
		expect(m.state.tapped).toBe("nvda");
		/* "Saved" is still due 0.11 s after 1.8 s, i.e. 50 ms after the late tap, not 110 ms after it */
		vi.advanceTimersByTime(49);
		expect(m.state.savedOn).toBe(false);
		vi.advanceTimersByTime(1);
		expect(m.state.savedOn).toBe(true);
		spy.mockRestore();
		m.dispose();
	});

	it("resets to rest when reduced motion is switched on, and starts over when it is off again", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const m = createDeckMachine(IDS, () => {});
		m.setVisible(true);
		vi.advanceTimersByTime(1800 + 110 + 1300 + 200);
		expect(m.state.pos.nvda).toBe("out");
		m.setReduced(true);
		expect(m.state).toEqual({ pos: { nvda: "front", aapl: "mid", googl: "back" }, tapped: null, saved: null, savedOn: false, swiping: false, loop: false });
		vi.advanceTimersByTime(10000);
		expect(m.state.pos.nvda).toBe("front");
		m.setReduced(false);
		expect(m.state.loop).toBe(true);
		vi.advanceTimersByTime(1800);
		expect(m.state.tapped).toBe("nvda");
		m.dispose();
	});

	it("can leave the Save beat out", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const m = createDeckMachine(IDS, () => {}, { saveBeat: false });
		m.setVisible(true);
		vi.advanceTimersByTime(1800);
		expect(m.state).toMatchObject({ tapped: null, swiping: true, pos: { nvda: "out" } });
		m.dispose();
	});
});

describe("useDeckLoop", () => {
	function Deck() {
		const deck = useDeckLoop(["nvda", "aapl", "googl"]);
		return (
			<div data-testid="deck" className="lp-deck" {...deck.deckProps} style={deckStyle(1, { x: 61.241, y: 39.653, rotate: 4.03, scale: 0.7194491 }, { x: 61.162, y: 56.422, rotate: -2.33, scale: 0.8557581 })}>
				{["googl", "aapl", "nvda"].map((id) => (
					<div key={id} data-testid={id} className="lp-deck-card" {...deck.cardProps(id)} />
				))}
			</div>
		);
	}

	it("marks the cards' places, starts once the deck is within a window of the view and loops on out of view", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		render(
			<div className="landing-scroll" data-testid="scroller">
				<Deck />
			</div>,
		);
		const deck = screen.getByTestId("deck");
		expect(deck).toHaveAttribute("data-loop", "");
		expect(screen.getByTestId("nvda")).toHaveAttribute("data-pos", "front");
		expect(screen.getByTestId("aapl")).toHaveAttribute("data-pos", "mid");
		expect(screen.getByTestId("googl")).toHaveAttribute("data-pos", "back");
		const io = MockIO.watching(deck);
		expect(io.options.root).toBe(screen.getByTestId("scroller"));
		expect(io.options.rootMargin).toBe("100% 0px");
		advance(5000);
		expect(screen.getByTestId("nvda")).not.toHaveAttribute("data-tap");
		act(() => io.fire([{ target: deck, isIntersecting: true }]));
		/* started: the observer lets go (leaving the view no longer pauses it) */
		expect(io.targets.has(deck)).toBe(false);
		advance(1800);
		expect(screen.getByTestId("nvda")).toHaveAttribute("data-tap", "");
		advance(110);
		expect(screen.getByTestId("nvda")).toHaveAttribute("data-saved", "");
		expect(deck).toHaveAttribute("data-saved-on", "");
		advance(1500);
		expect(deck).toHaveAttribute("data-swiping", "");
		expect(screen.getByTestId("nvda")).toHaveAttribute("data-pos", "out");
		expect(screen.getByTestId("aapl")).toHaveAttribute("data-pos", "front");
		advance(600 + 40);
		expect(screen.getByTestId("nvda")).toHaveAttribute("data-pos", "back");
		expect(deck).not.toHaveAttribute("data-swiping");
	});

	it("writes each step straight onto the cards: the deck does not re-render while it loops (no React work per step)", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		let renders = 0;
		function CountedDeck() {
			const deck = useDeckLoop(["nvda", "aapl", "googl"]);
			renders += 1;
			return (
				<div data-testid="deck" className="lp-deck" {...deck.deckProps}>
					{["googl", "aapl", "nvda"].map((id) => (
						<div key={id} data-testid={id} className="lp-deck-card" {...deck.cardProps(id)} />
					))}
				</div>
			);
		}
		render(<CountedDeck />);
		const deck = screen.getByTestId("deck");
		act(() => MockIO.watching(deck).fire([{ target: deck, isIntersecting: true }]));
		const before = renders;
		advance(1800 + 110 + 1300 + 200 + 600 + 40 + 500 + 1400);
		expect(screen.getByTestId("aapl")).toHaveAttribute("data-pos", "out");
		expect(renders).toBe(before);
	});

	it("goes back to Figma's places in the DOM when reduced motion is switched on mid-loop", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		render(<Deck />);
		const deck = screen.getByTestId("deck");
		act(() => MockIO.watching(deck).fire([{ target: deck, isIntersecting: true }]));
		advance(1800 + 110 + 1300 + 200);
		expect(screen.getByTestId("nvda")).toHaveAttribute("data-pos", "out");
		expect(deck).toHaveAttribute("data-swiping", "");
		setReduced(true);
		expect(deck).not.toHaveAttribute("data-loop");
		expect(deck).not.toHaveAttribute("data-swiping");
		expect(screen.getByTestId("nvda")).toHaveAttribute("data-pos", "front");
		expect(screen.getByTestId("aapl")).toHaveAttribute("data-pos", "mid");
		expect(screen.getByTestId("googl")).toHaveAttribute("data-pos", "back");
		expect(screen.getByTestId("nvda")).not.toHaveAttribute("data-saved");
		advance(20000);
		expect(screen.getByTestId("nvda")).toHaveAttribute("data-pos", "front");
	});

	it("holds Figma's places and never loops with reduced motion", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		reduced = true;
		render(<Deck />);
		const deck = screen.getByTestId("deck");
		expect(deck).not.toHaveAttribute("data-loop");
		act(() => MockIO.watching(deck).fire([{ target: deck, isIntersecting: true }]));
		advance(20000);
		expect(screen.getByTestId("nvda")).toHaveAttribute("data-pos", "front");
		expect(screen.getByTestId("googl")).toHaveAttribute("data-pos", "back");
	});

	it("writes the geometry as the CSS variables motion.css reads", () => {
		const style = deckStyle(0.7858213, { x: 48.1655, y: 31.765, rotate: 4.03, scale: 0.7194427 }, { x: 48.0515, y: 44.16, rotate: -2.33, scale: 0.8557614 }) as Record<string, string>;
		expect(style["--lp-dk-back-x"]).toBe("48.1655px");
		expect(style["--lp-dk-back-r"]).toBe("4.03deg");
		expect(style["--lp-dk-mid-s"]).toBe("0.8557614");
		expect(style["--lp-dk-exit"]).toBe("94.2986px");
		expect(style["--lp-dk-hint"]).toBe("1.2573px");
		expect(style["--lp-dk-toast"]).toBe("-2.3575px");
	});
});

describe("useCurrentSection", () => {
	const KEYS = ["hero", "features", "howItWorks", "community"] as const;
	let release: () => void = () => {};
	function Nav() {
		const { current, pin } = useCurrentSection(KEYS);
		return (
			<nav>
				{KEYS.map((k) => (
					<a key={k} href={`#${k}`} data-testid={`link-${k}`} className="lp-nav-link" aria-current={current === k ? "true" : undefined}>
						{k}
					</a>
				))}
				<button type="button" onClick={() => pin("community", new Promise<void>((r) => (release = r)))}>
					go
				</button>
			</nav>
		);
	}
	function Page() {
		return (
			<>
				<Nav />
				<section data-section="hero" />
				<section data-section="problem" />
				<section data-section="howItWorks" />
				<section data-section="features" />
				<section data-section="community" />
			</>
		);
	}
	const currentLinks = () => Array.from(document.querySelectorAll('[aria-current="true"]')).map((n) => n.textContent);
	const section = (key: string) => document.querySelector(`[data-section="${key}"]`) as Element;

	it("marks the nav link whose section crosses the line 45% down the window, and none between them", () => {
		render(<Page />);
		const io = MockIO.withMargin("-45% 0px -54% 0px");
		expect(io.targets.size).toBe(5);
		act(() => io.fire([{ target: section("hero"), isIntersecting: true }]));
		expect(currentLinks()).toEqual(["hero"]);
		act(() =>
			io.fire([
				{ target: section("hero"), isIntersecting: false },
				{ target: section("problem"), isIntersecting: true },
			]),
		);
		expect(currentLinks()).toEqual([]);
		act(() =>
			io.fire([
				{ target: section("problem"), isIntersecting: false },
				{ target: section("howItWorks"), isIntersecting: true },
			]),
		);
		expect(currentLinks()).toEqual(["howItWorks"]);
	});

	it("pins a clicked link while the page scrolls to it, then follows the sections again", async () => {
		render(<Page />);
		const io = MockIO.withMargin("-45% 0px -54% 0px");
		act(() => io.fire([{ target: section("howItWorks"), isIntersecting: true }]));
		act(() => screen.getByText("go").click());
		expect(currentLinks()).toEqual(["community"]);
		act(() => io.fire([{ target: section("features"), isIntersecting: true }]));
		expect(currentLinks()).toEqual(["community"]);
		await act(async () => {
			release();
		});
		/* both in view: the first in the nav's order wins */
		expect(currentLinks()).toEqual(["features"]);
	});
});

describe("smoothScrollTo / scrollDuration (nav links)", () => {
	function scroller() {
		const el = document.createElement("div");
		Object.defineProperty(el, "scrollHeight", { value: 5000 });
		Object.defineProperty(el, "clientHeight", { value: 800 });
		Object.defineProperty(el, "scrollTop", { value: 0, writable: true });
		return el;
	}

	it("takes 400 ms + 0.06 ms per px, between 450 and 1000 ms", () => {
		expect(scrollDuration(0)).toBe(450);
		expect(scrollDuration(500)).toBe(450);
		expect(scrollDuration(1000)).toBe(460);
		expect(scrollDuration(-5000)).toBe(700);
		expect(scrollDuration(20000)).toBe(1000);
		reduced = true;
		expect(scrollDuration(1000)).toBe(0);
	});

	it("eases in and out to the target, clamped to the scroll range", async () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const el = scroller();
		const done = smoothScrollTo(el, 1000);
		vi.advanceTimersByTime(230);
		expect(el.scrollTop).toBeGreaterThan(400);
		expect(el.scrollTop).toBeLessThan(600);
		vi.advanceTimersByTime(300);
		expect(el.scrollTop).toBe(1000);
		await done;
		const far = smoothScrollTo(el, 99999);
		vi.advanceTimersByTime(1100);
		expect(el.scrollTop).toBe(4200);
		await far;
	});

	it("stops on a wheel turn, and jumps with reduced motion", async () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const el = scroller();
		const done = smoothScrollTo(el, 3000);
		vi.advanceTimersByTime(100);
		const at = el.scrollTop;
		window.dispatchEvent(new Event("wheel"));
		vi.advanceTimersByTime(1000);
		expect(el.scrollTop).toBe(at);
		await done;
		reduced = true;
		await smoothScrollTo(el, 2000);
		expect(el.scrollTop).toBe(2000);
	});
});

describe("smoothScrollTo: one scroll per element", () => {
	function scroller() {
		const el = document.createElement("div");
		Object.defineProperty(el, "scrollHeight", { value: 5000 });
		Object.defineProperty(el, "clientHeight", { value: 800 });
		Object.defineProperty(el, "scrollTop", { value: 0, writable: true });
		return el;
	}

	it("a new scroll on the same element cancels the running one (site: cancelAnimationFrame), which resolves", async () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const el = scroller();
		let firstDone = false;
		const first = smoothScrollTo(el, 3000).then(() => {
			firstDone = true;
		});
		vi.advanceTimersByTime(200);
		const at = el.scrollTop;
		expect(at).toBeGreaterThan(0);
		expect(at).toBeLessThan(3000);
		const second = smoothScrollTo(el, 1000);
		await first;
		expect(firstDone).toBe(true);
		/* only the second loop writes from here: it eases from where the first stopped to 1000, never towards 3000 */
		const seen: number[] = [];
		for (let t = 0; t < 1100; t += 16) {
			vi.advanceTimersByTime(16);
			seen.push(el.scrollTop);
		}
		expect(Math.max(...seen)).toBeLessThanOrEqual(Math.max(at, 1000));
		expect(el.scrollTop).toBe(1000);
		await second;
	});

	it("a jump (reduced motion) also cancels a running scroll", async () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const el = scroller();
		const first = smoothScrollTo(el, 3000);
		vi.advanceTimersByTime(100);
		reduced = true;
		await smoothScrollTo(el, 500);
		await first;
		vi.advanceTimersByTime(1500);
		expect(el.scrollTop).toBe(500);
	});

	it("leaves a scroll on another element running, and reads / writes only scrollHeight, clientHeight and scrollTop", async () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const touched = new Set<string>();
		const make = () => {
			let top = 0;
			const view = {
				get scrollHeight() {
					touched.add("scrollHeight");
					return 5000;
				},
				get clientHeight() {
					touched.add("clientHeight");
					return 800;
				},
				get scrollTop() {
					touched.add("scrollTop");
					return top;
				},
				set scrollTop(v: number) {
					touched.add("scrollTop");
					top = v;
				},
			};
			return new Proxy(view, {
				get(target, key, receiver) {
					if (typeof key === "string" && !["scrollHeight", "clientHeight", "scrollTop"].includes(key)) touched.add(key);
					return Reflect.get(target, key, receiver);
				},
				set(target, key, value, receiver) {
					if (typeof key === "string" && key !== "scrollTop") touched.add(key);
					return Reflect.set(target, key, value, receiver);
				},
			});
		};
		const a = make();
		const b = make();
		const da = smoothScrollTo(a as unknown as HTMLElement, 2000);
		vi.advanceTimersByTime(100);
		const db = smoothScrollTo(b as unknown as HTMLElement, 1500);
		vi.advanceTimersByTime(1100);
		expect(a.scrollTop).toBe(2000);
		expect(b.scrollTop).toBe(1500);
		await Promise.all([da, db]);
		expect([...touched].sort()).toEqual(["clientHeight", "scrollHeight", "scrollTop"]);
	});
});

describe("once per page load (a layout switch remounts the sections)", () => {
	/** the page shell: the scroll container survives a layout switch, the sections remount (welcome.tsx keys them) */
	function Page({ layout, top = 2000, children }: { layout: string; top?: number; children?: (top: number) => ReactNode }) {
		return (
			<div className="landing-scroll">
				<section key={`${layout}-em`} data-section="earlyMomentum">
					{children ? (
						children(top)
					) : (
						<Reveal kind="up" data-testid="r" data-top={top}>
							x
						</Reveal>
					)}
				</section>
				<section key={`${layout}-faq`} data-section="faq">
					<Reveal kind="up" data-testid="other" data-top={top + 1000}>
						y
					</Reveal>
				</section>
			</div>
		);
	}

	it("a section whose reveal has played stays shown after the remount; a section that has not still reveals", () => {
		const { rerender } = render(<Page layout="desktop" />);
		const r = screen.getByTestId("r");
		expect(r.className).toBe("lp-rv-wait lp-rv-up");
		act(() => MockIO.watching(r).fire([{ target: r, isIntersecting: true }]));
		expect(r).toHaveClass("lp-rv-shown");
		rerender(<Page layout="tablet" />);
		const again = screen.getByTestId("r");
		expect(again).not.toBe(r);
		expect(again.className).toBe("");
		expect(() => MockIO.watching(again)).toThrow();
		/* the FAQ never revealed: it is still armed after the switch */
		expect(screen.getByTestId("other").className).toBe("lp-rv-wait lp-rv-up");
	});

	it("a new page (a new scroll container) plays again", () => {
		render(<Page layout="desktop" />);
		const r = screen.getByTestId("r");
		act(() => MockIO.watching(r).fire([{ target: r, isIntersecting: true }]));
		cleanup();
		render(<Page layout="desktop" />);
		expect(screen.getByTestId("r").className).toBe("lp-rv-wait lp-rv-up");
	});

	it("a section already on screen at mount counts as played from the next mount, not within the same one", async () => {
		const { rerender } = render(
			<Page layout="desktop" top={300}>
				{(top) => (
					<>
						<Reveal kind="up" data-testid="seen" data-top={top} />
						<Reveal kind="up" data-testid="below" data-top={top + 2000} />
					</>
				)}
			</Page>,
		);
		expect(screen.getByTestId("seen").className).toBe("");
		expect(screen.getByTestId("below").className).toBe("lp-rv-wait lp-rv-up");
		await act(async () => {
			await Promise.resolve();
		});
		/* the new layout puts it below the fold: it does not hide (it was on screen already) */
		rerender(
			<Page layout="phone" top={2000}>
				{(top) => (
					<>
						<Reveal kind="up" data-testid="seen" data-top={top} />
						<Reveal kind="up" data-testid="below" data-top={top + 2000} />
					</>
				)}
			</Page>,
		);
		expect(screen.getByTestId("seen").className).toBe("");
		expect(screen.getByTestId("below").className).toBe("");
	});

	it("a count that has played shows its final text after the remount; one that has not still counts", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const visible = (el: HTMLElement) => el.querySelector('[aria-hidden="true"]')?.textContent;
		const counts = (top: number) => (
			<Reveal kind="up" data-testid="wall" data-top={top}>
				<CountUp value="50M+" data-testid="n" data-top={top + 100} />
			</Reveal>
		);
		const { rerender } = render(<Page layout="desktop">{counts}</Page>);
		const wall = screen.getByTestId("wall");
		act(() => MockIO.watching(wall).fire([{ target: wall, isIntersecting: true }]));
		advance(3000);
		expect(visible(screen.getByTestId("n"))).toBe("50M+");
		rerender(<Page layout="tablet">{counts}</Page>);
		expect(visible(screen.getByTestId("n"))).toBe("50M+");
		advance(100);
		expect(visible(screen.getByTestId("n"))).toBe("50M+");
	});

	it("a count whose section has not played yet still waits and counts after the remount", () => {
		vi.useFakeTimers({ toFake: [...FAKE] });
		const visible = (el: HTMLElement) => el.querySelector('[aria-hidden="true"]')?.textContent;
		const counts = (top: number) => <CountUp value="30M+" data-testid="n" data-top={top} />;
		const { rerender } = render(<Page layout="desktop">{counts}</Page>);
		expect(visible(screen.getByTestId("n"))).toBe("0M+");
		rerender(<Page layout="tablet">{counts}</Page>);
		const n = screen.getByTestId("n");
		expect(visible(n)).toBe("0M+");
		act(() => MockIO.watching(n).fire([{ target: n, isIntersecting: true }]));
		advance(3000);
		expect(visible(n)).toBe("30M+");
	});

	it("after reduced motion (at load, or switched on with reveals pending) nothing arms again, even with motion back on", () => {
		reduced = true;
		const { rerender } = render(<Page layout="desktop" />);
		expect(screen.getByTestId("r").className).toBe("");
		reduced = false;
		rerender(<Page layout="tablet" />);
		expect(screen.getByTestId("r").className).toBe("");
		expect(screen.getByTestId("other").className).toBe("");
		cleanup();

		const second = render(<Page layout="desktop" />);
		expect(screen.getByTestId("other").className).toBe("lp-rv-wait lp-rv-up");
		setReduced(true);
		expect(screen.getByTestId("other")).toHaveClass("lp-rv-shown");
		setReduced(false);
		second.rerender(<Page layout="phone" />);
		expect(screen.getByTestId("r").className).toBe("");
		expect(screen.getByTestId("other").className).toBe("");
	});
});

describe("motion.css under reduced motion", () => {
	/* the stylesheet's source, read from disk (vitest hands CSS modules over empty, even with ?raw) */
	let motionCss = "";
	beforeAll(async () => {
		const fsModule = "node:fs";
		const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as { readFileSync: (path: string, encoding: "utf8") => string };
		/* vitest sets import.meta.dirname (this test's folder) when it runs a file */
		const dir = (import.meta as { dirname?: string }).dirname;
		motionCss = readFileSync(dir ? `${dir}/../motion.css` : "src/app/landing/motion.css", "utf8");
	});

	it("reads the stylesheet", () => {
		expect(motionCss).toContain("@layer components");
	});

	/** the rules inside every `@media (prefers-reduced-motion: reduce) { ... }` block */
	function reduceBlocks(css: string): string {
		const out: string[] = [];
		const re = /@media\s*\(prefers-reduced-motion:\s*reduce\)\s*\{/g;
		for (let m = re.exec(css); m; m = re.exec(css)) {
			let depth = 1;
			let i = re.lastIndex;
			for (; i < css.length && depth > 0; i++) {
				if (css[i] === "{") depth += 1;
				else if (css[i] === "}") depth -= 1;
			}
			out.push(css.slice(re.lastIndex, i - 1));
		}
		return out.join("\n");
	}
	const ruleFor = (css: string, selector: string) => {
		const at = css.indexOf(selector);
		if (at < 0) return null;
		return css.slice(css.indexOf("{", at) + 1, css.indexOf("}", at));
	};

	it("limits the moving elements' transitions to opacity, so switching reduced motion on mid-reveal stops the movement (the site's reduce rule)", () => {
		const reduce = reduceBlocks(motionCss);
		for (const sel of [".lp-rv-wait", ".lp-deck-card", ".lp-deck-toast", ".lp-deck-hint-chevrons"]) expect(reduce).toContain(sel);
		const body = ruleFor(reduce, ".lp-rv-wait");
		expect(body).not.toBeNull();
		expect(body).toMatch(/transition-property:\s*opacity\s*;/);
	});

	it("keeps every movement itself behind prefers-reduced-motion: no-preference", () => {
		const reduce = reduceBlocks(motionCss);
		expect(reduce).not.toMatch(/\b(transform|translate|animation)\s*:/);
	});

	it("pauses the drifting rows only while the box holds a keyboard user's focus (WCAG 2.2.2), never for the mouse (BRIEF N15)", () => {
		/* every rule that pauses a row (comments aside) */
		const css = motionCss.replace(/\/\*[\s\S]*?\*\//g, "");
		const rules = [...css.matchAll(/([^{}]+)\{([^{}]*animation-play-state:\s*paused[^{}]*)\}/g)].map((m) => m[1].trim());
		const pausers = rules.filter((sel) => sel.includes(".lp-mq-row") && !/^\.lp-mq-on \.lp-mq-row$/.test(sel));
		expect(pausers.length).toBeGreaterThan(0);
		for (const sel of pausers) {
			/* not :focus-visible either: Chrome turns it on for a box a mouse click focused at the next key press */
			expect(sel).not.toMatch(/:hover|:focus-within|:active|:focus-visible|:focus\b/);
			expect(sel).toMatch(/\[data-mq-hold\]/);
		}
	});

	it("draws the boxes' keyboard ring on the same hold, not on :focus-visible (a clicked box never rings)", () => {
		const css = motionCss.replace(/\/\*[\s\S]*?\*\//g, "");
		const rings = [...css.matchAll(/([^{}]+)\{([^{}]*outline:\s*0\.7px[^{}]*)\}/g)].map((m) => m[1].trim()).filter((sel) => /lp-mq-ring/.test(sel));
		expect(rings).toEqual([".lp-mq-ring[data-mq-hold]", ".lp-mq-ring-inset[data-mq-hold]"]);
	});

	it("lifts the hidden header by its height plus what it draws below it (no glow left peeking at the top)", () => {
		const body = ruleFor(motionCss, ".lp-header[data-hidden]");
		expect(body).toMatch(/transform:\s*translateY\(calc\(-100% - var\(--lp-header-overhang, 0px\)\)\)/);
	});
});
