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

	it("is Sign in's alone: Forgot password's row keeps the frame's 26 under its button", () => {
		const { container } = render(<ForgotPage />);
		const col = column(container);
		expect(col.lastElementChild?.textContent).toContain("Remembered it?");
		expect(classes(col.lastElementChild).some((c) => c.startsWith("-mt-"))).toBe(false);
	});
});
