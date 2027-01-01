import { describe, expect, it } from "vitest";
import { compareRows, insertionIndex, rankChange, rankRows, selectWindow, viewFor } from "../league/board.js";
import type { BoardRow, RankInput } from "../league/model.js";

const input = (publicId: string, returnPct: number, firstTradeAtMs = 1_000, uid = `uid-${publicId}`): RankInput => ({
	uid, publicId, name: publicId, initial: publicId[2] ?? "S", photo: null, returnPct, picks: 1, firstTradeAtMs,
});

/** n rows with strictly falling returns: rank k has return 10 - k/10. */
function board(n: number, meAt?: number): BoardRow[] {
	return rankRows(Array.from({ length: n }, (_, i) => input(`p_${String(i + 1).padStart(12, "0")}`, 10 - (i + 1) / 10, 1_000, i + 1 === meAt ? "me" : `uid-${i + 1}`)));
}

describe("ranking order and ties", () => {
	it("ranks by percentage return, highest first, numbered 1..N", () => {
		const ranked = rankRows([input("p_low", -3), input("p_high", 9.4321), input("p_mid", 4.2)]);
		expect(ranked.map((r) => [r.rank, r.publicId])).toEqual([[1, "p_high"], [2, "p_mid"], [3, "p_low"]]);
	});

	it("breaks a tie by the earlier first trade, then by public id; ranks stay unique", () => {
		const ranked = rankRows([
			input("p_b", 1.5, 3_000),
			input("p_c", 1.5, 2_000),
			input("p_a", 1.5, 3_000),
			input("p_top", 2, 9_000),
		]);
		expect(ranked.map((r) => r.publicId)).toEqual(["p_top", "p_c", "p_a", "p_b"]);
		expect(ranked.map((r) => r.rank)).toEqual([1, 2, 3, 4]);
	});

	it("treats returns equal to 1e-9 percent as a tie (float noise never decides a place)", () => {
		const a = input("p_a", 0.1 + 0.2, 5_000); // 0.30000000000000004
		const b = input("p_b", 0.3, 4_000);
		expect(compareRows(b, a)).toBeLessThan(0); // b traded first
		expect(rankRows([a, b]).map((r) => r.publicId)).toEqual(["p_b", "p_a"]);
	});

	it("finds a row's place by binary search", () => {
		const sorted = rankRows([input("p_1", 9), input("p_2", 5), input("p_3", 1)]);
		expect(insertionIndex(sorted, input("p_x", 6))).toBe(1);
		expect(insertionIndex(sorted, input("p_x", 99))).toBe(0);
		expect(insertionIndex(sorted, input("p_x", -99))).toBe(3);
	});
});

describe("the around-me window", () => {
	it("shows the top rows and the caller's neighbours (me at #47 of 60, around 1 -> #46 and #48)", () => {
		const view = viewFor(board(60, 47), { uid: "me", listed: true, provisional: false, row: null });
		expect(view.myRank).toBe(47);
		const window = selectWindow(view, 5, 1);
		expect(window.top.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5]);
		expect(window.around.map((r) => r.rank)).toEqual([46, 48]);
	});

	it("is empty when the caller is inside the top rows", () => {
		const window = selectWindow(viewFor(board(60, 3), { uid: "me", listed: true, provisional: false, row: null }), 5, 1);
		expect(window.top.find((r) => r.uid === "me")?.rank).toBe(3);
		expect(window.around).toEqual([]);
	});

	it("never repeats ranks already in the top rows", () => {
		const window = selectWindow(viewFor(board(60, 7), { uid: "me", listed: true, provisional: false, row: null }), 5, 3);
		expect(window.around.map((r) => r.rank)).toEqual([6, 8, 9, 10]);
	});

	it("stops at the last rank when the caller is last", () => {
		const window = selectWindow(viewFor(board(60, 60), { uid: "me", listed: true, provisional: false, row: null }), 5, 2);
		expect(window.around.map((r) => r.rank)).toEqual([58, 59]);
	});

	it("is empty for an unranked caller, and around 0 shows no neighbours", () => {
		const unranked = viewFor(board(60), { uid: "me", listed: false, provisional: false, row: null });
		expect(unranked.myRank).toBeNull();
		expect(selectWindow(unranked, 5, 1).around).toEqual([]);
		expect(selectWindow(viewFor(board(60, 47), { uid: "me", listed: true, provisional: false, row: null }), 5, 0).around).toEqual([]);
	});
});

describe("viewFor", () => {
	it("places a provisional caller against the cached returns and renumbers", () => {
		const rows = board(60, 47); // cached me: 10 - 4.7 = 5.3 %
		const mine = { uid: "me", listed: true, provisional: true, row: input("p_me000000000", 9.75, 1_000, "me") };
		const view = viewFor(rows, mine);
		expect(view.myRank).toBe(3); // between 9.8 (#2) and 9.7 (#3 before)
		expect(view.rows).toHaveLength(60); // the old row is gone, the new one is in
		expect(view.rows[2].uid).toBe("me");
		expect(view.rows.map((r) => r.rank)).toEqual(Array.from({ length: 60 }, (_, i) => i + 1));
	});

	it("adds a first-time trader who is not on the cached board yet", () => {
		const view = viewFor(board(10), { uid: "me", listed: true, provisional: true, row: input("p_me000000000", -50, 1_000, "me") });
		expect(view.myRank).toBe(11);
		expect(view.rows).toHaveLength(11);
	});

	it("drops a caller who is no longer listed (hidden or deleted) from what they see", () => {
		const view = viewFor(board(10, 4), { uid: "me", listed: false, provisional: false, row: null });
		expect(view.myRank).toBeNull();
		expect(view.rows.some((r) => r.uid === "me")).toBe(false);
		expect(view.rows.map((r) => r.rank)).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9]);
	});
});

describe("rankChange", () => {
	const account = { lastClose: { dayKey: "2026-11-13", rankWeek: 59, rankAllTime: 51 }, prevClose: { dayKey: "2026-11-12", rankWeek: 70, rankAllTime: 50 } };

	it("is the rank at the last close minus the rank now (+ = up)", () => {
		const intraday = { kind: "intraday" as const, dayKey: "2026-11-16" };
		expect(rankChange(account, "week", 47, intraday)).toBe(12);
		expect(rankChange(account, "allTime", 52, intraday)).toBe(-1);
	});

	it("while the close board is current, compares with the close before it", () => {
		expect(rankChange(account, "week", 59, { kind: "close", dayKey: "2026-11-13" })).toBe(11);
	});

	it("is null with no rank then or now", () => {
		expect(rankChange({ lastClose: null, prevClose: null }, "week", 47, null)).toBeNull();
		expect(rankChange(account, "week", null, null)).toBeNull();
	});
});
