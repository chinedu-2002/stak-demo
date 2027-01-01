/**
 * League API errors. Every non-2xx body the league routes send is
 * `{ error: "<message for logs>", code: "<code>", ...extra }` (contract v1, section 9.0);
 * throw a LeagueError anywhere in the league services and the route wrapper turns it
 * into exactly that shape. Anything else becomes 500 `internal`.
 */
export class LeagueError extends Error {
	readonly status: number;
	readonly code: string;
	readonly extra: Record<string, unknown>;

	constructor(status: number, code: string, message: string, extra: Record<string, unknown> = {}) {
		super(message);
		this.name = "LeagueError";
		this.status = status;
		this.code = code;
		this.extra = extra;
	}

	body(): Record<string, unknown> {
		return { error: this.message, code: this.code, ...this.extra };
	}
}

/** 400 invalid_request naming the offending field. */
export function invalidRequest(field: string, message = `Invalid ${field}`): LeagueError {
	return new LeagueError(400, "invalid_request", message, { field });
}

export function notFound(): LeagueError {
	return new LeagueError(404, "not_found", "Not found");
}

/** The contract's 401 has no code (9.0): the body is authMiddleware's own. */
class SessionOver extends LeagueError {
	constructor() {
		super(401, "unauthorized", "Invalid or expired token");
	}

	body(): Record<string, unknown> {
		return { error: this.message };
	}
}

/**
 * 401 for a caller whose Firebase account no longer exists. Their token still passes
 * authMiddleware until it expires (up to an hour); this answers what authMiddleware
 * answers for an expired one, so clients do the same thing: refresh, fail, sign out.
 */
export function sessionOver(): LeagueError {
	return new SessionOver();
}
