import "./sheets.css";
import { useParams, useSearch } from "@tanstack/react-router";
import { type ReactNode, useRef, useState } from "react";
import { normalizeTicker, useLive } from "@/app/live";
import { money, shares4, signedMoney } from "@/app/live/format";
import { Sheet } from "@/app/ui/Sheet";
import { cn } from "@/lib/utils";
import { SA } from "./assets";
import { buyFailed, cashAvailable, pickDetail, sheets, type Stock } from "./data";
import { type Motion, withMotion } from "./motion";
import { PrimaryButton } from "@/app/ui/Button";
import { AmountChip, Avatar, box, CustomChip, GhostButton, SellButton, type Widths } from "./ui";

/**
 * Figma's text boxes for the sheets' own strings (2:1311, 2:970, 2:1589, 2:1458, 2:1730, 2:1863 and the portfolio's
 * 2:1116), by type style. Every one is left-aligned in its box, so a box at Figma's width puts the glyphs where the
 * frame does in a centred line (titles, the shares line, button labels) or after a label ("Cash available", "Position").
 */
const W = {
	/** Sora SemiBold 18 */
	title: { "Add NVDA to your portfolio?": 265, "Buy PLTR?": 93, "Order filled": 106, "Position closed": 144, "Sell NVDA?": 104, "Couldn’t place that trade": 230 },
	/** Geist Regular 12 #819abb: the ticket labels and the small words of the shares line */
	label: {
		"Cash available": 80,
		Position: 45,
		"Position value": 77,
		Proceeds: 52,
		"You get": 41,
		"You now hold": 73,
		"You get back": 72,
		Returned: 51,
		Returning: 54,
		"shares of NVDA": 87,
		"shares of PLTR": 82,
		"for 0.5076 shares": 97,
		"to your cash (+$24.00)": 125,
		"to your cash": 69,
	},
	/** Geist Medium 12 #f2f6fc: the ticket values */
	value: { "$8,800.00": 60, "$8,775.00": 57, "1.0152 shares · $124.00": 131, "$124.00": 46 },
	/** Sora SemiBold 12: the receipt's Proceeds value */
	proceeds: { "$124.00": 50 },
	/** Sora SemiBold 15: the shares line's figure */
	big: { "0.2048": 56, "0.8803": 56, "$62.00": 57, "$124.00": 63 },
	/** Geist Medium 12: the stock row's move */
	move: { "▲ 2.4%": 41, "▲ 1.1%": 35 },
	/** Sora SemiBold 15 #9eadc7: the stock row's letter */
	letter: { N: 14, P: 10 },
	/** Geist Medium 14: the primary buttons */
	primary: { "Confirm practice buy": 137, "View in My STAK": 109, "Confirm practice sell": 137, "Back to Simulate": 113, "Try again": 60 },
	/** Sora Regular 14.453 / 14: the ghost buttons */
	ghost: { Back: 36, "Not now": 63, "Keep exploring": 108, "View portfolio": 102 },
	/** Sora Regular 14: the portfolio sheet's Sell */
	sell: { Sell: 27 },
	/** Geist Medium 12: the amount / portion chips */
	chip: { "$10": 21, "$25": 23, "$50": 24, "$100": 29, Custom: 44, "25%": 25, "50%": 26, "75%": 24, All: 15, Half: 24 },
} satisfies Record<string, Widths>;

/** Figma's box for `text` in a type style, or nothing (the run's own width, rounded up). */
const fw = (style: Widths, text: string): number | undefined => style[text];

/**
 * The prototype's wiring of the sheets (Figma: desktop reactions on the success sheets, the rest from the phone
 * page): a sheet opens and closes Instant, Confirm smart-animates into the next state (350 ms ease-out), the
 * success sheet's primary button pushes left to the next page (300 ms ease-out) and its secondary one dissolves
 * (300 ms ease-out). `motion={false}` hands the callbacks over untouched (sheets driven by a parent's own state).
 */
const run = (enabled: boolean, motion: Motion, fn: () => unknown) => (enabled ? withMotion(motion, fn) : fn());

/** Scrim + centred 480 sheet ("Sheet" 2:1421 et al.) on the native dialog. The scrim colour differs per frame in the Figma. */
export function Modal({
	scrim = "rgba(0,0,0,0.66)",
	halfPixel = true,
	snap = true,
	label = "Sheet",
	appear = "fade",
	offsetY = 0,
	onClose,
	children,
}: {
	scrim?: string;
	halfPixel?: boolean;
	/** vertical offset of the panel's centre: a sheet that replaces a ticket keeps the ticket's place (Figma keeps every confirm -> result pair in place) */
	offsetY?: number;
	/**
	 * Paint the sheet on whole pixels (sheets.css). Every Figma sheet sits on a whole pixel except the alternate frame's
	 * Buy sheet (2:1079 at y 298.5), which keeps the plain centring.
	 */
	snap?: boolean;
	label?: string;
	/** `instant`: the sheet appears in one frame, as the prototype opens it (motion.css) */
	appear?: "fade" | "instant";
	onClose: () => void;
	children: ReactNode;
}) {
	return (
		<Sheet label={label} scrim={scrim} offsetY={offsetY + (halfPixel ? 0.5 : 0)} onClose={onClose}>
			{/* marks the dialog for motion.css and sheets.css (how it appears, pixel snapping, grayscale text); `hidden`, so not a flex item */}
			<span hidden data-sim-sheet={appear} data-sim-snap={snap || undefined} />
			{children}
		</Sheet>
	);
}

function SheetTitle({ children }: { children: string }) {
	const fit = box(fw(W.title, children));
	return (
		<p className={cn("sim-sheet-title whitespace-nowrap font-sora text-[18px] font-semibold leading-[23px] text-white", fit.className)} style={fit.style}>
			{children}
		</p>
	);
}

/** A primary button's label in Figma's box, so the centred text lands where the frame centres it. */
function Label({ children }: { children: string }) {
	const fit = box(fw(W.primary, children));
	return (
		<span className={fit.className} style={fit.style}>
			{children}
		</span>
	);
}

/** "stock" (2:1425 et al.): the company row every sheet state shares. */
function StockRow({ stock, name, gap = 11, radius = 5.78 }: { stock: Stock; name: string; gap?: number; radius?: number }) {
	const move = box(fw(W.move, stock.pct));
	return (
		<div data-morph="stock" className="sim-sheet-stock flex w-full items-center overflow-clip bg-[rgba(105,179,202,0.1)] px-[14px] py-[12px]" style={{ gap, borderRadius: radius }}>
			<Avatar letter={stock.initial} size={38} radius={19} bg="#242b3d" letterWidth={fw(W.letter, stock.initial)} />
			<div className="flex min-w-px flex-1 flex-col items-start gap-[2px] overflow-clip whitespace-nowrap">
				<p className="font-geist text-[13px] font-medium leading-[17px] text-white">{name}</p>
				<p className="font-geist text-[10px] leading-[13px] text-[#819abb]">{money(stock.price)} today</p>
			</div>
			<p
				className={cn("whitespace-nowrap font-geist text-[12px] font-medium leading-[16px]", move.className, stock.up ? "text-[#2fd08a]" : "text-[#e5484d]")}
				style={move.style}
			>
				{stock.pct}
			</p>
		</div>
	);
}

function Description({ children }: { children: ReactNode }) {
	return <p className="w-full font-geist text-[12px] leading-[18px] text-[#c8d2e0]">{children}</p>;
}

/** "Cash available $8,800.00": a label and its value, 6 apart. `proceeds` sets the value in the receipt's Sora 12. */
function KeyValue({ label, value, proceeds }: { label: string; value: string; proceeds?: boolean }) {
	const l = box(fw(W.label, label));
	const v = box(fw(proceeds ? W.proceeds : W.value, value));
	return (
		<div className="sim-sheet-line flex items-center gap-[6px] overflow-clip whitespace-nowrap text-[12px]">
			<p className={cn("font-geist leading-[16px] text-[#819abb]", l.className)} style={l.style}>
				{label}
			</p>
			<p
				className={cn(proceeds ? "font-sora font-semibold leading-[15px]" : "font-geist font-medium leading-[16px]", "text-[#f2f6fc]", v.className)}
				style={v.style}
			>
				{value}
			</p>
		</div>
	);
}

/** "Shares line" (2:1449 et al.): the small words, the figure in Sora 15, the small words, centred 6 apart. */
function BigLine({ before, big, after }: { before: string; big: string; after: string }) {
	const b = box(fw(W.label, before));
	const n = box(fw(W.big, big));
	const a = box(fw(W.label, after));
	return (
		<div className="sim-sheet-line flex w-full items-baseline justify-center gap-[6px] overflow-clip whitespace-nowrap">
			<p className={cn("font-geist text-[12px] leading-[16px] text-[#819abb]", b.className)} style={b.style}>
				{before}
			</p>
			<p className={cn("font-sora text-[15px] font-semibold leading-[19px] text-[#f2f6fc]", n.className)} style={n.style}>
				{big}
			</p>
			<p className={cn("font-geist text-[12px] leading-[16px] text-[#819abb]", a.className)} style={a.style}>
				{after}
			</p>
		</div>
	);
}

/** A ghost button with Figma's box for its label. */
function Ghost({ children, onClick, success }: { children: string; onClick: () => void; success?: boolean }) {
	return success ? (
		<GhostButton onClick={onClick} height={52} radius={6} fontSize={14} labelWidth={fw(W.ghost, children)}>
			{children}
		</GhostButton>
	) : (
		<GhostButton onClick={onClick} labelWidth={fw(W.ghost, children)}>
			{children}
		</GhostButton>
	);
}

/**
 * The sheets' primary carries Figma's glow (82,170,199 at 3% / 1%, 28 and 50 px down) as a drop-shadow filter rather
 * than the canon's box-shadow: Chrome draws those faint blurred box-shadows in coarse steps that even dip below the
 * sheet's colour inside the Back row, while the filter lands within a unit of Figma's render (sheets.css).
 */
const SHEET_PRIMARY = { "data-sim-glow": "", style: { boxShadow: "none" } } as const;

/** The quick-amount row: room for a focused chip's ring, which the row would otherwise clip. */
const CHIP_ROW = "sim-sheet-amounts flex w-full items-start gap-[8px] overflow-clip [overflow-clip-margin:4px]";

/** "Frame 1618869123": the primary + ghost pair at the bottom of every sheet state. */
function Buttons({ children }: { children: ReactNode }) {
	return (
		<div data-morph="actions" className="flex w-full flex-col items-start gap-[16px]">
			{children}
		</div>
	);
}

/** The sheets' primary button: the canon with Figma's glow as a filter (SHEET_GLOW) and Figma's box for its label. */
function SheetPrimary({ label, onClick, disabled, busy }: { label: string; onClick: () => void; disabled?: boolean; busy?: boolean }) {
	return (
		// while an order runs the button keeps its look (a second press does nothing): the prototype's morph starts from it
		<PrimaryButton data-sim-glow="" style={{ boxShadow: "none" }} onClick={onClick} disabled={disabled} aria-busy={busy || undefined}>
			<Label>{label}</Label>
		</PrimaryButton>
	);
}

/** A typed percentage, or null while the field is empty. */
const typedPct = (v: string) => (v.trim() === "" ? null : Number(v) || 0);

/**
 * The "Custom" chip's field: `custom` is null while the chip shows and a string while the field does.
 * Escape in the field cancels back to the chip, which takes focus again once it is back in the DOM.
 */
function useCustomField(initial: string | null = null) {
	const [custom, setCustom] = useState<string | null>(initial);
	const chipRef = useRef<HTMLButtonElement>(null);
	const cancel = () => {
		setCustom(null);
		requestAnimationFrame(() => chipRef.current?.focus());
	};
	return { custom, setCustom, chipRef, cancel };
}

/** The red line under a ticket's chips when a typed amount cannot be used: the buy and the sell sheets say it alike. */
function Reason({ children }: { children: ReactNode }) {
	return (
		<p role="alert" className="font-geist text-[11px] leading-[14px] text-[#e5484d]">
			{children}
		</p>
	);
}

/**
 * 2:1421 "Add NVDA to your portfolio?" (canonical) / 2:1079 "Buy PLTR?" (alternate frame, 12px cash gap).
 * `cash` is the paper cash the sheet shows; the amount must fit in it before Confirm enables. `initialAmount` opens the
 * sheet on an amount already chosen (Try again after a failed order): its chip when it is one, else the Custom field.
 */
export function AddConfirmSheet({
	symbol,
	stock,
	alt,
	cash,
	initialAmount,
	motion = true,
	pending = false,
	onConfirm,
	onClose,
}: {
	symbol: string;
	stock: Stock;
	alt?: boolean;
	cash?: number;
	initialAmount?: number;
	motion?: boolean;
	pending?: boolean;
	onConfirm: (amount: number) => void | Promise<void>;
	onClose: () => void;
}) {
	const s = sheets.addConfirm;
	const start = initialAmount !== undefined && initialAmount > 0 ? initialAmount : 25;
	const startOnChip = s.amounts.includes(start);
	const [picked, setPicked] = useState<number>(startOnChip ? start : 25);
	const { custom, setCustom, chipRef, cancel: cancelCustom } = useCustomField(startOnChip ? null : String(start));
	const [busy, setBusy] = useState(false);
	const available = cash ?? cashAvailable;
	const amount = custom !== null ? Number(custom) || 0 : picked;
	const valid = amount > 0 && amount <= available + 0.005 && stock.price > 0 && !pending;
	const over = custom !== null && amount > available + 0.005; // a typed amount the paper cash cannot cover: say so, do not just grey out
	const confirm = async () => {
		if (!valid || busy) return;
		setBusy(true);
		try {
			await run(motion, "smart", () => onConfirm(amount));
		} finally {
			setBusy(false);
		}
	};
	const close = () => void run(motion, "instant", onClose);
	const chips = (
		<div role="group" aria-label="Quick amounts" className={CHIP_ROW}>
			{s.amounts.map((a) => (
				<AmountChip
					key={a}
					selected={custom === null && picked === a}
					labelWidth={fw(W.chip, `$${a}`)}
					onClick={() => {
						setCustom(null);
						setPicked(a);
					}}
				>
					${a}
				</AmountChip>
			))}
			{custom === null ? (
				<AmountChip ref={chipRef} selected={false} labelWidth={fw(W.chip, s.custom)} onClick={() => setCustom("")}>
					{s.custom}
				</AmountChip>
			) : (
				<CustomChip prefix="$" value={custom} onChange={setCustom} onCancel={cancelCustom} max={Math.floor(available)} invalid={over} />
			)}
		</div>
	);
	const reason = over ? <Reason>That is more than your paper cash. Up to {money(Math.floor(available))} fits.</Reason> : null;
	const line = <BigLine before={s.youGet} big={shares4(valid ? amount / stock.price : 0)} after={s.sharesOf(symbol)} />;
	return (
		<Modal
			scrim={alt ? "rgba(11,8,8,0.86)" : "rgba(0,0,0,0.66)"}
			snap={!alt}
			label={alt ? s.titleAlt(symbol) : s.title(symbol)}
			appear={motion ? "instant" : "fade"}
			onClose={close}
		>
			<SheetTitle>{alt ? s.titleAlt(symbol) : s.title(symbol)}</SheetTitle>
			<StockRow stock={stock} name={stock.nameConfirm} />
			<Description>{s.description}</Description>
			{alt ? (
				<div data-morph="ticket" className={cn(TICKET, "gap-[12px]")}>
					<KeyValue label={s.cashLabel} value={money(available)} />
					<div className="flex w-full flex-col items-start gap-[24px]">
						{chips}
						{reason}
						{line}
					</div>
				</div>
			) : (
				<div data-morph="ticket" className={cn(TICKET, "gap-[24px]")}>
					<div className="flex w-full flex-col items-start gap-[15px]">
						<KeyValue label={s.cashLabel} value={money(available)} />
						{chips}
						{reason}
					</div>
					{line}
				</div>
			)}
			<Buttons>
				<SheetPrimary label={s.confirm} onClick={confirm} disabled={!valid} busy={busy} />
				<Ghost onClick={close}>{sheets.back}</Ghost>
			</Buttons>
		</Modal>
	);
}

/**
 * A sheet's ticket ("Practice ticket"): its own row of chips can carry a focus ring past its edge, so the ticket lets
 * 4px of it show instead of clipping it (overflow-clip-margin).
 */
const TICKET = "flex w-full flex-col items-start overflow-clip [overflow-clip-margin:4px]";

/**
 * 2:1699 "Order filled". `shares` and `cash` are the filled quantity and the cash left after it, as the confirm sheet
 * showed that cash (SimulateHome); without them the sheet estimates from the amount.
 */
export function AddSuccessSheet({
	symbol,
	stock,
	amount,
	shares,
	cash,
	motion = true,
	onPrimary,
	onClose,
}: {
	symbol: string;
	stock: Stock;
	amount: number;
	shares?: number;
	cash?: number;
	motion?: boolean;
	onPrimary: () => void;
	onClose: () => void;
}) {
	const s = sheets.addSuccess;
	const held = shares ?? (stock.price > 0 ? amount / stock.price : 0);
	const cashAfter = cash ?? cashAvailable - amount;
	// 2:1726 "View in My STAK": PUSH left 300 ms ease-out · 2:1728 "Keep exploring": DISSOLVE 300 ms ease-out
	const primary = () => void run(motion, "push", onPrimary);
	const close = () => void run(motion, "dissolve", onClose);
	return (
		<Modal halfPixel={false} label={s.title} appear={motion ? "instant" : "fade"} onClose={close}>
			<div className="flex w-full flex-col items-center gap-[14px]">
				<div className="flex w-full flex-col items-center gap-[14px]">
					<img alt="" src={SA.checkCircle} className="size-[47px]" />
					<SheetTitle>{s.title}</SheetTitle>
					<StockRow stock={stock} name={stock.name} gap={12} radius={6} />
				</div>
				<Description>{s.description}</Description>
			</div>
			<div data-morph="ticket" className="flex w-full flex-col items-start overflow-clip">
				<div className="flex w-full flex-col items-start gap-[24px]">
					<KeyValue label={s.cashLabel} value={money(cashAfter)} />
					<BigLine before={s.youHold} big={shares4(held)} after={sheets.addConfirm.sharesOf(symbol)} />
				</div>
			</div>
			<Buttons>
				<SheetPrimary label={s.primary} onClick={primary} />
				<Ghost success onClick={close}>
					{s.secondary}
				</Ghost>
			</Buttons>
		</Modal>
	);
}

/** "That is more than you hold": a typed share of the position above 100%. */
const overHolding = (pct: number | null) => pct !== null && pct > 100;

/** 2:1529 "Sell NVDA?" over the pick detail. `shares` / `value` are the live position. */
export function SellConfirmSheet({
	symbol,
	stock,
	shares,
	value,
	motion = true,
	pending = false,
	onConfirm,
	onClose,
}: {
	symbol: string;
	stock: Stock;
	shares?: number;
	value?: number;
	motion?: boolean;
	pending?: boolean;
	onConfirm: (portion: number) => void | Promise<void>;
	onClose: () => void;
}) {
	const [portion, setPortion] = useState(0.5);
	const { custom, setCustom, chipRef, cancel: cancelCustom } = useCustomField();
	const [busy, setBusy] = useState(false);
	const s = sheets.sellConfirm;
	const held = shares ?? pickDetail.position.shares;
	const worth = value ?? pickDetail.position.value;
	const pct = custom !== null ? typedPct(custom) : null;
	const over = overHolding(pct); // 150% of a position is not a sale this sheet can make: say so, as the buy sheet does
	const frac = custom !== null ? Math.min(100, Math.max(0, pct ?? 0)) / 100 : portion;
	const valid = frac > 0 && held > 0 && !over && !pending;
	const shown = valid ? frac : 0;
	const confirm = async () => {
		if (!valid || busy) return;
		setBusy(true);
		try {
			// phone 1:5238 "Confirm sell" -> Sell success: SMART_ANIMATE 350 ms ease-out
			await run(motion, "smart", () => onConfirm(frac));
		} finally {
			setBusy(false);
		}
	};
	// phone 1:5240 "Back" -> Pick detail: Instant
	const close = () => void run(motion, "instant", onClose);
	return (
		<Modal halfPixel={false} label={s.title(symbol)} appear={motion ? "instant" : "fade"} onClose={close}>
			<SheetTitle>{s.title(symbol)}</SheetTitle>
			<StockRow stock={stock} name={stock.nameConfirm} />
			<Description>{`You hold ${shares4(held)} shares, worth ${money(worth)} today. Selling returns paper cash at today’s price.`}</Description>
			<div data-morph="ticket" className={cn(TICKET, "gap-[24px]")}>
				<div className="flex w-full flex-col items-start gap-[15px]">
					<KeyValue label={s.positionLabel} value={`${shares4(held)} shares · ${money(worth)}`} />
					<div role="group" aria-label="Sell portions" className={CHIP_ROW}>
						{s.portions.map((p, i) => (
							<AmountChip
								key={p}
								selected={custom === null && portion === p}
								labelWidth={fw(W.chip, s.portionLabels[i]!)}
								onClick={() => {
									setCustom(null);
									setPortion(p);
								}}
							>
								{s.portionLabels[i]}
							</AmountChip>
						))}
						{custom === null ? (
							<AmountChip ref={chipRef} selected={false} labelWidth={fw(W.chip, s.custom)} onClick={() => setCustom("")}>
								{s.custom}
							</AmountChip>
						) : (
							<CustomChip suffix="%" value={custom} onChange={setCustom} onCancel={cancelCustom} max={100} label="Custom portion" invalid={over} />
						)}
					</div>
					{over && <Reason>That is more than you hold. Up to 100% fits.</Reason>}
				</div>
				<BigLine before={s.youGetBack} big={money(worth * shown)} after={s.forShares(shares4(held * shown))} />
			</div>
			<Buttons>
				<SheetPrimary label={s.confirm} onClick={confirm} disabled={!valid} busy={busy} />
				<Ghost onClick={close}>{sheets.back}</Ghost>
			</Buttons>
		</Modal>
	);
}

/**
 * 2:1801 "Position closed": the sale that just happened. The frame's receipt sold the whole position; a sale that
 * leaves shares behind did not close it, so its receipt takes the buy receipt's title (2:1706 "Order filled"). The
 * page can say which it was (`closed`); otherwise the sheet reads it from the pick's route: the portion sold (no
 * portion is the frame's own receipt, the whole position) and whether any of that company is still held.
 */
export function SellSuccessSheet({
	stock,
	shares,
	stake,
	proceeds,
	pnl,
	closed,
	motion = true,
	onPrimary,
	onSecondary,
	onClose,
}: {
	stock: Stock;
	shares: number;
	stake: number;
	proceeds: number;
	pnl: number;
	closed?: boolean;
	motion?: boolean;
	onPrimary: () => void;
	onSecondary: () => void;
	onClose: () => void;
}) {
	const s = sheets.sellSuccess;
	const { symbol } = useParams({ strict: false }) as { symbol?: string };
	const { portion } = useSearch({ strict: false }) as { portion?: number };
	const live = useLive();
	const stillHeld = !!symbol && live.positions.some((p) => normalizeTicker(p.ticker) === normalizeTicker(symbol));
	const isClosed = closed ?? ((portion ?? 1) >= 1 || !stillHeld);
	const title = isClosed ? s.title : s.titlePartial;
	// 2:1825 "Back to Simulate": PUSH left 300 ms ease-out · 2:1827 "View portfolio": DISSOLVE 300 ms ease-out
	const primary = () => void run(motion, "push", onPrimary);
	const secondary = () => void run(motion, "dissolve", onSecondary);
	const close = () => void run(motion, "dissolve", onClose);
	return (
		<Modal label={title} appear={motion ? "instant" : "fade"} onClose={close}>
			<div className="flex w-full flex-col items-center gap-[14px]">
				<img alt="" src={SA.checkCircle} className="size-[47px]" />
				<SheetTitle>{title}</SheetTitle>
			</div>
			<StockRow stock={stock} name={stock.name} radius={6} />
			<Description>{`Sold ${shares4(shares)} shares from your $${Math.round(stake).toLocaleString("en-US")} stake.`}</Description>
			<div data-morph="ticket" className="flex w-full flex-col items-start gap-[12px] overflow-clip whitespace-nowrap">
				<KeyValue label={s.proceeds} value={money(proceeds)} proceeds />
				<BigLine before={s.returned} big={money(proceeds)} after={s.toCash(signedMoney(pnl))} />
			</div>
			<Buttons>
				<SheetPrimary label={s.primary} onClick={primary} />
				<Ghost success onClick={secondary}>
					{s.secondary}
				</Ghost>
			</Buttons>
		</Modal>
	);
}

/** 2:1219 "Sell NVDA?" over the portfolio (alternate frame 2:1116). */
export function PortfolioSellSheet({
	symbol,
	stock,
	shares,
	stake,
	value,
	pending = false,
	onConfirm,
	onClose,
}: {
	symbol: string;
	stock: Stock;
	shares?: number;
	stake?: number;
	value?: number;
	pending?: boolean;
	onConfirm: (portion: number) => void | Promise<void>;
	onClose: () => void;
}) {
	const [portion, setPortion] = useState(1);
	const { custom, setCustom, chipRef, cancel: cancelCustom } = useCustomField();
	const [busy, setBusy] = useState(false);
	const s = sheets.portfolioSell;
	const held = shares ?? pickDetail.position.shares;
	const staked = stake ?? pickDetail.position.stake;
	const worth = value ?? pickDetail.position.value;
	const pct = custom !== null ? typedPct(custom) : null;
	const over = overHolding(pct);
	const frac = custom !== null ? Math.min(100, Math.max(0, pct ?? 0)) / 100 : portion;
	const valid = frac > 0 && held > 0 && !over && !pending;
	const confirm = async () => {
		if (!valid || busy) return;
		setBusy(true);
		try {
			await onConfirm(frac);
		} finally {
			setBusy(false);
		}
	};
	return (
		<Modal scrim="rgba(17,14,14,0.74)" halfPixel={false} label={s.title(symbol)} appear="instant" onClose={onClose}>
			<SheetTitle>{s.title(symbol)}</SheetTitle>
			<StockRow stock={stock} name={stock.name} />
			<Description>{`You hold ${shares4(held)} shares from your $${Math.round(staked).toLocaleString("en-US")} stake.`}</Description>
			<div className={cn(TICKET, "gap-[12px]")}>
				<KeyValue label={s.positionLabel} value={money(worth)} />
				<div className="flex w-full flex-col items-start gap-[24px]">
					<div role="group" aria-label="Sell portions" className={CHIP_ROW}>
						{s.portions.map((p, i) => (
							<AmountChip
								key={p}
								selected={custom === null && portion === p}
								labelWidth={fw(W.chip, s.portionLabels[i]!)}
								onClick={() => {
									setCustom(null);
									setPortion(p);
								}}
							>
								{s.portionLabels[i]}
							</AmountChip>
						))}
						{custom === null ? (
							<AmountChip ref={chipRef} selected={false} labelWidth={fw(W.chip, s.custom)} onClick={() => setCustom("")}>
								{s.custom}
							</AmountChip>
						) : (
							<CustomChip suffix="%" value={custom} onChange={setCustom} onCancel={cancelCustom} max={100} label="Custom portion" invalid={over} />
						)}
					</div>
					{over && <Reason>That is more than you hold. Up to 100% fits.</Reason>}
					<BigLine before={s.returning} big={money(worth * (valid ? frac : 0))} after={s.toCash} />
				</div>
			</div>
			<Buttons>
				<SellButton onClick={confirm} disabled={!valid} aria-busy={busy} labelWidth={fw(W.sell, s.sell)}>
					{s.sell}
				</SellButton>
				<Ghost onClick={onClose}>{sheets.back}</Ghost>
			</Buttons>
		</Modal>
	);
}

/**
 * 2:1972 "Couldn’t place that trade" (10 · States, over Simulate home). The phone draws it without wiring; on
 * Simulate (`motion`) it follows the confirm sheet it stands in for: Try again smart-animates back, Not now is Instant.
 */
export function BuyFailedSheet({
	stock,
	motion = false,
	still = false,
	offsetY,
	scrim,
	onRetry,
	onClose,
}: { stock: Stock; motion?: boolean; still?: boolean; offsetY?: number; scrim?: string; onRetry: () => void; onClose: () => void }) {
	const retry = () => void run(motion, "smart", onRetry);
	const close = () => void run(motion, "instant", onClose);
	return (
		// `scrim`: the ticket this sheet replaces may stand on its own scrim (the My STAK-entry stock tickets' #030409 layers);
		// the prototype keeps every confirm -> result pair's scrim (1:3764 -> 1:4216), so the caller hands it on. Absent =
		// the Modal's default, as before.
		<Modal label={buyFailed.title} appear={motion || still ? "instant" : "fade"} offsetY={offsetY} scrim={scrim} onClose={close}>
			<SheetTitle>{buyFailed.title}</SheetTitle>
			<p className="whitespace-nowrap font-geist text-[12px] font-medium leading-[16px] text-[#e5484d]">{buyFailed.status}</p>
			<StockRow stock={stock} name={stock.nameConfirm} />
			<Description>{buyFailed.description}</Description>
			<Buttons>
				<SheetPrimary label={buyFailed.retry} onClick={retry} />
				<Ghost onClick={close}>{buyFailed.dismiss}</Ghost>
			</Buttons>
		</Modal>
	);
}
