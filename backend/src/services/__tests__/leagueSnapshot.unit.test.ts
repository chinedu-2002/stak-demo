import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAuth, FakeFirestore } from "./leagueFakes.js";

// Firestore and Auth are in-memory fakes; the quote service is mocked. No network.
const h = vi.hoisted(() => ({
	db: undefined as unknown as import("./leagueFakes.js").FakeFirestore,
	auth: undefined as unknown as import("./leagueFakes.js").FakeAuth,
	getQuote: vi.fn(),
	keys: ["test-key"] as string[],
}));

vi.mock("../../firebaseAdmin.js", async () => {
	const { lazyProxy } = await import("./leagueFakes.js");
	return { adminDb: lazyProxy(() => h.db), adminAuth: lazyProxy(() => h.auth) };
});

vi.mock("../finnhubService.js", () => ({
	getQuote: (...args: unknown[]) => h.getQuote(...args),
	getUsMarketStatus: async () => null,
	getFinnhubKeys: () => h.keys,
}));

const T = Date.parse("2026-11-16T19:45:00.000Z"); // Monday 14:45 ET
const DAY = 86_400_000;

async function snapshotModule() {
	vi.resetModules();
	return import("../league/snapshot.js");
}

function quotes(book: Record<string, { c: number; pc?: number; t?: number }>) {
	h.getQuote.mockImplementation(async (symbol: string) => {
		const q = book[symbol];
		if (!q) return null;
		return { symbol, price: q.c, change: null, changePct: 1, prevClose: q.pc ?? null, tradeTime: q.t ?? T - 5_000, fetchedAt: T, source: "finnhub" };
	});
}

function seedAccount(uid: string, over: Record<string, unknown> = {}) {
	h.db.put(`leagueAccounts/${uid}`, {
		uid,
		publicId: `p_${uid.padEnd(12, "0")}`,
		startingCashCents: 1_000_000,
		cashCents: 1_000_000,
		positions: {},
		tradeCount: 1,
		firstTradeAt: Date.parse("2026-11-02T15:00:00.000Z"),
		lastTradeAt: Date.parse("2026-11-02T15:00:00.000Z"),
		closes: {},
		hidden: false,
		version: 1,
		createdAt: Date.parse("2026-11-01T15:00:00.000Z"),
		...over,
	});
}

const nvda = (shares: number, costBasisCents: number) => ({
	NVDA: { shares, costBasisCents, firstBoughtAt: T - 10 * DAY, lastTradeAt: T - 10 * DAY, spyAtFirstBuy: 590, lastFillPrice: 100 },
});

function rowsOf(period: "week" | "allTime") {
	return (h.db.read(`leagueBoards/${period}/pages/0`)?.rows ?? []) as Array<Record<string, unknown>>;
}

/** maya +1 %, jide and kofi 0 % (jide traded first), plus three players who must not be ranked. */
function seedField() {
	seedAccount("maya", { cashCents: 900_000, positions: nvda(10, 100_000), lastClose: { dayKey: "2026-11-13", rankWeek: 3, rankAllTime: 2 } });
	seedAccount("jide", { firstTradeAt: Date.parse("2026-11-02T15:00:00.000Z") });
	seedAccount("kofi", { firstTradeAt: Date.parse("2026-11-05T15:00:00.000Z") });
	seedAccount("nobody", { tradeCount: 0 }); // never traded (profile write only)
	seedAccount("hidden", { tradeCount: 2, hidden: true, cashCents: 2_000_000 });
	seedAccount("ghost", { tradeCount: 1, cashCents: 3_000_000 }); // Auth user deleted
	h.auth.add("maya", { displayName: "maya adeyemi" }).add("jide", { displayName: "jide ola" }).add("kofi", { displayName: "Kofi Boateng" })
		.add("nobody", { displayName: "No Trades" }).add("hidden", { displayName: "Hidden Person" });
}

describe("runSnapshot", () => {
	// The first load of the Firestore SDK (for its Timestamp class) takes seconds; pay it once.
	beforeAll(async () => {
		await import("firebase-admin/firestore");
	}, 60_000);

	beforeEach(() => {
		vi.clearAllMocks();
		h.db = new FakeFirestore();
		h.auth = new FakeAuth();
		h.keys = ["test-key"];
		quotes({ NVDA: { c: 110 }, SPY: { c: 600 } });
	});

	it("ranks every player with a trade by percentage return; no-trade, hidden and deleted players are excluded", async () => {
		seedField();
		const { runSnapshot } = await snapshotModule();

		const result = await runSnapshot("intraday", new Date(T));

		expect(result).toMatchObject({ ran: true, kind: "intraday", dayKey: "2026-11-16", players: 3, symbols: 1, stale: 0 });
		expect(rowsOf("allTime").map((r) => [r.rank, r.uid, r.name, Math.round((r.returnPct as number) * 1e4) / 1e4])).toEqual([
			[1, "maya", "Maya A.", 1],
			[2, "jide", "Jide O.", 0],
			[3, "kofi", "Kofi B.", 0],
		]);
		expect(h.db.read("leagueBoards/week")).toMatchObject({ kind: "intraday", playerCount: 3, pages: 1, stale: false, pageSize: 500 });
		expect(h.db.read("leagueBoards/allTime")).toMatchObject({ playerCount: 3, benchmarkPct: null });
		expect(h.db.read("leaguePrices/NVDA")).toMatchObject({ price: 110, source: "finnhub" });
		expect(h.db.read("leaguePrices/SPY")).toMatchObject({ price: 600 });
	});

	it("ranks This week on each player's close on the base day (Mon 11-16 -> Mon 11-09), joiners since joining", async () => {
		seedField();
		h.db.put("leagueAccounts/maya", { ...h.db.read("leagueAccounts/maya"), closes: { "2026-11-09": 1_005_000 } }); // +0.4975 % this week
		h.db.put("leagueAccounts/jide", { ...h.db.read("leagueAccounts/jide"), closes: { "2026-11-09": 990_000 } }); // +1.0101 % this week
		h.db.put("leagueSymbolCloses/2026-11-09", { dayKey: "2026-11-09", prices: { NVDA: 100 }, spy: 590 });
		const { runSnapshot } = await snapshotModule();

		await runSnapshot("intraday", new Date(T));

		const week = rowsOf("week");
		expect(week.map((r) => r.uid)).toEqual(["jide", "maya", "kofi"]);
		expect(week[0].returnPct as number).toBeCloseTo(1.0101, 4);
		expect(week[1].returnPct as number).toBeCloseTo(0.4975, 4);
		expect(rowsOf("allTime").map((r) => r.uid)).toEqual(["maya", "jide", "kofi"]);
		expect(h.db.read("leagueBoards/week")?.benchmarkPct as number).toBeCloseTo(1.6949, 4); // SPY 590 -> 600
	});

	it("at the close stores each player's close value, ranks and day doc, and the symbols' closes", async () => {
		seedField();
		const oldCloses = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`2026-10-${String(10 + i).padStart(2, "0")}`, 1_000_000]));
		h.db.put("leagueAccounts/maya", { ...h.db.read("leagueAccounts/maya"), closes: oldCloses });
		const { runSnapshot } = await snapshotModule();

		const result = await runSnapshot("close", new Date("2026-11-16T21:15:00.000Z"));

		expect(result).toMatchObject({ ran: true, kind: "close", dayKey: "2026-11-16" });
		const maya = h.db.read("leagueAccounts/maya");
		expect((maya?.closes as Record<string, number>)["2026-11-16"]).toBe(1_010_000);
		expect(Object.keys(maya?.closes as object)).toHaveLength(10);
		expect(maya?.lastClose).toEqual({ dayKey: "2026-11-16", rankWeek: 1, rankAllTime: 1 });
		expect(maya?.prevClose).toEqual({ dayKey: "2026-11-13", rankWeek: 3, rankAllTime: 2 });
		expect(h.db.read("leagueAccounts/maya/daily/2026-11-16")).toMatchObject({ valueCents: 1_010_000, rankWeek: 1, playerCount: 3 });
		expect(h.db.read("leagueAccounts/hidden")?.lastClose).toEqual({ dayKey: "2026-11-16", rankWeek: null, rankAllTime: null });
		expect(h.db.read("leagueAccounts/ghost")?.lastClose).toBeUndefined();
		expect(h.db.read("leagueSymbolCloses/2026-11-16")).toMatchObject({ prices: { NVDA: 110 }, spy: 600 });
		expect(h.db.read("leagueMeta/jobs")).toMatchObject({ lastCloseDay: "2026-11-16", leaseUntil: 0 });
		const root = h.db.read("leagueBoards/week") as Record<string, { toMillis(): number } | unknown>;
		expect(root.kind).toBe("close");
		expect((root.asOf as { toMillis(): number }).toMillis()).toBe(Date.parse("2026-11-16T21:00:00.000Z")); // 16:00 ET
	});

	it("auto catches up a missed close first (valued at the previous close), then refreshes intraday only when stale", async () => {
		seedField();
		h.db.put("leagueMeta/jobs", { lastCloseDay: "2026-11-12" });
		quotes({ NVDA: { c: 110, pc: 108 }, SPY: { c: 600, pc: 598 } }); // today's quotes; pc = Friday 11-13's close
		const { runSnapshot } = await snapshotModule();
		const now = new Date(T);

		expect(await runSnapshot("auto", now)).toMatchObject({ ran: true, kind: "close", dayKey: "2026-11-13" });
		expect((h.db.read("leagueAccounts/maya")?.closes as Record<string, number>)["2026-11-13"]).toBe(1_008_000);
		expect(h.db.read("leagueSymbolCloses/2026-11-13")).toMatchObject({ prices: { NVDA: 108 }, spy: 598 });

		expect(await runSnapshot("auto", now)).toMatchObject({ ran: true, kind: "intraday", dayKey: "2026-11-16" });
		expect(await runSnapshot("auto", now)).toEqual({ ran: false, reason: "fresh" });
	});

	it("keeps the old board, flagged stale, when there is no quote key -- it never invents a price", async () => {
		seedField();
		h.db.put("leagueBoards/week", { period: "week", version: 5, pages: 0, playerCount: 0, stale: false });
		h.keys = [];
		const { runSnapshot } = await snapshotModule();

		expect(await runSnapshot("intraday", new Date(T))).toEqual({ ran: false, reason: "no_quotes" });
		expect(h.db.read("leagueBoards/week")).toMatchObject({ version: 5, stale: true });
		expect(h.getQuote).not.toHaveBeenCalled();
	});

	it("values a symbol whose quote failed at its last real price and flags the board stale", async () => {
		seedField();
		h.db.put("leagueAccounts/jide", { ...h.db.read("leagueAccounts/jide"), cashCents: 900_000, positions: { AAPL: { shares: 1, costBasisCents: 100_000, firstBoughtAt: T - DAY, lastTradeAt: T - DAY, spyAtFirstBuy: null, lastFillPrice: 1000 } } });
		h.db.put("leaguePrices/AAPL", { price: 1_050, at: T - 3_600_000, source: "finnhub" });
		quotes({ NVDA: { c: 110 }, SPY: { c: 600 } }); // AAPL: provider error
		const { runSnapshot } = await snapshotModule();

		expect(await runSnapshot("intraday", new Date(T))).toMatchObject({ ran: true, symbols: 2, stale: 1 });
		const jide = rowsOf("allTime").find((r) => r.uid === "jide");
		expect(jide?.returnPct as number).toBeCloseTo(0.5, 10); // 900,000 + 105,000 cents
		expect(h.db.read("leagueBoards/allTime")).toMatchObject({ stale: true, staleSymbols: 1 });
	});

	it("runs automatically only in the deployed image or with LEAGUE_SNAPSHOTS=on, at most once a minute", async () => {
		const saved = process.env.LEAGUE_SNAPSHOTS;
		try {
			delete process.env.LEAGUE_SNAPSHOTS;
			const { autoSnapshotsEnabled, maybeRefreshBoards } = await snapshotModule();
			expect(autoSnapshotsEnabled()).toBe(false); // vitest runs with NODE_ENV=test
			maybeRefreshBoards(null, new Date(T));
			await new Promise((resolve) => setTimeout(resolve, 20));
			expect(h.db.read("leagueMeta/jobs")).toBeUndefined();

			process.env.LEAGUE_SNAPSHOTS = "on";
			maybeRefreshBoards(null, new Date(T)); // no board yet: one background run
			await vi.waitFor(() => expect(h.db.read("leagueBoards/week")).toBeDefined());
			const calls = h.getQuote.mock.calls.length;
			maybeRefreshBoards(null, new Date(T + 1_000));
			await new Promise((resolve) => setTimeout(resolve, 20));
			expect(h.getQuote.mock.calls.length).toBe(calls);
		} finally {
			if (saved === undefined) delete process.env.LEAGUE_SNAPSHOTS;
			else process.env.LEAGUE_SNAPSHOTS = saved;
		}
	});

	it("is single-flight inside one instance too: a run that starts while one is computing is skipped", async () => {
		// Cloud Scheduler's call and the in-process cron land on the same quarter hour, on the same instance.
		seedField();
		const { runSnapshot } = await snapshotModule();

		const [first, second] = await Promise.all([runSnapshot("intraday", new Date(T)), runSnapshot("intraday", new Date(T))]);

		expect([first.ran, second.ran].sort()).toEqual([false, true]);
		expect([first, second]).toContainEqual({ ran: false, reason: "lease_held" });
		expect(h.getQuote).toHaveBeenCalledTimes(2); // NVDA and SPY, quoted once
		expect(await runSnapshot("intraday", new Date(T))).toMatchObject({ ran: true }); // and the next run is not blocked
	});

	it("is single-flight: another instance's lease means no run", async () => {
		seedField();
		h.db.put("leagueMeta/jobs", { leaseOwner: "another-instance", leaseUntil: T + 60_000 });
		const { runSnapshot } = await snapshotModule();

		expect(await runSnapshot("intraday", new Date(T))).toEqual({ ran: false, reason: "lease_held" });
		expect(h.db.read("leagueBoards/week")).toBeUndefined();
	});
});

// ── A player who leaves while a run is valuing them ───────────────────────────

describe("runSnapshot while a player leaves", () => {
	beforeAll(async () => {
		await import("firebase-admin/firestore");
	}, 60_000);

	beforeEach(() => {
		vi.clearAllMocks();
		h.db = new FakeFirestore();
		h.auth = new FakeAuth();
		h.keys = ["test-key"];
		quotes({ NVDA: { c: 110 }, SPY: { c: 600 } });
	});

	/** Runs `leave` once, at the run's first quote: after it read the accounts, before it writes anything. */
	function whileQuoting(leave: () => Promise<void> | void) {
		const quote = h.getQuote.getMockImplementation() as (symbol: string) => Promise<unknown>;
		let left = false;
		h.getQuote.mockImplementation(async (symbol: string) => {
			if (!left) {
				left = true;
				await leave();
			}
			return quote(symbol);
		});
	}

	it("a player who deletes their account during a run is not put back on the boards it writes", async () => {
		seedField();
		const { runSnapshot } = await snapshotModule();
		const { deletePlayerData } = await import("../league/store.js");
		whileQuoting(() => deletePlayerData("jide"));

		const result = await runSnapshot("intraday", new Date(T));

		expect(result).toMatchObject({ ran: true, kind: "intraday", players: 2 });
		expect(rowsOf("week").map((r) => [r.rank, r.uid])).toEqual([[1, "maya"], [2, "kofi"]]);
		expect(rowsOf("allTime").map((r) => [r.rank, r.uid])).toEqual([[1, "maya"], [2, "kofi"]]);
		expect(h.db.read("leagueBoards/week")).toMatchObject({ playerCount: 2, pages: 1 });
		expect(h.db.pathsUnder("leagueAccounts/jide")).toEqual([]);
		expect(h.db.read("leagueMeta/jobs")).toMatchObject({ removals: 1, lastError: null, leaseUntil: 0 });
	});

	it("at the close, the account update and the day doc are one write: a deleted account gets neither", async () => {
		seedField();
		h.db.put("leagueAccounts/kofi/trades/order-0001", { side: "buy", symbol: "NVDA", amountCents: 2_500, filledAt: T - DAY });
		const { runSnapshot } = await snapshotModule();
		const { deletePlayerData } = await import("../league/store.js");
		whileQuoting(() => deletePlayerData("kofi"));
		const warned = vi.spyOn(console, "warn").mockImplementation(() => {});

		const result = await runSnapshot("close", new Date("2026-11-16T21:15:00.000Z"));

		expect(result).toMatchObject({ ran: true, kind: "close", dayKey: "2026-11-16", players: 2 });
		// Nothing is left under the deleted account: no day doc was written for an account that is gone.
		expect(h.db.pathsUnder("leagueAccounts/kofi")).toEqual([]);
		expect(rowsOf("week").map((r) => r.uid)).toEqual(["maya", "jide"]);
		// Everyone else's close is stored as usual, and the pass over the missing account is not an error.
		expect(h.db.read("leagueAccounts/jide/daily/2026-11-16")).toMatchObject({ valueCents: 1_000_000, rankWeek: 2 });
		expect((h.db.read("leagueAccounts/maya")?.closes as Record<string, number>)["2026-11-16"]).toBe(1_010_000);
		expect(h.db.read("leagueSymbolCloses/2026-11-16")).toMatchObject({ prices: { NVDA: 110 } });
		expect(h.db.read("leagueMeta/jobs")).toMatchObject({ lastCloseDay: "2026-11-16", lastError: null });
		expect(warned).not.toHaveBeenCalled();
		warned.mockRestore();
	});

	it("an account that vanishes without a trace still gets no day doc at the close", async () => {
		// The same unit, without the delete's own bookkeeping: only the account doc disappears.
		seedField();
		const { runSnapshot } = await snapshotModule();
		whileQuoting(() => {
			h.db.docs.delete("leagueAccounts/kofi");
		});

		await runSnapshot("close", new Date("2026-11-16T21:15:00.000Z"));

		expect(h.db.pathsUnder("leagueAccounts/kofi")).toEqual([]);
		expect(h.db.read("leagueAccounts/jide/daily/2026-11-16")).toBeDefined();
	});

	it("a new account started under the same uid during the close does not take the old one's closes or row", async () => {
		// Delete the league data and start over while the close is being valued. Without the
		// account's name on the write, the old account's closes would be the new one's weekly
		// base: $10,000 against a $5,200 close reads as +92 % this week.
		seedField();
		h.db.put("leagueAccounts/jide", { ...h.db.read("leagueAccounts/jide"), cashCents: 500_000, closes: { "2026-11-09": 520_000 } });
		const { runSnapshot } = await snapshotModule();
		const { deletePlayerData, loadAccount } = await import("../league/store.js");
		whileQuoting(async () => {
			await deletePlayerData("jide");
			seedAccount("jide", { publicId: "p_startedAgain", firstTradeAt: T, lastTradeAt: T, createdAt: T });
		});

		expect(await runSnapshot("close", new Date("2026-11-16T21:15:00.000Z"))).toMatchObject({ ran: true, kind: "close", players: 2 });

		// The board this run wrote lists neither the old account nor (yet) the new one.
		expect(rowsOf("week").map((r) => r.uid)).toEqual(["maya", "kofi"]);
		// The write landed on the new account's doc, named for the old one: it is not read.
		expect(h.db.read("leagueAccounts/jide")).toMatchObject({ publicId: "p_startedAgain", closesFor: "p_jide00000000" });
		expect(await loadAccount("jide")).toMatchObject({ publicId: "p_startedAgain", cashCents: 1_000_000, closes: {}, lastClose: null, prevClose: null });

		// The next close is the new account's own.
		expect(await runSnapshot("close", new Date("2026-11-17T21:15:00.000Z"))).toMatchObject({ ran: true, kind: "close", dayKey: "2026-11-17", players: 3 });
		const next = await loadAccount("jide");
		expect(next?.closes).toEqual({ "2026-11-17": 1_000_000 }); // none of the old account's days
		expect(next).toMatchObject({ lastClose: { dayKey: "2026-11-17", rankWeek: expect.any(Number), rankAllTime: expect.any(Number) }, prevClose: null });
		expect(h.db.read("leagueAccounts/jide")).toMatchObject({ closesFor: "p_startedAgain" });
	});

	it("a player hidden during a run is not listed by it", async () => {
		seedField();
		const { runSnapshot } = await snapshotModule();
		const { removeFromBoards } = await import("../league/store.js");
		whileQuoting(async () => {
			h.db.put("leagueAccounts/maya", { ...h.db.read("leagueAccounts/maya"), hidden: true });
			await removeFromBoards("maya", { deleteAccount: false });
		});

		expect(await runSnapshot("intraday", new Date(T))).toMatchObject({ ran: true, players: 2 });

		expect(rowsOf("allTime").map((r) => [r.rank, r.uid])).toEqual([[1, "jide"], [2, "kofi"]]);
		expect(h.db.read("leagueAccounts/maya")).toMatchObject({ hidden: true }); // hidden, not deleted
	});

	it("gives up, and keeps the old board, when players keep leaving faster than it can write", async () => {
		seedField();
		h.db.put("leagueBoards/week", { period: "week", version: 5, pages: 0, playerCount: 0, stale: false });
		const { runSnapshot } = await snapshotModule();
		// Every transaction finds the removal counter moved again.
		const run = h.db.runTransaction.bind(h.db);
		h.db.runTransaction = (fn) => {
			h.db.put("leagueMeta/jobs", { ...h.db.read("leagueMeta/jobs"), removals: Number(h.db.read("leagueMeta/jobs")?.removals ?? 0) + 1 });
			return run(fn);
		};

		await expect(runSnapshot("intraday", new Date(T))).rejects.toThrow("League boards not written");

		expect(h.db.read("leagueBoards/week")).toMatchObject({ version: 5, playerCount: 0 });
		expect(h.db.read("leagueBoards/week/pages/0")).toBeUndefined();
		expect(h.db.read("leagueMeta/jobs")).toMatchObject({ lastError: expect.stringContaining("League boards not written"), leaseUntil: 0 });
	});
});
