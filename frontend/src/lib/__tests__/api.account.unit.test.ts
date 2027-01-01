/**
 * The account calls of the website (finish brief 4): DELETE /api/me for the /delete-account page (W2), the sign-out on
 * a deleted account's 401 `account_deleted` (W2 with the backend's B9), and the league photo upload and clear (W3).
 * The network is mocked: nothing here reaches a server.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";

type FakeUser = { uid: string; emailVerified: boolean; getIdToken: (force?: boolean) => Promise<string> };

vi.mock("../firebase", () => ({
	auth: { currentUser: null as null | FakeUser, signOut: vi.fn(async () => undefined) },
}));

function answer(status: number, body?: unknown, statusText = "") {
	return {
		ok: status >= 200 && status < 300,
		status,
		statusText,
		json: vi.fn(async () => {
			if (body === undefined) throw new SyntaxError("Unexpected end of JSON input");
			return body;
		}),
	};
}

async function signIn(user: Partial<FakeUser> = {}) {
	const { auth } = await import("../firebase");
	const current: FakeUser = { uid: "uid-1", emailVerified: true, getIdToken: vi.fn().mockResolvedValue("token-1"), ...user };
	(auth as { currentUser: unknown }).currentUser = current;
	return current;
}

async function signOutSpy() {
	const { auth } = await import("../firebase");
	return (auth as unknown as { signOut: ReturnType<typeof vi.fn> }).signOut;
}

beforeEach(async () => {
	vi.unstubAllGlobals();
	(await signOutSpy()).mockClear();
});

describe("DELETE /api/me (the website's delete page, design 9.10)", () => {
	it("sends DELETE /api/me with the account's token and takes the 204 without reading a body", async () => {
		await signIn();
		const done = answer(204);
		const fetchMock = vi.fn().mockResolvedValue(done);
		vi.stubGlobal("fetch", fetchMock);

		const api = await import("../api");
		await expect(api.deleteMyAccount()).resolves.toBeUndefined();

		const [url, options] = fetchMock.mock.calls[0];
		expect(url).toMatch(/\/api\/me$/);
		expect(options.method).toBe("DELETE");
		expect(options.headers.Authorization).toBe("Bearer token-1");
		expect(done.json).not.toHaveBeenCalled();
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("treats any 2xx as success (decision O9)", async () => {
		await signIn();
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(200, { deleted: true })));
		const api = await import("../api");
		await expect(api.deleteMyAccount()).resolves.toBeUndefined();
	});

	it("fails with the API's code and does not send again after a 500", async () => {
		await signIn();
		const fetchMock = vi.fn().mockResolvedValue(answer(500, { error: "Failed to delete account", code: "internal" }, "Internal Server Error"));
		vi.stubGlobal("fetch", fetchMock);
		const api = await import("../api");
		await expect(api.deleteMyAccount()).rejects.toMatchObject({ status: 500, code: "internal" });
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("fails with what fetch threw when there is no answer at all", async () => {
		await signIn();
		vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("Failed to fetch")));
		const api = await import("../api");
		const error = await api.deleteMyAccount().catch((e: unknown) => e);
		expect(error).toBeInstanceOf(TypeError);
		expect((error as { status?: unknown }).status).toBeUndefined();
	});

	it("refreshes an expired token once and sends the same request again", async () => {
		const user = await signIn({ getIdToken: vi.fn().mockResolvedValueOnce("expired").mockResolvedValue("fresh") });
		const fetchMock = vi.fn()
			.mockResolvedValueOnce(answer(401, { error: "Invalid or expired token" }, "Unauthorized"))
			.mockResolvedValueOnce(answer(204));
		vi.stubGlobal("fetch", fetchMock);
		const api = await import("../api");
		await expect(api.deleteMyAccount()).resolves.toBeUndefined();
		expect(user.getIdToken).toHaveBeenLastCalledWith(true);
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer fresh");
		expect(fetchMock.mock.calls[1][1].method).toBe("DELETE");
	});

	it("stops after one resend when the token is still refused", async () => {
		await signIn();
		const fetchMock = vi.fn().mockResolvedValue(answer(401, { error: "Invalid or expired token" }, "Unauthorized"));
		vi.stubGlobal("fetch", fetchMock);
		const api = await import("../api");
		await expect(api.deleteMyAccount()).rejects.toMatchObject({ status: 401 });
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it("never sends the resend for another account: a sign-in elsewhere during the refresh keeps the first answer", async () => {
		const { auth } = await import("../firebase");
		await signIn({
			getIdToken: vi.fn(async (force?: boolean) => {
				// another tab signed in to another account while this refresh was on its way
				if (force) (auth as { currentUser: unknown }).currentUser = { uid: "uid-2", emailVerified: true, getIdToken: vi.fn().mockResolvedValue("token-2") };
				return force ? "fresh" : "token-1";
			}),
		});
		const fetchMock = vi.fn().mockResolvedValue(answer(401, { error: "Invalid or expired token" }, "Unauthorized"));
		vi.stubGlobal("fetch", fetchMock);
		const api = await import("../api");
		await expect(api.deleteMyAccount()).rejects.toMatchObject({ status: 401 });
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("retries a stale email_not_verified once for an address this browser knows is verified, and not otherwise", async () => {
		await signIn({ emailVerified: true });
		let fetchMock = vi.fn()
			.mockResolvedValueOnce(answer(403, { error: "Email not verified", code: "email_not_verified" }, "Forbidden"))
			.mockResolvedValueOnce(answer(204));
		vi.stubGlobal("fetch", fetchMock);
		const api = await import("../api");
		await expect(api.deleteMyAccount()).resolves.toBeUndefined();
		expect(fetchMock).toHaveBeenCalledTimes(2);

		await signIn({ emailVerified: false });
		fetchMock = vi.fn().mockResolvedValue(answer(403, { error: "Email not verified", code: "email_not_verified" }, "Forbidden"));
		vi.stubGlobal("fetch", fetchMock);
		await expect(api.deleteMyAccount()).rejects.toMatchObject({ status: 403, code: "email_not_verified" });
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("does not resend when the server says the account is already deleted", async () => {
		await signIn();
		const fetchMock = vi.fn().mockResolvedValue(answer(401, { error: "Account deleted", code: "account_deleted" }, "Unauthorized"));
		vi.stubGlobal("fetch", fetchMock);
		const api = await import("../api");
		await expect(api.deleteMyAccount()).rejects.toMatchObject({ status: 401, code: "account_deleted" });
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("decides the single retry the apps' way (deleteRetriesOnce)", async () => {
		const { deleteRetriesOnce } = await import("../api");
		expect(deleteRetriesOnce(401, null, false, "u", "u")).toBe(true);
		expect(deleteRetriesOnce(401, "account_deleted", true, "u", "u")).toBe(false);
		expect(deleteRetriesOnce(403, "email_not_verified", true, "u", "u")).toBe(true);
		expect(deleteRetriesOnce(403, "email_not_verified", false, "u", "u")).toBe(false);
		expect(deleteRetriesOnce(403, "forbidden", true, "u", "u")).toBe(false);
		expect(deleteRetriesOnce(500, "internal", true, "u", "u")).toBe(false);
		// only while the session is still the first send's account
		expect(deleteRetriesOnce(401, null, true, "u", "v")).toBe(false);
		expect(deleteRetriesOnce(401, null, true, "u", null)).toBe(false);
		expect(deleteRetriesOnce(401, null, true, null, null)).toBe(false);
	});
});

describe("a deleted account's 401 account_deleted signs this browser out (B9)", () => {
	it("on the shared API client: signs out, and an ordinary 401 or a 500 does not", async () => {
		await signIn();
		const signOut = await signOutSpy();
		const api = await import("../api");

		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(401, { error: "Account deleted", code: "account_deleted" }, "Unauthorized")));
		await expect(api.getProfile()).rejects.toThrow("API error: 401 Unauthorized");
		expect(signOut).toHaveBeenCalledTimes(1);

		signOut.mockClear();
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(401, { error: "Invalid or expired token" }, "Unauthorized")));
		await expect(api.getProfile()).rejects.toThrow("API error: 401 Unauthorized");
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, status: 500, statusText: "Internal Server Error" }));
		await expect(api.getProfile()).rejects.toThrow("API error: 500 Internal Server Error");
		expect(signOut).not.toHaveBeenCalled();
	});

	it("forgets the deleted account's copies in this browser, and only that account's", async () => {
		await signIn({ uid: "uid-gone" });
		const api = await import("../api");
		const mine = ["daily-swipe-state:uid-gone", "stak-deck-order:uid-gone", "stak:gen:v2:uid-gone:2026-11-21:quiz"];
		const others = ["daily-swipe-state:uid-other", "stak-deck-order:uid-other", "stak:gen:v2:uid-other:2026-11-21:quiz"];
		localStorage.clear();
		for (const key of [...mine, ...others]) localStorage.setItem(key, "x");
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(401, { error: "Account deleted", code: "account_deleted" }, "Unauthorized")));
		await expect(api.getProfile()).rejects.toThrow("API error: 401 Unauthorized");
		const left = Array.from({ length: localStorage.length }, (_, i) => localStorage.key(i)).sort();
		expect(left).toEqual([...others].sort());
		localStorage.clear();
	});

	it("on the league client: signs out without refreshing or resending", async () => {
		const user = await signIn();
		const signOut = await signOutSpy();
		const fetchMock = vi.fn().mockResolvedValue(answer(401, { error: "Account deleted", code: "account_deleted" }, "Unauthorized"));
		vi.stubGlobal("fetch", fetchMock);
		const api = await import("../api");
		await expect(api.getLeagueMe()).rejects.toMatchObject({ status: 401, code: "account_deleted" });
		expect(signOut).toHaveBeenCalledTimes(1);
		expect(fetchMock).toHaveBeenCalledTimes(1);
		expect(user.getIdToken).not.toHaveBeenCalledWith(true);
	});
});

describe("the league photo calls (design 9.7)", () => {
	it("uploads the photo as JSON to PUT /api/league/me/photo and reads its URL", async () => {
		await signIn();
		const fetchMock = vi.fn().mockResolvedValue(answer(200, { photoURL: "https://api.example.com/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD" }));
		vi.stubGlobal("fetch", fetchMock);
		const api = await import("../api");
		await expect(api.uploadLeaguePhoto({ contentType: "image/jpeg", data: "/9j/2w==" })).resolves.toEqual({
			photoURL: "https://api.example.com/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD",
		});
		const [url, options] = fetchMock.mock.calls[0];
		expect(url).toMatch(/\/api\/league\/me\/photo$/);
		expect(options.method).toBe("PUT");
		expect(JSON.parse(options.body)).toEqual({ contentType: "image/jpeg", data: "/9j/2w==" });
	});

	it("clears it with DELETE /api/league/me/photo", async () => {
		await signIn();
		const fetchMock = vi.fn().mockResolvedValue(answer(200, { photoURL: null }));
		vi.stubGlobal("fetch", fetchMock);
		const api = await import("../api");
		await expect(api.clearLeaguePhoto()).resolves.toEqual({ photoURL: null });
		expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/league\/me\/photo$/);
		expect(fetchMock.mock.calls[0][1].method).toBe("DELETE");
	});

	it("keeps the API's refusal: 429 photo_limit", async () => {
		await signIn();
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(429, { error: "Too many photo changes this hour", code: "photo_limit" }, "Too Many Requests")));
		const api = await import("../api");
		await expect(api.uploadLeaguePhoto({ contentType: "image/jpeg", data: "/9j/" })).rejects.toMatchObject({ status: 429, code: "photo_limit" });
	});
});
