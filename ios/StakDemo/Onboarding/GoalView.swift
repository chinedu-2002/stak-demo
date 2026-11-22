import SwiftUI

/// Onboarding · 04 Goal · matrix — Figma node 1:498 (CHINEDU file,
/// "STEP 4 OF 6"). Uses the shared 2x2 matrix quiz layout.
struct GoalView: View {
	let onBack: () -> Void
	let onContinue: () -> Void

	var body: some View {
		MatrixQuizView(
			stepLabel: "STEP 4 OF 6",
			headline: "What brings you here?",
			subtitle: "Pick one. You can change it any time.",
			options: [
				MatrixOption(title: "Learn how investing works", subtitle: "Start from the basics, no shame", icon: "GoalLearn"),
				MatrixOption(title: "Grow my money long-term", subtitle: "Slow and steady wealth", icon: "GoalGrow"),
				MatrixOption(title: "Find my first stocks", subtitle: "I want to understand what to watch", icon: "GoalSearch", iconSize: 26.49, iconDy: 9),
				MatrixOption(title: "Just exploring", subtitle: "Curious, no plan yet", icon: "GoalExplore", iconDy: 9)
			],
			onBack: onBack,
			// Product audit (2026-09-05): nothing pre-selected; the answer shapes the
			// taste reveal and the Profile chips.
			// P14 (owner pick, 2026-11-16): kept on the phone until the account exists (never in a retake).
			onContinue: { choice in
				UserProfile.shared.goal = choice
				if !QuizRetake.active { OnboardingDraft.shared.goal = choice }
				onContinue()
			},
			// P14: a return or a relaunch shows the card last continued with; a retake still starts unselected.
			initialSelection: QuizRetake.active ? -1 : UserProfile.shared.goal,
			// P2 (owner pick, 2026-11-16): the step bar at 4/6.
			progress: 4.0 / 6.0,
			// P3 + P4: the STAK mark's line per card, in card order (onboarding spec section 7).
			reactions: [
				"Good place to start. Every card ends with a plain tip.",
				"Slow and steady. Try ideas first with practice money.",
				"Then the deck is for you. Each card is one company.",
				"No plan needed. Swipe, and save what catches your eye."
			]
		)
	}
}
