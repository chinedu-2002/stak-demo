import { useState } from "react";
import { cn } from "@/lib/utils";
import { S, SL } from "./assets";
import { ChartLine } from "./ChartLine";
import type { StockDetailData } from "./data";
import { chartPoints, useStockChart } from "./live";
import { MORPH } from "./transitions";

/** Figma's widths for the range buttons (label box = text width rounded, plus 10px a side); the label starts at the 10px padding. */
const RANGE_WIDTH: Record<string, number> = { "1D": 33, "1W": 36, "1M": 35, "1Y": 31 };
/** The range in words, for the screen-reader status line. */
const RANGE_NAME: Record<string, string> = { "1D": "1 day", "1W": "1 week", "1M": "1 month", "3M": "3 month", YTD: "year to date", "1Y": "1 year" };

type Props = {
	stock: StockDetailData;
	/** the card's fill (#181f30, or #0e1a36 under the ticket) */
	card: string;
	/** the selected range button's fill (Figma: the card's own #181f30, #12203e under the ticket) */
	selected: string;
};

/**
 * "Performance chart" (Figma 2:3461 et al.): a 744 × 220 card, r16. The price block sits at (40, 20), the line in
 * the 692 × 122 box at (13, 60), the range row's left edge 178px in from the card's right (566 at 744). The range
 * buttons are a real choice: the clicked one takes the selected fill and white label, and the line redraws that
 * range (see `useStockChart` for where each range's closes come from).
 */
export function PerformanceChart({ stock, card, selected }: Props) {
	const [range, setRange] = useState(stock.activePeriod);
	const line = useStockChart(stock.symbol, range, stock.activePeriod);
	const down = stock.change.startsWith("▼");
	return (
		<div className={cn("relative h-[220px] w-full overflow-clip rounded-[16px]", MORPH.chart)} style={{ background: card }}>
			{/* the frames' own line (2:3462), or the loading frame's dimmed one (2:2145) while a range is on its way */}
			{(line.kind === "design" || line.kind === "loading") && <ChartLine src={line.kind === "design" ? S.chart : SL.chartDim} />}
			{line.kind === "live" && (
				// the closes in the vector's box and stroke (#5da8bf, 2.5, centred); the stroke keeps its width when the card stretches
				<svg
					aria-hidden="true"
					className="absolute left-[13px] top-[60px] h-[122px] w-[calc(100%-52px)] overflow-visible"
					viewBox="0 0 692 122"
					preserveAspectRatio="none"
				>
					<polyline points={chartPoints(line.closes)} fill="none" stroke="#5da8bf" strokeWidth={2.5} vectorEffect="non-scaling-stroke" />
				</svg>
			)}
			{/* "Frame" 2:3463 clips its content; the clip widens 4px only while a range button has keyboard focus, so the canvas's
			    2px ring at 2px offset shows whole (it was cut to two arcs), with the resting pixels unchanged */}
			<div role="group" aria-label="Chart range" className="absolute left-[calc(100%-178px)] top-[182px] flex items-start gap-[8px] overflow-clip [&:has(:focus-visible)]:[overflow-clip-margin:4px]">
				{stock.periods.map((per) => {
					const on = per === range;
					return (
						<button
							key={per}
							type="button"
							aria-pressed={on}
							onClick={() => setRange(per)}
							// plain frames in Figma (2:3464 … 2:3470: no variant, no hover / pressed state, no reaction): the cursor and the
								// canvas's keyboard focus ring are their only responses; the selected look is the state itself
								className="flex cursor-pointer items-start overflow-clip rounded-[8px] px-[10px] py-[4px]"
							style={{ width: RANGE_WIDTH[per], ...(on ? { background: selected } : {}) }}
						>
							<span className={cn("whitespace-nowrap font-geist text-[11px] font-medium leading-[14px]", on ? "text-[#f2f6fc]" : "text-[#819abb]")}>
								{per}
							</span>
						</button>
					);
				})}
			</div>
			<div className="absolute left-[40px] top-[20px] flex flex-col items-start gap-[4px] overflow-clip whitespace-nowrap">
				<p className="font-geist text-[12px] leading-[16px] text-[#819abb]">{stock.ticker}</p>
				<p className="font-sora text-[34px] font-semibold leading-[43px] text-[#f2f6fc]">{stock.price}</p>
				<p className={cn("font-geist text-[13px] font-medium leading-[17px]", down ? "text-[#e5484d]" : "text-[#2fd08a]")}>{stock.change}</p>
			</div>
			<p className="sr-only" aria-live="polite">
				{line.kind === "none" ? `No ${RANGE_NAME[range] ?? range} price history to show` : line.kind === "loading" ? `Loading ${RANGE_NAME[range] ?? range} prices` : ""}
			</p>
		</div>
	);
}
