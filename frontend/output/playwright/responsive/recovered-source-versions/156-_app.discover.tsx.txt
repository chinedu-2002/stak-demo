import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { toast as notify } from "sonner";
import "@/app/discover/discover.css";
import { D } from "@/app/discover/assets";
import { GhostButton } from "@/app/discover/Button";
import { DeckCard } from "@/app/discover/DeckCard";
import { DeckSkeleton } from "@/app/discover/DeckSkeleton";
import { ProgressRing } from "@/app/discover/ProgressRing";
import { deckCopy, deckHeader } from "@/app/discover/data";
import { colCentre, useSizeClass } from "@/app/FitCanvas";
import { DECK_SIZE, changeShort, companyInitial, companyName, isShowcase, SHOWCASE_CASH, useDeck, useLive } from "@/app/live";
import { stocks } from "@/app/simulate/data";
import { BuyFailedSheet } from "@/app/simulate/sheets";
import { OrderFilledSheet } from "@/app/stocks/OrderFilledSheet";
import { PracticeBuySheet } from "@/app/stocks/PracticeBuySheet";
import { PUSH_FORWARD, runTransition } from "@/app/stocks/transitions";
import { PrimaryButton } from "@/app/ui/Button";
import { cn } from "@/lib/utils";

type DeckSearch = { state?: "saved" | "buy" | "filled"; i?: number; loading?: 1 };

export const Route = createFileRoute("/_app/discover")({
	validateSearch: (s: Record<string, unknown>): DeckSearch => ({
		state: s.state === "saved" || s.state === "buy" || s.state === "filled" ? s.state : undefined,
		// kept as the 1 the URL carries: a `true` is written back as `?loading=true`, a second navigation on arrival that
		// cuts the first one's view transition short (an uncaught AbortError)
		loading: s.loading === true || s.loading === 1 || s.loading === "1" ? 1 : undefined,
		i: typeof s.i === "number" && s.i >= 0 && s.i < DECK_SIZE ? s.i : undefined,
	}),
	component: DiscoverPage,
});

type Phase = { kind: "idle" } | { kind: "buy" } | { kind: "failed" } | { kind: "filled"; shares: number; cash: number };

/**
 * "Group 1000002800": the stack's box and each card's origin in it (its top-left corner before rotation, as Figma
 * places a rotated frame; each card turns about that corner), as 2:2944 / 2:3089 stack the cards. The ticket frame
 * 2:3239 redraws the group 10px narrower and 2.2373 taller (680.5033 x 460.4639: the left and front cards 5px right and
 * 2.2373 lower, the right card 5px left and 3.7627 higher, so its arrows and buttons sit 2.2373 lower too), while the
 * wiring opens and closes the ticket Instant over the deck (1:1897 -> 1:2084, 1:2311 -> 1:1741). When two frames of
 * one screen disagree, the canonical frame the flows are built on wins (ruling of 2026-10-19): the stack keeps these
 * places while a sheet is up, so nothing under the scrim moves when the ticket opens or closes; 2:3239's 5 / 2.24px
 * residual under its scrim is documented, not matched.
 */
const STACK = { w: 690.5043, h: 458.2266, left: [35.9365, 0], center: [160.8569, 1.4951], right: [343.0453, 31.1287] } as const;

/**
 * Below 1024 (SPEC R2-R4) the same three cards, rotations and z-order are laid out on the column's width by the
 * variables discover.css derives from --stak-col (--deck-g the group's box, --deck-f / -l / -r the three cards' widths,
 * --deck-xf / -xl / -xr their lefts): on a column of 690 or more the fan is exactly 2:2944's; narrower, the side cards
 * fold in behind the front card; on a phone column the front card fills the column (R3) and the side cards show as the
 * leaning edges Figma's ±5° rotation gives them, one gutter into the margins. The front card is in flow so the box
 * grows with it; the side cards keep their authored tops. The box is a one-cell grid there: the front card shares its
 * cell with an invisible measuring copy of every other card of the deck (DeckCard `ghost`), so the cell, the front
 * card and the box are as tall as the deck's tallest card at this width, and ‹ ›, Practice buy and Learn more keep
 * one place through every card change (R10), as Figma's FIXED-height card keeps them at 1440.
 */
const COMPACT = {
	box: { width: "var(--deck-g)", minHeight: STACK.h },
	left: { left: "var(--deck-xl)", top: STACK.left[1], width: "var(--deck-l)" },
	center: { marginLeft: "var(--deck-xf)", marginTop: STACK.center[1], width: "var(--deck-f)" },
	right: { left: "var(--deck-xr)", top: STACK.right[1], width: "var(--deck-r)" },
	/** the toast keeps its place over the front card: 84.61 right of the card's left edge (2:3234 over 2:3042) */
	toast: { left: "var(--deck-toast-x)" },
} as const;

/**
 * 2:3239 centres the ticket ("Sheet" 2:3385, 480 x 464 at y 368.5) at y 600.5 of the 1024 frame, 88.5 below the
 * window's centre. Every confirm -> result pair Figma draws keeps the panel's centre (2:1421 529 -> 2:1699 528.5,
 * 2:1529 546 -> 2:1801 546.5, 2:1973 529), so the deck's Order filled and failed sheets belong there too.
 */
const TICKET_OFFSET = 88.5;

/**
 * How long "Saved to My STAK" stays up at most (the frame shows it while the saved card is in front; the page lets it
 * go on this timer, and sooner when that card leaves the front or a sheet opens over it, see the toast effect).
 */
const TOAST_MS = 2500;

const cents = (n: number) => Math.round(n * 100) / 100;

/**
 * Figma 2:2944 "Desktop · Discover deck", 2:3089 "deck · saved", 2:3239 "Deck · Practice buy confirm",
 * on today's live deck. `?i=` / `?state=saved|buy|filled` are previews for the capture harness: they
 * override what is shown without touching progress; a real action syncs the pointer and clears them.
 *
 * The flows are the prototype's (the desktop frames carry no reactions; the phone page wires the same deck, 1:1741):
 * the front card and Learn more open the stock detail at once (1:1854 / 1:1899); Save turns the chip and shows the
 * toast at once (1:1873 -> 1:1910) and the card stays in front. Saved toggles back to Save at the user's request.
 * Practice buy opens the ticket at once and its Back closes it at once (1:1897, 1:2311); Confirm
 * turns the ticket into Order filled in a 350 ms ease-out Smart Animate (1:2309); "View in My STAK" pushes My STAK
 * in (300 ms ease-out, 1:3091) and "Keep exploring" dissolves back to the deck (300 ms ease-out, 1:3093). Figma wires
 * no motion for ‹ › (2:3078 / 2:3081 have no reactions, the phone deck no pass or drag), so the card changes at once.
 *
 * Keys mirror the arrows on screen: ← is ‹ (previous) and → is › (pass, next card); ↵ opens Practice buy when no
 * control has the focus.
 */
function DiscoverPage() {
	const { state, i, loading } = Route.useSearch();
	const navigate = useNavigate();
	const live = useLive();
	const deck = useDeck();
	// phone / tablet: the stack is laid out on the column (COMPACT); from 1024 up the frame's own places (STACK)
	const size = useSizeClass();
	const compact = size === "phone" || size === "tablet";
	const [phase, setPhase] = useState<Phase>({ kind: "idle" });
	// Reuse the frame's toast pill for both save and unsave confirmations requested by the user.
	// `toastCard` remembers which card it rose over so it leaves with that card.
	const [toast, setToast] = useState<"saved" | "unsaved" | null>(null);
	const toastMessage = toast === "unsaved" ? deckCopy.unsavedToast : deckCopy.toast;
	const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
	const toastCard = useRef<string | null>(null);
	const busy = useRef(false);
	const buying = useRef(false);
	const [buyPending, setBuyPending] = useState(false);
	const ticket = useRef(0);
	const openTicket = useCallback(() => {
		ticket.current++;
		setPhase({ kind: "buy" });
	}, []);
	const mounted = useRef(true);
	useEffect(() => {
		mounted.current = true;
		return () => {
			mounted.current = false;
			ticket.current++;
			if (toastTimer.current) clearTimeout(toastTimer.current);
		};
	}, []);
	const showToast = useCallback((symbol: string, saved = true) => {
		if (toastTimer.current) clearTimeout(toastTimer.current);
		toastCard.current = symbol;
		setToast(saved ? "saved" : "unsaved");
		toastTimer.current = setTimeout(() => mounted.current && setToast(null), TOAST_MS);
	}, []);
	const dismissToast = useCallback(() => {
		if (toastTimer.current) clearTimeout(toastTimer.current);
		toastTimer.current = null;
		setToast(null);
	}, []);

	const n = deck.order.length;
	// the cards bought from today's deck (Order filled -> Keep exploring leaves each one in front, see keepExploring)
	const bought = useMemo(() => new Set(live.deck?.date === deck.date ? live.deck.bought : []), [live.deck, deck.date]);
	const previewing = i !== undefined || state !== undefined;
	const index = n === 0 ? 0 : Math.min(i ?? deck.index, n - 1);
	const centre = deck.cards[index];
	// the frames' stack: the left card (85%, nearly full size) is the next one, the right card (65%, smaller) the one after
	const left = deck.cards[index + 1];
	const right = deck.cards[index + 2];
	const centreSaved = state === "saved" || (!!centre && centre.saved);
	// "n/12" (deck.counter): 1/12 on a fresh deck (2:2944), 2/12 once that card is saved (2:3089); a preview counts its index
	const previewDecision = state === "saved" && !!centre && !deck.decided.has(centre.symbol) ? 1 : 0;
	const counter = Math.min(deck.total, Math.max(deck.counter, index + 1) + previewDecision);
	// the ring's arc marks the card in front: 2:3089 reads 2/12 once NVDA is saved, yet its arc (2:3099) is still the
	// 1/12 arc of 2:2944 (2:2954), because Save keeps NVDA in front; it grows when the deck moves on
	const position = Math.min(deck.total, index + 1);
	const price = centre?.quote?.price ?? 0;
	const ticketUp = phase.kind === "buy" || state === "buy";
	const filledUp = phase.kind === "filled" || state === "filled";
	const sheetUp = ticketUp || filledUp || phase.kind === "failed";
	// the untouched visitor's ticket shows the frames' paper cash (2:3401 "$8,800.00"); anyone else sees their own
	const showcase = isShowcase(live);
	const ticketCash = showcase ? SHOWCASE_CASH : live.cash;

	// Both confirmations leave when another card comes to the front or a sheet opens, as the saved toast does.
	const centreSymbol = centre?.symbol ?? null;
	useEffect(() => {
		if (toast && (sheetUp || centreSymbol !== toastCard.current)) dismissToast();
	}, [toast, sheetUp, centreSymbol, dismissToast]);

	// toEnd() already navigates: the effect below must not send a second navigation in the same tick
	const ending = useRef(false);
	// a finished (or metered-out) deck has its receipt instead of cards; never while a frame preview is shown
	const finished = !loading && !previewing && n > 0 && (deck.done || deck.limitReached);

	useEffect(() => {
		if (!finished || ending.current) return;
		deck.finish();
		navigate({ to: "/discover/end", search: {}, replace: true, viewTransition: false });
	}, [finished, deck.finish, navigate]);

	// the previews are the same page in another state: dropping one is not a screen change (no cross-fade)
	const clearPreview = useCallback(() => {
		if (previewing) navigate({ to: "/discover", search: {}, replace: true, viewTransition: false });
	}, [previewing, navigate]);

	// the receipt takes the deck's place in the history: a finished deck's /discover only ever opens the receipt again,
	// so Back (the page's and the browser's) goes on to where the person came from.
	const toEnd = useCallback(() => {
		ending.current = true;
		deck.finish();
		navigate({ to: "/discover/end", search: {}, replace: true, viewTransition: false });
	}, [deck.finish, navigate]);

	/** Pass ("Nav · Next" 2:3081): the next card comes to the front at once. */
	const onPass = useCallback(async () => {
		if (!centre || busy.current) return;
		busy.current = true;
		const last = index + 1 >= n;
		// passing the last card finishes the deck inside deck.pass: this handler routes to the receipt, not the effect
		if (last) ending.current = true;
		try {
			// a card bought from this deck is kept, like a saved one: › only moves past it (no pass is recorded)
			const ok = bought.has(centre.symbol) ? true : await deck.pass(centre.symbol);
			if (!mounted.current) return; // the person left meanwhile: nothing to route
			if (!ok || last) {
				toEnd();
				return;
			}
			deck.go(index + 1);
			clearPreview();
		} finally {
			busy.current = false;
		}
	}, [centre, bought, deck, index, n, toEnd, clearPreview]);

	/**
	 * Save ("Save" 2:3061): the card stays in front, the chip reads Saved and the toast shows (1:1873 -> 1:1910).
	 * The user requested a toggle: Saved removes the save and returns to Save without advancing the card.
	 */
	const onSave = useCallback(async () => {
		if (!centre || busy.current) return;
		busy.current = true; // a held → or a double-click meters one swipe, not several
		try {
			if (previewing) deck.go(index);
			if (centreSaved) {
				if (centre.saved) await deck.unsave(centre.symbol);
				if (!mounted.current) return;
				showToast(centre.symbol, false);
				clearPreview();
				return;
			}
			const ok = await deck.save(centre.symbol, price || null);
			if (!mounted.current) return;
			if (!ok) {
				toEnd();
				return;
			}
			showToast(centre.symbol);
			clearPreview();
		} catch {
			if (mounted.current) notify("Could not update My STAK. Try again.");
		} finally {
			busy.current = false;
		}
	}, [centre, centreSaved, previewing, deck, index, price, toEnd, clearPreview, showToast]);

	/** "Learn more" and a click on the front card both open its stock detail, instantly (phone wiring 1:1899 and 1:1854 -> 1:2496). */
	const openCentre = useCallback(() => {
		if (centre) navigate({ to: "/stocks/$symbol", params: { symbol: centre.symbol }, viewTransition: false });
	}, [centre, navigate]);

	/** Previous ("Nav · Previous" 2:3078): the card before comes back to the front at once. */
	const onPrevious = useCallback(() => {
		if (index === 0) return;
		if (previewing) {
			navigate({ to: "/discover", search: { i: index - 1 }, viewTransition: false });
			return;
		}
		deck.go(index - 1);
	}, [index, previewing, navigate, deck]);

	/**
	 * Confirm practice buy: the order is placed first (the ticket shows "Placing order…" meanwhile), then the ticket
	 * turns into Order filled, or into the failed sheet, inside the prototype's SMART_ANIMATE 350 ms ease-out (1:2309 ->
	 * 1:2875). The filled sheet is the confirmation (no second toast over it). Its cash continues the ticket the person
	 * confirmed: on the frames' figures that is $8,800.00 less the order (1:2875 / 2:1720 read $8,775.00 after $25).
	 */
	const confirmBuy = async (amount: number) => {
		if (!centre || buying.current) return;
		buying.current = true;
		setBuyPending(true);
		const request = ticket.current;
		const fromShowcase = showcase; // read before the order turns the visitor's numbers into their own
		let next: Phase;
		try {
			const pos = await live.actions.buy(centre.symbol, amount, price);
			if (previewing) deck.go(index);
			deck.markBought(centre.symbol);
			next = { kind: "filled", shares: pos.shares, cash: fromShowcase ? cents(SHOWCASE_CASH - pos.cost) : pos.cashAfter };
		} catch {
			next = { kind: "failed" };
		} finally {
			buying.current = false;
			if (mounted.current) setBuyPending(false);
		}
		if (!mounted.current || ticket.current !== request) return;
		runTransition("smart", () => {
			if (!mounted.current || ticket.current !== request) return;
			setPhase(next);
			if (state === "buy") clearPreview();
		});
	};

	/**
	 * "Keep exploring": the sheet dissolves back to the deck as it was (300 ms ease-out, 1:3093 -> 1:1741: the same card
	 * in front, as the Android deck keeps it too). The buy is decided (the counter reads one more, like 2:3089's 2/12
	 * over a kept card), and the person moves on with › or Save. Esc and a click on the scrim leave the same way.
	 */
	const keepExploring = () => {
		runTransition("dissolve", () => setPhase({ kind: "idle" }));
		if (state === "filled") clearPreview();
	};

	// how the focused control got the focus: a button the mouse pressed keeps it, but Enter is still the page's ↵ (the
	// hints pill's "Practice buy"), not a second press of that Pass / ‹ / › / Save; Tab hands Enter back to the control
	const pointerFocus = useRef(false);
	useEffect(() => {
		const onPointer = () => {
			pointerFocus.current = true;
		};
		const onTab = (e: KeyboardEvent) => {
			if (e.key === "Tab") pointerFocus.current = false;
		};
		window.addEventListener("pointerdown", onPointer, true);
		window.addEventListener("keydown", onTab, true);
		return () => {
			window.removeEventListener("pointerdown", onPointer, true);
			window.removeEventListener("keydown", onTab, true);
		};
	}, []);

	useEffect(() => {
		if (sheetUp) return;
		const onKey = (e: KeyboardEvent) => {
			if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return; // Alt+← is the browser's Back
			if (e.key === "ArrowLeft") {
				onPrevious();
			} else if (e.key === "ArrowRight") {
				onPass();
			} else if (e.key === "Enter") {
				const t = e.target instanceof HTMLElement ? e.target : null;
				const control = t && t !== document.body ? t.closest("button, a, input, select, textarea, [tabindex]") : null;
				// the focused control owns Enter when the keyboard took the person there; a button or link the mouse pressed does not
				if (control && !(pointerFocus.current && control.matches("button, a"))) return;
				// ↵ opens the ticket and nothing more (both layouts): the opening key must not go on to press the ticket's
				// first chip, which takes the focus as the sheet opens
				if (centre) e.preventDefault();
				if (centre) openTicket();
			} else if (e.key === "Escape") clearPreview();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [sheetUp, onPass, onPrevious, centre, clearPreview, openTicket]);

	if (loading || !deck.ready) return <DeckSkeleton />;
	// arriving on a finished deck (the rail's Discover, a reload, Back from the receipt): the effect above opens the
	// receipt; the cards it no longer has are not painted on the way
	if (finished && !ending.current) return null;

	const sheets = (
		<>
			{ticketUp && centre && (
				<PracticeBuySheet
					ticker={centre.symbol}
					name={stocks[centre.symbol]?.nameConfirm ?? companyName(centre.symbol)}
					initial={companyInitial(centre.symbol)}
					price={price}
					changeShort={centre.quote ? changeShort(centre.quote.changePercent) : centre.change.replace(" today", "")}
					cash={ticketCash}
					offsetY={TICKET_OFFSET}
					// Practice buy opens the ticket at once (1:1897 -> 1:2084)
					still
					pending={buyPending}
					// Back (and Esc, the scrim) closes it at once (1:2311 -> 1:1741)
					onClose={() => {
						ticket.current++;
						setPhase({ kind: "idle" });
						if (state === "buy") clearPreview();
					}}
					onConfirm={confirmBuy}
				/>
			)}
			{phase.kind === "failed" && centre && (
				<BuyFailedSheet
					stock={{
						name: companyName(centre.symbol),
						nameConfirm: companyName(centre.symbol),
						price,
						pct: centre.quote ? changeShort(centre.quote.changePercent) : "",
						up: (centre.quote?.changePercent ?? 0) >= 0,
						initial: companyInitial(centre.symbol),
					}}
					// it replaces the ticket inside Confirm's 350 ms Smart Animate (confirmBuy) and keeps the ticket's centre, as Figma
					// keeps every confirm -> result panel in place; its dialog's own fade-in is switched off in discover.css
					offsetY={TICKET_OFFSET}
					// "Try again" smart-animates the ticket back (the reverse of the confirm); "Not now" closes at once (sheets close Instant)
					onRetry={() => runTransition("smart", openTicket)}
					onClose={() => setPhase({ kind: "idle" })}
				/>
			)}
			{filledUp && centre && (
				<OrderFilledSheet
					ticker={centre.symbol}
					// the success sheet names the company without the ticket's period (2:1711 / 1:2875 "NVIDIA Corp")
					name={stocks[centre.symbol]?.name ?? companyName(centre.symbol)}
					initial={companyInitial(centre.symbol)}
					price={price}
					changeShort={centre.quote ? changeShort(centre.quote.changePercent) : ""}
					shares={phase.kind === "filled" ? phase.shares : price ? Math.round((25 / price) * 10000) / 10000 : 0}
					cash={phase.kind === "filled" ? phase.cash : Math.max(0, cents(ticketCash - 25))}
					// it arrives inside the confirm's 350 ms Smart Animate, so its dialog skips its own fade-in
					still
					// "View in My STAK" pushes My STAK in from the right (PUSH left, 300 ms, ease-out, 1:3091)
					onPrimary={() => navigate({ to: "/my-stak", viewTransition: PUSH_FORWARD })}
					onSecondary={keepExploring}
					onClose={keepExploring}
					// the panel keeps the ticket's place (centre 600.5 of 1024): Figma keeps every confirm -> result pair in
					// place (2:1311 Sheet y 297 -> 2:1589 y 298), so the 350 ms morph is a cross-fade, not a jump
					offsetY={TICKET_OFFSET}
				/>
			)}
		</>
	);


	return (
		// .stak-deck scopes discover.css: the deck's sheets (the ticket, Order filled, the failed order) answer no hover or
		// press, and the failed sheet skips its dialog's own fade, as every control of 2:3239 is a plain frame (no variants, no reactions).
		// The header sits 30 above the content's top (y 58 of the 1440 frame); under the phone top bar it keeps the
		// 2:2944 header's own 18.5 above its title (y 82 under the bar) instead of running into the bar (R6).
		<div className="stak-deck stak-deck-geo relative -mt-[30px] max-sm:-mt-[16px]">
			{/* always mounted, so a save is announced when the text arrives (the visual toast below is decorative) */}
			<div role="status" aria-live="polite" className="sr-only">
				{toast ? toastMessage : ""}
			</div>
			{/* the ring ends 47 before the column's edge on the frame; a compact column ends at its gutter (R3) */}
			<header className="flex h-[92px] w-full items-center justify-between pr-[47px] max-lg:pr-0">
				<div className="flex flex-col items-start gap-[6px] overflow-clip whitespace-nowrap">
					<h1 className="font-sora text-[28px] font-semibold leading-[35px] text-[#f2f6fc]">{deckHeader.title}</h1>
					<p className="font-geist text-[11px] font-medium leading-[14px] tracking-[0.88px] text-[#819abb]">{deck.theme.kicker}</p>
				</div>
				<div className="relative size-[52.8px] overflow-clip" role="status" aria-label={`${counter} of ${deck.total} cards`}>
					{/* "Ring" 2:2951: Figma's export where the frames draw it (the 1/12 arc of 2:2944 / 2:3089 / 2:3239) */}
					<ProgressRing scale={1} value={position} total={deck.total} file={position === 1 ? D.ring : undefined} />
					{/*
					 * 2:2958 "1/12" / 2:3103 "2/12": Sora 13.2, left-aligned at x 14.2158 and growing to the right. A two-figure
					 * count would run 2px into the stroke there (Figma draws none), so 10/12 to 12/12 sit on the ring's centre.
					 */}
					<p
						className={cn(
							"absolute top-[18.9879px] whitespace-nowrap font-sora text-[13.2px] leading-[17px] text-white",
							counter < 10 ? "left-[14.2158px]" : "left-1/2 -translate-x-1/2",
						)}
					>
						{counter}/{deck.total}
					</p>
				</div>
			</header>

			{/*
			 * The column ("Frame 1618869215" 2:2959) at (417, 196). 2:3089 draws its copy 0.4243 right and 0.4219 higher;
			 * Chrome snaps text baselines and box edges to whole pixels, so that nudge only moves anti-aliasing away from
			 * Figma's render (saved frame 0.183% -> 0.213% of pixels off), and the saved state keeps this geometry.
			 */}
			{/* the column is Figma's 806 at most and fills a narrower one (R3); below 1024 the shell closes the page 32 under the buttons (no padding of the page's own) */}
			<div className="mt-[46px] flex w-[806.229px] flex-col items-center gap-[64px] max-lg:w-full max-lg:max-w-[806.229px]" style={{ marginLeft: colCentre(812) }}>
				<div className="flex w-full flex-col items-center gap-[35px]">
					<div className={compact ? "relative grid" : "relative"} style={compact ? COMPACT.box : { width: STACK.w, height: STACK.h }}>
						{left && (
							<div key={left.symbol} className="absolute z-[1]" style={compact ? COMPACT.left : { left: STACK.left[0], top: STACK.left[1] }}>
								<DeckCard card={left} slot="left" saved={left.saved} fluid={compact} />
							</div>
						)}
						{right && (
							<div key={right.symbol} className="absolute z-0" style={compact ? COMPACT.right : { left: STACK.right[0], top: STACK.right[1] }}>
								<DeckCard card={right} slot="right" saved={right.saved} fluid={compact} />
							</div>
						)}
						{/* the measuring copies: every other card of the deck in the front card's cell, invisible (out of the accessibility tree, no hit test) */}
						{compact &&
							deck.cards.map(
								(card) =>
									card !== centre && (
										<div key={`${card.symbol}-ghost`} className="invisible col-start-1 row-start-1" style={COMPACT.center} aria-hidden="true">
											<DeckCard card={card} slot="center" fluid ghost />
										</div>
									),
							)}
						{centre && (
							<div key={centre.symbol} className={compact ? "relative z-[2] col-start-1 row-start-1" : "absolute z-[2]"} style={compact ? COMPACT.center : { left: STACK.center[0], top: STACK.center[1] }}>
								<DeckCard card={centre} slot="center" saved={centreSaved} onSave={onSave} onOpen={openCentre} fluid={compact} />
							</div>
						)}
					</div>
					<div className="flex items-center justify-center gap-[93px]">
						<button
							type="button"
							aria-label="Previous card"
							aria-keyshortcuts="ArrowLeft"
							onClick={onPrevious}
							// 2:2944 opens the deck with both arrows at full strength: the first card's ‹ is announced as disabled, not dimmed.
							// 2:3078 / 2:3081 are plain frames with no hover or pressed state (and no reaction), so the arrows draw none
							aria-disabled={index === 0 || undefined}
							className="flex size-[40px] cursor-pointer items-center justify-center overflow-clip rounded-[20px] bg-[#192238]"
						>
							<img alt="" src={D.chevron} className="size-[22px]" />
						</button>
						<button
							type="button"
							aria-label="Pass, next card"
							aria-keyshortcuts="ArrowRight"
							onClick={onPass}
							className="flex size-[40px] rotate-180 cursor-pointer items-center justify-center overflow-clip rounded-[20px] bg-[#192238]"
						>
							<img alt="" src={D.chevron} className="size-[22px]" />
						</button>
					</div>
				</div>
				<div className="flex w-[320px] flex-col items-center gap-[11px] max-lg:w-full max-lg:max-w-[320px]">
					{/* 2:3085 / 2:3087: plain frames with no hover or pressed state (the canon draws none) */}
					<PrimaryButton onClick={() => centre && openTicket()} disabled={!centre} aria-keyshortcuts="Enter">
						{deckCopy.practiceBuy}
					</PrimaryButton>
					<GhostButton onClick={openCentre} disabled={!centre}>
						{deckCopy.learnMore}
					</GhostButton>
				</div>
			</div>

			{/*
			 * 2:3234 "Toast": over the front card (z above its z-2), its rotated box at y 170 like the frame. Figma turns
			 * it 2.1456° counter-clockwise and gives it a GLASS effect (radius 0, refraction 0.15, depth 12, light 246° at
			 * 0.5, dispersion 0.21): no frost, only the light it catches, drawn here as Figma's render reads (probed on
			 * 2:3089 against the flat fill): a bright rim on each rounded end, a faint one along the top edge, the body a
			 * touch lighter towards the top and the right end, darker at the left end. The refraction of the card's edge
			 * through the pill has no CSS equivalent and is left out. It appears at once, as the phone's Save edge
			 * (1:1873 -> 1:1910) is instant, and it is never painted under a sheet (2:3239 / 1:2084 draw no toast; the
			 * saved preview keeps it for the frame it stands for, and the toast effect above ends a raised one).
			 */}
			{(state === "saved" || toast) && !sheetUp && (
				<div
					className="absolute top-[112.01px] z-[3] flex h-[44.963px] w-[161.348px] items-center justify-center"
					style={compact ? COMPACT.toast : { left: colCentre(812, 303.33) }}
					aria-hidden="true"
				>
					<div
						data-deck-toast=""
						className="flex shrink-0 rotate-[-2.1456deg] items-center gap-[9px] overflow-clip rounded-[18px] px-[16px] py-[11px]"
						style={{
							background:
								"linear-gradient(180deg, rgba(255,255,255,0.005) 0%, rgba(255,255,255,0) 55%), linear-gradient(90deg, rgba(0,0,0,0.09) 0%, rgba(0,0,0,0) 6%, rgba(255,255,255,0) 90%, rgba(255,255,255,0.008) 100%), rgba(36,43,61,0.48)",
							boxShadow: "inset 1px 0 0 rgba(255,255,255,0.17), inset -1px 0 0 rgba(255,255,255,0.11), inset 0 1px 0 rgba(255,255,255,0.012)",
						}}
					>
						<img alt="" src={toast === "unsaved" ? D.bookmark : D.toastBookmark} className="size-[17px] shrink-0" />
						<p className="w-[calc-size(fit-content,round(up,size,1px))] whitespace-nowrap font-geist text-[12px] font-medium leading-[16px] text-white">{toastMessage}</p>
					</div>
				</div>
			)}

			{sheets}
		</div>
	);
}
