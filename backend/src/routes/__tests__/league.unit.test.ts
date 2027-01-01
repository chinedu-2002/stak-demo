import express from "express";
import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAuth, FakeFirestore, REAL_ICC_JPEG, REAL_THUMBNAIL_JPEG, makeJpeg, makePng, makeScanlessJpeg } from "../../services/__tests__/leagueFakes.js";

// Firestore and Auth are in-memory fakes, the quote service and auth are mocked: no
// network, no real accounts. The clock is pinned to Monday 2026-11-16 14:45 ET.
const h = vi.hoisted(() => ({
	db: undefined as unknown as import("../../services/__tests__/leagueFakes.js").FakeFirestore,
	auth: undefined as unknown as import("../../services/__tests__/leagueFakes.js").FakeAuth,
	getQuote: vi.fn(),
	getUsMarketStatus: vi.fn(),
	keys: ["test-key"] as string[],
	refresh: vi.fn(),
}));

vi.mock("../../firebaseAdmin.js", async () => {
	const { lazyProxy } = await import("../../services/__tests__/leagueFakes.js");
	return { adminDb: lazyProxy(() => h.db), adminAuth: lazyProxy(() => h.auth) };
});

vi.mock("../../services/finnhubService.js", () => ({
	getQuote: (...args: unknown[]) => h.getQuote(...args),
	getUsMarketStatus: () => h.getUsMarketStatus(),
	getFinnhubKeys: () => h.keys,
}));

vi.mock("../../authMiddleware.js", () => ({
	authMiddleware: (req: any, _res: any, next: any) => {
		req.user = { uid: req.headers["x-test-uid"] ?? "u1", email: "u1@test.com" };
		next();
	},
}));

vi.mock("../../services/league/snapshot.js", async (importOriginal) => {
	const actual = await importOriginal<typeof import("../../services/league/snapshot.js")>();
	return { ...actual, maybeRefreshBoards: (...args: unknown[]) => h.refresh(...args) };
});

const T = Date.parse("2026-11-16T19:45:00.000Z");
const MIN = 60_000;
const DAY = 86_400_000;
const iso = (ms: number) => new Date(ms).toISOString();

async function buildApp() {
	vi.resetModules();
	const { mountLeague } = await import("../league.js");
	const app = express();
	app.use(express.json({ limit: "1mb" }));
	const pass: express.RequestHandler = (_req, _res, next) => next();
	mountLeague(app, { publicLimiter: pass, authLimiter: pass });
	return app;
}

function prices(book: Record<string, number>, tradeTime = T - 3_000) {
	h.getQuote.mockImplementation(async (symbol: string) => {
		const price = book[symbol];
		if (price === undefined) return null;
		return { symbol, price, change: 1, changePct: 1.5, prevClose: price - 1, tradeTime, fetchedAt: T, source: "finnhub" };
	});
}

function seedAccount(uid: string, over: Record<string, unknown> = {}) {
	h.db.put(`leagueAccounts/${uid}`, {
		uid,
		publicId: "p_u1u1u1u1u1u1",
		startingCashCents: 1_000_000,
		cashCents: 1_000_000,
		positions: {},
		tradeCount: 1,
		firstTradeAt: T - 10 * DAY,
		lastTradeAt: T - DAY,
		closes: {},
		realized: [],
		hidden: false,
		version: 1,
		createdAt: T - 11 * DAY,
		...over,
	});
}

const position = (shares: number, costBasisCents: number, firstBoughtAt: number, lastTradeAt: number, spyAtFirstBuy: number | null, lastFillPrice: number) =>
	({ shares, costBasisCents, firstBoughtAt, lastTradeAt, spyAtFirstBuy, lastFillPrice });

/** n cached rows, rank k returning 10 - k/10 %; u1 at `meAt`. */
function seedBoards(n: number, meAt: number | null, asOfMs = T - 5 * MIN) {
	for (const period of ["week", "allTime"] as const) {
		const rows = Array.from({ length: n }, (_, i) => {
			const rank = i + 1;
			const me = rank === meAt;
			return {
				rank,
				uid: me ? "u1" : `other-${rank}`,
				publicId: me ? "p_u1u1u1u1u1u1" : `p_${String(rank).padStart(12, "0")}`,
				name: me ? "Emeka O." : `Player ${rank}`,
				initial: me ? "E" : "P",
				photo: null,
				returnPct: 10 - rank / 10,
				picks: 3,
				firstTradeAtMs: 1_000,
			};
		});
		h.db.put(`leagueBoards/${period}`, {
			period, kind: "intraday", dayKey: "2026-11-16", asOf: asOfMs, computedAt: asOfMs + 1_000, nextUpdateAt: T + 15 * MIN,
			playerCount: n, pageSize: 500, pages: 1, benchmarkPct: 1.2104, stale: false, version: 7, lastCloseDay: "2026-11-13",
		});
		h.db.put(`leagueBoards/${period}/pages/0`, { version: 7, rows });
	}
}

const tradeDocs = (uid = "u1") => h.db.pathsUnder(`leagueAccounts/${uid}/trades/`);

// The first load of the Firestore SDK (for its Timestamp class) takes seconds; pay it once.
beforeAll(async () => {
	await import("firebase-admin/firestore");
}, 60_000);

beforeEach(() => {
	vi.clearAllMocks();
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(T);
	h.db = new FakeFirestore();
	h.auth = new FakeAuth().add("u1", { displayName: "emeka okafor" });
	h.keys = ["test-key"];
	h.getUsMarketStatus.mockResolvedValue(null);
	prices({ NVDA: 122.1, AAPL: 210, SPY: 600 });
	delete process.env.ADMIN_SECRET;
	delete process.env.PUBLIC_API_BASE_URL;
});

afterEach(() => {
	vi.useRealTimers();
});

// ── POST /api/league/orders ───────────────────────────────────────────────────

describe("POST /api/league/orders", () => {
	const buy = (over: Record<string, unknown> = {}) => ({ clientOrderId: "c2b7a8e4-3f1d-4b6a-9e0c-5d1f2a3b4c5d", side: "buy", symbol: "NVDA", amount: 25, ...over });

	it("fills a buy at the quoted price, opens the position and moves the cash", async () => {
		const app = await buildApp();

		const res = await request(app).post("/api/league/orders").send(buy());

		expect(res.status).toBe(200);
		expect(res.body.replayed).toBe(false);
		expect(res.body.trade).toEqual({
			id: "c2b7a8e4-3f1d-4b6a-9e0c-5d1f2a3b4c5d", side: "buy", symbol: "NVDA", shares: 0.2047502, price: 122.1, amount: 25,
			realizedPnl: null, cashAfter: 9975, closedPosition: false, filledAt: iso(T),
			quote: { source: "finnhub", session: "regular", at: iso(T - 3_000) },
		});
		expect(res.body.position).toMatchObject({ symbol: "NVDA", shares: 0.2047502, costBasis: 25, price: 122.1, value: 25, gain: 0, priceSource: "finnhub" });
		expect(res.body.account).toMatchObject({ cash: 9975, positionsValue: 25, value: 10000, picks: 1, tradeCount: 1, firstTradeAt: iso(T) });
		expect(res.body.account.rank).toEqual({ week: 1, allTime: 1, weekChange: null, allTimeChange: null, provisional: true });
		expect(res.body.market).toEqual({ session: "regular", tradable: true, nextOpen: null });
		expect(h.getQuote).toHaveBeenCalledWith("NVDA", { maxAgeMs: 15_000 });

		const stored = h.db.read("leagueAccounts/u1");
		expect(stored).toMatchObject({ cashCents: 997_500, tradeCount: 1, positions: { NVDA: { shares: 0.2047502, costBasisCents: 2_500, spyAtFirstBuy: 600 } } });
		expect(stored?.publicId).toMatch(/^p_[A-Za-z0-9]{12}$/);
		expect(h.db.read("leagueAccounts/u1/trades/c2b7a8e4-3f1d-4b6a-9e0c-5d1f2a3b4c5d")).toMatchObject({ side: "buy", price: 122.1, amountCents: 2_500 });
		expect(h.db.read("leaguePrices/NVDA")).toMatchObject({ price: 122.1, source: "finnhub" });
	});

	it("replays a retried confirm (same clientOrderId) and never fills twice", async () => {
		const app = await buildApp();
		const first = await request(app).post("/api/league/orders").send(buy());
		prices({ NVDA: 150, SPY: 600 }); // the price moved before the retry

		const again = await request(app).post("/api/league/orders").send(buy());

		expect(again.status).toBe(200);
		expect(again.body.replayed).toBe(true);
		expect(again.body.trade).toEqual(first.body.trade);
		expect(tradeDocs()).toHaveLength(1);
		expect(h.db.read("leagueAccounts/u1")).toMatchObject({ cashCents: 997_500, tradeCount: 1 });
	});

	it("answers 200 for an order that is stored even when the standing after it cannot be read", async () => {
		// "Nothing is written on any error" is what lets a client send its next confirm as a new
		// order, so a fill that is committed must never be answered with an error.
		const app = await buildApp();
		const snapshot = h.db.snapshot.bind(h.db);
		h.db.snapshot = (ref) => {
			if (ref.path.startsWith("leagueBoards/")) throw Object.assign(new Error("14 UNAVAILABLE: the boards cannot be read"), { code: 14 });
			return snapshot(ref);
		};
		const logged = vi.spyOn(console, "error").mockImplementation(() => {});

		const res = await request(app).post("/api/league/orders").send(buy());

		expect(res.status).toBe(200);
		expect(res.body).toMatchObject({
			replayed: false,
			trade: { id: "c2b7a8e4-3f1d-4b6a-9e0c-5d1f2a3b4c5d", side: "buy", symbol: "NVDA", price: 122.1, amount: 25, cashAfter: 9975 },
			position: { symbol: "NVDA", shares: 0.2047502, price: 122.1, value: 25, priceSource: "finnhub" },
			account: {
				cash: 9975, positionsValue: 25, value: 10000, picks: 1, tradeCount: 1,
				rank: { week: null, allTime: null, weekChange: null, allTimeChange: null, provisional: false },
			},
			market: { session: "regular", tradable: true, nextOpen: null },
		});
		expect(tradeDocs()).toHaveLength(1);

		// The same confirm again (the client saw no error, but say it resends): replayed, still one fill,
		// valued at the account's own last fill price while no quote is at hand.
		const again = await request(app).post("/api/league/orders").send(buy());
		expect(again.status).toBe(200);
		expect(again.body).toMatchObject({ replayed: true, trade: res.body.trade, position: { value: 25, priceSource: "last_fill" } });
		expect(tradeDocs()).toHaveLength(1);
		expect(h.db.read("leagueAccounts/u1")).toMatchObject({ cashCents: 997_500, tradeCount: 1 });
		expect(logged).toHaveBeenCalledTimes(2);
		logged.mockRestore();
	});

	it("refuses a buy above the cash with 409 insufficient_cash and writes nothing", async () => {
		seedAccount("u1", { cashCents: 1_000 });
		const app = await buildApp();

		const res = await request(app).post("/api/league/orders").send(buy());

		expect(res.status).toBe(409);
		expect(res.body).toEqual({ error: expect.any(String), code: "insufficient_cash", cash: 10 });
		expect(tradeDocs()).toEqual([]);
		expect(h.db.read("leagueAccounts/u1")).toMatchObject({ cashCents: 1_000, version: 1 });
	});

	it("refuses a sell over the position value (409 insufficient_value) and a sell of a symbol not held (409 not_held)", async () => {
		seedAccount("u1", { cashCents: 990_000, positions: { NVDA: position(1, 10_000, T - 5 * DAY, T - 5 * DAY, 590, 100) } });
		prices({ NVDA: 120, AAPL: 210, SPY: 600 });
		const app = await buildApp();

		const over = await request(app).post("/api/league/orders").send({ clientOrderId: "sell-over-0001", side: "sell", symbol: "NVDA", amount: 130 });
		expect(over.status).toBe(409);
		expect(over.body).toMatchObject({ code: "insufficient_value", positionValue: 120 });

		const notHeld = await request(app).post("/api/league/orders").send({ clientOrderId: "sell-none-0001", side: "sell", symbol: "AAPL", portion: 1 });
		expect(notHeld.status).toBe(409);
		expect(notHeld.body.code).toBe("not_held");

		expect(tradeDocs()).toEqual([]);
		expect(h.db.read("leagueAccounts/u1")).toMatchObject({ cashCents: 990_000, positions: { NVDA: { shares: 1 } } });
	});

	it("sells everything with portion 1: the cash comes back, the realized P&L is booked, the position is gone", async () => {
		seedAccount("u1", { cashCents: 980_000, positions: { NVDA: position(2, 20_000, T - 5 * DAY, T - 5 * DAY, 590, 100) } });
		prices({ NVDA: 125, SPY: 600 });
		const app = await buildApp();

		const res = await request(app).post("/api/league/orders").send({ clientOrderId: "sell-all-00001", side: "sell", symbol: "NVDA", portion: 1 });

		expect(res.status).toBe(200);
		expect(res.body.trade).toMatchObject({ side: "sell", shares: 2, price: 125, amount: 250, realizedPnl: 50, cashAfter: 10_050, closedPosition: true });
		expect(res.body.position).toBeNull();
		expect(res.body.account).toMatchObject({ cash: 10_050, positionsValue: 0, value: 10_050, picks: 0, tradeCount: 2 });
		expect(h.db.read("leagueAccounts/u1")?.positions).toEqual({});
	});

	it("refuses the order with 503 quote_unavailable when there is no live quote, and writes nothing", async () => {
		prices({ SPY: 600 }); // NVDA: no key / provider down
		const app = await buildApp();

		const res = await request(app).post("/api/league/orders").send(buy());

		expect(res.status).toBe(503);
		expect(res.body).toEqual({ error: expect.any(String), code: "quote_unavailable", retryAfterSec: 30 });
		expect(h.db.read("leagueAccounts/u1")).toBeUndefined();
		expect(tradeDocs()).toEqual([]);
	});

	it("does not fill at a quote whose last trade is over 10 minutes old", async () => {
		prices({ NVDA: 122.1, SPY: 600 }, T - 11 * MIN);
		const app = await buildApp();

		const res = await request(app).post("/api/league/orders").send(buy());

		expect(res.status).toBe(503);
		expect(res.body.code).toBe("quote_unavailable");
	});

	it("answers 409 market_closed outside the regular session, with the next open", async () => {
		vi.setSystemTime(Date.parse("2026-11-21T16:00:00.000Z")); // Saturday
		const app = await buildApp();

		const res = await request(app).post("/api/league/orders").send(buy());

		expect(res.status).toBe(409);
		expect(res.body).toEqual({ error: expect.any(String), code: "market_closed", session: "closed", nextOpen: "2026-11-23T14:30:00.000Z" });
		expect(h.getQuote).not.toHaveBeenCalled();
	});

	it("also closes when Finnhub's live status says the session ended early (a half day)", async () => {
		h.getUsMarketStatus.mockResolvedValue({ isOpen: false, session: "post", holiday: "Day after Thanksgiving", fetchedAt: T });
		const app = await buildApp();

		const res = await request(app).post("/api/league/orders").send(buy());

		expect(res.status).toBe(409);
		expect(res.body).toMatchObject({ code: "market_closed", session: "post", nextOpen: "2026-11-17T14:30:00.000Z" });
	});

	it("validates the body before anything else", async () => {
		const app = await buildApp();
		const post = (body: unknown) => request(app).post("/api/league/orders").send(body as object);

		expect((await post(buy({ clientOrderId: undefined }))).body).toMatchObject({ code: "invalid_request", field: "clientOrderId" });
		expect((await post(buy({ symbol: "ZZZZZ" }))).body.code).toBe("invalid_symbol");
		expect((await post(buy({ amount: 0.5 }))).body).toMatchObject({ code: "invalid_amount", min: 1, max: 1_000_000 });
		expect((await post(buy({ side: "sell", portion: 1, amount: 5 }))).body.code).toBe("invalid_portion");
		const bad = await request(app).post("/api/league/orders").set("Content-Type", "application/json").send("{not json");
		expect(bad.status).toBe(400);
		expect(bad.body).toEqual({ error: expect.any(String), code: "invalid_request", field: "body" });
		expect(h.getQuote).not.toHaveBeenCalled();
	});
});

// ── GET /api/league/me ────────────────────────────────────────────────────────

describe("GET /api/league/me", () => {
	it("before the first order: joined false and the pre-trade summary, and nothing is written", async () => {
		const app = await buildApp();

		const res = await request(app).get("/api/league/me");

		expect(res.status).toBe(200);
		expect(res.body).toMatchObject({
			joined: false,
			player: { id: null, displayName: "Emeka O.", initial: "E", photoURL: null },
			account: {
				startingCash: 10000, cash: 10000, positionsValue: 0, value: 10000, allTime: { change: 0, pct: 0 },
				week: { change: 0, pct: 0, baseValue: 10000, baseDay: null },
				rank: { week: null, allTime: null, weekChange: null, allTimeChange: null, provisional: false },
				picks: 0, tradeCount: 0, firstTradeAt: null,
			},
			positions: [],
			realized: [],
			market: { session: "regular", tradable: true, nextOpen: null },
		});
		expect(h.db.read("leagueAccounts/u1")).toBeUndefined();
		expect(h.refresh).toHaveBeenCalledTimes(1); // stale-on-read: no board yet
	});

	it("values positions at live quotes (newest trade first), with the week move, the gap to SPY, sells and ranks", async () => {
		seedAccount("u1", {
			cashCents: 500_000,
			tradeCount: 4,
			positions: {
				NVDA: position(10, 100_000, T - 10 * DAY, T - 2 * DAY, 600, 100),
				AAPL: position(20, 400_000, T - DAY, T - DAY, null, 200),
			},
			realized: [{ tradeId: "sell-0000001", symbol: "SHOP", soldAt: T - 3 * DAY, shares: 1.4, price: 80, amountCents: 11_200, realizedPnlCents: 1_200, closedPosition: true }],
			lastClose: { dayKey: "2026-11-13", rankWeek: 4, rankAllTime: 2 },
		});
		h.db.put("leagueSymbolCloses/2026-11-09", { dayKey: "2026-11-09", prices: { NVDA: 120 }, spy: 605 });
		seedBoards(10, 2);
		prices({ NVDA: 130, AAPL: 210, SPY: 612 });
		const app = await buildApp();

		const res = await request(app).get("/api/league/me");

		expect(res.status).toBe(200);
		expect(res.body.joined).toBe(true);
		expect(res.body.player).toEqual({ id: "p_u1u1u1u1u1u1", displayName: "Emeka O.", initial: "E", photoURL: null });
		expect(res.body.positions.map((p: { symbol: string }) => p.symbol)).toEqual(["AAPL", "NVDA"]);
		expect(res.body.positions[1]).toMatchObject({ symbol: "NVDA", value: 1300, gain: 300, gainPct: 30, weekChange: 100, vsMarketPct: 28, dayChangePct: 1.5 });
		expect(res.body.positions[0]).toMatchObject({ symbol: "AAPL", value: 4200, gain: 200, gainPct: 5, weekChange: 200, vsMarketPct: null });
		expect(res.body.account).toMatchObject({
			cash: 5000, positionsValue: 5500, value: 10500, allTime: { change: 500, pct: 5 },
			week: { change: 500, pct: 5, baseValue: 10000, baseDay: null },
			rank: { week: 2, allTime: 2, weekChange: 2, allTimeChange: 0, provisional: false },
			picks: 2, tradeCount: 4,
		});
		expect(res.body.realized).toEqual([
			{ tradeId: "sell-0000001", symbol: "SHOP", soldAt: iso(T - 3 * DAY), shares: 1.4, price: 80, amount: 112, realizedPnl: 12, closedPosition: true },
		]);
		expect(res.body.asOf).toBe(iso(T));
	});
});

// ── GET /api/league/leaderboard ───────────────────────────────────────────────

describe("GET /api/league/leaderboard", () => {
	it("returns the top rows, the rows around me and my row (#47 of 60, ▲ 12 since the last close)", async () => {
		seedAccount("u1", { cashCents: 1_042_001, tradeCount: 3, lastClose: { dayKey: "2026-11-13", rankWeek: 59, rankAllTime: 50 } });
		seedBoards(60, 47);
		const app = await buildApp();

		const res = await request(app).get("/api/league/leaderboard?period=week&top=5&around=1");

		expect(res.status).toBe(200);
		expect(res.body).toMatchObject({
			period: "week", label: "Trailing 7 days", asOf: iso(T - 5 * MIN), stale: false, playerCount: 60,
			benchmark: { symbol: "SPY", returnPct: 1.2104 },
		});
		expect(res.body.top.map((r: { rank: number }) => r.rank)).toEqual([1, 2, 3, 4, 5]);
		expect(res.body.top[0]).toEqual({ rank: 1, id: "p_000000000001", displayName: "Player 1", initial: "P", photoURL: null, returnPct: 9.9, picks: 3, isMe: false });
		expect(res.body.around.map((r: { rank: number }) => r.rank)).toEqual([46, 48]);
		expect(res.body.me).toEqual({
			rank: 47, id: "p_u1u1u1u1u1u1", displayName: "Emeka O.", initial: "E", photoURL: null, returnPct: 4.2001, picks: 0,
			isMe: true, listed: true, rankChange: 12, provisional: false,
		});
		expect(JSON.stringify(res.body)).not.toContain("other-"); // uids never leave the server
	});

	it("places a caller who traded after the board provisionally among the cached returns", async () => {
		seedAccount("u1", { cashCents: 1_097_500, tradeCount: 3, lastTradeAt: T - MIN }); // +9.75 %, traded after asOf
		seedBoards(60, 47);
		const app = await buildApp();

		const res = await request(app).get("/api/league/leaderboard?top=5&around=1");

		expect(res.body.me).toMatchObject({ rank: 3, returnPct: 9.75, provisional: true, listed: true });
		expect(res.body.top.map((r: { isMe: boolean }) => r.isMe)).toEqual([false, false, true, false, false]);
		expect(res.body.around).toEqual([]);
		expect(res.body.playerCount).toBe(60);
	});

	it("never ranks an account with no trades", async () => {
		seedBoards(60, null);
		const app = await buildApp();

		const res = await request(app).get("/api/league/leaderboard?period=allTime");

		expect(res.body).toMatchObject({ period: "allTime", label: "All time", playerCount: 60, benchmark: { symbol: "SPY", returnPct: null } });
		expect(res.body.me).toMatchObject({ rank: null, id: null, listed: false, provisional: false, returnPct: 0, rankChange: null });
		expect(res.body.around).toEqual([]);
	});

	it("answers an empty board before any snapshot exists, and asks for one", async () => {
		const app = await buildApp();

		const res = await request(app).get("/api/league/leaderboard");

		expect(res.body).toMatchObject({ asOf: null, computedAt: null, nextUpdateAt: null, playerCount: 0, top: [], around: [], stale: false });
		expect(h.refresh).toHaveBeenCalledTimes(1);
	});

	it("passes a stale flag set on the board root to an instance that already cached the board", async () => {
		seedBoards(10, 2);
		seedAccount("u1", { tradeCount: 3 });
		const app = await buildApp();
		expect((await request(app).get("/api/league/leaderboard")).body.stale).toBe(false);

		// Another instance's snapshot found no live price: it flags the root without writing a new version.
		h.db.put("leagueBoards/week", { ...h.db.read("leagueBoards/week"), stale: true });
		vi.setSystemTime(T + 31_000);

		expect((await request(app).get("/api/league/leaderboard")).body.stale).toBe(true);
	});

	it("rejects an unknown period and out-of-range windows", async () => {
		const app = await buildApp();
		expect((await request(app).get("/api/league/leaderboard?period=month")).body.code).toBe("invalid_period");
		expect((await request(app).get("/api/league/leaderboard?top=51")).body).toMatchObject({ code: "invalid_request", field: "top" });
		expect((await request(app).get("/api/league/leaderboard?around=6")).body).toMatchObject({ code: "invalid_request", field: "around" });
	});
});

// ── GET /api/league/me/trades ─────────────────────────────────────────────────

describe("GET /api/league/me/trades", () => {
	it("pages through the caller's fills, newest first", async () => {
		const app = await buildApp();
		for (const [i, id] of ["trade-a-0001", "trade-b-0002", "trade-c-0003"].entries()) {
			vi.setSystemTime(T + i * MIN);
			prices({ NVDA: 100 + i, SPY: 600 }, T + i * MIN - 1_000);
			expect((await request(app).post("/api/league/orders").send({ clientOrderId: id, side: "buy", symbol: "NVDA", amount: 10 })).status).toBe(200);
		}

		const page1 = await request(app).get("/api/league/me/trades?limit=2");
		expect(page1.body.trades.map((t: { id: string }) => t.id)).toEqual(["trade-c-0003", "trade-b-0002"]);
		expect(page1.body.nextCursor).toEqual(expect.any(String));

		const page2 = await request(app).get(`/api/league/me/trades?limit=2&cursor=${encodeURIComponent(page1.body.nextCursor)}`);
		expect(page2.body).toMatchObject({ trades: [{ id: "trade-a-0001", price: 100, amount: 10 }], nextCursor: null });

		expect((await request(app).get("/api/league/me/trades?limit=0")).body).toMatchObject({ code: "invalid_request", field: "limit" });
		expect((await request(app).get("/api/league/me/trades?cursor=bm9wZS1ub3BlLW5vcGU")).body).toMatchObject({ code: "invalid_request", field: "cursor" });
	});
});

// ── Profile and photo ─────────────────────────────────────────────────────────

describe("PUT /api/league/me/profile", () => {
	it("stores the capitalized name in Firebase Auth and users/{uid}, and answers the public form", async () => {
		h.db.put("users/u1", { uid: "u1", displayName: "" });
		const app = await buildApp();

		const res = await request(app).put("/api/league/me/profile").send({ displayName: "  ada   lovelace " });

		expect(res.status).toBe(200);
		expect(res.body).toEqual({ player: { id: null, displayName: "Ada L.", initial: "A", photoURL: null }, name: "Ada Lovelace" });
		expect(h.auth.users.get("u1")?.displayName).toBe("Ada Lovelace");
		expect(h.db.read("users/u1")?.displayName).toBe("Ada Lovelace");
	});

	it("refuses names that break the rules, and an 11th change in a day", async () => {
		const app = await buildApp();
		expect((await request(app).put("/api/league/me/profile").send({ displayName: "me@mail.com" })).body).toMatchObject({ code: "invalid_name", reason: "link" });
		expect((await request(app).put("/api/league/me/profile").send({ displayName: "" })).body).toMatchObject({ code: "invalid_name", reason: "length" });
		expect((await request(app).put("/api/league/me/profile").send({ displayName: 42 })).body).toMatchObject({ code: "invalid_request", field: "displayName" });

		seedAccount("u1", { nameChangesDay: { key: "2026-11-16", count: 10 } });
		const limited = await request(app).put("/api/league/me/profile").send({ displayName: "Ada Lovelace" });
		expect(limited.status).toBe(429);
		expect(limited.body).toMatchObject({ code: "name_change_limit", limit: 10 });
		expect(h.auth.updates).toEqual([]);
	});
});

describe("profile photos", () => {
	it("stores an EXIF-free copy, points Auth at it and serves it publicly with an immutable cache", async () => {
		const app = await buildApp();

		const put = await request(app).put("/api/league/me/photo").send({ contentType: "image/jpeg", data: makeJpeg(256, 256).toString("base64") });

		expect(put.status).toBe(200);
		const url = new URL(put.body.photoURL);
		expect(url.pathname).toMatch(/^\/api\/league\/photos\/ph_[A-Za-z0-9]{20}$/);
		expect(h.auth.users.get("u1")?.photoURL).toContain(url.pathname);

		const img = await request(app).get(url.pathname).buffer(true);
		expect(img.status).toBe(200);
		expect(img.headers["content-type"]).toBe("image/jpeg");
		expect(img.headers["cache-control"]).toBe("public, max-age=31536000, immutable");
		expect(img.headers["x-content-type-options"]).toBe("nosniff");
		expect(Buffer.from(img.body).includes(Buffer.from("GPS-LATITUDE"))).toBe(false);

		// Built per response on the caller's own API base (supertest gives each request its own port).
		const me = await request(app).get("/api/league/me");
		expect(new URL(me.body.player.photoURL).pathname).toBe(url.pathname);

		const cleared = await request(app).delete("/api/league/me/photo");
		expect(cleared.body).toEqual({ photoURL: null });
		expect(h.auth.users.get("u1")?.photoURL).toBeUndefined();
		expect((await request(app).get(url.pathname)).status).toBe(404);
	});

	it("refuses other image types and answers 404 not_found for unknown photo ids", async () => {
		const app = await buildApp();
		expect((await request(app).put("/api/league/me/photo").send({ contentType: "image/gif", data: "R0lGOD" })).body).toMatchObject({ code: "invalid_photo", reason: "type" });
		const missing = await request(app).get("/api/league/photos/ph_AAAAAAAAAAAAAAAAAAAA");
		expect(missing.status).toBe(404);
		expect(missing.body).toEqual({ error: "Not found", code: "not_found" });
	});

	it("stores and serves no thumbnail: a JPEG with a JFIF thumbnail and a JFXX segment is served as its encoder wrote the picture", async () => {
		// The lead's ruling B4 (2026-11-16): a thumbnail can show the picture as it was before a crop, and the photo URL is public.
		const app = await buildApp();

		const put = await request(app).put("/api/league/me/photo").send({ contentType: "image/jpeg", data: REAL_THUMBNAIL_JPEG.upload });

		expect(put.status).toBe(200);
		const img = await request(app).get(new URL(put.body.photoURL).pathname).buffer(true);
		expect(img.status).toBe(200);
		expect(Buffer.from(img.body).toString("base64")).toBe(REAL_THUMBNAIL_JPEG.clean);
		const [stored] = h.db.pathsUnder("leaguePhotos/");
		expect(h.db.read(stored)).toMatchObject({ uid: "u1", contentType: "image/jpeg", width: REAL_THUMBNAIL_JPEG.width, height: REAL_THUMBNAIL_JPEG.height });
	});

	it("refuses a JPEG with no scan (400 invalid_photo, reason decode) and stores nothing", async () => {
		// The lead's ruling B5 (2026-11-16): a frame header alone has a size and no picture.
		const app = await buildApp();
		const before = h.db.pathsUnder("");

		const put = await request(app).put("/api/league/me/photo").send({ contentType: "image/jpeg", data: makeScanlessJpeg(64, 48).toString("base64") });

		expect(put.status).toBe(400);
		expect(put.body).toMatchObject({ code: "invalid_photo", reason: "decode" });
		expect(h.db.pathsUnder("")).toEqual(before);
		expect(h.auth.updates).toEqual([]);
		expect((await request(app).get("/api/league/me")).body.player.photoURL).toBeNull();
	});

	it("stores and serves the colour profile: a phone's photo is served as its encoder wrote it, Display P3 profile and all", async () => {
		// The lead's ruling B8 (finish brief 3b, 2026-11-21): without its profile a wide-colour photo looks duller on the board.
		const app = await buildApp();

		const put = await request(app).put("/api/league/me/photo").send({ contentType: "image/jpeg", data: REAL_ICC_JPEG.upload });

		expect(put.status).toBe(200);
		const img = await request(app).get(new URL(put.body.photoURL).pathname).buffer(true);
		expect(img.status).toBe(200);
		const served = Buffer.from(img.body);
		expect(served.toString("base64")).toBe(REAL_ICC_JPEG.clean);
		expect(served.includes(Buffer.from(REAL_ICC_JPEG.profile, "base64"))).toBe(true);
		expect(served.includes(Buffer.from("PHONE-MAKE-IN-EXIF"))).toBe(false);
	});

	it("refuses a PNG with no IDAT chunk (400 invalid_photo, reason decode) and stores nothing", async () => {
		// The lead's ruling B7 (finish brief 3b, 2026-11-21), the PNG twin of B5: a header alone has a size and no picture.
		const app = await buildApp();
		const before = h.db.pathsUnder("");
		const png = makePng(300, 200); // signature, IHDR, tEXt, IDAT (bytes 59-74), IEND
		expect(png.toString("latin1", 63, 67)).toBe("IDAT");
		const noPicture = Buffer.concat([png.subarray(0, 59), png.subarray(75)]);

		const put = await request(app).put("/api/league/me/photo").send({ contentType: "image/png", data: noPicture.toString("base64") });

		expect(put.status).toBe(400);
		expect(put.body).toMatchObject({ code: "invalid_photo", reason: "decode" });
		expect(h.db.pathsUnder("")).toEqual(before);
		expect(h.auth.updates).toEqual([]);
		expect((await request(app).get("/api/league/me")).body.player.photoURL).toBeNull();
	});
});

// ── No league-only delete: league data goes with the account ──────────────────

describe("deleting a player's league data", () => {
	// buildApp() resets the module registry, so this is the instance the app's routes use.
	const leagueStore = () => import("../../services/league/store.js");

	it("has no league route: DELETE /api/league/me answers 404 not_found and deletes nothing", async () => {
		// Removed by the lead's ruling B1 (2026-11-16): a league-only delete let a player wipe a
		// losing record and start again at $10,000. Only DELETE /api/me (the whole account) deletes it.
		const app = await buildApp();
		await request(app).post("/api/league/orders").send({ clientOrderId: "order-that-stays-1", side: "buy", symbol: "NVDA", amount: 10 });
		await request(app).put("/api/league/me/photo").send({ contentType: "image/png", data: makePng(10, 10).toString("base64") });
		const stored = h.db.pathsUnder("");
		const account = h.db.read("leagueAccounts/u1");
		expect(stored).toContain("leagueAccounts/u1/trades/order-that-stays-1");
		expect(h.db.pathsUnder("leaguePhotos/")).toHaveLength(1);

		for (let i = 0; i < 2; i++) {
			const res = await request(app).delete("/api/league/me");
			expect(res.status).toBe(404);
			expect(res.body).toEqual({ error: "Not found", code: "not_found" });
		}

		// The record is as it was: the same documents, the same cash, the same photo.
		expect(h.db.pathsUnder("")).toEqual(stored);
		expect(h.db.read("leagueAccounts/u1")).toEqual(account);
		const me = await request(app).get("/api/league/me");
		expect(me.body).toMatchObject({ joined: true, account: { cash: 9990, tradeCount: 1 } });
		expect(new URL(me.body.player.photoURL).pathname).toMatch(/^\/api\/league\/photos\/ph_[A-Za-z0-9]{20}$/);
	});

	it("deletePlayerData, DELETE /api/me's first step, takes the player off the stored boards at once: the next read, by anyone, has the ranks closed up", async () => {
		seedAccount("u1", { tradeCount: 3 });
		seedBoards(10, 4);
		h.auth.add("u2", { displayName: "second player" });
		const app = await buildApp();
		const { deletePlayerData } = await leagueStore();
		const board = () => request(app).get("/api/league/leaderboard?top=10").set("x-test-uid", "u2");
		const before = await board();
		expect(before.body.playerCount).toBe(10);
		expect(before.body.top[3]).toMatchObject({ rank: 4, displayName: "Emeka O." });

		await deletePlayerData("u1");

		// The same instance, the same second: no snapshot ran and the 30 s board cache did not have to expire.
		const after = await board();
		expect(after.body.playerCount).toBe(9);
		expect(after.body.top.map((r: { rank: number }) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
		expect(after.body.top.map((r: { displayName: string }) => r.displayName)).not.toContain("Emeka O.");
		expect(after.body.top[3]).toMatchObject({ rank: 4, displayName: "Player 5" });
		for (const period of ["week", "allTime"]) expect(h.db.read(`leagueBoards/${period}`)).toMatchObject({ playerCount: 9, pages: 1 });
		// The valuation is the one the last snapshot made.
		expect(after.body.asOf).toBe(before.body.asOf);
		expect(h.db.pathsUnder("leagueAccounts/u1")).toEqual([]);
	});
});

// ── A caller whose Firebase account is gone ───────────────────────────────────

describe("a caller whose Firebase account no longer exists", () => {
	// authMiddleware accepts an ID token until it expires: up to an hour after Delete account.
	const GONE = "uid-deleted-an-hour-ago";
	const order = { clientOrderId: "order-from-open-tab-1", side: "buy", symbol: "NVDA", amount: 25 };

	it("cannot start league data: an order, a name and a photo answer authMiddleware's own 401 and write nothing", async () => {
		const app = await buildApp();
		const before = h.db.pathsUnder("");

		const placed = await request(app).post("/api/league/orders").set("x-test-uid", GONE).send(order);
		const named = await request(app).put("/api/league/me/profile").set("x-test-uid", GONE).send({ displayName: "Ada Lovelace" });
		const photo = await request(app).put("/api/league/me/photo").set("x-test-uid", GONE)
			.send({ contentType: "image/jpeg", data: makeJpeg(64, 64).toString("base64") });

		for (const res of [placed, named, photo]) {
			expect(res.status).toBe(401);
			expect(res.body).toEqual({ error: "Invalid or expired token" });
		}
		expect(h.db.pathsUnder("")).toEqual(before);
		expect(h.auth.updates).toEqual([]);
	});

	it("is not assumed: when Firebase Auth cannot be asked, a first order fills as usual", async () => {
		h.auth.getUser = async () => {
			throw Object.assign(new Error("An internal error has occurred."), { code: "auth/internal-error" });
		};
		const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
		const app = await buildApp();

		const res = await request(app).post("/api/league/orders").send(order);

		expect(res.status).toBe(200);
		expect(res.body.account).toMatchObject({ cash: 9975, tradeCount: 1 });
		warned.mockRestore();
	});
});

// ── Error shapes and per-player write limits ──────────────────────────────────

describe("league error shapes", () => {
	it("answers a path no league route serves with 404 not_found, not an HTML page", async () => {
		const app = await buildApp();
		const res = await request(app).get("/api/league/nope");
		expect(res.status).toBe(404);
		expect(res.body).toEqual({ error: "Not found", code: "not_found" });
		expect((await request(app).put("/api/league/orders").send({})).body).toEqual({ error: "Not found", code: "not_found" });
	});

	it("calls only an oversized photo photo_too_large; any other oversized body is invalid_request", async () => {
		const app = await buildApp();
		const huge = "x".repeat(1_100_000);

		const order = await request(app).post("/api/league/orders").send({ clientOrderId: "too-big-0001", side: "buy", symbol: "NVDA", amount: 10, pad: huge });
		expect(order.status).toBe(413);
		expect(order.body).toEqual({ error: expect.any(String), code: "invalid_request", field: "body" });

		const photo = await request(app).put("/api/league/me/photo").send({ contentType: "image/jpeg", data: huge });
		expect(photo.status).toBe(413);
		expect(photo.body).toEqual({ error: expect.any(String), code: "photo_too_large", maxBytes: 300_000 });
		expect(h.getQuote).not.toHaveBeenCalled();
	});

	it("limits profile and photo writes to 10 a minute per player", async () => {
		const app = await buildApp();
		for (let i = 0; i < 10; i++) expect((await request(app).delete("/api/league/me/photo")).status).toBe(200);

		const limited = await request(app).delete("/api/league/me/photo");
		expect(limited.status).toBe(429);
		expect(limited.body).toEqual({ error: "Too many requests, please try again later." });
		// Another player has their own budget.
		expect((await request(app).delete("/api/league/me/photo").set("x-test-uid", "u2")).status).toBe(200);
	});
});

// ── /api/league/internal ──────────────────────────────────────────────────────

describe("internal routes", () => {
	it("are forbidden without the admin secret", async () => {
		process.env.ADMIN_SECRET = "s3cret-for-tests";
		const app = await buildApp();
		expect((await request(app).post("/api/league/internal/snapshot").send({})).body).toEqual({ error: "Forbidden", code: "forbidden" });
		const wrong = await request(app).post("/api/league/internal/snapshot").set("x-admin-secret", "nope").send({});
		expect(wrong.status).toBe(403);
	});

	it("runs a snapshot and moderates a player by public id", async () => {
		process.env.ADMIN_SECRET = "s3cret-for-tests";
		seedAccount("u1", { cashCents: 1_010_000, tradeCount: 2 });
		const app = await buildApp();
		const admin = (path: string, body: object) => request(app).post(`/api/league/internal${path}`).set("x-admin-secret", "s3cret-for-tests").send(body);

		const snap = await admin("/snapshot", { kind: "intraday" });
		expect(snap.body).toMatchObject({ ran: true, kind: "intraday", players: 1 });
		expect((await admin("/snapshot", { kind: "weekly" })).body).toMatchObject({ code: "invalid_request", field: "kind" });

		const mod = await admin("/players/p_u1u1u1u1u1u1/moderate", { hidden: true, nameOverride: "Player One" });
		expect(mod.body).toEqual({ id: "p_u1u1u1u1u1u1", hidden: true, photoHidden: false, nameOverride: "Player One" });
		expect(h.db.read("leagueAccounts/u1")).toMatchObject({ hidden: true, nameOverride: "Player One" });
		expect((await admin("/players/p_nobodyNOBODY/moderate", { hidden: true })).status).toBe(404);
	});

	it("takes a player off the stored boards the moment they are hidden, without waiting for a snapshot", async () => {
		process.env.ADMIN_SECRET = "s3cret-for-tests";
		seedAccount("u1", { tradeCount: 3 });
		seedBoards(10, 4);
		h.auth.add("u2", { displayName: "second player" });
		const app = await buildApp();
		const board = () => request(app).get("/api/league/leaderboard?top=10").set("x-test-uid", "u2");
		expect((await board()).body.top[3]).toMatchObject({ rank: 4, displayName: "Emeka O." });

		const mod = await request(app).post("/api/league/internal/players/p_u1u1u1u1u1u1/moderate")
			.set("x-admin-secret", "s3cret-for-tests").send({ hidden: true });
		expect(mod.body).toEqual({ id: "p_u1u1u1u1u1u1", hidden: true, photoHidden: false, nameOverride: null });

		const after = await board();
		expect(after.body.playerCount).toBe(9);
		expect(after.body.top.map((r: { displayName: string }) => r.displayName)).not.toContain("Emeka O.");
		expect(after.body.top[3]).toMatchObject({ rank: 4, displayName: "Player 5" });
		// Hidden, not deleted: the account and its trades stay.
		expect(h.db.read("leagueAccounts/u1")).toMatchObject({ hidden: true, tradeCount: 3 });
		// The hidden player still sees the board, without themselves on it.
		expect((await request(app).get("/api/league/leaderboard?top=10")).body.me).toMatchObject({ rank: null, listed: false });
	});
});
