/**
 * The landing's header (app/landing/Nav.tsx): the test site's smooth wheel (its Lenis settings), one nav scroll at a
 * time, the header hiding and returning, the current-section marking, the tablet / phone menu (toggle, Escape, links,
 * the page held still while it is open), and the site's markup (PARITY.md "Shell and header": anchors in the site's
 * order, in lists, the logo link, a plain click only). Then the page shell (routes/welcome.tsx): skip link, landmarks,
 * the hash through the router, the history-state mark, the document colour. jsdom lays nothing out and has no Web
 * Animations: the menu's clip and item motion, the header's slide and the real router's Back / Forward / reload are
 * checked in hidden Chrome (motion-run2/header/progress.md).
 */
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import { type ComponentType, createRef, Profiler } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { canvasScale, type Layout, SECTION_TOP, type SectionKey, sideWidth } from "../frames";
import { createSmoothWheel, damp, isPlainClick, LandingNav, type LandingNavHandle, MENU, navScrollTo, type SmoothWheel, stopNavScroll } from "../Nav";

/* ───── the page shell's world (routes/welcome.tsx): the router, the session, and stand-in sections ───── */

const shell = vi.hoisted(() => ({
	navigate: vi.fn(),
	auth: { user: null as { uid: string } | null, loading: false, onboardingCompleted: false },
}));
vi.mock("@tanstack/react-router", () => ({
	createFileRoute: () => (opts: unknown) => opts,
	useNavigate: () => shell.navigate,
}));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => shell.auth }));
/* The sections are other agents' files: the shell is tested with plain frames of the right size and id in their place. */
vi.mock("../sections/Hero", async () => {
	const { SectionFrame } = await import("../ui");
	return { Hero: ({ layout }: { layout: Layout }) => <SectionFrame layout={layout} section="hero" /> };
});
vi.mock("../sections/Problem", async () => {
	const { SectionFrame } = await import("../ui");
	return { Problem: ({ layout }: { layout: Layout }) => <SectionFrame layout={layout} section="problem" /> };
});
vi.mock("../sections/HowItWorks", async () => {
	const { SectionFrame } = await import("../ui");
	return { HowItWorks: ({ layout }: { layout: Layout }) => <SectionFrame layout={layout} section="howItWorks" /> };
});
vi.mock("../sections/Features", async () => {
	const { SectionFrame } = await import("../ui");
	return { Features: ({ layout }: { layout: Layout }) => <SectionFrame layout={layout} section="features" /> };
});
vi.mock("../sections/EarlyMomentum", async () => {
	const { SectionFrame } = await import("../ui");
	return { EarlyMomentum: ({ layout }: { layout: Layout }) => <SectionFrame layout={layout} section="earlyMomentum" /> };
});
vi.mock("../sections/Faq", async () => {
	const { SectionFrame } = await import("../ui");
	return { Faq: ({ layout }: { layout: Layout }) => <SectionFrame layout={layout} section="faq" /> };
});
vi.mock("../sections/Community", async () => {
	const { SectionFrame } = await import("../ui");
	return { Community: ({ layout }: { layout: Layout }) => <SectionFrame layout={layout} section="community" /> };
});
vi.mock("../sections/Footer", async () => {
	const { SectionFrame } = await import("../ui");
	return { Footer: ({ layout }: { layout: Layout }) => <SectionFrame layout={layout} section="footer" as="footer" /> };
});

import { Route } from "../../../routes/welcome";

/* createFileRoute is mocked to return its options, so the route object is `{ component }`. */
const LandingPage = (Route as unknown as { component: ComponentType }).component;

/* ───── prefers-reduced-motion, switchable ───── */

let reduced = false;
const mqListeners = new Set<(e: MediaQueryListEvent) => void>();
window.matchMedia = ((query: string) => {
	const isReduce = query.includes("prefers-reduced-motion: reduce");
	return {
		media: query,
		get matches() {
			return isReduce ? reduced : true;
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
	fire(target: Element, isIntersecting: boolean) {
		act(() => this.callback([{ target, isIntersecting } as unknown as IntersectionObserverEntry], this as unknown as IntersectionObserver));
	}
}

const FAKE = ["setTimeout", "clearTimeout", "requestAnimationFrame", "cancelAnimationFrame", "performance", "Date"] as const;

beforeEach(() => {
	reduced = false;
	mqListeners.clear();
	MockIO.all = [];
	vi.stubGlobal("IntersectionObserver", MockIO);
	vi.useFakeTimers({ toFake: [...FAKE] });
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
	vi.unstubAllGlobals();
	window.history.replaceState(null, "", "/");
});

const advance = (ms: number) =>
	act(() => {
		vi.advanceTimersByTime(ms);
	});

/** A scroll container as Chrome keeps it: whole-pixel scrollTop within the range, scrollTo / scrollBy writing it */
function scrollBox(el: HTMLElement = document.createElement("div"), height = 5000, client = 800): HTMLElement {
	let top = 0;
	Object.defineProperty(el, "scrollHeight", { configurable: true, value: height });
	Object.defineProperty(el, "clientHeight", { configurable: true, value: client });
	Object.defineProperty(el, "scrollTop", {
		configurable: true,
		get: () => top,
		set: (v: number) => {
			top = Math.max(0, Math.min(height - client, Math.round(v)));
		},
	});
	el.scrollTo = ((o: ScrollToOptions) => {
		el.scrollTop = o.top ?? el.scrollTop;
	}) as typeof el.scrollTo;
	el.scrollBy = vi.fn((o: ScrollToOptions) => {
		el.scrollTop = el.scrollTop + (o.top ?? 0);
	}) as unknown as typeof el.scrollBy;
	if (!el.isConnected) document.body.append(el);
	return el;
}

const wheelEvent = (deltaY: number, init: WheelEventInit = {}) => new WheelEvent("wheel", { deltaY, cancelable: true, bubbles: true, ...init });

/* ───────────────────────────── The smooth wheel (the site's Lenis: lerp 0.1, wheel multiplier 1) ───────────────────────────── */

describe("damp (Lenis)", () => {
	it("moves 1 - e^(-0.1) of the way in one 60 fps frame at lerp 0.1", () => {
		expect(damp(0, 100, 6, 1 / 60)).toBeCloseTo(100 * (1 - Math.exp(-0.1)), 9);
		expect(damp(50, 50, 6, 1 / 60)).toBe(50);
	});
});

describe("createSmoothWheel", () => {
	it("takes the wheel and glides to its target frame by frame, then stops on it", () => {
		const el = scrollBox();
		const engine = createSmoothWheel(el);
		const ev = wheelEvent(100);
		el.dispatchEvent(ev);
		expect(ev.defaultPrevented).toBe(true);
		expect(el.scrollTop).toBe(0);
		advance(16);
		expect(el.scrollTop).toBe(10); // 100 x (1 - e^-0.1) = 9.5
		advance(16);
		expect(el.scrollTop).toBe(18);
		advance(3000);
		expect(el.scrollTop).toBe(100);
		engine.destroy();
	});

	it("adds wheels up while gliding, keeps whole pixels and stays in the scroll range", () => {
		const el = scrollBox();
		const engine = createSmoothWheel(el);
		el.dispatchEvent(wheelEvent(300));
		advance(48);
		el.dispatchEvent(wheelEvent(300));
		advance(3000);
		expect(el.scrollTop).toBe(600);
		el.dispatchEvent(wheelEvent(99999));
		advance(4000);
		expect(el.scrollTop).toBe(4200);
		const atEnd = wheelEvent(100);
		el.dispatchEvent(atEnd);
		expect(atEnd.defaultPrevented).toBe(true);
		engine.destroy();
	});

	it("reads lines as 100 / 6 px and pages as the window's height", () => {
		const el = scrollBox();
		const engine = createSmoothWheel(el);
		el.dispatchEvent(wheelEvent(3, { deltaMode: 1 }));
		advance(3000);
		expect(el.scrollTop).toBe(50);
		el.dispatchEvent(wheelEvent(1, { deltaMode: 2 }));
		advance(4000);
		expect(el.scrollTop).toBe(50 + window.innerHeight);
		engine.destroy();
	});

	it("leaves a ctrl-wheel (zoom) and a sideways wheel to the browser", () => {
		const el = scrollBox();
		const engine = createSmoothWheel(el);
		const zoom = wheelEvent(100, { ctrlKey: true });
		el.dispatchEvent(zoom);
		const side = new WheelEvent("wheel", { deltaX: 100, cancelable: true, bubbles: true });
		el.dispatchEvent(side);
		advance(1000);
		expect(zoom.defaultPrevented).toBe(false);
		expect(side.defaultPrevented).toBe(false);
		expect(el.scrollTop).toBe(0);
		engine.destroy();
	});

	it("lets go at once when something else scrolls the page (keys, find in page, focus, a nav scroll)", () => {
		const el = scrollBox();
		const engine = createSmoothWheel(el);
		el.dispatchEvent(wheelEvent(600));
		advance(48);
		el.scrollTop = 3000;
		advance(2000);
		expect(el.scrollTop).toBe(3000);

		el.dispatchEvent(wheelEvent(600));
		advance(48);
		const at = el.scrollTop;
		window.dispatchEvent(new KeyboardEvent("keydown", { key: "PageDown" }));
		advance(2000);
		expect(el.scrollTop).toBe(at);

		el.dispatchEvent(wheelEvent(600));
		advance(48);
		const at2 = el.scrollTop;
		engine.stop();
		advance(2000);
		expect(el.scrollTop).toBe(at2);
		engine.destroy();
	});

	it("leaves a trackpad's (or a free-spinning wheel's) precise scrolling to the browser, and stops a glide for it", () => {
		const el = scrollBox();
		const engine = createSmoothWheel(el);
		/* Chrome: a mouse wheel notch is wheelDelta 120 (or a multiple); a trackpad sends small precise steps */
		const precise = (deltaY: number, wheelDeltaY: number) => {
			const ev = wheelEvent(deltaY);
			Object.defineProperty(ev, "wheelDeltaY", { value: wheelDeltaY });
			return ev;
		};
		const pad = precise(7.5, -9);
		el.dispatchEvent(pad);
		expect(pad.defaultPrevented).toBe(false);
		advance(1000);
		expect(el.scrollTop).toBe(0);
		/* a notch still glides */
		const notch = precise(100, -120);
		el.dispatchEvent(notch);
		expect(notch.defaultPrevented).toBe(true);
		advance(48);
		const at = el.scrollTop;
		expect(at).toBeGreaterThan(0);
		/* the trackpad takes over: the glide lets go where it is */
		el.dispatchEvent(precise(4, -4.8));
		advance(2000);
		expect(el.scrollTop).toBe(at);
		engine.destroy();
	});

	it("does nothing while paused (the menu is open) but still keeps the wheel from the page", () => {
		const el = scrollBox();
		const engine = createSmoothWheel(el);
		engine.setPaused(true);
		const ev = wheelEvent(300);
		el.dispatchEvent(ev);
		advance(2000);
		expect(ev.defaultPrevented).toBe(true);
		expect(el.scrollTop).toBe(0);
		engine.setPaused(false);
		el.dispatchEvent(wheelEvent(300));
		advance(3000);
		expect(el.scrollTop).toBe(300);
		engine.destroy();
		const after = wheelEvent(300);
		el.dispatchEvent(after);
		expect(after.defaultPrevented).toBe(false);
	});
});

/* ───────────────────────────── Nav scrolling ───────────────────────────── */

describe("navScrollTo", () => {
	it("runs one nav scroll at a time: a newer one takes over and the older one stops writing", async () => {
		const el = scrollBox();
		const first = navScrollTo(el, 3000);
		advance(150);
		expect(el.scrollTop).toBeGreaterThan(0);
		const second = navScrollTo(el, 500);
		advance(2000);
		expect(el.scrollTop).toBe(500);
		await first;
		await second;
	});

	it("ends the older nav scroll's promise as soon as a newer one starts", async () => {
		const el = scrollBox();
		let firstDone = false;
		const first = navScrollTo(el, 3000).then(() => {
			firstDone = true;
		});
		advance(100);
		navScrollTo(el, 500);
		await act(async () => {
			await first;
		});
		expect(firstDone).toBe(true);
		advance(2000);
		expect(el.scrollTop).toBe(500);
	});

	it("stopNavScroll stops a running nav scroll where it is (a step through the history)", async () => {
		const el = scrollBox();
		const done = navScrollTo(el, 4000);
		advance(200);
		const at = el.scrollTop;
		expect(at).toBeGreaterThan(0);
		stopNavScroll();
		await done;
		/* stopped for good: no frame loop left running (and its wheel / touch / key listeners went with it) */
		expect(vi.getTimerCount()).toBe(0);
		advance(2000);
		expect(el.scrollTop).toBe(at);
	});

	it("a newer nav scroll leaves only its own frame loop running", () => {
		const el = scrollBox();
		void navScrollTo(el, 3000);
		advance(100);
		void navScrollTo(el, 500);
		expect(vi.getTimerCount()).toBe(1);
		advance(2000);
		expect(vi.getTimerCount()).toBe(0);
	});

	it("jumps with reduced motion", async () => {
		reduced = true;
		const el = scrollBox();
		await navScrollTo(el, 2000);
		expect(el.scrollTop).toBe(2000);
	});
});

/* ───────────────────────────── The header ───────────────────────────── */

const SECTIONS: SectionKey[] = ["hero", "problem", "howItWorks", "features", "earlyMomentum", "faq", "community", "footer"];

function renderNav(layout: Layout = "desktop", scale = 1) {
	const actions = { signup: vi.fn(), scrollTo: vi.fn(), email: vi.fn(), subscribe: vi.fn() };
	const wheel: SmoothWheel = { stop: vi.fn(), setPaused: vi.fn(), engaged: () => false };
	const ref = createRef<LandingNavHandle>();
	const scrollerRef: { current: HTMLElement | null } = { current: null };
	render(
		<div
			className="landing-scroll"
			data-testid="page"
			ref={(el) => {
				if (el) scrollBox(el, 9000, 900);
				scrollerRef.current = el;
			}}
		>
			<LandingNav layout={layout} scale={scale} actions={actions} scrollerRef={scrollerRef} wheel={wheel} ref={ref} />
			{SECTIONS.map((key) => (
				<section key={key} data-section={key} />
			))}
		</div>,
	);
	const page = screen.getByTestId("page");
	const header = page.querySelector("header") as HTMLElement;
	const scrollTo = (y: number) => {
		page.scrollTop = y;
		act(() => {
			page.dispatchEvent(new Event("scroll"));
			vi.advanceTimersByTime(20);
		});
	};
	const section = (key: SectionKey) => page.querySelector(`[data-section="${key}"]`) as HTMLElement;
	const sectionObserver = () => MockIO.all.find((o) => o.options.rootMargin === "-45% 0px -54% 0px") as MockIO;
	return { actions, wheel, ref, page, header, scrollTo, section, sectionObserver };
}

const link = (name: string, scope: HTMLElement = document.body) =>
	[...scope.querySelectorAll<HTMLAnchorElement>(".lp-nav-link")].find((b) => b.textContent === name) as HTMLAnchorElement;

const NAV_NAMES = /^(Home|How It Works|Features|Community)$/;

describe("LandingNav: the header", () => {
	it("draws the frame's width scaled like the canvas, in a header as tall as the scaled bar", () => {
		const { header } = renderNav("desktop", 2);
		expect(header.style.height).toBe(`${(17 + 48.452) * 2}px`);
		/* hiding also lifts the "Get started" glow below the bar out of view (motion.css .lp-header[data-hidden]) */
		expect(header.style.getPropertyValue("--lp-header-overhang")).toBe(`${90 * 2}px`);
		const frame = header.firstElementChild as HTMLElement;
		expect(frame.style.width).toBe("1400px");
		expect(frame.style.transform).toBe("scale(2)");
		expect(screen.getAllByRole("link", { name: NAV_NAMES })).toHaveLength(4);
	});

	it("lists the links as anchors to their sections in the site's order, each in Figma's box (PARITY nav-order, lists)", () => {
		const { header } = renderNav("desktop");
		const list = header.querySelector("nav ul") as HTMLUListElement;
		expect(list.children).toHaveLength(4);
		expect([...list.children].every((li) => li.tagName === "LI")).toBe(true);
		const links = [...list.querySelectorAll<HTMLAnchorElement>("a.lp-nav-link")];
		expect(links.map((a) => [a.textContent, a.getAttribute("href"), a.style.width])).toEqual([
			["Home", "#home", "49px"],
			["How It Works", "#how-it-works", "108px"],
			["Features", "#features", "70px"],
			["Community", "#community", "96px"],
		]);
		/* Figma's gap stays: only the order changed, so the row keeps its width and place */
		expect(list.className).toContain("gap-[35.168px]");
	});

	it("makes the logo a link to the top, its picture hidden from assistive tech (PARITY logo-link)", () => {
		const { actions, header } = renderNav("desktop");
		const logo = screen.getByRole("link", { name: "STAK home" });
		expect(header.contains(logo)).toBe(true);
		expect(logo).toHaveAttribute("href", "#home");
		expect(logo.firstElementChild).toHaveAttribute("aria-hidden", "true");
		const plain = fireEvent.click(logo);
		expect(plain).toBe(false);
		expect(actions.scrollTo).toHaveBeenCalledWith("hero");
	});

	it("takes only a plain left click; Ctrl / Meta / Shift / Alt and other buttons are the browser's (PARITY section-links-hash)", () => {
		const { actions } = renderNav("desktop");
		const features = link("Features");
		for (const init of [{ ctrlKey: true }, { metaKey: true }, { shiftKey: true }, { altKey: true }, { button: 1 }]) {
			expect(fireEvent.click(features, init)).toBe(true);
		}
		expect(actions.scrollTo).not.toHaveBeenCalled();
		expect(fireEvent.click(features)).toBe(false);
		expect(actions.scrollTo).toHaveBeenCalledWith("features");
		expect(fireEvent.click(link("How It Works"))).toBe(false);
		expect(actions.scrollTo).toHaveBeenLastCalledWith("howItWorks");
	});

	it("tells a plain click from the others like the site", () => {
		const base = { defaultPrevented: false, button: 0, ctrlKey: false, metaKey: false, shiftKey: false, altKey: false };
		expect(isPlainClick(base)).toBe(true);
		expect(isPlainClick({ ...base, defaultPrevented: true })).toBe(false);
		expect(isPlainClick({ ...base, button: 2 })).toBe(false);
		expect(isPlainClick({ ...base, shiftKey: true })).toBe(false);
	});

	it("hides on scrolling down past 80 frame px and returns on scrolling up or near the top (site: N())", () => {
		const { header, scrollTo } = renderNav();
		scrollTo(60);
		expect(header).not.toHaveAttribute("data-hidden");
		scrollTo(400);
		expect(header).toHaveAttribute("data-hidden");
		scrollTo(399);
		expect(header).toHaveAttribute("data-hidden");
		scrollTo(300);
		expect(header).not.toHaveAttribute("data-hidden");
		scrollTo(700);
		expect(header).toHaveAttribute("data-hidden");
		scrollTo(50);
		expect(header).not.toHaveAttribute("data-hidden");
	});

	it("hides and returns in the animation frame that read the scroll, not a frame later (the site writes its transform there)", () => {
		const { header, page } = renderNav();
		/* outside act, so only the animation frame runs: React's own scheduler (a later task, not faked) does not */
		const env = globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean };
		const before = env.IS_REACT_ACT_ENVIRONMENT;
		env.IS_REACT_ACT_ENVIRONMENT = false;
		try {
			page.scrollTop = 400;
			page.dispatchEvent(new Event("scroll"));
			vi.advanceTimersByTime(16);
			expect(header).toHaveAttribute("data-hidden");
			page.scrollTop = 300;
			page.dispatchEvent(new Event("scroll"));
			vi.advanceTimersByTime(16);
			expect(header).not.toHaveAttribute("data-hidden");
		} finally {
			env.IS_REACT_ACT_ENVIRONMENT = before;
		}
	});

	it("hides and returns without re-rendering the header (no React work in the scroll's frame)", () => {
		let commits = 0;
		const actions = { signup: vi.fn(), scrollTo: vi.fn(), email: vi.fn(), subscribe: vi.fn() };
		const wheel: SmoothWheel = { stop: vi.fn(), setPaused: vi.fn(), engaged: () => false };
		const scrollerRef: { current: HTMLElement | null } = { current: null };
		render(
			<div
				className="landing-scroll"
				data-testid="page"
				ref={(el) => {
					if (el) scrollBox(el, 9000, 900);
					scrollerRef.current = el;
				}}
			>
				<Profiler id="nav" onRender={() => (commits += 1)}>
					<LandingNav layout="desktop" scale={1} actions={actions} scrollerRef={scrollerRef} wheel={wheel} />
				</Profiler>
			</div>,
		);
		const page = screen.getByTestId("page");
		const header = page.querySelector("header") as HTMLElement;
		const before = commits;
		for (const y of [400, 300, 700, 50]) {
			page.scrollTop = y;
			act(() => {
				page.dispatchEvent(new Event("scroll"));
				vi.advanceTimersByTime(20);
			});
			expect(header.hasAttribute("data-hidden")).toBe(y === 400 || y === 700);
		}
		expect(commits).toBe(before);
	});

	it("measures the 80 px and the 2 px in frame px when the canvas is scaled", () => {
		const { header, scrollTo } = renderNav("desktop", 2);
		scrollTo(150);
		expect(header).not.toHaveAttribute("data-hidden");
		scrollTo(400);
		expect(header).toHaveAttribute("data-hidden");
		scrollTo(397);
		expect(header).toHaveAttribute("data-hidden");
		scrollTo(390);
		expect(header).not.toHaveAttribute("data-hidden");
	});

	it("comes back when focus enters it", () => {
		const { header, scrollTo } = renderNav();
		scrollTo(400);
		scrollTo(800);
		expect(header).toHaveAttribute("data-hidden");
		fireEvent.focusIn(link("Features"));
		expect(header).not.toHaveAttribute("data-hidden");
	});

	it("marks the link of the section under the 45% line, and nothing between them", () => {
		const { section, sectionObserver } = renderNav();
		const io = sectionObserver();
		io.fire(section("hero"), true);
		expect(link("Home")).toHaveAttribute("aria-current", "true");
		io.fire(section("hero"), false);
		io.fire(section("problem"), true);
		expect(link("Home")).not.toHaveAttribute("aria-current");
		io.fire(section("problem"), false);
		io.fire(section("features"), true);
		expect(link("Features")).toHaveAttribute("aria-current", "true");
		expect(link("Home")).not.toHaveAttribute("aria-current");
	});

	it("marks the current link with motion off too: a state, not movement (PARITY current-link-reduced-motion)", () => {
		reduced = true;
		const { section, sectionObserver } = renderNav();
		sectionObserver().fire(section("hero"), true);
		expect(link("Home")).toHaveAttribute("aria-current", "true");
		setReduced(false);
		expect(link("Home")).toHaveAttribute("aria-current", "true");
		setReduced(true);
		sectionObserver().fire(section("hero"), false);
		sectionObserver().fire(section("community"), true);
		expect(link("Community")).toHaveAttribute("aria-current", "true");
		expect(link("Home")).not.toHaveAttribute("aria-current");
	});

	it("marks no link during the skip link's scroll to main (navScroll(null))", async () => {
		const { ref, section, sectionObserver } = renderNav();
		sectionObserver().fire(section("hero"), true);
		expect(link("Home")).toHaveAttribute("aria-current", "true");
		let finish = () => {};
		const done = new Promise<void>((r) => {
			finish = r;
		});
		act(() => ref.current?.navScroll(null, done));
		expect(document.querySelector('[aria-current="true"]')).toBeNull();
		await act(async () => {
			finish();
			await done;
		});
		expect(link("Home")).toHaveAttribute("aria-current", "true");
	});

	it("during a nav scroll marks the target at once and stays shown until the scroll ends (site: O() / D())", async () => {
		const { header, ref, scrollTo, section, sectionObserver } = renderNav();
		scrollTo(400);
		scrollTo(800);
		expect(header).toHaveAttribute("data-hidden");
		let finish = () => {};
		const done = new Promise<void>((r) => {
			finish = r;
		});
		act(() => ref.current?.navScroll("community", done));
		expect(header).not.toHaveAttribute("data-hidden");
		expect(link("Community")).toHaveAttribute("aria-current", "true");
		sectionObserver().fire(section("features"), true);
		expect(link("Community")).toHaveAttribute("aria-current", "true");
		scrollTo(2000);
		scrollTo(4000);
		expect(header).not.toHaveAttribute("data-hidden");
		await act(async () => {
			finish();
			await done;
		});
		expect(link("Features")).toHaveAttribute("aria-current", "true");
		scrollTo(4001);
		expect(header).not.toHaveAttribute("data-hidden");
		scrollTo(4100);
		expect(header).toHaveAttribute("data-hidden");
	});

	it("passes a wheel over the header on to the page when the smooth wheel is not running", () => {
		const { header, page } = renderNav();
		const ev = wheelEvent(120);
		header.dispatchEvent(ev);
		expect(ev.defaultPrevented).toBe(true);
		expect(page.scrollBy).toHaveBeenCalledWith({ top: 120, behavior: "smooth" });
	});

	it("passes a trackpad's precise wheel over the header on to the page as it comes (the smooth wheel leaves those alone)", () => {
		const { header, page, wheel } = renderNav();
		wheel.engaged = () => true;
		const ev = wheelEvent(7);
		Object.defineProperty(ev, "wheelDeltaY", { value: -8.4 });
		header.dispatchEvent(ev);
		expect(ev.defaultPrevented).toBe(true);
		expect(page.scrollBy).toHaveBeenCalledWith({ top: 7, behavior: "instant" });
		/* a notch with the smooth wheel running is the smooth wheel's (it bubbles to the page) */
		const notch = wheelEvent(100);
		Object.defineProperty(notch, "wheelDeltaY", { value: -120 });
		header.dispatchEvent(notch);
		expect(page.scrollBy).toHaveBeenCalledTimes(1);
	});
});

describe("LandingNav: the tablet / phone menu", () => {
	it("opens and closes from the toggle, holding the page still while it is open", () => {
		const { wheel, page, header } = renderNav("tablet");
		const toggle = screen.getByRole("button", { name: "Open menu" });
		expect(toggle).toHaveAttribute("aria-controls", "site-menu");
		const menu = document.getElementById(toggle.getAttribute("aria-controls") as string) as HTMLElement;
		expect(toggle).toHaveAttribute("aria-expanded", "false");
		expect(menu.hidden).toBe(true);

		act(() => toggle.click());
		expect(toggle).toHaveAttribute("aria-expanded", "true");
		expect(toggle).toHaveAccessibleName("Close menu");
		expect(menu.hidden).toBe(false);
		expect(wheel.setPaused).toHaveBeenLastCalledWith(true);
		expect(header).not.toHaveAttribute("data-hidden");

		const w = wheelEvent(200);
		page.dispatchEvent(w);
		const touch = new Event("touchmove", { cancelable: true, bubbles: true });
		page.dispatchEvent(touch);
		const pageDown = new KeyboardEvent("keydown", { key: "PageDown", cancelable: true, bubbles: true });
		document.body.dispatchEvent(pageDown);
		const space = new KeyboardEvent("keydown", { key: " ", cancelable: true, bubbles: true });
		toggle.dispatchEvent(space);
		expect(w.defaultPrevented).toBe(true);
		expect(touch.defaultPrevented).toBe(true);
		expect(pageDown.defaultPrevented).toBe(true);
		expect(space.defaultPrevented).toBe(false);

		act(() => toggle.click());
		expect(toggle).toHaveAttribute("aria-expanded", "false");
		expect(menu.hidden).toBe(true);
		expect(wheel.setPaused).toHaveBeenLastCalledWith(false);
		const after = wheelEvent(200);
		page.dispatchEvent(after);
		expect(after.defaultPrevented).toBe(false);
	});

	it("closes on Escape and gives focus back to the toggle", () => {
		renderNav("phone");
		const toggle = screen.getByRole("button", { name: "Open menu" });
		act(() => toggle.click());
		const item = screen.getAllByRole("link", { name: "Features" })[0];
		act(() => item.focus());
		act(() => {
			document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
		});
		expect(toggle).toHaveAttribute("aria-expanded", "false");
		expect(document.activeElement).toBe(toggle);
	});

	it("a link closes the menu and scrolls to its section; Get started opens sign-up", () => {
		const { actions } = renderNav("tablet");
		const toggle = screen.getByRole("button", { name: "Open menu" });
		act(() => toggle.click());
		act(() => screen.getByRole("link", { name: "How It Works" }).click());
		expect(actions.scrollTo).toHaveBeenCalledWith("howItWorks");
		expect(toggle).toHaveAttribute("aria-expanded", "false");
		act(() => toggle.click());
		act(() => screen.getByRole("button", { name: "Get started" }).click());
		expect(actions.signup).toHaveBeenCalledTimes(1);
		expect(toggle).toHaveAttribute("aria-expanded", "false");
	});

	it("lists the menu's links in the site's order, in Figma's boxes (the menus' How It Works box is 119 wide)", () => {
		renderNav("phone");
		const menu = document.getElementById("site-menu") as HTMLElement;
		const list = menu.querySelector("ul") as HTMLUListElement;
		expect([...list.children].map((li) => li.tagName)).toEqual(["LI", "LI", "LI", "LI"]);
		expect([...list.querySelectorAll<HTMLAnchorElement>("a")].map((a) => [a.textContent, a.getAttribute("href"), a.style.width])).toEqual([
			["Home", "#home", "49px"],
			["How It Works", "#how-it-works", "119px"],
			["Features", "#features", "70px"],
			["Community", "#community", "96px"],
		]);
	});

	it("a Ctrl-click on a menu link opens it the browser's way: the menu closes, the page does not scroll (site)", () => {
		const { actions } = renderNav("phone");
		const toggle = screen.getByRole("button", { name: "Open menu" });
		act(() => toggle.click());
		let plain = true;
		act(() => {
			plain = fireEvent.click(screen.getByRole("link", { name: "Community" }), { ctrlKey: true });
		});
		expect(plain).toBe(true);
		expect(actions.scrollTo).not.toHaveBeenCalled();
		expect(toggle).toHaveAttribute("aria-expanded", "false");
	});

	it("the logo closes an open menu and scrolls to the top; with Ctrl it leaves the menu open", () => {
		const { actions } = renderNav("tablet");
		const toggle = screen.getByRole("button", { name: "Open menu" });
		act(() => toggle.click());
		/* the tablet draws two logos (closed bar / open panel, cross-fading): both are the same link */
		const logos = screen.getAllByRole("link", { name: "STAK home", hidden: true });
		expect(logos).toHaveLength(2);
		act(() => {
			fireEvent.click(logos[0], { ctrlKey: true });
		});
		expect(toggle).toHaveAttribute("aria-expanded", "true");
		act(() => {
			fireEvent.click(logos[0]);
		});
		expect(actions.scrollTo).toHaveBeenCalledWith("hero");
		expect(toggle).toHaveAttribute("aria-expanded", "false");
	});

	it("opens on load with ?menu=1 (for captures of the open state)", () => {
		window.history.replaceState(null, "", "/welcome?menu=1");
		renderNav("phone");
		expect(screen.getByRole("button", { name: "Close menu" })).toHaveAttribute("aria-expanded", "true");
	});

	it("uses the site's menu timings", () => {
		expect(MENU).toEqual({ open: 0.32, close: 0.2, item: 0.26, itemDelay: 0.06, stagger: 0.04, rise: 8, icon: 0.2 });
	});
});

/* ───────────────────────────── The page shell (routes/welcome.tsx) ───────────────────────────── */

/* ───────────────────────────── The canvas's scale (frames.ts, owner's pick 2026-12-06, BRIEF N17) ───────────────────────────── */

describe("canvasScale / sideWidth: big screens keep the designed size", () => {
	it("phone and tablet frames fill the window's width as before (vw / 390, vw / 810)", () => {
		expect(canvasScale(390, 844)).toBe(1);
		expect(canvasScale(320, 568)).toBeCloseTo(320 / 390, 12);
		expect(canvasScale(599, 900)).toBeCloseTo(599 / 390, 12);
		expect(canvasScale(600, 900)).toBeCloseTo(600 / 810, 12);
		expect(canvasScale(810, 1080)).toBe(1);
		expect(canvasScale(1024, 768)).toBeCloseTo(1024 / 810, 12);
		expect(canvasScale(1024, 1366)).toBeCloseTo(1024 / 810, 12);
	});

	it("laptops up to 1400 keep vw / 1400 (unchanged)", () => {
		expect(canvasScale(1025, 800)).toBeCloseTo(1025 / 1400, 12);
		expect(canvasScale(1280, 800)).toBeCloseTo(1280 / 1400, 12);
		expect(canvasScale(1366, 768)).toBeCloseTo(1366 / 1400, 12);
		expect(canvasScale(1400, 900)).toBe(1);
	});

	it("from 1400 to 2560 the design stays at its designed size, whatever the height", () => {
		for (const [w, h] of [
			[1401, 900],
			[1440, 900],
			[1920, 1080],
			[1920, 2400],
			[2560, 1440],
			[2560, 600],
		]) {
			expect(canvasScale(w, h)).toBe(1);
		}
	});

	it("past 2560 it grows evenly, by the smaller of the width and height shares, never below 1 (the website's 2026-10-24 rule)", () => {
		expect(canvasScale(3840, 2160)).toBe(1.5);
		expect(canvasScale(3440, 1440)).toBe(1);
		expect(canvasScale(5120, 2880)).toBe(2);
		expect(canvasScale(5120, 1440)).toBe(1);
		expect(canvasScale(7680, 4320)).toBe(3);
		expect(canvasScale(3840, 1200)).toBe(1);
		/* no jump at 2560: just past it the scale is just past 1 */
		expect(canvasScale(2561, 2000)).toBeCloseTo(2561 / 2560, 12);
		expect(canvasScale(2600, 2000)).toBeCloseTo(2600 / 2560, 12);
	});

	it("the side areas, in frame px each side: none up to 1400 (and on tablet / phone), the window's rest beyond", () => {
		expect(sideWidth(390, 844)).toBe(0);
		expect(sideWidth(1024, 768)).toBe(0);
		expect(sideWidth(1280, 800)).toBe(0);
		expect(sideWidth(1400, 900)).toBe(0);
		expect(sideWidth(1920, 1080)).toBe(260);
		expect(sideWidth(2560, 1440)).toBe(580);
		expect(sideWidth(3440, 1440)).toBe(1020);
		expect(sideWidth(3840, 2160)).toBe(580);
		expect(sideWidth(5120, 1440)).toBe(1860);
		expect(sideWidth(7680, 1440)).toBe(3140);
	});
});

describe("LandingPage: the shell", () => {
	/** The page at a window `width` x `height` (jsdom lays nothing out: the scroll container's size is given) */
	function renderShell(width = 1400, height = 900) {
		Object.defineProperty(HTMLElement.prototype, "clientWidth", { configurable: true, get: () => width });
		Object.defineProperty(HTMLElement.prototype, "clientHeight", { configurable: true, get: () => height });
		(window as { innerWidth: number }).innerWidth = width;
		(window as { innerHeight: number }).innerHeight = height;
		const view = render(<LandingPage />);
		const page = document.querySelector(".landing-scroll") as HTMLElement;
		scrollBox(page, 30000, height);
		const main = document.getElementById("main") as HTMLElement;
		return { page, main, ...view };
	}
	/* the first frame after a click, and the task after it (where a hash push waits with motion on) */
	const nextFrame = () => advance(20);
	const hashCalls = () => shell.navigate.mock.calls.map(([opts]) => opts as { hash?: string }).filter((o) => o.hash !== undefined);

	beforeEach(() => {
		shell.navigate.mockClear();
		shell.auth.user = null;
		shell.auth.loading = false;
		shell.auth.onboardingCompleted = false;
		window.history.replaceState(null, "", "/welcome");
	});
	afterEach(() => {
		delete (HTMLElement.prototype as { clientWidth?: number }).clientWidth;
		delete (HTMLElement.prototype as { clientHeight?: number }).clientHeight;
		(window as { innerWidth: number }).innerWidth = 1024;
		(window as { innerHeight: number }).innerHeight = 768;
		for (const m of document.head.querySelectorAll('meta[name="theme-color"]')) m.remove();
	});

	const canvas = () => document.querySelector(".landing-canvas") as HTMLElement;

	it("draws the desktop canvas at its designed size, centred, from 1400 to 2560: the header, the skip link and the scroll padding follow (BRIEF N17)", () => {
		const { page } = renderShell(2560, 1440);
		expect(canvas().style.width).toBe("1400px");
		expect(canvas().style.transform).toBe("scale(1)");
		expect(canvas().style.transformOrigin).toBe("top center");
		/* the side areas, in frame px, for the pieces that run to the window's edges */
		expect(canvas().style.getPropertyValue("--lp-side")).toBe("580px");
		expect(canvas()).toHaveAttribute("data-bleed");
		const frame = document.querySelector(".lp-header-frame") as HTMLElement;
		expect(frame.style.width).toBe("1400px");
		expect(frame.style.transform).toBe("scale(1)");
		expect((document.querySelector("header") as HTMLElement).style.height).toBe(`${17 + 48.452}px`);
		expect((document.querySelector(".lp-skip") as HTMLElement).style.getPropertyValue("--lp-scale")).toBe("1");
		expect(page.style.scrollPaddingTop).toBe("66px");
		/* the wrapper takes the canvas's scaled height and clips without being a scroll box (nothing can scroll it sideways) */
		const wrapper = canvas().parentElement as HTMLElement;
		/* Figma's 9487.453125 less the Community newsletter form's 158 px (the owner, 2026-12-15; frames.ts COMMUNITY_FORM) */
		expect(wrapper.style.height).toBe(`${9329.453125}px`);
		expect(wrapper.style.overflow).toBe("clip");
	});

	it("grows evenly past 2560 by the smaller share (3840 x 2160: x1.5) and keeps 1 on an ultrawide (3440 x 1440)", () => {
		renderShell(3840, 2160);
		expect(canvas().style.transform).toBe("scale(1.5)");
		expect(canvas().style.getPropertyValue("--lp-side")).toBe("580px");
		expect((document.querySelector(".lp-header-frame") as HTMLElement).style.transform).toBe("scale(1.5)");
		expect((document.querySelector(".landing-scroll") as HTMLElement).style.scrollPaddingTop).toBe(`${66 * 1.5}px`);
		cleanup();
		renderShell(3440, 1440);
		expect(canvas().style.transform).toBe("scale(1)");
		expect(canvas().style.getPropertyValue("--lp-side")).toBe("1020px");
	});

	it("leaves laptops, tablets and phones as they were: the frame fills the width, no side areas", () => {
		/* the canvas and the wrapper exactly as they always were there: no side variable (the pieces that read it fall back to
		   0), no data-bleed, and the wrapper hidden (nothing runs past the window to scroll it sideways) */
		renderShell(1280, 800);
		expect(canvas().style.transform).toBe(`scale(${1280 / 1400})`);
		expect(canvas().style.getPropertyValue("--lp-side")).toBe("");
		expect(canvas()).not.toHaveAttribute("data-bleed");
		expect((canvas().parentElement as HTMLElement).style.overflow).toBe("hidden");
		cleanup();
		renderShell(1400, 900);
		expect(canvas().style.transform).toBe("scale(1)");
		expect(canvas().style.getPropertyValue("--lp-side")).toBe("");
		expect(canvas()).not.toHaveAttribute("data-bleed");
		cleanup();
		renderShell(810, 1080);
		expect(canvas().style.width).toBe("810px");
		expect(canvas().style.transform).toBe("scale(1)");
		expect(canvas()).not.toHaveAttribute("data-bleed");
		cleanup();
		renderShell(390, 844);
		expect(canvas().style.width).toBe("390px");
		expect(canvas().style.transform).toBe("scale(1)");
		expect(canvas().style.getPropertyValue("--lp-side")).toBe("");
		expect((canvas().parentElement as HTMLElement).style.overflow).toBe("hidden");
	});

	it("a nav link scrolls by the canvas's own scale on big screens (frame px at 2560, x1.5 at 3840 x 2160)", () => {
		const { page } = renderShell(2560, 1440);
		act(() => {
			fireEvent.click(link("Community"));
		});
		advance(2000);
		expect(page.scrollTop).toBe(Math.round(SECTION_TOP.desktop.community - 66));
		cleanup();
		const wide = renderShell(3840, 2160);
		act(() => {
			fireEvent.click(link("Community"));
		});
		advance(2000);
		expect(wide.page.scrollTop).toBe(Math.round((SECTION_TOP.desktop.community - 66) * 1.5));
	});

	it("draws the site's outline: Skip to content first, the header, main#main with the seven sections, the footer after it", () => {
		const { main } = renderShell();
		const first = document.querySelector<HTMLElement>("a[href], button, input, [tabindex]:not([tabindex='-1'])");
		expect(first).toHaveTextContent("Skip to content");
		expect(first).toHaveAttribute("href", "#main");
		expect(document.querySelectorAll("main")).toHaveLength(1);
		expect(main.tabIndex).toBe(-1);
		expect([...main.children].map((s) => s.id)).toEqual(["home", "problem", "how-it-works", "features", "early-momentum", "faq", "community"]);
		expect(main.nextElementSibling?.tagName).toBe("FOOTER");
		expect(main.nextElementSibling?.id).toBe("footer");
		const header = document.querySelector("header") as HTMLElement;
		expect(main.contains(header)).toBe(false);
		/* main is a flex column of the frame's width, not positioned: the sections' offsetTop stays measured from the canvas */
		expect(main.style.position).toBe("");
		expect(main.style.width).toBe("1400px");
	});

	it("Skip to content moves focus to main and puts #main in the URL through the router; Ctrl-click is the browser's", () => {
		const { main } = renderShell();
		const skip = screen.getByText("Skip to content");
		expect(fireEvent.click(skip)).toBe(false);
		expect(document.activeElement).toBe(main);
		nextFrame();
		expect(hashCalls()).toEqual([expect.objectContaining({ hash: "main", hashScrollIntoView: false, resetScroll: false, search: true })]);
		/* (jsdom follows the Ctrl-clicked link in the page itself, where Chrome opens a tab: checked last for that reason) */
		shell.navigate.mockClear();
		expect(fireEvent.click(skip, { ctrlKey: true })).toBe(true);
		nextFrame();
		expect(hashCalls()).toHaveLength(0);
	});

	it("a nav link scrolls under the header, focuses the section and pushes its #id through the router, keeping the entry's state", () => {
		const { page } = renderShell();
		act(() => {
			fireEvent.click(link("Community"));
		});
		advance(2000);
		/* 7374 (Community's top in the desktop frame) - 66 (the site's scroll-padding-top) */
		expect(page.scrollTop).toBe(7308);
		expect(document.activeElement).toBe(document.getElementById("community"));
		const [push] = hashCalls() as Array<{ hash: string; hashScrollIntoView: boolean; resetScroll: boolean; search: boolean; state: (s: object) => object }>;
		expect(push).toEqual(expect.objectContaining({ hash: "community", hashScrollIntoView: false, resetScroll: false, search: true }));
		/* Onboarding's Back mark (and the router's own keys) ride along to the new entry */
		const state = { fromOnboarding: true, __TSR_key: "k1" };
		expect(push.state(state)).toBe(state);
	});

	it("adds no history entry when the URL already shows that hash (site: location.hash !== href)", () => {
		const { page } = renderShell();
		window.history.replaceState(null, "", "/welcome#features");
		act(() => {
			fireEvent.click(link("Features"));
		});
		advance(2000);
		expect(hashCalls()).toHaveLength(0);
		expect(page.scrollTop).toBe(3377 - 66);
		act(() => {
			fireEvent.click(link("Home"));
		});
		nextFrame();
		expect(hashCalls()).toEqual([expect.objectContaining({ hash: "home" })]);
	});

	it("with motion on, pushes the hash once the first frame after the click is drawn; with motion off at once", () => {
		const { page } = renderShell();
		const at: number[] = [];
		page.addEventListener("scroll", () => at.push(page.scrollTop));
		act(() => {
			fireEvent.click(link("Community"));
		});
		/* the click's own frame only marks the link */
		expect(hashCalls()).toHaveLength(0);
		expect(link("Community")).toHaveAttribute("aria-current", "true");
		nextFrame();
		expect(hashCalls()).toEqual([expect.objectContaining({ hash: "community" })]);
		/* the entry being left was filed at the click's place */
		expect(at[0]).toBe(0);
		advance(2000);
		cleanup();
		shell.navigate.mockClear();
		window.history.replaceState(null, "", "/welcome");
		reduced = true;
		renderShell();
		act(() => {
			fireEvent.click(link("Features"));
		});
		expect(hashCalls()).toEqual([expect.objectContaining({ hash: "features" })]);
	});

	it("calls a waiting push off on a step through the history, a newer click and sign-up", () => {
		renderShell();
		act(() => {
			fireEvent.click(link("Community"));
		});
		act(() => {
			window.dispatchEvent(new PopStateEvent("popstate"));
		});
		nextFrame();
		expect(hashCalls()).toHaveLength(0);
		act(() => {
			fireEvent.click(link("Community"));
		});
		act(() => {
			fireEvent.click(link("Features"));
		});
		nextFrame();
		expect(hashCalls()).toEqual([expect.objectContaining({ hash: "features" })]);
		shell.navigate.mockClear();
		act(() => {
			fireEvent.click(link("How It Works"));
		});
		act(() => {
			fireEvent.click(screen.getByRole("button", { name: /Get started/ }));
		});
		nextFrame();
		expect(hashCalls()).toHaveLength(0);
		expect(shell.navigate).toHaveBeenCalledWith({ to: "/signup" });
	});

	it("tells the router where the page is right before an entry is left: its own push, a step through the history, a reload", () => {
		const { page } = renderShell();
		const seen: number[] = [];
		page.addEventListener("scroll", () => seen.push(shell.navigate.mock.calls.length));
		act(() => {
			fireEvent.click(link("Features"));
		});
		nextFrame();
		/* reported before the router pushed (it files the entry being left as it pushes) */
		expect(seen[0]).toBe(0);
		expect(shell.navigate).toHaveBeenCalledTimes(1);
		seen.length = 0;
		window.dispatchEvent(new PopStateEvent("popstate"));
		window.dispatchEvent(new Event("pagehide"));
		expect(seen).toHaveLength(2);
	});

	it("a step through the history stops a nav scroll still running (the router puts the page back)", () => {
		const { page } = renderShell();
		act(() => {
			fireEvent.click(link("Community"));
		});
		advance(150);
		const at = page.scrollTop;
		expect(at).toBeGreaterThan(0);
		expect(at).toBeLessThan(7308);
		act(() => {
			window.dispatchEvent(new PopStateEvent("popstate"));
		});
		advance(2000);
		expect(page.scrollTop).toBe(at);
	});

	it("keeps the signed-in redirect and Onboarding's Back mark", () => {
		shell.auth.user = { uid: "u1" };
		renderShell();
		expect(shell.navigate).toHaveBeenCalledWith({ to: "/onboarding" });
		cleanup();
		shell.navigate.mockClear();
		window.history.replaceState({ fromOnboarding: true }, "", "/welcome");
		renderShell();
		expect(shell.navigate).not.toHaveBeenCalled();
		cleanup();
		shell.auth.onboardingCompleted = true;
		window.history.replaceState(null, "", "/welcome");
		renderShell();
		expect(shell.navigate).toHaveBeenCalledWith({ to: "/" });
	});

	it("gives the document the page colour while it is up (html class, theme-color #0a1020) and puts the app's back", () => {
		const meta = document.createElement("meta");
		meta.name = "theme-color";
		meta.content = "#0b1121";
		document.head.append(meta);
		const { unmount } = renderShell();
		expect(document.documentElement).toHaveClass("lp-page");
		expect(meta.content).toBe("#0a1020");
		unmount();
		expect(document.documentElement).not.toHaveClass("lp-page");
		expect(meta.content).toBe("#0b1121");
	});
});
