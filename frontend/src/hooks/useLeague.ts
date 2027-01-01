import { useQuery } from "@tanstack/react-query";
import { useAuth } from "@/context/AuthContext";
import { getLeagueLeaderboard, getLeagueMe, type LeaguePeriod } from "@/lib/api";

/**
 * The League is the same competition as the apps' Simulate ranking: one board
 * served by the STAK API for every surface. Reads refresh on open and every
 * 60 s while the page is visible (react-query pauses intervals in a background
 * tab); everything under ["league"] is invalidated after a practice trade.
 */
const LEAGUE_REFRESH_MS = 60 * 1000;

export const leagueKeys = {
	all: ["league"] as const,
	/** Every board (each period and window): marked stale after a practice trade. */
	boards: ["league", "board"] as const,
	me: (uid: string | null) => ["league", "me", uid] as const,
	board: (uid: string | null, period: LeaguePeriod, top: number, around: number) =>
		["league", "board", uid, period, top, around] as const,
};

/** One retry for a network or server failure; a 4xx (not verified, closed, limits) will not change by retrying. */
function retryLeague(failureCount: number, error: unknown): boolean {
	const status = (error as { status?: unknown } | null)?.status;
	if (typeof status === "number" && status >= 400 && status < 500) return false;
	return failureCount < 1;
}

/** The signed-in player's practice account: cash, value, returns, positions, market session. */
export function useLeagueMe() {
	const { user } = useAuth();
	const uid = user?.uid ?? null;
	return useQuery({
		queryKey: leagueKeys.me(uid),
		queryFn: getLeagueMe,
		enabled: !!uid,
		staleTime: 30 * 1000,
		refetchInterval: LEAGUE_REFRESH_MS,
		retry: retryLeague,
	});
}

/** The live ranking for `period`: the top rows, the rows around the caller and the caller's own row. */
export function useLeagueBoard(period: LeaguePeriod = "week", top = 5, around = 1) {
	const { user } = useAuth();
	const uid = user?.uid ?? null;
	return useQuery({
		queryKey: leagueKeys.board(uid, period, top, around),
		queryFn: () => getLeagueLeaderboard(period, top, around),
		enabled: !!uid,
		staleTime: 30 * 1000,
		refetchInterval: LEAGUE_REFRESH_MS,
		retry: retryLeague,
	});
}
