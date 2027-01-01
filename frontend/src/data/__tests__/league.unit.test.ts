import { describe, expect, it } from "vitest";
import type { LeagueBoardResponse, LeagueMeResponse, LeagueOrderResponse, LeaguePosition } from "@/lib/api";
import {
	applyOrderToMe,
	buyAmountProblem,
	formatBoardReturn,
	formatCash,
	formatShares,
	leagueErrorMessage,
	orderWasRefused,
	parseDollarAmount,
	rankChangeText,
	rankPercentile,
	returnFixed2,
	sellAmountProblem,
	weekResult,
} from "../league";

type Board = Pick<LeagueBoardResponse, "me" | "benchmark" | "playerCount">;

function board(me: Partial<Board["me"]>, marketPct: number | null, playerCount = 1284): Board {
	return {
		playerCount,
		benchmark: { symbol: "SPY", returnPct: marketPct },
		me: {
			rank: 47,
			id: "p_me",
			displayName: "Emeka O.",
			initial: "E",
			photoURL: null,
			returnPct: 4.2001,
			picks: 6,
			isMe: true,
			listed: true,
			rankChange: 12,
			provisional: false,
			...me,
		},
	};
}

const OPEN = { session: "regular" as const, tradable: true, nextOpen: null };

function position(symbol: string, value: number, lastTradeAt = "2026-11-12T15:00:00.000Z"): LeaguePosition {
	return {
		symbol, name: symbol, shares: 10, avgPrice: 100, costBasis: 1000, price: value / 10, priceAt: "2026-11-16T19:44:31.000Z",
		priceSource: "finnhub", value, gain: value - 1000, gainPct: (value / 1000 - 1) * 100, dayChangePct: 1, weekChange: 3,
		vsMarketPct: 2, firstBoughtAt: "2026-11-10T15:00:00.000Z", lastTradeAt,
	};
}

function account(cash: number): LeagueMeResponse["account"] {
	return {
		startingCash: 10000, cash, positionsValue: 10000 - cash, value: 10000,
		allTime: { change: 0, pct: 0 },
		week: { change: 0, pct: 0, baseValue: 10000, baseDay: null },
		rank: { week: null, allTime: null, weekChange: null, allTimeChange: null, provisional: false },
		picks: 0, tradeCount: 0, firstTradeAt: null,
	};
}

function me(positions: LeaguePosition[], cash = 6000): LeagueMeResponse {
	return {
		joined: positions.length > 0,
		player: { id: null, displayName: "Emeka O.", initial: "E", photoURL: null },
		account: account(cash),
		positions,
		realized: [],
		asOf: "2026-11-16T19:45:00.000Z",
		market: { session: "closed", tradable: false, nextOpen: "2026-11-17T14:30:00.000Z" },
	};
}

function filled(side: "buy" | "sell", symbol: string, after: LeaguePosition | null, cash: number): LeagueOrderResponse {
	return {
		replayed: false,
		trade: {
			id: "order-1", side, symbol, shares: 1, price: 100, amount: 100, realizedPnl: side === "sell" ? 0 : null,
			cashAfter: cash, closedPosition: side === "sell" && after === null, filledAt: "2026-11-16T19:44:32.118Z",
			quote: { source: "finnhub", session: "regular", at: "2026-11-16T19:44:31.000Z" },
		},
		position: after,
		account: account(cash),
		market: OPEN,
	};
}

describe("league figures", () => {
	it("prints a board return with one decimal and a sign, never -0.0", () => {
		expect(formatBoardReturn(9.4321)).toBe("+9.4%");
		expect(formatBoardReturn(-3)).toBe("-3.0%");
		expect(formatBoardReturn(0)).toBe("+0.0%");
		expect(formatBoardReturn(-0.04)).toBe("+0.0%");
		expect(formatBoardReturn(-0.06)).toBe("-0.1%");
	});

	it("prints the results page's returns with two decimals, never -0.00", () => {
		expect(returnFixed2(4.2001)).toBe("4.20");
		expect(returnFixed2(-1.2345)).toBe("-1.23");
		expect(returnFixed2(-0.001)).toBe("0.00");
	});

	it("formats practice cash as US dollars", () => {
		expect(formatCash(10240.32)).toBe("$10,240.32");
		expect(formatCash(10000)).toBe("$10,000.00");
	});

	it("puts #1 at the 100th percentile and has none for an unranked player", () => {
		expect(rankPercentile(1, 1284)).toBe(100);
		expect(rankPercentile(47, 1284)).toBe(96);
		expect(rankPercentile(1284, 1284)).toBe(0);
		expect(rankPercentile(null, 1284)).toBeNull();
		expect(rankPercentile(1, 0)).toBeNull();
	});
});

describe("weekResult", () => {
	it("wins by beating the S&P 500 over the same trailing week", () => {
		expect(weekResult(board({}, 1.2104))).toEqual({
			ranked: true,
			userReturn: 4.2001,
			marketReturn: 1.2104,
			percentile: 96,
			isWin: true,
		});
		expect(weekResult(board({}, 5)).isWin).toBe(false);
	});

	it("is not a win when the two returns are equal at the precision shown", () => {
		expect(weekResult(board({ returnPct: 1.2104 }, 1.2101)).isWin).toBe(false);
	});

	it("falls back to finishing in the top half while the market's figure is unknown", () => {
		expect(weekResult(board({ rank: 47 }, null))).toMatchObject({ marketReturn: null, isWin: true });
		expect(weekResult(board({ rank: 900 }, null))).toMatchObject({ marketReturn: null, isWin: false });
	});

	it("gives a player with no practice trade no rank, no percentile and no win", () => {
		expect(weekResult(board({ rank: null, listed: false, returnPct: 0 }, 1.2))).toEqual({
			ranked: false,
			userReturn: 0,
			marketReturn: 1.2,
			percentile: null,
			isWin: false,
		});
	});
});

describe("leagueErrorMessage", () => {
	it("says the market is closed in the apps' words (decision O3)", () => {
		const message = leagueErrorMessage({
			status: 409,
			code: "market_closed",
			body: { code: "market_closed", session: "closed", nextOpen: "2026-11-16T14:30:00.000Z" },
		});
		expect(message).toBe("The market is closed. Orders open at 9:30 ET.");
	});

	it("maps the API's codes and statuses to what the player should know", () => {
		expect(leagueErrorMessage({ status: 503, code: "quote_unavailable" })).toBe("Prices are refreshing. Your practice cash wasn't touched.");
		expect(leagueErrorMessage({ status: 409, code: "insufficient_cash" })).toBe("Not enough practice cash for that trade.");
		expect(leagueErrorMessage({ status: 403, code: "email_not_verified" })).toBe("Verify your email to join the League.");
		expect(leagueErrorMessage({ status: 401, code: null })).toBe("Your session expired. Sign in again.");
		expect(leagueErrorMessage({ status: 429, code: null })).toBe("Too many requests. Try again in a minute.");
		expect(leagueErrorMessage({ status: 500, code: "internal" })).toBe("Something went wrong on our side. Try again.");
	});

	it("treats a request that got no answer as a connection problem", () => {
		expect(leagueErrorMessage(new TypeError("Failed to fetch"))).toBe("Couldn't reach STAK. Check your connection.");
	});
});

describe("orderWasRefused", () => {
	it("is true for an answer that wrote nothing: any 4xx, or the API's own refusal code", () => {
		expect(orderWasRefused({ status: 409, code: "market_closed" })).toBe(true);
		expect(orderWasRefused({ status: 400, code: "invalid_amount" })).toBe(true);
		expect(orderWasRefused({ status: 429, code: null })).toBe(true);
		expect(orderWasRefused({ status: 401, code: null })).toBe(true);
		expect(orderWasRefused({ status: 503, code: "quote_unavailable" })).toBe(true);
	});

	it("is false when the order may have filled: no answer, a 500, or a gateway's 502 / 503 / 504", () => {
		expect(orderWasRefused(new TypeError("Failed to fetch"))).toBe(false);
		expect(orderWasRefused({ status: 500, code: "internal" })).toBe(false);
		expect(orderWasRefused({ status: 500, code: null })).toBe(false);
		expect(orderWasRefused({ status: 502, code: null })).toBe(false);
		expect(orderWasRefused({ status: 503, code: null })).toBe(false);
		expect(orderWasRefused({ status: 504, code: null })).toBe(false);
		expect(orderWasRefused(null)).toBe(false);
	});
});

describe("rankChangeText", () => {
	it("words a climb, a drop (decision O4), a first rank and no move as the apps' You card does", () => {
		expect(rankChangeText(12)).toEqual({ text: "▲ 12 spots", up: true });
		expect(rankChangeText(1)).toEqual({ text: "▲ 1 spot", up: true });
		expect(rankChangeText(-3)).toEqual({ text: "▼ 3 spots", up: false });
		expect(rankChangeText(-1)).toEqual({ text: "▼ 1 spot", up: false });
		expect(rankChangeText(null)).toEqual({ text: "new this week", up: true });
		expect(rankChangeText(0)).toBeNull();
	});
});

describe("practice orders", () => {
	it("reads typed dollars with at most two decimals", () => {
		expect(parseDollarAmount("25")).toBe(25);
		expect(parseDollarAmount(" $1,250.50 ")).toBe(1250.5);
		expect(parseDollarAmount(".5")).toBe(0.5);
		expect(parseDollarAmount("25.")).toBe(25);
		expect(parseDollarAmount("25.555")).toBeNull();
		expect(parseDollarAmount("-5")).toBeNull();
		expect(parseDollarAmount("1e3")).toBeNull();
		expect(parseDollarAmount("")).toBeNull();
		expect(parseDollarAmount("abc")).toBeNull();
	});

	it("gates a buy on the API's rules: $1 to $1,000,000 and no more than the cash", () => {
		expect(buyAmountProblem(25, 6000)).toBeNull();
		expect(buyAmountProblem(6000, 6000)).toBeNull();
		expect(buyAmountProblem(null, 6000)).toBe("Enter a dollar amount, like 25 or 25.50.");
		expect(buyAmountProblem(0.5, 6000)).toBe("The smallest practice buy is $1.");
		expect(buyAmountProblem(6000.01, 6000)).toBe("Not enough practice cash for that trade.");
		expect(buyAmountProblem(1_000_000.01, 2_000_000)).toBe("The largest practice buy is $1,000,000.");
	});

	it("gates a dollar sell on the position's value, with the server's half-cent sell-all edge", () => {
		expect(sellAmountProblem(40, 2246.91)).toBeNull();
		expect(sellAmountProblem(2246.91, 2246.91)).toBeNull();
		expect(sellAmountProblem(2246.914, 2246.91)).toBeNull();
		expect(sellAmountProblem(2246.92, 2246.91)).toBe("That's more than the position is worth.");
		expect(sellAmountProblem(0, 2246.91)).toBe("Enter an amount above $0.");
		expect(sellAmountProblem(null, 2246.91)).toBe("Enter a dollar amount, like 25 or 25.50.");
	});

	it("prints shares to at most 4 decimals", () => {
		expect(formatShares(1.0152)).toBe("1.0152");
		expect(formatShares(0.2047502)).toBe("0.2048");
		expect(formatShares(10)).toBe("10");
	});

	it("puts a filled buy's position first and takes the account from the answer", () => {
		const before = me([position("NVDA", 2246.91), position("AAPL", 1853.09)]);
		const after = applyOrderToMe(before, filled("buy", "AAPL", position("AAPL", 1953.09, "2026-11-16T19:44:32.118Z"), 5900));
		expect(after?.positions.map((p) => [p.symbol, p.value])).toEqual([["AAPL", 1953.09], ["NVDA", 2246.91]]);
		expect(after?.account.cash).toBe(5900);
		expect(after?.market).toEqual(OPEN);
		expect(after?.joined).toBe(true);
	});

	it("drops a position a sell closed and adds a first buy to an empty account", () => {
		const closed = applyOrderToMe(me([position("NVDA", 2246.91), position("AAPL", 1853.09)]), filled("sell", "NVDA", null, 8246.91));
		expect(closed?.positions.map((p) => p.symbol)).toEqual(["AAPL"]);

		const first = applyOrderToMe(me([], 10000), filled("buy", "TSLA", position("TSLA", 100), 9900));
		expect(first?.positions.map((p) => p.symbol)).toEqual(["TSLA"]);
		expect(first?.joined).toBe(true);
	});

	it("leaves a cache that has not loaded alone", () => {
		expect(applyOrderToMe(undefined, filled("buy", "TSLA", position("TSLA", 100), 9900))).toBeUndefined();
	});
});
