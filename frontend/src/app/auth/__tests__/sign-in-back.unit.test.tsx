import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
	pathname: "/login",
	canGoBack: false,
	state: {} as { authPreviousPath?: string },
	navigate: vi.fn(),
	back: vi.fn(),
	backWithMotion: vi.fn(),
}));

// The real auth pages and their Back button, with the router's history, the session and the catalog warm-up stubbed.
vi.mock("@tanstack/react-router", () => ({
	createFileRoute: () => (options: object) => ({ ...options, useSearch: () => ({}) }),
	// a link shows the history state it would record (TextLink's authPreviousPath) as data-state
	Link: ({ children, className, state }: { children: ReactNode; className?: string; state?: unknown }) => (
		<a className={className} data-state={JSON.stringify(typeof state === "function" ? state({}) : (state ?? null))}>
			{children}
		</a>
	),
	useLocation: (options?: { select?: (location: { pathname: string }) => unknown }) =>
		options?.select ? options.select({ pathname: mocks.pathname }) : { pathname: mocks.pathname },
	useNavigate: () => mocks.navigate,
	useRouter: () => ({ history: { canGoBack: () => mocks.canGoBack, back: mocks.back, location: { state: mocks.state } } }),
}));
vi.mock("@/app/onboarding/motion", () => ({ backWithMotion: mocks.backWithMotion }));
vi.mock("@/app/live/catalog", () => ({ warmCatalog: () => {} }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({}) }));
vi.mock("@/app/auth/usePostAuthRedirect", () => ({
	usePostAuthRedirect: () => ({ pending: false, error: null, signIn: vi.fn(), retry: vi.fn() }),
}));

import { Route as ForgotRoute } from "../../../routes/forgot-password";
import { Route as LoginRoute } from "../../../routes/login";
import { Route as SignupRoute } from "../../../routes/signup";
import { PUSH_BACK } from "../motion";

const page = (route: unknown) => (route as { component: ComponentType }).component;
const LoginPage = page(LoginRoute);
const ForgotPage = page(ForgotRoute);
const SignupPage = page(SignupRoute);

/** Opens `Page` as if the person arrived from `from` (the path a TextLink records) and presses its Back. */
function pressBack(Page: ComponentType, { from, canGoBack = true }: { from?: string; canGoBack?: boolean }) {
	mocks.state = from === undefined ? {} : { authPreviousPath: from };
	mocks.canGoBack = canGoBack;
	render(<Page />);
	fireEvent.click(screen.getByRole("button", { name: "Back" }));
}

beforeEach(() => {
	mocks.pathname = "/login";
	mocks.navigate.mockReset();
	mocks.back.mockReset();
	mocks.backWithMotion.mockReset();
});
afterEach(cleanup);

describe("Sign in's Back goes where the person came from (the owner, 2026-12-16: \"Where you came from\")", () => {
	it("steps back to Sign up through the history, with the prototype's PUSH RIGHT", () => {
		pressBack(LoginPage, { from: "/signup" });
		expect(mocks.backWithMotion).toHaveBeenCalledWith(expect.anything(), PUSH_BACK);
		expect(mocks.back).not.toHaveBeenCalled();
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it("steps back to Forgot password through the history, instantly (the two pages move without motion)", () => {
		pressBack(LoginPage, { from: "/forgot-password" });
		expect(mocks.back).toHaveBeenCalledTimes(1);
		expect(mocks.backWithMotion).not.toHaveBeenCalled();
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it.each([
		["/signup/", "Sign up opened with a trailing slash"],
		["/SignUp", "Sign up typed in other capitals"],
	])("steps back to Sign up when it was opened as %s (%s), as the router matches it", (from) => {
		pressBack(LoginPage, { from });
		expect(mocks.backWithMotion).toHaveBeenCalledWith(expect.anything(), PUSH_BACK);
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it("steps back to Forgot password opened as /forgot-password/ too", () => {
		pressBack(LoginPage, { from: "/forgot-password/" });
		expect(mocks.back).toHaveBeenCalledTimes(1);
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it("acts once on a double click: the second click is dropped (it would take Forgot password's Back at the same spot)", () => {
		pressBack(LoginPage, { from: "/forgot-password" });
		fireEvent.click(screen.getByRole("button", { name: "Back" }), { detail: 2 });
		expect(mocks.back).toHaveBeenCalledTimes(1);
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it.each([
		["Sign in is the first page (nothing to go back to)", { canGoBack: false }],
		["the person just logged out (no sign-in page before it)", {}],
		["the person came from Set a new password", { from: "/reset-password" }],
		["the person came from Check your email", { from: "/check-email" }],
		["Sign up is recorded but the history has nothing before it", { from: "/signup", canGoBack: false }],
	])("goes out to the landing page when %s, never to Sign up", (_, arrival) => {
		pressBack(LoginPage, arrival);
		expect(mocks.navigate).toHaveBeenCalledTimes(1);
		expect(mocks.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/welcome", replace: true, viewTransition: PUSH_BACK }));
		expect(mocks.back).not.toHaveBeenCalled();
		expect(mocks.backWithMotion).not.toHaveBeenCalled();
	});
});

describe("the other auth screens' Back keeps the prototype's wiring", () => {
	it("Forgot password steps back to Sign in when the person came from it, instantly", () => {
		pressBack(ForgotPage, { from: "/login" });
		expect(mocks.back).toHaveBeenCalledTimes(1);
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it("Forgot password opens Sign in from anywhere else", () => {
		pressBack(ForgotPage, { from: "/check-email" });
		expect(mocks.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/login", replace: true, viewTransition: false }));
		expect(mocks.back).not.toHaveBeenCalled();
	});

	it("Sign up still opens the landing page, also when the person came from Sign in", () => {
		pressBack(SignupPage, { from: "/login" });
		expect(mocks.backWithMotion).not.toHaveBeenCalled();
		expect(mocks.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/welcome", replace: true, viewTransition: PUSH_BACK }));
	});
});

describe("the links into Sign in record where the person came from (what Sign in's Back reads)", () => {
	it.each([
		["Sign up's \"Sign in\"", "/signup", () => SignupPage],
		["Forgot password's \"Remembered it? Sign in\"", "/forgot-password", () => ForgotPage],
	])("%s records %s", (_, path, Page) => {
		mocks.pathname = path;
		const Component = Page();
		render(<Component />);
		const link = screen.getByText("Sign in", { selector: "a span" }).closest("a");
		expect(JSON.parse(link?.getAttribute("data-state") ?? "null")).toEqual({ authPreviousPath: path });
	});
});
