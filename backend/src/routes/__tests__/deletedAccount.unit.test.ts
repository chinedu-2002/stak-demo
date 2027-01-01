import { inspect } from "node:util";
import express from "express";
import request from "supertest";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { FakeAuth, FakeBatch, FakeFirestore, makeJpeg, type FakeDocRef, type FakeDocSnapshot } from "../../services/__tests__/leagueFakes.js";

// Finish brief 4, B9 (owner answer 5, 2026-11-21: "Server check so an open website tab can't bring
// back a deleted account?" - "yes"). After DELETE /api/me, a request that carries the account's
// still-valid ID token (a website left open in a tab; a token lives up to an hour) creates, changes
// and adds nothing for that uid on any route that writes for the caller, and answers 401
// { error, code: "account_deleted" }. Through the real routers and the real authMiddleware (only its
// token check is faked), against in-memory Firestore and Auth: no network (quotes, the Gemini and
// Finnhub keys and the shared cache are mocked, and fetch refuses), no real account, no email.
const h = vi.hoisted(() => ({
	db: undefined as unknown as import("../../services/__tests__/leagueFakes.js").FakeFirestore,
	auth: undefined as unknown as import("../../services/__tests__/leagueFakes.js").FakeAuth,
	trace: [] as string[],
	failOnce: new Map<string, Error>(),
	cacheWrites: [] as string[],
	getQuote: vi.fn(),
}));

vi.mock("../../firebaseAdmin.js", async () => {
	const { lazyProxy } = await import("../../services/__tests__/leagueFakes.js");
	return { adminDb: lazyProxy(() => h.db), adminAuth: lazyProxy(() => h.auth) };
});

vi.mock("../../services/finnhubService.js", () => ({
	getQuote: (...args: unknown[]) => h.getQuote(...args),
	getUsMarketStatus: async () => null,
	getFinnhubKeys: () => [],
}));

vi.mock("../../services/geminiService.js", () => ({ getGeminiKeys: () => [] }));

// The shared cache (Redis, else memory): a deleted account's request writes nothing there either.
vi.mock("../../lib/cache.js", () => ({
	cacheGet: async () => null,
	cacheSet: async (key: string) => {
		h.cacheWrites.push(key);
	},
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

/** The tombstone's create and every delete land in the trace; tombstone reads are counted. */
class TracingFirestore extends FakeFirestore {
	readonly tombstoneReads: string[] = [];

	batch(): FakeBatch {
		return new TracingBatch(this);
	}

	async recursiveDelete(ref: FakeDocRef): Promise<void> {
		traced(`recursiveDelete ${ref.path}`);
		return super.recursiveDelete(ref);
	}

	applyCreate(path: string, data: Record<string, unknown>): void {
		traced(`create ${path}`);
		super.applyCreate(path, data);
	}

	snapshot(ref: FakeDocRef): FakeDocSnapshot {
		if (ref.path.startsWith("deletedAccounts/")) this.tombstoneReads.push(ref.path);
		return super.snapshot(ref);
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
	readonly claimsSet: Array<{ uid: string; claims: Record<string, unknown> }> = [];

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

	async setCustomUserClaims(uid: string, claims: Record<string, unknown>): Promise<void> {
		if (!this.users.has(uid)) {
			throw Object.assign(new Error("There is no user record corresponding to the provided identifier."), { code: "auth/user-not-found" });
		}
		this.claimsSet.push({ uid, claims });
	}
}

const T = Date.parse("2026-11-16T19:45:00.000Z"); // Monday 14:45 ET: the market is open
const MIN = 60_000;
const DAY = 86_400_000;
const TODAY = "2026-11-16";

interface Player {
	uid: string;
	email: string;
	token: string;
	name: string;
	photoId: string;
}

const ME: Player = {
	uid: "uid-Qm7Xk2Lp9Rt4", email: "emeka.okafor@example.com", token: "id-token-emeka", name: "Emeka Okafor",
	photoId: "ph_EmekaPhoto0000000001",
};
const OTHER: Player = {
	uid: "uid-Zr0LmX4aHq2W", email: "maya.adeyemi@example.com", token: "id-token-maya", name: "Maya Adeyemi",
	photoId: "ph_MayaPhoto00000000002",
};

let db: TracingFirestore;
let auth: TokenAuth;
let logged: string[] = [];

/** A verified player with a league account, a photo, a users/{uid} profile and an Auth user. */
function seedPlayer(p: Player): void {
	db.put(`leagueAccounts/${p.uid}`, {
		uid: p.uid, publicId: `p_${p.uid.slice(4)}`, startingCashCents: 1_000_000, cashCents: 1_000_000, positions: {},
		tradeCount: 1, firstTradeAt: T - 10 * DAY, lastTradeAt: T - DAY, closes: { "2026-11-13": 1_000_000 }, realized: [],
		hidden: false, photoId: p.photoId, version: 3, createdAt: T - 11 * DAY,
	});
	db.put(`leagueAccounts/${p.uid}/trades/order-0001`, { side: "buy", symbol: "NVDA", amountCents: 2_500, filledAt: T - DAY });
	db.put(`leaguePhotos/${p.photoId}`, { uid: p.uid, contentType: "image/jpeg", bytes: Buffer.from([0xff, 0xd8, 0xff, 0xd9]), width: 1, height: 1, createdAt: T - DAY });
	db.put(`users/${p.uid}`, { uid: p.uid, email: p.email, displayName: p.name, onboardingCompleted: true });
	auth.add(p.uid, { email: p.email, displayName: p.name, emailVerified: true });
	auth.tokens.set(p.token, { uid: p.uid, email: p.email, email_verified: true, firebase: { sign_in_provider: "password" } });
}

/** Every stored document that is the player's: paths holding their uid, and their photo. */
const theirs = (p: Player): string[] => db.pathsUnder("").filter((path) => path.includes(p.uid) || path.includes(p.photoId));

const tombstoneOf = (p: Player): string => `deletedAccounts/${p.uid}`;

/** Everything stored, every byte included, to compare before and after a request. */
const stored = (): string => JSON.stringify([...db.docs.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)));

/** The app as src/index.ts mounts it (no per-IP limiter), from a fresh module graph: one server instance. */
async function buildApp() {
	vi.resetModules();
	const [{ meRouter }, { swipeRouter }, { playgroundRouter }, { dailyBriefRouter }, { mountLeague }] = await Promise.all([
		import("../me.js"),
		import("../swipe.js"),
		import("../playground.js"),
		import("../dailyBrief.js"),
		import("../league.js"),
	]);
	const app = express();
	app.use(express.json({ limit: "1mb" }));
	app.use("/api/me", meRouter);
	app.use("/api/swipe", swipeRouter);
	app.use("/api/playground", playgroundRouter);
	app.use("/api/daily-brief", dailyBriefRouter);
	const pass: express.RequestHandler = (_req, _res, next) => next();
	mountLeague(app, { publicLimiter: pass, authLimiter: pass });
	return app;
}

const del = (app: express.Express, token: string) => request(app).delete("/api/me").set("Authorization", `Bearer ${token}`);

const fault = (code: number | string, message: string) => Object.assign(new Error(message), { code });

interface Write {
	route: string;
	body?: Record<string, unknown>;
	/** What the route answers an account in use here (no quote key, no Gemini key): it ran. */
	ok: number;
}

/** Every route that writes for the caller (finish brief 4, B9). */
const WRITES: Write[] = [
	{ route: "GET /api/me", ok: 200 },
	{ route: "PUT /api/me", body: { displayName: "Emeka", onboardingCompleted: true, preferences: { interests: ["tech"] } }, ok: 200 },
	{ route: "PUT /api/me/stak", body: { brandIds: ["nvda", "aapl"] }, ok: 200 },
	{ route: "PUT /api/me/passed", body: { entries: [{ id: "tsla", at: T }] }, ok: 200 },
	{ route: "PUT /api/me/intel-state", body: { lastDate: TODAY, queue: ["card-1"], readIds: [] }, ok: 200 },
	{ route: "POST /api/me/swipes/increment", body: { todayKey: TODAY }, ok: 200 },
	{ route: "PUT /api/me/deck-order", body: { order: ["nvda", "aapl"] }, ok: 200 },
	{ route: "POST /api/swipe", body: { brandId: "nvda", direction: "right", ticker: "NVDA", todayKey: TODAY }, ok: 200 },
	{ route: "POST /api/swipe/event", body: { type: "learn_more", brandId: "nvda", ticker: "NVDA", todayKey: TODAY }, ok: 200 },
	{ route: "POST /api/playground/generate", body: { dayKey: TODAY, tier: 1, type: "battle" }, ok: 503 },
	{ route: "GET /api/daily-brief", ok: 200 },
	{ route: "GET /api/daily-brief/generated-lesson", ok: 200 },
	{ route: "POST /api/league/orders", body: { clientOrderId: "order-from-open-tab-0001", side: "buy", symbol: "NVDA", amount: 25 }, ok: 200 },
	{ route: "PUT /api/league/me/profile", body: { displayName: "Emeka Okafor" }, ok: 200 },
	{ route: "PUT /api/league/me/photo", body: { contentType: "image/jpeg", data: makeJpeg(64, 64).toString("base64") }, ok: 200 },
	{ route: "DELETE /api/league/me/photo", ok: 200 },
];

function send(app: express.Express, write: Write, token: string) {
	const [method, path] = write.route.split(" ") as ["GET" | "PUT" | "POST" | "DELETE", string];
	const agent = request(app);
	const req = method === "GET" ? agent.get(path) : method === "PUT" ? agent.put(path) : method === "POST" ? agent.post(path) : agent.delete(path);
	req.set("Authorization", `Bearer ${token}`);
	return write.body ? req.send(write.body) : req;
}

const ACCOUNT_DELETED = { error: "Account deleted", code: "account_deleted" };

// The first import of the routers' module graph (the Firestore SDK, the brand catalog) is the slow part of a cold run.
beforeAll(async () => {
	await Promise.all([import("../me.js"), import("../league.js"), import("../dailyBrief.js"), import("firebase-admin/firestore")]);
}, 60_000);

beforeEach(() => {
	vi.clearAllMocks();
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(T);
	vi.stubEnv("LEAGUE_SNAPSHOTS", "off"); // no board recompute started by a read
	vi.stubGlobal("fetch", vi.fn(async () => {
		throw new Error("No network in these tests");
	}));
	h.db = db = new TracingFirestore();
	h.auth = auth = new TokenAuth();
	h.trace.length = 0;
	h.failOnce.clear();
	h.cacheWrites.length = 0;
	h.getQuote.mockImplementation(async (symbol: string) => {
		const price = ({ NVDA: 122.1, SPY: 600 } as Record<string, number>)[symbol];
		return price === undefined ? null : { symbol, price, change: 1, changePct: 0.8, prevClose: price - 1, tradeTime: T - 3_000, fetchedAt: T, source: "finnhub" };
	});
	logged = [];
	for (const method of ["log", "info", "warn", "error"] as const) {
		vi.spyOn(console, method).mockImplementation((...args: unknown[]) => {
			logged.push(args.map((a) => (typeof a === "string" ? a : inspect(a, { depth: 4 }))).join(" "));
		});
	}
	seedPlayer(ME);
	seedPlayer(OTHER);
});

afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
	vi.unstubAllEnvs();
	vi.restoreAllMocks();
});

// ── DELETE /api/me writes the tombstone first ──────────────────────────────────

describe("DELETE /api/me and the tombstone", () => {
	it("writes deletedAccounts/{uid} = { deletedAt } as its first step, before anything is deleted", async () => {
		const app = await buildApp();

		const res = await del(app, ME.token);

		expect(res.status).toBe(204);
		expect(h.trace).toEqual([
			`create ${tombstoneOf(ME)}`,
			`recursiveDelete leagueAccounts/${ME.uid}`,
			`batch delete leaguePhotos/${ME.photoId}`,
			`recursiveDelete users/${ME.uid}`,
			`auth.deleteUser ${ME.uid}`,
		]);
		expect(theirs(ME)).toEqual([tombstoneOf(ME)]);
		const tombstone = db.read(tombstoneOf(ME)) ?? {};
		expect(Object.keys(tombstone)).toEqual(["deletedAt"]);
		expect((tombstone.deletedAt as Date).getTime()).toBe(T);
		expect(JSON.stringify(tombstone)).not.toContain(ME.email);
	});

	it("deletes nothing when the tombstone cannot be written: 500, the account goes on, and a retry starts over", async () => {
		h.failOnce.set(`create ${tombstoneOf(ME)}`, fault(14, `14 UNAVAILABLE: could not write ${tombstoneOf(ME)}`));
		const app = await buildApp();
		const before = stored();

		const failed = await del(app, ME.token);

		expect(failed.status).toBe(500);
		expect(failed.body).toEqual({ error: "Failed to delete account", code: "internal" });
		expect(h.trace).toEqual([`create ${tombstoneOf(ME)}`]);
		expect(stored()).toBe(before);
		expect(auth.users.has(ME.uid)).toBe(true);
		expect(logged).toEqual(["[Account] DELETE /api/me failed: Account deletion stopped at the tombstone step (14)"]);
		expect(logged.join("\n")).not.toContain(ME.uid);
		expect(logged.join("\n")).not.toContain(ME.email);
		// Not taken for deleted: the account still writes.
		const saved = await request(app).put("/api/me/stak").set("Authorization", `Bearer ${ME.token}`).send({ brandIds: ["nvda"] });
		expect(saved.status).toBe(200);
		expect(db.read(`users/${ME.uid}`)?.stakBrandIds).toEqual(["nvda"]);

		const retried = await del(app, ME.token);

		expect(retried.status).toBe(204);
		expect(theirs(ME)).toEqual([tombstoneOf(ME)]);
	});

	it("a repeat still runs every step, keeps the first tombstone, and answers 204, here and on another instance", async () => {
		const app = await buildApp();
		expect((await del(app, ME.token)).status).toBe(204);
		vi.setSystemTime(T + 5 * MIN);
		h.trace.length = 0;

		const again = await del(app, ME.token);

		expect(again.status).toBe(204);
		expect(h.trace).toEqual([
			`create ${tombstoneOf(ME)}`, // already there: kept as it was
			`recursiveDelete leagueAccounts/${ME.uid}`,
			`recursiveDelete users/${ME.uid}`,
			`auth.deleteUser ${ME.uid}`,
		]);
		expect((db.read(tombstoneOf(ME))?.deletedAt as Date).getTime()).toBe(T);

		const elsewhere = await buildApp();
		expect((await del(elsewhere, ME.token)).status).toBe(204);
		expect(theirs(ME)).toEqual([tombstoneOf(ME)]);
		expect(theirs(OTHER)).toContain(`users/${OTHER.uid}`);
		expect(logged).toEqual([]);
	});

	it("when a later step fails, the account still takes no writes, and the repeat finishes", async () => {
		h.failOnce.set(`recursiveDelete users/${ME.uid}`, fault(13, "13 INTERNAL"));
		const app = await buildApp();

		expect((await del(app, ME.token)).status).toBe(500);
		expect(theirs(ME)).toEqual([tombstoneOf(ME), `users/${ME.uid}`]);
		const before = stored();

		for (const route of ["GET /api/me", "PUT /api/me", "POST /api/league/orders"]) {
			const res = await send(app, WRITES.find((w) => w.route === route)!, ME.token);
			expect(res.status).toBe(401);
			expect(res.body).toEqual(ACCOUNT_DELETED);
		}
		expect(stored()).toBe(before);
		expect(auth.claimsSet).toEqual([]);

		expect((await del(app, ME.token)).status).toBe(204);
		expect(theirs(ME)).toEqual([tombstoneOf(ME)]);
		expect(auth.users.has(ME.uid)).toBe(false);
	});
});

// ── Every route that writes for the caller ────────────────────────────────────

describe("after DELETE /api/me, the deleted account's still-valid token", () => {
	it.each(WRITES)("on $route answers 401 account_deleted and writes nothing", async (write) => {
		const app = await buildApp();
		expect((await del(app, ME.token)).status).toBe(204);
		const before = stored();
		const authUpdates = auth.updates.length;
		h.trace.length = 0;
		h.cacheWrites.length = 0;

		const res = await send(app, write, ME.token);

		expect(res.status).toBe(401);
		expect(res.headers["content-type"]).toMatch(/^application\/json/);
		expect(res.body).toEqual(ACCOUNT_DELETED);
		expect(stored()).toBe(before);
		expect(theirs(ME)).toEqual([tombstoneOf(ME)]);
		expect(auth.users.has(ME.uid)).toBe(false);
		expect(auth.updates).toHaveLength(authUpdates);
		expect(auth.claimsSet).toEqual([]);
		expect(h.cacheWrites).toEqual([]);
		expect(h.trace).toEqual([]);
	});

	it("is refused by another instance too, which reads the tombstone", async () => {
		const deleting = await buildApp();
		expect((await del(deleting, ME.token)).status).toBe(204);
		const before = stored();

		const elsewhere = await buildApp(); // a fresh process: nothing cached
		const res = await request(elsewhere).get("/api/me").set("Authorization", `Bearer ${ME.token}`);

		expect(res.status).toBe(401);
		expect(res.body).toEqual(ACCOUNT_DELETED);
		expect(db.tombstoneReads).toEqual([tombstoneOf(ME)]);
		expect(stored()).toBe(before);
	});

	it("is not refused on the reads, which answer as for an empty account and write nothing", async () => {
		const app = await buildApp();
		expect((await del(app, ME.token)).status).toBe(204);
		const before = stored();
		const get = (path: string) => request(app).get(path).set("Authorization", `Bearer ${ME.token}`);

		expect((await get("/api/me/stak")).body).toEqual({ brandIds: [] });
		expect((await get("/api/me/deck-order")).body).toEqual({ order: [] });
		const league = await get("/api/league/me");
		expect(league.status).toBe(200);
		expect(league.body).toMatchObject({ joined: false, positions: [] });
		expect(stored()).toBe(before);
	});
});

// ── Normal users ──────────────────────────────────────────────────────────────

describe("an account in use", () => {
	it.each(WRITES)("goes through on $route, as before, while another account is deleted", async (write) => {
		const app = await buildApp();
		expect((await del(app, ME.token)).status).toBe(204);

		const res = await send(app, write, OTHER.token);

		expect(res.body).not.toEqual(ACCOUNT_DELETED);
		expect(res.status, logged.join("\n")).toBe(write.ok);
		expect(theirs(OTHER)).toContain(`users/${OTHER.uid}`);
		expect(auth.users.has(OTHER.uid)).toBe(true);
	});

	it("writes where it wrote before: a profile, a swipe, an order", async () => {
		const app = await buildApp();
		const as = (r: request.Test) => r.set("Authorization", `Bearer ${OTHER.token}`);

		expect((await as(request(app).put("/api/me/stak")).send({ brandIds: ["nvda"] })).status).toBe(200);
		expect((await as(request(app).post("/api/swipe")).send({ brandId: "nvda", direction: "right", todayKey: TODAY })).status, logged.join("\n")).toBe(200);
		const order = await as(request(app).post("/api/league/orders")).send({ clientOrderId: "order-in-use-0001", side: "buy", symbol: "NVDA", amount: 25 });

		expect(order.status).toBe(200);
		expect(order.body.account).toMatchObject({ cash: 9975, tradeCount: 2 });
		expect(db.read(`users/${OTHER.uid}`)?.stakBrandIds).toEqual(["nvda"]);
		expect(db.pathsUnder("swipes/").map((p) => db.read(p)?.uid)).toEqual([OTHER.uid]);
		expect(db.pathsUnder(`leagueAccounts/${OTHER.uid}/trades/`)).toContain(`leagueAccounts/${OTHER.uid}/trades/order-in-use-0001`);
		// One tombstone read for the account, then its alive answer is reused.
		expect(db.tombstoneReads).toEqual([tombstoneOf(OTHER)]);
	});
});
