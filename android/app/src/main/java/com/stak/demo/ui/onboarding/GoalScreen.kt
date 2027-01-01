package com.stak.demo.ui.onboarding

import androidx.compose.runtime.Composable
import androidx.compose.ui.unit.dp
import com.stak.demo.R

/**
 * Onboarding · 04 Goal · matrix — Figma node 1:498 (CHINEDU file,
 * "STEP 4 OF 6"). Uses the shared 2x2 matrix quiz layout.
 */
@Composable
fun GoalScreen(onBack: () -> Unit, onContinue: () -> Unit) {
	MatrixQuizScreen(
		stepLabel = "STEP 4 OF 6",
		headline = "What brings you here?",
		subtitle = "Pick one. You can change it any time.",
		options = listOf(
			MatrixOption("Learn how investing works", "Start from the basics, no shame", R.drawable.ic_goal_learn),
			MatrixOption("Grow my money long-term", "Slow and steady wealth", R.drawable.ic_goal_grow),
			MatrixOption("Find my first stocks", "I want to understand what to watch", R.drawable.ic_goal_search, iconSize = 26.49.dp, iconDy = 9f),
			MatrixOption("Just exploring", "Curious, no plan yet", R.drawable.ic_goal_explore, iconDy = 9f),
		),
		onBack = onBack,
		// Product audit (2026-09-05): nothing pre-selected; the answer shapes
		// the taste reveal and the Profile chips.
		onContinue = { choice ->
			com.stak.demo.ui.UserProfile.goal = choice
			// P14 (owner pick, 2026-11-16): kept on the phone until the account exists.
			OnboardingDraft.saveGoal(choice)
			onContinue()
		},
		// P14: a flow returned to or resumed shows the answer given; a retake starts unselected, as before.
		initialSelection = if (com.stak.demo.ui.QuizRetake.active) -1 else com.stak.demo.ui.UserProfile.goal,
		// P2: the bar at 4/6.
		progress = 4f / 6f,
		// P3 + P4 (owner pick, 2026-11-16): the guide voice's line for each card, in card order.
		reactions = listOf(
			"Good place to start. Every card ends with a plain tip.",
			"Slow and steady. Try ideas first with practice money.",
			"Then the deck is for you. Each card is one company.",
			"No plan needed. Swipe, and save what catches your eye.",
		),
	)
}
