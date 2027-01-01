// The League API operations behind routes/league.ts (contract v1, design.md section 9).
import { adminAuth, adminDb } from "../../firebaseAdmin.js";
import { getQuote } from "../finnhubService.js";
import { rankChange, selectWindow, viewFor, playerRowJson, type BoardView } from "./board.js";
import {
	BENCHMARK, COLLECTIONS, FILL_QUOTE_MAX_AGE_MS, NAME_CHANGES_PER_DAY, PHOTO_CHANGES_PER_HOUR, QUOTE_RETRY_AFTER_SEC,
	TRADE_TIME_MAX_AGE_MS, VALUE_QUOTE_MAX_AGE_MS, iso, round4,
} from "./constants.js";
import { LeagueError, invalidRequest, notFound, sessionOver } from "./errors.js";
import { ORDER_ID_RE, applyOrder, bumpCounter, newAccount, parseOrder } from "./ledger.js";
import { etDayKey, nextEtMidnight, weekBaseDay } from "./marketHours.js";
import type { Account, AuthProfile, Board, BoardPhoto, Market, Period, PricePoint, TradeRec } from "./model.js";
import {
	PHOTO_ID_RE, PUBLIC_ID_RE, boardPhoto, checkProfileName, cleanName, initialOf, isOwnPhotoUrl, photoUrl, publicName,
} from "./names.js";
import { preparePhoto } from "./photos.js";
import { marketNow, priceBook } from "./prices.js";
import { maybeRefreshBoards } from "./snapshot.js";
import {
	accountFromDoc, accountRef, accountToDoc, authProfile, authUserExists, forgetProfile, loadAccount,
	loadBoard, loadSymbolCloses, newPhotoId, newPublicId, photoDoc, photoRef, removeFromBoards, tradeFromDoc, tradeRef,
	tradeToDoc, tradesCol, writeLastPrices,
} from "./store.js";
import {
	NO_RANK, positionJson, priceOf, realizedJson, returnPct, summaryJson, tradeJson, valueAccount, weekBase,
	type RankInfo, type Valuation, type WeekBase,
} from "./valuation.js";

// ── Standing: the caller valued now and placed on both boards ─────────────────

interface Standing {
	joined: boolean;
	listed: boolean;
	name: string;
	initial: string;
	photo: BoardPhoto | null;
	valuation: Valuation | null;
	base: WeekBase;
	/** weekBaseDay(now), the trailing week's base day for positions. */
	baseDay: string;
	weekPct: number;
	allTimePct: number;
	picks: number;
	prices: Map<string, PricePoint>;
	oldestQuoteAt: number | null;
	boards: Record<Period, Board | null>;
	views: Record<Period, { view: BoardView; provisional: boolean }>;
	rank: RankInfo;
}

async function standing(uid: string, account: Account | null, profile: AuthProfile, now: Date, overrides?: Map<string, PricePoint>): Promise<Standing> {
	const nowMs = now.getTime();
	const joined = !!account && account.tradeCount > 0;
	const symbols = joined && account ? Object.keys(account.positions) : [];
	const [book, week, allTime] = await Promise.all([
		symbols.length > 0
			? priceBook([...symbols, BENCHMARK], overrides)
			: Promise.resolve({ prices: new Map<string, PricePoint>(overrides ?? []), oldestQuoteAt: null }),
		loadBoard("week", nowMs),
		loadBoard("allTime", nowMs),
	]);
	const valuation = joined && account ? valueAccount(account, book.prices) : null;
	const baseDay = weekBaseDay(now);
	const base = weekBase(joined ? account : null, baseDay);
	const weekPct = valuation ? returnPct(valuation.valueCents, base.baseCents) : 0;
	const allTimePct = valuation && account ? returnPct(valuation.valueCents, account.startingCashCents) : 0;
	const listed = joined && !!account && !account.hidden;
	const name = publicName(account?.nameOverride ?? profile.displayName);
	const initial = initialOf(name);
	const photo = boardPhoto(profile.photoURL, account);
	const picks = symbols.length;
	const boards: Record<Period, Board | null> = { week, allTime };

	const place = (period: Period): { view: BoardView; provisional: boolean } => {
		const board = boards[period];
		const onBoard = !!board && board.rows.some((r) => r.uid === uid);
		const provisional = listed && (!board || !onBoard || (account?.lastTradeAtMs ?? 0) > board.asOfMs);
		const row = listed && account
			? {
					uid, publicId: account.publicId, name, initial, photo, picks,
					returnPct: period === "week" ? weekPct : allTimePct,
					firstTradeAtMs: account.firstTradeAtMs ?? account.createdAtMs,
				}
			: null;
		return { view: viewFor(board?.rows ?? [], { uid, listed, provisional, row }), provisional };
	};
	const views = { week: place("week"), allTime: place("allTime") };
	const rank: RankInfo = listed
		? {
				week: views.week.view.myRank,
				allTime: views.allTime.view.myRank,
				weekChange: rankChange(account, "week", views.week.view.myRank, week),
				allTimeChange: rankChange(account, "allTime", views.allTime.view.myRank, allTime),
				provisional: views.week.provisional || views.allTime.provisional,
			}
		: { ...NO_RANK };
	return {
		joined, listed, name, initial, photo, valuation, base, baseDay, weekPct, allTimePct, picks,
		prices: book.prices, oldestQuoteAt: book.oldestQuoteAt, boards, views, rank,
	};
}

function playerJson(account: Account | null, s: Standing, apiBase: string) {
	return {
		id: s.joined && account ? account.publicId : null,
		displayName: s.name,
		initial: s.initial,
		photoURL: photoUrl(s.photo, apiBase),
	};
}

async function positionsJson(account: Account, s: Standing) {
	const entries = Object.entries(account.positions).sort((a, b) => b[1].lastTradeAtMs - a[1].lastTradeAtMs);
	if (entries.length === 0) return [];
	const baseCloses = await loadSymbolCloses(s.baseDay);
	const spyNow = s.prices.get(BENCHMARK)?.price ?? null;
	return entries.map(([symbol, pos]) =>
		positionJson(symbol, pos, priceOf(symbol, pos, s.prices), { baseDay: s.baseDay, baseCloses: baseCloses?.prices ?? null, spyNow }),
	);
}

// ── GET /api/league/me ────────────────────────────────────────────────────────

export async function getMe(uid: string, apiBase: string, now: Date = new Date()) {
	const [account, profile, market] = await Promise.all([loadAccount(uid), authProfile(uid), marketNow(now)]);
	const s = await standing(uid, account, profile, now);
	maybeRefreshBoards(s.boards.week, now);
	return {
		joined: s.joined,
		player: playerJson(account, s, apiBase),
		account: summaryJson(s.joined ? account : null, s.valuation, s.base, s.rank),
		positions: s.joined && account ? await positionsJson(account, s) : [],
		realized: s.joined && account ? account.realized.map(realizedJson) : [],
		asOf: iso(s.oldestQuoteAt ?? now.getTime()),
		market,
	};
}

// ── GET /api/league/me/trades ─────────────────────────────────────────────────

function intParam(value: unknown, fallback: number, min: number, max: number, field: string): number {
	if (value === undefined) return fallback;
	if (typeof value !== "string" || !/^\d+$/.test(value)) throw invalidRequest(field, `${field} must be an integer from ${min} to ${max}`);
	const n = Number(value);
	if (n < min || n > max) throw invalidRequest(field, `${field} must be an integer from ${min} to ${max}`);
	return n;
}

export async function listMyTrades(uid: string, query: Record<string, unknown>) {
	const limit = intParam(query.limit, 50, 1, 100, "limit");
	let query$ = tradesCol(uid).orderBy("filledAt", "desc");
	if (query.cursor !== undefined) {
		const id = typeof query.cursor === "string" ? Buffer.from(query.cursor, "base64url").toString("utf8") : "";
		if (!ORDER_ID_RE.test(id)) throw invalidRequest("cursor", "cursor is not one this API gave");
		const cursorSnap = await tradeRef(uid, id).get();
		if (!cursorSnap.exists) throw invalidRequest("cursor", "cursor is not one this API gave");
		query$ = query$.startAfter(cursorSnap);
	}
	const snap = await query$.limit(limit + 1).get();
	const docs = snap.docs.slice(0, limit);
	return {
		trades: docs.map((d) => tradeJson(tradeFromDoc(d.id, d.data()))),
		nextCursor: snap.docs.length > limit ? Buffer.from(docs[docs.length - 1].id, "utf8").toString("base64url") : null,
	};
}

// ── A new account ─────────────────────────────────────────────────────────────

/**
 * The fresh $10,000 account that a first order, name or photo starts, for a caller whose
 * Firebase account still exists. authMiddleware checks the token and not Firebase Auth, so
 * a token outlives a deleted account by up to an hour (the website left open in a tab while
 * Delete account ran on the phone). Without this that tab's next order would start league
 * data that nobody can sign in to delete. Called where the account would be written.
 */
async function openAccount(uid: string, nowMs: number): Promise<Account> {
	if (!(await authUserExists(uid))) throw sessionOver();
	return newAccount(uid, newPublicId(), nowMs);
}

// ── POST /api/league/orders ───────────────────────────────────────────────────

interface Filled {
	replayed: boolean;
	account: Account;
	trade: TradeRec;
}

async function orderResponse(uid: string, filled: Filled, market: Market, now: Date, overrides?: Map<string, PricePoint>) {
	const profile = await authProfile(uid);
	const s = await standing(uid, filled.account, profile, now, overrides);
	const symbol = filled.trade.symbol;
	const pos = filled.account.positions[symbol];
	let position = null;
	if (pos) {
		const baseCloses = await loadSymbolCloses(s.baseDay);
		position = positionJson(symbol, pos, priceOf(symbol, pos, s.prices), {
			baseDay: s.baseDay,
			baseCloses: baseCloses?.prices ?? null,
			spyNow: s.prices.get(BENCHMARK)?.price ?? null,
		});
	}
	return {
		replayed: filled.replayed,
		trade: tradeJson(filled.trade),
		position,
		account: summaryJson(filled.account, s.valuation, s.base, s.rank),
		market,
	};
}

/**
 * The 200 for an order that is stored (filled just now, or replayed). Reading the caller's
 * standing can still fail at this point, on a Firestore hiccup while the boards load, and
 * that must not turn into an error: "nothing is written on any error" (9.4) is what lets a
 * client send its next confirm as a new order, and this one is written. The answer then
 * falls back to the account valued at the fill's own quote and each position's last fill
 * price (never an invented one), with the rank unknown until the client's next read.
 */
async function storedOrderResponse(uid: string, filled: Filled, market: Market, now: Date, overrides?: Map<string, PricePoint>) {
	try {
		return await orderResponse(uid, filled, market, now, overrides);
	} catch (error) {
		console.error("[League] An order is stored but the standing after it could not be read:", error);
		const { account, trade } = filled;
		const prices = new Map<string, PricePoint>(overrides ?? []);
		const baseDay = weekBaseDay(now);
		const pos = account.positions[trade.symbol];
		return {
			replayed: filled.replayed,
			trade: tradeJson(trade),
			position: pos
				? positionJson(trade.symbol, pos, priceOf(trade.symbol, pos, prices), { baseDay, baseCloses: null, spyNow: null })
				: null,
			account: summaryJson(account, valueAccount(account, prices), weekBase(account, baseDay), { ...NO_RANK }),
			market,
		};
	}
}

/**
 * Fills a practice order at a fresh real quote, inside one Firestore transaction.
 * The clientOrderId is the trade doc id: a retry of the same confirm replays the
 * first result and never fills twice. Nothing is written on any refusal.
 */
export async function placeOrder(uid: string, body: unknown, now: Date = new Date()) {
	const order = parseOrder(body);
	const nowMs = now.getTime();

	// A retry of a confirm that already filled replays it, even after the market closed.
	const earlier = await tradeRef(uid, order.clientOrderId).get();
	if (earlier.exists) {
		const [account, market] = await Promise.all([loadAccount(uid), marketNow(now)]);
		if (account) return storedOrderResponse(uid, { replayed: true, account, trade: tradeFromDoc(earlier.id, earlier.data() ?? {}) }, market, now);
	}

	const market = await marketNow(now);
	if (!market.tradable) {
		throw new LeagueError(409, "market_closed", "Practice trades fill in the regular US session only", {
			session: market.session,
			nextOpen: market.nextOpen,
		});
	}
	const [quote, spy] = await Promise.all([
		getQuote(order.symbol, { maxAgeMs: FILL_QUOTE_MAX_AGE_MS }),
		order.side === "buy" ? getQuote(BENCHMARK, { maxAgeMs: VALUE_QUOTE_MAX_AGE_MS }) : Promise.resolve(null),
	]);
	if (!quote || !(quote.price > 0) || quote.tradeTime === null || nowMs - quote.tradeTime > TRADE_TIME_MAX_AGE_MS) {
		throw new LeagueError(503, "quote_unavailable", `No live price for ${order.symbol} right now`, { retryAfterSec: QUOTE_RETRY_AFTER_SEC });
	}
	const fill = { price: quote.price, atMs: quote.tradeTime, source: "finnhub" as const, session: market.session };
	const ctx = { nowMs, dayKey: etDayKey(now), resetsAt: nextEtMidnight(now).toISOString(), spyPrice: spy?.price ?? null };

	const filled = await adminDb.runTransaction(async (tx): Promise<Filled> => {
		const aRef = accountRef(uid);
		const tRef = tradeRef(uid, order.clientOrderId);
		const accountSnap = await tx.get(aRef);
		const tradeSnap = await tx.get(tRef);
		const account = accountSnap.exists ? accountFromDoc(uid, accountSnap.data() ?? {}) : await openAccount(uid, nowMs);
		if (tradeSnap.exists) return { replayed: true, account, trade: tradeFromDoc(tradeSnap.id, tradeSnap.data() ?? {}) };
		const applied = applyOrder(account, order, fill, ctx);
		tx.set(aRef, accountToDoc(applied.account));
		tx.set(tRef, tradeToDoc(applied.trade));
		return { replayed: false, ...applied };
	});

	if (!filled.replayed) {
		await writeLastPrices([{ symbol: order.symbol, price: quote.price, atMs: quote.tradeTime, prevClose: quote.prevClose }]);
	}
	const overrides = new Map<string, PricePoint>([
		[order.symbol, { price: quote.price, atMs: quote.tradeTime, source: "finnhub", changePct: quote.changePct }],
	]);
	return storedOrderResponse(uid, filled, market, now, overrides);
}

// ── GET /api/league/leaderboard ───────────────────────────────────────────────

export async function getLeaderboard(uid: string, query: Record<string, unknown>, apiBase: string, now: Date = new Date()) {
	const rawPeriod = query.period ?? "week";
	if (rawPeriod !== "week" && rawPeriod !== "allTime") {
		throw new LeagueError(400, "invalid_period", 'period must be "week" or "allTime"');
	}
	const period: Period = rawPeriod;
	const top = intParam(query.top, 5, 1, 50, "top");
	const around = intParam(query.around, 1, 0, 5, "around");

	const [account, profile] = await Promise.all([loadAccount(uid), authProfile(uid)]);
	const s = await standing(uid, account, profile, now);
	maybeRefreshBoards(s.boards.week, now);
	const board = s.boards[period];
	const { view, provisional } = s.views[period];
	const window = selectWindow(view, top, around);
	return {
		period,
		label: period === "week" ? "Trailing 7 days" : "All time",
		asOf: board ? iso(board.asOfMs) : null,
		computedAt: board ? iso(board.computedAtMs) : null,
		nextUpdateAt: board?.nextUpdateAtMs != null ? iso(board.nextUpdateAtMs) : null,
		stale: board?.stale ?? false,
		playerCount: view.rows.length,
		benchmark: { symbol: BENCHMARK, returnPct: period === "week" && board?.benchmarkPct != null ? round4(board.benchmarkPct) : null },
		top: window.top.map((r) => playerRowJson(r, uid, apiBase)),
		around: window.around.map((r) => playerRowJson(r, uid, apiBase)),
		me: {
			rank: view.myRank,
			id: s.joined && account ? account.publicId : null,
			displayName: s.name,
			initial: s.initial,
			photoURL: photoUrl(s.photo, apiBase),
			returnPct: round4(period === "week" ? s.weekPct : s.allTimePct),
			picks: s.picks,
			isMe: true as const,
			listed: s.listed,
			rankChange: period === "week" ? s.rank.weekChange : s.rank.allTimeChange,
			provisional: s.listed && provisional,
		},
	};
}

// ── PUT /api/league/me/profile ────────────────────────────────────────────────

/** Loads the account in a transaction (a fresh one if missing), applies `change`, writes it. */
async function updateAccount(uid: string, nowMs: number, change: (a: Account) => Account): Promise<Account> {
	return adminDb.runTransaction(async (tx) => {
		const ref = accountRef(uid);
		const snap = await tx.get(ref);
		const current = snap.exists ? accountFromDoc(uid, snap.data() ?? {}) : await openAccount(uid, nowMs);
		const next = { ...change(current), version: current.version + 1, updatedAtMs: nowMs };
		tx.set(ref, accountToDoc(next));
		return next;
	});
}

export async function updateProfile(uid: string, body: unknown, apiBase: string, now: Date = new Date()) {
	const raw = body && typeof body === "object" ? (body as Record<string, unknown>).displayName : undefined;
	if (typeof raw !== "string") throw invalidRequest("displayName", "displayName must be a string");
	const check = checkProfileName(raw);
	if (!check.ok) throw new LeagueError(400, "invalid_name", "That name is not accepted", { reason: check.reason });
	const nowMs = now.getTime();
	const dayKey = etDayKey(now);
	const account = await updateAccount(uid, nowMs, (a) => {
		const nameChangesDay = bumpCounter(a.nameChangesDay, dayKey, NAME_CHANGES_PER_DAY);
		if (!nameChangesDay) {
			throw new LeagueError(429, "name_change_limit", "Too many name changes today", {
				limit: NAME_CHANGES_PER_DAY,
				resetsAt: nextEtMidnight(now).toISOString(),
			});
		}
		return { ...a, nameChangesDay };
	});
	// The same two places the website's own name editor writes.
	await adminAuth.updateUser(uid, { displayName: check.name });
	const userRef = adminDb.collection("users").doc(uid);
	const userSnap = await userRef.get();
	if (userSnap.exists) await userRef.update({ displayName: check.name, updatedAt: new Date(nowMs).toISOString() });
	forgetProfile(uid);
	const profile = await authProfile(uid);
	const name = publicName(account.nameOverride ?? check.name);
	return {
		player: {
			id: account.tradeCount > 0 ? account.publicId : null,
			displayName: name,
			initial: initialOf(name),
			photoURL: photoUrl(boardPhoto(profile.photoURL, account), apiBase),
		},
		name: check.name,
	};
}

// ── PUT and DELETE /api/league/me/photo, GET /api/league/photos/:photoId ──────

export async function setPhoto(uid: string, body: unknown, apiBase: string, now: Date = new Date()) {
	const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
	const photo = preparePhoto(b.contentType, b.data);
	const nowMs = now.getTime();
	const hourKey = now.toISOString().slice(0, 13);
	const photoId = newPhotoId();
	await adminDb.runTransaction(async (tx) => {
		const ref = accountRef(uid);
		const snap = await tx.get(ref);
		const current = snap.exists ? accountFromDoc(uid, snap.data() ?? {}) : await openAccount(uid, nowMs);
		const photoChangesHour = bumpCounter(current.photoChangesHour, hourKey, PHOTO_CHANGES_PER_HOUR);
		if (!photoChangesHour) {
			throw new LeagueError(429, "photo_limit", "Too many photo changes this hour", {
				limit: PHOTO_CHANGES_PER_HOUR,
				resetsAt: new Date(Date.parse(`${hourKey}:00:00.000Z`) + 3_600_000).toISOString(),
			});
		}
		if (current.photoId) tx.delete(photoRef(current.photoId));
		tx.set(photoRef(photoId), photoDoc(uid, photo.contentType, photo.bytes, photo.width, photo.height, nowMs));
		tx.set(ref, accountToDoc({ ...current, photoId, photoChangesHour, version: current.version + 1, updatedAtMs: nowMs }));
	});
	// Auth keeps one stable absolute URL; each response builds one the caller can load.
	const publicBase = (process.env.PUBLIC_API_BASE_URL ?? "").trim().replace(/\/+$/, "") || apiBase;
	await adminAuth.updateUser(uid, { photoURL: `${publicBase}/api/league/photos/${photoId}` });
	forgetProfile(uid);
	return { photoURL: `${apiBase}/api/league/photos/${photoId}` };
}

async function clearOwnAuthPhoto(uid: string): Promise<void> {
	forgetProfile(uid);
	const profile = await authProfile(uid);
	if (isOwnPhotoUrl(profile.photoURL)) await adminAuth.updateUser(uid, { photoURL: null });
	forgetProfile(uid);
}

export async function clearPhoto(uid: string) {
	await adminDb.runTransaction(async (tx) => {
		const ref = accountRef(uid);
		const snap = await tx.get(ref);
		if (!snap.exists) return;
		const current = accountFromDoc(uid, snap.data() ?? {});
		if (!current.photoId) return;
		tx.delete(photoRef(current.photoId));
		tx.set(ref, accountToDoc({ ...current, photoId: null, version: current.version + 1, updatedAtMs: Date.now() }));
	});
	await clearOwnAuthPhoto(uid);
	return { photoURL: null };
}

export async function readPhoto(photoId: string): Promise<{ bytes: Buffer; contentType: string } | null> {
	if (!PHOTO_ID_RE.test(photoId)) return null;
	const snap = await photoRef(photoId).get();
	if (!snap.exists) return null;
	const d = snap.data() ?? {};
	const raw: unknown = d.bytes;
	const bytes = Buffer.isBuffer(raw) ? raw : raw instanceof Uint8Array ? Buffer.from(raw) : null;
	if (!bytes) return null;
	return { bytes, contentType: d.contentType === "image/png" ? "image/png" : "image/jpeg" };
}

// ── POST /api/league/internal/players/:id/moderate ────────────────────────────

export async function moderatePlayer(publicId: string, body: unknown) {
	if (!PUBLIC_ID_RE.test(publicId)) throw notFound();
	const b = body && typeof body === "object" ? (body as Record<string, unknown>) : {};
	if (b.hidden !== undefined && typeof b.hidden !== "boolean") throw invalidRequest("hidden", "hidden must be a boolean");
	if (b.clearPhoto !== undefined && typeof b.clearPhoto !== "boolean") throw invalidRequest("clearPhoto", "clearPhoto must be a boolean");
	let nameOverride: string | null | undefined;
	if (b.nameOverride === null) nameOverride = null;
	else if (b.nameOverride !== undefined) {
		const cleaned = cleanName(b.nameOverride);
		if (!cleaned || Array.from(cleaned).length > 40) throw invalidRequest("nameOverride", "nameOverride must be 1-40 characters or null");
		nameOverride = cleaned;
	}

	const found = await adminDb.collection(COLLECTIONS.accounts).where("publicId", "==", publicId).limit(1).get();
	if (found.empty) throw notFound();
	const uid = found.docs[0].id;
	const nowMs = Date.now();
	const account = await adminDb.runTransaction(async (tx) => {
		const ref = accountRef(uid);
		const snap = await tx.get(ref);
		if (!snap.exists) throw notFound();
		const current = accountFromDoc(uid, snap.data() ?? {});
		const next: Account = { ...current, version: current.version + 1, updatedAtMs: nowMs };
		if (typeof b.hidden === "boolean") next.hidden = b.hidden;
		if (b.clearPhoto === true) {
			if (current.photoId) tx.delete(photoRef(current.photoId));
			next.photoId = null;
			next.photoHidden = true;
		} else if (b.clearPhoto === false) {
			next.photoHidden = false;
		}
		if (nameOverride !== undefined) next.nameOverride = nameOverride;
		tx.set(ref, accountToDoc(next));
		return next;
	});
	// A player hidden now leaves the stored boards now, not at the next snapshot (which, after
	// Friday's close, is Monday's). A new name or a cleared photo shows from the next snapshot.
	if (b.hidden === true) await removeFromBoards(uid, { deleteAccount: false });
	if (b.clearPhoto === true) await clearOwnAuthPhoto(uid);
	return { id: publicId, hidden: account.hidden, photoHidden: account.photoHidden, nameOverride: account.nameOverride };
}
