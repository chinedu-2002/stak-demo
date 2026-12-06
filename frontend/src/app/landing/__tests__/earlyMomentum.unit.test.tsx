/**
 * Early Momentum's right end on big screens (app/landing/sections/EarlyMomentum.tsx; BRIEF N17, the owner's pick of
 * 2026-12-06: "Early Momentum's bubble cluster stays a contained cluster with soft fades at both ends", and the review
 * of the first build, big-1206/progress.md):
 * - up to 1400 (no side areas) the frame is Figma's: no right fade, the keyboard ring closes 4.7 px inside the frame;
 * - wider, the rows fade out over a FIXED length from the frame's edge (clear there, solid RIGHT_FADE_PX on), whatever
 *   the side area's width, so the cluster stays contained at 2560 and a narrow side area (1440: 20 px) does not squeeze
 *   the fade into a dark smear at the window's edge (it runs on past the window instead, as the rows do at 1400);
 * - the keyboard ring follows the rows into the side area, up to where the fade is solid, drawn over the fade;
 * - the avatars ask for their drawn size wider than 1400 too (48 px at scale 1), so the frame draws the 1400 frame's
 *   pixels; up to 1400 the window-width size is unchanged.
 * Motion is off here (prefers-reduced-motion: reduce); the look itself is measured in captures (big-1206/fix/).
 */
import { cleanup, render } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Layout } from "../frames";
import { AVATAR_SIZES, EarlyMomentum, RIGHT_FADE_PX } from "../sections/EarlyMomentum";
import { SideContext } from "../ui";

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

class StillIO {
	observe() {}
	unobserve() {}
	disconnect() {}
	takeRecords() {
		return [];
	}
}

beforeEach(() => {
	vi.stubGlobal("IntersectionObserver", StillIO);
});
afterEach(() => {
	cleanup();
	vi.unstubAllGlobals();
});

const actions = { signup: vi.fn(), scrollTo: vi.fn(), email: vi.fn(), subscribe: vi.fn() };

function renderAt(side: number, layout: Layout = "desktop") {
	const { container } = render(
		<SideContext.Provider value={side}>
			<EarlyMomentum layout={layout} actions={actions} />
		</SideContext.Provider>,
	);
	return {
		fade: container.querySelector<HTMLElement>(".em-fade-r"),
		ring: container.querySelector<HTMLElement>(".em-ring"),
		avatars: [...container.querySelectorAll<HTMLImageElement>("img[srcset]")],
	};
}

describe("Early Momentum's right end, desktop", () => {
	it("up to 1400 (no side areas) the frame is Figma's: no right fade, the ring closes inside the frame", () => {
		const { fade, ring } = renderAt(0);
		expect(fade).toBeNull();
		expect(ring).not.toBeNull();
		expect(ring!.className).toContain("w-[957.325px]");
		expect(ring!.style.width).toBe("");
		expect(ring!.style.zIndex).toBe("");
	});

	it("the fade is a fixed length: clear at the frame's edge, solid 120 px on, at any side width", () => {
		expect(RIGHT_FADE_PX).toBe(120);
		for (const side of [0.5, 20, 100, 260, 580, 1020]) {
			const { fade } = renderAt(side);
			expect(fade, `side ${side}`).not.toBeNull();
			/* the frame's right edge in the stats + bubbles row (which starts at frame x 96) */
			expect(fade!.style.left).toBe("1304px");
			const style = fade!.getAttribute("style") ?? "";
			expect(style).toContain("rgba(10, 16, 32, 0) 0px");
			expect(style).toContain(`rgba(10, 16, 32, 1) ${RIGHT_FADE_PX}px`);
			expect(style).not.toContain("--lp-side");
			cleanup();
		}
	});

	it("the keyboard ring follows the rows into the side area, up to the fade's solid point, drawn over the fade", () => {
		const cases: [number, string][] = [
			[20, "977.325px"],
			[100, "1057.325px"],
			[120, "1077.325px"],
			[580, "1077.325px"],
			[1020, "1077.325px"],
		];
		for (const [side, width] of cases) {
			const { ring } = renderAt(side);
			expect(ring!.style.width, `side ${side}`).toBe(width);
			expect(ring!.style.zIndex, `side ${side}`).toBe("1");
			cleanup();
		}
	});
});

describe("Early Momentum's avatars ask for their drawn size", () => {
	it("desktop: the window's share up to 1400, 48 px x the canvas scale wider (BRIEF N17's scale rule)", () => {
		expect(AVATAR_SIZES.desktop).toBe("(min-width: 1401px) max(47.963px, min(1.8736vw, 3.3308vh)), 3.4259vw");
		for (const side of [0, 580]) {
			const { avatars } = renderAt(side);
			expect(avatars.length).toBeGreaterThan(0);
			for (const img of avatars) expect(img.getAttribute("sizes")).toBe(AVATAR_SIZES.desktop);
			cleanup();
		}
	});

	it("tablet and phone are unchanged", () => {
		expect(AVATAR_SIZES.tablet).toBe("4.6805vw");
		expect(AVATAR_SIZES.phone).toBe("9.7210vw");
		for (const layout of ["tablet", "phone"] as const) {
			const { avatars, fade } = renderAt(0, layout);
			expect(fade).toBeNull();
			for (const img of avatars) expect(img.getAttribute("sizes")).toBe(AVATAR_SIZES[layout]);
			cleanup();
		}
	});
});
