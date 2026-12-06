/**
 * The landing's FAQ (app/landing/sections/Faq.tsx): every answer closed when the page loads or reloads (the owner,
 * 2026-12-06: "the opening is a place holder of how it should response when a user clicks on it. when a user load or
 * reload it should be always closed"), and at most one answer open after that. Motion is off here (prefers-reduced-motion:
 * reduce), so answers open and close at once; the motion itself is filmed against the test site, not tested in jsdom.
 */
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { Layout } from "../frames";
import { Faq } from "../sections/Faq";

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

const QUESTIONS = 5;
const actions = { signup: vi.fn(), scrollTo: vi.fn(), email: vi.fn(), subscribe: vi.fn() };

function questions(): HTMLElement[] {
	return screen.getAllByRole("button").filter((b) => b.hasAttribute("aria-controls"));
}
/** which questions are open, by position */
function openOnes(): number[] {
	return questions().flatMap((q, i) => (q.getAttribute("aria-expanded") === "true" ? [i] : []));
}
function answerOf(q: HTMLElement): HTMLElement {
	const panel = document.getElementById(q.getAttribute("aria-controls") ?? "");
	if (!panel) throw new Error("no answer region for this question");
	return panel;
}

describe.each<Layout>(["desktop", "tablet", "phone"])("FAQ on the %s frame", (layout) => {
	it("opens with every answer closed", () => {
		render(<Faq layout={layout} actions={actions} />);
		expect(questions()).toHaveLength(QUESTIONS);
		expect(openOnes()).toEqual([]);
		for (const q of questions()) expect(answerOf(q).getAttribute("hidden")).toBe("until-found");
	});

	it("keeps at most one answer open: a press opens it, another question takes over, a second press closes it", () => {
		render(<Faq layout={layout} actions={actions} />);
		fireEvent.click(questions()[1]!);
		expect(openOnes()).toEqual([1]);
		expect(answerOf(questions()[1]!).hasAttribute("hidden")).toBe(false);

		fireEvent.click(questions()[3]!);
		expect(openOnes()).toEqual([3]);
		expect(answerOf(questions()[1]!).getAttribute("hidden")).toBe("until-found");

		fireEvent.click(questions()[3]!);
		expect(openOnes()).toEqual([]);
	});
});
