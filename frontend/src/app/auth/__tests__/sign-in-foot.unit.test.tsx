import { cleanup, render } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({ redirectError: null as string | null }));

// The real auth layout and pages, with the router, the session and the catalog warm-up stubbed out.
vi.mock("@tanstack/react-router", () => ({
	createFileRoute: () => (options: object) => ({ ...options, useSearch: () => ({}) }),
	Link: ({ children, className }: { children: ReactNode; className?: string }) => <a className={className}>{children}</a>,
	useLocation: (options?: { select?: (location: { pathname: string }) => unknown }) =>
		options?.select ? options.select({ pathname: "/login" }) : { pathname: "/login" },
	useNavigate: () => vi.fn(),
	useRouter: () => ({ history: { canGoBack: () => false, back: vi.fn(), location: { state: {} } } }),
}));
vi.mock("@/app/live/catalog", () => ({ warmCatalog: () => {} }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({}) }));
vi.mock("@/app/auth/usePostAuthRedirect", () => ({
	usePostAuthRedirect: () => ({ pending: false, error: mocks.redirectError, signIn: vi.fn(), retry: vi.fn() }),
}));

import { Route as LoginRoute } from "../../../routes/login";
import { Route as ForgotRoute } from "../../../routes/forgot-password";

const LoginPage = (LoginRoute as unknown as { component: ComponentType }).component;
const ForgotPage = (ForgotRoute as unknown as { component: ComponentType }).component;
const ROUTES = import.meta.glob("../../../routes/*.tsx", { query: "?raw", import: "default", eager: true }) as Record<string, string>;

/** The 440 form column every auth frame draws its form and foot rows in. */
const column = (container: HTMLElement) => {
	const el = container.querySelector<HTMLElement>("[data-auth-form] > div");
	if (!el) throw new Error("no form column");
	return el;
};
const classes = (el: Element | null) => (el?.getAttribute("class") ?? "").split(/\s+/);

beforeEach(() => {
	mocks.redirectError = null;
});
afterEach(cleanup);

describe("Sign in's \"New to STAK? Create account\" row (the owner, 2026-12-16: \"it looks cut\" / \"raise it up a bit\")", () => {
	it("sits 8 px higher than the frame's 26 under the Sign in button", () => {
		const { container } = render(<LoginPage />);
		const foot = column(container).lastElementChild;
		expect(foot?.textContent).toContain("New to STAK?");
		expect(classes(foot)).toContain("-mt-[8px]");
	});

	it("keeps the frame's 26 while the redirect error stands between the button and the row", () => {
		mocks.redirectError = "We could not open your account.";
		const { container } = render(<LoginPage />);
		const foot = column(container).lastElementChild;
		expect(foot?.textContent).toContain("New to STAK?");
		expect(foot?.previousElementSibling?.textContent).toContain("Try again");
		expect(classes(foot).some((c) => c.startsWith("-mt-"))).toBe(false);
	});

	it("gives the button's glow 32 px of clip room under the row, taken back by the margin, so it fades out instead of stopping", () => {
		const { container } = render(<LoginPage />);
		expect(classes(column(container))).toEqual(expect.arrayContaining(["pb-[32px]", "-mb-[32px]"]));
	});

	it("keeps the column clipped on both axes, so the keyboard rings keep their 4 px of clip room (Chrome ignores overflow-clip-margin otherwise)", () => {
		const { container } = render(<LoginPage />);
		const col = classes(column(container));
		expect(col).toContain("overflow-clip");
		expect(col).toContain("has-[:focus-visible]:[overflow-clip-margin:4px]");
		expect(col.some((c) => /^overflow-[xy]-/.test(c))).toBe(false);
	});

	it("leaves the other auth frames as Figma draws them: Forgot password keeps its clip, no extra room and its 26", () => {
		const { container } = render(<ForgotPage />);
		const col = column(container);
		expect(classes(col)).toContain("overflow-clip");
		expect(classes(col)).not.toContain("pb-[32px]");
		expect(classes(col)).not.toContain("-mb-[32px]");
		expect(col.lastElementChild?.textContent).toContain("Remembered it?");
		expect(classes(col.lastElementChild).some((c) => c.startsWith("-mt-"))).toBe(false);
	});

	it("is Sign in's alone: no other route mentions glowFadesBelow", () => {
		// a plain text search: a JSX scan would stop at the ">" of an arrow function passed before the prop
		const users = Object.entries(ROUTES)
			.filter(([, source]) => source.includes("glowFadesBelow"))
			.map(([path]) => path.split("/").pop());
		expect(users).toEqual(["login.tsx"]);
	});
});
