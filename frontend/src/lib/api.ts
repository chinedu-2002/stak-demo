import { auth } from "./firebase";
import { getTodayKey } from "./utils";
import { forgetDeletedAccountInThisBrowser } from "../data/deleteAccount";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "http://localhost:3001";

async function getAuthToken(): Promise<string | null> {
	const user = auth.currentUser;
	if (!user) return null;
	return user.getIdToken();
}

/**
 * The server's code on a 401 for a token whose account was deleted (finish brief 4, B9). A Firebase ID token stays
 * valid for up to an hour after DELETE /api/me, so another tab, another browser or the app can still send one; the
 * server refuses it with this code and writes nothing for that account.
 */
export const ACCOUNT_DELETED = "account_deleted";

/** A failed answer's JSON object body; null when there is none or it is not JSON (a proxy page, an empty body). */
async function errorBody(response: Response): Promise<Record<string, unknown> | null> {
	try {
		if (typeof response.json !== "function") return null;
		const parsed: unknown = await response.json();
		return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? (parsed as Record<string, unknown>) : null;
	} catch {
		return null;
	}
}

/**
 * On a 401 `account_deleted` the site signs out (finish brief 4, W2; owner 2026-11-21 answer 5), so an open tab cannot
 * go on using - or bring back - an account that was deleted here, in another tab, on another device or in the app.
 * True when it was that answer; nothing is retried then.
 */
function endDeletedSession(status: number, body: Record<string, unknown> | null): boolean {
	if (status !== 401 || body?.code !== ACCOUNT_DELETED) return false;
	// The account was deleted somewhere else (another tab or browser, or the app): this browser also drops its own
	// copies for it - the day's swipe state, the deck order and the Playground questions - as the delete page does
	// for a delete made here (lead, 2026-11-21, round 4b review's question).
	const uid = auth.currentUser?.uid;
	if (uid) forgetDeletedAccountInThisBrowser(uid);
	if (typeof auth.signOut === "function") auth.signOut().catch(() => {});
	return true;
}

async function apiRequest<T>(
	endpoint: string,
	options: RequestInit = {},
): Promise<T> {
	const token = await getAuthToken();

	const headers: Record<string, string> = {
		"Content-Type": "application/json",
		...((options.headers as Record<string, string>) || {}),
	};

	if (token) {
		headers.Authorization = `Bearer ${token}`;
	}

	const response = await fetch(`${API_BASE_URL}${endpoint}`, {
		...options,
		headers,
	});

	if (!response.ok) {
		// A deleted account's still-valid token (B9): sign out here too.
		if (response.status === 401) endDeletedSession(response.status, await errorBody(response));
		throw new Error(`API error: ${response.status} ${response.statusText}`);
	}

	return response.json();
}

// User profile
export function getProfile() {
	return apiRequest<{ uid: string; email: string; displayName: string; phone?: string; preferences: Record<string, unknown> & { interests?: string[] }; onboardingCompleted?: boolean }>("/api/me");
}

export function updateProfile(data: { displayName?: string; phone?: string; preferences?: Record<string, unknown> & { interests?: string[] }; onboardingCompleted?: boolean }) {
	return apiRequest("/api/me", {
		method: "PUT",
		body: JSON.stringify(data),
	});
}

// Brands
// Lightweight summary of every brand -- excludes culturalContext,
// personalityDescription, and each financial metric's label/explanation/
// culturalTranslation, so this stays small as the catalog grows (~225KB for
// 333 entries vs ~850KB for the fully-bundled equivalent). Use getBrandDetail
// for one brand's full profile when actually viewing its detail sheet.
export function getBrandsList() {
	return apiRequest<{ brands: import("@stak/shared").BrandSummary[] }>("/api/brands");
}

export function getBrandDetail(id: string) {
	return apiRequest<import("@stak/shared").BrandProfile>(`/api/brands/${encodeURIComponent(id)}`);
}

export function getPopularBrands() {
	return apiRequest<{ brandIds: string[] }>("/api/brands/popular");
}

// Stak
export function getStak() {
	return apiRequest<{ brandIds: string[] }>("/api/me/stak");
}

export function saveStak(brandIds: string[]) {
	return apiRequest("/api/me/stak", {
		method: "PUT",
		body: JSON.stringify({ brandIds }),
	});
}

// Passed brands (left-swiped)
export function getPassedBrands() {
	return apiRequest<{ entries: { id: string; at: number }[] }>("/api/me/passed");
}

export function savePassedBrands(entries: { id: string; at: number }[]) {
	return apiRequest("/api/me/passed", {
		method: "PUT",
		body: JSON.stringify({ entries }),
	});
}

// Swipe
export interface RecordSwipeResponse {
	success: boolean;
	limitReached?: boolean;
	dailySwipeCount: number;
	dailySwipeLimit: number;
	streakUpdate?: unknown;
}

export function recordSwipe(
	brandId: string,
	direction: "left" | "right",
	meta?: { ticker?: string; categories?: string[]; stakSize?: number; timeOnCardMs?: number; swipeVelocity?: number },
) {
	return apiRequest<RecordSwipeResponse>("/api/swipe", {
		method: "POST",
		body: JSON.stringify({ brandId, direction, todayKey: getTodayKey(), ...meta }),
	});
}

export function recordEngagement(
	type: "learn_more" | "removed_from_stak",
	brandId: string,
	meta?: { ticker?: string; categories?: string[] },
) {
	return apiRequest("/api/swipe/event", {
		method: "POST",
		body: JSON.stringify({ type, brandId, ...meta }),
	});
}

/** Track any named event to Firestore (shows up in the analytics dashboard).
 *  Sends todayKey so the backend can credit streak-affecting event types
 *  (brand_tap, playground_activity) to the user's own local day, same as
 *  recordSwipe -- a streak is a personal daily habit, not a market concept. */
export function trackEvent(
	type: string,
	params?: Record<string, unknown>,
) {
	return apiRequest("/api/swipe/event", {
		method: "POST",
		body: JSON.stringify({ type, params, todayKey: getTodayKey() }),
	});
}

// News
export interface EarningsSignal {
	status: "upcoming" | "beat" | "miss" | "none";
	date: string | null;
}

export function getCompanyNews(symbol: string, name?: string) {
	const query = name ? `?name=${encodeURIComponent(name)}` : "";
	return apiRequest<{
		articles: import("@stak/shared").NewsArticle[];
		earningsSignal: EarningsSignal;
	}>(`/api/news/company/${symbol}${query}`);
}

export function getMarketNews() {
	return apiRequest<{ articles: import("@stak/shared").NewsArticle[] }>("/api/news/market");
}

export function searchNews(query: string) {
	return apiRequest<{ articles: import("@stak/shared").NewsArticle[] }>(
		`/api/news/search?q=${encodeURIComponent(query)}`,
	);
}

export function getIntelCards() {
	return apiRequest<{ cards: import("@/data/intelCards").IntelCard[] | null }>("/api/intel-cards");
}

export function getIntelState() {
	return apiRequest<{ lastDate: string; queue: string[]; readIds: string[] }>("/api/me/intel-state");
}

export function saveIntelState(lastDate: string, queue: string[], readIds: string[]) {
	return apiRequest("/api/me/intel-state", {
		method: "PUT",
		body: JSON.stringify({ lastDate, queue, readIds }),
	});
}

export function getDeckOrder() {
	return apiRequest<{ order: string[] }>("/api/me/deck-order");
}

export function saveDeckOrder(order: string[]) {
	return apiRequest("/api/me/deck-order", {
		method: "PUT",
		body: JSON.stringify({ order }),
	});
}

export function getDailySwipeCount() {
	return apiRequest<{ date: string; count: number }>("/api/me/daily-swipes");
}

export interface SwipeLimitIncrementResponse {
	accepted: boolean;
	count: number;
	limit: number;
}

/** Server-authoritative increment for the search-add / global add-to-stak paths,
 *  which don't go through recordSwipe(). Never trust a client-side count. */
export function incrementSwipeCountServer() {
	return apiRequest<SwipeLimitIncrementResponse>("/api/me/swipes/increment", {
		method: "POST",
		body: JSON.stringify({ todayKey: getTodayKey() }),
	});
}

export interface LiveQuote {
	price: number;
	change: number;
	changePercent: number;
	high: number;
	low: number;
	open: number;
	prevClose: number;
	marketState?: "PRE" | "REGULAR" | "POST" | "POSTPOST" | "PREPRE" | "CLOSED";
	extendedPrice?: number | null;
	extendedChange?: number | null;
	extendedChangePercent?: number | null;
}

export interface LiveMetrics {
	peRatio: number | null;
	marketCap: string | null;
	revenueGrowth: string | null;
	profitMargin: string | null;
	beta: number | null;
	dividendYield: string | null;
	week52High: number | null;
	week52Low: number | null;
}



export function getStockData(symbol: string) {
	return apiRequest<{ quote: LiveQuote | null; metrics: LiveMetrics }>(`/api/stock/${encodeURIComponent(symbol)}`);
}

export interface MarketEarningsEntry {
	symbol: string;
	name: string;
	date: string;
	hour: string | null;
	epsActual: number | null;
	epsEstimate: number | null;
	epsSurprisePct: number | null;
	priceChangePct: number | null;
	revChangePct: number | null;
	status: "beat" | "miss" | "upcoming" | "none";
}

export function getMarketEarnings(period: "today" | "tomorrow" | "week", extraTickers?: string[]) {
	const tickersQs = extraTickers && extraTickers.length > 0 ? `&tickers=${extraTickers.join(",")}` : "";
	return apiRequest<{ entries: MarketEarningsEntry[]; from: string; to: string }>(
		`/api/stock/market-earnings?period=${period}${tickersQs}`,
	);
}

export interface AnalystData {
	priceTarget: { low: number | null; avg: number | null; high: number | null } | null;
	recommendation: {
		strongBuy: number; buy: number; hold: number; sell: number; strongSell: number;
		period: string | null;
	} | null;
}

export function getAnalystData(symbol: string, name?: string) {
	const qs = name ? `?name=${encodeURIComponent(name)}` : "";
	return apiRequest<AnalystData>(`/api/stock/${encodeURIComponent(symbol)}/analyst${qs}`);
}

export interface AnalystAction {
	firm: string;
	action: string;
	priceTarget: number | null;
}

export function getAnalystActions(symbol: string, name?: string) {
	const qs = name ? `?name=${encodeURIComponent(name)}` : "";
	return apiRequest<AnalystAction[]>(`/api/stock/${encodeURIComponent(symbol)}/analyst-actions${qs}`);
}

export interface PeerMetrics {
	ticker: string;
	peerTickers: string[];
	peerCount: number;
	pe: number | null;
	revenueGrowth: number | null;
	profitMargin: number | null;
	beta: number | null;
}

export function getPeerMetrics(symbol: string) {
	return apiRequest<PeerMetrics>(`/api/stock/peer-metrics/${encodeURIComponent(symbol)}`);
}

export function getEarnings(symbol: string, name?: string) {
	const qs = name ? `?name=${encodeURIComponent(name)}` : "";
	return apiRequest<{
		status: "upcoming" | "beat" | "miss" | "none";
		date: string | null;
		hour?: string;
	}>(`/api/stock/${encodeURIComponent(symbol)}/earnings${qs}`);
}

export interface EarningsQuick {
	period: string;
	quarter: number;
	year: number;
	epsActual: number | null;
	epsEstimate: number | null;
	beat: boolean | null;
	surprisePercent: number | null;
}

export function getEarningsQuick(symbol: string) {
	return apiRequest<EarningsQuick | null>(`/api/stock/${encodeURIComponent(symbol)}/earnings-quick`);
}

export interface DailyMoveBullet {
	text: string;
	tone: "bullish" | "bearish" | "neutral";
}
export interface DailyMoveData {
	explanation: string;
	direction: "up" | "down" | "flat";
	bullets?: DailyMoveBullet[];
}

export function getDailyMove(symbol: string, changePercent?: number, name?: string, sentences?: number, marketClosed?: boolean, closeRef?: string) {
	const params = new URLSearchParams();
	if (changePercent !== undefined) params.set("pct", changePercent.toFixed(4));
	if (name) params.set("name", name);
	if (sentences && sentences > 1) params.set("sentences", String(sentences));
	if (marketClosed) params.set("marketClosed", "1");
	if (closeRef) params.set("closeRef", closeRef);
	const qs = params.toString() ? `?${params.toString()}` : "";
	return apiRequest<DailyMoveData>(`/api/stock/${encodeURIComponent(symbol)}/daily-move${qs}`);
}

export function getKeyRisk(symbol: string, name?: string, beta?: string, pe?: string) {
	const params = new URLSearchParams();
	if (name) params.set("name", name);
	if (beta) params.set("beta", beta);
	if (pe) params.set("pe", pe);
	const qs = params.toString() ? `?${params.toString()}` : "";
	return apiRequest<{ risk: string | null }>(`/api/stock/${encodeURIComponent(symbol)}/key-risk${qs}`);
}

export interface StockChartPoint { ts: string; close: number; session?: "pre" | "regular" | "post"; }
export type ChartRange = "1d" | "1w" | "1m" | "3m" | "ytd" | "1y";

export function getStockChart(symbol: string, range: ChartRange = "1m") {
	return apiRequest<{ prices: StockChartPoint[] }>(
		`/api/stock/${encodeURIComponent(symbol)}/chart?range=${range}`,
	);
}

export interface DailyBriefDeck {
	id: string;
	title: string;
	subtitle: string;
	icon: string;
	color: "green" | "purple" | "blue";
	bars?: boolean;
}

export interface FeaturedLesson {
	eventType: string;
	angle?: string;
	title: string;
	subtitle: string;
	emoji: string;
	cards: Array<{ heading: string; body: string }>;
	quiz: {
		question: string;
		options: Array<{ id: string; text: string }>;
		correctId: string;
		explanation: string;
	};
}

export interface DailyBriefResponse {
	mood: "Bullish" | "Bearish" | "Cautious" | "Volatile" | "Calm" | "Mixed";
	session: "open" | "midday" | "close";
	dayLabel: string;
	marketClosed: boolean;
	nextTradingDayLabel: string;
	moodExplanation: string;
	plainEnglish: string;
	personalizedImpact: string;
	decks: DailyBriefDeck[];
	featuredLesson?: FeaturedLesson;
	marketSnapshot: {
		spyChange: number | null;
		qqqChange: number | null;
		diaChange: number | null;
	};
	generatedAt: string;
}

export function getDailyBrief() {
	return apiRequest<DailyBriefResponse>("/api/daily-brief");
}

/** Live market-open status backed by Finnhub's real exchange status (catches
 *  unscheduled closures and any NYSE holiday-schedule change) — not just the
 *  client-side algorithmic holiday calendar. Public, no auth required. */
export function getMarketStatusLive() {
	return apiRequest<{ isOpen: boolean; holiday: string | null }>("/api/daily-brief/market-status");
}

export function getFeaturedLesson() {
	return apiRequest<{ lesson: FeaturedLesson | null; isMarketDay?: boolean; isTradingDay?: boolean }>("/api/daily-brief/featured-lesson");
}

export interface GeneratedLesson {
	topic: string;
	angle: string;
	title: string;
	subtitle: string;
	emoji: string;
	cards: Array<{ heading: string; body: string }>;
	quiz: {
		question: string;
		options: Array<{ id: string; text: string }>;
		correctId: string;
		explanation: string;
	};
}

export function getGeneratedLesson() {
	return apiRequest<{ lesson: GeneratedLesson | null }>("/api/daily-brief/generated-lesson");
}

export interface RecommendationDebugStock {
	ticker: string;
	primaryCategory: string;
	displayTags: string[];
	finalScore: number;
	scoreBreakdown: {
		tasteMatchScore: number;
		freshnessBoost: number;
		dailyBriefThemeBoost: number;
		diversityAdjustment: number;
	};
	matchedUserTags: string[];
}

export interface FreshnessSignals {
	majorNewsLast48h: string[];
	unusualMovers: string[];
	analystUpdatesLast7d: string[];
}

export function getRecommendationFreshness() {
	return apiRequest<FreshnessSignals>("/api/recommendations/freshness");
}

export function getRecommendationDebug(limit = 50) {
	return apiRequest<{
		uid: string;
		hasTagScores: boolean;
		tagScoreCount: number;
		upcomingEarningsCount: number;
		upcomingEarningsTickers: string[];
		totalStocks: number;
		returnedCount: number;
		stocks: RecommendationDebugStock[];
	}>(`/api/recommendations/debug?limit=${limit}`);
}

export async function generatePlaygroundQuestions(
	dayKey: string,
	tier: number,
	type: "battle" | "earnings" | "risk" | "mood" | "lesson" | "drill_sentiment" | "drill_nextstep",
	count: number,
): Promise<unknown[]> {
	return apiRequest<{ questions: unknown[] }>("/api/playground/generate", {
		method: "POST",
		body: JSON.stringify({ dayKey, tier, type, count }),
	}).then(r => r.questions ?? []);
}

// League -- the same competition as the apps' Simulate ranking (one board for
// the website and both apps). Practice orders fill on the STAK server at real
// prices (the client never sends a price); boards rank percentage return:
// "week" is the trailing 7 days, plus "allTime". Money is in dollars, percents
// in percent units (9.4321 = +9.4321 %), times are ISO strings.

export type LeaguePeriod = "week" | "allTime";
export type LeagueSession = "pre" | "regular" | "post" | "closed";

export interface LeaguePlayerRow {
	rank: number;
	/** Public player id (never the uid). */
	id: string;
	/** Already in public form ("Maya A."): show as is. */
	displayName: string;
	initial: string;
	/** Absolute URL; null = show the initial. */
	photoURL: string | null;
	returnPct: number;
	/** Open positions (distinct symbols held). */
	picks: number;
	isMe: boolean;
}

export interface LeagueMeRow {
	/** Null until the first practice trade (then `listed` is false too). */
	rank: number | null;
	id: string | null;
	displayName: string;
	initial: string;
	photoURL: string | null;
	returnPct: number;
	picks: number;
	isMe: true;
	listed: boolean;
	/** Places gained since the last close (+12 = up 12); null = no rank then. */
	rankChange: number | null;
	provisional: boolean;
}

export interface LeagueMarket {
	session: LeagueSession;
	/** Practice trades fill in the regular US session only. */
	tradable: boolean;
	nextOpen: string | null;
}

export interface LeagueAccountSummary {
	startingCash: number;
	cash: number;
	positionsValue: number;
	value: number;
	allTime: { change: number; pct: number };
	week: { change: number; pct: number; baseValue: number; baseDay: string | null };
	rank: { week: number | null; allTime: number | null; weekChange: number | null; allTimeChange: number | null; provisional: boolean };
	picks: number;
	tradeCount: number;
	firstTradeAt: string | null;
}

export interface LeaguePosition {
	symbol: string;
	name: string;
	shares: number;
	avgPrice: number;
	costBasis: number;
	price: number;
	priceAt: string;
	/** "last_fill" = no fresher quote: valued at this account's last real fill price. */
	priceSource: "finnhub" | "yahoo_ext" | "last_fill";
	value: number;
	gain: number;
	/** Return since the position was bought. */
	gainPct: number;
	dayChangePct: number | null;
	weekChange: number | null;
	vsMarketPct: number | null;
	firstBoughtAt: string;
	lastTradeAt: string;
}

export interface LeagueRealized {
	tradeId: string;
	symbol: string;
	soldAt: string;
	shares: number;
	price: number;
	amount: number;
	realizedPnl: number;
	closedPosition: boolean;
}

export interface LeagueTrade {
	/** The clientOrderId the order was sent with. */
	id: string;
	side: "buy" | "sell";
	symbol: string;
	shares: number;
	price: number;
	amount: number;
	realizedPnl: number | null;
	cashAfter: number;
	closedPosition: boolean;
	filledAt: string;
	quote: { source: "finnhub" | "yahoo_ext"; session: LeagueSession; at: string };
}

export interface LeagueMeResponse {
	/** False until the first practice trade (nothing is stored before it). */
	joined: boolean;
	player: { id: string | null; displayName: string; initial: string; photoURL: string | null };
	account: LeagueAccountSummary;
	/** Newest trade first. */
	positions: LeaguePosition[];
	realized: LeagueRealized[];
	asOf: string;
	market: LeagueMarket;
}

export interface LeagueTradesResponse {
	trades: LeagueTrade[];
	nextCursor: string | null;
}

/** buy: dollars to spend; sell: `portion` (1 = all, 0.5 = half) or dollar `amount`. */
export type LeagueOrderRequest =
	| { clientOrderId: string; side: "buy"; symbol: string; amount: number }
	| { clientOrderId: string; side: "sell"; symbol: string; portion: number }
	| { clientOrderId: string; side: "sell"; symbol: string; amount: number };

export interface LeagueOrderResponse {
	/** True when this clientOrderId had already filled: the first result, nothing filled twice. */
	replayed: boolean;
	trade: LeagueTrade;
	/** Null when a sell closed the position. */
	position: LeaguePosition | null;
	account: LeagueAccountSummary;
	market: LeagueMarket;
}

export interface LeagueBoardResponse {
	period: LeaguePeriod;
	label: "Trailing 7 days" | "All time";
	asOf: string | null;
	computedAt: string | null;
	nextUpdateAt: string | null;
	/** Some prices could not be refreshed: figures are from the last real prices. */
	stale: boolean;
	playerCount: number;
	/** SPY over the same period; null for allTime and while its base close is unknown. */
	benchmark: { symbol: "SPY"; returnPct: number | null };
	top: LeaguePlayerRow[];
	/** Rows next to the caller (without the caller and without ranks already in `top`). */
	around: LeaguePlayerRow[];
	me: LeagueMeRow;
}

/** A failed league call. `code` is the API's error code ("market_closed", ...), null when the body had none. */
export class LeagueApiError extends Error {
	readonly status: number;
	readonly code: string | null;
	readonly body: Record<string, unknown> | null;

	constructor(status: number, statusText: string, body: Record<string, unknown> | null) {
		const code = typeof body?.code === "string" ? body.code : null;
		super(`API error: ${status} ${statusText}${code ? ` (${code})` : ""}`);
		this.name = "LeagueApiError";
		this.status = status;
		this.code = code;
		this.body = body;
	}
}

/**
 * apiRequest for the league routes: every league failure answers
 * { error, code, ...extra }, so this one reads the body into a LeagueApiError.
 * An expired token is refreshed once and the same request sent once more (an
 * order keeps its clientOrderId, so a resend can never fill twice).
 */
async function leagueRequest<T>(
	endpoint: string,
	options: RequestInit = {},
	retried = false,
): Promise<T> {
	const token = await getAuthToken();

	const headers: Record<string, string> = {
		"Content-Type": "application/json",
		...((options.headers as Record<string, string>) || {}),
	};

	if (token) {
		headers.Authorization = `Bearer ${token}`;
	}

	const response = await fetch(`${API_BASE_URL}${endpoint}`, {
		...options,
		headers,
	});

	if (response.status === 401) {
		const body = await errorBody(response);
		// A deleted account's still-valid token (B9): the site signs out, and refreshing would not help.
		if (endDeletedSession(401, body)) throw new LeagueApiError(401, response.statusText, body);
		if (token && !retried && auth.currentUser) {
			await auth.currentUser.getIdToken(true);
			return leagueRequest<T>(endpoint, options, true);
		}
		throw new LeagueApiError(response.status, response.statusText, body);
	}

	if (!response.ok) {
		let body: Record<string, unknown> | null = null;
		try {
			const parsed: unknown = await response.json();
			if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) body = parsed as Record<string, unknown>;
		} catch {
			// Not JSON (a proxy page, an empty body): the status still says what happened.
		}
		throw new LeagueApiError(response.status, response.statusText, body);
	}

	return response.json();
}

/** The caller's practice account, positions (valued at live prices) and the market session. */
export function getLeagueMe() {
	return leagueRequest<LeagueMeResponse>("/api/league/me");
}

/** The caller's practice trades, newest first. */
export function getLeagueTrades(limit = 50, cursor?: string) {
	const params = new URLSearchParams({ limit: String(limit) });
	if (cursor) params.set("cursor", cursor);
	return leagueRequest<LeagueTradesResponse>(`/api/league/me/trades?${params.toString()}`);
}

/** Places one practice order; the server fills it at the live price. Never retry on 409/429/503. */
export function placeLeagueOrder(order: LeagueOrderRequest) {
	return leagueRequest<LeagueOrderResponse>("/api/league/orders", {
		method: "POST",
		body: JSON.stringify(order),
	});
}

/** The live ranking: the top rows, the rows around the caller, and the caller's own row. */
export function getLeagueLeaderboard(period: LeaguePeriod = "week", top = 5, around = 1) {
	const params = new URLSearchParams({ period, top: String(top), around: String(around) });
	return leagueRequest<LeagueBoardResponse>(`/api/league/leaderboard?${params.toString()}`);
}

/**
 * A fresh idempotency key (UUID v4) for one order confirm. Reuse it when
 * resending that same confirm: the server replays the first fill.
 */
export function newClientOrderId(): string {
	const cryptoApi = globalThis.crypto;
	if (cryptoApi && typeof cryptoApi.randomUUID === "function") return cryptoApi.randomUUID();
	// randomUUID needs a secure context; getRandomValues does not.
	const bytes = new Uint8Array(16);
	if (cryptoApi && typeof cryptoApi.getRandomValues === "function") cryptoApi.getRandomValues(bytes);
	else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
	bytes[6] = (bytes[6] & 0x0f) | 0x40;
	bytes[8] = (bytes[8] & 0x3f) | 0x80;
	const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
	return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

// League photo (design 9.7; the Profile page's Change photo / Remove photo, finish brief 4 W3). The body is a JPEG
// this browser re-encoded (src/lib/leaguePhoto.ts), base64 without a data: prefix, at most 300,000 bytes decoded.

/** Uploads the league photo: the board, the apps and this site show it from the URL it answers. */
export function uploadLeaguePhoto(photo: { contentType: "image/jpeg" | "image/png"; data: string }) {
	return leagueRequest<{ photoURL: string }>("/api/league/me/photo", {
		method: "PUT",
		body: JSON.stringify(photo),
	});
}

/** Removes the league photo uploaded before (a Google account's own photo is not touched). */
export function clearLeaguePhoto() {
	return leagueRequest<{ photoURL: null }>("/api/league/me/photo", { method: "DELETE" });
}

// Account deletion (DELETE /api/me, design 9.10; the website's /delete-account page, finish brief 4 W2).

/**
 * Whether DELETE /api/me's failed first answer is sent once more (design 9.0, as the apps decide it: android
 * ui/live/LeagueContract.kt LeagueErrors). A 401 is (the token is refreshed first), unless it says the account is
 * already deleted; so is a 403 `email_not_verified` while this browser knows the address IS verified (the token's claim
 * is older than the verification). Only while the session is still the account the first request left for: sent for
 * another account, the same request would delete that one, which cannot be taken back.
 */
export function deleteRetriesOnce(
	status: number,
	code: string | null,
	emailVerified: boolean,
	uidAtFirstSend: string | null,
	uidNow: string | null,
): boolean {
	if (uidAtFirstSend === null || uidAtFirstSend !== uidNow) return false;
	if (status === 401) return code !== ACCOUNT_DELETED;
	return status === 403 && code === "email_not_verified" && emailVerified;
}

async function sendDeleteMe(token: string | null): Promise<Response> {
	const headers: Record<string, string> = { "Content-Type": "application/json" };
	if (token) headers.Authorization = `Bearer ${token}`;
	return fetch(`${API_BASE_URL}/api/me`, { method: "DELETE", headers });
}

/**
 * Deletes the signed-in STAK account everywhere: its league data and its place on the boards, its league photos,
 * users/{uid}, its daily Playground questions (playgroundCache, brief 4b D16 / B10) and the login itself
 * (DELETE /api/me). Any 2xx is success: the answer is 204 with no body, never read
 * (decision O9). A refusal throws a LeagueApiError carrying the API's `code`; no answer at all throws what fetch threw.
 */
export async function deleteMyAccount(): Promise<void> {
	const user = auth.currentUser;
	const uid = user?.uid ?? null;
	let response = await sendDeleteMe(user ? await user.getIdToken() : null);
	if (response.ok) return;
	let body = await errorBody(response);
	const code = typeof body?.code === "string" ? body.code : null;
	const now = auth.currentUser;
	if (now && deleteRetriesOnce(response.status, code, now.emailVerified, uid, now.uid)) {
		const token = await now.getIdToken(true);
		// The refresh was awaited: the session must still be the first request's account.
		if (auth.currentUser?.uid === uid) {
			response = await sendDeleteMe(token);
			if (response.ok) return;
			body = await errorBody(response);
		}
	}
	throw new LeagueApiError(response.status, response.statusText, body);
}
