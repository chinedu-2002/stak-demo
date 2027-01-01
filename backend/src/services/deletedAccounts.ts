// A deleted account stays deleted (finish brief 4, B9; owner answer 5, 2026-11-21: "Server check
// so an open website tab can't bring back a deleted account?" - "yes").
//
// authMiddleware checks the Firebase ID token and not Firebase Auth, so a token outlives its deleted
// account by up to an hour (the website left open in a tab while Delete account ran on the phone).
// Without this, that tab's next write would bring the account back: GET /api/me creates users/{uid}
// again, a PUT re-creates it with set(merge), a swipe adds swipes/ and events/ rows. (The league's own
// guard only starts working once the Auth user is gone, the last step of the delete.)
//
// So DELETE /api/me first writes a server-only tombstone, deletedAccounts/{uid} = { deletedAt } and
// nothing else (the uid is the document id), and every route that writes for the caller runs
// rejectDeletedAccount after authMiddleware: a caller whose tombstone exists gets 401
// { error: "Account deleted", code: "account_deleted" } and the route does not run. DELETE /api/me
// itself is not checked, so a repeat still runs every step (an idempotent finish), and read-only
// routes are not checked either (they write nothing).
//
// The check costs no Firestore read most of the time: on this instance a "deleted" answer is kept for
// the process's life (a uid is never reused: a new account always gets a new one), an "alive" answer
// for ALIVE_CACHE_MS, and concurrent checks for one uid share one read. The instance that runs
// DELETE /api/me knows at once; another instance that answered the same uid in the minute before
// the delete knows once its "alive" answer expires, so for at most ALIVE_CACHE_MS a write sent there
// can still land (set ALIVE_CACHE_MS to 0 to read on every write instead). A read that fails is not
// kept, and the request answers 500 internal: when the account cannot be checked, nothing is written.
import type { NextFunction, Response } from "express";
import type { AuthenticatedRequest } from "../authMiddleware.js";
import { adminDb } from "../firebaseAdmin.js";
import { errorCode } from "./accountDeletion.js";

/** Server-only: no client rule may read or write it. One document per deleted account, id = uid. */
export const DELETED_ACCOUNTS = "deletedAccounts";

/** How long this instance trusts an "alive" answer (brief 4, B9: about 60 s). */
export const ALIVE_CACHE_MS = 60_000;

/** At most this many "alive" answers are kept; past it, the oldest is forgotten first. */
export const ALIVE_CACHE_MAX = 10_000;

/** The body of the 401 for a deleted account (design.md 9.10 and 9.12). */
export const ACCOUNT_DELETED = { error: "Account deleted", code: "account_deleted" } as const;

/** gRPC ALREADY_EXISTS: create() found the document there already. */
const ALREADY_EXISTS = 6;

const deleted = new Set<string>();
/** uid -> when its "alive" answer expires (ms). A Map keeps insertion order, so the first key is the oldest. */
const aliveUntil = new Map<string, number>();
const reading = new Map<string, Promise<boolean>>();

function rememberDeleted(uid: string): void {
	deleted.add(uid);
	aliveUntil.delete(uid);
}

function rememberAlive(uid: string): void {
	// A delete on this instance while the read was out wins over the read's older answer.
	if (deleted.has(uid)) return;
	aliveUntil.delete(uid);
	aliveUntil.set(uid, Date.now() + ALIVE_CACHE_MS);
	if (aliveUntil.size > ALIVE_CACHE_MAX) {
		const oldest = aliveUntil.keys().next().value;
		if (oldest !== undefined) aliveUntil.delete(oldest);
	}
}

/**
 * DELETE /api/me's first step: writes the tombstone and remembers the uid as deleted on this
 * instance. A tombstone that is already there (a repeat of the request) is kept with its first
 * deletedAt. Rejects, and remembers nothing, when the write fails.
 */
export async function markAccountDeleted(uid: string, now: Date = new Date()): Promise<void> {
	try {
		await adminDb.collection(DELETED_ACCOUNTS).doc(uid).create({ deletedAt: now });
	} catch (error) {
		if ((error as { code?: unknown } | null)?.code !== ALREADY_EXISTS) throw error;
	}
	rememberDeleted(uid);
}

/** Whether the account behind `uid` was deleted (its tombstone exists). Rejects when Firestore cannot be read. */
export async function isAccountDeleted(uid: string): Promise<boolean> {
	if (deleted.has(uid)) return true;
	const until = aliveUntil.get(uid);
	if (until !== undefined && until > Date.now()) return false;
	let pending = reading.get(uid);
	if (!pending) {
		pending = adminDb.collection(DELETED_ACCOUNTS).doc(uid).get()
			.then((snap) => {
				if (snap.exists) rememberDeleted(uid);
				else rememberAlive(uid);
				return deleted.has(uid);
			})
			.finally(() => {
				reading.delete(uid);
			});
		reading.set(uid, pending);
	}
	return pending;
}

/**
 * Mounted after authMiddleware on every route that writes for the caller. A deleted account gets
 * 401 { error, code: "account_deleted" } (clients sign out; a fresh token would not help) and the
 * route does not run. Logs carry the error's code only, never the uid.
 */
export async function rejectDeletedAccount(req: AuthenticatedRequest, res: Response, next: NextFunction): Promise<void> {
	const uid = req.user?.uid;
	if (!uid) {
		// Only reachable if a route mounts this without authMiddleware: there is no caller to let through.
		res.status(401).json({ error: "Missing or invalid authorization header" });
		return;
	}
	let gone: boolean;
	try {
		gone = await isAccountDeleted(uid);
	} catch (error) {
		console.error(`[Account] The deleted-account check failed (${errorCode(error)})`);
		res.status(500).json({ error: "Could not check the account", code: "internal" });
		return;
	}
	if (gone) {
		res.status(401).json(ACCOUNT_DELETED);
		return;
	}
	next();
}
