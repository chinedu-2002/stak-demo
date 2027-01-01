import { useState, type ReactNode } from "react";
import { formatBoardReturn, leagueErrorMessage, rankChangeText } from "@/data/league";
import type { LeagueBoardResponse, LeaguePeriod, LeaguePlayerRow } from "@/lib/api";

/** The apps' sentence under the board (LeaderboardScreen.kt / LiveLeaderboardView.swift), word for word. */
export const LEAGUE_BOARD_EXPLAINER =
	"Percentage return, not dollar size, so everyone competes on the same scale. This week ranks the trailing 7 days.";

interface LeagueBoardProps {
	/** GET /api/league/leaderboard; undefined while it loads or after a failed first load. */
	board: LeagueBoardResponse | undefined;
	/** The period asked for: names the board before it arrives. */
	period?: LeaguePeriod;
	isLoading?: boolean;
	error?: unknown;
	/** Drawn between the heading and the rows (the League page's This week / All time chips). */
	controls?: ReactNode;
}

/**
 * The live League ranking -- one competition with the apps' Simulate board,
 * ranked by percentage return: the top rows, "· · ·" where ranks are skipped,
 * the rows around you and your own row with its move since the last close.
 * Names and photos are the players' own; a missing photo shows the initial.
 * The page puts it in its own card.
 */
export function LeagueBoard({ board, period = "week", isLoading = false, error = null, controls }: LeagueBoardProps) {
	const label = board?.label ?? (period === "allTime" ? "All time" : "Trailing 7 days");
	return (
		<>
			<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-6">
				<h2 className="text-xl font-bold text-foreground">Leaderboard</h2>
				<p className="text-xs font-semibold uppercase tracking-wider text-gray-400 dark:text-zinc-500">
					Ranked by return · {label}
					{board && ` · ${board.playerCount.toLocaleString("en-US")} ${board.playerCount === 1 ? "player" : "players"}`}
				</p>
			</div>

			{controls}

			{board ? (
				<BoardRows board={board} />
			) : isLoading ? (
				<div role="status" aria-label="Loading the leaderboard" className="flex justify-center py-12">
					<div className="w-8 h-8 border-2 border-yellow-500 border-t-transparent rounded-full animate-spin" />
				</div>
			) : (
				<p className="py-8 text-center text-gray-500 dark:dark:text-zinc-400 text-zinc-600">
					{error ? leagueErrorMessage(error) : "The leaderboard isn't available yet."}
				</p>
			)}

			{board?.stale && (
				<p className="mt-4 text-xs text-gray-400 dark:text-zinc-500">
					Some prices couldn't refresh, so these figures use the last real prices.
				</p>
			)}

			<p className="mt-6 text-xs text-gray-400 dark:text-zinc-500">{LEAGUE_BOARD_EXPLAINER}</p>
		</>
	);
}

function BoardRows({ board }: { board: LeagueBoardResponse }) {
	const me = board.me;
	const meInTop = board.top.some((row) => row.isMe);
	const meRanked = me.rank !== null;
	const meRow: BoardRowProps = {
		rank: me.rank,
		displayName: me.displayName,
		initial: me.initial,
		photoURL: me.photoURL,
		returnPct: me.returnPct,
		picks: me.picks,
		isMe: true,
		rankChange: me.rankChange,
	};
	const view = (row: LeaguePlayerRow): { key: string; props: BoardRowProps } => ({
		key: row.id,
		props: {
			rank: row.rank,
			displayName: row.displayName,
			initial: row.initial,
			photoURL: row.photoURL,
			returnPct: row.returnPct,
			picks: row.picks,
			isMe: row.isMe,
			rankChange: row.isMe ? me.rankChange : undefined,
		},
	});
	const topRows = board.top.map(view);
	// `around` leaves the caller out: their own row goes back in at its place.
	const afterTop = [
		...board.around.map(view),
		...(meRanked && !meInTop ? [{ key: "me", props: meRow }] : []),
	].sort((a, b) => (a.props.rank ?? 0) - (b.props.rank ?? 0));
	const showGap = afterTop.length > 0 && (afterTop[0].props.rank ?? 0) > topRows.length + 1;
	const listed = topRows.length + afterTop.length > 0;

	return (
		<>
			{listed && (
				<ol aria-label="Leaderboard" className="space-y-1">
					{topRows.map((row) => (
						<BoardRow key={row.key} {...row.props} />
					))}
					{showGap && (
						<li aria-hidden="true" className="py-1 text-center text-sm tracking-[0.3em] text-gray-400 dark:text-zinc-500">
							· · ·
						</li>
					)}
					{afterTop.map((row) => (
						<BoardRow key={row.key} {...row.props} />
					))}
				</ol>
			)}

			{!meRanked && (
				<ul className={listed ? "mt-3 pt-3 border-t border-gray-200 dark:border-slate-700/50" : ""}>
					<BoardRow {...meRow} />
				</ul>
			)}
		</>
	);
}

interface BoardRowProps {
	rank: number | null;
	displayName: string;
	initial: string;
	photoURL: string | null;
	returnPct: number;
	picks: number;
	isMe: boolean;
	/** The caller's places gained since the last close (null: no rank then); undefined on other players' rows. */
	rankChange?: number | null;
}

function BoardRow({ rank, displayName, initial, photoURL, returnPct, picks, isMe, rankChange }: BoardRowProps) {
	const shown = formatBoardReturn(returnPct);
	const isPositive = !shown.startsWith("-");
	const move = isMe && rank !== null && rankChange !== undefined ? rankChangeText(rankChange) : null;
	return (
		<li
			aria-current={isMe ? "true" : undefined}
			className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${
				isMe ? "border-yellow-500 bg-yellow-500/10" : "border-transparent"
			}`}
		>
			<span className="w-8 shrink-0 text-right text-sm font-bold text-gray-500 dark:text-zinc-400">
				{rank ?? "—"}
			</span>
			<PlayerAvatar photoURL={photoURL} initial={initial} />
			<div className="min-w-0 flex-1 break-words">
				<p className="font-semibold text-foreground">
					{displayName}
					{isMe && <span className="ml-2 text-xs font-bold uppercase tracking-wider text-yellow-500">You</span>}
				</p>
				<p className="text-xs text-gray-400 dark:text-zinc-500">
					{rank === null ? "Unranked" : `${picks} ${picks === 1 ? "pick" : "picks"}`}
				</p>
			</div>
			<div className="shrink-0 text-right">
				<p className={`font-bold ${isPositive ? "text-green-400" : "text-red-400"}`}>{shown}</p>
				{move && (
					<p className={`text-xs font-semibold ${move.up ? "text-green-400" : "text-red-400"}`}>{move.text}</p>
				)}
			</div>
		</li>
	);
}

/** The player's photo center-cropped in a circle; the initial while there is none or it fails to load. */
function PlayerAvatar({ photoURL, initial }: { photoURL: string | null; initial: string }) {
	const [failedUrl, setFailedUrl] = useState<string | null>(null);
	const showPhoto = !!photoURL && photoURL !== failedUrl;
	return (
		<div className="w-9 h-9 shrink-0 overflow-hidden rounded-full bg-gradient-to-br from-yellow-500/20 to-orange-500/20 flex items-center justify-center text-sm font-bold text-foreground">
			{showPhoto ? (
				<img
					src={photoURL ?? undefined}
					alt=""
					className="w-full h-full object-cover"
					referrerPolicy="no-referrer"
					loading="lazy"
					onError={() => setFailedUrl(photoURL)}
				/>
			) : (
				<span aria-hidden="true">{initial}</span>
			)}
		</div>
	);
}
