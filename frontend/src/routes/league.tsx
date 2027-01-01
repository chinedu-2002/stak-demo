import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import { Trophy, Swords, Medal, Crown } from "lucide-react";
import { LeagueBoard } from "@/components/LeagueBoard";
import { useLeagueBoard } from "@/hooks/useLeague";
import type { LeaguePeriod } from "@/lib/api";

export const Route = createFileRoute("/league")({
	component: LeaguePage,
});

/** The board's two periods, named as the apps' chips name them. */
const PERIODS: { value: LeaguePeriod; label: string }[] = [
	{ value: "week", label: "This week" },
	{ value: "allTime", label: "All time" },
];

/** The League's own pages (each one has "Back to League"). */
const LEAGUE_PAGES = [
	{ to: "/league/lineup", icon: "📋", label: "Your Lineup", desc: "Buy and sell at live prices" },
	{ to: "/league/performance", icon: "📊", label: "This Week's Performance", desc: "How your picks are doing" },
	{ to: "/league/results", icon: "🏆", label: "This Week's Results", desc: "You vs the S&P 500" },
] as const;

function LeaguePage() {
	const navigate = useNavigate();
	// The competition lives here: the live ranking the apps' Simulate shows (one
	// board for the website and both apps), refreshed every 60 s while open.
	const [period, setPeriod] = useState<LeaguePeriod>("week");
	const { data: board, isLoading, error } = useLeagueBoard(period);

	return (
		<div className="min-h-full bg-background text-foreground flex flex-col items-center justify-center px-4 sm:px-6 py-8 sm:py-12 relative overflow-hidden">

			{/* Background glow */}
			<div className="absolute inset-0 pointer-events-none">
				<div className="absolute top-1/4 left-1/2 -translate-x-1/2 w-72 h-72 rounded-full bg-yellow-400/10 blur-3xl" />
				<div className="absolute bottom-1/3 left-1/2 -translate-x-1/2 w-48 h-48 rounded-full bg-amber-500/10 blur-2xl" />
			</div>

			{/* Floating icons */}
			<div className="absolute inset-0 pointer-events-none select-none" aria-hidden>
				<Medal   className="absolute top-[12%] left-[8%]  w-6 h-6 text-yellow-400/20 rotate-[-12deg]" />
				<Crown   className="absolute top-[10%] right-[10%] w-7 h-7 text-amber-400/20 rotate-[10deg]" />
				<Swords  className="absolute top-[22%] left-[18%] w-5 h-5 text-yellow-300/15 rotate-[8deg]" />
				<Trophy  className="absolute top-[18%] right-[22%] w-6 h-6 text-yellow-400/20 rotate-[-6deg]" />
				<Medal   className="absolute bottom-[28%] right-[8%]  w-5 h-5 text-amber-400/15 rotate-[14deg]" />
				<Crown   className="absolute bottom-[32%] left-[6%]  w-6 h-6 text-yellow-300/15 rotate-[-8deg]" />
			</div>

			{/* Main content */}
			<div className="relative w-full text-center max-w-sm sm:max-w-xl lg:max-w-3xl">
				{/* Trophy icon */}
				<div className="relative mx-auto w-24 h-24 mb-6">
					<div className="absolute inset-0 rounded-3xl bg-gradient-to-br from-yellow-400/30 to-amber-500/20 blur-xl" />
					<div className="relative w-24 h-24 rounded-3xl bg-gradient-to-br from-yellow-500/20 to-amber-600/15 border border-yellow-400/25 flex items-center justify-center shadow-2xl">
						<Trophy className="w-12 h-12 text-yellow-400" />
					</div>
				</div>

				{/* Badge */}
				<span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-yellow-500/10 border border-yellow-400/30 text-yellow-500 dark:text-yellow-400 text-xs font-bold tracking-wider uppercase mb-4">
					<span aria-hidden="true" className="w-1.5 h-1.5 rounded-full bg-current" />
					Live
				</span>

				<h1 className="text-4xl font-extrabold tracking-tight mb-3">
					<span className="bg-gradient-to-b from-yellow-300 to-amber-500 bg-clip-text text-transparent">
						League
					</span>
				</h1>

				<p className="text-zinc-500 dark:dark:text-zinc-400 text-zinc-600 text-sm leading-relaxed mb-8">
					Compete with other investors, climb the leaderboard, and prove your Stak is the best in the game.
				</p>

				{/* The live board: This week (the trailing 7 days) and All time, names, photos and your own row */}
				<section className="mb-3 rounded-xl bg-white/60 dark:bg-surface-1/60 backdrop-blur border border-zinc-200/60 dark:border-yellow-400/10 p-4 sm:p-6 text-left">
					<LeagueBoard
						board={board}
						period={period}
						isLoading={isLoading}
						error={error}
						controls={
							<div className="flex flex-wrap gap-2 mb-4">
								{PERIODS.map((p) => (
									<button
										key={p.value}
										type="button"
										aria-pressed={period === p.value}
										onClick={() => setPeriod(p.value)}
										className={`px-3 py-1.5 rounded-full border text-xs font-semibold transition-colors ${
											period === p.value
												? "bg-yellow-500/15 border-yellow-400/40 text-yellow-600 dark:text-yellow-400"
												: "border-zinc-200/60 dark:border-slate-700/50 text-zinc-500 dark:text-zinc-400 hover:text-foreground"
										}`}
									>
										{p.label}
									</button>
								))}
							</div>
						}
					/>
				</section>

				{/* The League's pages */}
				<div className="grid gap-3 text-left lg:grid-cols-3">
					{LEAGUE_PAGES.map((f) => (
						<button
							key={f.label}
							type="button"
							onClick={() => navigate({ to: f.to })}
							className="flex items-center gap-3 px-4 py-3 rounded-xl bg-white/60 dark:bg-surface-1/60 backdrop-blur border border-zinc-200/60 dark:border-yellow-400/10 text-left hover:border-yellow-400/40 transition-colors"
						>
							<span aria-hidden="true" className="text-xl shrink-0">{f.icon}</span>
							<div className="min-w-0 break-words">
								<p className="text-sm font-semibold">{f.label}</p>
								<p className="text-[11px] text-zinc-500 dark:dark:text-zinc-400 text-zinc-600">{f.desc}</p>
							</div>
						</button>
					))}
				</div>
			</div>
		</div>
	);
}
