import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
	getWinMessage,
	getLossMessage,
	getWeekKey,
	getUnrankedMessage,
	leagueErrorMessage,
	returnFixed2,
	weekResult,
} from "@/data/league";
import { useLeagueBoard, useLeagueMe } from "@/hooks/useLeague";
import { LeagueBoard } from "@/components/LeagueBoard";
import { ArrowLeft, Trophy, Target } from "lucide-react";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/league_/results")({
	component: ResultsPage,
});

function ResultsPage() {
	const navigate = useNavigate();
	// This week's result comes from the live week board (the trailing 7 days):
	// the same ranking the apps' Simulate shows, refreshed every 60 s.
	const { data: board, isLoading, isError, error } = useLeagueBoard("week");
	const { data: me } = useLeagueMe();

	const weekKey = getWeekKey();
	// Your picks: the practice positions held on the server.
	const starters = (me?.positions ?? []).map((position) => ({ id: position.symbol, ticker: position.symbol }));

	const result = board ? weekResult(board) : null;
	const userReturn = returnFixed2(result?.userReturn ?? 0);
	// null while SPY's figure for the week is unknown: shown as "—", never guessed.
	const marketReturn = result?.marketReturn == null ? null : returnFixed2(result.marketReturn);
	const percentile = result?.percentile ?? null;
	const isWin = result?.isWin ?? false;

	// No XP or week streak here: those rewards were never granted (owner decision, 2026-11-16).
	const message = percentile === null
		? getUnrankedMessage()
		: isWin ? getWinMessage(percentile) : getLossMessage(percentile);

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

				{isLoading ? (
					<div role="status" aria-label="Loading this week's results" className="flex justify-center py-24">
						<div className="w-8 h-8 border-2 border-yellow-500 border-t-transparent rounded-full animate-spin" />
					</div>
				) : !board ? (
					<div className="bg-white dark:bg-surface-1/50 border border-gray-200 dark:dark:border-slate-700/50 border-slate-200 rounded-xl p-4 sm:p-8 max-w-3xl mx-auto text-center">
						<p className="text-gray-500 dark:dark:text-zinc-400 text-zinc-600">
							{isError ? leagueErrorMessage(error) : "This week's results aren't available yet."}
						</p>
					</div>
				) : (
				<div className="text-center space-y-8">
					<div>
						{isWin ? (
							<Trophy className="w-24 h-24 text-yellow-500 mx-auto mb-4" />
						) : (
							<Target className="w-24 h-24 text-gray-400 dark:text-zinc-500 mx-auto mb-4" />
						)}
						<h1
							className={`text-4xl sm:text-5xl font-bold mb-4 ${
								isWin ? "text-yellow-500" : "text-gray-400 dark:dark:text-zinc-400 text-zinc-600"
							}`}
						>
							{isWin ? "You Won!" : "Not This Week"}
						</h1>
							<p className="mx-auto max-w-3xl text-xl sm:text-2xl text-gray-600 dark:dark:text-zinc-300 text-zinc-700">{message}</p>
					</div>

						<div className="bg-white dark:bg-surface-1/50 border border-gray-200 dark:dark:border-slate-700/50 border-slate-200 rounded-xl p-4 sm:p-8 max-w-3xl mx-auto">
							<h2 className="text-xl font-bold text-foreground mb-6">
								Week {weekKey} Results
							</h2>

							<div className="grid grid-cols-1 sm:grid-cols-2 gap-6 sm:gap-8 mb-8">
								<div>
									<p className="text-gray-400 dark:text-zinc-500 text-sm mb-2">Your Return</p>
								<p
									className={`text-4xl font-bold ${
										Number.parseFloat(userReturn) >= 0
											? "text-green-400"
											: "text-red-400"
									}`}
								>
									{Number.parseFloat(userReturn) >= 0 ? "+" : ""}
									{userReturn}%
								</p>
							</div>
							<div>
									<p className="text-gray-400 dark:text-zinc-500 text-sm mb-2">Market (S&P 500)</p>
								<p
									className={`text-4xl font-bold ${
										marketReturn === null
											? "text-gray-400 dark:text-zinc-500"
											: Number.parseFloat(marketReturn) >= 0
											? "text-green-400"
											: "text-red-400"
									}`}
								>
									{marketReturn === null ? "—" : (
										<>
											{Number.parseFloat(marketReturn) >= 0 ? "+" : ""}
											{marketReturn}%
										</>
									)}
								</p>
							</div>
						</div>

							<div className="border-t border-gray-200 dark:dark:border-slate-700/50 border-slate-200 pt-6">
								<p className="text-gray-500 dark:dark:text-zinc-400 text-zinc-600 mb-4">Your picks:</p>
								<div className="flex flex-wrap gap-2 justify-center">
									{starters.map((brand) => (
										<div
											key={brand.id}
											className="px-3 py-1 bg-gray-100 dark:bg-surface-2 rounded-full text-sm"
									>
										{brand.ticker}
									</div>
								))}
							</div>
						</div>
					</div>

					<div className="bg-white dark:bg-surface-1/50 border border-gray-200 dark:dark:border-slate-700/50 border-slate-200 rounded-xl p-4 sm:p-8 max-w-3xl mx-auto text-left">
						<LeagueBoard board={board} />
					</div>

					<Button
						onClick={() => navigate({ to: "/league" })}
						className="w-full sm:w-auto max-w-full whitespace-normal bg-gradient-to-r from-yellow-500 to-orange-500 hover:from-yellow-600 hover:to-orange-600 text-foreground text-lg px-4 sm:px-8 py-6 h-auto"
					>
						Back to League Home
					</Button>
				</div>
				)}
			</div>
		</div>
	)
}
