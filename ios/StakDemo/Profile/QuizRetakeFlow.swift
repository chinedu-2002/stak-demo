import SwiftUI

/// Profile · Taste & risk (1:5732) re-enters the onboarding quiz: "Retake the taste quiz" from
/// 02 Brand picks, "Change" on the risk / goal cards from 05 / 04. The steps are the onboarding
/// frames themselves with their house pushes (mirrors android: the quiz routes under QuizRetake);
/// 07 Taste reveal's Lets go ends the retake (`onDone`) instead of going on to 08.
/// P9 (owner pick, 2026-11-16): the Daily goal row's "Change" opens Your plan alone in change mode; its Continue
/// writes the goal and ends the retake. The Quick check page is gone (C1, owner 2026-11-21).
/// Y1 (owner, 2026-11-22: 05 Risk and 07 Taste reveal "should be next to each other then loading state to the home
/// section"; finish brief 5d): 05's Continue opens 07 directly here too, and a retake never shows 06 Preparing deck -
/// it is the onboarding's loader before Home now, and a retake ends on Taste & risk, where it always ended (the
/// `default` arm takes its case; You're all set, which a retake never showed either, is removed).
struct QuizRetakeFlow: View {
	enum Start { case brandPicks, goal, risk, dailyGoal }
	let start: Start
	let onDone: () -> Void
	/// May the retake's page pop now? The shell's own test at the tap, handed in beside onDone (G1 of finish brief 5g;
	/// lead, 2026-12-15 - R4 of brief 5f): the retake is still the top entry of the shell's stack and no pop is
	/// playing there (MainTabsView.mayPop). The retake's end asks it before it writes (mayEnd, finish). The init takes
	/// it last, defaulting to true.
	let mayPop: () -> Bool
	@State private var stack: [FlowScreen]
	@State private var anim = FlowAnim.pushRight
	/// Which step draws on top while a move plays (M1 of finish brief 5, owner 2026-11-21): one up going forward, one
	/// down going back (FlowAnim.zStep). Private wrapped state - not an init argument.
	@State private var depthZ: Double = 0
	/// A pop of the retake is playing (R1, lead 2026-12-12; finish brief 5f, amending F-I2 for this stack too): from
	/// where its removal lands until it has played out (pop's completion), the step it uncovered ignores its on-screen
	/// Back. A step a push brings in answers at once (move). 5J-R3 (lead, 2026-12-16; finish brief 5k, K1): the TOKEN of
	/// the pop that set the wait, not one flag - pop's completion clears it only while it still holds that pop's own
	/// token, so an earlier pop's completion never ends a later pop's wait. nil = no wait; popPlaying reads it. "Answers
	/// at once" above is this wait's only: since K1 a touch waits for any move of the retake to play out (movesPlaying).
	/// Private wrapped state - not an init argument.
	@State private var popWait: UUID? = nil
	/// K1 (owner, 2026-12-16: "Taps wait until any slide has finished, including a cancelled back swipe, in both apps";
	/// finish brief 5k): how many of the retake's moves are playing - a push (move) or a pop. Each adds one where it
	/// starts and takes it back in its own withAnimation completion, which SwiftUI fires exactly once (Apple's
	/// withAnimation page, read 2026-12-16), so it is 0 at rest; while it is above 0 no step takes a touch (the layer
	/// over body). Private wrapped state - not an init argument.
	@State private var movesPlaying = 0
	/// The window's fit (StakWindow): a step is one phone column wide, the width a push travels. Private wrapped
	/// state - not an init argument.
	@Environment(\.stakFit) private var fit
	/// Reduce Motion: the pushes become the 200 ms crossfade (M1; I-09). Private wrapped state - not an init argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion

	init(start: Start, onDone: @escaping () -> Void, mayPop: @escaping () -> Bool = { true }) {
		self.start = start
		self.onDone = onDone
		self.mayPop = mayPop
		let first: FlowScreen
		switch start {
		case .brandPicks: first = .brandPicks
		case .goal: first = .goal
		case .risk: first = .risk
		case .dailyGoal: first = .plan
		}
		self._stack = State(initialValue: [first])
	}

	/// A pop of the retake is playing (R1; popWait, with 5J-R3's token): what pop and mayEnd ask. Computed - not an init
	/// argument.
	private var popPlaying: Bool { popWait != nil }

	var body: some View {
		ZStack {
			screen(for: stack.last ?? .brandPicks)
				// The onboarding's moves (M1): in from the right over the leaving step going forward, out to the right
				// over the step beneath going back.
				.transition(anim.transition(width: fit.columnWidth, reduce: reduceMotion))
				.zIndex(depthZ)
		}
		// K1 (owner, 2026-12-16: "Taps wait until any slide has finished, including a cancelled back swipe, in both apps";
		// finish brief 5k): while one of the retake's moves plays (movesPlaying) no step takes a touch - this clear layer
		// over the steps takes it, a leaving step included, and it does nothing (refused, not queued). Off at rest:
		// touches work again the moment the last move has played out. The shell's moves have their own layer
		// (MainTabsView). Nothing drawn: rest poses never change.
		.overlay {
			Color.clear
				.contentShape(Rectangle())
				.ignoresSafeArea()
				.allowsHitTesting(movesPlaying > 0)
				.accessibilityHidden(true)
		}
		.background(StakColors.bg.ignoresSafeArea())
	}

	/// A step that is already on top is not pushed a second time, as RootFlowView.push refuses it (lead, 2026-11-22;
	/// finish brief 5e, I3 - the twin of android's launchSingleTop on the onboarding's own pushes, A5 b, whose retake
	/// runs on those same pages): a double tap on a step's Continue appended the next step twice. Checked now and again
	/// when the change lands, a run-loop turn later (move).
	private func push(_ screen: FlowScreen, _ a: FlowAnim = .pushRight) {
		guard stack.last != screen else { return }
		move(a) {
			guard stack.last != screen else { return }
			stack.append(screen)
		}
	}

	/// The first step's Back leaves the retake (the Taste & risk page is beneath).
	/// F-I3 (lead, 2026-11-22; finish brief 5f): the stack is asked again when the removal lands, a run-loop turn after
	/// the tap, as RootFlowView.popPage asks it. Two Backs handed over in one turn on a retake's second step both
	/// passed the test at the tap, and the second removal emptied the stack: the body's fallback then showed 02 Brand
	/// picks (`stack.last ?? .brandPicks`), whatever step the retake had started at.
	/// R1 (lead, 2026-12-12; finish brief 5f): not while a pop is playing (popPlaying). The step a pop has just uncovered
	/// has its own Back circle in the same corner, so the second tap of a double tap was that step's Back - on the first
	/// step it ended the retake. It waits until the pop has played out now. The removal takes the step that was on top
	/// when it was asked for, only while it is still on top with another beneath it (F-I3's test); a refused landing sets
	/// nothing and changes nothing, and the completion always runs once, so the wait cannot outlive the move. Written out
	/// as move moves (I-01, M1), with the completion the wait needs.
	private func pop() {
		guard !popPlaying else { return }
		if stack.count > 1 {
			let a: FlowAnim = .pushLeft
			let leaving: FlowScreen? = stack.last
			anim = a
			DispatchQueue.main.async {
				guard stack.count > 1, stack.last == leaving else { return }
				// 5J-R3 and K1 (finish brief 5k): the wait under this pop's own token, and a move until its completion.
				let token: UUID = UUID()
				popWait = token
				movesPlaying += 1
				withAnimation(a.timing(reduce: reduceMotion), completionCriteria: .logicallyComplete) {
					depthZ += a.zStep
					stack.removeLast()
				} completion: {
					// Its own wait only (5J-R3): a push since the landing has ended it, or a later pop's landing holds another.
					if popWait == token { popWait = nil }
					movesPlaying -= 1
				}
			}
		} else {
			onDone()
		}
	}

	/// As RootFlowView.move (I-01, M1): the move is committed now and the change runs one run-loop turn later inside its
	/// animation, so the leaving step has rendered this move's exit; the arriving step draws on top going forward and
	/// under the leaving one going back. Only push moves here since R1 (pop is written out with its completion), and
	/// where it lands it ends a playing pop's wait - "a push ends the rest".
	private func move(_ a: FlowAnim, _ change: @escaping () -> Void) {
		anim = a
		DispatchQueue.main.async {
			popWait = nil
			// K1 (finish brief 5k): no step takes a touch until this move has played out - its completion, which comes at
			// once when the change moves nothing.
			movesPlaying += 1
			withAnimation(a.timing(reduce: reduceMotion), completionCriteria: .logicallyComplete) {
				depthZ += a.zStep
				change()
			} completion: {
				movesPlaying -= 1
			}
		}
	}

	/// May the retake end from `step` now? The retake's own test at the tap, then the shell's (G1 of finish brief 5g;
	/// lead, 2026-12-15 - R4 of brief 5f: "a control whose job ends in a pop ... does NOTHING while R1's wait is on:
	/// the whole action is refused"): no pop of the retake is playing (popPlaying, the flag pop asks), `step` is still
	/// the step on top, and the shell would take the retake's page off (mayPop). The controls that end the retake - 07
	/// Taste reveal's Let's go and Your plan's Continue - ask it BEFORE they write. Nothing can stay dead on it: this
	/// stack's popPlaying is cleared in its pop's completion, which always runs once, and where any push lands (pop,
	/// move); the shell's the same way (MainTabsView); the test of the step reads the stack as it stands.
	private func mayEnd(_ step: FlowScreen) -> Bool {
		!popPlaying && stack.last == step && mayPop()
	}

	/// The retake ends: the answers are kept and the shell takes this page off (onDone).
	/// G1 (lead, 2026-12-15; finish brief 5g): asked first (mayEnd), so nothing is written when the pop would be
	/// refused. Until now the writes ran and only onDone's pop was refused: a Let's go tapped inside the shell's wait -
	/// a link's page over the retake had just been closed with Back - ended the retake on paper (QuizRetake.active off,
	/// the profile saved) and left its last step up; and one taken by a step that Back was already carrying off (if a
	/// view inside its removal takes a tap: the Mac's to show) ended a retake the user had just stepped back in. As
	/// android's Let's go and Continue run their writes inside popFrom (navigation/StakNavHost.kt).
	private func finish(_ step: FlowScreen) {
		guard mayEnd(step) else { return }
		QuizRetake.active = false
		Session.shared.saveProfile()
		onDone()
	}

	@ViewBuilder
	private func screen(for screen: FlowScreen) -> some View {
		switch screen {
		case .brandPicks:
			BrandPicksView(onBack: { pop() }, onContinue: { push(.swipeTutorial) }).id(FlowScreen.brandPicks)
		case .swipeTutorial:
			SwipeTutorialView(onBack: { pop() }, onContinue: { push(.goal) }).id(FlowScreen.swipeTutorial)
		case .goal:
			GoalView(onBack: { pop() }, onContinue: { push(.risk) }).id(FlowScreen.goal)
		case .risk:
			// Y1 (owner, 2026-11-22): straight on to the reveal, with the forward push - no loader between them.
			RiskView(onBack: { pop() }, onContinue: { push(.tasteReveal) }).id(FlowScreen.risk)
		case .tasteReveal:
			TasteRevealView(onBack: { pop() }, onLetsGo: { finish(.tasteReveal) }).id(FlowScreen.tasteReveal)
		case .plan:
			// P9: change mode - the current goal preselected; Continue saves it and returns to Taste & risk.
			// G1 (lead, 2026-12-15; finish brief 5g): Continue writes the goal itself before it calls onContinue, so the
			// page is handed the same test and asks it first (PlanView.mayPop). Last - memberwise order.
			PlanView(onBack: { pop() }, onContinue: { finish(.plan) }, mayPop: { mayEnd(.plan) }).id(FlowScreen.plan)
		default:
			BrandPicksView(onBack: { pop() }, onContinue: { push(.swipeTutorial) }).id(FlowScreen.brandPicks)
		}
	}
}
