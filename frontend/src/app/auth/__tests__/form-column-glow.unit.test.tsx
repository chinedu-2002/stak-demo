import { cleanup, render } from "@testing-library/react";
import type { ReactNode } from "react";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

// The real layout, with the router and the catalog warm-up stubbed out.
vi.mock("@tanstack/react-router", () => ({
	Link: ({ children, className }: { children: ReactNode; className?: string }) => <a className={className}>{children}</a>,
	useLocation: (options?: { select?: (location: { pathname: string }) => unknown }) =>
		options?.select ? options.select({ pathname: "/forgot-password" }) : { pathname: "/forgot-password" },
	useNavigate: () => vi.fn(),
	useRouter: () => ({ history: { canGoBack: () => false, back: vi.fn(), location: { state: {} } } }),
}));
vi.mock("@/app/live/catalog", () => ({ warmCatalog: () => {} }));

import { PrimaryButton } from "@/app/ui/Button";
import { AuthHeading, AuthLayout, FootRow } from "../ui";

const ROUTES = import.meta.glob("../../../routes/*.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>;
const classes = (el: Element | null | undefined) => (el?.getAttribute("class") ?? "").split(/\s+/).filter(Boolean);

/* responsive.css's source, read from disk (vitest hands CSS modules over empty, even with ?raw) */
let responsiveCss = "";
beforeAll(async () => {
	const fsModule = "node:fs";
	const { readFileSync } = (await import(/* @vite-ignore */ fsModule)) as { readFileSync: (path: string, encoding: "utf8") => string };
	/* vitest sets import.meta.dirname (this test's folder) when it runs a file */
	const dir = (import.meta as { dirname?: string }).dirname;
	responsiveCss = readFileSync(dir ? `${dir}/../responsive.css` : "src/app/auth/responsive.css", "utf8");
});
afterEach(cleanup);

describe("the auth form column (the owner, 2026-12-16: \"it looks cut\" on Sign in, then \"fix this\" for every screen's glow)", () => {
	it("does not clip, so the button's glow fades out beside and under it instead of stopping in straight lines", () => {
		const { container } = render(
			<AuthLayout formTop={372} backTo="/login">
				<PrimaryButton type="submit">Send reset link</PrimaryButton>
			</AuthLayout>,
		);
		const column = container.querySelector("[data-auth-form] > div");
		expect(column?.querySelector("button")?.style.filter).toContain("drop-shadow");
		// the column and every box between it and the page root (which clips at the window's edges)
		const boxes: Element[] = [];
		for (let el = column; el && !el.hasAttribute("data-auth-layout"); el = el.parentElement) boxes.push(el);
		expect(boxes.map((el) => el.getAttribute("data-auth-form") ?? el.getAttribute("data-auth-band") ?? el.getAttribute("data-auth-area"))).toContain("");
		expect(boxes.flatMap(classes).filter((c) => /overflow|contain|clip/.test(c))).toEqual([]);
	});

	it("gets no clip back from the reflow below 1024 either", () => {
		// every rule for the column, its wrapper, the 1024 band or the form area (the comments say "clip" in words)
		const css = responsiveCss.replace(/\/\*[\s\S]*?\*\//g, "");
		const rules = [...css.matchAll(/([^{}]*\[data-auth-(?:form|band|area)\][^{}]*)\{([^}]*)\}/g)];
		expect(rules.length).toBeGreaterThanOrEqual(4);
		expect(rules.filter(([, , body]) => /overflow|contain|clip/.test(body)).map(([, selector]) => selector.trim())).toEqual([]);
	});

	it("is the one every auth screen draws its form in: Sign in, Sign up and the three recovery screens", () => {
		const screens = Object.entries(ROUTES)
			.filter(([, source]) => source.includes("<AuthLayout"))
			.map(([path]) => path.split("/").pop())
			.sort();
		expect(screens).toEqual(["check-email.tsx", "forgot-password.tsx", "login.tsx", "reset-password.tsx", "signup.tsx"]);
	});

	it("keeps a heading line that is longer than the column cut at the column's edge, as Figma's Form frame cuts it", () => {
		// the reset subtitle's text box is 442 wide in the frame: its last pixel stays clipped at 440, now by the heading
		const { container } = render(<AuthHeading title="Set a new password" subtitle="At least 8 characters, with a number. You’ll stay signed in on this computer." />);
		expect(classes(container.firstElementChild)).toEqual(expect.arrayContaining(["max-w-full", "overflow-clip"]));
	});

	it("leaves the foot rows' own clip and keyboard-ring room as they were", () => {
		const { container } = render(<FootRow text="Remembered it?" textWidth={91} linkLabel="Sign in" linkWidth={39} to="/login" />);
		expect(classes(container.firstElementChild)).toEqual(expect.arrayContaining(["overflow-clip", "has-[:focus-visible]:[overflow-clip-margin:4px]"]));
	});
});
