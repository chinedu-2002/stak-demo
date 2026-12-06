/**
 * The landing page (/welcome) - the owner's NEDU-WEBSITE design (Figma YYfzsWLXL9Kd7ZRbTnyJXr, picked 2026-11-28), across
 * its three canvases: phone (390 frame, windows < 600 px), tablet (810, 600-1024) and desktop (1400, from 1025).
 *
 * Locked in here, at the route level (the parts are tested in src/app/landing/__tests__):
 * - the size rule: phones and tablets scale their frame to the window's width; laptops scale the desktop frame down to
 *   fit; wider than 1400 the design stays at its designed size, centred (the owner's pick 2026-12-06, "Build it like the
 *   preview"), and beyond 2560 it grows evenly with the screen, max(1, min(w / 2560, h / 1440)) (the website's rule);
 * - the eight sections in the design's order, the header's links in the test site's order (owner pick 2026-11-29);
 * - every FAQ answer closed when the page loads (the owner, 2026-12-06: "when a user load or reload it should be always
 *   closed");
 * - the actions: Get started opens sign-up, Email Us opens a mail to STAK, the newsletter sends a typed address and drops
 *   an empty one or a bot's.
 */
import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mockNavigate = vi.fn();
vi.mock("@tanstack/react-router", () => ({
	createFileRoute: () => (opts: unknown) => opts,
	useNavigate: () => mockNavigate,
}));
vi.mock("@/context/AuthContext", () => ({
	useAuth: () => ({ user: null, loading: false, onboardingCompleted: false }),
}));

import type { ComponentType } from "react";
import { Route } from "../welcome";

/* createFileRoute is mocked to return its options, so the route object is `{ component }`. */
const LandingPage = (Route as unknown as { component: ComponentType }).component;

/* The page sizes itself from its scroll container (jsdom lays nothing out, so both sizes are given here). */
let viewport = 1440;
let viewportHeight = 900;
Object.defineProperty(HTMLElement.prototype, "clientWidth", {
	configurable: true,
	get() {
		return viewport;
	},
});
Object.defineProperty(HTMLElement.prototype, "clientHeight", {
	configurable: true,
	get() {
		return viewportHeight;
	},
});
HTMLElement.prototype.scrollTo = vi.fn() as unknown as typeof HTMLElement.prototype.scrollTo;

function renderAt(width: number, height = 900) {
	viewport = width;
	viewportHeight = height;
	(window as { innerWidth: number }).innerWidth = width;
	(window as { innerHeight: number }).innerHeight = height;
	return render(<LandingPage />);
}

function canvas(): HTMLElement {
	const el = document.querySelector<HTMLElement>(".landing-canvas");
	expect(el).not.toBeNull();
	return el as HTMLElement;
}

/** The canvas's scale, read from its transform */
function scale(): number {
	const m = /scale\(([^)]+)\)/.exec(canvas().style.transform);
	expect(m).not.toBeNull();
	return Number.parseFloat((m as RegExpExecArray)[1] as string);
}

/** A stand-in for window.location, so the mailto actions can be read */
function stubLocation(): { href: string } {
	const loc = { href: "" };
	Object.defineProperty(window, "location", { configurable: true, value: loc });
	return loc;
}

const PHONE = 390;
const TABLET = 810;
const DESKTOP = 1440;
const ALL = [
	["phone", PHONE],
	["tablet", TABLET],
	["desktop", DESKTOP],
] as const;

beforeEach(() => {
	mockNavigate.mockClear();
});
afterEach(cleanup);

/* ─── which frame, at what size ─────────────────────────────────────── */
describe("size rule", () => {
	it("phones: the 390 frame filling the window's width", () => {
		renderAt(390);
		expect(canvas().style.width).toBe("390px");
		expect(scale()).toBeCloseTo(1, 6);
		cleanup();
		renderAt(430);
		expect(canvas().style.width).toBe("390px");
		expect(scale()).toBeCloseTo(430 / 390, 6);
	});

	it("tablets: the 810 frame from 600 px through 1024 px, filling the width", () => {
		for (const w of [600, 810, 1024]) {
			renderAt(w, 1080);
			expect(canvas().style.width).toBe("810px");
			expect(scale()).toBeCloseTo(w / 810, 6);
			cleanup();
		}
	});

	it("laptops: the 1400 frame from 1025 px, scaled down to fit up to 1400", () => {
		for (const w of [1025, 1280, 1366, 1400]) {
			renderAt(w, 800);
			expect(canvas().style.width).toBe("1400px");
			expect(scale()).toBeCloseTo(w / 1400, 6);
			cleanup();
		}
	});

	it("big screens keep the designed size from 1400 to 2560 wide (the owner's pick, 2026-12-06)", () => {
		for (const [w, h] of [
			[1440, 900],
			[1920, 1080],
			[2560, 1440],
			[3440, 1440],
		] as const) {
			renderAt(w, h);
			expect(canvas().style.width).toBe("1400px");
			expect(scale()).toBeCloseTo(1, 6);
			cleanup();
		}
	});

	it("beyond 2560 the design grows evenly with the screen, never tiny on 4K / 5K", () => {
		renderAt(3840, 2160);
		expect(scale()).toBeCloseTo(1.5, 6);
		cleanup();
		renderAt(5120, 2880);
		expect(scale()).toBeCloseTo(2, 6);
	});

	it("switches frames when the window is resized across a breakpoint", () => {
		renderAt(1440);
		expect(canvas().style.width).toBe("1400px");
		viewport = 390;
		(window as { innerWidth: number }).innerWidth = 390;
		fireEvent(window, new Event("resize"));
		expect(canvas().style.width).toBe("390px");
	});
});

/* ─── what is on the page ───────────────────────────────────────────── */
describe("page", () => {
	it.each(ALL)("%s: the eight sections in the design's order", (_name, width) => {
		renderAt(width);
		const order = Array.from(document.querySelectorAll<HTMLElement>("[data-section]")).map((s) => s.dataset.section);
		expect(order).toEqual(["hero", "problem", "howItWorks", "features", "earlyMomentum", "faq", "community", "footer"]);
	});

	it("desktop: the header's links in the test site's order, then Get started", () => {
		renderAt(DESKTOP);
		const header = document.querySelector("header");
		expect(header).not.toBeNull();
		const links = within(header as HTMLElement)
			.getAllByRole("link")
			.map((a) => a.textContent?.trim())
			.filter((t): t is string => Boolean(t));
		expect(links).toEqual(["Home", "How It Works", "Features", "Community"]);
		expect(within(header as HTMLElement).getByRole("button", { name: "Get started" })).toBeInTheDocument();
	});

	it.each([
		["phone", PHONE],
		["tablet", TABLET],
	] as const)("%s: the menu toggle opens and closes the menu", (_name, width) => {
		renderAt(width);
		const toggle = screen.getByRole("button", { name: "Open menu" });
		expect(toggle).toHaveAttribute("aria-expanded", "false");
		fireEvent.click(toggle);
		expect(screen.getByRole("button", { name: "Close menu" })).toHaveAttribute("aria-expanded", "true");
	});

	it.each(ALL)("%s: every FAQ answer is closed when the page loads", (_name, width) => {
		renderAt(width);
		const faq = document.querySelector<HTMLElement>('[data-section="faq"]');
		expect(faq).not.toBeNull();
		const questions = within(faq as HTMLElement)
			.getAllByRole("button")
			.filter((b) => b.hasAttribute("aria-controls"));
		expect(questions).toHaveLength(5);
		for (const q of questions) expect(q).toHaveAttribute("aria-expanded", "false");
	});
});

/* ─── what the buttons and forms do ─────────────────────────────────── */
describe("actions", () => {
	it.each(ALL)("%s: Get started opens sign-up", (_name, width) => {
		renderAt(width);
		const hero = document.querySelector<HTMLElement>('[data-section="hero"]');
		fireEvent.click(within(hero as HTMLElement).getByRole("button", { name: /get started/i }));
		expect(mockNavigate).toHaveBeenCalledWith({ to: "/signup" });
	});

	it("Email Us opens a mail to STAK", () => {
		const loc = stubLocation();
		renderAt(DESKTOP);
		fireEvent.click(screen.getByRole("button", { name: /email us/i }));
		expect(loc.href).toBe("mailto:hello@stakstocks.com");
	});

	describe.each(ALL)("%s newsletter (the footer's form)", (_name, width) => {
		function footerForm(): HTMLFormElement {
			const fields = screen.getAllByPlaceholderText("Your email address") as HTMLInputElement[];
			const form = fields[fields.length - 1]?.form;
			expect(form).toBeTruthy();
			return form as HTMLFormElement;
		}

		it("sends the typed address", () => {
			const loc = stubLocation();
			renderAt(width);
			const form = footerForm();
			fireEvent.change(within(form).getByPlaceholderText("Your email address"), { target: { value: "  a@b.co " } });
			fireEvent.click(within(form).getByRole("button", { name: "Subscribe" }));
			expect(loc.href).toBe(`mailto:hello@stakstocks.com?subject=Newsletter%20signup&body=${encodeURIComponent("a@b.co")}`);
		});

		it("sends nothing for an empty address", () => {
			const loc = stubLocation();
			renderAt(width);
			fireEvent.click(within(footerForm()).getByRole("button", { name: "Subscribe" }));
			expect(loc.href).toBe("");
		});

		it("sends nothing when the hidden bot field is filled", () => {
			const loc = stubLocation();
			renderAt(width);
			const form = footerForm();
			fireEvent.change(within(form).getByPlaceholderText("Your email address"), { target: { value: "a@b.co" } });
			const trap = form.querySelector<HTMLInputElement>('input[name="company"]');
			expect(trap).not.toBeNull();
			fireEvent.change(trap as HTMLInputElement, { target: { value: "Acme" } });
			fireEvent.click(within(form).getByRole("button", { name: "Subscribe" }));
			expect(loc.href).toBe("");
		});
	});
});
