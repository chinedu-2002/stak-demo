import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { formatCash, leagueErrorMessage, returnFixed2 } from "@/data/league";
import { useLeagueMe } from "@/hooks/useLeague";
import { ArrowLeft, TrendingUp, TrendingDown } from "lucide-react";

export const Route = createFileRoute("/league_/performance")({
	component: PerformancePage,
});

function PerformancePage() {
	const navigate = useNavigate();
	// The lineup is the practice portfolio held on the STAK server -- the same
	// account the apps' Simulate ranks. Each position shows its return since it
	// was bought, valued at the live price (never a made-up one).
	const { data: me, isLoading, isError, error } = useLeagueMe();

	const starters = me?.positions ?? [];
	const weekReturn = me ? returnFixed2(me.account.week.pct) : null;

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
					<h1 className="text-3xl sm:text-4xl font-bold bg-gradient-to-r from-yellow-400 to-orange-500 bg-clip-text text-transparent mb-2">
						This Week's Performance
					</h1>
					<p className="text-gray-500 dark:dark:text-zinc-400 text-zinc-600">
						Track how your picks are doing vs the market
					</p>
				</header>

				<div className="space-y-6">
					<div className="bg-white dark:bg-surface-1/50 border border-gray-200 dark:dark:border-slate-700/50 border-slate-200 rounded-xl p-4 sm:p-6">
						<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 mb-6">
							<h2 className="text-xl font-bold text-foreground">Your Lineup</h2>
							{me?.joined && weekReturn !== null && (
								<p className="text-sm text-gray-500 dark:text-zinc-400">
									{formatCash(me.account.value)} · Cash {formatCash(me.account.cash)} ·{" "}
									<span className={Number.parseFloat(weekReturn) >= 0 ? "text-green-400" : "text-red-400"}>
										{Number.parseFloat(weekReturn) >= 0 ? "+" : ""}
										{weekReturn}% this week
									</span>
								</p>
							)}
						</div>

						{isLoading ? (
							<div role="status" aria-label="Loading your lineup" className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
								{[...Array(2)].map((_, i) => (
									<div key={i} className="p-4 rounded-lg border border-gray-200 dark:border-slate-700/50">
										<div className="flex items-center gap-3">
											<div className="w-12 h-12 shrink-0 rounded-lg dark:bg-slate-700/50 bg-slate-200/70 animate-pulse" />
											<div className="flex-1 space-y-2">
												<div className="h-4 w-24 rounded dark:bg-slate-700/50 bg-slate-200/70 animate-pulse" />
												<div className="h-3 w-16 rounded dark:bg-slate-700/50 bg-slate-200/70 animate-pulse" />
											</div>
										</div>
									</div>
								))}
							</div>
						) : isError ? (
							<div className="text-center py-12 text-gray-400 dark:text-zinc-500">
								<p>{leagueErrorMessage(error)}</p>
							</div>
						) : starters.length === 0 ? (
							<div className="text-center py-12 text-gray-400 dark:text-zinc-500">
								<p>No lineup set for this week</p>
							</div>
						) : (
							<div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
								{starters.map((position) => {
									const brand = { id: position.symbol, ticker: position.symbol, name: position.name };
									const performance = returnFixed2(position.gainPct);
									const isPositive = Number.parseFloat(performance) >= 0;

									return (
										<div
											key={brand.id}
											className={`p-4 rounded-lg border ${
												isPositive
													? "border-green-500/30 bg-green-500/5"
													: "border-red-500/30 bg-red-500/5"
											}`}
										>
											<div className="flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
												<div className="flex min-w-0 items-center gap-3">
													<div className="w-12 h-12 shrink-0 rounded-lg bg-gradient-to-br from-yellow-500/20 to-orange-500/20 flex items-center justify-center text-lg font-bold">
														{brand.ticker.charAt(0)}
													</div>
													<div className="min-w-0 break-words">
													<h3 className="font-bold text-foreground">
														{brand.name}
													</h3>
													<span className="text-xs font-mono text-gray-400 dark:text-zinc-500 uppercase">
															{brand.ticker}
														</span>
													</div>
												</div>
												<div className="flex shrink-0 items-center gap-2">
													{isPositive ? (
														<TrendingUp className="w-5 h-5 text-green-400" />
													) : (
														<TrendingDown className="w-5 h-5 text-red-400" />
													)}
													<span
														className={`text-xl font-bold ${
															isPositive ? "text-green-400" : "text-red-400"
														}`}
													>
														{isPositive ? "+" : ""}
														{performance}%
													</span>
												</div>
											</div>
										</div>
									)
								})}
							</div>
						)}
					</div>

					<div className="bg-white dark:bg-surface-1/50 border border-gray-200 dark:dark:border-slate-700/50 border-slate-200 rounded-xl p-6">
						<p className="text-center text-gray-400 dark:text-zinc-500 text-sm italic">
							Ranks update every 15 minutes while the market is open.
						</p>
					</div>
				</div>
			</div>
		</div>
	)
}
