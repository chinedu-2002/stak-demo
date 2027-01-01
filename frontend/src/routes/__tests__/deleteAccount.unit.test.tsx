/**
 * /delete-account (finish brief 4, W2; owner 2026-11-21): Google Play's web link to request account deletion. It names
 * the app, gives the steps, and says what is deleted and what is kept, signed in or not; signed in it deletes the
 * account after the site's dialog confirms it (DELETE /api/me is mocked here), and an unverified address is asked to
 * verify first.
 */
import { act, cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ComponentType, ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

type FakeUser = {
	uid: string;
	email: string;
	emailVerified: boolean;
	providerData: { providerId: string }[];
	reload: ReturnType<typeof vi.fn>;
	getIdToken: ReturnType<typeof vi.fn>;
};

const mocks = vi.hoisted(() => ({
	auth: { user: null as FakeUser | null, loading: false, logout: vi.fn(), sendVerificationEmail: vi.fn() },
	account: null as null | { onboardingCompleted?: boolean },
	firebase: { currentUser: null as unknown },
	deleteMyAccount: vi.fn(),
	toast: { success: vi.fn(), error: vi.fn() },
}));

vi.mock("@tanstack/react-router", () => ({
	createFileRoute: () => (opts: unknown) => opts,
	Link: ({ children, to, search, className }: { children: ReactNode; to: string; search?: { redirect?: string }; className?: string }) => (
		<a href={search?.redirect ? `${to}?redirect=${search.redirect}` : to} className={className}>
			{children}
		</a>
	),
}));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => mocks.auth }));
vi.mock("@/context/AccountContext", () => ({ useAccount: () => ({ account: mocks.account }) }));
vi.mock("@/lib/api", () => ({ deleteMyAccount: mocks.deleteMyAccount, getProfile: vi.fn() }));
vi.mock("@/lib/firebase", () => ({ auth: mocks.firebase }));
vi.mock("@/components/StakLogo", () => ({ StakLogo: () => <span aria-hidden="true" /> }));
vi.mock("sonner", () => ({ toast: mocks.toast }));

function person(over: Partial<FakeUser> = {}): FakeUser {
	return {
		uid: "uid-me",
		email: "emeka@example.com",
		emailVerified: true,
		providerData: [{ providerId: "google.com" }],
		reload: vi.fn().mockResolvedValue(undefined),
		getIdToken: vi.fn().mockResolvedValue("token"),
		...over,
	};
}

function signIn(user: FakeUser | null) {
	mocks.auth.user = user;
	mocks.firebase.currentUser = user;
}

async function renderPage() {
	const mod = (await import("../delete-account")) as unknown as { Route: { component: ComponentType } };
	const Page = mod.Route.component;
	return render(<Page />);
}

const button = (name: string | RegExp) => screen.getByRole("button", { name });

beforeEach(() => {
	vi.clearAllMocks();
	signIn(null);
	mocks.auth.loading = false;
	mocks.account = null;
	mocks.auth.logout.mockImplementation(async () => {
		signIn(null);
	});
	mocks.auth.sendVerificationEmail.mockResolvedValue(undefined);
	localStorage.clear();
});

afterEach(() => cleanup());

describe("the delete-account page", () => {
	it("signed out: names STAK, gives both ways, a Sign in that comes back here, and what is deleted and kept", async () => {
		await renderPage();
		expect(screen.getByRole("heading", { level: 1, name: "Delete your STAK account" })).toBeInTheDocument();
		expect(screen.getByText("You can delete your STAK account at any time, here on the website or in the STAK app.")).toBeInTheDocument();
		expect(screen.getByText("On the website: Sign in, then tap Delete account.")).toBeInTheDocument();
		expect(screen.getByText("In the STAK app: Profile → Delete account")).toBeInTheDocument();
		expect(screen.getByRole("link", { name: "Sign in" }).getAttribute("href")).toBe("/login?redirect=/delete-account");

		const deletedHeading = screen.getByRole("heading", { name: "What’s deleted" });
		// the whole list, in order: the daily Playground questions go with the account (brief 4b D16, the backend's B10)
		expect(
			within(deletedHeading.closest("section") as HTMLElement)
				.getAllByRole("listitem")
				.map((item) => item.textContent),
		).toEqual([
			"Your login",
			"Your profile",
			"Your practice portfolio and trades",
			"Your place on the leaderboard and your league photo",
			"Your daily Playground questions",
		]);
		expect(screen.getByText("On the website and in the STAK app.")).toBeInTheDocument();
		expect(screen.getByRole("heading", { name: "What’s kept" })).toBeInTheDocument();
		expect(
			screen.getByText(
				"A record of your activity in STAK (the cards you swiped, the days you visited and in-app events) is kept in STAK’s database after your account is deleted.",
			),
		).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Delete account" })).toBeNull();
	});

	it("signed in: confirms in the dialog with the apps' sentence, deletes, forgets the account in this browser and signs out", async () => {
		signIn(person());
		localStorage.setItem("daily-swipe-state:uid-me", "{}");
		localStorage.setItem("stak-deck-order:uid-me", "[]");
		localStorage.setItem("last-user-uid", "uid-me");
		localStorage.setItem("stak-theme", "dark");
		// this browser's copy of the account's daily Playground questions (hooks/useDailyContent.ts), the v1 keys too
		for (const key of ["stak:gen:v2:uid-me:2026-11-21:battle", "stak:gen:v2:uid-me:2026-11-20:lesson", "stak:gen:v1:uid-me:2026-06-20:mood"]) {
			localStorage.setItem(key, "[]");
		}
		// another account's questions in this browser: a uid that begins with "uid-me", one that begins with "uid-me:"
		const othersQuestions = ["stak:gen:v2:uid-me2:2026-11-21:battle", "stak:gen:v2:uid-me:x:2026-11-21:battle", "stak:gen:v2:uid-other:2026-11-21:battle"];
		for (const key of othersQuestions) localStorage.setItem(key, "[]");
		mocks.deleteMyAccount.mockResolvedValue(undefined);
		await renderPage();
		expect(screen.getByText("emeka@example.com")).toBeInTheDocument();

		fireEvent.click(button("Delete account"));
		expect(
			await screen.findByText("This deletes your STAK account everywhere: this browser, the STAK app and the leaderboard. It can’t be undone."),
		).toBeInTheDocument();
		expect(mocks.deleteMyAccount).not.toHaveBeenCalled();

		await act(async () => {
			fireEvent.click(button("Delete my account"));
		});
		expect(mocks.deleteMyAccount).toHaveBeenCalledTimes(1);
		expect(mocks.auth.logout).toHaveBeenCalledTimes(1);
		expect(await screen.findByText("Your STAK account was deleted.")).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Delete account" })).toBeNull();
		// what is kept is still said after the delete
		expect(screen.getByRole("heading", { name: "What’s kept" })).toBeInTheDocument();
		expect(localStorage.getItem("daily-swipe-state:uid-me")).toBeNull();
		expect(localStorage.getItem("stak-deck-order:uid-me")).toBeNull();
		expect(localStorage.getItem("last-user-uid")).toBeNull();
		expect(localStorage.getItem("stak-theme")).toBe("dark");
		// the daily Playground questions are on the What's deleted list (brief 4b D16): this browser's copy goes, exactly
		// this account's
		const stored = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).filter((key): key is string => key !== null);
		expect(stored.filter((key) => key.startsWith("stak:gen:")).sort()).toEqual([...othersQuestions].sort());
	});

	it("keeps the account and says so, in the apps' words, when the delete did not go through", async () => {
		signIn(person());
		await renderPage();
		fireEvent.click(button("Delete account"));

		mocks.deleteMyAccount.mockRejectedValueOnce({ status: 500, code: "internal" });
		await act(async () => {
			fireEvent.click(await screen.findByRole("button", { name: "Delete my account" }));
		});
		expect(await screen.findByRole("alert")).toHaveTextContent("Something went wrong. Your account wasn’t deleted.");

		mocks.deleteMyAccount.mockRejectedValueOnce(new TypeError("Failed to fetch"));
		await act(async () => {
			fireEvent.click(button("Delete my account"));
		});
		await waitFor(() => expect(screen.getByRole("alert")).toHaveTextContent("Couldn’t reach STAK. Your account wasn’t deleted."));
		expect(mocks.auth.logout).not.toHaveBeenCalled();
		expect(screen.queryByText("Your STAK account was deleted.")).toBeNull();
	});

	it("treats the server's account_deleted as the delete done", async () => {
		signIn(person());
		mocks.deleteMyAccount.mockRejectedValue({ status: 401, code: "account_deleted" });
		await renderPage();
		fireEvent.click(button("Delete account"));
		await act(async () => {
			fireEvent.click(await screen.findByRole("button", { name: "Delete my account" }));
		});
		expect(await screen.findByText("Your STAK account was deleted.")).toBeInTheDocument();
		expect(mocks.auth.logout).toHaveBeenCalledTimes(1);
	});

	it("asks an unverified address to verify first, then delete here, with the site's resend and no promise of automatic removal (D14)", async () => {
		// whatever the account's onboarding, nothing is promised: the server's cleanup is an in-process cron that runs only
		// while an instance is up, and it never removes an unverified account that finished onboarding (brief 4b D14)
		for (const account of [null, { onboardingCompleted: false }, { onboardingCompleted: true }]) {
			cleanup();
			mocks.account = account;
			signIn(person({ emailVerified: false, providerData: [{ providerId: "password" }] }));
			// the arrival re-check (reload) settles inside act
			await act(async () => {
				await renderPage();
			});
			const heading = await screen.findByRole("heading", { name: "Verify your email first" });
			// the box says only this: verify the address (with the resend), then come back here to delete
			expect(heading.closest("section")?.textContent).toBe(
				"Verify your email first" +
					"emeka@example.com isn’t verified yet. Open the link in your verification email, then come back here to delete your account." +
					"Resend verification email",
			);
			expect(screen.queryByText(/automatic|removed/i)).toBeNull();
			expect(screen.queryByRole("button", { name: "Delete account" })).toBeNull();
		}

		// the address is read again on arrival
		const user = mocks.firebase.currentUser as FakeUser;
		await waitFor(() => expect(user.reload).toHaveBeenCalled());

		await act(async () => {
			fireEvent.click(button("Resend verification email"));
		});
		expect(mocks.auth.sendVerificationEmail).toHaveBeenCalledTimes(1);
		expect(mocks.toast.success).toHaveBeenCalledWith("Verification email resent!");
		expect(button(/Resend in \d+s/)).toBeDisabled();
	});

	it("offers the delete once the reload finds the address verified", async () => {
		const user = person({ emailVerified: false, providerData: [{ providerId: "password" }] });
		user.reload.mockImplementation(async () => {
			user.emailVerified = true;
		});
		signIn(user);
		await renderPage();
		expect(await screen.findByRole("button", { name: "Delete account" })).toBeInTheDocument();
		expect(screen.queryByRole("heading", { name: "Verify your email first" })).toBeNull();
		expect(user.getIdToken).toHaveBeenCalledWith(true);
	});

	it("switches to verify first when the server refuses an unverified address", async () => {
		const user = person({ providerData: [{ providerId: "password" }] });
		// the server's answer stands: Firebase still says unverified when read again
		user.reload.mockImplementation(async () => {
			user.emailVerified = false;
		});
		signIn(user);
		mocks.deleteMyAccount.mockRejectedValue({ status: 403, code: "email_not_verified" });
		await renderPage();
		fireEvent.click(button("Delete account"));
		await act(async () => {
			fireEvent.click(await screen.findByRole("button", { name: "Delete my account" }));
		});
		expect(await screen.findByRole("heading", { name: "Verify your email first" })).toBeInTheDocument();
		expect(screen.queryByRole("button", { name: "Delete account" })).toBeNull();
		expect(mocks.auth.logout).not.toHaveBeenCalled();
	});
});

describe("Sign in from the delete-account page", () => {
	it("comes back to it, and follows no other address", async () => {
		const mod = (await import("../login")) as unknown as { Route: { validateSearch: (s: Record<string, unknown>) => unknown } };
		expect(mod.Route.validateSearch({ redirect: "/delete-account" })).toEqual({ redirect: "/delete-account" });
		expect(mod.Route.validateSearch({ redirect: "https://example.com/phish" })).toEqual({});
		expect(mod.Route.validateSearch({ redirect: "/profile" })).toEqual({});
		expect(mod.Route.validateSearch({})).toEqual({});
	});
});
