/**
 * League pages on the live competition (the same board as the apps' Simulate):
 * /league = the live board (This week / All time) with names, photos, returns
 * and your own row; results = this week's result without the never-granted
 * rewards; performance = your practice portfolio from the server; lineup = a
 * plain list of your positions with Buy and Sell, each a practice order the
 * server fills at the live price (no weekly lock).
 */
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ComponentType } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { LeagueBoardResponse, LeagueMeResponse, LeagueOrderResponse, LeaguePosition, LeagueTrade } from "@/lib/api";

const mocks = vi.hoisted(() => ({
	navigate: vi.fn(),
	api: {
		getLeagueMe: vi.fn(),
		getLeagueLeaderboard: vi.fn(),
		placeLeagueOrder: vi.fn(),
		newClientOrderId: vi.fn(),
	},
	toast: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
	brands: [
		{ id: "nvidia", ticker: "NVDA", name: "NVIDIA", bio: "Chips." },
		{ id: "apple", ticker: "AAPL", name: "Apple", bio: "Phones." },
		{ id: "tesla", ticker: "TSLA", name: "Tesla", bio: "Cars." },
		{ id: "amd", ticker: "AMD", name: "AMD", bio: "More chips." },
		{ id: "costco", ticker: "COST", name: "Costco", bio: "Bulk." },
		{ id: "jpmorgan", ticker: "JPM", name: "JPMorgan Chase", bio: "Banking." },
	],
}));

vi.mock("@tanstack/react-router", () => ({
	createFileRoute: () => (opts: unknown) => opts,
	useNavigate: () => mocks.navigate,
}));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { uid: "uid-me" } }) }));
vi.mock("@/context/AccountContext", () => ({
	useAccount: () => ({ account: { stakBrandIds: mocks.brands.map((b) => b.id) } }),
}));
vi.mock("@/hooks/useBrandsList", () => ({ useBrandsList: () => ({ data: mocks.brands }) }));
vi.mock("@/lib/api", () => mocks.api);
vi.mock("sonner", () => ({ toast: mocks.toast }));

const OPEN = { session: "regular" as const, tradable: true, nextOpen: null };

function position(symbol: string, name: string, gainPct: number, value: number): LeaguePosition {
	return {
		symbol, name, shares: 10, avgPrice: 100, costBasis: 1000, price: 110, priceAt: "2026-11-16T19:44:31.000Z",
		priceSource: "finnhub", value, gain: 0, gainPct, dayChangePct: 1, weekChange: 3, vsMarketPct: 2,
		firstBoughtAt: "2026-11-10T15:00:00.000Z", lastTradeAt: "2026-11-12T15:00:00.000Z",
	};
}

function meResponse(overrides: Partial<LeagueMeResponse> = {}): LeagueMeResponse {
	return {
		joined: true,
		player: { id: "p_me", displayName: "Emeka O.", initial: "E", photoURL: null },
		account: {
			startingCash: 10000, cash: 6000, positionsValue: 4100, value: 10100,
			allTime: { change: 100, pct: 1 },
			week: { change: 186.25, pct: 1.8525, baseValue: 10054.07, baseDay: "2026-11-09" },
			rank: { week: 47, allTime: 52, weekChange: 12, allTimeChange: -1, provisional: false },
			picks: 2, tradeCount: 2, firstTradeAt: "2026-11-10T15:00:00.000Z",
		},
		positions: [position("NVDA", "NVIDIA", 12.3456, 2246.91), position("AAPL", "Apple", -2.5, 1853.09)],
		realized: [],
		asOf: "2026-11-16T19:45:00.000Z",
		market: OPEN,
		...overrides,
	};
}

const row = (rank: number, id: string, displayName: string, returnPct: number, photoURL: string | null = null) => ({
	rank, id, displayName, initial: displayName[0], photoURL, returnPct, picks: 7, isMe: false,
});

function boardResponse(overrides: Partial<LeagueBoardResponse> = {}): LeagueBoardResponse {
	return {
		period: "week", label: "Trailing 7 days",
		asOf: "2026-11-16T19:45:00.000Z", computedAt: "2026-11-16T19:46:12.345Z", nextUpdateAt: "2026-11-16T20:00:00.000Z",
		stale: false,
		playerCount: 1284,
		benchmark: { symbol: "SPY", returnPct: 1.2104 },
		top: [
			row(1, "p_maya", "Maya A.", 9.4321, "https://lh3.googleusercontent.com/a/maya"),
			row(2, "p_jide", "Jide O.", 8.8),
			row(3, "p_ana", "Ana R.", 7.5),
			row(4, "p_tom", "Tom K.", 6.1),
			row(5, "p_kofi", "Kofi B.", 5.9),
		],
		around: [row(46, "p_lena", "Lena S.", 4.3012), row(48, "p_dami", "Dami F.", -0.04)],
		me: {
			rank: 47, id: "p_me", displayName: "Emeka O.", initial: "E",
			photoURL: "https://api.example.com/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD",
			returnPct: 4.2001, picks: 2, isMe: true, listed: true, rankChange: 12, provisional: false,
		},
		...overrides,
	};
}

/** A filled practice order: the trade, the position after it (null = closed) and the account after it. */
function orderResponse(
	trade: Pick<LeagueTrade, "side" | "symbol" | "amount" | "price"> & Partial<LeagueTrade>,
	after: LeaguePosition | null,
	cash: number,
): LeagueOrderResponse {
	return {
		replayed: false,
		trade: {
			id: "order-1", shares: 1, realizedPnl: trade.side === "sell" ? 0 : null, cashAfter: cash,
			closedPosition: trade.side === "sell" && after === null, filledAt: "2026-11-16T19:44:32.118Z",
			quote: { source: "finnhub", session: "regular", at: "2026-11-16T19:44:31.000Z" },
			...trade,
		},
		position: after,
		account: { ...meResponse().account, cash },
		market: OPEN,
	};
}

const UNRANKED_ME: LeagueBoardResponse["me"] = {
	rank: null, id: null, displayName: "Emeka O.", initial: "E", photoURL: null,
	returnPct: 0, picks: 0, isMe: true, listed: false, rankChange: null, provisional: false,
};

let client: QueryClient;

const PAGES = {
	league: () => import("../league"),
	"league_.results": () => import("../league_.results"),
	"league_.performance": () => import("../league_.performance"),
	"league_.lineup": () => import("../league_.lineup"),
};

async function renderPage(path: keyof typeof PAGES) {
	const mod = (await PAGES[path]()) as unknown as { Route: { component: ComponentType } };
	const Page = mod.Route.component;
	client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
	return render(
		<QueryClientProvider client={client}>
			<Page />
		</QueryClientProvider>,
	);
}

beforeEach(() => {
	vi.clearAllMocks();
	let n = 0;
	mocks.api.newClientOrderId.mockImplementation(() => `order-${++n}`);
	mocks.api.getLeagueMe.mockResolvedValue(meResponse());
	mocks.api.getLeagueLeaderboard.mockResolvedValue(boardResponse());
});

afterEach(() => {
	cleanup();
	client?.clear();
});

describe("/league", () => {
	it("is live: the board with names, photos, returns and your own row with its move", async () => {
		const { container } = await renderPage("league");

		expect(screen.getByText("Live")).toBeInTheDocument();
		expect(screen.queryByText(/Coming Soon/)).toBeNull();
		const list = await screen.findByRole("list", { name: "Leaderboard" });
		const rows = Array.from(list.querySelectorAll("li")) as HTMLElement[];
		expect(rows.map((r) => r.textContent)).toEqual([
			expect.stringContaining("Maya A."),
			expect.stringContaining("Jide O."),
			expect.stringContaining("Ana R."),
			expect.stringContaining("Tom K."),
			expect.stringContaining("Kofi B."),
			"· · ·",
			expect.stringContaining("Lena S."),
			expect.stringContaining("Emeka O."),
			expect.stringContaining("Dami F."),
		]);
		expect(within(rows[0]).getByText("+9.4%")).toBeInTheDocument();
		expect(container.querySelector('img[src="https://lh3.googleusercontent.com/a/maya"]')).not.toBeNull();
		expect(within(rows[1]).getByText("J")).toBeInTheDocument();

		const mine = rows[7];
		expect(mine).toHaveAttribute("aria-current", "true");
		expect(within(mine).getByText("47")).toBeInTheDocument();
		expect(within(mine).getByText("You")).toBeInTheDocument();
		expect(within(mine).getByText("+4.2%")).toBeInTheDocument();
		expect(within(mine).getByText("▲ 12 spots")).toHaveClass("text-green-400");
		expect(mine.querySelector('img[src="https://api.example.com/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD"]')).not.toBeNull();

		expect(screen.getByText("Ranked by return · Trailing 7 days · 1,284 players")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "This week" })).toHaveAttribute("aria-pressed", "true");
		expect(screen.getByRole("button", { name: "All time" })).toHaveAttribute("aria-pressed", "false");
		expect(mocks.api.getLeagueLeaderboard).toHaveBeenCalledWith("week", 5, 1);
		expect(screen.getByText(/^Percentage return, not dollar size/)).toBeInTheDocument();
	});

	it("switches to the all-time board, where a drop reads in the down red", async () => {
		mocks.api.getLeagueLeaderboard.mockImplementation(async (period: string) =>
			period === "allTime"
				? boardResponse({
					period: "allTime",
					label: "All time",
					benchmark: { symbol: "SPY", returnPct: null },
					top: [row(1, "p_kofi", "Kofi B.", 31.2)],
					around: [row(51, "p_lena", "Lena S.", 2.5)],
					me: { ...boardResponse().me, rank: 52, returnPct: 2.4, rankChange: -3 },
				})
				: boardResponse(),
		);
		await renderPage("league");
		await screen.findByText("Ranked by return · Trailing 7 days · 1,284 players");

		fireEvent.click(screen.getByRole("button", { name: "All time" }));

		expect(await screen.findByText("Ranked by return · All time · 1,284 players")).toBeInTheDocument();
		expect(mocks.api.getLeagueLeaderboard).toHaveBeenLastCalledWith("allTime", 5, 1);
		expect(screen.getByRole("button", { name: "All time" })).toHaveAttribute("aria-pressed", "true");
		const rows = Array.from(screen.getByRole("list", { name: "Leaderboard" }).querySelectorAll("li")) as HTMLElement[];
		expect(rows.map((r) => r.textContent)).toEqual([
			expect.stringContaining("Kofi B."),
			"· · ·",
			expect.stringContaining("Lena S."),
			expect.stringContaining("Emeka O."),
		]);
		expect(within(rows[3]).getByText("52")).toBeInTheDocument();
		expect(within(rows[3]).getByText("▼ 3 spots")).toHaveClass("text-red-400");
	});

	it("shows no move when you held your place", async () => {
		mocks.api.getLeagueLeaderboard.mockResolvedValue(boardResponse({ me: { ...boardResponse().me, rankChange: 0 } }));
		await renderPage("league");
		const mine = (await screen.findByRole("list", { name: "Leaderboard" })).querySelector('[aria-current="true"]') as HTMLElement;
		expect(within(mine).getByText("+4.2%")).toBeInTheDocument();
		expect(within(mine).queryByText(/spot|new this week/)).toBeNull();
	});

	it("keeps your own row under the board before your first practice trade", async () => {
		mocks.api.getLeagueLeaderboard.mockResolvedValue(boardResponse({ around: [], me: UNRANKED_ME }));
		await renderPage("league");

		const mine = (await screen.findByText("Unranked")).closest("li") as HTMLElement;
		expect(within(mine).getByText("—")).toBeInTheDocument();
		expect(within(mine).getByText("+0.0%")).toBeInTheDocument();
		expect(within(mine).queryByText(/spot|new this week/)).toBeNull();
		// The other players stay on the board.
		expect(screen.getByRole("list", { name: "Leaderboard" })).toHaveTextContent("Maya A.");
	});

	it("shows your own card alone only while no board exists yet", async () => {
		// Before the first snapshot the API answers no rows at all (asOf null, 0 players).
		mocks.api.getLeagueLeaderboard.mockResolvedValue(boardResponse({
			asOf: null, computedAt: null, nextUpdateAt: null, playerCount: 0,
			benchmark: { symbol: "SPY", returnPct: null }, top: [], around: [], me: UNRANKED_ME,
		}));
		await renderPage("league");

		const mine = (await screen.findByText("Unranked")).closest("li") as HTMLElement;
		expect(within(mine).getByText("Emeka O.")).toBeInTheDocument();
		expect(within(mine).getByText("You")).toBeInTheDocument();
		expect(within(mine).getByText("—")).toBeInTheDocument();
		expect(screen.queryByRole("list", { name: "Leaderboard" })).toBeNull();
		expect(screen.queryByText("· · ·")).toBeNull();
		expect(screen.getByText("Ranked by return · Trailing 7 days · 0 players")).toBeInTheDocument();
		expect(screen.getByText(/^Percentage return, not dollar size/)).toBeInTheDocument();
	});

	it("says what went wrong when the board cannot load, and keeps the period chips", async () => {
		mocks.api.getLeagueLeaderboard.mockRejectedValue({ status: 403, code: "email_not_verified" });
		await renderPage("league");
		expect(await screen.findByText("Verify your email to join the League.")).toBeInTheDocument();
		expect(screen.getByRole("button", { name: "All time" })).toBeEnabled();
	});

	it("opens the lineup, performance and results pages", async () => {
		await renderPage("league");
		fireEvent.click(screen.getByRole("button", { name: /Your Lineup/ }));
		fireEvent.click(screen.getByRole("button", { name: /This Week's Performance/ }));
		fireEvent.click(screen.getByRole("button", { name: /This Week's Results/ }));
		expect(mocks.navigate.mock.calls.map(([to]) => to)).toEqual([
			{ to: "/league/lineup" },
			{ to: "/league/performance" },
			{ to: "/league/results" },
		]);
	});
});

describe("/league/results", () => {
	it("shows this week's live result against the S&P 500", async () => {
		await renderPage("league_.results");

		expect(await screen.findByText("You Won!")).toBeInTheDocument();
		expect(screen.getByText("+4.20%")).toBeInTheDocument();
		expect(screen.getByText("+1.21%")).toBeInTheDocument();
		expect(mocks.api.getLeagueLeaderboard).toHaveBeenCalledWith("week", 5, 1);
		// Your picks are the practice positions held on the server.
		expect(await screen.findByText("NVDA")).toBeInTheDocument();
		expect(screen.getByText("AAPL")).toBeInTheDocument();
	});

	it("shows the live ranking with names, photos, returns and your own row", async () => {
		const { container } = await renderPage("league_.results");

		const list = await screen.findByRole("list", { name: "Leaderboard" });
		const rows = Array.from(list.querySelectorAll("li")) as HTMLElement[];
		expect(rows.map((r) => r.textContent)).toEqual([
			expect.stringContaining("Maya A."),
			expect.stringContaining("Jide O."),
			expect.stringContaining("Ana R."),
			expect.stringContaining("Tom K."),
			expect.stringContaining("Kofi B."),
			"· · ·",
			expect.stringContaining("Lena S."),
			expect.stringContaining("Emeka O."),
			expect.stringContaining("Dami F."),
		]);
		expect(within(rows[0]).getByText("+9.4%")).toBeInTheDocument();
		expect(within(rows[8]).getByText("+0.0%")).toBeInTheDocument();

		// Photos load inside the avatar circle; a player without one shows the initial.
		expect(container.querySelector('img[src="https://lh3.googleusercontent.com/a/maya"]')).not.toBeNull();
		expect(within(rows[1]).getByText("J")).toBeInTheDocument();

		const mine = rows[7];
		expect(mine).toHaveAttribute("aria-current", "true");
		expect(within(mine).getByText("47")).toBeInTheDocument();
		expect(within(mine).getByText("You")).toBeInTheDocument();
		expect(within(mine).getByText("+4.2%")).toBeInTheDocument();
		expect(within(mine).getByText("▲ 12 spots")).toBeInTheDocument();
		expect(mine.querySelector('img[src="https://api.example.com/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD"]')).not.toBeNull();

		expect(screen.getByText("Ranked by return · Trailing 7 days · 1,284 players")).toBeInTheDocument();
	});

	it("has no rewards block: no XP and no week streak", async () => {
		await renderPage("league_.results");
		await screen.findByText("You Won!");
		expect(screen.queryByText("Rewards Earned")).toBeNull();
		expect(screen.queryByText(/XP/)).toBeNull();
		expect(screen.queryByText("Experience Points")).toBeNull();
		expect(screen.queryByText("Week Streak")).toBeNull();
	});

	it("falls back to the initial when a photo fails to load", async () => {
		const { container } = await renderPage("league_.results");
		await screen.findByRole("list", { name: "Leaderboard" });
		const photo = container.querySelector('img[src="https://lh3.googleusercontent.com/a/maya"]') as HTMLImageElement;
		fireEvent.error(photo);
		expect(container.querySelector('img[src="https://lh3.googleusercontent.com/a/maya"]')).toBeNull();
		expect(screen.getByText("M")).toBeInTheDocument();
	});

	it("keeps an unranked player off the board: Not This Week, no percentile, an Unranked row", async () => {
		mocks.api.getLeagueLeaderboard.mockResolvedValue(boardResponse({ around: [], me: UNRANKED_ME }));
		await renderPage("league_.results");

		expect(await screen.findByText("Not This Week")).toBeInTheDocument();
		expect(screen.getByText("Make your first practice trade to get on this week's board! 🏁")).toBeInTheDocument();
		const mine = screen.getByText("Unranked").closest("li") as HTMLElement;
		expect(within(mine).getByText("—")).toBeInTheDocument();
		expect(within(mine).getByText("+0.0%")).toBeInTheDocument();
	});

	it("shows the market as unknown rather than guessing it", async () => {
		mocks.api.getLeagueLeaderboard.mockResolvedValue(boardResponse({ benchmark: { symbol: "SPY", returnPct: null } }));
		await renderPage("league_.results");

		const market = (await screen.findByText("Market (S&P 500)")).nextElementSibling as HTMLElement;
		expect(market).toHaveTextContent("—");
		// #47 of 1,284 is the top half, which stands in for the market comparison.
		expect(screen.getByText("You Won!")).toBeInTheDocument();
	});

	it("says what went wrong when the board cannot load", async () => {
		mocks.api.getLeagueLeaderboard.mockRejectedValue({ status: 403, code: "email_not_verified" });
		await renderPage("league_.results");
		expect(await screen.findByText("Verify your email to join the League.")).toBeInTheDocument();
	});

	it("goes back to the League from the bottom button", async () => {
		await renderPage("league_.results");
		fireEvent.click(await screen.findByRole("button", { name: "Back to League Home" }));
		expect(mocks.navigate).toHaveBeenCalledWith({ to: "/league" });
	});
});

describe("/league/performance", () => {
	it("lists the practice positions from the server with their returns", async () => {
		await renderPage("league_.performance");

		expect(await screen.findByText("NVIDIA")).toBeInTheDocument();
		expect(screen.getByText("+12.35%")).toBeInTheDocument();
		expect(screen.getByText("Apple")).toBeInTheDocument();
		expect(screen.getByText("-2.50%")).toBeInTheDocument();
		expect(screen.getByText(/\$10,100\.00 · Cash \$6,000\.00/)).toBeInTheDocument();
		expect(screen.getByText("+1.85% this week")).toBeInTheDocument();
	});

	it("says how often ranks update instead of a Friday finish", async () => {
		await renderPage("league_.performance");
		expect(await screen.findByText("NVIDIA")).toBeInTheDocument();
		expect(screen.getByText("Ranks update every 15 minutes while the market is open.")).toBeInTheDocument();
		expect(screen.queryByText(/Results finalize on Friday/)).toBeNull();
	});

	it("shows the empty lineup before the first practice trade", async () => {
		mocks.api.getLeagueMe.mockResolvedValue(meResponse({ joined: false, positions: [] }));
		await renderPage("league_.performance");
		expect(await screen.findByText("No lineup set for this week")).toBeInTheDocument();
		expect(screen.queryByText(/% this week$/)).toBeNull();
	});

	it("says what went wrong when the portfolio cannot load", async () => {
		mocks.api.getLeagueMe.mockRejectedValue({ status: 429, code: null });
		await renderPage("league_.performance");
		expect(await screen.findByText("Too many requests. Try again in a minute.")).toBeInTheDocument();
	});
});

describe("/league/lineup", () => {
	const button = (name: string) => screen.getByRole("button", { name });
	const amountBox = () => screen.getByLabelText("Amount in dollars");
	const confirm = (side: "buy" | "sell") => button(`Confirm ${side}`);
	const positionsList = () => screen.getByRole("list", { name: "Your positions" });

	async function renderLineup() {
		await renderPage("league_.lineup");
		await screen.findByText("Positions (2)");
	}

	it("lists the positions held on the server with Buy and Sell, and no weekly lock", async () => {
		await renderLineup();

		const rows = within(positionsList()).getAllByRole("listitem");
		expect(rows.map((r) => within(r).getByRole("heading").textContent)).toEqual(["NVIDIA", "Apple"]);
		expect(within(rows[0]).getByText("$2,246.91")).toBeInTheDocument();
		expect(within(rows[0]).getByText("+12.35%")).toBeInTheDocument();
		expect(within(rows[0]).getByText(/10 shares/)).toBeInTheDocument();
		expect(within(rows[1]).getByText("-2.50%")).toBeInTheDocument();
		for (const name of ["Buy NVDA", "Sell NVDA", "Buy AAPL", "Sell AAPL"]) expect(button(name)).toBeEnabled();
		expect(screen.getByText("Practice cash $6,000.00")).toBeInTheDocument();

		// The weekly lock, its slots and its fine print are gone.
		expect(screen.queryByRole("button", { name: /Lock Lineup/ })).toBeNull();
		expect(screen.queryByText(/Once locked/)).toBeNull();
		expect(screen.queryByText(/until next Monday/)).toBeNull();
		expect(screen.queryByText(/Starters/)).toBeNull();
		expect(screen.queryByText("Tap to remove")).toBeNull();
	});

	it("buys more of a held stock and shows the fill from the server's answer", async () => {
		mocks.api.placeLeagueOrder.mockResolvedValue(orderResponse(
			{ side: "buy", symbol: "NVDA", amount: 25, price: 122.1 },
			position("NVDA", "NVIDIA", 12.5, 2271.91),
			5975,
		));
		await renderLineup();

		fireEvent.click(button("Buy NVDA"));
		fireEvent.change(amountBox(), { target: { value: "25" } });
		fireEvent.click(confirm("buy"));

		await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Order filled", {
			description: "Bought $25.00 of NVDA at $122.10.",
		}));
		expect(mocks.api.placeLeagueOrder).toHaveBeenCalledWith({ clientOrderId: "order-1", side: "buy", symbol: "NVDA", amount: 25 });
		// The order's answer updates the list and the cash: no extra GET.
		expect(await within(positionsList()).findByText("$2,271.91")).toBeInTheDocument();
		expect(screen.getByText("Practice cash $5,975.00")).toBeInTheDocument();
		expect(screen.queryByLabelText("Amount in dollars")).toBeNull();
		expect(mocks.api.getLeagueMe).toHaveBeenCalledTimes(1);
	});

	it("sells all of a position, then drops it from the list", async () => {
		mocks.api.placeLeagueOrder.mockResolvedValue(orderResponse(
			{ side: "sell", symbol: "NVDA", amount: 2246.91, price: 224.69 },
			null,
			8246.91,
		));
		await renderLineup();

		fireEvent.click(button("Sell NVDA"));
		expect(button("All")).toHaveAttribute("aria-pressed", "true");
		expect(screen.queryByLabelText("Amount in dollars")).toBeNull();
		fireEvent.click(confirm("sell"));

		await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Position closed", {
			description: "Sold $2,246.91 of NVDA at $224.69.",
		}));
		expect(mocks.api.placeLeagueOrder).toHaveBeenCalledWith({ clientOrderId: "order-1", side: "sell", symbol: "NVDA", portion: 1 });
		expect(await screen.findByText("Positions (1)")).toBeInTheDocument();
		expect(within(positionsList()).queryByText("NVIDIA")).toBeNull();
		// No longer held, NVIDIA can be bought again from the Stak.
		expect(button("Buy NVDA")).toBeEnabled();
	});

	it("sells half, or a dollar amount, of a position", async () => {
		mocks.api.placeLeagueOrder
			.mockResolvedValueOnce(orderResponse(
				{ side: "sell", symbol: "AAPL", amount: 926.55, price: 101.9 },
				position("AAPL", "Apple", -2.5, 926.54),
				6926.55,
			))
			.mockResolvedValueOnce(orderResponse(
				{ id: "order-2", side: "sell", symbol: "AAPL", amount: 40, price: 101.9 },
				position("AAPL", "Apple", -2.5, 886.54),
				6966.55,
			));
		await renderLineup();

		fireEvent.click(button("Sell AAPL"));
		fireEvent.click(button("Half"));
		expect(button("Half")).toHaveAttribute("aria-pressed", "true");
		fireEvent.click(confirm("sell"));
		await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Position reduced", {
			description: "Sold $926.55 of AAPL at $101.90.",
		}));

		await waitFor(() => expect(button("Sell AAPL")).toBeEnabled());
		fireEvent.click(button("Sell AAPL"));
		fireEvent.click(button("Custom"));
		fireEvent.change(amountBox(), { target: { value: "927" } });
		expect(screen.getByText("That's more than the position is worth.")).toBeInTheDocument();
		expect(confirm("sell")).toBeDisabled();
		fireEvent.change(amountBox(), { target: { value: "40" } });
		fireEvent.click(confirm("sell"));

		await waitFor(() => expect(mocks.api.placeLeagueOrder).toHaveBeenCalledTimes(2));
		expect(mocks.api.placeLeagueOrder.mock.calls.map(([order]) => order)).toEqual([
			{ clientOrderId: "order-1", side: "sell", symbol: "AAPL", portion: 0.5 },
			{ clientOrderId: "order-2", side: "sell", symbol: "AAPL", amount: 40 },
		]);
	});

	it("keeps the confirm gated until the amount is one the server takes", async () => {
		await renderLineup();
		fireEvent.click(button("Buy NVDA"));
		expect(confirm("buy")).toBeDisabled();

		fireEvent.change(amountBox(), { target: { value: "0.5" } });
		expect(screen.getByText("The smallest practice buy is $1.")).toBeInTheDocument();
		expect(confirm("buy")).toBeDisabled();

		fireEvent.change(amountBox(), { target: { value: "7000" } });
		expect(screen.getByText("Not enough practice cash for that trade.")).toBeInTheDocument();
		expect(amountBox()).toHaveAttribute("aria-invalid", "true");

		fireEvent.change(amountBox(), { target: { value: "12.345" } });
		expect(screen.getByText("Enter a dollar amount, like 25 or 25.50.")).toBeInTheDocument();

		fireEvent.change(amountBox(), { target: { value: "6000" } });
		expect(confirm("buy")).toBeEnabled();
		expect(amountBox()).not.toHaveAttribute("aria-invalid");

		fireEvent.click(button("Cancel"));
		expect(screen.queryByLabelText("Amount in dollars")).toBeNull();
		expect(mocks.api.placeLeagueOrder).not.toHaveBeenCalled();
	});

	it("buys a stock from the Stak that isn't held yet", async () => {
		mocks.api.placeLeagueOrder.mockResolvedValue(orderResponse(
			{ side: "buy", symbol: "TSLA", amount: 100, price: 250 },
			position("TSLA", "Tesla", 0, 100),
			5900,
		));
		await renderLineup();
		// Held stocks are marked in the Stak; the others carry a Buy.
		expect(screen.getAllByText("In your lineup")).toHaveLength(2);
		expect(screen.getAllByRole("button", { name: "Buy NVDA" })).toHaveLength(1);

		fireEvent.click(button("Buy TSLA"));
		fireEvent.change(amountBox(), { target: { value: "100" } });
		fireEvent.click(confirm("buy"));

		await waitFor(() => expect(mocks.toast.success).toHaveBeenCalledWith("Order filled", {
			description: "Bought $100.00 of TSLA at $250.00.",
		}));
		expect(mocks.api.placeLeagueOrder).toHaveBeenCalledWith({ clientOrderId: "order-1", side: "buy", symbol: "TSLA", amount: 100 });
		expect(await screen.findByText("Positions (3)")).toBeInTheDocument();
		expect(within(positionsList()).getAllByRole("heading").map((h) => h.textContent)).toEqual(["Tesla", "NVIDIA", "Apple"]);
		expect(screen.getAllByText("In your lineup")).toHaveLength(3);
	});

	it("blocks orders while the market is closed (decision O3)", async () => {
		mocks.api.getLeagueMe.mockResolvedValue(meResponse({
			market: { session: "closed", tradable: false, nextOpen: "2026-11-17T14:30:00.000Z" },
		}));
		await renderLineup();

		expect(screen.getByText("The market is closed. Orders open at 9:30 ET.")).toBeInTheDocument();
		for (const name of ["Buy NVDA", "Sell NVDA", "Buy AAPL", "Sell AAPL", "Buy TSLA", "Buy AMD"]) {
			expect(button(name)).toBeDisabled();
		}
		expect(mocks.api.placeLeagueOrder).not.toHaveBeenCalled();
	});

	it("shows a refused order in the failed state, reads the account again, and sends the next confirm as a new order", async () => {
		mocks.api.placeLeagueOrder.mockRejectedValueOnce({ status: 409, code: "market_closed" });
		await renderLineup();

		fireEvent.click(button("Buy NVDA"));
		fireEvent.change(amountBox(), { target: { value: "25" } });
		fireEvent.click(confirm("buy"));

		await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith("Couldn't place that trade", {
			description: "The market is closed. Orders open at 9:30 ET.",
		}));
		await waitFor(() => expect(mocks.api.getLeagueMe).toHaveBeenCalledTimes(2));
		expect(mocks.toast.success).not.toHaveBeenCalled();

		mocks.api.placeLeagueOrder.mockResolvedValue(orderResponse(
			{ id: "order-2", side: "buy", symbol: "NVDA", amount: 25, price: 122.1 },
			position("NVDA", "NVIDIA", 12.5, 2271.91),
			5975,
		));
		await waitFor(() => expect(confirm("buy")).toBeEnabled());
		fireEvent.click(confirm("buy"));
		await waitFor(() => expect(mocks.toast.success).toHaveBeenCalled());
		expect(mocks.api.placeLeagueOrder.mock.calls.map(([order]) => order.clientOrderId)).toEqual(["order-1", "order-2"]);
	});

	it("resends a lost order with the same key so the server replays it", async () => {
		mocks.api.placeLeagueOrder
			.mockRejectedValueOnce(new TypeError("Failed to fetch"))
			.mockResolvedValue(orderResponse(
				{ side: "buy", symbol: "NVDA", amount: 25, price: 122.1 },
				position("NVDA", "NVIDIA", 12.5, 2271.91),
				5975,
			));
		await renderLineup();

		fireEvent.click(button("Buy NVDA"));
		fireEvent.change(amountBox(), { target: { value: "25" } });
		fireEvent.click(confirm("buy"));
		await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith("Couldn't place that trade", {
			description: "Couldn't reach STAK. Check your connection.",
		}));

		await waitFor(() => expect(confirm("buy")).toBeEnabled());
		fireEvent.click(confirm("buy"));
		await waitFor(() => expect(mocks.toast.success).toHaveBeenCalled());
		expect(mocks.api.placeLeagueOrder.mock.calls.map(([order]) => order.clientOrderId)).toEqual(["order-1", "order-1"]);
		// No answer came back, so nothing was read again.
		expect(mocks.api.getLeagueMe).toHaveBeenCalledTimes(1);
	});

	it("keeps the key after a server error that is not a refusal, since that order may have filled", async () => {
		mocks.api.placeLeagueOrder
			.mockRejectedValueOnce({ status: 500, code: "internal" })
			.mockResolvedValue(orderResponse(
				{ side: "buy", symbol: "NVDA", amount: 25, price: 122.1 },
				position("NVDA", "NVIDIA", 12.5, 2271.91),
				5975,
			));
		await renderLineup();

		fireEvent.click(button("Buy NVDA"));
		fireEvent.change(amountBox(), { target: { value: "25" } });
		fireEvent.click(confirm("buy"));
		await waitFor(() => expect(mocks.toast.error).toHaveBeenCalledWith("Couldn't place that trade", {
			description: "Something went wrong on our side. Try again.",
		}));
		// The server did answer, so the account is read again: a fill that went through shows up.
		await waitFor(() => expect(mocks.api.getLeagueMe).toHaveBeenCalledTimes(2));

		await waitFor(() => expect(confirm("buy")).toBeEnabled());
		fireEvent.click(confirm("buy"));
		await waitFor(() => expect(mocks.toast.success).toHaveBeenCalled());
		// The same key: the server replays the first order if it filled, and fills it now if it did not.
		expect(mocks.api.placeLeagueOrder.mock.calls.map(([order]) => order.clientOrderId)).toEqual(["order-1", "order-1"]);
	});

	it("shows the empty lineup before the first practice trade", async () => {
		mocks.api.getLeagueMe.mockResolvedValue(meResponse({ joined: false, positions: [] }));
		await renderPage("league_.lineup");

		expect(await screen.findByText("You don't hold any stocks yet.")).toBeInTheDocument();
		expect(screen.getByText("Positions (0)")).toBeInTheDocument();
		expect(button("Buy NVDA")).toBeEnabled();
	});

	it("says what went wrong when the account cannot load, and offers no order", async () => {
		mocks.api.getLeagueMe.mockRejectedValue({ status: 403, code: "email_not_verified" });
		await renderPage("league_.lineup");

		expect(await screen.findByText("Verify your email to join the League.")).toBeInTheDocument();
		for (const name of ["Buy NVDA", "Buy TSLA"]) expect(button(name)).toBeDisabled();
	});
});
