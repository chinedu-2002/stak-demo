import { createFileRoute, useCanGoBack, useNavigate, useRouter } from "@tanstack/react-router";
import { useEffect, useRef } from "react";
import "@/app/discover/discover.css";
import { D } from "@/app/discover/assets";
import { BackCrumb } from "@/app/discover/BackCrumb";
import { GhostButton } from "@/app/discover/Button";
import { ProgressRing } from "@/app/discover/ProgressRing";
import { endOfDeck } from "@/app/discover/data";
import { colCentre, fillHeight } from "@/app/FitCanvas";
import { DECK_SIZE, useDeck, useLive } from "@/app/live";
import { PrimaryButton } from "@/app/ui/Button";
import { cn } from "@/lib/utils";

type EndSearch = { preview?: 1 };

export const Route = createFileRoute("/_app/discover_/end")({
	validateSearch: (s: Record<string, unknown>): EndSearch => ({
		// kept as the 1 the URL carries: a `true` is written back as `?preview=true`, a second navigation on arrival that
		// cuts the first one's view transition short (an uncaught AbortError)
		preview: s.preview === true || s.preview === 1 || s.preview === "1" ? 1 : undefined,
	}),
	component: EndOfDeckPage,
});

/**
 * Figma 2:3422 "Desktop · End of deck": the receipt of today's deck (seen · saved · bought); `?preview=1` shows the frame's numbers.
 * It is the only state Figma draws, so only a finished deck has it: before that, Discover is the deck itself and this
 * address hands over to it (a typed URL, an older notification). Every way out is an instant hop, as the phone page
 * wires the same receipt (1:2444): "Practice buy your saves" -> Simulate (1:2489), "Review saves in My STAK" -> My STAK
 * (1:2491), "Swipe today's deck again" -> the same deck's first run (1:2493 -> 1:1741). The desktop Back has no wiring of
 * its own: it goes back to where the person came from, or to Home when there is nowhere to go back to (the finished
 * deck's own page would only open this receipt again).
 */
function EndOfDeckPage() {
	const navigate = useNavigate();
	const router = useRouter();
	const canGoBack = useCanGoBack();
	const { preview } = Route.useSearch();
	const live = useLive();
	const deck = useDeck({ quotes: false }); // the receipt reads progress only
	// "Swipe today's deck again" clears the deck on its way out: that is a departure, not an unfinished deck to redirect
	const leaving = useRef(false);
	const finished = deck.ready && deck.done;

	useEffect(() => {
		if (preview || leaving.current || !deck.ready || deck.done) return;
		navigate({ to: "/discover", search: {}, replace: true, viewTransition: false });
	}, [preview, deck.ready, deck.done, navigate]);

	if (!preview && !finished) return null;

	const progress = live.deck;
	const seen = preview ? DECK_SIZE : Math.min(DECK_SIZE, deck.decided.size);
	const saved = preview ? 7 : (progress?.saved.length ?? 0);
	const bought = preview ? 2 : (progress?.bought.length ?? 0);
	// a deck the daily swipe limit closed early is finished with fewer than twelve decisions; its ring shows that share
	const whole = seen >= DECK_SIZE;
	const receipt = [
		{ label: "Seen", value: String(seen) },
		{ label: "Saved", value: String(saved) },
		{ label: "Bought", value: String(bought) },
	];
	return (
		// the page is the frame (1024 tall, the window's height when taller) under the shell's 88px top padding. Below 1024
		// (SPEC R6, CORE-API section 4) the 1024 band gives way: the page is as tall as the receipt, nothing scrolls into
		// blank space. On a tablet Back keeps Figma's place in the 88-px top band and the receipt is centred in the window
		// as Figma's CENTER constraint and the 1024+ rule place it (the root's own top padding, discover.css: a child
		// margin would collapse through this root and carry Back down with it); on a phone the frame's absolute places
		// give way to the reading order: Back at the top, the receipt column under it (the phone frame 1:2444 orders it
		// the same way: title, ring, receipt, buttons, link).
		<div className="stak-deck-end relative max-lg:h-auto!" style={{ height: `calc(${fillHeight} - 88px)` }}>
			<BackCrumb
				crumb={endOfDeck.crumb}
				onBack={() => {
					// 2:3453 carries no reaction and the phone receipt has no Back: it leaves to where the person came from. When the
					// receipt was the visit's first page (a reload, a typed address, a notification), the finished deck's own
					// page would only open this receipt again, so Back goes to Home, where the deck is entered from (2:414's deck card).
					if (canGoBack) router.history.back();
					else navigate({ to: "/home", viewTransition: false });
				}}
				// 2:3453 at y 44 of the frame, 38 into the column: the desktop's 88-px top band. The phone top bar covers that band,
				// so on a phone the crumb is in flow at the column's left (R6)
				className="absolute left-[38px] top-[-44px] max-sm:static"
			/>
			{/*
			 * 2:3424 "Receipt column" is constrained CENTER / CENTER: its centre stays 40px right of the frame's and 0.1px
			 * below it, so a taller window keeps it in the middle (top 251 of 1024 = 163 under the padding). Below 1024 it is
			 * in flow, as wide as the column at most and centred in it (R3: a block centred in the frame stays centred): on
			 * a tablet under the root's own top padding (the window centring, discover.css), on a phone one receipt gap
			 * under the crumb.
			 */}
			<div
				data-receipt=""
				className="absolute top-[calc(50%-305px)] flex w-[480px] flex-col items-center gap-[40px] overflow-clip max-lg:static max-lg:mx-auto max-lg:w-full max-lg:max-w-[480px] max-sm:mt-[40px]"
				style={{ left: colCentre(480, -63) }}
			>
				<div className="relative size-[79.2px] overflow-clip" role="img" aria-label={`${seen} of ${DECK_SIZE} cards`}>
					{/* "Completion ring" 2:3425: the full ring is Figma's export of 2:3426 */}
					<ProgressRing scale={1.5} value={seen} total={DECK_SIZE} file={whole ? D.ringDone : undefined} />
					{/* 2:3431 "12/12": Sora 19.8, left-aligned at x 14.3996; a shorter count sits on the ring's centre */}
					<p
						aria-hidden="true"
						className={cn(
							"absolute top-[28.4818px] whitespace-nowrap font-sora text-[19.8px] leading-[25px] text-white",
							whole ? "left-[14.3996px]" : "left-1/2 -translate-x-1/2",
						)}
					>
						{seen}/{DECK_SIZE}
					</p>
				</div>
				<h1 className="whitespace-nowrap font-sora text-[28px] font-semibold leading-[35px] text-[#f2f6fc]">{endOfDeck.title}</h1>
				{/* 2:3433: Figma sets this line LEFT-aligned in its 400px box (x 560), not centred */}
				<p className="w-[400px] text-left font-geist text-[13px] leading-[17px] text-[#819abb] max-lg:w-full max-lg:max-w-[400px]">{endOfDeck.body}</p>
				{/* 2:3434 ... 2:3443: three 150-wide tiles 12 apart (474); on a narrower column they share its width (R3 / R7) */}
				<div className="flex items-start gap-[12px] overflow-clip whitespace-nowrap max-lg:w-full max-lg:max-w-[474px]">
					{receipt.map((r) => (
						<div key={r.label} className="flex h-[60px] w-[150px] flex-col items-center gap-[2px] overflow-clip rounded-[12px] bg-[#181f30] py-[12px] max-lg:w-auto max-lg:flex-1">
							<p className="font-geist text-[11px] leading-[14px] text-[#819abb]">{r.label}</p>
							<p className="font-sora text-[20px] font-semibold leading-[25px] text-[#f2f6fc]">{r.value}</p>
						</div>
					))}
				</div>
				<div className="flex flex-col items-start max-lg:w-full max-lg:items-center">
					<div className="flex w-[320px] flex-col items-center gap-[11px] max-lg:w-full max-lg:max-w-[320px]">
						{/* 2:3446 / 2:3448 / 2:3451 are plain frames and texts with no hover or pressed state (the canon draws none) */}
						<PrimaryButton onClick={() => navigate({ to: "/simulate", viewTransition: false })}>
							{endOfDeck.primary}
						</PrimaryButton>
						<GhostButton onClick={() => navigate({ to: "/my-stak", viewTransition: false })}>{endOfDeck.secondary}</GhostButton>
					</div>
				</div>
				<button
					type="button"
					onClick={() => {
						leaving.current = true;
						// 1:2493 -> 1:1741 "first run", instant: the SAME deck again from its first card (NVDA in front, 1/12, the same
						// kicker). deck.restart() replays today's twelve cards in their order and theme with the run's decisions
						// cleared. The receipt's history entry is replaced: the fresh deck's Back goes on to where the person came
						// from, not to a receipt of a deck that is no longer finished.
						deck.restart();
						navigate({ to: "/discover", search: {}, replace: true, viewTransition: false });
					}}
					className="cursor-pointer whitespace-nowrap font-geist text-[12px] font-medium leading-[16px] text-[#819abb]"
				>
					{endOfDeck.again}
				</button>
			</div>
		</div>
	);
}
