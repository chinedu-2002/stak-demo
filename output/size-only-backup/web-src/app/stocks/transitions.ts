import { flushSync } from "react-dom";
import "./transitions.css";

/**
 * The prototype's transitions for state changes on the stock detail page (see transitions.css):
 * - `dissolve`: the ticket's Back and Order filled's "Keep exploring" (DISSOLVE 300 ms, ease-out);
 * - `smart`: Confirm practice buy -> Order filled (SMART_ANIMATE 350 ms, ease-out), a cross-fade of the sheet;
 * - `save`: Save / Unsave (SMART_ANIMATE 350 ms, ease-out): the page's cards keep their identity and glide to
 *   their new place and size while their content cross-fades, as Smart Animate matches same-named layers.
 */
export type StockMotion = "dissolve" | "smart" | "save";

/** The router's options for "View in My STAK" (1:4245: PUSH left, 300 ms, ease-out). */
export const PUSH_FORWARD = { types: ["stak-stock-push"] };

/** The class that marks a sheet panel whose dialog skips its own fade-in (transitions.css). */
export const SHEET_STILL = "stak-stock-sheet-still";

/**
 * The cards Smart Animate carries across Save / Unsave, by the Figma layer they stand for. Each class gets its own
 * view-transition-name only while a `save` transition runs (transitions.css), so no other transition lifts a card
 * out of the page (a lifted card would paint above an open sheet).
 */
export const MORPH = {
	back: "stak-vt-back",
	chart: "stak-vt-chart",
	intro: "stak-vt-intro",
	risk: "stak-vt-risk",
	numbers: "stak-vt-numbers",
	news: "stak-vt-news",
	cta: "stak-vt-cta",
	analyst: "stak-vt-analyst",
	compare: "stak-vt-compare",
} as const;

type ViewTransitionLike = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> };
type Update = () => Promise<void>;
type StartViewTransition = (arg: Update | { update: Update; types: string[] }) => ViewTransitionLike;

/**
 * Runs a state change as one of the prototype's transitions: a typed view transition whose old and new states are
 * the page before and after `change` (sheets included, they sit in the top layer of the same document). `change`
 * may return a promise (a URL update the new state waits for). Without the View Transitions API, or with reduced
 * motion, the change simply happens.
 */
export function runTransition(motion: StockMotion, change: () => void | Promise<unknown>) {
	const doc = document as Document & { startViewTransition?: StartViewTransition };
	const reduced = typeof window.matchMedia === "function" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
	if (typeof doc.startViewTransition !== "function" || reduced) {
		void change();
		return;
	}
	// the new state is captured once React has committed it and run its effects (a new sheet opens in one)
	const update: Update = async () => {
		let pending: void | Promise<unknown> = undefined;
		flushSync(() => {
			pending = change();
		});
		await pending;
		await new Promise<void>((resolve) => setTimeout(resolve, 0));
	};
	let t: ViewTransitionLike;
	try {
		t = doc.startViewTransition({ update, types: [`stak-stock-${motion}`] });
	} catch {
		// browsers before view-transition types: the same change with the default dissolve
		t = doc.startViewTransition(update);
	}
	// a transition cut short by the next one rejects these; the change itself has already happened
	t.ready.catch(() => {});
	t.finished.catch(() => {});
	t.updateCallbackDone.catch(() => {});
}
