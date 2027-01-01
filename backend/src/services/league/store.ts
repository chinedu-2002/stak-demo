// Firestore access for the League (design.md section 4). Every league collection is
// server-only (clients get no Firestore rule) and every write goes through adminDb.
import { randomInt } from "node:crypto";
import { Timestamp, type DocumentData, type WriteBatch } from "firebase-admin/firestore";
import { adminAuth, adminDb } from "../../firebaseAdmin.js";
import { BOARD_PAGE_SIZE, BOARD_RECHECK_MS, COLLECTIONS, LEASE_MS } from "./constants.js";
import {
	PERIODS,
	type Account, type AuthProfile, type Board, type BoardPhoto, type BoardRow, type CloseMark, type Counter, type Period,
	type Pos, type RealizedRec, type TradeRec,
} from "./model.js";
import type { LeagueSession } from "./marketHours.js";

// ── Conversions ───────────────────────────────────────────────────────────────

export function toMs(v: unknown): number | null {
	if (v === null || v === undefined) return null;
	if (typeof v === "number") return Number.isFinite(v) ? v : null;
	if (v instanceof Date) return v.getTime();
	if (typeof v === "string") {
		const t = Date.parse(v);
		return Number.isNaN(t) ? null : t;
	}
	const maybe = v as { toMillis?: () => number };
	return typeof maybe.toMillis === "function" ? maybe.toMillis() : null;
}

const ts = (ms: number | null): Timestamp | null => (ms === null ? null : Timestamp.fromMillis(ms));
const num = (v: unknown, fallback = 0): number => (typeof v === "number" && Number.isFinite(v) ? v : fallback);
const numOrNull = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);
const strOrNull = (v: unknown): string | null => (typeof v === "string" && v.length > 0 ? v : null);
const obj = (v: unknown): Record<string, unknown> => (v && typeof v === "object" && !Array.isArray(v) ? (v as Record<string, unknown>) : {});

function counterFrom(v: unknown, keyField: "key" | "dayKey"): Counter | null {
	const o = obj(v);
	const key = o[keyField];
	return typeof key === "string" ? { key, count: num(o.count) } : null;
}

function closeMarkFrom(v: unknown): CloseMark | null {
	const o = obj(v);
	return typeof o.dayKey === "string" ? { dayKey: o.dayKey, rankWeek: numOrNull(o.rankWeek), rankAllTime: numOrNull(o.rankAllTime) } : null;
}

export function accountFromDoc(uid: string, d: DocumentData): Account {
	const positions: Record<string, Pos> = {};
	for (const [symbol, raw] of Object.entries(obj(d.positions))) {
		const p = obj(raw);
		const shares = num(p.shares);
		if (!(shares > 0)) continue;
		positions[symbol] = {
			shares,
			costBasisCents: num(p.costBasisCents),
			firstBoughtAtMs: toMs(p.firstBoughtAt) ?? 0,
			lastTradeAtMs: toMs(p.lastTradeAt) ?? 0,
			spyAtFirstBuy: numOrNull(p.spyAtFirstBuy),
			lastFillPrice: numOrNull(p.lastFillPrice),
		};
	}
	// The close run writes closes for the account it read. When that account was deleted and
	// a new one started under the same uid before the write landed, they are the old account's
	// (a base from before the reset would hand the new one a made-up weekly return): each write
	// names the account's public id (closesFor), and closes named for another one are not read.
	const ownCloses = d.closesFor === undefined || d.closesFor === null || d.closesFor === d.publicId;
	const closes: Record<string, number> = {};
	if (ownCloses) for (const [day, cents] of Object.entries(obj(d.closes))) if (typeof cents === "number") closes[day] = cents;
	const realized: RealizedRec[] = Array.isArray(d.realized)
		? (d.realized as unknown[]).map((raw) => {
				const r = obj(raw);
				return {
					tradeId: String(r.tradeId ?? ""),
					symbol: String(r.symbol ?? ""),
					soldAtMs: toMs(r.soldAt) ?? 0,
					shares: num(r.shares),
					price: num(r.price),
					amountCents: num(r.amountCents),
					realizedPnlCents: num(r.realizedPnlCents),
					closedPosition: r.closedPosition === true,
				};
			})
		: [];
	const createdAtMs = toMs(d.createdAt) ?? 0;
	return {
		uid,
		publicId: String(d.publicId ?? ""),
		startingCashCents: num(d.startingCashCents, 1_000_000),
		cashCents: num(d.cashCents, num(d.startingCashCents, 1_000_000)),
		positions,
		tradeCount: num(d.tradeCount),
		firstTradeAtMs: toMs(d.firstTradeAt),
		lastTradeAtMs: toMs(d.lastTradeAt),
		ordersDay: counterFrom(d.ordersDay, "dayKey"),
		nameChangesDay: counterFrom(d.nameChangesDay, "key"),
		photoChangesHour: counterFrom(d.photoChangesHour, "key"),
		closes,
		lastClose: ownCloses ? closeMarkFrom(d.lastClose) : null,
		prevClose: ownCloses ? closeMarkFrom(d.prevClose) : null,
		realized,
		hidden: d.hidden === true,
		photoHidden: d.photoHidden === true,
		nameOverride: strOrNull(d.nameOverride),
		photoId: strOrNull(d.photoId),
		version: num(d.version),
		createdAtMs,
		updatedAtMs: toMs(d.updatedAt) ?? createdAtMs,
	};
}

export function accountToDoc(a: Account): DocumentData {
	const positions: DocumentData = {};
	for (const [symbol, p] of Object.entries(a.positions)) {
		positions[symbol] = {
			shares: p.shares,
			costBasisCents: p.costBasisCents,
			firstBoughtAt: ts(p.firstBoughtAtMs),
			lastTradeAt: ts(p.lastTradeAtMs),
			spyAtFirstBuy: p.spyAtFirstBuy,
			lastFillPrice: p.lastFillPrice,
		};
	}
	return {
		uid: a.uid,
		publicId: a.publicId,
		startingCashCents: a.startingCashCents,
		cashCents: a.cashCents,
		positions,
		tradeCount: a.tradeCount,
		firstTradeAt: ts(a.firstTradeAtMs),
		lastTradeAt: ts(a.lastTradeAtMs),
		ordersDay: a.ordersDay && { dayKey: a.ordersDay.key, count: a.ordersDay.count },
		nameChangesDay: a.nameChangesDay && { ...a.nameChangesDay },
		photoChangesHour: a.photoChangesHour && { ...a.photoChangesHour },
		closes: { ...a.closes },
		closesFor: a.publicId,
		lastClose: a.lastClose && { ...a.lastClose },
		prevClose: a.prevClose && { ...a.prevClose },
		realized: a.realized.map((r) => ({
			tradeId: r.tradeId, symbol: r.symbol, soldAt: ts(r.soldAtMs), shares: r.shares, price: r.price,
			amountCents: r.amountCents, realizedPnlCents: r.realizedPnlCents, closedPosition: r.closedPosition,
		})),
		hidden: a.hidden,
		photoHidden: a.photoHidden,
		nameOverride: a.nameOverride,
		photoId: a.photoId,
		version: a.version,
		createdAt: ts(a.createdAtMs),
		updatedAt: ts(a.updatedAtMs),
	};
}

export function tradeFromDoc(id: string, d: DocumentData): TradeRec {
	const q = obj(d.quote);
	const filledAtMs = toMs(d.filledAt) ?? 0;
	return {
		id,
		side: d.side === "sell" ? "sell" : "buy",
		symbol: String(d.symbol ?? ""),
		shares: num(d.shares),
		price: num(d.price),
		amountCents: num(d.amountCents),
		realizedPnlCents: numOrNull(d.realizedPnlCents),
		cashAfterCents: num(d.cashAfterCents),
		closedPosition: d.closedPosition === true,
		filledAtMs,
		quote: {
			source: q.source === "yahoo_ext" ? "yahoo_ext" : "finnhub",
			session: (typeof q.session === "string" ? q.session : "regular") as LeagueSession,
			atMs: toMs(q.at) ?? filledAtMs,
		},
	};
}

export function tradeToDoc(t: TradeRec): DocumentData {
	return {
		side: t.side,
		symbol: t.symbol,
		shares: t.shares,
		price: t.price,
		amountCents: t.amountCents,
		realizedPnlCents: t.realizedPnlCents,
		cashAfterCents: t.cashAfterCents,
		closedPosition: t.closedPosition,
		filledAt: ts(t.filledAtMs),
		quote: { source: t.quote.source, session: t.quote.session, at: ts(t.quote.atMs) },
	};
}

// ── References and ids ────────────────────────────────────────────────────────

export const accountRef = (uid: string) => adminDb.collection(COLLECTIONS.accounts).doc(uid);
export const tradesCol = (uid: string) => accountRef(uid).collection("trades");
export const tradeRef = (uid: string, id: string) => tradesCol(uid).doc(id);
export const photoRef = (photoId: string) => adminDb.collection(COLLECTIONS.photos).doc(photoId);
const boardRef = (period: Period) => adminDb.collection(COLLECTIONS.boards).doc(period);
const metaRef = () => adminDb.collection(COLLECTIONS.meta).doc("jobs");

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export function randomBase62(length: number): string {
	let out = "";
	for (let i = 0; i < length; i++) out += BASE62[randomInt(62)];
	return out;
}
/** "p_" + 12 base62: the only id other players ever see. */
export const newPublicId = (): string => `p_${randomBase62(12)}`;
/** "ph_" + 20 base62: not enumerable. */
export const newPhotoId = (): string => `ph_${randomBase62(20)}`;

export async function loadAccount(uid: string): Promise<Account | null> {
	const snap = await accountRef(uid).get();
	return snap.exists ? accountFromDoc(uid, snap.data() ?? {}) : null;
}

export function photoDoc(uid: string, contentType: string, bytes: Buffer, width: number, height: number, nowMs: number): DocumentData {
	return { uid, contentType, bytes, width, height, createdAt: Timestamp.fromMillis(nowMs) };
}

// ── Boards ────────────────────────────────────────────────────────────────────

function photoFrom(v: unknown): BoardPhoto | null {
	const o = obj(v);
	if (typeof o.own === "string") return { own: o.own };
	if (typeof o.url === "string") return { url: o.url };
	return null;
}

function rowFrom(v: unknown): BoardRow | null {
	const r = obj(v);
	if (typeof r.uid !== "string" || typeof r.publicId !== "string") return null;
	return {
		rank: num(r.rank),
		uid: r.uid,
		publicId: r.publicId,
		name: String(r.name ?? ""),
		initial: String(r.initial ?? ""),
		photo: photoFrom(r.photo),
		returnPct: num(r.returnPct),
		picks: num(r.picks),
		firstTradeAtMs: num(r.firstTradeAtMs),
	};
}

export function boardRootDoc(b: Board, pages: number, pageSize: number, staleSymbols: number): DocumentData {
	return {
		period: b.period,
		kind: b.kind,
		dayKey: b.dayKey,
		asOf: ts(b.asOfMs),
		computedAt: ts(b.computedAtMs),
		nextUpdateAt: ts(b.nextUpdateAtMs),
		playerCount: b.playerCount,
		pageSize,
		pages,
		benchmarkPct: b.benchmarkPct,
		stale: b.stale,
		staleSymbols,
		version: b.version,
		lastCloseDay: b.lastCloseDay,
	};
}

export function boardPageDoc(version: number, rows: BoardRow[]): DocumentData {
	return {
		version,
		rows: rows.map((r) => ({
			rank: r.rank, uid: r.uid, publicId: r.publicId, name: r.name, initial: r.initial, photo: r.photo,
			returnPct: r.returnPct, picks: r.picks, firstTradeAtMs: r.firstTradeAtMs,
		})),
	};
}

export const boardRefs = { root: boardRef, page: (period: Period, n: number) => boardRef(period).collection("pages").doc(String(n)) };

/** The rows stored on a board's page docs, in rank order. */
function rowsOf(pageSnaps: Array<{ data(): DocumentData | undefined }>): BoardRow[] {
	return pageSnaps
		.flatMap((s) => (Array.isArray(s.data()?.rows) ? (s.data()?.rows as unknown[]) : []))
		.map(rowFrom)
		.filter((r): r is BoardRow => r !== null)
		.sort((a, b) => a.rank - b.rank);
}

const pagesFor = (rows: number): number => Math.ceil(rows / BOARD_PAGE_SIZE);
const pageRows = (rows: BoardRow[], n: number): BoardRow[] => rows.slice(n * BOARD_PAGE_SIZE, (n + 1) * BOARD_PAGE_SIZE);

const boardCache = new Map<Period, { board: Board | null; checkedAt: number }>();
const boardLoads = new Map<Period, Promise<Board | null>>();

/** The current board: per-instance memory, re-validated against the root's version at most every 30 s. */
export async function loadBoard(period: Period, nowMs = Date.now()): Promise<Board | null> {
	const hit = boardCache.get(period);
	if (hit && nowMs - hit.checkedAt < BOARD_RECHECK_MS) return hit.board;
	const inFlight = boardLoads.get(period);
	if (inFlight) return inFlight;
	const load = (async (): Promise<Board | null> => {
		try {
			const rootSnap = await boardRef(period).get();
			if (!rootSnap.exists) {
				boardCache.set(period, { board: null, checkedAt: nowMs });
				return null;
			}
			const root = rootSnap.data() ?? {};
			const version = num(root.version);
			if (hit?.board && hit.board.version === version) {
				// markBoardsStale() flags the root without a new version: carry the flag into this instance's copy.
				const stale = root.stale === true;
				const board = hit.board.stale === stale ? hit.board : { ...hit.board, stale };
				boardCache.set(period, { board, checkedAt: nowMs });
				return board;
			}
			const pages = num(root.pages);
			const refs = Array.from({ length: pages }, (_, n) => boardRefs.page(period, n));
			const pageSnaps = refs.length > 0 ? await adminDb.getAll(...refs) : [];
			const rows = rowsOf(pageSnaps);
			const board: Board = {
				period,
				kind: root.kind === "close" ? "close" : "intraday",
				dayKey: String(root.dayKey ?? ""),
				asOfMs: toMs(root.asOf) ?? 0,
				computedAtMs: toMs(root.computedAt) ?? 0,
				nextUpdateAtMs: toMs(root.nextUpdateAt),
				playerCount: rows.length,
				benchmarkPct: numOrNull(root.benchmarkPct),
				stale: root.stale === true,
				version,
				lastCloseDay: strOrNull(root.lastCloseDay),
				rows,
			};
			boardCache.set(period, { board, checkedAt: nowMs });
			return board;
		} catch (error) {
			// Firestore hiccup: keep serving the last board this instance had.
			if (hit) return hit.board;
			throw error;
		}
	})();
	boardLoads.set(period, load);
	try {
		return await load;
	} finally {
		boardLoads.delete(period);
	}
}

/** The snapshot job hands its fresh boards straight to this instance's cache. */
export function rememberBoard(board: Board, nowMs = Date.now()): void {
	boardCache.set(board.period, { board, checkedAt: nowMs });
}

// ── Writing the boards, and taking a player off them ──────────────────────────
//
// A player who deletes their account, or is hidden by moderation, leaves the stored boards
// at once and not at the next snapshot: after Friday's close that would be Monday morning.
// Two transactions keep that true while a snapshot is running, through one counter,
// leagueMeta/jobs.removals:
//   - removeFromBoards() takes the player's rows off both boards and adds one to the counter;
//   - writeBoards(), the snapshot's only board write, reads the counter first and writes
//     nothing when it has moved since the run read its accounts. The run then drops whoever
//     has left the roster (roster) and tries again.
// Both read and write that one doc, so Firestore runs them one after the other: a removal
// that lands first is seen by the snapshot, and one that lands second cleans up after it.

export type BoardsWritten = { written: true; version: number } | { written: false; removals: number };

/**
 * Writes both boards, pages and roots together, with a version above every stored one.
 * `removalsSeen` is the counter as the run found it (takeLease, or the last answer from here).
 * One transaction holds every page (500 rows, about 100 KB): fine for the tens of thousands of
 * players a 10 MiB commit takes, far past where design.md 6.5 says the valuation must change.
 */
export async function writeBoards(
	boards: Array<Omit<Board, "version">>, staleSymbols: number, removalsSeen: number, nowMs: number,
): Promise<BoardsWritten> {
	return adminDb.runTransaction(async (tx): Promise<BoardsWritten> => {
		const [metaSnap, ...rootSnaps] = await tx.getAll(metaRef(), ...boards.map((b) => boardRef(b.period)));
		const removals = num(metaSnap.data()?.removals);
		if (removals !== removalsSeen) return { written: false, removals };
		const version = Math.max(nowMs, ...rootSnaps.map((s) => num(s.data()?.version) + 1));
		boards.forEach((board, i) => {
			const pages = pagesFor(board.rows.length);
			for (let n = 0; n < pages; n++) tx.set(boardRefs.page(board.period, n), boardPageDoc(version, pageRows(board.rows, n)));
			for (let n = pages; n < num(rootSnaps[i].data()?.pages); n++) tx.delete(boardRefs.page(board.period, n));
			tx.set(boardRef(board.period), boardRootDoc({ ...board, version }, pages, BOARD_PAGE_SIZE, staleSymbols));
		});
		return { written: true, version };
	});
}

/**
 * Takes one player off both stored boards now. In one transaction:
 *   - with `deleteAccount`, deletes leagueAccounts/{uid} itself (what is under it is the caller's);
 *   - removes the player's row from each board, closes the gap in the ranks and gives the board
 *     a new version, so every instance reloads it (this one forgets its copy);
 *   - counts the removal (see above).
 * The valuation is untouched (asOf, returns): it is the same board with one player fewer.
 * Safe to repeat: a player with no account who is on no board changes nothing.
 */
export async function removeFromBoards(uid: string, opts: { deleteAccount: boolean }, nowMs = Date.now()): Promise<void> {
	const stripped = await adminDb.runTransaction(async (tx) => {
		const aRef = accountRef(uid);
		const [metaSnap, accountSnap, ...rootSnaps] = await tx.getAll(metaRef(), aRef, ...PERIODS.map((period) => boardRef(period)));
		const stored = await Promise.all(PERIODS.map(async (period, i) => {
			const pages = num(rootSnaps[i].data()?.pages);
			const refs = Array.from({ length: pages }, (_, n) => boardRefs.page(period, n));
			return { period, pages, version: num(rootSnaps[i].data()?.version), rows: rowsOf(refs.length > 0 ? await tx.getAll(...refs) : []) };
		}));
		const version = Math.max(nowMs, ...stored.map((board) => board.version + 1));
		let onBoard = false;
		for (const board of stored) {
			if (!board.rows.some((r) => r.uid === uid)) continue;
			onBoard = true;
			const rows = board.rows.filter((r) => r.uid !== uid).map((r, i) => ({ ...r, rank: i + 1 }));
			const pages = pagesFor(rows.length);
			for (let n = 0; n < pages; n++) tx.set(boardRefs.page(board.period, n), boardPageDoc(version, pageRows(rows, n)));
			for (let n = pages; n < board.pages; n++) tx.delete(boardRefs.page(board.period, n));
			tx.update(boardRef(board.period), { playerCount: rows.length, pages, version });
		}
		const deleted = opts.deleteAccount && accountSnap.exists;
		if (deleted) tx.delete(aRef);
		// A hide always counts: the player may be on no stored board yet and still in a running snapshot.
		if (onBoard || deleted || !opts.deleteAccount) {
			tx.set(metaRef(), { removals: num(metaSnap.data()?.removals) + 1 }, { merge: true });
		}
		return onBoard;
	});
	if (stripped) for (const period of PERIODS) boardCache.delete(period);
}

/**
 * The roster right now: uid -> public id of every account with at least one trade that is
 * not hidden. The public id tells an account from a new one started under the same uid
 * after a delete.
 */
export async function roster(): Promise<Map<string, string>> {
	const snap = await adminDb.collection(COLLECTIONS.accounts).where("tradeCount", ">", 0).select("hidden", "publicId").get();
	return new Map(snap.docs.filter((d) => d.data().hidden !== true).map((d) => [d.id, String(d.data().publicId ?? "")]));
}

/**
 * Everything the league stores for one player, deleted now. DELETE /api/me
 * (services/accountDeletion.ts) ends here, and no other route does: the league-only
 * DELETE /api/league/me was removed (lead's ruling B1, 2026-11-16). In this order:
 *   1. the account doc, and the player's rows on both stored boards (removeFromBoards);
 *   2. what is under the account: trades/ and daily/;
 *   3. the photos they uploaded.
 * The account doc goes first on purpose. The close run writes a player's close values and
 * their day doc as one unit that fails when the account is gone (snapshot.ts), so after
 * step 1 no new daily doc can appear, and step 2 finds every doc written before it: nothing
 * is left under a deleted account. Idempotent: a repeat passes over what is already gone.
 */
export async function deletePlayerData(uid: string): Promise<void> {
	await removeFromBoards(uid, { deleteAccount: true });
	await adminDb.recursiveDelete(accountRef(uid));
	const photos = await adminDb.collection(COLLECTIONS.photos).where("uid", "==", uid).get();
	for (let i = 0; i < photos.docs.length; i += 450) {
		const batch = adminDb.batch();
		for (const photo of photos.docs.slice(i, i + 450)) batch.delete(photo.ref);
		await batch.commit();
	}
	forgetProfile(uid);
}

export async function markBoardsStale(): Promise<void> {
	for (const period of ["week", "allTime"] as Period[]) {
		try {
			const snap = await boardRef(period).get();
			if (snap.exists && snap.data()?.stale !== true) await boardRef(period).update({ stale: true });
			const hit = boardCache.get(period);
			if (hit?.board) hit.board = { ...hit.board, stale: true };
		} catch (error) {
			console.warn(`[League] Could not mark the ${period} board stale:`, error);
		}
	}
}

// ── Prices ────────────────────────────────────────────────────────────────────

export interface StoredPrice {
	price: number;
	atMs: number;
}

/** leaguePrices: the last REAL price seen per symbol (fills and snapshots). */
export async function readLastPrices(symbols: string[]): Promise<Map<string, StoredPrice>> {
	const out = new Map<string, StoredPrice>();
	if (symbols.length === 0) return out;
	try {
		const snaps = await adminDb.getAll(...symbols.map((s) => adminDb.collection(COLLECTIONS.prices).doc(s)));
		for (const snap of snaps) {
			const d = snap.data();
			const price = numOrNull(d?.price);
			if (snap.exists && price !== null && price > 0) out.set(snap.id, { price, atMs: toMs(d?.at) ?? 0 });
		}
	} catch (error) {
		console.warn("[League] Could not read last prices:", error);
	}
	return out;
}

export async function writeLastPrices(entries: Array<{ symbol: string; price: number; atMs: number; prevClose: number | null }>): Promise<void> {
	if (entries.length === 0) return;
	try {
		for (let i = 0; i < entries.length; i += 450) {
			const batch = adminDb.batch();
			for (const e of entries.slice(i, i + 450)) {
				batch.set(adminDb.collection(COLLECTIONS.prices).doc(e.symbol), {
					price: e.price, at: Timestamp.fromMillis(e.atMs), source: "finnhub", prevClose: e.prevClose,
				});
			}
			await batch.commit();
		}
	} catch (error) {
		console.warn("[League] Could not write last prices:", error);
	}
}

export interface SymbolCloses {
	prices: Record<string, number>;
	spy: number | null;
}

const closesCache = new Map<string, { value: SymbolCloses | null; at: number }>();

/** leagueSymbolCloses/{dayKey}: closes of held symbols and SPY (cached 10 min per instance). */
export async function loadSymbolCloses(dayKey: string, nowMs = Date.now()): Promise<SymbolCloses | null> {
	const hit = closesCache.get(dayKey);
	if (hit && nowMs - hit.at < 10 * 60_000) return hit.value;
	try {
		const snap = await adminDb.collection(COLLECTIONS.symbolCloses).doc(dayKey).get();
		const d = snap.data();
		const value = snap.exists && d
			? {
					prices: Object.fromEntries(Object.entries(obj(d.prices)).filter((e): e is [string, number] => typeof e[1] === "number")),
					spy: numOrNull(d.spy),
				}
			: null;
		if (closesCache.size > 50) closesCache.clear();
		closesCache.set(dayKey, { value, at: nowMs });
		return value;
	} catch (error) {
		console.warn(`[League] Could not read symbol closes for ${dayKey}:`, error);
		return hit?.value ?? null;
	}
}

export function rememberSymbolCloses(dayKey: string, value: SymbolCloses, nowMs = Date.now()): void {
	closesCache.set(dayKey, { value, at: nowMs });
}

// ── Names and photos from Firebase Auth ───────────────────────────────────────

const profileCache = new Map<string, { value: AuthProfile; at: number }>();

/** The caller's Auth displayName/photoURL (60 s per-instance cache). */
export async function authProfile(uid: string, nowMs = Date.now()): Promise<AuthProfile> {
	const hit = profileCache.get(uid);
	if (hit && nowMs - hit.at < 60_000) return hit.value;
	try {
		const user = await adminAuth.getUser(uid);
		const value = { displayName: user.displayName ?? null, photoURL: user.photoURL ?? null };
		if (profileCache.size > 5000) profileCache.clear();
		profileCache.set(uid, { value, at: nowMs });
		return value;
	} catch (error) {
		console.warn("[League] Could not read the Auth profile:", error);
		return hit?.value ?? { displayName: null, photoURL: null };
	}
}

export function forgetProfile(uid: string): void {
	profileCache.delete(uid);
}

/**
 * False only when Firebase Auth answers that the user does not exist. An outage is not an
 * answer: then the user is taken to exist, as the token says.
 */
export async function authUserExists(uid: string): Promise<boolean> {
	try {
		await adminAuth.getUser(uid);
		return true;
	} catch (error) {
		return (error as { code?: unknown } | null)?.code !== "auth/user-not-found";
	}
}

/** Names and photos for many players (Admin getUsers, 100 per call). Deleted users are absent. */
export async function authProfiles(uids: string[]): Promise<Map<string, AuthProfile>> {
	const out = new Map<string, AuthProfile>();
	for (let i = 0; i < uids.length; i += 100) {
		const result = await adminAuth.getUsers(uids.slice(i, i + 100).map((uid) => ({ uid })));
		for (const user of result.users) out.set(user.uid, { displayName: user.displayName ?? null, photoURL: user.photoURL ?? null });
	}
	return out;
}

// ── Snapshot lease (leagueMeta/jobs) ──────────────────────────────────────────

export const INSTANCE_ID = randomBase62(10);

export interface JobsMeta {
	lastCloseDay: string | null;
	/** Players taken off the roster so far (removeFromBoards), as this run found the counter. */
	removals: number;
}

/** Takes the single-flight snapshot lease for LEASE_MS. Null when another instance holds it. */
export async function takeLease(nowMs: number): Promise<JobsMeta | null> {
	const ref = metaRef();
	return adminDb.runTransaction(async (tx) => {
		const snap = await tx.get(ref);
		const d = snap.exists ? (snap.data() ?? {}) : {};
		if (num(d.leaseUntil) > nowMs && d.leaseOwner !== INSTANCE_ID) return null;
		tx.set(ref, { leaseOwner: INSTANCE_ID, leaseUntil: nowMs + LEASE_MS }, { merge: true });
		return { lastCloseDay: strOrNull(d.lastCloseDay), removals: num(d.removals) };
	});
}

/** Records the run and frees the lease (only if this instance still holds it). */
export async function releaseLease(patch: DocumentData): Promise<void> {
	const ref = metaRef();
	try {
		await adminDb.runTransaction(async (tx) => {
			const snap = await tx.get(ref);
			const mine = snap.data()?.leaseOwner === INSTANCE_ID;
			tx.set(ref, mine ? { ...patch, leaseOwner: null, leaseUntil: 0 } : patch, { merge: true });
		});
	} catch (error) {
		console.warn("[League] Could not release the snapshot lease:", error);
	}
}

// ── Batched writes ────────────────────────────────────────────────────────────

/** One op: the writes it queues land together or not at all (a failed batch retries each op in a batch of its own). */
export type WriteOp = (batch: WriteBatch) => void;

/** gRPC NOT_FOUND: an update's document does not exist. */
const NOT_FOUND = 5;

/**
 * Commits ops in batches; a failed batch is retried op by op. `chunk` counts ops, so an op
 * that queues several writes needs a smaller one (Firestore takes 500 writes a batch).
 * Returns the number of ops that failed. An op whose document is gone is passed over and is
 * not a failure: the close run's update of an account that was deleted after the run read it.
 */
export async function commitOps(ops: WriteOp[], chunk = 450): Promise<number> {
	let failures = 0;
	for (let i = 0; i < ops.length; i += chunk) {
		const slice = ops.slice(i, i + chunk);
		const batch = adminDb.batch();
		slice.forEach((op) => op(batch));
		try {
			await batch.commit();
		} catch {
			for (const op of slice) {
				const single = adminDb.batch();
				op(single);
				try {
					await single.commit();
				} catch (error) {
					if ((error as { code?: unknown } | null)?.code === NOT_FOUND) continue;
					failures++;
					console.warn("[League] A snapshot write failed:", error);
				}
			}
		}
	}
	return failures;
}

export const timestamp = (ms: number): Timestamp => Timestamp.fromMillis(ms);
