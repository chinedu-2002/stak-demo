import { Link, useLocation, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { toast } from "sonner";
import { colPlus } from "@/app/FitCanvas";
import { companyInitial, dayLabel, normalizeTicker, round4, signedMoney, signedPct, usePortfolio, useShowcase } from "@/app/live";
import { pickDetail, portfolio, type Stock, stocks } from "./data";
import { withMotion } from "./motion";
import { handOffSale, InstantBack, SMART } from "./PickDetail";
import { PortfolioSellSheet } from "./sheets";
import { stockFor } from "./SimulateHome";
import { useTradeRequest } from "./useTradeRequest";
import { Avatar, BackHeader, Eyebrow, FilterChip, GREEN, PageTitle, type Palette, RED, SmallSellButton } from "./ui";

export type PortfolioSearch = { variant?: "alt"; modal?: "sell-confirm"; symbol?: string };

/** 2:743 "Desktop · Portfolio" (canonical) and 2:1116 (alternate palette, header 44px higher, Sell sheet; ?variant=alt). */
const CANON: Palette = { card: "#181f30", inner: "#12203e" };
const ALT: Palette = { card: "#0e1a36", inner: "#12203e" };

/** "$100 stake" — stakes read as whole dollars in the rows. */
const stakeLabel = (n: number) => `$${Math.round(n).toLocaleString("en-US")}`;

/**
 * The frame's own figure boxes. Figma's figures are auto-width texts, whole pixels wide and left-aligned, stacked in a
 * right-aligned column (2:772 et al.) or set against the row's right edge (2:843, 2:848), so each one starts at the
 * column's edge minus its box; Chrome's fractional boxes started several of them up to 1.3px right. The showcase
 * rows are the frame's strings, so they take the frame's boxes: [gain 2:773…, % 2:774…] and the sold amounts.
 */
const FIGURE_BOX: Record<string, readonly [number, number]> = {
	NVDA: [52, 38],
	TSLA: [49, 35],
	AMD: [46, 33],
	AAPL: [44, 32],
	JPM: [44, 32],
	MSFT: [42, 30],
};
const SOLD_BOX: Record<string, number> = { SHOP: 50, COIN: 42 };

type Row = { symbol: string; initial: string; meta: string; gain: string; pct: string; up: boolean; box?: readonly [number, number] };
type SoldRow = { key: string; symbol: string; meta: string; amount: string; up: boolean; box?: number };
type Page = { list: Row[]; soldList: SoldRow[]; subtitle: string };
type SheetFigures = { stock: Stock; shares: number; stake: number; value: number };

export function Portfolio({ search }: { search: PortfolioSearch }) {
	const navigate = useNavigate();
	const router = useRouter();
	const pf = usePortfolio();
	const live = pf.live;
	const alt = search.variant === "alt";
	const p = alt ? ALT : CANON;
	const [chip, setChip] = useState(0);
	// the sheet opens and closes INSTANT, like every Back / Sell edge of the prototype's Simulate screens
	const pushed = useLocation({ select: (location) => location.state.simSheet === true && location.state.simSheetPath === "/simulate/portfolio" });
	const setSearch = (next: PortfolioSearch) => {
		if (!next.modal && pushed) return router.history.back();
		return navigate({ to: "/simulate/portfolio", search: { variant: search.variant, ...next }, replace: !next.modal || !!search.modal, viewTransition: false,
			state: (prev) => ({ ...prev, simSheet: !!next.modal, simSheetPath: "/simulate/portfolio" }) });
	};
	const symbol = normalizeTicker(search.symbol ?? "NVDA");
	const trade = useTradeRequest(`${live.uid ?? "guest"}:${symbol}:${search.modal ?? "page"}`);
	const d = portfolio;

	// A sale changes the list (and ends the showcase) before the receipt replaces the Sell sheet; until it opens the
	// page and the sheet keep what was on screen, so the prototype's sheet-to-receipt morph starts from it.
	const [frozen, setFrozen] = useState<{ page: Page; sheet: SheetFigures } | null>(null);

	const rows = useMemo(() => {
		const r = [...pf.positions];
		if (chip === 0) r.sort((a, b) => b.gain - a.gain);
		else if (chip === 1) r.sort((a, b) => b.addedAt - a.addedAt);
		else r.sort((a, b) => a.gain - b.gain);
		return r;
	}, [pf.positions, chip]);

	/** the untouched demo persona shows the frame's own rows (live/showcase.ts); the frame's order is top gainer first and oldest first */
	const showcase = useShowcase();
	const framePicks = chip === 0 ? [...d.picks] : [...d.picks].reverse();
	const list: Row[] = showcase
		? framePicks.map((r) => ({ ...r, box: FIGURE_BOX[r.symbol] }))
		: rows.map((pick) => ({
				symbol: pick.ticker,
				initial: stocks[pick.ticker]?.initial ?? companyInitial(pick.ticker),
				meta: `Picked ${dayLabel(pick.addedAt)} · ${stakeLabel(pick.stake)} stake`,
				gain: signedMoney(pick.gain),
				pct: signedPct(pick.pct),
				up: pick.gain >= 0,
			}));
	const soldList: SoldRow[] = showcase
		? d.sold.rows.map((r) => ({ key: r.symbol, symbol: r.symbol, meta: r.meta, amount: r.amount, up: r.up, box: SOLD_BOX[r.symbol] }))
		: pf.sold.map((row) => ({
				key: `${row.ticker}-${row.soldAt}`,
				symbol: row.ticker,
				meta: `Sold ${dayLabel(row.soldAt)} · ${row.pnl >= 0 ? "profit banked" : "loss realized"}`,
				amount: signedMoney(row.pnl),
				up: row.pnl >= 0,
			}));
	const subtitle = showcase ? d.subtitle : `${pf.positions.length} ${pf.positions.length === 1 ? "pick" : "picks"} · ${signedMoney(pf.allTime)} all time`;
	const page: Page = frozen?.page ?? { list, soldList, subtitle };

	const pos = pf.positions.find((x) => x.ticker === symbol);
	const stock = showcase && stocks[symbol] ? stocks[symbol] : stockFor(symbol, pos?.price ?? pf.quotes[symbol]?.price ?? stocks[symbol]?.price ?? 0, pos?.quote?.changePercent ?? 0);
	// the showcase's NVDA sheet reads the frame's own figures (2:1116: 1.0152 shares, $100 stake, $124.00), like the pick page's
	const figSell = showcase && symbol === pickDetail.symbol;
	const sheet: SheetFigures | null =
		frozen?.sheet ??
		(pos
			? {
					stock,
					shares: figSell ? pickDetail.position.shares : pos.shares,
					stake: figSell ? pickDetail.position.stake : pos.stake,
					value: figSell ? pickDetail.position.value : pos.value,
				}
			: null);

	// the Sell sheet only opens over a position actually held; a ?modal=sell-confirm for anything else is dropped (at
	// once: it is a correction, not a screen change) once the portfolio is known, but never under a sale in flight
	const stale = search.modal === "sell-confirm" && live.ready && !pos && !frozen;
	useEffect(() => {
		if (stale) navigate({ to: "/simulate/portfolio", search: { variant: search.variant }, replace: true, viewTransition: false });
	}, [stale, search.variant, navigate]);

	const confirmSell = async (portion: number) => {
		if (!pos || !sheet) return;
		const request = trade.begin();
		if (!request) return;
		setFrozen({ page: { list, soldList, subtitle }, sheet });
		try {
			// the sale's receipt (Sell success) is the confirmation, no toast over it: the sheet morphs into the receipt
			// like the prototype's "Confirm sell" (phone 1:5238 → 1:5242, SMART_ANIMATE 0.35 s ease-out; the shared
			// layers keep their identity under motion.css), and the receipt repeats this sheet's figures over the
			// pick page, which keeps the pre-sale position under it (handOffSale)
			await live.actions.sell(symbol, round4(pos.shares * portion), pos.price);
			if (!request.isCurrent()) return;
			await withMotion("smart", async () => {
				handOffSale(symbol, { fig: figSell, pos, shares: sheet.shares, stake: sheet.stake, value: sheet.value });
				await navigate({ to: "/simulate/picks/$symbol", params: { symbol }, search: { modal: "sell-success", portion }, replace: true, viewTransition: SMART });
			});
		} catch {
			if (!request.isCurrent()) return;
			setFrozen(null);
			toast.error("Could not sell. Try again."); // the position and cash are unchanged
			setSearch({});
		} finally {
			request.finish();
		}
	};

	return (
		<div className="sim-responsive flex flex-col items-start gap-[22px]" style={{ width: colPlus(10), marginTop: alt ? -44 : 0, minHeight: alt ? 1048 : 1004 }}>
			<div className="flex w-[186px] flex-col items-start gap-[24px] max-lg:w-full">
				{/* phone 1:4997 "Back" → 1:4283 Simulate home, INSTANT */}
				<InstantBack to="/simulate">
					<BackHeader crumb={d.crumb} to="/simulate" style={{ marginLeft: alt ? 2 : 0 }} />
				</InstantBack>
				<PageTitle title={d.title} subtitle={page.subtitle} />
			</div>

			<div className="flex w-full flex-col items-start gap-[16px]">
				<div className="flex w-full flex-col items-start gap-[28px]">
					{/* Figma clips the chip row (2:757); the clip lets the keyboard focus ring (2px + 2px offset) show */}
					<div className="sim-wrap flex items-start gap-[8px] overflow-clip [overflow-clip-margin:4px]">
						{d.chips.map((label, i) => (
							<FilterChip key={label} width={[93, 71, 62][i]} active={chip === i} activeBg={p.inner === p.card ? p.card : alt ? p.inner : p.card} onClick={() => setChip(i)}>
								{label}
							</FilterChip>
						))}
					</div>

					<div className="flex w-full flex-col items-start gap-[20px]">
						<div className="flex w-full flex-col items-start overflow-clip rounded-[16px] px-[20px] py-[8px]" style={{ backgroundColor: p.card }}>
							{page.list.length === 0 && (
								<p className="w-full py-[16px] font-geist text-[12px] leading-[16px] text-[#819abb]">No open picks. Buy a saved company from Simulate and it lands here.</p>
							)}
							{page.list.map((pick, i) => (
								<div key={pick.symbol} className="contents">
									{i > 0 && <div className="h-px w-full bg-[rgba(255,255,255,0.06)]" />}
									<div className="sim-position-row flex h-[56px] w-full items-center gap-[14px] overflow-clip [overflow-clip-margin:4px]">
										{/* the row (avatar, ticker, picked line and figures) opens its pick:
										    prototype wires only the pills (phone 1:4902 … 1:4961), Simulate home's pick row (1:4375) opens the pick too.
										    No hover or pressed look: Figma's rows are plain frames (no variant, no reaction); the keyboard focus ring stays */}
										<Link
											to="/simulate/picks/$symbol"
											params={{ symbol: pick.symbol }}
											viewTransition={false}
											className="sim-position-link flex min-w-px flex-1 cursor-pointer items-center gap-[14px] overflow-clip"
										>
											<Avatar letter={pick.initial} size={36} radius={10} bg={p.inner} />
											<div className="flex min-w-px flex-1 flex-col items-start gap-px overflow-clip whitespace-nowrap">
												<p className="font-geist text-[13px] font-medium leading-[17px] text-[#f2f6fc]">{pick.symbol}</p>
												<p className="font-geist text-[11px] leading-[14px] text-[#819abb]">{pick.meta}</p>
											</div>
											<div className="flex flex-col items-end gap-px overflow-clip whitespace-nowrap" style={{ color: pick.up ? GREEN : RED }}>
												<p className="font-geist text-[13px] font-medium leading-[17px]" style={pick.box ? { width: pick.box[0] } : undefined}>
													{pick.gain}
												</p>
												<p className="font-geist text-[11px] leading-[14px]" style={pick.box ? { width: pick.box[1] } : undefined}>
													{pick.pct}
												</p>
											</div>
										</Link>
										{/* Desktop 2:1116 supplies a sell sheet over Portfolio; opening is instant like the mobile sell controls. */}
										<SmallSellButton
											aria-label={`Sell ${pick.symbol}`}
											onClick={() => setSearch({ modal: "sell-confirm", symbol: pick.symbol })}
										>
											{d.sell}
										</SmallSellButton>
									</div>
								</div>
							))}
						</div>

						<div
							className="flex w-full flex-col items-start gap-[10px] overflow-clip rounded-[16px] px-[20px] py-[16px] whitespace-nowrap"
							style={{ backgroundColor: p.card }}
						>
							<Eyebrow>{d.sold.eyebrow}</Eyebrow>
							{page.soldList.length === 0 && <p className="font-geist text-[11px] leading-[14px] text-[#819abb]">Nothing sold yet.</p>}
							{page.soldList.map((row) => (
								<div key={row.key} className="sim-sold-row flex h-[24px] w-full items-center justify-between overflow-clip">
									<div className="flex items-center gap-[10px] overflow-clip">
										<p className="font-geist text-[13px] font-medium leading-[17px] text-[#f2f6fc]">{row.symbol}</p>
										<p className="font-geist text-[11px] leading-[14px] text-[#819abb]">{row.meta}</p>
									</div>
									<p className="font-geist text-[13px] font-medium leading-[17px]" style={{ color: row.up ? GREEN : RED, ...(row.box ? { width: row.box } : {}) }}>
										{row.amount}
									</p>
								</div>
							))}
						</div>
					</div>
				</div>
				<p className="w-full font-geist text-[12px] leading-[16px] text-[#819abb]">{d.footnote}</p>
			</div>

			{search.modal === "sell-confirm" && sheet && (
				// the prototype opens its sheets Instant (phone 1:5066 Sell → 1:5070, no transition): the sheet's own 0.3 s fade
				// (the Modal's default appear) is switched off from here, with !important because styles.css's unlayered rule would
				// otherwise beat a layered utility, until sheets.tsx opens it with appear="instant"
				<div className="contents [&_.stak-dialog]:[animation:none]!">
					<PortfolioSellSheet
						pending={trade.pending}
						symbol={symbol}
						stock={sheet.stock}
						shares={sheet.shares}
						stake={sheet.stake}
						value={sheet.value}
						onConfirm={confirmSell}
						onClose={() => setSearch({})}
					/>
				</div>
			)}
		</div>
	);
}
