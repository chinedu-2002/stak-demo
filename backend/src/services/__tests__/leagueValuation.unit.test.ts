import { describe, expect, it } from "vitest";
import {
	closeReadyDay, etWallTime, marketSession, nextBoardUpdate, nextRegularOpen, weekBaseDay,
} from "../league/marketHours.js";
import { newAccount } from "../league/ledger.js";
import type { Pos, PricePoint } from "../league/model.js";
import {
	NO_RANK, positionJson, priceOf, returnPct, summaryJson, valueAccount, weekBase,
} from "../league/valuation.js";

const at = (iso: string) => new Date(iso);

describe("market hours (America/New_York)", () => {
	it("splits a trading day into pre, regular, post and closed", () => {
		// Monday 2026-11-16 is EST (UTC-5).
		expect(marketSession(at("2026-11-16T08:59:00Z"))).toBe("closed"); // 03:59
		expect(marketSession(at("2026-11-16T14:00:00Z"))).toBe("pre"); // 09:00
		expect(marketSession(at("2026-11-16T14:30:00Z"))).toBe("regular"); // 09:30
		expect(marketSession(at("2026-11-16T20:59:00Z"))).toBe("regular"); // 15:59
		expect(marketSession(at("2026-11-16T21:00:00Z"))).toBe("post"); // 16:00
		expect(marketSession(at("2026-11-17T01:30:00Z"))).toBe("closed"); // 20:30
	});

	it("is closed on weekends and NYSE holidays", () => {
		expect(marketSession(at("2026-11-21T16:00:00Z"))).toBe("closed"); // Saturday
		expect(marketSession(at("2026-11-26T16:00:00Z"))).toBe("closed"); // Thanksgiving
		expect(marketSession(at("2026-04-03T15:00:00Z"))).toBe("closed"); // Good Friday 2026
	});

	it("finds the next regular open across weekends and holidays", () => {
		expect(nextRegularOpen(at("2026-11-16T13:00:00Z")).toISOString()).toBe("2026-11-16T14:30:00.000Z"); // same day, pre-market
		expect(nextRegularOpen(at("2026-11-21T15:00:00Z")).toISOString()).toBe("2026-11-23T14:30:00.000Z"); // Sat -> Mon
		expect(nextRegularOpen(at("2026-11-25T22:00:00Z")).toISOString()).toBe("2026-11-27T14:30:00.000Z"); // over Thanksgiving
	});

	it("converts ET wall times in both EST and EDT", () => {
		expect(etWallTime("2026-07-15", 9, 30).toISOString()).toBe("2026-07-15T13:30:00.000Z");
		expect(etWallTime("2026-11-16", 16, 10).toISOString()).toBe("2026-11-16T21:10:00.000Z");
	});

	it("knows which close is due: today's from 16:10 ET, else the previous trading day's", () => {
		expect(closeReadyDay(at("2026-11-16T21:05:00Z"))).toBe("2026-11-13");
		expect(closeReadyDay(at("2026-11-16T21:10:00Z"))).toBe("2026-11-16");
		expect(closeReadyDay(at("2026-11-22T12:00:00Z"))).toBe("2026-11-20"); // Sunday -> Friday
	});

	it("schedules the next board on the quarter hour, the 16:10 close, or the next open", () => {
		expect(nextBoardUpdate(at("2026-11-16T19:46:00Z")).toISOString()).toBe("2026-11-16T20:00:00.000Z");
		expect(nextBoardUpdate(at("2026-11-16T20:50:00Z")).toISOString()).toBe("2026-11-16T21:10:00.000Z");
		expect(nextBoardUpdate(at("2026-11-16T22:00:00Z")).toISOString()).toBe("2026-11-17T14:30:00.000Z");
	});
});

describe("trailing-7-day base day", () => {
	it("is the latest trading day on or before today minus 7 calendar days", () => {
		expect(weekBaseDay(at("2026-11-16T19:45:00Z"))).toBe("2026-11-09"); // Mon -> Mon
		expect(weekBaseDay(at("2026-11-21T16:00:00Z"))).toBe("2026-11-13"); // Sat -> Sat a week ago -> Fri
		expect(weekBaseDay(at("2026-12-03T16:00:00Z"))).toBe("2026-11-25"); // a week ago is Thanksgiving -> Wed
	});

	it("uses the account's close on the base day, else the $10,000 start (joined later = since joining)", () => {
		const account = newAccount("u1", "p_AAAAAAAAAAAA", 0);
		expect(weekBase(account, "2026-11-09")).toEqual({ baseCents: 1_000_000, baseDay: null });
		account.closes["2026-11-09"] = 1_005_407;
		expect(weekBase(account, "2026-11-09")).toEqual({ baseCents: 1_005_407, baseDay: "2026-11-09" });
		expect(weekBase(null, "2026-11-09")).toEqual({ baseCents: 1_000_000, baseDay: null });
	});

	it("falls back to the account's latest earlier close when the base day's close was never recorded", () => {
		// The close job missed Mon 11-09 (no instance up, no scheduler call that day): a player who was
		// already playing keeps a real week base instead of silently ranking on their all-time return.
		const account = newAccount("u1", "p_AAAAAAAAAAAA", 0);
		account.closes = { "2026-11-05": 990_000, "2026-11-06": 1_002_000, "2026-11-10": 1_010_000 };
		expect(weekBase(account, "2026-11-09")).toEqual({ baseCents: 1_002_000, baseDay: "2026-11-06" });
		// Every close after the base day only: the player joined later, so the week runs since joining.
		account.closes = { "2026-11-10": 1_010_000, "2026-11-11": 1_020_000 };
		expect(weekBase(account, "2026-11-09")).toEqual({ baseCents: 1_000_000, baseDay: null });
	});
});

describe("returns and the account summary", () => {
	const T = Date.parse("2026-11-16T19:44:31.000Z");
	const price = (p: number, changePct: number | null = null): PricePoint => ({ price: p, atMs: T, source: "finnhub", changePct });

	it("computes the all-time and trailing-week returns in percent units", () => {
		const account = newAccount("u1", "p_AAAAAAAAAAAA", 0);
		account.tradeCount = 14;
		account.firstTradeAtMs = Date.parse("2026-11-02T15:04:11.000Z");
		account.cashCents = 877_500;
		account.positions.NVDA = { shares: 12, costBasisCents: 120_000, firstBoughtAtMs: T, lastTradeAtMs: T, spyAtFirstBuy: null, lastFillPrice: 100 };
		account.closes["2026-11-09"] = 1_005_407;
		const valuation = valueAccount(account, new Map([["NVDA", price(122.11)]]));
		expect(valuation).toEqual({ cashCents: 877_500, positionsValueCents: 146_532, valueCents: 1_024_032 });
		expect(returnPct(valuation.valueCents, 1_000_000)).toBeCloseTo(2.4032, 10);

		const rank = { week: 47, allTime: 52, weekChange: 12, allTimeChange: -1, provisional: false };
		expect(summaryJson(account, valuation, weekBase(account, "2026-11-09"), rank)).toEqual({
			startingCash: 10000,
			cash: 8775,
			positionsValue: 1465.32,
			value: 10240.32,
			allTime: { change: 240.32, pct: 2.4032 },
			week: { change: 186.25, pct: 1.8525, baseValue: 10054.07, baseDay: "2026-11-09" },
			rank,
			picks: 1,
			tradeCount: 14,
			firstTradeAt: "2026-11-02T15:04:11.000Z",
		});
	});

	it("gives the contract's pre-trade summary before the first trade", () => {
		expect(summaryJson(null, null, weekBase(null, "2026-11-09"), NO_RANK)).toEqual({
			startingCash: 10000,
			cash: 10000,
			positionsValue: 0,
			value: 10000,
			allTime: { change: 0, pct: 0 },
			week: { change: 0, pct: 0, baseValue: 10000, baseDay: null },
			rank: { week: null, allTime: null, weekChange: null, allTimeChange: null, provisional: false },
			picks: 0,
			tradeCount: 0,
			firstTradeAt: null,
		});
	});

	it("values a symbol with no price at the account's own last real fill, never an invented one", () => {
		const pos: Pos = { shares: 2, costBasisCents: 20_000, firstBoughtAtMs: T, lastTradeAtMs: T, spyAtFirstBuy: null, lastFillPrice: 104 };
		expect(priceOf("NVDA", pos, new Map())).toEqual({ price: 104, atMs: T, source: "last_fill", changePct: null });
	});
});

describe("position view", () => {
	const T = Date.parse("2026-11-16T19:44:31.000Z");
	const pos: Pos = {
		shares: 1.0152,
		costBasisCents: 10_000,
		firstBoughtAtMs: Date.parse("2026-11-03T14:31:02.000Z"),
		lastTradeAtMs: Date.parse("2026-11-10T15:02:44.000Z"),
		spyAtFirstBuy: 600,
		lastFillPrice: 98.5,
	};
	const live: PricePoint = { price: 122.1, atMs: T, source: "finnhub", changePct: 2.41 };

	it("matches the contract example: value, gain, week move and the gap to SPY", () => {
		expect(positionJson("NVDA", pos, live, { baseDay: "2026-11-09", baseCloses: { NVDA: 118.36 }, spyNow: 618.96 })).toEqual({
			symbol: "NVDA",
			name: expect.any(String),
			shares: 1.0152,
			avgPrice: 98.5,
			costBasis: 100,
			price: 122.1,
			priceAt: "2026-11-16T19:44:31.000Z",
			priceSource: "finnhub",
			value: 123.96,
			gain: 23.96,
			gainPct: 23.96,
			dayChangePct: 2.41,
			weekChange: 3.8,
			vsMarketPct: 20.8,
			firstBoughtAt: "2026-11-03T14:31:02.000Z",
			lastTradeAt: "2026-11-10T15:02:44.000Z",
		});
	});

	it("measures a position opened after the base day from its own fills, and leaves unknowns null", () => {
		const late = { ...pos, firstBoughtAtMs: Date.parse("2026-11-12T15:00:00.000Z"), spyAtFirstBuy: null };
		const view = positionJson("NVDA", late, live, { baseDay: "2026-11-09", baseCloses: null, spyNow: 618.96 });
		expect(view.weekChange).toBe(23.96);
		expect(view.vsMarketPct).toBeNull();
		expect(positionJson("NVDA", pos, live, { baseDay: "2026-11-09", baseCloses: null, spyNow: null }).weekChange).toBeNull();
	});
});
