// DELETE /api/me (design.md 9.10; owner decision O9, 2026-11-16): a signed-in, verified
// user deletes their whole STAK account. Three steps, in this order, each idempotent:
//   1. league  - leagueAccounts/{uid} and their rows on both stored boards (leagueBoards) in
//                one transaction, so they leave the leaderboard now and not at the next
//                snapshot; then the account's trades/ and daily/ subcollections; then the
//                photos they uploaded (leaguePhotos whose uid is theirs).
//   2. profile - users/{uid}, with anything a client stored under it; then the account's
//                Playground questions, playgroundCache/{uid}_{dayKey} (finish brief 4b, B10).
//   3. auth    - the Firebase Auth user, through the Admin SDK (no "recent login" needed);
//                a user that is already gone counts as deleted.
// The Auth user goes last on purpose: while it exists the caller can still sign in and send
// the request again. A step that fails stops the run before the next step starts, and a
// repeat runs every step from the top, so it passes over what is already gone and finishes
// the rest.
//
// Step 1 is the league's own deletePlayerData (services/league/store.ts). This is the only
// route that deletes a player's league data: the league-only DELETE /api/league/me was
// removed (lead's ruling B1, 2026-11-16), because it let a player wipe a losing record and
// start again at $10,000. The Auth photo needs no clearing here: step 3 removes the whole
// Auth user.
import { adminAuth, adminDb } from "../firebaseAdmin.js";

export type AccountDeletionStep = "league" | "profile" | "auth";

/**
 * The step a deletion stopped at; the steps after it did not run. The message holds the step
 * and the cause's code only, never the cause's message (Firestore and Auth messages can name
 * document paths, and every path here contains the uid), so it is safe to log.
 */
export class AccountDeletionError extends Error {
	readonly step: AccountDeletionStep;
	readonly causeCode: string;

	constructor(step: AccountDeletionStep, causeCode: string) {
		super(`Account deletion stopped at the ${step} step (${causeCode})`);
		this.name = "AccountDeletionError";
		this.step = step;
		this.causeCode = causeCode;
	}
}

/**
 * A loggable code for an error, from fixed vocabularies only: gRPC status numbers (Firestore),
 * "auth/user-not-found"-style codes (Firebase) and "ECONNRESET"-style codes (Node). Anything
 * else, which could be a path or an address, falls back to the error's class name.
 */
export function errorCode(error: unknown): string {
	const code = (error as { code?: unknown } | null | undefined)?.code;
	if (typeof code === "number" && Number.isInteger(code)) return String(code);
	if (typeof code === "string" && code.length <= 64 && /^(?:[a-z]+(?:-[a-z]+)*\/[a-z]+(?:-[a-z]+)*|[A-Z][A-Z0-9_]*)$/.test(code)) {
		return code;
	}
	return error instanceof Error && /^[A-Za-z]{1,64}$/.test(error.name) ? error.name : "unknown";
}

/**
 * Loaded when a delete runs, not with this module: routes/me.ts imports this file, and its
 * other routes (and their tests) have no use for the league's Firestore code.
 */
async function deletePlayerLeagueData(uid: string): Promise<void> {
	const { deletePlayerData } = await import("./league/store.js");
	await deletePlayerData(uid);
}

async function deleteProfileDoc(uid: string): Promise<void> {
	await adminDb.recursiveDelete(adminDb.collection("users").doc(uid));
}

/**
 * routes/playground.ts keeps the questions it generated for an account in
 * playgroundCache/{uid}_{dayKey}, one document per day the account used Playground. They are
 * the account's own content, not one of the activity records the owner chose to keep (sessions,
 * swipes, events), so they go with the profile (lead ruling D16, finish brief 4b, 2026-11-21).
 */
const PLAYGROUND_CACHE = "playgroundCache";

/** Ids read per query and deleted per batch (a batch takes at most 500 writes). */
const PLAYGROUND_PAGE = 450;

/**
 * What routes/playground.ts puts after "{uid}_": its sanitizeKey keeps letters, digits and "-"
 * only, 1 to 20 of them, so a day key never holds an "_". An id that goes on past "{uid}_" with
 * another "_" is "{otherUid}_{dayKey}" of an account whose own uid starts with "{uid}_".
 */
const PLAYGROUND_DAY_KEY = /^[A-Za-z0-9-]{1,20}$/;

/**
 * Deletes playgroundCache/{uid}_{dayKey} for every day key, in batches, and no one else's.
 * The query asks for the ids in ["{uid}_", "{uid}`"): "`" (U+0060) is the character right after
 * "_" (U+005F), so the range holds every id that starts with exactly "{uid}_" and no other id
 * (not "{uid}9_..." of a longer uid, not "{shorter}_..." of a uid that is a prefix of this one).
 * Each id is then checked to be "{uid}_" and a day key, which leaves out the ids of a uid that
 * itself starts with "{uid}_". Ids only, no fields (select()), page by page in id order; every
 * page moves the next query past its last id, so a page of ids that are not theirs cannot stall
 * the loop. A repeat finds nothing and writes nothing.
 */
async function deletePlaygroundQuestions(uid: string): Promise<void> {
	// Loaded here, not with this module, for the reason deletePlayerLeagueData gives.
	const { FieldPath } = await import("firebase-admin/firestore");
	const id = FieldPath.documentId();
	const prefix = `${uid}_`;
	const isTheirs = (docId: string) => docId.startsWith(prefix) && PLAYGROUND_DAY_KEY.test(docId.slice(prefix.length));
	let from: { op: ">=" | ">"; id: string } = { op: ">=", id: prefix };
	for (;;) {
		const page = await adminDb.collection(PLAYGROUND_CACHE)
			.where(id, from.op, from.id)
			.where(id, "<", `${uid}\``)
			.orderBy(id)
			.select()
			.limit(PLAYGROUND_PAGE)
			.get();
		const theirs = page.docs.filter((doc) => isTheirs(doc.id));
		if (theirs.length > 0) {
			const batch = adminDb.batch();
			for (const doc of theirs) batch.delete(doc.ref);
			await batch.commit();
		}
		const last = page.docs[page.docs.length - 1];
		if (page.docs.length < PLAYGROUND_PAGE || !last) return;
		from = { op: ">", id: last.id };
	}
}

/** Step 2: users/{uid} with anything under it, then the account's Playground questions. */
async function deleteProfile(uid: string): Promise<void> {
	await deleteProfileDoc(uid);
	await deletePlaygroundQuestions(uid);
}

async function deleteAuthUser(uid: string): Promise<void> {
	try {
		await adminAuth.deleteUser(uid);
	} catch (error) {
		// Already gone: an earlier call got this far, or it was deleted in the Console.
		if (errorCode(error) !== "auth/user-not-found") throw error;
	}
}

const STEPS: ReadonlyArray<readonly [AccountDeletionStep, (uid: string) => Promise<void>]> = [
	["league", deletePlayerLeagueData],
	["profile", deleteProfile],
	["auth", deleteAuthUser],
];

/** Deletes the account behind `uid`; rejects with an AccountDeletionError naming the step that failed. */
export async function deleteAccount(uid: string): Promise<void> {
	for (const [step, run] of STEPS) {
		try {
			await run(uid);
		} catch (error) {
			throw new AccountDeletionError(step, errorCode(error));
		}
	}
}
