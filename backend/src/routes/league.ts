// STAK League API v1 (design.md section 9): one competition for the website's League
// and the apps' Simulate ranking. Practice orders fill on the server at real prices;
// boards rank percentage return (This week = trailing 7 days, and All time).
import { timingSafeEqual } from "node:crypto";
import {
	Router, type ErrorRequestHandler, type Express, type Request, type RequestHandler, type Response,
} from "express";
import rateLimit from "express-rate-limit";
import { authMiddleware, type AuthenticatedRequest } from "../authMiddleware.js";
import { rejectDeletedAccount } from "../services/deletedAccounts.js";
import { LeagueError, invalidRequest, notFound } from "../services/league/errors.js";
import { PHOTO_MAX_BYTES } from "../services/league/photos.js";
import {
	clearPhoto, getLeaderboard, getMe, listMyTrades, moderatePlayer, placeOrder, readPhoto, setPhoto,
	updateProfile,
} from "../services/league/service.js";
import { runSnapshot, scheduleLeagueJobs } from "../services/league/snapshot.js";

export { scheduleLeagueJobs };

const TOO_MANY = { error: "Too many requests, please try again later." };

/** Per signed-in player (mounted after authMiddleware); the Firestore caps are the authoritative ones. */
function perPlayer(limit: number): RequestHandler {
	return rateLimit({
		windowMs: 60 * 1000,
		max: limit,
		standardHeaders: true,
		legacyHeaders: false,
		message: TOO_MANY,
		keyGenerator: (req) => `uid:${(req as AuthenticatedRequest).user?.uid ?? "anonymous"}`,
	});
}

const readLimiter = perPlayer(60);
const orderLimiter = perPlayer(10);
// Profile and photo writes: the Firestore caps (names 10/day, photos 6/hour) are
// checked inside a transaction, so this keeps refused calls and the uncapped
// DELETE /me/photo from being hammered.
const writeLimiter = perPlayer(10);

export function sendLeagueError(res: Response, error: unknown): void {
	if (res.headersSent) return;
	if (error instanceof LeagueError) {
		res.status(error.status).json(error.body());
		return;
	}
	console.error("[League] Unexpected error:", error);
	res.status(500).json({ error: "Internal error", code: "internal" });
}

function handle(fn: (req: AuthenticatedRequest, res: Response) => Promise<void>): RequestHandler {
	return (req, res) => {
		fn(req as AuthenticatedRequest, res).catch((error: unknown) => sendLeagueError(res, error));
	};
}

/** The origin this caller reached us on (trust proxy is on), for photo URLs it can load. */
const apiBase = (req: Request): string => `${req.protocol}://${req.get("host") ?? "localhost"}`;
const uidOf = (req: AuthenticatedRequest): string => req.user!.uid;
const queryOf = (req: Request): Record<string, unknown> => req.query as Record<string, unknown>;

// ── /api/league (signed-in, verified accounts) ────────────────────────────────

export const leagueRouter = Router();

// The four writes (an order, a name, a photo, clearing it) run rejectDeletedAccount after
// authMiddleware: a deleted account's still-valid token gets 401 account_deleted and nothing is
// written (services/deletedAccounts.ts; finish brief 4, B9). The reads are not checked.

leagueRouter.get("/me", authMiddleware, readLimiter, handle(async (req, res) => {
	res.json(await getMe(uidOf(req), apiBase(req)));
}));

leagueRouter.get("/me/trades", authMiddleware, readLimiter, handle(async (req, res) => {
	res.json(await listMyTrades(uidOf(req), queryOf(req)));
}));

leagueRouter.post("/orders", authMiddleware, rejectDeletedAccount, orderLimiter, handle(async (req, res) => {
	res.json(await placeOrder(uidOf(req), req.body));
}));

leagueRouter.get("/leaderboard", authMiddleware, readLimiter, handle(async (req, res) => {
	res.json(await getLeaderboard(uidOf(req), queryOf(req), apiBase(req)));
}));

leagueRouter.put("/me/profile", authMiddleware, rejectDeletedAccount, writeLimiter, handle(async (req, res) => {
	res.json(await updateProfile(uidOf(req), req.body, apiBase(req)));
}));

leagueRouter.put("/me/photo", authMiddleware, rejectDeletedAccount, writeLimiter, handle(async (req, res) => {
	res.json(await setPhoto(uidOf(req), req.body, apiBase(req)));
}));

leagueRouter.delete("/me/photo", authMiddleware, rejectDeletedAccount, writeLimiter, handle(async (req, res) => {
	res.json(await clearPhoto(uidOf(req)));
}));

// There is no DELETE /me (removed by the lead's ruling B1, 2026-11-16): a league-only delete
// let a player wipe a losing record and start again at $10,000, which the ranking must not
// allow. League data goes only with the whole account: DELETE /api/me (routes/me.ts,
// services/accountDeletion.ts). The path now answers 404 not_found like any unserved one.

// ── /api/league/photos (public, so <img>, Coil and AsyncImage load them directly) ──

export const leaguePhotosRouter = Router();

leaguePhotosRouter.get("/:photoId", handle(async (req, res) => {
	const photoId = String(req.params.photoId ?? "");
	const photo = await readPhoto(photoId);
	if (!photo) throw notFound();
	// A new upload is a new id, so the bytes behind an id never change.
	const etag = `"${photoId}"`;
	// The bytes after the JPEG scan header are the uploader's own: never let a browser sniff them as anything but the image type.
	res.set({
		"Cache-Control": "public, max-age=31536000, immutable",
		ETag: etag,
		"Content-Type": photo.contentType,
		"X-Content-Type-Options": "nosniff",
	});
	if (req.headers["if-none-match"] === etag) {
		res.status(304).end();
		return;
	}
	res.status(200).send(photo.bytes);
}));

// ── /api/league/internal (x-admin-secret, checked before rate limiting) ────────

function adminSecretMatches(given: unknown): boolean {
	const expected = process.env.ADMIN_SECRET;
	if (!expected || typeof given !== "string") return false;
	const a = Buffer.from(given);
	const b = Buffer.from(expected);
	return a.length === b.length && timingSafeEqual(a, b);
}

export const leagueInternalRouter = Router();

leagueInternalRouter.use((req, res, next) => {
	if (!adminSecretMatches(req.headers["x-admin-secret"])) {
		res.status(403).json({ error: "Forbidden", code: "forbidden" });
		return;
	}
	next();
});

leagueInternalRouter.use(rateLimit({
	windowMs: 15 * 60 * 1000,
	max: 20,
	standardHeaders: true,
	legacyHeaders: false,
	message: TOO_MANY,
}));

// Cloud Scheduler: every 15 min 09:30-16:00 ET and 16:10 ET on weekdays (design.md 15).
leagueInternalRouter.post("/snapshot", handle(async (req, res) => {
	const kind = (req.body as Record<string, unknown> | undefined)?.kind ?? "auto";
	if (kind !== "auto" && kind !== "intraday" && kind !== "close") throw invalidRequest("kind", 'kind must be "auto", "intraday" or "close"');
	res.json(await runSnapshot(kind));
}));

leagueInternalRouter.post("/players/:id/moderate", handle(async (req, res) => {
	res.json(await moderatePlayer(String(req.params.id ?? ""), req.body));
}));

// A malformed or oversized JSON body on a league route still answers in the league error shape.
const leagueBodyErrors: ErrorRequestHandler = (error, req, res, next) => {
	if (res.headersSent) {
		next(error);
		return;
	}
	const type = (error as { type?: unknown } | null)?.type;
	if (type === "entity.parse.failed") {
		res.status(400).json({ error: "Body is not valid JSON", code: "invalid_request", field: "body" });
		return;
	}
	if (type === "entity.too.large") {
		// Only the photo upload has a size the client can fix by re-encoding; anything else is a malformed request.
		if (req.path === "/me/photo") {
			res.status(413).json({ error: "Body too large", code: "photo_too_large", maxBytes: PHOTO_MAX_BYTES });
		} else {
			res.status(413).json({ error: "Body too large", code: "invalid_request", field: "body" });
		}
		return;
	}
	next(error);
};

/** A league path no route serves: the league error shape, not Express's HTML page. */
const leagueNotFound: RequestHandler = (_req, res) => {
	res.status(404).json({ error: "Not found", code: "not_found" });
};

/** Mounts the league routers in the order that keeps the prefixes from swallowing each other. */
export function mountLeague(app: Express, limiters: { publicLimiter: RequestHandler; authLimiter: RequestHandler }): void {
	app.use("/api/league/photos", limiters.publicLimiter, leaguePhotosRouter);
	app.use("/api/league/internal", leagueInternalRouter);
	app.use("/api/league", limiters.authLimiter, leagueRouter);
	app.use("/api/league", leagueNotFound);
	app.use("/api/league", leagueBodyErrors);
}
