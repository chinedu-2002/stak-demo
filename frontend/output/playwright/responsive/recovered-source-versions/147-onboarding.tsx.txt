import { fillHeight } from "@/app/FitCanvas";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { type CSSProperties, useCallback, useEffect, useRef, useState } from "react";
import { GRADIENT, PrimaryButton } from "@/app/ui/Button";
import { BrandCard } from "@/app/onboarding/BrandCard";
import { BackControl, HeroBox, OnboardingChrome, pinTop, STEP_TITLE_FOCUS, StepHeading } from "@/app/onboarding/Chrome";
import { EXAMPLE_DEFAULT_RISK, ExampleStepCard } from "@/app/onboarding/ExampleCard";
import { backWithMotion, DISSOLVE, PREPARING_MS, PUSH_BACK, PUSH_FORWARD, type ViewTransition } from "@/app/onboarding/motion";
import { GOAL_ICONS, OptionMatrix, RISK_ICONS } from "@/app/onboarding/OptionMatrix";
import { SwipeCards } from "@/app/onboarding/SwipeCards";
import { FracFill, FracLabel, onFraction } from "@/app/onboarding/subpixel";
import {
	BRANDS,
	DEFAULT_BRAND_PICKS,
	DEFAULT_GOAL,
	DEFAULT_RISK,
	GOALS,
	PROFILE_DEFAULT_NAME,
	PROFILE_NAME_MAX,
	RISK_STYLE,
	RISKS,
	TASTE_BARS,
} from "@/app/onboarding/data";
import { warmCatalog } from "@/app/live/catalog";
import type { Preferences } from "@/app/live/guest";
import { useLive } from "@/app/live/store";
import { useAccount } from "@/context/AccountContext";
import { trackEvent, updateProfile } from "@/lib/api";
import { logEvent } from "@/lib/firebase";
import { useAuth } from "../context/AuthContext";
import { toast } from "sonner";
import { getLocalDateKey } from "@/lib/utils";
import "@/app/onboarding/responsive.css";

/** Welcome's Back marks its landing-page entry, so the landing page lets a signed-in first-run person stay (welcome.tsx). */
declare module "@tanstack/history" {
	interface HistoryState {
		fromOnboarding?: boolean;
		onboardingPreviousStep?: number;
		onboardingEditFromProfile?: boolean;
	}
}

/** Profile › Taste & risk sends `edit=taste|goal|risk` (its "Retake the taste quiz" / "Change" rows): the step that asks that question. */
type EditTarget = "taste" | "goal" | "risk";
const EDIT_STEP: Record<EditTarget, number> = { taste: 2, goal: 4, risk: 5 };

/** A switch in the URL: `=1` or `=true`, kept in the form it arrived in (see `flag`). */
type Flag = 1 | true;
type OnboardingSearch = { step: number; hold?: Flag; preview?: Flag; variant?: "example"; edit?: EditTarget };

/**
 * `preview=1` and `preview=true` (and `hold`) are both accepted and each stays as it came: a value normalised to the other
 * form made the router rewrite the URL on load, a second navigation that cut the entry view transition short (the audit
 * routes and the Taste & risk links send `=1`).
 */
const flag = (v: unknown): Flag | undefined => (v === true ? true : v === 1 || v === "1" ? 1 : undefined);

/** Figma's auto-width text boxes are whole pixels wide: a text whose frame width is not fixed, rounded up like Figma's. */
const FIGMA_W = "calc-size(fit-content, round(up, size, 1px))";

/**
 * The document title of each step, named by what the screen itself shows (its step label, or 06's heading). The root
 * titles /onboarding "Welcome · STAK" and keeps that while only the search changes, so without these every step read
 * the same; the EXAMPLE card (00 References 2:6664) prints its own "STEP 5 OF 9".
 */
const STEP_TITLES: Record<number, string> = {
	1: "Welcome",
	2: "Step 2 of 6 · Welcome",
	3: "Step 3 of 6 · Welcome",
	4: "Step 4 of 6 · Welcome",
	5: "Step 5 of 6 · Welcome",
	6: "Building your first deck · Welcome",
	7: "Step 6 of 6 · Welcome",
	8: "Last step · Welcome",
};
const EXAMPLE_TITLE = "Step 5 of 9 · Welcome";

/** A left offset in the 1440 frame, kept relative to the window's centre (the steps are centred compositions). */
const fromCentre = (x: number) => `calc(50% ${x < 720 ? "-" : "+"} ${Math.abs(720 - x)}px)`;

/**
 * Where the 1024 band of a step sits in a taller window, from the constraints of its content (read 2026-10-18): 01, 04,
 * 05, 06, 07 and 08 centre it (CENTER/CENTER: 2:5711, 2:6048, 2:6120, 2:6166, 2:6228, 2:6289), so the band is centred
 * and the top chrome subtracts it (pinTop); 02 and 03 pin it to the top (MIN/MIN: 2:5777, 2:5780, 2:5890, 2:5893), as
 * every layer of the EXAMPLE card 2:6664 is, so their band stays at the top with --stak-band 0 inside it, and the page
 * grows below (the approved "taller windows: the page grows" rule).
 */
const CENTRED_BAND: CSSProperties = { top: "var(--stak-band, 0px)" };
const TOP_BAND = { top: 0, "--stak-band": "0px" } as CSSProperties;

/**
 * Where the frames put the primary buttons that sit off whole pixels (x / y in the 1440 frame): Get started 2:5746, 03's
 * Continue 2:6018 (the deck group's 460.4639 height carries the fraction), 04 / 05's Continue 2:6090 / 2:6160, Lets go!
 * 2:6266 and Proceed to home 2:6305. Each is drawn there, edges and glow included (onFraction), its label on its row.
 */
const AT = {
	getStarted: [500.5, 823.7],
	swipeContinue: [500, 888.4639],
	matrixContinue: [500, 746.5],
	letsGo: [500, 757.5],
	proceed: [500, 735.5],
} as const;

/**
 * The canon's fill as one layer: its top gradient alone. Figma masks the composite of a frame's fills once (the opaque
 * gradient over #2c9dbc is the gradient), but Chrome clips each CSS background layer through the rounded corner on its
 * own, so on a fractional edge the two layers are anti-aliased twice: the half-pixel top row of 04's Continue measured
 * (53,87,106) where one layer paints (88,122,140), the half coverage Figma gives it (headless Chrome, 2026-10-18).
 * Identical everywhere inside the button.
 */
const ONE_LAYER = GRADIENT.includes("), linear-gradient(") ? GRADIENT.slice(0, GRADIENT.indexOf("), linear-gradient(") + 1) : GRADIENT;
/** A canon button drawn on its fractional place (AT): edges, ring and glow there, one fill layer. */
const onFractionButton = (at: readonly [number, number]): CSSProperties => ({ ...onFraction(at[0], at[1]), backgroundImage: ONE_LAYER });

export const Route = createFileRoute("/onboarding")({
	validateSearch: (search: Record<string, unknown>): OnboardingSearch => {
		const n = Number(search.step);
		const edit = search.edit === "taste" || search.edit === "goal" || search.edit === "risk" ? search.edit : undefined;
		return {
			// an edit always opens on the step that asks its question
			step: edit ? EDIT_STEP[edit] : Number.isInteger(n) && n >= 1 && n <= 8 ? n : 1,
			// hold=1 freezes the Preparing-deck step (no auto-advance), preview=1 skips the sign-in guards
			hold: flag(search.hold),
			preview: flag(search.preview),
			// variant=example: the risk step as the centered card of 00 References 2:6664
			variant: search.variant === "example" ? "example" : undefined,
			edit,
		};
	},
	component: OnboardingPage,
});

/**
 * Figma 01 · Onboarding, steps 1-8 (2:5710 … 2:6271), driven by ?step=. The completion writes of the
 * previous onboarding page (preferences, deck reset, onboardingCompleted + claim refresh) run once
 * on the Preparing-deck step, exactly where the old flow ran them.
 *
 * Screen changes follow the prototype's wiring of these screens (phone section 1:179; the desktop frames carry none):
 * forward PUSH LEFT 0.3 s, Back PUSH RIGHT 0.3 s, Preparing deck -> Taste reveal DISSOLVE 0.35 s after 1.8 s.
 */
function OnboardingPage() {
	const { step, hold, preview, variant, edit } = Route.useSearch();
	const { user, loading, onboardingCompleted: claimsOnboardingCompleted, refreshClaims } = useAuth();
	const { account, accountLoading, updatePreferences, updateDeckOrder, updateLastBriefDate } = useAccount();
	const navigate = useNavigate();
	const router = useRouter();
	const live = useLive();
	useEffect(warmCatalog, []); // the catalog arrives during the steps, before /home needs it
	const hasProgressed = useRef(false);
	/**
	 * `edit`: Profile › Taste & risk opened one question for an onboarded account or the demo persona. The step starts on
	 * the saved answers, Continue saves that one answer through live.actions.setPreferences and returns to the profile
	 * page, Back returns without saving. Nothing else changes: a new user never carries `edit`, so the sign-in guards,
	 * the step order and the completion writes of the first run run exactly as before.
	 */
	const editing = edit !== undefined;

	const [picks, setPicks] = useState<string[]>(DEFAULT_BRAND_PICKS);
	const [goal, setGoal] = useState<string>(DEFAULT_GOAL);
	// each frame starts on its own selection: the matrix on "Sell some", the example card on "A little drama"
	const [risk, setRisk] = useState<string>(variant === "example" ? EXAMPLE_DEFAULT_RISK : DEFAULT_RISK);
	const [name, setName] = useState(PROFILE_DEFAULT_NAME);
	const saving = useRef(false);
	const [savingAnswer, setSavingAnswer] = useState(false);
	const [prepared, setPrepared] = useState(false);
	const [preparingDelayOver, setPreparingDelayOver] = useState<number | null>(null);
	const preparingVisit = useRef(0);
	const preparation = useRef<Promise<void> | null>(null);
	const preparationKey = useRef("");

	// an edit opens on the person's saved answers, once the live state has them
	const seeded = useRef(false);
	useEffect(() => {
		if (!editing || !live.ready || seeded.current) return;
		seeded.current = true;
		const saved = live.preferences;
		if (saved.onboardingSwipes?.length) setPicks(saved.onboardingSwipes.filter((id) => BRANDS.some((b) => b.id === id)));
		if (saved.goal && GOALS.some((g) => g.id === saved.goal)) setGoal(saved.goal);
		if (saved.familiarity && RISKS.some((r) => r.id === saved.familiarity)) setRisk(saved.familiarity);
	}, [editing, live.ready, live.preferences]);
	/**
	 * Back to Taste & risk the way the person came: Taste & risk pushed this step, so the edit's own entry is popped (with
	 * the push-right of every Back) instead of a new Taste & risk entry being pushed on top of it; the browser's Back from
	 * Taste & risk then leads to the page before it, never into the question again. Opened with nothing behind it in this
	 * tab (a pasted link), the edit is replaced by Taste & risk.
	 */
	const returnToProfile = useCallback(() => {
		if (router.history.canGoBack() && router.history.location.state.onboardingEditFromProfile) backWithMotion(router, PUSH_BACK);
		else navigate({ to: "/profile/taste-risk", replace: true, viewTransition: PUSH_BACK });
	}, [router, navigate]);
	/** The edit's Continue: save the one answer the step asked, then back to Taste & risk (the way the person came). */
	const saveEdit = useCallback(
		async (prefs: Partial<Preferences>) => {
			if (saving.current) return;
			saving.current = true;
			setSavingAnswer(true);
			try {
				await live.actions.setPreferences(prefs);
				returnToProfile();
			} catch {
				toast.error("Could not save your answer. Try again.");
			} finally {
				saving.current = false;
				setSavingAnswer(false);
			}
		},
		[live.actions, returnToProfile],
	);

	const goTo = useCallback(
		(next: number, viewTransition: ViewTransition | false, replace = false) => {
			hasProgressed.current = true;
			// a preview walk-through stays a preview (the harness opens the frames signed out); hold only freezes one capture
			navigate({
				to: "/onboarding",
				search: { step: next, ...(variant ? { variant } : {}), ...(preview ? { preview } : {}) },
				state: (previous) => ({ ...previous, onboardingPreviousStep: replace ? previous.onboardingPreviousStep : step }),
				viewTransition,
				replace,
			});
		},
		[navigate, variant, preview, step],
	);
	const forward = useCallback((next: number) => goTo(next, PUSH_FORWARD), [goTo]);
	const back = useCallback(() => {
		// an edit's Back leaves the answer as it was and returns to Taste & risk
		if (editing) returnToProfile();
		// prototype: Back on the Taste reveal returns to the Risk matrix, skipping the Preparing step (1:704 -> 1:570)
		else if (step > 1) {
			const previousStep = step === 7 ? 5 : step - 1;
			if (router.history.canGoBack() && router.history.location.state.onboardingPreviousStep === previousStep) backWithMotion(router, PUSH_BACK);
			else goTo(previousStep, PUSH_BACK, true);
		}
		// Welcome's Back (2:5749) carries no reaction and the phone Welcome 1:180 has none: it goes to the web's entry page
		// with the push-right motion, as Sign up's Back does (coordinator ruling 10:15); the session is never ended from
		// here. The history-state mark tells the landing page not to forward a signed-in first-run person straight back
		// (user ruling 2026-10-18: option A, the landing page's redirect yields to this Back)
		else navigate({ to: "/welcome", viewTransition: PUSH_BACK, state: (prev) => ({ ...prev, fromOnboarding: true }) });
	}, [editing, returnToProfile, step, goTo, navigate, router]);

	// Guards from the previous onboarding page: no session -> sign in; already onboarded -> home. An edit from Taste & risk
	// belongs to an onboarded account or the demo persona, so it passes them like a preview.
	useEffect(() => {
		if (preview || editing || loading) return;
		if (!user) navigate({ to: "/login" });
	}, [preview, editing, user, loading, navigate]);
	useEffect(() => {
		if (preview || editing || loading || !user || hasProgressed.current) return;
		if (claimsOnboardingCompleted) navigate({ to: "/home", replace: true });
	}, [preview, editing, loading, user, claimsOnboardingCompleted, navigate]);
	useEffect(() => {
		if (preview || editing || loading || accountLoading || !user || hasProgressed.current) return;
		if (account?.onboardingCompleted === true) navigate({ to: "/home", replace: true });
	}, [preview, editing, loading, accountLoading, user, account, navigate]);

	// Wait for the actual account writes as well as the prototype's minimum preparing interval.
	useEffect(() => {
		if (step !== 6) return;
		let active = true;
		setPrepared(false);
		if (preview || !user) {
			setPrepared(true);
			return;
		}
		const key = JSON.stringify([user.uid, picks, goal, risk]);
		if (preparationKey.current !== key) { preparationKey.current = key; preparation.current = null; }
		if (!preparation.current) {
			const prefs = { interests: [] as string[], familiarity: risk, onboardingSwipes: picks, goal };
			preparation.current = (async () => {
				sessionStorage.removeItem("stak-deck-order");
				await Promise.all([updatePreferences(prefs), updateDeckOrder([]), updateLastBriefDate(getLocalDateKey())]);
				await updateProfile({ onboardingCompleted: true, preferences: prefs });
				await refreshClaims();
				logEvent("onboarding_complete", { brands: picks, goal, risk });
				trackEvent("onboarding_complete", { brands: picks, goal, risk }).catch(() => {});
			})();
		}
		preparation.current.then(() => { if (active) setPrepared(true); }).catch(() => {
			preparation.current = null;
			if (!active) return;
			toast.error("Could not prepare your deck. Please try again.");
			goTo(5, PUSH_BACK, true);
		});
		return () => { active = false; };
	}, [step, user, preview, picks, goal, risk, refreshClaims, updatePreferences, updateDeckOrder, updateLastBriefDate, goTo]);
	/**
	 * …and the wait itself, in an effect of its own: refreshClaims changes identity when the claims refresh above lands
	 * (AuthContext re-renders), and in the writes' effect that restarted the 1.8 s. 1:635: AFTER_TIMEOUT 1.8 s, then
	 * DISSOLVE 0.35 s ease-out to the Taste reveal. The bar keeps the frame's 260px width because Figma supplies no fill
	 * animation. `replace`: nothing in the prototype returns to this screen (07's Back goes
	 * to 05, 1:704), so the browser's Back from 07 skips it too instead of landing on a screen that moves on by itself.
	 * hold=1 freezes the frame for captures.
	 */
	useEffect(() => {
		if (step !== 6 || hold) return;
		const visit = ++preparingVisit.current;
		setPreparingDelayOver(null);
		const t = setTimeout(() => setPreparingDelayOver(visit), PREPARING_MS);
		return () => {
			clearTimeout(t);
		};
	}, [step, hold]);
	useEffect(() => {
		if (step === 6 && !hold && prepared && preparingDelayOver === preparingVisit.current) goTo(7, DISSOLVE, true);
	}, [step, hold, prepared, preparingDelayOver, goTo]);

	/**
	 * A step change moves the keyboard focus to the new step's heading: the control that moved on (Continue, Back, Get
	 * started) is gone with its step, so focus fell to <body> and a screen reader announced nothing. The title follows
	 * the step too; it is set a frame later, after the root's own title effect, which runs after this one when the route
	 * is entered. The first screen of a visit keeps the page's focus as it arrived.
	 */
	const bandRef = useRef<HTMLDivElement>(null);
	const shownStep = useRef<string | null>(null);
	useEffect(() => {
		const key = `${step}${variant ?? ""}`;
		if (shownStep.current !== null && shownStep.current !== key) {
			bandRef.current?.querySelector<HTMLElement>("[data-step-title]")?.focus({ preventScroll: true });
		}
		shownStep.current = key;
		const title = variant === "example" && step === 5 ? EXAMPLE_TITLE : STEP_TITLES[step];
		const frame = requestAnimationFrame(() => {
			document.title = `${title} · STAK`;
		});
		return () => cancelAnimationFrame(frame);
	}, [step, variant]);

	const togglePick = (id: string) => setPicks((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]));
	const topAnchored = step === 2 || step === 3 || (step === 5 && variant === "example");

	return (
		<div data-onboarding-step={step} className="stak-figma stak-onboarding relative w-full overflow-clip bg-[#0a1020] font-geist antialiased" style={{ minHeight: fillHeight }}>
			{/*
			 * The 1024 band of the frame: centred in taller windows, or kept at the top where the frame pins its content there
			 * (TOP_BAND). Its own compositing layer: Chrome on Windows draws text in the page's opaque root layer with coloured
			 * sub-pixel (LCD) edges, heavier than Figma's grayscale text, and the app's opacity-0.999 text rule does not reach
			 * every text here; in a transparent layer all of it is grayscale.
			 */}
			<div ref={bandRef} className="onboarding-band absolute left-0 h-[1024px] w-full will-change-transform" style={topAnchored ? TOP_BAND : CENTRED_BAND}>
				{step === 1 && (
					<>
						<BackControl className="onboarding-back absolute left-[60px]" style={{ top: pinTop(96) }} onClick={back} />
						{/* 2:5711 at 404 / 116.5, 633 wide */}
						<div className="onboarding-section absolute top-[116.5px] flex w-[633px] flex-col items-center gap-[48px] max-lg:max-w-[633px]" style={{ left: fromCentre(404) }}>
							<HeroBox frame="welcome" />
							<div className="flex w-full flex-col items-center gap-[70px]">
								<div className="flex w-full flex-col items-center gap-[14px] overflow-clip">
									<h1 {...STEP_TITLE_FOCUS} className="h-[43px] w-[633px] whitespace-nowrap font-sora text-[34px] font-semibold leading-[43px] text-[#f2f6fc] outline-none">
										Find stocks you actually understand.
									</h1>
									<p className="h-[40px] w-[620px] text-center font-geist text-[15px] leading-[20px] text-[#819abb]">
										STAK turns brands you already know into simple, clear stock ideas, so you can invest with confidence.
									</p>
								</div>
								<div className="flex w-[440px] flex-col items-center gap-[17px]">
									{/* 2:5746 at 500.5 / 823.7: drawn there, edges and all (onFraction); the label keeps its pixel row */}
									<PrimaryButton onClick={() => forward(2)} style={onFractionButton(AT.getStarted)}>
										<Label w={75} at={AT.getStarted}>
											Get started
										</Label>
									</PrimaryButton>
									<p className="h-[14px] w-full text-center font-geist text-[11px] leading-[14px] text-[#819abb]">Takes about a minute</p>
								</div>
							</div>
						</div>
					</>
				)}

				{step === 2 && (
					<>
						<OnboardingChrome label="STEP 2 OF 6" labelX={1308} logoText="early" progress={2} onBack={back} />
						<StepHeading
							className="absolute top-[170px]"
							style={{ left: fromCentre(454) }}
							title="Which brands do you know or use?"
							titleW={532}
							subtitle="Pick a few. STAK uses this to learn what feels familiar to you."
							subW={387}
						/>
						<div className="onboarding-section absolute top-[320px] flex w-[960px] flex-col items-center gap-[90px] max-lg:max-w-[960px]" style={{ left: fromCentre(240) }}>
							{/* the grid clips like Figma's frame, and reaches the focus ring's 4px further while a tile shows it */}
							<div className="onboarding-brands relative h-[268px] w-full overflow-clip has-[:focus-visible]:[overflow-clip-margin:4px]">
								{BRANDS.map((b, i) => (
									<BrandCard key={b.id} brand={b} selected={picks.includes(b.id)} onToggle={() => togglePick(b.id)} index={i} />
								))}
							</div>
							<div className="flex w-[440px] flex-col items-center gap-[17px]">
								<PrimaryButton onClick={() => (editing ? saveEdit({ onboardingSwipes: picks }) : forward(3))} disabled={picks.length === 0}>
									{/* "Continue · 5 picked" 2:5860 is a HUG text box (its run rounded up: 126 at x 657), centred by the button's
									    auto layout: the canon gives the bare label Figma's 126 for the frame's count and the run rounded up for
									    every other count, so each one is centred as Figma's auto layout centres it */}
									{`Continue · ${picks.length} picked`}
								</PrimaryButton>
								<p className="h-[14px] w-full text-center font-geist text-[11px] leading-[14px] text-[#819abb]">You can change this later</p>
							</div>
						</div>
					</>
				)}

				{step === 3 && (
					<>
						<OnboardingChrome label="STEP 3 OF 6" labelX={1308} logoText="early" progress={3} onBack={back} />
						<StepHeading
							className="absolute top-[170px]"
							style={{ left: fromCentre(554) }}
							title="Now try a few swipes."
							titleW={333}
							subtitle="Use ← → keys or click. Save what you like."
							subW={266}
						/>
						<div className="onboarding-section absolute top-[283px] flex w-[440px] flex-col items-center gap-[70px] max-lg:max-w-[680.5034px]" style={{ left: fromCentre(500) }}>
							<SwipeCards />
							{/* 2:6018 at 888.4639: the deck group's 460.4639 height carries the fraction down */}
							<PrimaryButton onClick={() => forward(4)} style={onFractionButton(AT.swipeContinue)}>
								<Label w={60} at={AT.swipeContinue}>
									Continue
								</Label>
							</PrimaryButton>
						</div>
					</>
				)}

				{step === 4 && (
					<>
						<OnboardingChrome label="STEP 4 OF 6" labelX={1308} logoText="early" progress={4} onBack={back} />
						{/* 2:6048 at 332 / 226.5 */}
						<div className="onboarding-section absolute top-[226.5px] flex w-[776px] flex-col items-center gap-[84px] max-lg:max-w-[776px]" style={{ left: fromCentre(332) }}>
							<StepHeading title="What brings you here?" titleW={343} subtitle="Pick one. You can change it any time." subW={236} />
							<div className="flex w-full flex-col items-center gap-[70px]">
								<OptionMatrix options={GOALS} icons={GOAL_ICONS} selected={goal} onSelect={setGoal} wideFirst fy={0.5} />
								<PrimaryButton className="w-[440px]" onClick={() => (editing ? saveEdit({ goal }) : forward(5))} style={onFractionButton(AT.matrixContinue)}>
									<Label w={60} at={AT.matrixContinue}>
										Continue
									</Label>
								</PrimaryButton>
							</div>
						</div>
					</>
				)}

				{step === 5 && variant === "example" && (
					<ExampleStepCard risk={risk} onSelect={setRisk} onContinue={() => (editing ? saveEdit({ familiarity: risk }) : forward(6))} onBack={back} />
				)}

				{step === 5 && variant !== "example" && (
					<>
						<OnboardingChrome label="STEP 5 OF 6" labelX={1307} logoText="early" progress={5} onBack={back} />
						{/* 2:6120 at 332 / 226.5 aligns its children to the right edge: the 700 heading block sits at x 76 of the 776 */}
						<div className="onboarding-section absolute top-[226.5px] flex w-[776px] flex-col items-end gap-[84px] max-lg:max-w-[776px]" style={{ left: fromCentre(332) }}>
							<StepHeading
								title="A stock you’re watching drops 10% overnight."
								titleW={700}
								subtitle="No wrong answer. This helps STAK understand your risk style."
								subW={392}
							/>
							<div className="flex w-full flex-col items-center gap-[70px]">
								<OptionMatrix options={RISKS} icons={RISK_ICONS} selected={risk} onSelect={setRisk} fy={0.5} />
								<PrimaryButton
									className="w-[440px]"
									onClick={() => (editing ? saveEdit({ familiarity: risk }) : forward(6))}
									style={onFractionButton(AT.matrixContinue)}
								>
									<Label w={60} at={AT.matrixContinue}>
										Continue
									</Label>
								</PrimaryButton>
							</div>
						</div>
					</>
				)}

				{step === 6 && (
					// 2:6166 at 510 / 179: no chrome on this frame. The bar starts on the frame's 260 of 420 and fills towards 420 at
					// the codebase's pace (2.2 s linear, HEAD's loader; Figma draws no motion on 2:6200) while the screen holds 1.8 s
					<div className="onboarding-section absolute top-[179px] flex w-[420px] flex-col items-center gap-[48px] max-lg:max-w-[420px]" style={{ left: fromCentre(510) }}>
						<HeroBox frame="preparing" />
						<div className="flex w-full flex-col items-center gap-[54px]">
							<StepHeading title="Building your first deck..." titleW={381} subtitle="Reading your brand picks" subW={163} />
							<div
								className="relative h-[6px] w-full overflow-clip rounded-[3px] bg-[#12203e]"
								// 2:6200 at 839.2 (the hero's 492.2 height carries the fraction down)
								style={onFraction(510, 839.2)}
								role="progressbar"
								aria-label="Building your first deck"
								aria-valuemin={0}
								aria-valuemax={420}
								aria-valuenow={260}
							>
								<div
									// the committed loader exactly (HEAD e28e67a1): no reduced-motion variant there, so none here (a jump to the
									// full 420 under reduced motion showed neither the frame's 260 nor the committed fill)
									className="onboarding-preparing-fill absolute left-0 top-0 h-[6px] rounded-[3px] bg-[#5da8bf]"
									style={{ width: 260 }}
								/>
							</div>
						</div>
					</div>
				)}

				{step === 7 && (
					<>
						<OnboardingChrome label="STEP 6 OF 6" labelX={1307} logoText="late" progress={6} onBack={back} />
						{/* 2:6227 sits under the Risk style card in the frame (drawn first, covered by 2:6261) */}
						<p className="absolute top-[632px] w-[160px] whitespace-nowrap font-geist text-[11px] leading-[14px] text-[#819abb] max-lg:hidden" style={{ left: fromCentre(640) }}>
							Your deck adjusts as you swipe.
						</p>
						{/* 2:6228 at 370 / 215.5 */}
						<div className="onboarding-section absolute top-[215.5px] flex w-[700px] flex-col items-center gap-[70px] max-lg:max-w-[700px]" style={{ left: fromCentre(370) }}>
							<div className="flex w-full flex-col items-center gap-[64px]">
								<div className="flex w-full flex-col items-center gap-[8px]">
									<p className="h-[14px] w-full text-center font-geist text-[11px] font-medium leading-[14px] tracking-[0.88px] text-[#819abb]">
										YOUR STARTING STAK TASTE
									</p>
									<div className="flex w-full flex-col items-center gap-[10px] overflow-clip">
										<h1 {...STEP_TITLE_FOCUS} className="h-[38px] w-[358px] whitespace-nowrap font-sora text-[30px] font-semibold leading-[38px] text-[#f2f6fc] outline-none">
											Here’s what you’re into.
										</h1>
										<p className="h-[18px] w-[700px] text-center font-geist text-[14px] leading-[18px] text-[#819abb]">
											Built from your picks. It gets smarter with every swipe.
										</p>
									</div>
								</div>
								<div className="flex w-[640px] flex-col items-start gap-[14px]">
									{/* "Taste bars" 2:6236 at 400 / 367.5 and "Risk style" 2:6261 at 400 / 627.5: their fills on Figma's half pixel
									    (FracFill), the tracks 2:6241 … at 413.5 + 54n too (onFraction); the texts keep their rows */}
									<div className="relative isolate flex w-full flex-col items-start gap-[14px] rounded-[16px] px-[24px] py-[22px]">
										<FracFill x={400} y={367.5} className="rounded-[16px] bg-[#181f30]" />
										{TASTE_BARS.map((bar, i) => (
											<div key={bar.label} className="flex h-[40px] w-full flex-col items-start gap-[6px] overflow-clip">
												<div className="flex h-[18px] w-full items-start justify-between overflow-clip whitespace-nowrap">
													<span className="font-geist text-[13px] font-medium leading-[17px] text-[#f2f6fc]">{bar.label}</span>
													<span className="font-geist text-[11px] leading-[14px] text-[#819abb]" style={{ width: bar.levelW }}>
														{bar.level}
													</span>
												</div>
												<div className="relative h-[6px] w-full overflow-clip rounded-[3px] bg-[#12203e]" style={onFraction(424, 413.5 + i * 54)}>
													<div className="onboarding-taste-fill absolute left-0 top-0 h-[6px] rounded-[3px] bg-[#5da8bf]" style={{ width: bar.width, "--taste-progress": `${(bar.width / 592) * 100}%` } as CSSProperties} />
												</div>
											</div>
										))}
									</div>
									<div className="relative isolate flex h-[60px] w-full items-center justify-between whitespace-nowrap rounded-[16px] px-[24px] py-[16px]">
										<FracFill x={400} y={627.5} className="rounded-[16px] bg-[#181f30]" />
										<div className="flex flex-col items-start gap-[2px] overflow-clip">
											<span className="font-geist text-[11px] leading-[14px] text-[#819abb]">Risk style</span>
											<span className="font-geist text-[14px] font-medium leading-[18px] text-[#f2f6fc]">{RISK_STYLE}</span>
										</div>
										<span className="w-[6px] font-geist text-[15px] font-medium leading-[20px] text-[#819abb]" aria-hidden="true">
											›
										</span>
									</div>
								</div>
							</div>
							<PrimaryButton className="w-[440px]" onClick={() => goTo(8, false)} style={onFractionButton(AT.letsGo)}>
								<Label w={52} at={AT.letsGo}>
									Lets go!
								</Label>
							</PrimaryButton>
						</div>
					</>
				)}

				{step === 8 && (
					<>
						<OnboardingChrome label="STEP · LAST ONE" labelX={1281} logoText="late" onBack={back} />
						{/* 2:6289 at 370 / 237.5 */}
						<div className="onboarding-section absolute top-[237.5px] flex w-[700px] flex-col items-center gap-[70px] max-lg:max-w-[700px]" style={{ left: fromCentre(370) }}>
							<div className="flex w-full flex-col items-center gap-[53px]">
								<div className="flex w-full flex-col items-center gap-[10px] overflow-clip">
									<h1 {...STEP_TITLE_FOCUS} className="h-[38px] w-[204px] whitespace-nowrap font-sora text-[30px] font-semibold leading-[38px] text-[#f2f6fc] outline-none">
										Make it yours
									</h1>
									<p className="h-[18px] w-[700px] text-center font-geist text-[14px] leading-[18px] text-[#819abb]">
										Pick a name and photo. This is how you’ll show up on leaderboards.
									</p>
								</div>
								<div className="flex w-[120px] flex-col items-center gap-[18px]">
									{/* "Avatar" 2:6295 at 660 / 356.5, "Input · Display name" 2:6301 at 585.5, "Proceed to home" 2:6305 at 735.5 */}
									<div className="relative isolate flex h-[120px] w-full items-center justify-center rounded-[60px]">
										<FracFill x={660} y={356.5} className="rounded-[60px] bg-[#181f30]" />
										<span className="whitespace-nowrap font-sora text-[44px] font-semibold leading-[55px] text-[#f2f6fc]" style={{ width: FIGMA_W }}>
											{(name.trim()[0] ?? "N").toUpperCase()}
										</span>
									</div>
									{/* "Add a photo" 2:6297: a text layer (Geist Medium 12/16 #a6e4f7, 120 x 16, centred) with no reaction on either page
									    (desktop 2:6271 carries none, the phone frame 1:750 wires only "Proceed to home"), so it is not a control */}
									<p className="h-[16px] w-full text-center font-geist text-[12px] font-medium leading-[16px] text-[#a6e4f7]">Add a photo</p>
								</div>
								<div className="flex w-[440px] flex-col items-center gap-[18px]">
									<div className="flex w-full flex-col items-start gap-[9px]">
										<label htmlFor="display-name" className="h-[13px] w-full font-geist text-[10px] font-medium leading-[13px] tracking-[0.8px] text-[#819abb]">
											DISPLAY NAME
										</label>
										{/* Focus draws the app's ring (2px #69b3ca) on the field's own rounded box, inside it, as the auth fields do,
										    instead of around the bare text line; a person's name gets no spell-check squiggle */}
										<div className="relative isolate flex h-[48px] w-full items-center justify-between whitespace-nowrap rounded-[12px] px-[16px] has-[input:focus-visible]:outline-2 has-[input:focus-visible]:-outline-offset-2 has-[input:focus-visible]:outline-[#69b3ca]">
											<FracFill x={500} y={585.5} className="rounded-[12px] bg-[#181f30]" />
											<input
												id="display-name"
												value={name}
												maxLength={PROFILE_NAME_MAX}
												spellCheck={false}
												onChange={(e) => setName(e.target.value)}
												style={{ outline: "none" }}
												className="min-w-0 flex-1 bg-transparent font-geist text-[14px] font-medium leading-[18px] text-[#f2f6fc] outline-none"
											/>
											<span className="font-geist text-[11px] leading-[14px] text-[#819abb]" style={{ width: FIGMA_W }}>
												{`${name.length} / ${PROFILE_NAME_MAX}`}
											</span>
										</div>
									</div>
									<p className="h-[14px] w-full text-center font-geist text-[11px] leading-[14px] text-[#819abb]">You can change this anytime in Profile.</p>
								</div>
							</div>
							<PrimaryButton
								width={440}
								disabled={savingAnswer}
								style={onFractionButton(AT.proceed)}
								onClick={async () => {
									if (saving.current) return;
									saving.current = true;
									setSavingAnswer(true);
									try {
									// the name chosen here is the one the sidebar, Home and Profile show
									if (name.trim() && name.trim() !== PROFILE_DEFAULT_NAME) await live.actions.setDisplayName(name);
									// 1:785 "Proceed to home" -> "Home first run": PUSH LEFT 0.3 s
									navigate({ to: "/home", search: { firstRun: true }, replace: true, viewTransition: PUSH_FORWARD });
									} catch { toast.error("Could not save your name. Try again."); }
									finally { saving.current = false; setSavingAnswer(false); }
								}}
							>
								<Label w={112} at={AT.proceed}>
									Proceed to home
								</Label>
							</PrimaryButton>
						</div>
					</>
				)}
			</div>
		</div>
	);
}

/**
 * A button label at Figma's text-box width (whole pixels), left-aligned in it like Figma's, so it sits in the button where
 * Figma's does. `at`: the button's place when it is drawn on a fraction (onFraction), so the glyphs keep their row.
 */
function Label({ w, at, children }: { w?: number; at?: readonly [number, number]; children: string }) {
	return (
		<span className="text-left" style={{ width: w ?? FIGMA_W }}>
			{at ? (
				<FracLabel x={at[0]} y={at[1]}>
					{children}
				</FracLabel>
			) : (
				children
			)}
		</span>
	);
}
