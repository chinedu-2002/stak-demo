import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState, useMemo, useRef } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import type { BrandSummary } from "@stak/shared";
import { useBrandsList } from "@/hooks/useBrandsList";
import { leagueKeys, useLeagueMe } from "@/hooks/useLeague";
import { newClientOrderId, placeLeagueOrder } from "@/lib/api";
import type { LeagueMeResponse, LeagueOrderRequest } from "@/lib/api";
import {
	MARKET_CLOSED_MESSAGE,
	applyOrderToMe,
	buyAmountProblem,
	formatCash,
	formatShares,
	leagueErrorMessage,
	orderWasRefused,
	parseDollarAmount,
	returnFixed2,
	sellAmountProblem,
	tickerKey,
} from "@/data/league";
import { ArrowLeft, Check } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useAccount } from "@/context/AccountContext";
import { useAuth } from "@/context/AuthContext";

export const Route = createFileRoute("/league_/lineup")({
	component: LineupBuilderPage,
});

/** One order being written: a buy or a sell of one stock. A ticket keeps one idempotency key. */
interface Ticket {
	side: "buy" | "sell";
	symbol: string;
}

/** How much of a position a sell takes: the apps' All / Half / Custom dollars. */
type SellPart = "all" | "half" | "amount";

const SELL_PARTS: { value: SellPart; label: string }[] = [
	{ value: "all", label: "All" },
	{ value: "half", label: "Half" },
	{ value: "amount", label: "Custom" },
];

/** The page's gradient action (the colours of the old Lock Lineup button). */
const ACTION_CLASS =
	"bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-600 hover:to-orange-600 text-foreground";

function LineupBuilderPage() {
	const navigate = useNavigate();
	const queryClient = useQueryClient();
	const { user } = useAuth();
	const { account } = useAccount();
	const { data: allBrands } = useBrandsList();
	// The lineup is the practice portfolio on the STAK server -- the account the
	// apps' Simulate ranks. Each Buy and Sell is one practice order the server
	// fills at the live price; there is no weekly lock.
	const { data: me, isLoading: meLoading, isError: meFailed, error: meError } = useLeagueMe();
	const meKey = leagueKeys.me(user?.uid ?? null);
	const [ticket, setTicket] = useState<Ticket | null>(null);
	const [amountText, setAmountText] = useState("");
	const [sellPart, setSellPart] = useState<SellPart>("all");
	const [placing, setPlacing] = useState(false);
	// The open ticket's idempotency key, kept until the order fills or the server
	// refuses it, so that confirming again after a lost or broken answer replays
	// that order on the server instead of filling it twice.
	const ticketOrderId = useRef<string | null>(null);

	const swipedBrands = useMemo<BrandSummary[]>(() => {
		const brandMap = new Map((allBrands ?? []).map((b) => [b.id, b]));
		return (account?.stakBrandIds ?? [])
			.map((id) => brandMap.get(id))
			.filter(Boolean) as BrandSummary[];
	}, [account?.stakBrandIds, allBrands]);

	const positions = me?.positions ?? [];
	const heldTickers = new Set(positions.map((position) => tickerKey({ ticker: position.symbol })));
	const cash = me?.account.cash ?? 0;
	// Orders fill in the regular US session only: while the market is closed they are blocked (decision O3).
	const marketClosed = !!me && !me.market.tradable;
	const canTrade = !!me && !marketClosed && !placing;

	const ticketPosition = ticket ? (positions.find((position) => position.symbol === ticket.symbol) ?? null) : null;
	const amount = parseDollarAmount(amountText);
	const amountProblem = !ticket
		? null
		: ticket.side === "buy"
			? buyAmountProblem(amount, cash)
			: sellPart === "amount"
				? sellAmountProblem(amount, ticketPosition?.value ?? 0)
				: null;
	const ready = canTrade && !!ticket && amountProblem === null && (ticket.side === "buy" || !!ticketPosition);

	const openTicket = (side: Ticket["side"], symbol: string) => {
		ticketOrderId.current = null;
		setAmountText("");
		setSellPart("all");
		setTicket({ side, symbol });
	};

	const closeTicket = () => {
		ticketOrderId.current = null;
		setTicket(null);
	};

	/** Sends the open ticket as one practice order; never retried on a refusal. */
	const confirmTicket = async () => {
		if (!ticket || !ready) return;
		const clientOrderId = ticketOrderId.current ?? newClientOrderId();
		ticketOrderId.current = clientOrderId;
		const order: LeagueOrderRequest =
			ticket.side === "buy"
				? { clientOrderId, side: "buy", symbol: ticket.symbol, amount: amount ?? 0 }
				: sellPart === "amount"
					? { clientOrderId, side: "sell", symbol: ticket.symbol, amount: amount ?? 0 }
					: { clientOrderId, side: "sell", symbol: ticket.symbol, portion: sellPart === "all" ? 1 : 0.5 };
		setPlacing(true);
		try {
			const filled = await placeLeagueOrder(order);
			ticketOrderId.current = null;
			// The answer carries the account and the position after the fill: no extra GET.
			queryClient.setQueryData<LeagueMeResponse>(meKey, (old) => applyOrderToMe(old, filled));
			queryClient.invalidateQueries({ queryKey: leagueKeys.boards });
			const { trade } = filled;
			const what = `${formatCash(trade.amount)} of ${trade.symbol} at ${formatCash(trade.price)}`;
			if (trade.side === "buy") {
				toast.success("Order filled", { description: `Bought ${what}.` });
			} else {
				toast.success(trade.closedPosition ? "Position closed" : "Position reduced", {
					description: `Sold ${what}.`,
				});
			}
			setTicket(null);
		} catch (error) {
			// Refused: nothing was written, so the next confirm is a new order. No
			// answer, or a server error that is not a refusal (a 500, a gateway's
			// 502/504): the order may have filled, so keep the key and confirming
			// again cannot fill twice. Whenever the server answered, the account is
			// read again.
			if (orderWasRefused(error)) ticketOrderId.current = null;
			if (typeof (error as { status?: unknown } | null)?.status === "number") {
				queryClient.invalidateQueries({ queryKey: meKey });
			}
			toast.error("Couldn't place that trade", { description: leagueErrorMessage(error) });
		} finally {
			setPlacing(false);
		}
	};

	const ticketPanel = (note: string) =>
		ticket && (
			<TicketPanel
				ticket={ticket}
				amountText={amountText}
				onAmountText={setAmountText}
				sellPart={sellPart}
				onSellPart={setSellPart}
				note={note}
				problem={amountProblem}
				ready={ready}
				placing={placing}
				onConfirm={confirmTicket}
				onCancel={closeTicket}
			/>
		);

	return (
		<div className="min-h-full bg-background text-foreground">
			<div className="app-page py-8 sm:py-12">
				<button
					onClick={() => navigate({ to: "/league" })}
					className="inline-flex items-center gap-2 text-gray-400 dark:dark:text-zinc-400 text-zinc-600 hover:text-gray-900 dark:hover:text-foreground transition-colors mb-8"
				>
					<ArrowLeft className="w-5 h-5" />
					<span>Back to League</span>
				</button>

				<header className="mb-8">
					<h1 className="text-4xl font-bold bg-gradient-to-r from-yellow-400 to-orange-500 bg-clip-text text-transparent mb-2">
						Your Lineup
					</h1>
					<p className="text-gray-500 dark:dark:text-zinc-400 text-zinc-600">
						Trade with practice cash at live prices to climb the board
					</p>
					{/* Debug indicator for MyStak state */}
					{swipedBrands === null && (
						<div className="mt-4 p-4 bg-red-500/20 border border-red-500/50 rounded-lg text-red-400 text-sm">
							⚠️ Error: MyStak failed to load. Check console for details.
						</div>
					)}
					{marketClosed && (
						<p role="status" className="mt-4 p-4 bg-yellow-500/10 border border-yellow-500/30 rounded-lg text-yellow-600 dark:text-yellow-400 text-sm">
							{MARKET_CLOSED_MESSAGE}
						</p>
					)}
				</header>

				<div className="space-y-8">
					{/* Your positions: a plain list, Buy and Sell on each row */}
					<div className="bg-white dark:bg-surface-1/50 border border-gray-200 dark:dark:border-slate-700/50 border-slate-200 rounded-xl p-4 sm:p-6">
						<div className="flex flex-wrap items-center justify-between gap-3 mb-6">
							<h2 className="text-xl font-bold text-foreground">
								Positions{me ? ` (${positions.length})` : ""}
							</h2>
							{me && (
								<span className="text-sm text-gray-500 dark:text-zinc-400">Practice cash {formatCash(cash)}</span>
							)}
						</div>

						{meLoading ? (
							<div role="status" aria-label="Loading your positions" className="space-y-3">
								{[...Array(2)].map((_, i) => (
									<div key={i} className="p-4 rounded-lg border border-gray-200 dark:border-slate-700/50">
										<div className="flex items-center gap-3">
											<div className="w-10 h-10 shrink-0 rounded-lg dark:bg-slate-700/50 bg-slate-200/70 animate-pulse" />
											<div className="flex-1 space-y-2">
												<div className="h-4 w-24 rounded dark:bg-slate-700/50 bg-slate-200/70 animate-pulse" />
												<div className="h-3 w-16 rounded dark:bg-slate-700/50 bg-slate-200/70 animate-pulse" />
											</div>
										</div>
									</div>
								))}
							</div>
						) : !me ? (
							<div className="text-center py-8 text-gray-400 dark:text-zinc-500">
								<p>{meFailed ? leagueErrorMessage(meError) : "Your positions aren't available yet."}</p>
							</div>
						) : positions.length === 0 ? (
							<div className="text-center py-8">
								<p className="text-gray-500 dark:dark:text-zinc-400 text-zinc-600 mb-2">You don't hold any stocks yet.</p>
								<p className="text-gray-400 dark:text-zinc-500 text-sm">Buy one from your Stak below to get on the board.</p>
							</div>
						) : (
							<ul aria-label="Your positions" className="space-y-3">
								{positions.map((position) => {
									const gain = returnFixed2(position.gainPct);
									const isPositive = Number.parseFloat(gain) >= 0;
									return (
										<li key={position.symbol} className="rounded-lg border border-yellow-500/40 bg-yellow-500/5 p-3 sm:p-4">
											<div className="flex flex-wrap items-center gap-3">
												<div className="w-10 h-10 shrink-0 rounded-lg bg-gradient-to-br from-yellow-500/20 to-orange-500/20 flex items-center justify-center text-lg font-bold">
													{position.symbol.charAt(0)}
												</div>
												<div className="min-w-0 flex-1 break-words text-left">
													<h3 className="font-bold text-gray-900 dark:text-foreground text-sm">{position.name}</h3>
													<p className="text-xs text-gray-400 dark:text-zinc-500">
														<span className="font-mono uppercase">{position.symbol}</span>
														{` · ${formatShares(position.shares)} ${position.shares === 1 ? "share" : "shares"}`}
													</p>
												</div>
												<div className="shrink-0 text-right">
													<p className="text-sm font-bold text-foreground">{formatCash(position.value)}</p>
													<p className={`text-xs font-semibold ${isPositive ? "text-green-400" : "text-red-400"}`}>
														{isPositive ? "+" : ""}
														{gain}%
													</p>
												</div>
												<div className="flex shrink-0 gap-2">
													<Button
														size="sm"
														aria-label={`Buy ${position.symbol}`}
														disabled={!canTrade}
														onClick={() => openTicket("buy", position.symbol)}
														className={ACTION_CLASS}
													>
														Buy
													</Button>
													<Button
														size="sm"
														variant="outline"
														aria-label={`Sell ${position.symbol}`}
														disabled={!canTrade}
														onClick={() => openTicket("sell", position.symbol)}
													>
														Sell
													</Button>
												</div>
											</div>
											{ticket?.symbol === position.symbol &&
												ticketPanel(
													ticket.side === "buy"
														? `Practice cash ${formatCash(cash)}`
														: `Position value ${formatCash(position.value)}`,
												)}
										</li>
									);
								})}
							</ul>
						)}
					</div>

					{/* Choose from Your Stak: buy a stock you don't hold yet */}
					<div>
						<div className="mb-4">
							<h2 className="text-[22px] font-extrabold text-foreground mb-2">
								Choose from Your Stak
							</h2>
							<p className="text-sm text-gray-400 dark:text-zinc-500">
								These are stocks you've saved from swiping.
							</p>
						</div>

						{allBrands === undefined ? (
							/* Loading skeleton -- distinct from the "no stocks saved" empty state
							   below, since the catalog hasn't resolved yet at this point */
							<div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
								{[...Array(2)].map((_, i) => (
									<div key={i} className="rounded-xl border-2 border-gray-200 dark:dark:border-slate-700/50 border-slate-200 bg-white dark:bg-surface-1/50 p-6">
										<div className="flex items-start gap-4">
											<div className="h-12 w-12 shrink-0 rounded-xl dark:bg-slate-700/50 bg-slate-200/70 animate-pulse" />
											<div className="flex-1 space-y-2">
												<div className="h-4 w-24 rounded dark:bg-slate-700/50 bg-slate-200/70 animate-pulse" />
												<div className="h-3 w-16 rounded dark:bg-slate-700/50 bg-slate-200/70 animate-pulse" />
											</div>
										</div>
									</div>
								))}
							</div>
						) : swipedBrands.length === 0 ? (
							<div className="bg-white dark:bg-surface-1/50 border border-gray-200 dark:dark:border-slate-700/50 border-slate-200 rounded-xl px-4 py-8 sm:p-12 text-center">
								<p className="text-gray-500 dark:dark:text-zinc-400 text-zinc-600 mb-2">
									You haven't saved any stocks yet.
								</p>
								<p className="text-gray-400 dark:text-zinc-500 text-sm">
									Go to Discover to find some vibes.
								</p>
							</div>
						) : (
							<div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4">
								{swipedBrands.map((brand) => {
									const symbol = tickerKey(brand);
									const isHeld = heldTickers.has(symbol);
									const buying = !isHeld && ticket?.side === "buy" && ticket.symbol === symbol;
									return (
										<div
											key={brand.id}
											className={`min-w-0 break-words text-left p-4 sm:p-6 rounded-xl border-2 transition-all ${
												isHeld
													? "border-yellow-500/50 bg-yellow-500/5 opacity-60"
												: "border-gray-200 dark:dark:border-slate-700/50 border-slate-200 bg-white dark:bg-surface-1/50 hover:border-cyan-500/50 hover:bg-gray-50 dark:hover:bg-surface-2/80"
											}`}
										>
											<div className="flex items-start gap-4 mb-3">
												<div className="w-12 h-12 rounded-xl bg-gradient-to-br from-cyan-500/20 to-pink-500/20 flex items-center justify-center text-xl font-bold shrink-0">
													{brand.ticker.charAt(0)}
												</div>
												<div className="flex-1 min-w-0">
												<h3 className="font-bold text-gray-900 dark:text-foreground text-lg mb-1">
													{brand.name}
												</h3>
												<span className="text-xs font-mono text-gray-400 dark:text-zinc-500 uppercase tracking-wider">
														{brand.ticker}
													</span>
												</div>
												{isHeld && (
													<>
														<Check aria-hidden="true" className="w-6 h-6 text-yellow-500 shrink-0" />
														<span className="sr-only">In your lineup</span>
													</>
												)}
											</div>
											<p className="text-sm text-gray-500 dark:dark:text-zinc-400 text-zinc-600 italic line-clamp-2">
												{brand.bio}
											</p>
											{!isHeld && !buying && (
												<Button
													size="sm"
													aria-label={`Buy ${symbol}`}
													disabled={!canTrade}
													onClick={() => openTicket("buy", symbol)}
													className={`mt-4 ${ACTION_CLASS}`}
												>
													Buy
												</Button>
											)}
											{buying && ticketPanel(`Practice cash ${formatCash(cash)}`)}
										</div>
									)
								})}
							</div>
						)}
					</div>
				</div>
			</div>
		</div>
	)
}

interface TicketPanelProps {
	ticket: Ticket;
	amountText: string;
	onAmountText: (text: string) => void;
	sellPart: SellPart;
	onSellPart: (part: SellPart) => void;
	/** "Practice cash $6,000.00" / "Position value $2,246.91" */
	note: string;
	problem: string | null;
	ready: boolean;
	placing: boolean;
	onConfirm: () => void;
	onCancel: () => void;
}

/** The order form under a row: dollars for a buy; All, Half or Custom dollars for a sell. */
function TicketPanel({
	ticket,
	amountText,
	onAmountText,
	sellPart,
	onSellPart,
	note,
	problem,
	ready,
	placing,
	onConfirm,
	onCancel,
}: TicketPanelProps) {
	const askAmount = ticket.side === "buy" || sellPart === "amount";
	const inputId = `league-${ticket.side}-${ticket.symbol}-amount`;
	const problemId = `${inputId}-problem`;
	// The confirm stays gated while the amount is wrong; the reason shows once something is typed.
	const showProblem = askAmount && amountText.trim() !== "" && problem !== null;
	const verb = ticket.side === "buy" ? "Buy" : "Sell";
	return (
		<form
			aria-label={`${verb} ${ticket.symbol}`}
			className="mt-3 space-y-3 border-t border-yellow-500/20 pt-3 text-left"
			onSubmit={(event) => {
				event.preventDefault();
				onConfirm();
			}}
		>
			{ticket.side === "sell" && (
				<div role="group" aria-label="How much to sell" className="flex flex-wrap gap-2">
					{SELL_PARTS.map((part) => (
						<button
							key={part.value}
							type="button"
							aria-pressed={sellPart === part.value}
							onClick={() => onSellPart(part.value)}
							className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors ${
								sellPart === part.value
									? "bg-yellow-500/15 border-yellow-400/40 text-yellow-600 dark:text-yellow-400"
									: "border-gray-200 dark:border-slate-700/50 text-gray-500 dark:text-zinc-400 hover:text-foreground"
							}`}
						>
							{part.label}
						</button>
					))}
				</div>
			)}
			{askAmount && (
				<div>
					<label htmlFor={inputId} className="text-xs text-gray-400 dark:text-zinc-500">
						Amount in dollars
					</label>
					<div className="mt-1 flex items-center gap-2">
						<span aria-hidden="true" className="text-sm text-gray-500 dark:text-zinc-400">$</span>
						<Input
							id={inputId}
							inputMode="decimal"
							autoComplete="off"
							placeholder="25.00"
							value={amountText}
							onChange={(event) => onAmountText(event.target.value)}
							aria-invalid={showProblem || undefined}
							aria-describedby={showProblem ? problemId : undefined}
							className="sm:w-40"
						/>
					</div>
				</div>
			)}
			<p className="text-xs text-gray-400 dark:text-zinc-500">{note}</p>
			{showProblem && (
				<p id={problemId} className="text-xs text-red-400">
					{problem}
				</p>
			)}
			<div className="flex flex-wrap gap-2">
				<Button type="submit" size="sm" disabled={!ready} className={ACTION_CLASS}>
					{placing ? "Placing…" : `Confirm ${ticket.side}`}
				</Button>
				<Button type="button" size="sm" variant="ghost" onClick={onCancel} disabled={placing}>
					Cancel
				</Button>
			</div>
		</form>
	);
}
