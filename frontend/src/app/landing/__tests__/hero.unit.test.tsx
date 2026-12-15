/**
 * The hero (app/landing/sections/Hero.tsx) and the header (app/landing/Nav.tsx): what the 2026-12-15 speed pass (BRIEF
 * N20 / N21 R4) looked at here, and what it left behind.
 *
 * 1. The glows. Figma's two blurred ellipses are drawn from Figma's own exports, SVGs that blur as they are drawn. A
 *    picture of each (Chrome's own pixels of the SVG) was built, measured and taken out again: it spared one frame of a
 *    first visit's entrance 12 to 25 ms in desktop Chrome only, was the same picture only below Chrome's blur cap (so the
 *    engine and the screen's density had to be read in code), and on a slow line came about a second after the SVGs
 *    (.claude/tools/landing-2026-11/perf-1212/shell/rejected). These tests pin what is committed: each glow's Figma box
 *    and bleed in every frame, its place in the paint order, one plain file each.
 * 2. The taskbar logo. The tablet / phone taskbar's logo was not drawn in the build committed on 2026-12-06: its box's
 *    width class was written with a template expression glued to it (no space between the class's closing bracket and
 *    the dollar sign), Tailwind does not see a class in that position, so no rule was made for it and the logo link was
 *    0 px wide (found 2026-12-15: landing_check's tablet / phone hero bands had lost the logo's 806 px against
 *    checks-static-1206.txt). The two class tests pass on the old code too (the class is in the DOM either way): the
 *    source scan at the end is what keeps the mistake out, in every file of the landing.
 *
 * jsdom draws nothing: the pixels are compared in Chrome (landing_check, perf-1212/shell).
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { Layout } from "../frames";
import { LandingNav, type SmoothWheel } from "../Nav";
import { Hero } from "../sections/Hero";

/* reduced motion: the hero is Figma's frame at rest, nothing is armed */
window.matchMedia = ((query: string) => ({
	media: query,
	matches: query.includes("prefers-reduced-motion: reduce"),
	onchange: null,
	addEventListener: () => {},
	removeEventListener: () => {},
	addListener: () => {},
	removeListener: () => {},
	dispatchEvent: () => true,
})) as unknown as typeof window.matchMedia;

afterEach(cleanup);

const actions = { signup: vi.fn(), scrollTo: vi.fn(), email: vi.fn(), subscribe: vi.fn() };

/** Figma's exports: "Ellipse 108", and "Ellipse 109" (byte for byte the Problem section's glow-359x217.svg) */
const E108 = "/images/landing-2026-11/hero/glow-470x231.svg";
const E109 = "/images/landing-2026-11/problem/glow-359x217.svg";

/** every glow under `root`, with the Figma box of its Glow (the grandparent) and its bleed (the parent) */
function glows(root: ParentNode) {
	return Array.from(root.querySelectorAll<HTMLImageElement>("img"))
		.filter((img) => /glow/.test(img.getAttribute("src") ?? ""))
		.map((img) => {
			const bleed = img.parentElement as HTMLElement;
			const box = bleed.parentElement as HTMLElement;
			return {
				img,
				box,
				src: img.getAttribute("src"),
				place: [box.style.left, box.style.top, box.style.width, box.style.height].join(" "),
				inset: bleed.style.inset,
			};
		});
}

function renderNav(layout: Layout) {
	const wheel: SmoothWheel = { stop: vi.fn(), setPaused: vi.fn(), engaged: () => false };
	const scrollerRef: { current: HTMLElement | null } = { current: null };
	return render(
		<div
			className="landing-scroll"
			ref={(el) => {
				scrollerRef.current = el;
			}}
		>
			<LandingNav layout={layout} scale={1} actions={actions} scrollerRef={scrollerRef} wheel={wheel} />
		</div>,
	);
}

describe("Hero: the glows", () => {
	const FRAMES: Record<Layout, { e108: string; e109: string }> = {
		desktop: { e108: "18px 193px 470px 231px", e109: "879px 589px 359px 217px" },
		tablet: { e108: "-80px 206px 470px 231px", e109: "531px 301px 359px 217px" },
		phone: { e108: "-216px 180px 470px 231px", e109: "191px 441px 359px 217px" },
	};

	it.each(["desktop", "tablet", "phone"] as const)("%s: Figma's two exports, in Figma's boxes with Figma's bleed", (layout) => {
		const { container } = render(<Hero layout={layout} actions={actions} />);
		const found = glows(container);
		expect(found.map((g) => g.src)).toEqual([E108, E109]);
		expect(found.map((g) => g.place)).toEqual([FRAMES[layout].e108, FRAMES[layout].e109]);
		expect(found.map((g) => g.inset)).toEqual(["-199.08% -97.85%", "-179.01% -108.2%"]);
		/* decorative, never hit-tested, sized by its box (not by the file's own size), one plain file (no list by density) */
		for (const g of found) {
			expect(g.box.getAttribute("aria-hidden")).toBe("true");
			expect(g.box.className).toContain("pointer-events-none");
			expect(g.img.getAttribute("alt")).toBe("");
			expect(g.img.className).toContain("size-full");
			expect(g.img.hasAttribute("srcset")).toBe(false);
		}
	});

	it("keeps Figma's paint order: last on desktop (over the box and the button), first on tablet and phone", () => {
		for (const layout of ["desktop", "tablet", "phone"] as const) {
			const { container, unmount } = render(<Hero layout={layout} actions={actions} />);
			const section = container.querySelector('[data-section="hero"]') as HTMLElement;
			const kids = Array.from(section.children);
			const at = glows(section).map((g) => kids.indexOf(g.box));
			expect(at).toEqual(layout === "desktop" ? [kids.length - 2, kids.length - 1] : [0, 1]);
			unmount();
		}
	});
});

describe("LandingNav: the desktop bar's copy of the hero's first glow", () => {
	it("draws the hero's own file where the hero's lies under the bar, clipped to the bar", () => {
		const { container } = renderNav("desktop");
		const found = glows(container);
		expect(found.map((g) => [g.src, g.place, g.inset])).toEqual([[E108, "-66px 176px 470px 231px", "-199.08% -97.85%"]]);
		expect(found[0].img.hasAttribute("srcset")).toBe(false);
		const clip = found[0].box.parentElement as HTMLElement;
		expect(clip.className).toContain("overflow-clip");
		expect(clip.closest("nav")).not.toBeNull();
	});

	it.each(["tablet", "phone"] as const)("%s: the taskbar and its menu draw no glow", (layout) => {
		expect(glows(renderNav(layout).container)).toEqual([]);
	});
});

describe("the taskbar logo's box, and classes Tailwind can see", () => {
	it.each(["tablet", "phone"] as const)("%s: every taskbar logo link carries Figma's 90.2585 x 21.8993 box as whole classes", (layout) => {
		const { container } = renderNav(layout);
		const logos = Array.from(container.querySelectorAll<HTMLAnchorElement>('a[aria-label="STAK home"]'));
		expect(logos).toHaveLength(layout === "tablet" ? 2 : 1);
		for (const a of logos) {
			expect(a.classList.contains("w-[90.2585px]")).toBe(true);
			expect(a.classList.contains("h-[21.8993px]")).toBe(true);
			expect(a.classList.contains("absolute")).toBe(true);
		}
		expect(logos.map((a) => a.classList.contains("lp-tb-logo"))).toEqual(layout === "tablet" ? [true, true] : [false]);
	});

	it("no arbitrary-value class anywhere in the landing is glued to a template expression", () => {
		const sources = {
			...(import.meta.glob(["../**/*.tsx", "!../__tests__/**"], { query: "?raw", import: "default", eager: true }) as Record<string, string>),
			...(import.meta.glob("../../../routes/welcome.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>),
		};
		/* the scan reads the real files: the header, the kit, the page shell and all eight sections are among them */
		expect(Object.keys(sources)).toEqual(
			expect.arrayContaining([
				"../../../routes/welcome.tsx",
				"../Nav.tsx",
				"../ui.tsx",
				"../sections/Hero.tsx",
				"../sections/Problem.tsx",
				"../sections/HowItWorks.tsx",
				"../sections/Features.tsx",
				"../sections/EarlyMomentum.tsx",
				"../sections/Faq.tsx",
				"../sections/Community.tsx",
				"../sections/Footer.tsx",
			]),
		);
		for (const [file, source] of Object.entries(sources)) {
			const glued = source
				.split("\n")
				.map((text, i) => ({ line: i + 1, text: text.trim() }))
				.filter(({ text }) => text.includes("]${"));
			expect(glued, `${file}: a class ending in "]" directly before a template expression gets no CSS rule`).toEqual([]);
		}
	});
});
