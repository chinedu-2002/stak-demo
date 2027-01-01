import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface MockUser {
	uid: string;
	email: string | null;
	emailVerified: boolean;
	providerData: { providerId: string }[];
	reload: ReturnType<typeof vi.fn>;
	getIdToken: ReturnType<typeof vi.fn>;
	getIdTokenResult: ReturnType<typeof vi.fn>;
}

const mocks = vi.hoisted(() => ({
	auth: {
		user: null as MockUser | null,
		loading: false,
		logout: vi.fn(),
	},
	getProfile: vi.fn(),
	navigate: vi.fn(),
}));

vi.mock("@/context/AuthContext", () => ({ useAuth: () => mocks.auth }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("@/lib/api", () => ({
	getProfile: mocks.getProfile,
	ApiError: class ApiError extends Error {
		constructor(public status: number, statusText: string, public code?: string) {
			super(`API error: ${status} ${statusText}`);
		}
	},
}));
vi.mock("../motion", () => ({ PUSH_FORWARD: { types: ["stak-auth-push-forward"] } }));

import { ApiError } from "@/lib/api";
import { PUSH_FORWARD } from "../motion";
import { usePostAuthRedirect } from "../usePostAuthRedirect";

function makeUser(overrides: Partial<MockUser> = {}): MockUser {
	return {
		uid: "test-user",
		email: "test@example.com",
		emailVerified: true,
		providerData: [{ providerId: "password" }],
		reload: vi.fn().mockResolvedValue(undefined),
		getIdToken: vi.fn().mockResolvedValue("test-token"),
		getIdTokenResult: vi.fn().mockResolvedValue({ claims: { onboardingCompleted: false } }),
		...overrides,
	};
}

function deferred<T>() {
	let resolve!: (value: T) => void;
	let reject!: (reason: unknown) => void;
	const promise = new Promise<T>((resolvePromise, rejectPromise) => {
		resolve = resolvePromise;
		reject = rejectPromise;
	});
	return { promise, resolve, reject };
}

beforeEach(() => {
	vi.clearAllMocks();
	mocks.auth.user = makeUser();
	mocks.auth.loading = false;
	mocks.auth.logout.mockResolvedValue(undefined);
	mocks.navigate.mockResolvedValue(undefined);
	mocks.getProfile.mockReset().mockResolvedValue({ onboardingCompleted: false });
});

afterEach(() => {
	cleanup();
	vi.useRealTimers();
});

describe("usePostAuthRedirect", () => {
	it("bounds a stalled profile request and leaves the session retryable", async () => {
		vi.useFakeTimers();
		mocks.getProfile.mockImplementation(({ signal }: { signal: AbortSignal }) => new Promise((_resolve, reject) => {
			signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")), { once: true });
		}));
		const { result } = renderHook(() => usePostAuthRedirect());
		await act(async () => { await Promise.resolve(); });
		expect(mocks.getProfile).toHaveBeenCalledOnce();
		await act(async () => { await vi.advanceTimersByTimeAsync(15_000); });
		expect(result.current.error).toMatch(/try again/i);
		expect(result.current.pending).toBe(false);
		expect(mocks.auth.logout).not.toHaveBeenCalled();
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it.each([
		[false, "/onboarding"],
		[true, "/home"],
	] as const)("continues using the refreshed onboarding claim (%s)", async (completed, destination) => {
		const user = makeUser({
			getIdTokenResult: vi.fn().mockResolvedValue({ claims: { onboardingCompleted: completed } }),
		});
		mocks.auth.user = user;
		// The backend can return an older value while repairing the token claim.
		mocks.getProfile.mockResolvedValue({ onboardingCompleted: !completed });
		renderHook(() => usePostAuthRedirect());

		await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({
			to: destination,
			replace: true,
			viewTransition: PUSH_FORWARD,
		}));
		expect(user.reload).toHaveBeenCalledOnce();
		expect(user.getIdToken).toHaveBeenNthCalledWith(1, true);
		expect(user.getIdToken).toHaveBeenNthCalledWith(2, true);
		expect(mocks.getProfile).toHaveBeenCalledWith({ signal: expect.any(AbortSignal) });
		expect(mocks.auth.logout).not.toHaveBeenCalled();
	});

	it("waits until the auth session finishes loading", async () => {
		mocks.auth.loading = true;
		const { rerender } = renderHook(() => usePostAuthRedirect());
		expect(mocks.auth.user?.reload).not.toHaveBeenCalled();
		expect(mocks.getProfile).not.toHaveBeenCalled();

		mocks.auth.loading = false;
		rerender();
		await waitFor(() => expect(mocks.navigate).toHaveBeenCalledOnce());
	});

	it("does nothing while signed out", () => {
		mocks.auth.user = null;
		const { result } = renderHook(() => usePostAuthRedirect());
		expect(mocks.getProfile).not.toHaveBeenCalled();
		expect(mocks.navigate).not.toHaveBeenCalled();
		expect(result.current.error).toBeNull();
		expect(result.current.pending).toBe(false);
	});

	it.each([
		new Error("Failed to fetch"),
		new ApiError(500, "Internal Server Error"),
	])("keeps the session and allows a retry when the profile is unavailable: %s", async (error) => {
		mocks.getProfile.mockRejectedValueOnce(error);
		const { result } = renderHook(() => usePostAuthRedirect());

		await waitFor(() => expect(result.current.error).toEqual(expect.any(String)));
		expect(result.current.error?.length).toBeGreaterThan(0);
		expect(result.current.pending).toBe(false);
		expect(mocks.auth.logout).not.toHaveBeenCalled();
		expect(mocks.navigate).not.toHaveBeenCalled();

		act(() => result.current.retry());
		await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({
			to: "/onboarding",
			replace: true,
			viewTransition: PUSH_FORWARD,
		}));
		expect(mocks.getProfile).toHaveBeenCalledTimes(2);
		expect(result.current.error).toBeNull();
		expect(mocks.auth.logout).not.toHaveBeenCalled();
	});

	it("sends an unverified email account to verification before requesting its profile", async () => {
		mocks.auth.user = makeUser({ emailVerified: false });
		renderHook(() => usePostAuthRedirect());

		await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({
			to: "/check-email",
			search: { purpose: "verify", email: "test@example.com" },
			replace: true,
			viewTransition: PUSH_FORWARD,
		}));
		expect(mocks.getProfile).not.toHaveBeenCalled();
		expect(mocks.auth.logout).not.toHaveBeenCalled();
	});

	it("uses the refreshed verification state", async () => {
		const user = makeUser({ emailVerified: false });
		user.reload.mockImplementation(async () => { user.emailVerified = true; });
		mocks.auth.user = user;
		renderHook(() => usePostAuthRedirect());

		await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith(expect.objectContaining({ to: "/onboarding" })));
		expect(mocks.getProfile).toHaveBeenCalledOnce();
	});

	it("handles the backend verification response without signing the user out", async () => {
		mocks.getProfile.mockRejectedValue(new ApiError(403, "Forbidden", "email_not_verified"));
		renderHook(() => usePostAuthRedirect());

		await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith(expect.objectContaining({
			to: "/check-email",
			search: { purpose: "verify", email: "test@example.com" },
			replace: true,
		})));
		expect(mocks.auth.logout).not.toHaveBeenCalled();
	});

	it.each(["auth/user-token-expired", "auth/invalid-user-token"])("signs out a genuinely invalid Firebase session: %s", async (code) => {
		mocks.auth.user?.getIdToken.mockRejectedValue(Object.assign(new Error("Invalid session"), { code }));
		renderHook(() => usePostAuthRedirect());

		await waitFor(() => expect(mocks.auth.logout).toHaveBeenCalledOnce());
		expect(mocks.getProfile).not.toHaveBeenCalled();
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it("signs out when the API rejects the authenticated token", async () => {
		mocks.getProfile.mockRejectedValue(new ApiError(401, "Unauthorized"));
		renderHook(() => usePostAuthRedirect());

		await waitFor(() => expect(mocks.auth.logout).toHaveBeenCalledOnce());
		expect(mocks.navigate).not.toHaveBeenCalled();
	});

	it.each(["resolve", "reject"] as const)("ignores a profile request that settles after unmount (%s)", async (settlement) => {
		const request = deferred<{ onboardingCompleted: boolean }>();
		mocks.getProfile.mockReturnValue(request.promise);
		const { result, unmount } = renderHook(() => usePostAuthRedirect());
		await waitFor(() => expect(mocks.getProfile).toHaveBeenCalledOnce());
		expect(result.current.pending).toBe(true);
		const signal = mocks.getProfile.mock.calls[0][0].signal as AbortSignal;

		unmount();
		expect(signal.aborted).toBe(true);
		await act(async () => {
			if (settlement === "resolve") request.resolve({ onboardingCompleted: true });
			else request.reject(new ApiError(401, "Unauthorized"));
		});
		expect(mocks.navigate).not.toHaveBeenCalled();
		expect(mocks.auth.logout).not.toHaveBeenCalled();
	});

	it("does not let an expired request sign out a replacement session", async () => {
		const request = deferred<{ onboardingCompleted: boolean }>();
		mocks.getProfile.mockReturnValueOnce(request.promise);
		const { rerender } = renderHook(() => usePostAuthRedirect());
		await waitFor(() => expect(mocks.getProfile).toHaveBeenCalledOnce());
		const signal = mocks.getProfile.mock.calls[0][0].signal as AbortSignal;

		mocks.auth.user = makeUser({ uid: "replacement-user" });
		rerender();
		await waitFor(() => expect(mocks.navigate).toHaveBeenCalledOnce());
		expect(signal.aborted).toBe(true);
		await act(async () => request.reject(new ApiError(401, "Unauthorized")));
		expect(mocks.auth.logout).not.toHaveBeenCalled();
		expect(mocks.navigate).toHaveBeenCalledTimes(1);
	});
});
