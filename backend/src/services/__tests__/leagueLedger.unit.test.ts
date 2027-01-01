import { describe, expect, it } from "vitest";
import { LeagueError } from "../league/errors.js";
import { applyOrder, newAccount, parseOrder, type Fill, type OrderContext } from "../league/ledger.js";
import type { Account } from "../league/model.js";

const T0 = Date.parse("2026-11-16T15:00:00.000Z");
const ctx = (over: Partial<OrderContext> = {}): OrderContext => ({
	nowMs: T0,
	dayKey: "2026-11-16",
	resetsAt: "2026-11-17T05:00:00.000Z",
	spyPrice: 600,
	...over,
});
const fillAt = (price: number): Fill => ({ price, atMs: T0 - 2000, source: "finnhub", session: "regular" });
const buy = (amount: number, symbol = "NVDA", id = "order-buy-0001") => parseOrder({ clientOrderId: id, side: "buy", symbol, amount });
const sell = (body: Record<string, unknown>, symbol = "NVDA", id = "order-sell-0001") => parseOrder({ clientOrderId: id, side: "sell", symbol, ...body });

function refusal(fn: () => unknown): LeagueError {
	try {
		fn();
	} catch (error) {
		if (error instanceof LeagueError) return error;
		throw error;
	}
	throw new Error("expected a LeagueError");
}

function holding(shares: number, costBasisCents: number, cashCents = 1_000_000 - costBasisCents): Account {
	const a = newAccount("u1", "p_AAAAAAAAAAAA", T0 - 86_400_000);
	a.cashCents = cashCents;
	a.tradeCount = 1;
	a.firstTradeAtMs = T0 - 86_400_000;
	a.lastTradeAtMs = T0 - 86_400_000;
	a.positions.NVDA = { shares, costBasisCents, firstBoughtAtMs: T0 - 86_400_000, lastTradeAtMs: T0 - 86_400_000, spyAtFirstBuy: 590, lastFillPrice: 100 };
	return a;
}

describe("parseOrder", () => {
	it("accepts the three contract bodies and upper-cases the symbol", () => {
		expect(buy(25, " nvda ")).toMatchObject({ side: "buy", symbol: "NVDA", amountCents: 2500, portion: null });
		expect(sell({ portion: 1 })).toMatchObject({ side: "sell", portion: 1, amountCents: null });
		expect(sell({ amount: 40 })).toMatchObject({ side: "sell", portion: null, amountCents: 4000 });
	});

	it("refuses malformed ids, sides and symbols", () => {
		expect(refusal(() => parseOrder({ clientOrderId: "short", side: "buy", symbol: "NVDA", amount: 5 })).body()).toMatchObject({ code: "invalid_request", field: "clientOrderId" });
		expect(refusal(() => parseOrder({ clientOrderId: "has spaces in it", side: "buy", symbol: "NVDA", amount: 5 })).body()).toMatchObject({ field: "clientOrderId" });
		// Firestore reserves document ids of the form __x__; the order id is the trade's document id.
		expect(refusal(() => parseOrder({ clientOrderId: "__order-0001__", side: "buy", symbol: "NVDA", amount: 5 })).body()).toMatchObject({ code: "invalid_request", field: "clientOrderId" });
		expect(parseOrder({ clientOrderId: "__order-0001", side: "buy", symbol: "NVDA", amount: 5 }).clientOrderId).toBe("__order-0001");
		expect(refusal(() => parseOrder({ clientOrderId: "order-0001", side: "short", symbol: "NVDA", amount: 5 })).body()).toMatchObject({ field: "side" });
		expect(refusal(() => parseOrder({ clientOrderId: "order-0001", side: "buy", symbol: "NOTREAL", amount: 5 })).code).toBe("invalid_symbol");
		expect(refusal(() => parseOrder(null)).body()).toMatchObject({ code: "invalid_request", field: "body" });
	});

	it("bounds buy amounts at $1.00 to $1,000,000 with at most 2 decimals", () => {
		for (const amount of [0.99, 1_000_000.01, 10.001, 0]) {
			const err = refusal(() => buy(amount));
			expect(err.status).toBe(400);
			expect(err.body()).toMatchObject({ code: "invalid_amount", min: 1, max: 1_000_000 });
		}
		expect(buy(1).amountCents).toBe(100);
		expect(buy(1_000_000).amountCents).toBe(100_000_000);
		expect(buy(19.99).amountCents).toBe(1999);
		expect(refusal(() => parseOrder({ clientOrderId: "order-0001", side: "buy", symbol: "NVDA", amount: "25" })).body()).toMatchObject({ code: "invalid_request", field: "amount" });
	});

	it("takes exactly one of portion or amount on a sell", () => {
		expect(refusal(() => sell({ portion: 0.5, amount: 10 })).code).toBe("invalid_portion");
		expect(refusal(() => sell({})).body()).toMatchObject({ code: "invalid_request", field: "portion" });
		expect(refusal(() => sell({ portion: 0 })).code).toBe("invalid_portion");
		expect(refusal(() => sell({ portion: 1.5 })).code).toBe("invalid_portion");
		expect(refusal(() => sell({ amount: 0.001 })).code).toBe("invalid_amount");
	});
});

describe("applyOrder: buys", () => {
	it("fills at the quoted price: shares = amount / price to 8 decimals, cash down by the amount", () => {
		const { account, trade } = applyOrder(newAccount("u1", "p_AAAAAAAAAAAA", T0), buy(25), fillAt(122.1), ctx());
		expect(trade).toMatchObject({ side: "buy", symbol: "NVDA", price: 122.1, amountCents: 2500, shares: 0.2047502, cashAfterCents: 997_500, realizedPnlCents: null, closedPosition: false });
		expect(account.cashCents).toBe(997_500);
		expect(account.positions.NVDA).toMatchObject({ shares: 0.2047502, costBasisCents: 2500, firstBoughtAtMs: T0, spyAtFirstBuy: 600, lastFillPrice: 122.1 });
		expect(account.tradeCount).toBe(1);
		expect(account.firstTradeAtMs).toBe(T0);
		expect(account.ordersDay).toEqual({ key: "2026-11-16", count: 1 });
	});

	it("adds to an open position: shares and cost basis sum, the first buy's dates and SPY stay", () => {
		const first = applyOrder(newAccount("u1", "p_AAAAAAAAAAAA", T0), buy(100), fillAt(100), ctx());
		const second = applyOrder(first.account, buy(50, "NVDA", "order-buy-0002"), fillAt(125), ctx({ nowMs: T0 + 60_000, spyPrice: 610 }));
		const pos = second.account.positions.NVDA;
		expect(pos.shares).toBe(1.4); // 1 + 0.4
		expect(pos.costBasisCents).toBe(15_000);
		expect(pos.firstBoughtAtMs).toBe(T0);
		expect(pos.lastTradeAtMs).toBe(T0 + 60_000);
		expect(pos.spyAtFirstBuy).toBe(600);
		expect(second.account.cashCents).toBe(1_000_000 - 15_000);
		expect(second.account.tradeCount).toBe(2);
	});

	it("refuses a buy above the cash and changes nothing", () => {
		const account = holding(1, 990_000, 1_000); // $10 cash left
		const err = refusal(() => applyOrder(account, buy(10.01), fillAt(100), ctx()));
		expect(err.status).toBe(409);
		expect(err.body()).toMatchObject({ code: "insufficient_cash", cash: 10 });
		expect(account.cashCents).toBe(1_000);
	});

	it("enforces the daily order cap per ET day", () => {
		const account = newAccount("u1", "p_AAAAAAAAAAAA", T0);
		account.ordersDay = { key: "2026-11-16", count: 200 };
		const err = refusal(() => applyOrder(account, buy(5), fillAt(100), ctx()));
		expect(err.status).toBe(429);
		expect(err.body()).toMatchObject({ code: "order_limit", limit: 200, resetsAt: "2026-11-17T05:00:00.000Z" });
		account.ordersDay = { key: "2026-11-13", count: 200 }; // a new day resets it
		expect(applyOrder(account, buy(5), fillAt(100), ctx()).account.ordersDay).toEqual({ key: "2026-11-16", count: 1 });
	});
});

describe("applyOrder: sells", () => {
	it("sells half by portion: proceeds at the fill price, cost basis and realized P&L pro rata", () => {
		const { account, trade } = applyOrder(holding(2, 20_000), sell({ portion: 0.5 }), fillAt(120), ctx());
		expect(trade).toMatchObject({ side: "sell", shares: 1, amountCents: 12_000, realizedPnlCents: 2_000, closedPosition: false });
		expect(account.positions.NVDA).toMatchObject({ shares: 1, costBasisCents: 10_000 });
		expect(account.cashCents).toBe(980_000 + 12_000);
		expect(account.realized[0]).toMatchObject({ tradeId: "order-sell-0001", symbol: "NVDA", shares: 1, amountCents: 12_000, realizedPnlCents: 2_000, closedPosition: false });
	});

	it("sells everything with portion 1 and closes the position", () => {
		const { account, trade } = applyOrder(holding(1.4, 11_200), sell({ portion: 1 }), fillAt(80), ctx());
		expect(trade).toMatchObject({ shares: 1.4, amountCents: 11_200, realizedPnlCents: 0, closedPosition: true });
		expect(account.positions.NVDA).toBeUndefined();
		expect(account.cashCents).toBe(1_000_000);
	});

	it("sells a dollar amount of the position value", () => {
		const { account, trade } = applyOrder(holding(2, 20_000), sell({ amount: 40 }), fillAt(125), ctx());
		expect(trade.shares).toBe(0.32);
		expect(trade.amountCents).toBe(4_000);
		expect(trade.realizedPnlCents).toBe(4_000 - 3_200);
		expect(account.positions.NVDA.shares).toBe(1.68);
		expect(account.positions.NVDA.costBasisCents).toBe(16_800);
	});

	it("refuses a sell amount above the position value (409 insufficient_value) and writes nothing", () => {
		const account = holding(1, 10_000); // worth $123.96 at 123.96
		const err = refusal(() => applyOrder(account, sell({ amount: 124 }), fillAt(123.96), ctx()));
		expect(err.status).toBe(409);
		expect(err.body()).toMatchObject({ code: "insufficient_value", positionValue: 123.96 });
		expect(account.positions.NVDA.shares).toBe(1);
	});

	it("an amount within half a cent of the value sells everything", () => {
		const { account, trade } = applyOrder(holding(1, 10_000), sell({ amount: 123.96 }), fillAt(123.9612), ctx());
		expect(trade.closedPosition).toBe(true);
		expect(trade.shares).toBe(1);
		expect(account.positions.NVDA).toBeUndefined();
	});

	it("refuses to sell a symbol that is not held", () => {
		const err = refusal(() => applyOrder(newAccount("u1", "p_AAAAAAAAAAAA", T0), sell({ portion: 1 }), fillAt(100), ctx()));
		expect(err.status).toBe(409);
		expect(err.code).toBe("not_held");
	});

	it("keeps the 20 latest sells, newest first", () => {
		let account = holding(100, 100_000);
		for (let i = 0; i < 22; i++) {
			account = applyOrder(account, sell({ amount: 1 }, "NVDA", `order-sell-${String(i).padStart(4, "0")}`), fillAt(100), ctx({ nowMs: T0 + i })).account;
		}
		expect(account.realized).toHaveLength(20);
		expect(account.realized[0].tradeId).toBe("order-sell-0021");
		expect(account.tradeCount).toBe(23);
	});
});
