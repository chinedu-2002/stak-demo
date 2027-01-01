import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("../firebase", () => ({
	auth: { currentUser: null as null | { getIdToken: (forceRefresh?: boolean) => Promise<string> } },
}));

function answer(status: number, body: unknown, statusText = "") {
	return {
		ok: status >= 200 && status < 300,
		status,
		statusText,
		json: async () => body,
	};
}

async function signIn(getIdToken = vi.fn().mockResolvedValue("token-1")) {
	const { auth } = await import("../firebase");
	(auth as { currentUser: unknown }).currentUser = { getIdToken };
	return getIdToken;
}

describe("league api client", () => {
	beforeEach(() => {
		vi.restoreAllMocks();
		vi.unstubAllGlobals();
	});

	it("asks for a board period with its top and around window, signed in", async () => {
		await signIn();
		const fetchMock = vi.fn().mockResolvedValue(answer(200, { period: "allTime" }));
		vi.stubGlobal("fetch", fetchMock);

		const api = await import("../api");
		await api.getLeagueLeaderboard("allTime", 10, 2);

		const [url, options] = fetchMock.mock.calls[0];
		expect(url).toMatch(/\/api\/league\/leaderboard\?period=allTime&top=10&around=2$/);
		expect(options.headers.Authorization).toBe("Bearer token-1");
	});

	it("reads the player's practice account from /api/league/me", async () => {
		await signIn();
		const fetchMock = vi.fn().mockResolvedValue(answer(200, { joined: false }));
		vi.stubGlobal("fetch", fetchMock);

		const api = await import("../api");
		await expect(api.getLeagueMe()).resolves.toEqual({ joined: false });
		expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/league\/me$/);
	});

	it("pages the trade history with limit and cursor", async () => {
		await signIn();
		const fetchMock = vi.fn().mockResolvedValue(answer(200, { trades: [], nextCursor: null }));
		vi.stubGlobal("fetch", fetchMock);

		const api = await import("../api");
		await api.getLeagueTrades(20, "b3JkZXItMQ");
		expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/league\/me\/trades\?limit=20&cursor=b3JkZXItMQ$/);
	});

	it("posts an order as JSON with its clientOrderId and no price", async () => {
		await signIn();
		const fetchMock = vi.fn().mockResolvedValue(answer(200, { replayed: false }));
		vi.stubGlobal("fetch", fetchMock);

		const api = await import("../api");
		await api.placeLeagueOrder({ clientOrderId: "order-0001", side: "sell", symbol: "NVDA", portion: 1 });

		const [url, options] = fetchMock.mock.calls[0];
		expect(url).toMatch(/\/api\/league\/orders$/);
		expect(options.method).toBe("POST");
		expect(JSON.parse(options.body)).toEqual({ clientOrderId: "order-0001", side: "sell", symbol: "NVDA", portion: 1 });
	});

	it("turns a league error body into a LeagueApiError with its code and extras", async () => {
		await signIn();
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue(answer(409, {
			error: "Practice trades fill in the regular US session only",
			code: "market_closed",
			session: "closed",
			nextOpen: "2026-11-16T14:30:00.000Z",
		}, "Conflict")));

		const api = await import("../api");
		const error = await api.placeLeagueOrder({ clientOrderId: "order-0002", side: "buy", symbol: "NVDA", amount: 25 }).catch((e: unknown) => e);

		expect(error).toBeInstanceOf(api.LeagueApiError);
		expect(error).toMatchObject({ status: 409, code: "market_closed", message: "API error: 409 Conflict (market_closed)" });
		expect((error as InstanceType<typeof api.LeagueApiError>).body?.nextOpen).toBe("2026-11-16T14:30:00.000Z");
	});

	it("keeps the status when an error body is not JSON", async () => {
		await signIn();
		vi.stubGlobal("fetch", vi.fn().mockResolvedValue({
			ok: false,
			status: 502,
			statusText: "Bad Gateway",
			json: async () => {
				throw new SyntaxError("Unexpected token <");
			},
		}));

		const api = await import("../api");
		await expect(api.getLeagueMe()).rejects.toMatchObject({ status: 502, code: null });
	});

	it("refreshes an expired token once and sends the same request again", async () => {
		const getIdToken = await signIn(vi.fn().mockResolvedValueOnce("expired").mockResolvedValue("fresh"));
		const fetchMock = vi.fn()
			.mockResolvedValueOnce(answer(401, { error: "Invalid or expired token" }, "Unauthorized"))
			.mockResolvedValueOnce(answer(200, { replayed: true }));
		vi.stubGlobal("fetch", fetchMock);

		const api = await import("../api");
		const order = { clientOrderId: "order-0003", side: "buy" as const, symbol: "NVDA", amount: 25 };
		await expect(api.placeLeagueOrder(order)).resolves.toEqual({ replayed: true });

		expect(getIdToken).toHaveBeenCalledWith(true);
		expect(fetchMock).toHaveBeenCalledTimes(2);
		expect(fetchMock.mock.calls[1][1].headers.Authorization).toBe("Bearer fresh");
		expect(fetchMock.mock.calls[1][1].body).toBe(fetchMock.mock.calls[0][1].body);
	});

	it("stops after one resend when the token is still refused", async () => {
		await signIn();
		const fetchMock = vi.fn().mockResolvedValue(answer(401, { error: "Invalid or expired token" }, "Unauthorized"));
		vi.stubGlobal("fetch", fetchMock);

		const api = await import("../api");
		await expect(api.getLeagueMe()).rejects.toMatchObject({ status: 401 });
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it("makes order ids the server accepts, fresh every time", async () => {
		const api = await import("../api");
		const id = api.newClientOrderId();
		expect(id).toMatch(/^[A-Za-z0-9_-]{8,64}$/);
		expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
		expect(api.newClientOrderId()).not.toBe(id);
	});

	it("still makes UUID v4 order ids where randomUUID is unavailable (plain http)", async () => {
		vi.stubGlobal("crypto", {
			getRandomValues: (bytes: Uint8Array) => {
				bytes.forEach((_, i) => {
					bytes[i] = (i * 37 + 11) % 256;
				});
				return bytes;
			},
		});
		const api = await import("../api");
		expect(api.newClientOrderId()).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
	});
});
