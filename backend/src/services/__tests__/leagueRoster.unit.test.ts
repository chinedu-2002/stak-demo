import type { WriteBatch } from "firebase-admin/firestore";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAuth, FakeFirestore } from "./leagueFakes.js";

// Taking a player off the stored boards at once (a delete, a moderation hide) and the
// snapshot's guarded board write. Firestore and Auth are in-memory fakes. No network.
const h = vi.hoisted(() => ({
	db: undefined as unknown as import("./leagueFakes.js").FakeFirestore,
	auth: undefined as unknown as import("./leagueFakes.js").FakeAuth,
}));

vi.mock("../../firebaseAdmin.js", async () => {
	const { lazyProxy } = await import("./leagueFakes.js");
	return { adminDb: lazyProxy(() => h.db), adminAuth: lazyProxy(() => h.auth) };
});

const T = Date.parse("2026-11-13T23:30:00.000Z"); // Friday 18:30 ET, after the close
const PERIODS = ["week", "allTime"] as const;
type PeriodName = (typeof PERIODS)[number];

async function storeModule() {
	vi.resetModules();
	return import("../league/store.js");
}

const uidAt = (rank: number) => `uid-${String(rank).padStart(4, "0")}`;

/** Both boards as a close left them: `n` players, rank k held by uidAt(k), 500 rows a page, version 7. */
function seedBoards(n: number) {
	const rows = Array.from({ length: n }, (_, i) => ({
		rank: i + 1, uid: uidAt(i + 1), publicId: `p_${String(i + 1).padStart(12, "0")}`, name: `Player ${i + 1}`, initial: "P",
		photo: null, returnPct: 50 - i / 10, picks: 2, firstTradeAtMs: 1_000 + i,
	}));
	for (const period of PERIODS) {
		const pages = Math.ceil(n / 500);
		h.db.put(`leagueBoards/${period}`, {
			period, kind: "close", dayKey: "2026-11-13", asOf: T - 9_000_000, computedAt: T - 8_400_000, nextUpdateAt: T + 230_400_000,
			playerCount: n, pageSize: 500, pages, benchmarkPct: period === "week" ? 1.25 : null, stale: false, staleSymbols: 0,
			version: 7, lastCloseDay: "2026-11-13",
		});
		for (let p = 0; p < pages; p++) h.db.put(`leagueBoards/${period}/pages/${p}`, { version: 7, rows: rows.slice(p * 500, (p + 1) * 500) });
	}
}

function seedAccount(uid: string, over: Record<string, unknown> = {}) {
	h.db.put(`leagueAccounts/${uid}`, {
		uid, publicId: `p_${uid.slice(-12).padStart(12, "0")}`, startingCashCents: 1_000_000, cashCents: 1_000_000, positions: {},
		tradeCount: 3, firstTradeAt: T - 864_000_000, lastTradeAt: T - 86_400_000, closes: {}, hidden: false, version: 4,
		createdAt: T - 950_400_000, ...over,
	});
}

type StoredRow = { rank: number; uid: string };
const pageRows = (period: PeriodName, page: number) => (h.db.read(`leagueBoards/${period}/pages/${page}`)?.rows ?? []) as StoredRow[];
const allRows = (period: PeriodName) => [0, 1, 2].flatMap((page) => pageRows(period, page));
const removals = () => h.db.read("leagueMeta/jobs")?.removals;

// The first load of the Firestore SDK (for its Timestamp class) takes seconds; pay it once.
beforeAll(async () => {
	await import("firebase-admin/firestore");
}, 60_000);

beforeEach(() => {
	vi.clearAllMocks();
	h.db = new FakeFirestore();
	h.auth = new FakeAuth();
});

describe("removeFromBoards", () => {
	it("takes the player off both boards at once: the ranks close up, the count drops, the version moves", async () => {
		seedBoards(5);
		seedAccount(uidAt(2));
		const { removeFromBoards } = await storeModule();

		await removeFromBoards(uidAt(2), { deleteAccount: true }, T);

		for (const period of PERIODS) {
			expect(pageRows(period, 0).map((r) => [r.rank, r.uid])).toEqual([[1, uidAt(1)], [2, uidAt(3)], [3, uidAt(4)], [4, uidAt(5)]]);
			const root = h.db.read(`leagueBoards/${period}`);
			expect(root).toMatchObject({ playerCount: 4, pages: 1, version: T, kind: "close", dayKey: "2026-11-13", lastCloseDay: "2026-11-13", stale: false });
			expect(h.db.read(`leagueBoards/${period}/pages/0`)?.version).toBe(T);
		}
		// The valuation is the same one: only the player is gone.
		expect(h.db.read("leagueBoards/week")).toMatchObject({ benchmarkPct: 1.25 });
		expect(h.db.read("leagueAccounts/uid-0002")).toBeUndefined();
		expect(removals()).toBe(1);
	});

	it("re-pages a board that spans pages and drops a page that empties", async () => {
		seedBoards(501);
		const { removeFromBoards } = await storeModule();

		await removeFromBoards(uidAt(2), { deleteAccount: true }, T);

		for (const period of PERIODS) {
			const rows = allRows(period);
			expect(rows).toHaveLength(500);
			expect(rows.map((r) => r.rank)).toEqual(Array.from({ length: 500 }, (_, i) => i + 1));
			expect(rows.some((r) => r.uid === uidAt(2))).toBe(false);
			expect(pageRows(period, 0)).toHaveLength(500);
			expect(pageRows(period, 0)[499]).toMatchObject({ rank: 500, uid: uidAt(501) }); // moved up from the second page
			expect(h.db.read(`leagueBoards/${period}/pages/1`)).toBeUndefined();
			expect(h.db.read(`leagueBoards/${period}`)).toMatchObject({ playerCount: 500, pages: 1 });
		}
	});

	it("leaves an empty board when the last player goes", async () => {
		seedBoards(1);
		const { removeFromBoards, loadBoard } = await storeModule();

		await removeFromBoards(uidAt(1), { deleteAccount: true }, T);

		expect(h.db.read("leagueBoards/week")).toMatchObject({ playerCount: 0, pages: 0 });
		expect(h.db.read("leagueBoards/week/pages/0")).toBeUndefined();
		expect((await loadBoard("week", T))?.rows).toEqual([]);
	});

	it("gives the stripped boards a version above the stored one even when the clock is behind it", async () => {
		seedBoards(3);
		h.db.put("leagueBoards/week", { ...h.db.read("leagueBoards/week"), version: T + 5_000 });
		const { removeFromBoards } = await storeModule();

		await removeFromBoards(uidAt(1), { deleteAccount: true }, T);

		expect(h.db.read("leagueBoards/week")?.version).toBe(T + 5_001);
		expect(h.db.read("leagueBoards/allTime")?.version).toBe(T + 5_001);
	});

	it("is safe to repeat: a player with no account who is on no board changes nothing", async () => {
		seedBoards(5);
		seedAccount(uidAt(2));
		const { removeFromBoards } = await storeModule();
		await removeFromBoards(uidAt(2), { deleteAccount: true }, T);
		const after = JSON.stringify([...h.db.docs.entries()]);

		await removeFromBoards(uidAt(2), { deleteAccount: true }, T + 60_000);
		await removeFromBoards("uid-never-played", { deleteAccount: true }, T + 60_000);

		expect(JSON.stringify([...h.db.docs.entries()])).toBe(after);
		expect(removals()).toBe(1);
	});

	it("counts a player who is on no stored board yet but has an account: a running snapshot may hold them", async () => {
		seedBoards(3);
		seedAccount("uid-joined-today", { tradeCount: 1 });
		const { removeFromBoards } = await storeModule();

		await removeFromBoards("uid-joined-today", { deleteAccount: true }, T);

		expect(h.db.read("leagueAccounts/uid-joined-today")).toBeUndefined();
		expect(removals()).toBe(1);
		expect(h.db.read("leagueBoards/week")).toMatchObject({ playerCount: 3, version: 7 }); // the boards did not change
	});

	it("for a hide, takes the rows off and keeps the account; and always counts", async () => {
		seedBoards(3);
		seedAccount(uidAt(3), { hidden: true });
		const { removeFromBoards } = await storeModule();

		await removeFromBoards(uidAt(3), { deleteAccount: false }, T);
		expect(pageRows("week", 0).map((r) => r.uid)).toEqual([uidAt(1), uidAt(2)]);
		expect(h.db.read("leagueAccounts/uid-0003")).toMatchObject({ hidden: true, tradeCount: 3 });
		expect(removals()).toBe(1);

		await removeFromBoards(uidAt(3), { deleteAccount: false }, T + 1_000); // not on a board any more
		expect(removals()).toBe(2);
	});

	it("is seen at once by the instance that did it, inside the 30 s it otherwise trusts its copy", async () => {
		seedBoards(5);
		const { loadBoard, removeFromBoards } = await storeModule();
		expect((await loadBoard("week", T))?.rows).toHaveLength(5);

		await removeFromBoards(uidAt(1), { deleteAccount: true }, T + 1_000);

		const board = await loadBoard("week", T + 2_000);
		expect(board?.rows.map((r) => [r.rank, r.uid])).toEqual([[1, uidAt(2)], [2, uidAt(3)], [3, uidAt(4)], [4, uidAt(5)]]);
		expect(board).toMatchObject({ playerCount: 4, version: T + 1_000, kind: "close", lastCloseDay: "2026-11-13" });
	});
});

describe("writeBoards", () => {
	const draft = (period: PeriodName, uids: string[]) => ({
		period, kind: "intraday" as const, dayKey: "2026-11-16", asOfMs: T, computedAtMs: T, nextUpdateAtMs: T + 900_000,
		playerCount: uids.length, benchmarkPct: null, stale: false, lastCloseDay: "2026-11-13",
		rows: uids.map((uid, i) => ({
			rank: i + 1, uid, publicId: `p_${String(i + 1).padStart(12, "0")}`, name: `Player ${i + 1}`, initial: "P", photo: null,
			returnPct: 9 - i, picks: 1, firstTradeAtMs: 1_000,
		})),
	});

	it("writes both boards with one version above every stored one", async () => {
		seedBoards(501);
		const { writeBoards } = await storeModule();

		// A clock behind the stored version 7 (another instance wrote it): the version still moves up.
		const outcome = await writeBoards([draft("week", ["a", "b"]), draft("allTime", ["b", "a"])], 0, 0, 5);

		expect(outcome).toEqual({ written: true, version: 8 });
		expect(pageRows("week", 0).map((r) => r.uid)).toEqual(["a", "b"]);
		expect(pageRows("allTime", 0).map((r) => r.uid)).toEqual(["b", "a"]);
		expect(h.db.read("leagueBoards/week")).toMatchObject({ playerCount: 2, pages: 1, version: 8, kind: "intraday", staleSymbols: 0 });
		expect(h.db.read("leagueBoards/week/pages/0")?.version).toBe(8);
		expect(h.db.read("leagueBoards/week/pages/1")).toBeUndefined(); // the page the smaller board no longer fills
	});

	it("writes nothing when a player has left the roster since the run counted, and says how many have now", async () => {
		seedBoards(3);
		h.db.put("leagueMeta/jobs", { removals: 4 });
		const { writeBoards } = await storeModule();
		const before = JSON.stringify([...h.db.docs.entries()]);

		expect(await writeBoards([draft("week", ["a"]), draft("allTime", ["a"])], 0, 3, T)).toEqual({ written: false, removals: 4 });
		expect(JSON.stringify([...h.db.docs.entries()])).toBe(before);

		expect(await writeBoards([draft("week", ["a"]), draft("allTime", ["a"])], 0, 4, T)).toEqual({ written: true, version: T });
		expect(h.db.read("leagueBoards/week")).toMatchObject({ playerCount: 1 });
	});
});

describe("roster", () => {
	it("lists the accounts with a trade that are not hidden, each with its public id", async () => {
		seedAccount("played", { publicId: "p_playedPLAYED" });
		seedAccount("never-traded", { tradeCount: 0 });
		seedAccount("hidden", { hidden: true });
		const { roster } = await storeModule();
		expect([...(await roster())]).toEqual([["played", "p_playedPLAYED"]]);
	});
});

describe("accountFromDoc", () => {
	it("does not read closes that were written for another account under the same uid", async () => {
		const closes = { closes: { "2026-11-09": 520_000, "2026-11-13": 500_000 }, lastClose: { dayKey: "2026-11-13", rankWeek: 40, rankAllTime: 60 } };
		seedAccount("own", { publicId: "p_ownOWNownOWN", ...closes, closesFor: "p_ownOWNownOWN" });
		seedAccount("untagged", { publicId: "p_untaggedUNTA", ...closes }); // written before the tag existed
		seedAccount("restarted", { publicId: "p_startedAgain", ...closes, closesFor: "p_theOldOneOLD" });
		const { loadAccount } = await storeModule();

		expect(await loadAccount("own")).toMatchObject({ closes: closes.closes, lastClose: closes.lastClose });
		expect(await loadAccount("untagged")).toMatchObject({ closes: closes.closes, lastClose: closes.lastClose });
		expect(await loadAccount("restarted")).toMatchObject({ publicId: "p_startedAgain", closes: {}, lastClose: null, prevClose: null });
	});

	it("names the account on every write, so its own closes stay readable", async () => {
		seedAccount("own", { publicId: "p_ownOWNownOWN", closes: { "2026-11-13": 500_000 } });
		const { accountToDoc, loadAccount } = await storeModule();
		const account = await loadAccount("own");
		if (!account) throw new Error("the seeded account did not load");
		expect(accountToDoc(account)).toMatchObject({ closes: { "2026-11-13": 500_000 }, closesFor: "p_ownOWNownOWN" });
	});
});

describe("deletePlayerData", () => {
	it("deletes the account, what is under it and the player's photos, takes them off the boards, and nothing of anyone else's", async () => {
		seedBoards(3);
		for (const uid of [uidAt(1), uidAt(2)]) {
			seedAccount(uid, { photoId: `ph_${uid}` });
			h.db.put(`leagueAccounts/${uid}/trades/order-0001`, { side: "buy", symbol: "NVDA", amountCents: 2_500 });
			h.db.put(`leagueAccounts/${uid}/daily/2026-11-13`, { dayKey: "2026-11-13", valueCents: 1_000_000 });
			h.db.put(`leaguePhotos/ph_${uid}`, { uid, contentType: "image/jpeg", bytes: Buffer.from([0xff, 0xd8, 0xff, 0xd9]) });
		}
		const { deletePlayerData } = await storeModule();

		await deletePlayerData(uidAt(1));

		expect(h.db.pathsUnder("").filter((path) => path.includes(uidAt(1)))).toEqual([]);
		expect(pageRows("week", 0).map((r) => [r.rank, r.uid])).toEqual([[1, uidAt(2)], [2, uidAt(3)]]);
		expect(h.db.pathsUnder("").filter((path) => path.includes(uidAt(2)))).toEqual([
			"leagueAccounts/uid-0002",
			"leagueAccounts/uid-0002/daily/2026-11-13",
			"leagueAccounts/uid-0002/trades/order-0001",
			"leaguePhotos/ph_uid-0002",
		]);

		await deletePlayerData(uidAt(1)); // again: nothing left to do
		expect(removals()).toBe(1);
	});
});

describe("commitOps", () => {
	it("keeps an op's writes together: when its update has no document, none of the op lands and the other ops do", async () => {
		seedAccount("stays");
		const { accountRef, commitOps } = await storeModule();
		const warned = vi.spyOn(console, "warn").mockImplementation(() => {});
		const closeOf = (uid: string) => (batch: WriteBatch) => {
			batch.update(accountRef(uid), { lastClose: { dayKey: "2026-11-13", rankWeek: 1, rankAllTime: 1 } });
			batch.set(accountRef(uid).collection("daily").doc("2026-11-13"), { dayKey: "2026-11-13" });
		};

		const failures = await commitOps([closeOf("deleted-meanwhile"), closeOf("stays")], 225);

		expect(failures).toBe(0); // an account that is gone is passed over, not failed
		expect(warned).not.toHaveBeenCalled();
		expect(h.db.pathsUnder("leagueAccounts/deleted-meanwhile")).toEqual([]);
		expect(h.db.read("leagueAccounts/stays")).toMatchObject({ lastClose: { dayKey: "2026-11-13" } });
		expect(h.db.read("leagueAccounts/stays/daily/2026-11-13")).toEqual({ dayKey: "2026-11-13" });
		warned.mockRestore();
	});
});

describe("authUserExists", () => {
	it("is false only when Firebase Auth says the user does not exist", async () => {
		h.auth.add("here");
		const { authUserExists } = await storeModule();
		expect(await authUserExists("here")).toBe(true);
		expect(await authUserExists("deleted")).toBe(false);

		h.auth.getUser = async () => {
			throw Object.assign(new Error("An internal error has occurred."), { code: "auth/internal-error" });
		};
		expect(await authUserExists("here")).toBe(true); // an outage is not an answer
	});
});
