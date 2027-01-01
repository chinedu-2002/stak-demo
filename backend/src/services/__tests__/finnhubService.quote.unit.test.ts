import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

// The League's quote service: Finnhub /quote with fetch mocked (no network).
const T = Date.parse("2026-11-16T19:45:00.000Z");
const KEY_VARS = ["FINNHUB_API_KEY", "FINNHUB_API_KEY_2", "FINNHUB_API_KEY_3"] as const;

async function load() {
	vi.resetModules(); // fresh quote cache and in-flight map
	return import("../finnhubService.js");
}

const ok = (body: unknown) => ({ ok: true, status: 200, json: async () => body });
const quoteBody = (c: number) => ({ c, d: 2.9, dp: 2.41, h: c + 1, l: c - 3, o: c - 2, pc: 119.2, t: Math.floor((T - 4_000) / 1000) });

describe("getQuote", () => {
	const originalFetch = global.fetch;
	const savedKeys = KEY_VARS.map((k) => process.env[k]);
	let fetchMock: ReturnType<typeof vi.fn>;

	beforeEach(() => {
		vi.useFakeTimers({ toFake: ["Date"] });
		vi.setSystemTime(T);
		fetchMock = vi.fn();
		global.fetch = fetchMock as unknown as typeof fetch;
		process.env.FINNHUB_API_KEY = "test-key-1";
		delete process.env.FINNHUB_API_KEY_2;
		delete process.env.FINNHUB_API_KEY_3;
	});

	afterEach(() => {
		vi.useRealTimers();
		global.fetch = originalFetch;
		KEY_VARS.forEach((k, i) => {
			if (savedKeys[i] === undefined) delete process.env[k];
			else process.env[k] = savedKeys[i];
		});
	});

	it("returns Finnhub's price, change, previous close and trade time", async () => {
		fetchMock.mockResolvedValue(ok(quoteBody(122.1)));
		const { getQuote } = await load();

		const quote = await getQuote("NVDA");

		expect(quote).toEqual({
			symbol: "NVDA", price: 122.1, change: 2.9, changePct: 2.41, prevClose: 119.2,
			tradeTime: Math.floor((T - 4_000) / 1000) * 1000, fetchedAt: T, source: "finnhub",
		});
		expect(String(fetchMock.mock.calls[0][0])).toContain("/quote?symbol=NVDA&");
	});

	it("serves a cached quote only while it is younger than maxAgeMs (fills ask for 15 s)", async () => {
		fetchMock.mockResolvedValue(ok(quoteBody(122.1)));
		const { getQuote } = await load();

		await getQuote("NVDA");
		vi.setSystemTime(T + 10_000);
		expect((await getQuote("NVDA", { maxAgeMs: 15_000 }))?.fetchedAt).toBe(T);
		expect(fetchMock).toHaveBeenCalledTimes(1);

		vi.setSystemTime(T + 20_000);
		fetchMock.mockResolvedValue(ok(quoteBody(123.4)));
		const fresh = await getQuote("NVDA", { maxAgeMs: 15_000 });
		expect(fresh?.price).toBe(123.4);
		expect(fresh?.fetchedAt).toBe(T + 20_000);
		expect(fetchMock).toHaveBeenCalledTimes(2);
	});

	it("collapses concurrent requests for one symbol into a single fetch", async () => {
		let release: (() => void) | null = null;
		fetchMock.mockImplementation(() => new Promise((resolve) => { release = () => resolve(ok(quoteBody(50))); }));
		const { getQuote } = await load();

		const a = getQuote("AAPL");
		const b = getQuote("AAPL");
		await vi.waitFor(() => expect(release).not.toBeNull());
		(release as unknown as () => void)();

		expect((await a)?.price).toBe(50);
		expect((await b)?.price).toBe(50);
		expect(fetchMock).toHaveBeenCalledTimes(1);
	});

	it("rotates to the next key when one is rate limited", async () => {
		process.env.FINNHUB_API_KEY_2 = "test-key-2";
		fetchMock
			.mockResolvedValueOnce({ ok: false, status: 429, json: async () => ({}) })
			.mockResolvedValueOnce(ok(quoteBody(99)));
		const { getQuote } = await load();

		expect((await getQuote("SPY"))?.price).toBe(99);
		expect(String(fetchMock.mock.calls[1][0])).toContain("token=test-key-2");
	});

	it("never makes a price up: no key, a provider error, c: 0 or a network failure all return null", async () => {
		delete process.env.FINNHUB_API_KEY;
		let mod = await load();
		expect(await mod.getQuote("NVDA")).toBeNull();
		expect(fetchMock).not.toHaveBeenCalled();

		process.env.FINNHUB_API_KEY = "test-key-1";
		mod = await load();
		fetchMock.mockResolvedValueOnce({ ok: false, status: 500, json: async () => ({}) });
		expect(await mod.getQuote("NVDA")).toBeNull();
		fetchMock.mockResolvedValueOnce(ok({ c: 0, d: null, dp: null, h: 0, l: 0, o: 0, pc: 0, t: 0 }));
		expect(await mod.getQuote("NOPE")).toBeNull();
		fetchMock.mockRejectedValueOnce(new Error("socket hang up"));
		expect(await mod.getQuote("NVDA")).toBeNull();
	});

	it("maps non-US tickers to their US ADRs like the stock page", async () => {
		const { resolveQuoteSymbol } = await load();
		expect(resolveQuoteSymbol("or.pa")).toBe("LRLCY");
		expect(resolveQuoteSymbol("BRK.B")).toBe("BRK.B");
	});
});

describe("getUsMarketStatus", () => {
	const originalFetch = global.fetch;
	const saved = process.env.FINNHUB_API_KEY;

	afterEach(() => {
		global.fetch = originalFetch;
		if (saved === undefined) delete process.env.FINNHUB_API_KEY;
		else process.env.FINNHUB_API_KEY = saved;
	});

	it("reads Finnhub's live session and is null (unknown) without a key", async () => {
		const fetchMock = vi.fn().mockResolvedValue(ok({ exchange: "US", isOpen: false, session: "post-market", holiday: null, timezone: "America/New_York" }));
		global.fetch = fetchMock as unknown as typeof fetch;
		process.env.FINNHUB_API_KEY = "test-key-1";
		let mod = await load();
		expect(await mod.getUsMarketStatus()).toMatchObject({ isOpen: false, session: "post", holiday: null });

		delete process.env.FINNHUB_API_KEY;
		mod = await load();
		expect(await mod.getUsMarketStatus()).toBeNull();
	});
});
