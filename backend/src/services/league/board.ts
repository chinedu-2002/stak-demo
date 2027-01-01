// Ranking (design.md 6.2) and the leaderboard window (contract 9.5). Pure.
//
// Order: returnPct descending (returns equal to 1e-9 percent are ties), then the
// earlier first trade, then publicId ascending. Ranks are unique, 1..playerCount.
import { round4 } from "./constants.js";
import { photoUrl } from "./names.js";
import type { Account, Board, BoardRow, Period, RankInput } from "./model.js";

// Returns compared at 1e-9 percent resolution, as integers, so the order is transitive.
const returnKey = (pct: number): number => Math.round(pct * 1e9);

export function compareRows(a: RankInput, b: RankInput): number {
	const ka = returnKey(a.returnPct);
	const kb = returnKey(b.returnPct);
	if (ka !== kb) return kb > ka ? 1 : -1;
	if (a.firstTradeAtMs !== b.firstTradeAtMs) return a.firstTradeAtMs - b.firstTradeAtMs;
	return a.publicId < b.publicId ? -1 : a.publicId > b.publicId ? 1 : 0;
}

/** Sorts a copy and numbers it 1..N. */
export function rankRows(rows: RankInput[]): BoardRow[] {
	return [...rows].sort(compareRows).map((row, i) => ({ ...row, rank: i + 1 }));
}

/** Where `row` goes in rows already sorted by compareRows (binary search). */
export function insertionIndex(sorted: RankInput[], row: RankInput): number {
	let lo = 0;
	let hi = sorted.length;
	while (lo < hi) {
		const mid = (lo + hi) >>> 1;
		if (compareRows(sorted[mid], row) <= 0) lo = mid + 1;
		else hi = mid;
	}
	return lo;
}

function renumber(rows: Array<RankInput & { rank: number }>): BoardRow[] {
	return rows.map((row, i) => (row.rank === i + 1 ? row : { ...row, rank: i + 1 }));
}

export interface Mine {
	uid: string;
	/** At least one trade, not hidden. */
	listed: boolean;
	/** Traded after the board's asOf (or not on it yet): placed against the cached board now. */
	provisional: boolean;
	/** The caller's current row; required when listed. */
	row: RankInput | null;
}

export interface BoardView {
	rows: BoardRow[];
	myRank: number | null;
}

/**
 * The board as this caller sees it. A listed caller who is on the cached board and has
 * not traded since keeps the cached rank; a provisional caller's old row is removed and
 * their current row placed by binary search among the cached returns. An unlisted
 * caller (no trade yet, hidden, deleted) never appears.
 */
export function viewFor(rows: BoardRow[], mine: Mine): BoardView {
	const idx = rows.findIndex((r) => r.uid === mine.uid);
	if (!mine.listed) {
		if (idx < 0) return { rows, myRank: null };
		return { rows: renumber(rows.filter((_, i) => i !== idx)), myRank: null };
	}
	if (!mine.provisional && idx >= 0) return { rows, myRank: rows[idx].rank };
	if (!mine.row) return { rows, myRank: idx >= 0 ? rows[idx].rank : null };
	const others = idx >= 0 ? rows.filter((_, i) => i !== idx) : rows;
	const at = insertionIndex(others, mine.row);
	const merged = [...others.slice(0, at), { ...mine.row, rank: at + 1 }, ...others.slice(at)];
	return { rows: renumber(merged), myRank: at + 1 };
}

/**
 * top: ranks 1..min(top, N). around: ranks myRank-around..myRank+around without the
 * caller and without ranks already in top; empty when the caller is unranked or in top.
 */
export function selectWindow(view: BoardView, top: number, around: number): { top: BoardRow[]; around: BoardRow[] } {
	const topRows = view.rows.slice(0, Math.min(top, view.rows.length));
	if (view.myRank === null || view.myRank <= topRows.length || around <= 0) return { top: topRows, around: [] };
	const from = Math.max(view.myRank - around, topRows.length + 1);
	const to = Math.min(view.myRank + around, view.rows.length);
	const aroundRows: BoardRow[] = [];
	for (let rank = from; rank <= to; rank++) if (rank !== view.myRank) aroundRows.push(view.rows[rank - 1]);
	return { top: topRows, around: aroundRows };
}

/** PlayerRow (9.1). The uid stays on the server. */
export function playerRowJson(row: BoardRow, callerUid: string, apiBase: string) {
	return {
		rank: row.rank,
		id: row.publicId,
		displayName: row.name,
		initial: row.initial,
		photoURL: photoUrl(row.photo, apiBase),
		returnPct: round4(row.returnPct),
		picks: row.picks,
		isMe: row.uid === callerUid,
	};
}

/**
 * Places gained since the last close (+12 = up 12). While a close board is the current
 * board, "the last close" before it is the previous one, so the day's move stays visible
 * overnight. Null when there was no rank then, or there is none now.
 */
export function rankChange(
	account: Pick<Account, "lastClose" | "prevClose"> | null,
	period: Period,
	myRank: number | null,
	board: Pick<Board, "kind" | "dayKey"> | null,
): number | null {
	if (myRank === null || !account) return null;
	const mark = board?.kind === "close" && account.lastClose?.dayKey === board.dayKey ? account.prevClose : account.lastClose;
	const before = period === "week" ? mark?.rankWeek : mark?.rankAllTime;
	return before == null ? null : before - myRank;
}
