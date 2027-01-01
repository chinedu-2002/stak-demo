import { signedPct } from "@/app/live/format";
import { hairline } from "@/app/ui/Button";
import { cn } from "@/lib/utils";
import { ChartSlot, DataChartLine, FigmaChartLine } from "./ChartLine";
import { MS } from "./assets";
import { PERFORMANCE, RANGES, type Range, SHOWCASE } from "./data";
import { type TodayFigures, useRangeFigures } from "./performance";

const GREEN = "text-[#2fd08a]";
const RED = "text-[#ff5a6a]";
/** the row's own muted colour (2:4800 / 2:4801), for a count that has no move to colour */
const MUTED = "text-[#819abb]";

/**
 * Figma 2:4804: the unselected tabs are text boxes as wide as their text rounded up (Geist 10.6061: 1D 11.43,
 * 1W 14.09, 1M 13.37, 3M 15.79, YTD 19.08, 1Y 10.18), 63px apart and centred; the selected one is the 34.47 x
 * 19.886 pill (2:4808), so the row lands where Figma puts it whichever tab is on.
 */
const TAB_WIDTH: Record<Range, number> = { "1D": 12, "1W": 15, "1M": 14, "3M": 16, YTD: 20, "1Y": 11 };
/** invisible reach around the small text tabs (the layout keeps Figma's boxes: the margins cancel the padding) */
const REACH_X = 8;
const REACH_Y = 3;

type Props = {
	range: Range;
	onRange: (range: Range) => void;
	/** every saved ticker */
	tickers: readonly string[];
	today: TodayFigures;
	/** the untouched demo persona: its 3M tab is the frame's own state */
	showcase: boolean;
};

/**
 * "Portfolio summary" (Figma 2:4793): the move across the saves over the selected range, the line, the range
 * tabs and the range's best and worst saves. Clicking a tab selects it (Figma's pill) and switches every figure
 * and the line to that range (sources in ./performance.ts).
 */
export function PerformanceCard({ range, onRange, tickers, today, showcase }: Props) {
	const authored = showcase && range === SHOWCASE.performance.range;
	const f = useRangeFigures(range, tickers, today, authored);
	const sc = SHOWCASE.performance;
	const down = !authored && f.value !== null && f.value < 0;
	const value = authored ? sc.value : f.value === null ? PERFORMANCE.none : signedPct(f.value);
	const rows = authored
		? [
				{ label: sc.best.label, ticker: sc.best.ticker, change: sc.best.change as string | null, down: false, widths: sc.best.widths as readonly [number, number] | undefined },
				{ label: sc.worst.label, ticker: sc.worst.ticker, change: sc.worst.change as string | null, down: true, widths: sc.worst.widths as readonly [number, number] | undefined },
			]
		: [
				{ label: PERFORMANCE.bestLabel(range), ticker: f.best?.ticker ?? PERFORMANCE.none, change: f.best ? signedPct(f.best.changePercent) : null, down: (f.best?.changePercent ?? 0) < 0, widths: undefined },
				{ label: PERFORMANCE.worstLabel, ticker: f.worst?.ticker ?? PERFORMANCE.none, change: f.worst ? signedPct(f.worst.changePercent) : null, down: (f.worst?.changePercent ?? 0) < 0, widths: undefined },
			];

	return (
		<section
			aria-label={authored ? sc.eyebrow : PERFORMANCE.eyebrow(range)}
			aria-busy={f.status === "loading" && !authored}
			className="flex h-[303.11px] w-full flex-col items-center justify-center gap-[12px] rounded-[12.467px] bg-[#181f30]"
		>
			<div className="flex w-full flex-col items-start gap-[7px] pl-[18px]">
				<div className="flex items-center">
					<span className="whitespace-nowrap font-sora text-[10.606px] leading-[13px] text-[#819abb]">{authored ? sc.eyebrow : PERFORMANCE.eyebrow(range)}</span>
				</div>
				<p className="whitespace-nowrap font-sora text-[38.889px] font-semibold leading-[49px] tracking-[-0.3889px] text-white">{value}</p>
				<div className="flex items-center gap-[9px] whitespace-nowrap text-[12.374px] leading-[16px]">
					<span className={cn("font-geist font-medium", authored ? GREEN : f.value === null ? MUTED : down ? RED : GREEN)} style={authored ? { width: 98 } : undefined}>
						{authored ? sc.across : PERFORMANCE.across(f.count)}
					</span>
					<span className="w-[4px] font-sora text-[#819abb]">.</span>
					<span className="font-geist text-[#819abb]">{range}</span>
				</div>
			</div>
			<div className="flex w-full flex-col items-center gap-[35px]">
				<ChartSlot>{authored ? <FigmaChartLine src={MS.chartLine} /> : f.series ? <DataChartLine values={f.series} /> : null}</ChartSlot>
				<RangeTabs value={range} onChange={onRange} />
			</div>
			<div className="h-[0.884px] w-full bg-[#2a3346]" />
			<div className="flex w-[calc(100%-21.818px)] items-center justify-between overflow-clip whitespace-nowrap">
				{rows.map(({ label, ticker, change, down: neg, widths }) => (
					<div key={label} className="flex flex-col items-start gap-[3px] overflow-clip">
						<span className="font-geist text-[9.722px] leading-[13px] text-[#5c6b85]">{label}</span>
						<span className="flex items-center gap-[5px] overflow-clip">
							<span className="font-sora text-[11.49px] font-semibold leading-[14px] text-white" style={widths ? { width: widths[0] } : undefined}>
								{ticker}
							</span>
							{change && (
								<span className={cn("font-geist text-[10.606px] font-medium leading-[14px]", neg ? RED : GREEN)} style={widths ? { width: widths[1] } : undefined}>
									{change}
								</span>
							)}
						</span>
					</div>
				))}
			</div>
		</section>
	);
}

/**
 * "Range tabs" (Figma 2:4804): real buttons, 63px apart and centred like the frame's row. The selected one draws
 * 2:4808 (fill #2C9DBC at 16%, a 0.6629 INSIDE stroke #2C9DBC at 40%, radius 9.943, Geist Medium #69B3CA trimmed to
 * its cap height); the others are 2:4805's Geist Regular #819ABB. Figma defines no hover or pressed look and no
 * transition for them (no variants, no "change to", no motion), so a click moves the pill at once; the keyboard
 * focus ring is the app's shared one.
 *
 * Below 1024 (SPEC R5: a row of tabs whose wrapping would break its meaning) the six tabs keep their sizes and their
 * order and stay in one line: the 63 gap gives way only as far as the card needs (the tabs' 112 and five gaps inside
 * the card's 18 margins: 63 down to 24, which still fits a 290 column), and should a column ever be narrower than that
 * the row scrolls sideways inside the card (scrollbar hidden, 4px of room kept for the focus rings), never the page.
 */
function RangeTabs({ value, onChange }: { value: Range; onChange: (range: Range) => void }) {
	return (
		<div
			role="group"
			aria-label={PERFORMANCE.group}
			className="flex w-full items-center justify-center gap-[63px] max-lg:-my-[4px] max-lg:overflow-x-auto max-lg:overscroll-x-contain max-lg:px-[18px] max-lg:py-[4px] max-lg:[column-gap:clamp(24px,(100%_-_112px)/5,63px)] max-lg:[justify-content:safe_center] max-lg:[scrollbar-width:none] max-lg:[&::-webkit-scrollbar]:hidden"
		>
			{RANGES.map((r) => {
				const on = r === value;
				return (
					<button
						key={r}
						type="button"
						aria-pressed={on}
						onClick={() => onChange(r)}
						className={cn(
							"flex shrink-0 cursor-pointer items-center justify-center",
							on ? "h-[19.886px] w-[34.47px] rounded-[9.943px] bg-[rgba(44,157,188,0.16)]" : "rounded-[6px]",
						)}
						style={
							on
								? { boxShadow: hairline(0.6629, "rgba(44,157,188,0.4)") }
								: {
										width: TAB_WIDTH[r] + 2 * REACH_X,
										height: 14 + 2 * REACH_Y,
										margin: `${-REACH_Y}px ${-REACH_X}px`,
									}
						}
					>
						{on ? (
							<span className="[text-box-edge:cap_alphabetic] [text-box-trim:trim-both] whitespace-nowrap text-center font-geist text-[10.606px] font-medium text-[#69b3ca]">
								{r}
							</span>
						) : (
							<span className="whitespace-nowrap text-center font-geist text-[10.606px] leading-[14px] text-[#819abb]">{r}</span>
						)}
					</button>
				);
			})}
		</div>
	);
}
