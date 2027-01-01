import { inspect } from "node:util";
import express from "express";
import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAuth, FakeBatch, FakeFirestore, type FakeDocRef } from "../../services/__tests__/leagueFakes.js";

// DELETE /api/me (design.md 9.10, owner decision O9) against in-memory Firestore and Auth
// fakes, through the real authMiddleware (only its token check is faked): no network, no
// real account, no email. Every Firestore delete and the Auth delete land in one ordered
// trace, and a test can make any of them fail once.
const h = vi.hoisted(() => ({
	db: undefined as unknown as import("../../services/__tests__/leagueFakes.js").FakeFirestore,
	auth: undefined as unknown as import("../../services/__tests__/leagueFakes.js").FakeAuth,
	trace: [] as string[],
	failOnce: new Map<string, Error>(),
	getQuote: vi.fn(),
}));

vi.mock("../../firebaseAdmin.js", async () => {
	const { lazyProxy } = await import("../../services/__tests__/leagueFakes.js");
	return { adminDb: lazyProxy(() => h.db), adminAuth: lazyProxy(() => h.auth) };
});

// Reached only by the snapshot test, for SPY (the benchmark).
vi.mock("../../services/finnhubService.js", () => ({
	getQuote: (...args: unknown[]) => h.getQuote(...args),
	getUsMarketStatus: async () => null,
	getFinnhubKeys: () => ["test-key"],
}));

/** Records an operation in the trace, then throws if a test planned a failure for it. */
function traced(label: string): void {
	h.trace.push(label);
	const failure = h.failOnce.get(label);
	if (failure) {
		h.failOnce.delete(label);
		throw failure;
	}
}

class TracingBatch extends FakeBatch {
	private readonly deleted: string[] = [];

	delete(ref: FakeDocRef): this {
		this.deleted.push(ref.path);
		return super.delete(ref);
	}

	async commit(): Promise<void> {
		if (this.deleted.length > 0) traced(`batch delete ${this.deleted.join(" ")}`);
		return super.commit();
	}
}

class TracingFirestore extends FakeFirestore {
	batch(): FakeBatch {
		return new TracingBatch(this);
	}

	async recursiveDelete(ref: FakeDocRef): Promise<void> {
		traced(`recursiveDelete ${ref.path}`);
		return super.recursiveDelete(ref);
	}
}

interface Claims {
	uid: string;
	email: string;
	email_verified: boolean;
	firebase: { sign_in_provider: string };
}

class TokenAuth extends FakeAuth {
	readonly tokens = new Map<string, Claims>();

	/** Like the Admin SDK without checkRevoked: a valid ID token outlives its deleted user. */
	async verifyIdToken(token: string): Promise<Claims> {
		const claims = this.tokens.get(token);
		if (!claims) throw Object.assign(new Error("Decoding Firebase ID token failed."), { code: "auth/argument-error" });
		return { ...claims };
	}

	async deleteUser(uid: string): Promise<void> {
		traced(`auth.deleteUser ${uid}`);
		if (!this.users.delete(uid)) {
			throw Object.assign(new Error("There is no user record corresponding to the provided identifier."), { code: "auth/user-not-found" });
		}
	}
}

const T = Date.parse("2026-11-16T19:45:00.000Z"); // Monday 14:45 ET
const DAY = 86_400_000;

interface Player {
	uid: string;
	email: string;
	token: string;
	name: string;
	photoId: string;
	cashCents: number;
}

const ME: Player = {
	uid: "uid-Qm7Xk2Lp9Rt4", email: "emeka.okafor@example.com", token: "id-token-emeka", name: "Emeka Okafor",
	photoId: "ph_EmekaPhoto0000000001", cashCents: 1_020_000,
};
const OTHER: Player = {
	uid: "uid-Zr0LmX4aHq2W", email: "maya.adeyemi@example.com", token: "id-token-maya", name: "Maya Adeyemi",
	photoId: "ph_MayaPhoto00000000002", cashCents: 1_010_000,
};

let db: TracingFirestore;
let auth: TokenAuth;
let logged: string[] = [];

/** A verified player with a league account (a trade, a daily close), a photo, a users/{uid} profile and an Auth user. */
function seedPlayer(p: Player): void {
	db.put(`leagueAccounts/${p.uid}`, {
		uid: p.uid, publicId: `p_${p.uid.slice(4)}`, startingCashCents: 1_000_000, cashCents: p.cashCents, positions: {},
		tradeCount: 2, firstTradeAt: T - 10 * DAY, lastTradeAt: T - DAY, closes: { "2026-11-13": p.cashCents }, realized: [],
		hidden: false, photoId: p.photoId, version: 3, createdAt: T - 11 * DAY,
	});
	db.put(`leagueAccounts/${p.uid}/trades/order-0001`, { side: "buy", symbol: "NVDA", amountCents: 2_500, filledAt: T - DAY });
	db.put(`leagueAccounts/${p.uid}/daily/2026-11-13`, { dayKey: "2026-11-13", valueCents: p.cashCents });
	db.put(`leaguePhotos/${p.photoId}`, { uid: p.uid, contentType: "image/jpeg", bytes: Buffer.from([0xff, 0xd8, 0xff, 0xd9]), width: 1, height: 1, createdAt: T - DAY });
	db.put(`users/${p.uid}`, { uid: p.uid, email: p.email, displayName: p.name, onboardingCompleted: true });
	db.put(`users/${p.uid}/clientNotes/n1`, { note: "anything a client stores under the profile goes with it" });
	auth.add(p.uid, { email: p.email, displayName: p.name, emailVerified: true });
	auth.tokens.set(p.token, { uid: p.uid, email: p.email, email_verified: true, firebase: { sign_in_provider: "password" } });
}

/** The cached boards as the last snapshot left them: ME first, OTHER second. */
function seedBoards(): void {
	for (const period of ["week", "allTime"] as const) {
		db.put(`leagueBoards/${period}`, {
			period, kind: "intraday", dayKey: "2026-11-16", asOf: T - 15 * 60_000, computedAt: T - 14 * 60_000, nextUpdateAt: T,
			playerCount: 2, pageSize: 500, pages: 1, benchmarkPct: null, stale: false, version: 7, lastCloseDay: "2026-11-13",
		});
		db.put(`leagueBoards/${period}/pages/0`, {
			version: 7,
			rows: [ME, OTHER].map((p, i) => ({
				rank: i + 1, uid: p.uid, publicId: `p_${p.uid.slice(4)}`, name: p.name, initial: p.name[0], photo: { own: p.photoId },
				returnPct: 2 - i, picks: 0, firstTradeAtMs: T - 10 * DAY,
			})),
		});
	}
}

const rowsOf = (period: "week" | "allTime") =>
	(db.read(`leagueBoards/${period}/pages/0`)?.rows ?? []) as Array<{ rank: number; uid: string }>;

/** Every stored document that is the player's: paths holding their uid, and their photo. */
const theirs = (p: Player): string[] => db.pathsUnder("").filter((path) => path.includes(p.uid) || path.includes(p.photoId));

const everything = (p: Player): string[] => [
	`leagueAccounts/${p.uid}`,
	`leagueAccounts/${p.uid}/daily/2026-11-13`,
	`leagueAccounts/${p.uid}/trades/order-0001`,
	`leaguePhotos/${p.photoId}`,
	`users/${p.uid}`,
	`users/${p.uid}/clientNotes/n1`,
];

/**
 * The one document DELETE /api/me writes, as its first step (finish brief 4, B9): the tombstone
 * deletedAccounts/{uid} = { deletedAt }. After a delete it is all that is left with their uid in it.
 */
const tombstoneOf = (p: Player): string => `deletedAccounts/${p.uid}`;

async function buildApp() {
	vi.resetModules();
	const { meRouter } = await import("../me.js");
	const app = express();
	app.use(express.json());
	app.use("/api/me", meRouter);
	return app;
}

const del = (app: express.Express, token: string) => request(app).delete("/api/me").set("Authorization", `Bearer ${token}`);

const fault = (code: number | string, message: string) => Object.assign(new Error(message), { code });

// The first import of the route's module graph is the slow part of a cold run; pay it once.
// The league's store loads when a delete first runs (it brings the Firestore SDK), so warm it too.
beforeAll(async () => {
	await import("../me.js");
	await import("../../services/league/store.js");
}, 60_000);

beforeEach(() => {
	vi.clearAllMocks();
	h.db = db = new TracingFirestore();
	h.auth = auth = new TokenAuth();
	h.trace.length = 0;
	h.failOnce.clear();
	logged = [];
	for (const method of ["log", "info", "warn", "error"] as const) {
		vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
			logged.push(args.map((a) => (typeof a === "string" ? a : inspect(a, { depth: 6 }))).join(" "));
		});
	}
});

afterEach(() => {
	vi.restoreAllMocks();
});

// ── DELETE /api/me ────────────────────────────────────────────────────────────

describe("DELETE /api/me", () => {
	it("deletes the league data, then users/{uid}, then the Auth user, and answers 204 with no body", async () => {
		seedPlayer(ME);
		seedPlayer(OTHER);
		const app = await buildApp();
		expect(theirs(ME)).toEqual(everything(ME));

		const res = await del(app, ME.token);

		expect(res.status).toBe(204);
		expect(res.text).toBe("");
		expect(h.trace).toEqual([
			`recursiveDelete leagueAccounts/${ME.uid}`,
			`batch delete leaguePhotos/${ME.photoId}`,
			`recursiveDelete users/${ME.uid}`,
			`auth.deleteUser ${ME.uid}`,
		]);
		expect(theirs(ME)).toEqual([tombstoneOf(ME)]);
		expect(auth.users.has(ME.uid)).toBe(false);
		// Nobody else's data is touched, and nothing is logged.
		expect(theirs(OTHER)).toEqual(everything(OTHER));
		expect(auth.users.has(OTHER.uid)).toBe(true);
		expect(logged).toEqual([]);
	});

	it("is idempotent: the same request again, with the same still-valid token, answers 204 and changes nothing", async () => {
		seedPlayer(ME);
		seedPlayer(OTHER);
		const app = await buildApp();
		expect((await del(app, ME.token)).status).toBe(204);
		const left = db.pathsUnder("");
		h.trace.length = 0;

		const again = await del(app, ME.token);

		expect(again.status).toBe(204);
		expect(again.text).toBe("");
		// Every step runs again and finds nothing; the Auth user already being gone counts as done.
		expect(h.trace).toEqual([
			`recursiveDelete leagueAccounts/${ME.uid}`,
			`recursiveDelete users/${ME.uid}`,
			`auth.deleteUser ${ME.uid}`,
		]);
		expect(db.pathsUnder("")).toEqual(left);
		expect(theirs(OTHER)).toEqual(everything(OTHER));
		expect(auth.users.has(OTHER.uid)).toBe(true);
	});

	it.each([
		{
			step: "league",
			at: `batch delete leaguePhotos/${ME.photoId}`,
			error: fault(14, `14 UNAVAILABLE: commit failed for leaguePhotos owned by ${ME.uid}`),
			code: "14",
			leftAfterFailure: [tombstoneOf(ME), `leaguePhotos/${ME.photoId}`, `users/${ME.uid}`, `users/${ME.uid}/clientNotes/n1`],
		},
		{
			step: "profile",
			at: `recursiveDelete users/${ME.uid}`,
			error: fault(13, `1 delete failed. The last delete failed with: users/${ME.uid}/clientNotes/n1 (${ME.email})`),
			code: "13",
			leftAfterFailure: [tombstoneOf(ME), `users/${ME.uid}`, `users/${ME.uid}/clientNotes/n1`],
		},
		{
			step: "auth",
			at: `auth.deleteUser ${ME.uid}`,
			error: fault("auth/internal-error", `An internal error has occurred while deleting ${ME.email} (${ME.uid}).`),
			code: "auth/internal-error",
			leftAfterFailure: [tombstoneOf(ME)],
		},
	])("a failure at the $step step answers 500, stops there, and the next call resumes and finishes", async ({ step, at, error, code, leftAfterFailure }) => {
		seedPlayer(ME);
		seedPlayer(OTHER);
		h.failOnce.set(at, error);
		const app = await buildApp();

		const failed = await del(app, ME.token);

		expect(failed.status).toBe(500);
		expect(failed.body).toEqual({ error: "Failed to delete account", code: "internal" });
		// The run stopped at the failed operation: nothing after it ran, so the Auth user (the
		// caller's way back in) is still there, and only the steps before it are done.
		expect(h.trace[h.trace.length - 1]).toBe(at);
		expect(theirs(ME)).toEqual(leftAfterFailure);
		expect(auth.users.has(ME.uid)).toBe(true);
		// The log names the step and the error's code, never the uid, the email or the error's message.
		expect(logged).toEqual([`[Account] DELETE /api/me failed: Account deletion stopped at the ${step} step (${code})`]);
		expect(logged.join("\n")).not.toContain(ME.uid);
		expect(logged.join("\n")).not.toContain(ME.email);

		const resumed = await del(app, ME.token);

		expect(resumed.status).toBe(204);
		expect(theirs(ME)).toEqual([tombstoneOf(ME)]);
		expect(auth.users.has(ME.uid)).toBe(false);
		expect(h.trace.slice(-2)).toEqual([`recursiveDelete users/${ME.uid}`, `auth.deleteUser ${ME.uid}`]);
		expect(theirs(OTHER)).toEqual(everything(OTHER));
		expect(auth.users.has(OTHER.uid)).toBe(true);
	});

	it("needs a verified sign-in: no token or a bad one is 401, an unverified new account 403, and nothing is deleted", async () => {
		seedPlayer(ME);
		const newcomer = "uid-Unverified0001";
		auth.add(newcomer, { email: "new.person@example.com", metadata: { creationTime: new Date(T - DAY).toUTCString() } });
		auth.tokens.set("id-token-newcomer", { uid: newcomer, email: "new.person@example.com", email_verified: false, firebase: { sign_in_provider: "password" } });
		db.put(`users/${newcomer}`, { uid: newcomer, onboardingCompleted: false });
		const app = await buildApp();
		const before = db.pathsUnder("");

		const anonymous = await request(app).delete("/api/me");
		expect(anonymous.status).toBe(401);
		expect(anonymous.body).toEqual({ error: "Missing or invalid authorization header" });
		expect((await del(app, "not-a-real-token")).status).toBe(401);
		const unverified = await del(app, "id-token-newcomer");
		expect(unverified.status).toBe(403);
		expect(unverified.body).toEqual({ error: "Email not verified", code: "email_not_verified" });

		expect(h.trace).toEqual([]);
		expect(db.pathsUnder("")).toEqual(before);
		expect(auth.users.has(ME.uid)).toBe(true);
		expect(auth.users.has(newcomer)).toBe(true);
	});

	it("is limited like the league's other signed-in writes: 10 a minute per player", async () => {
		seedPlayer(ME);
		seedPlayer(OTHER);
		const app = await buildApp();
		for (let i = 0; i < 10; i++) expect((await del(app, ME.token)).status).toBe(204);
		const operations = h.trace.length;

		const limited = await del(app, ME.token);

		expect(limited.status).toBe(429);
		expect(limited.body).toEqual({ error: "Too many requests, please try again later." });
		expect(h.trace).toHaveLength(operations); // refused before any delete
		// Another player has their own budget.
		expect((await del(app, OTHER.token)).status).toBe(204);
		expect(theirs(OTHER)).toEqual([tombstoneOf(OTHER)]);
	});
});

// ── The account's Playground questions (finish brief 4b, B10) ─────────────────

// routes/playground.ts keeps each day's generated questions in playgroundCache/{uid}_{dayKey}.
// They are the account's own content, not the activity records the owner chose to keep, so they
// go with the account, in the profile step (lead ruling D16, 2026-11-21).
describe("DELETE /api/me and the account's Playground questions (playgroundCache/{uid}_{dayKey})", () => {
	/** As routes/playground.ts stores a day: an array of generated questions per type. */
	const questionsOf = (dayKey: string) => ({
		battle: [{ id: `gen-battle-${dayKey}-1`, tickerA: "NVDA", tickerB: "AMD", category: "Chips", higherWins: true, xp: 10 }],
	});

	const playgroundDoc = (uid: string, dayKey: string): string => `playgroundCache/${uid}_${dayKey}`;

	function seedPlayground(uid: string, dayKeys: string[]): string[] {
		return dayKeys.map((dayKey) => {
			const path = playgroundDoc(uid, dayKey);
			db.put(path, questionsOf(dayKey));
			return path;
		});
	}

	/** `count` ET day keys as the apps send them, one a day from `first`. */
	const daysFrom = (first: string, count: number): string[] =>
		Array.from({ length: count }, (_, i) => new Date(Date.parse(`${first}T12:00:00.000Z`) + i * DAY).toISOString().slice(0, 10));

	// Other accounts whose ids a careless prefix match would take for ME's.
	const LONGER = `${ME.uid}9`; // ME's uid is a prefix of this uid
	const SHORTER = ME.uid.slice(0, -1); // this uid is a prefix of ME's
	const UNDERSCORED = `${ME.uid}_twin`; // starts with "{ME's uid}_": its ids are "{ME's uid}_twin_{dayKey}"

	const playgroundLeft = (): string[] => db.pathsUnder("playgroundCache/");
	const playgroundBatches = (): string[][] =>
		h.trace.filter((t) => t.startsWith("batch delete playgroundCache/")).map((t) => t.slice("batch delete ".length).split(" "));
	/** How many ids each playgroundCache query brought back, in order: what the delete reads. */
	const playgroundReads = (): number[] => db.queries.filter((q) => q.collection === "playgroundCache").map((q) => q.returned);

	it("go in the profile step, after users/{uid} and before the Auth user: every day of theirs, and nobody else's", async () => {
		seedPlayer(ME);
		seedPlayer(OTHER);
		const mine = seedPlayground(ME.uid, ["2026-11-14", "2026-11-15", "2026-11-16", "2026-W47"]);
		const kept = [
			...seedPlayground(OTHER.uid, ["2026-11-16"]),
			...seedPlayground(LONGER, ["2026-11-15", "2026-11-16"]),
			...seedPlayground(SHORTER, ["2026-11-16"]),
			...seedPlayground(UNDERSCORED, ["2026-11-16"]),
		].sort();
		const keptData = kept.map((path) => db.read(path));
		const app = await buildApp();

		const res = await del(app, ME.token);

		expect(res.status).toBe(204);
		expect(h.trace).toEqual([
			`recursiveDelete leagueAccounts/${ME.uid}`,
			`batch delete leaguePhotos/${ME.photoId}`,
			`recursiveDelete users/${ME.uid}`,
			`batch delete ${mine.join(" ")}`,
			`auth.deleteUser ${ME.uid}`,
		]);
		// Every other account's questions are still there, byte for byte, the neighbouring uids included.
		expect(playgroundLeft()).toEqual(kept);
		expect(kept.map((path) => db.read(path))).toEqual(keptData);
		// One query, which read ME's four ids and the one other id that starts with "{ME's uid}_".
		expect(playgroundReads()).toEqual([5]);
		expect(theirs(OTHER)).toEqual([...everything(OTHER), playgroundDoc(OTHER.uid, "2026-11-16")].sort());
		expect(auth.users.has(OTHER.uid)).toBe(true);
		expect(logged).toEqual([]);
	});

	it("are gone after the first call: a repeat finds none, deletes nothing more and answers 204", async () => {
		seedPlayer(ME);
		seedPlayer(OTHER);
		seedPlayground(ME.uid, ["2026-11-15", "2026-11-16"]);
		const others = [...seedPlayground(OTHER.uid, ["2026-11-16"]), ...seedPlayground(LONGER, ["2026-11-16"])].sort();
		const app = await buildApp();
		expect((await del(app, ME.token)).status).toBe(204);
		expect(playgroundLeft()).toEqual(others);
		expect(playgroundReads()).toEqual([2]);
		const left = db.pathsUnder("");
		h.trace.length = 0;
		db.queries.length = 0;

		const again = await del(app, ME.token);

		expect(again.status).toBe(204);
		expect(again.text).toBe("");
		expect(h.trace).toEqual([
			`recursiveDelete leagueAccounts/${ME.uid}`,
			`recursiveDelete users/${ME.uid}`,
			`auth.deleteUser ${ME.uid}`,
		]);
		expect(db.pathsUnder("")).toEqual(left);
		expect(playgroundReads()).toEqual([0]); // one empty query: a repeat costs one read
	});

	it("go 450 to a batch, however many days there are (a Firestore batch takes at most 500 writes)", async () => {
		seedPlayer(ME);
		seedPlayer(OTHER);
		const days = daysFrom("2024-02-20", 1000); // nearly three years of daily Playground
		const mine = seedPlayground(ME.uid, days);
		const others = [...seedPlayground(OTHER.uid, days.slice(-3)), ...seedPlayground(LONGER, days.slice(-3))].sort();
		const app = await buildApp();

		expect((await del(app, ME.token)).status).toBe(204);

		const batches = playgroundBatches();
		expect(batches.map((batch) => batch.length)).toEqual([450, 450, 100]);
		expect(batches.flat()).toEqual(mine); // each one once, in id order
		expect(playgroundReads()).toEqual([450, 450, 100]);
		expect(playgroundLeft()).toEqual(others);
		expect(auth.users.has(ME.uid)).toBe(false);
	});

	it("look past a full page of ids that start with \"{uid}_\" but are another account's, and leave those alone", async () => {
		seedPlayer(ME);
		seedPlayer(OTHER);
		// The uid "{ME's uid}_0" has ids "{ME's uid}_0_{dayKey}": inside ME's id range, sorted before ME's own,
		// more than a page of them.
		const twins = seedPlayground(`${ME.uid}_0`, daysFrom("2025-08-01", 460));
		const mine = seedPlayground(ME.uid, ["2026-11-15", "2026-11-16"]);
		const app = await buildApp();

		expect((await del(app, ME.token)).status).toBe(204);

		expect(playgroundBatches()).toEqual([mine]);
		expect(playgroundReads()).toEqual([450, 12]); // a full page of the twin account's ids, then its last 10 and ME's 2
		expect(playgroundLeft()).toEqual(twins);
		expect(auth.users.has(ME.uid)).toBe(false);
	});

	it("leave the kept activity records as they are: sessions/{uid}_{date}, of the same id shape, swipes and events", async () => {
		// The owner keeps these, still linked to the account (2026-11-21: "Keep, still linked"; finish brief 4 answer 3,
		// brief 4b D16). routes/me.ts logs a day as sessions/{uid}_{date}, the very id shape of playgroundCache/{uid}_{dayKey},
		// so an id range sent to the wrong collection, or to one more, would take them.
		seedPlayer(ME);
		seedPlayer(OTHER);
		const mine = seedPlayground(ME.uid, ["2026-11-15", "2026-11-16"]);
		for (const p of [ME, OTHER]) {
			for (const date of ["2026-11-15", "2026-11-16"]) db.put(`sessions/${p.uid}_${date}`, { uid: p.uid, date });
			await db.collection("swipes").add({ uid: p.uid, brandId: "nvidia", direction: "right", timestamp: "2026-11-16T15:00:00.000Z", ticker: "NVDA" });
			await db.collection("events").add({ uid: p.uid, type: "intel_card_view", timestamp: "2026-11-16T15:01:00.000Z", ticker: "NVDA" });
		}
		const activity = (): string[] => ["sessions/", "swipes/", "events/"].flatMap((prefix) => db.pathsUnder(prefix));
		const kept = activity();
		const keptData = kept.map((path) => db.read(path));
		expect(kept).toHaveLength(8);
		const app = await buildApp();

		expect((await del(app, ME.token)).status).toBe(204);

		expect(playgroundBatches()).toEqual([mine]);
		// Every activity record is still there, byte for byte, ME's included; the delete neither read nor wrote any of them.
		expect(activity()).toEqual(kept);
		expect(kept.map((path) => db.read(path))).toEqual(keptData);
		expect(db.queries.filter((q) => ["sessions", "swipes", "events"].includes(q.collection))).toEqual([]);
		expect(h.trace.filter((t) => /\b(?:sessions|swipes|events)\//.test(t))).toEqual([]);
		// What is left with ME's uid in its path: the tombstone and the days ME visited.
		expect(theirs(ME)).toEqual([tombstoneOf(ME), `sessions/${ME.uid}_2026-11-15`, `sessions/${ME.uid}_2026-11-16`]);
		expect(auth.users.has(ME.uid)).toBe(false);
	});

	it("a batch that fails answers 500 at the profile step with the Auth user kept, and the repeat finishes", async () => {
		seedPlayer(ME);
		seedPlayer(OTHER);
		const mine = seedPlayground(ME.uid, ["2026-11-15", "2026-11-16"]);
		const others = seedPlayground(OTHER.uid, ["2026-11-16"]);
		h.failOnce.set(`batch delete ${mine.join(" ")}`, fault(14, `14 UNAVAILABLE: commit failed for ${mine.join(", ")}`));
		const app = await buildApp();

		const failed = await del(app, ME.token);

		expect(failed.status).toBe(500);
		expect(failed.body).toEqual({ error: "Failed to delete account", code: "internal" });
		expect(h.trace.slice(-2)).toEqual([`recursiveDelete users/${ME.uid}`, `batch delete ${mine.join(" ")}`]);
		// A batch is all or nothing; the Auth user, the caller's way back in, is still there.
		expect(playgroundLeft()).toEqual([...mine, ...others].sort());
		expect(db.read(`users/${ME.uid}`)).toBeUndefined();
		expect(auth.users.has(ME.uid)).toBe(true);
		expect(logged).toEqual(["[Account] DELETE /api/me failed: Account deletion stopped at the profile step (14)"]);
		expect(logged.join("\n")).not.toContain(ME.uid);

		const resumed = await del(app, ME.token);

		expect(resumed.status).toBe(204);
		expect(h.trace.slice(-2)).toEqual([`batch delete ${mine.join(" ")}`, `auth.deleteUser ${ME.uid}`]);
		expect(playgroundLeft()).toEqual(others);
		expect(auth.users.has(ME.uid)).toBe(false);
	});
});

// ── The stored boards ─────────────────────────────────────────────────────────

describe("after DELETE /api/me, the stored boards", () => {
	// Loading the snapshot module takes seconds cold (the Firestore SDK, and the brand catalog
	// through the ledger): load it once here. It keeps working after buildApp resets the module
	// registry, since its Firestore and Auth are the lazy proxies onto this test's fakes.
	let runSnapshot: typeof import("../../services/league/snapshot.js").runSnapshot;
	beforeAll(async () => {
		({ runSnapshot } = await import("../../services/league/snapshot.js"));
	}, 60_000);

	it("lose the player's rows at once, not at the next snapshot, and the next snapshot ranks only the players left", async () => {
		// A delete after Friday's close would otherwise stay listed until Monday's first run.
		seedPlayer(ME);
		seedPlayer(OTHER);
		seedBoards();
		const app = await buildApp();

		expect((await del(app, ME.token)).status).toBe(204);

		for (const period of ["week", "allTime"] as const) {
			expect(rowsOf(period).map((r) => [r.rank, r.uid])).toEqual([[1, OTHER.uid]]);
			const root = db.read(`leagueBoards/${period}`);
			expect(root).toMatchObject({ playerCount: 1, pages: 1, kind: "intraday", dayKey: "2026-11-16", lastCloseDay: "2026-11-13" });
			expect(root?.version as number).toBeGreaterThan(7); // every instance reloads the board
		}
		// Nothing of theirs is left anywhere, the boards included (the tombstone holds no more than its time).
		expect(theirs(ME)).toEqual([tombstoneOf(ME)]);
		expect(JSON.stringify([...db.docs.values()])).not.toContain(ME.uid);
		expect(JSON.stringify([...db.docs.values()])).not.toContain(ME.photoId);
		expect(logged).toEqual([]);

		h.getQuote.mockResolvedValue({ symbol: "SPY", price: 600, change: 1, changePct: 0.17, prevClose: 599, tradeTime: T - 5_000, fetchedAt: T, source: "finnhub" });
		expect(await runSnapshot("intraday", new Date(T))).toMatchObject({ ran: true, kind: "intraday", players: 1 });

		expect(rowsOf("week").map((r) => [r.rank, r.uid])).toEqual([[1, OTHER.uid]]);
		expect(rowsOf("allTime").map((r) => [r.rank, r.uid])).toEqual([[1, OTHER.uid]]);
		expect(db.read("leagueBoards/week")).toMatchObject({ playerCount: 1 });
		expect(theirs(ME)).toEqual([tombstoneOf(ME)]); // the snapshot wrote nothing back for them
	});

	it("are stripped by a repeat too, when the first call was cut off after the account went", async () => {
		// The retry promise: a 500 part-way, then the same request again finishes everything.
		seedPlayer(ME);
		seedPlayer(OTHER);
		seedBoards();
		h.failOnce.set(`recursiveDelete leagueAccounts/${ME.uid}`, fault(4, "4 DEADLINE_EXCEEDED"));
		const app = await buildApp();

		expect((await del(app, ME.token)).status).toBe(500);
		// The account doc and the board rows went together; what is under the account is still there.
		expect(rowsOf("week").map((r) => r.uid)).toEqual([OTHER.uid]);
		expect(theirs(ME)).toEqual([tombstoneOf(ME), ...everything(ME).filter((path) => path !== `leagueAccounts/${ME.uid}`)]);
		expect(auth.users.has(ME.uid)).toBe(true);

		expect((await del(app, ME.token)).status).toBe(204);
		expect(theirs(ME)).toEqual([tombstoneOf(ME)]);
		expect(rowsOf("allTime").map((r) => [r.rank, r.uid])).toEqual([[1, OTHER.uid]]);
		expect(auth.users.has(ME.uid)).toBe(false);
	});
});

// ── What reaches the log ──────────────────────────────────────────────────────

describe("errorCode", () => {
	it("passes fixed error vocabularies through and nothing that could be a path or an address", async () => {
		const { errorCode } = await import("../../services/accountDeletion.js");
		expect(errorCode(fault(14, "UNAVAILABLE"))).toBe("14");
		expect(errorCode(fault("auth/user-not-found", "gone"))).toBe("auth/user-not-found");
		expect(errorCode(fault("ECONNRESET", "socket hang up"))).toBe("ECONNRESET");
		expect(errorCode(fault(`users/${ME.uid}`, "x"))).toBe("Error");
		expect(errorCode(fault(ME.email, "x"))).toBe("Error");
		expect(errorCode(new TypeError(`cannot read ${ME.uid}`))).toBe("TypeError");
		expect(errorCode(`a thrown string with ${ME.email}`)).toBe("unknown");
		expect(errorCode(null)).toBe("unknown");
	});
});
