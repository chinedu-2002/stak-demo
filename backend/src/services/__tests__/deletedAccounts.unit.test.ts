import { inspect } from "node:util";
import express from "express";
import request from "supertest";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { AuthenticatedRequest } from "../../authMiddleware.js";
import { FakeFirestore, type FakeDocRef, type FakeDocSnapshot } from "./leagueFakes.js";

// The deleted-account check (services/deletedAccounts.ts; finish brief 4, B9; owner answer 5,
// 2026-11-21) against an in-memory Firestore: no network. Every read of a tombstone is counted,
// and a test can make one read or one write fail. Each test loads the module afresh (its cache is
// per process), and two loads stand for two server instances sharing one Firestore.
const h = vi.hoisted(() => ({
	db: undefined as unknown as import("./leagueFakes.js").FakeFirestore,
}));

vi.mock("../../firebaseAdmin.js", async () => {
	const { lazyProxy } = await import("./leagueFakes.js");
	return { adminDb: lazyProxy(() => h.db), adminAuth: {} };
});

class CountingFirestore extends FakeFirestore {
	readonly reads: string[] = [];
	readonly failReads = new Map<string, Error>();
	readonly failCreates = new Map<string, Error>();

	snapshot(ref: FakeDocRef): FakeDocSnapshot {
		if (ref.path.startsWith("deletedAccounts/")) {
			this.reads.push(ref.path);
			const failure = this.failReads.get(ref.path);
			if (failure) {
				this.failReads.delete(ref.path);
				throw failure;
			}
		}
		return super.snapshot(ref);
	}

	applyCreate(path: string, data: Record<string, unknown>): void {
		const failure = this.failCreates.get(path);
		if (failure) {
			this.failCreates.delete(path);
			throw failure;
		}
		super.applyCreate(path, data);
	}
}

const T = Date.parse("2026-11-21T20:15:00.000Z");
const MIN = 60_000;
const DAY = 86_400_000;
const UID = "uid-Qm7Xk2Lp9Rt4";
const TOMBSTONE = `deletedAccounts/${UID}`;

let db: CountingFirestore;

const fault = (code: number | string, message: string) => Object.assign(new Error(message), { code });

/** A fresh copy of the module: one server instance with nothing cached yet. */
async function load(): Promise<typeof import("../deletedAccounts.js")> {
	vi.resetModules();
	return import("../deletedAccounts.js");
}

beforeEach(() => {
	vi.useFakeTimers({ toFake: ["Date"] });
	vi.setSystemTime(T);
	h.db = db = new CountingFirestore();
});

afterEach(() => {
	vi.useRealTimers();
	vi.restoreAllMocks();
});

// ── The tombstone ─────────────────────────────────────────────────────────────

describe("markAccountDeleted (DELETE /api/me's first step)", () => {
	it("writes deletedAccounts/{uid} holding deletedAt and nothing else", async () => {
		const { markAccountDeleted } = await load();

		await markAccountDeleted(UID);

		expect(db.pathsUnder("")).toEqual([TOMBSTONE]);
		const tombstone = db.read(TOMBSTONE) ?? {};
		expect(Object.keys(tombstone)).toEqual(["deletedAt"]);
		expect(tombstone.deletedAt).toBeInstanceOf(Date);
		expect((tombstone.deletedAt as Date).getTime()).toBe(T);
	});

	it("a repeat, here or on another instance, answers normally and keeps the first tombstone and its time", async () => {
		const first = await load();
		await first.markAccountDeleted(UID);
		vi.setSystemTime(T + 10 * MIN);

		await expect(first.markAccountDeleted(UID)).resolves.toBeUndefined();
		const other = await load();
		await expect(other.markAccountDeleted(UID)).resolves.toBeUndefined();

		expect(db.pathsUnder("")).toEqual([TOMBSTONE]);
		expect((db.read(TOMBSTONE)?.deletedAt as Date).getTime()).toBe(T);
		expect(await other.isAccountDeleted(UID)).toBe(true);
	});

	it("rejects when the write fails for another reason, and the account is not taken for deleted", async () => {
		const { isAccountDeleted, markAccountDeleted } = await load();
		db.failCreates.set(TOMBSTONE, fault(14, "14 UNAVAILABLE: write failed"));

		await expect(markAccountDeleted(UID)).rejects.toMatchObject({ code: 14 });

		expect(db.pathsUnder("")).toEqual([]);
		expect(await isAccountDeleted(UID)).toBe(false);
		expect(db.reads).toEqual([TOMBSTONE]); // it had to ask Firestore: nothing was remembered
	});
});

// ── The check and its cache ───────────────────────────────────────────────────

describe("isAccountDeleted", () => {
	it("is false for an account in use and true for one whose tombstone exists", async () => {
		const { isAccountDeleted } = await load();
		db.put("deletedAccounts/uid-gone-yesterday", { deletedAt: new Date(T - DAY) });

		expect(await isAccountDeleted(UID)).toBe(false);
		expect(await isAccountDeleted("uid-gone-yesterday")).toBe(true);
	});

	it("keeps a deleted answer for the process's life: no second read, days later, even if the tombstone went", async () => {
		const { isAccountDeleted } = await load();
		db.put(TOMBSTONE, { deletedAt: new Date(T - DAY) });
		expect(await isAccountDeleted(UID)).toBe(true);

		vi.setSystemTime(T + 30 * DAY);
		db.docs.delete(TOMBSTONE);

		expect(await isAccountDeleted(UID)).toBe(true);
		expect(db.reads).toEqual([TOMBSTONE]);
	});

	it("keeps an alive answer for 60 s, then reads again", async () => {
		const { ALIVE_CACHE_MS, isAccountDeleted } = await load();
		expect(ALIVE_CACHE_MS).toBe(60_000);

		expect(await isAccountDeleted(UID)).toBe(false);
		vi.setSystemTime(T + ALIVE_CACHE_MS - 1);
		expect(await isAccountDeleted(UID)).toBe(false);
		expect(db.reads).toHaveLength(1);

		vi.setSystemTime(T + ALIVE_CACHE_MS);
		expect(await isAccountDeleted(UID)).toBe(false);
		expect(db.reads).toHaveLength(2);
	});

	it("on the instance that deletes, the answer is deleted at once, though an alive one was kept a moment before", async () => {
		const { isAccountDeleted, markAccountDeleted } = await load();
		expect(await isAccountDeleted(UID)).toBe(false);

		await markAccountDeleted(UID);

		expect(await isAccountDeleted(UID)).toBe(true);
		expect(db.reads).toEqual([TOMBSTONE]); // the second answer took no read
	});

	it("another instance sees the tombstone when its alive answer expires, at most 60 s on; a fresh one at once", async () => {
		const deleting = await load();
		const serving = await load();
		expect(await serving.isAccountDeleted(UID)).toBe(false); // it served the account just before

		vi.setSystemTime(T + 1_000);
		await deleting.markAccountDeleted(UID);
		expect(await deleting.isAccountDeleted(UID)).toBe(true);

		vi.setSystemTime(T + 60_000 - 1);
		expect(await serving.isAccountDeleted(UID)).toBe(false); // the window the alive cache allows
		vi.setSystemTime(T + 60_000);
		expect(await serving.isAccountDeleted(UID)).toBe(true);

		const fresh = await load();
		expect(await fresh.isAccountDeleted(UID)).toBe(true);
	});

	it("lets concurrent checks for one account share one read", async () => {
		const { isAccountDeleted } = await load();

		const answers = await Promise.all([1, 2, 3, 4, 5].map(() => isAccountDeleted(UID)));

		expect(answers).toEqual([false, false, false, false, false]);
		expect(db.reads).toEqual([TOMBSTONE]);
	});

	it("does not let an alive answer that lands after this instance's delete hide the delete", async () => {
		const { isAccountDeleted, markAccountDeleted } = await load();
		// A read that saw no tombstone yet and answers late.
		let release!: () => void;
		const late = new Promise<void>((resolve) => {
			release = resolve;
		});
		const collection = db.collection.bind(db);
		db.collection = ((name: string) => {
			const query = collection(name);
			if (name !== "deletedAccounts") return query;
			return {
				doc: (id: string) => {
					const ref = query.doc(id);
					return {
						get: async () => {
							const snap = await ref.get();
							await late;
							return snap;
						},
						create: (data: Record<string, unknown>) => ref.create(data),
					};
				},
			};
		}) as unknown as typeof db.collection;

		const pending = isAccountDeleted(UID);
		await markAccountDeleted(UID);
		release();

		expect(await pending).toBe(true);
		expect(await isAccountDeleted(UID)).toBe(true);
	});

	it("keeps no answer from a failed read: the check rejects, and the next one reads again", async () => {
		const { isAccountDeleted } = await load();
		db.failReads.set(TOMBSTONE, fault(14, "14 UNAVAILABLE: read failed"));

		await expect(isAccountDeleted(UID)).rejects.toMatchObject({ code: 14 });
		expect(await isAccountDeleted(UID)).toBe(false);
		expect(db.reads).toHaveLength(2);
	});

	it("keeps at most 10,000 alive answers and forgets the oldest first", async () => {
		const { ALIVE_CACHE_MAX, isAccountDeleted } = await load();
		expect(ALIVE_CACHE_MAX).toBe(10_000);
		for (let i = 0; i <= ALIVE_CACHE_MAX; i++) await isAccountDeleted(`uid-${i}`);
		const reads = db.reads.length;

		await isAccountDeleted(`uid-${ALIVE_CACHE_MAX}`); // the newest
		await isAccountDeleted("uid-1"); // the oldest one kept
		expect(db.reads).toHaveLength(reads);

		await isAccountDeleted("uid-0"); // the first one, forgotten when the 10,001st came
		expect(db.reads).toHaveLength(reads + 1);
	});
});

// ── The middleware ────────────────────────────────────────────────────────────

describe("rejectDeletedAccount", () => {
	/** A writing route behind the check; a caller is whoever x-test-uid names (authMiddleware's part). */
	async function guarded() {
		const { rejectDeletedAccount } = await load();
		const reached: string[] = [];
		const app = express();
		app.post(
			"/write",
			(req, _res, next) => {
				const uid = req.header("x-test-uid");
				if (uid) (req as AuthenticatedRequest).user = { uid };
				next();
			},
			rejectDeletedAccount,
			(req, res) => {
				reached.push((req as AuthenticatedRequest).user?.uid ?? "?");
				res.json({ written: true });
			},
		);
		return { app, reached };
	}

	it("answers a deleted account 401 { error, code: account_deleted } as JSON, and the route does not run", async () => {
		const { app, reached } = await guarded();
		db.put(TOMBSTONE, { deletedAt: new Date(T - MIN) });

		const res = await request(app).post("/write").set("x-test-uid", UID);

		expect(res.status).toBe(401);
		expect(res.headers["content-type"]).toMatch(/^application\/json/);
		expect(res.body).toEqual({ error: "Account deleted", code: "account_deleted" });
		expect(reached).toEqual([]);
	});

	it("lets an account in use through to the route", async () => {
		const { app, reached } = await guarded();

		const res = await request(app).post("/write").set("x-test-uid", UID);

		expect(res.status).toBe(200);
		expect(res.body).toEqual({ written: true });
		expect(reached).toEqual([UID]);
	});

	it("writes nothing when the account cannot be checked: 500 internal, logged by the error's code without the uid", async () => {
		const { app, reached } = await guarded();
		const logged: string[] = [];
		vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
			logged.push(args.map((a) => (typeof a === "string" ? a : inspect(a))).join(" "));
		});
		db.failReads.set(TOMBSTONE, fault(14, `14 UNAVAILABLE: could not read ${TOMBSTONE}`));

		const res = await request(app).post("/write").set("x-test-uid", UID);

		expect(res.status).toBe(500);
		expect(res.body).toEqual({ error: "Could not check the account", code: "internal" });
		expect(reached).toEqual([]);
		expect(logged).toEqual(["[Account] The deleted-account check failed (14)"]);
		expect(logged.join("\n")).not.toContain(UID);
	});

	it("lets nobody through without a signed-in caller", async () => {
		const { app, reached } = await guarded();

		const res = await request(app).post("/write");

		expect(res.status).toBe(401);
		expect(res.body).toEqual({ error: "Missing or invalid authorization header" });
		expect(reached).toEqual([]);
		expect(db.reads).toEqual([]);
	});
});
