import { useState } from "react";
import { col } from "@/app/FitCanvas";
import { rankFor, signedPct, usePortfolio, useShowcase } from "@/app/live";
import { cn } from "@/lib/utils";
import { leaderboard } from "./data";
import { InstantBack } from "./PickDetail";
import { BackHeader, FilterChip, PageTitle } from "./ui";

/**
 * Figma's auto-width text boxes are whole pixels wide (the rank "#4" is 20, "+6.5%" 38); Chrome's are fractional, so a
 * name after a rank, or a figure set against the right edge, drifted up to a pixel. This rounds the box up the same way.
 */
const WHOLE_PX = "w-[calc-size(max-content,round(up,size,1px))]";

/**
 * The frame's own boxes for the frame's own strings (2:941 … 2:969): the ranks, whose width sets where each name
 * starts, and the figures, which start at the row's right edge minus their box. Rounding Chrome's widths up still
 * left "+6.5%" and "+1.9%" a pixel right (Chrome sets them 36.8 and 33.8 wide, Figma's boxes are 38 and 35).
 */
const RANK_BOX = [16, 19, 19, 20, 19] as const;
const FIGURE_BOX = [37, 35, 38, 38, 34] as const;
const YOU_BOX = { rank: 28, figure: 35 } as const;

/** A figure with no source here (the My STAK cards use the same dash), in the row's muted colour. */
const NONE = "—";

/**
 * 2:920 "Desktop · Leaderboard": the five demo leaders and your own row. "This week" is the frame (Ranked by return ·
 * Trailing 7 days); "All time" ranks your all-time return, and the demo leaders, who only have weekly figures, show a
 * dash rather than a borrowed number.
 */
export function Leaderboard() {
	const [chip, setChip] = useState(0);
	const pf = usePortfolio();
	const d = leaderboard;
	const allTime = chip === 1;
	/** the untouched demo persona shows the frame's own row (#47 You +1.9%) on the week view (live/showcase.ts) */
	const showcase = useShowcase() && !allTime;
	const youPct = allTime ? pf.allTimePct : pf.todayPct;
	const rank = rankFor(youPct);
	// "Ranked by return · Trailing 7 days" names the period; the All time chip names its own
	const subtitle = allTime ? `${d.subtitle.split(" · ")[0]} · ${d.chips[1]}` : d.subtitle;
	return (
		<div className="sim-responsive flex flex-col items-start gap-[24px]" style={{ width: col(956), minHeight: 1004 }}>
			{/* phone 1:4526 "Back" → 1:4283 Simulate home, INSTANT */}
			<InstantBack to="/simulate">
				<BackHeader crumb={d.crumb} to="/simulate" />
			</InstantBack>
			<div className="flex w-full flex-col items-start gap-[28px]">
				<div className="flex w-[195px] flex-col items-start gap-[22px] max-lg:w-full">
					<PageTitle title={d.title} subtitle={subtitle} />
					{/* Figma clips the chip row (2:933); the clip lets the keyboard focus ring (2px + 2px offset) show */}
					<div className="flex items-start gap-[8px] overflow-clip [overflow-clip-margin:4px]">
						{d.chips.map((label, i) => (
							<FilterChip key={label} width={[85, 72][i]} active={chip === i} onClick={() => setChip(i)}>
								{label}
							</FilterChip>
						))}
					</div>
				</div>
				<section className="flex w-full flex-col items-start gap-[12px] overflow-clip rounded-[16px] bg-[#181f30] px-[20px] py-[12px]">
					{d.rows.map(([position, name, pct], i) => (
						<div key={position} className="sim-leader-row flex h-[44px] w-full items-center justify-between overflow-clip whitespace-nowrap">
							<div className="flex items-center gap-[14px] overflow-clip">
								<p className="font-sora text-[14px] font-semibold leading-[18px] text-[#819abb]" style={{ width: RANK_BOX[i] }}>
									{position}
								</p>
								<p className="font-geist text-[13px] font-medium leading-[17px] text-[#f2f6fc]">{name}</p>
							</div>
							{allTime ? (
								<p className={cn(WHOLE_PX, "font-geist text-[13px] font-medium leading-[17px] text-[#819abb]")}>{NONE}</p>
							) : (
								<p className="font-geist text-[13px] font-medium leading-[17px] text-[#2fd08a]" style={{ width: FIGURE_BOX[i] }}>
									{pct}
								</p>
							)}
						</div>
					))}
					<div className="h-px w-full bg-[rgba(255,255,255,0.06)]" />
					<div className="sim-leader-row flex h-[44px] w-full items-center justify-between overflow-clip rounded-[10px] bg-[rgba(93,168,191,0.07)] px-[12px] whitespace-nowrap">
						<div className="flex items-center gap-[14px] overflow-clip text-[#a6e4f7]">
							<p className={cn(!showcase && WHOLE_PX, "font-sora text-[14px] font-semibold leading-[18px]")} style={showcase ? { width: YOU_BOX.rank } : undefined}>
								{showcase ? d.you[0] : `#${rank}`}
							</p>
							<p className="font-geist text-[13px] font-medium leading-[17px]">{d.you[1]}</p>
						</div>
						<p
							className={cn(!showcase && WHOLE_PX, "font-geist text-[13px] font-medium leading-[17px]")}
							style={{ color: showcase || youPct >= 0 ? "#2fd08a" : "#ff5a6a", ...(showcase ? { width: YOU_BOX.figure } : {}) }}
						>
							{showcase ? d.you[2] : signedPct(youPct)}
						</p>
					</div>
				</section>
			</div>
		</div>
	);
}
