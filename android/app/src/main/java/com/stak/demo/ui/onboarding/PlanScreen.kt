package com.stak.demo.ui.onboarding

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.wrapContentWidth
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.ui.components.StakHaptics
import com.stak.demo.ui.components.rememberReduceMotion
import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors
import kotlinx.coroutines.delay

/**
 * The daily goals (P9, owner pick 2026-11-16): cards a day, the row's title and detail, and the guide voice's line.
 * Taste & risk's Daily goal row reads it too; 0 (the persona, older accounts, and a new account since Your plan left
 * the onboarding, lead ruling C2, 2026-11-21) reads as the full deck. Mirrors ios PlanGoals (Onboarding/PlanView.swift).
 */
internal object PlanGoals {
	class Goal(val cards: Int, val title: String, val detail: String, val reaction: String)

	val ALL = listOf(
		Goal(4, "A quick look", "4 cards a day · about a minute", "Short and doable."),
		Goal(8, "Steady", "8 cards a day · about 2 minutes", "A good daily rhythm."),
		Goal(12, "The full deck", "All 12 cards · about 3 minutes", "The whole deck. Nice."),
	)

	private fun of(goal: Int): Goal = ALL.firstOrNull { it.cards == goal } ?: ALL[2]

	fun title(goal: Int): String = of(goal).title

	fun detail(goal: Int): String = of(goal).detail
}

/** Your plan's own colours (prototype style.css: .goalrow, .week, .plan-line). */
private object Plan {
	val Card = Color(0xFF181F30)
	val Teal = Color(0xFF69B3CA)
	val Teal50 = Color(0x8069B3CA)
	val Dot = Color(0xFF2A3346)
}

/**
 * Your plan (new screen, P8 + P9; owner pick 2026-11-16, "all") - no frame: the clickable prototype's page, in the
 * post-quiz rhythm of 08 Permissions (back circle, "STEP · YOUR PLAN") over MatrixQuizScreen's scroll body, so the
 * screen-size build's treatment of those skeletons applies. "Here’s your plan.", the DAILY GOAL radio rows (4 / 8 /
 * 12 cards; nothing preselected, the guide voice answers the choice), YOUR STREAK (this week's dots, today's ring
 * drawing closed 300 ms in) and PRACTICE MONEY. Continue waits for a goal. Out of the onboarding since 2026-11-21 (the
 * owner: "remove this page i dont want it in the onboarding process"; lead ruling C2, finish brief 4c): only Taste &
 * risk's Daily goal "Change" (QuizRetake.active) opens it, with the current goal chosen (none for an unset goal), and
 * it writes no draft. Mirrors ios Onboarding/PlanView.swift.
 * `mayPop` (A-H3, lead ruling U5, finish brief 5h, 2026-12-15; the mirror of ios G1): may a control that pops act now -
 * is this page the top entry, not resting after a pop? Continue asks it before it writes the goal, since it then pops.
 */
@Composable
fun PlanScreen(onBack: () -> Unit, onContinue: () -> Unit, mayPop: () -> Boolean = { true }) {
	val u = figmaUnit()
	val view = LocalView.current
	val reduceMotion = rememberReduceMotion()
	val profile = com.stak.demo.ui.UserProfile
	// The current goal; nothing chosen while it is unset (0, read elsewhere as the full deck).
	var chosen by rememberSaveable { mutableIntStateOf(profile.dailyGoal.takeIf { goal -> PlanGoals.ALL.any { it.cards == goal } } ?: 0) }
	val scroll = rememberScrollState()
	val reveal = remember(scroll) { RevealScroll(scroll) }
	// Today's ring draws closed on the first arrival only; Back (the entry's saved state) and Reduce Motion show it full.
	var ringDrawn by rememberSaveable { mutableStateOf(false) }
	val ring = remember { Animatable(if (ringDrawn || reduceMotion) 1f else 0f) }
	LaunchedEffect(Unit) {
		if (ringDrawn || reduceMotion) {
			ring.snapTo(1f)
		} else {
			ringDrawn = true
			delay(300)
			ring.animateTo(1f, tween(500, easing = FastOutSlowInEasing))
		}
	}
	val eyebrow = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, letterSpacing = (1.2 * u).sp, lineHeightStyle = FIGMA_LINE_BOX)
	val planLine = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX)

	Artboard(modifier = Modifier.background(StakColors.Bg)) {
		Row(modifier = Modifier.fillMaxWidth().padding(horizontal = (20 * u).dp).padding(top = (10 * u).dp, bottom = (4 * u).dp)) {
			AuthBackCircle(onClick = onBack)
		}
		OnboardingKicker(text = "STEP · YOUR PLAN")

		Column(
			verticalArrangement = Arrangement.spacedBy((18 * u).dp),
			modifier = Modifier
				.weight(1f)
				.fillMaxWidth()
				.revealViewport(reveal)
				.verticalScroll(scroll)
				.padding(horizontal = (24 * u).dp)
				.padding(top = (14 * u).dp),
		) {
			Column(verticalArrangement = Arrangement.spacedBy((12 * u).dp)) {
				Text(
					text = "Here’s your plan.",
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (26 * u).sp, lineHeight = (33 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = StakColors.TextPrimary,
				)
				Text(
					text = "A few cards a day is how this sticks.",
					style = planLine,
					color = Auth.SubtitleGray,
					modifier = Modifier.width((276 * u).dp),
				)
			}

			Column(verticalArrangement = Arrangement.spacedBy((10 * u).dp)) {
				Text(text = "DAILY GOAL", style = eyebrow, color = Auth.FaintText)
				Column(verticalArrangement = Arrangement.spacedBy((8 * u).dp)) {
					PlanGoals.ALL.forEach { goal ->
						GoalRow(
							goal = goal,
							selected = chosen == goal.cards,
							onClick = {
								chosen = goal.cards
								StakHaptics.select(view)
							},
						)
					}
				}
				GuideVoice(text = PlanGoals.ALL.firstOrNull { it.cards == chosen }?.reaction.orEmpty(), reveal = reveal)
			}

			Column(verticalArrangement = Arrangement.spacedBy((10 * u).dp)) {
				Text(text = "YOUR STREAK", style = eyebrow, color = Auth.FaintText)
				WeekRow(ring = { ring.value })
				Text(
					text = "Swipe one card a day to keep it going. Day 1 starts with your first swipe of today’s deck.",
					style = planLine,
					color = Auth.SubtitleGray,
				)
			}

			Column(verticalArrangement = Arrangement.spacedBy((10 * u).dp)) {
				Text(text = "PRACTICE MONEY", style = eyebrow, color = Auth.FaintText)
				Text(
					text = buildAnnotatedString {
						withStyle(SpanStyle(fontWeight = FontWeight.Medium, color = StakColors.TextPrimary)) { append("$10,000") }
						append(" for practice buys. It’s not real money.")
					},
					style = planLine,
					color = Auth.SubtitleGray,
				)
			}
		}

		Column(
			verticalArrangement = Arrangement.spacedBy((10 * u).dp),
			modifier = Modifier.fillMaxWidth().padding(top = (8 * u).dp, bottom = (26 * u).dp),
		) {
			AuthCta(text = "Continue", enabled = chosen > 0, onClick = {
				// A-H3 (lead ruling U5, finish brief 5h, 2026-12-15; the mirror of ios G1): the stack is asked before the goal is
				// written (mayPop). onContinue pops through the host's popFrom, which makes the same test: a tap it would
				// refuse - a second tap as the page leaves, a tap while the page rests after a pop - used to have written the
				// goal already (in memory; the next save of the profile then kept it). Now such a tap changes nothing.
				if (chosen > 0 && mayPop()) {
					profile.dailyGoal = chosen
					onContinue()
				}
			})
			AuthSecondaryButton(text = "Back", onClick = onBack)
		}
	}
}

/**
 * One daily-goal row: #181F30, r14, min 62u, 10u x 16u; title Geist Medium 14/18 white over (3u) the detail Geist
 * 11/14 #ACAFB1; chosen: a 1u teal-50% border (crossfade 150 ms EaseOut) and a teal "✓" (Geist Medium 14, 16u box)
 * that pops in. A radio button.
 */
@Composable
private fun GoalRow(goal: PlanGoals.Goal, selected: Boolean, onClick: () -> Unit) {
	val u = figmaUnit()
	val shape = RoundedCornerShape((14 * u).dp)
	val border by animateColorAsState(if (selected) Plan.Teal50 else Color.Transparent, tween(150, easing = EaseOut), label = "goalRowBorder")
	val check = rememberPopIn(key = selected, enabled = selected)
	Row(
		verticalAlignment = Alignment.CenterVertically,
		horizontalArrangement = Arrangement.spacedBy((10 * u).dp),
		modifier = Modifier
			.fillMaxWidth()
			.heightIn(min = (62 * u).dp)
			// PressDim over the whole row, as the prototype's rows dim.
			.selectable(
				selected = selected,
				role = Role.RadioButton,
				interactionSource = remember { MutableInteractionSource() },
				indication = com.stak.demo.ui.theme.PressDim,
				onClick = onClick,
			)
			.background(Plan.Card, shape)
			.border((1 * u).dp, border, shape)
			.padding(horizontal = (16 * u).dp, vertical = (10 * u).dp),
	) {
		Column(verticalArrangement = Arrangement.spacedBy((3 * u).dp), modifier = Modifier.weight(1f)) {
			Text(
				text = goal.title,
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (14 * u).sp, lineHeight = (18 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = StakColors.TextPrimary,
			)
			Text(
				text = goal.detail,
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp, lineHeight = (14 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Auth.SubtitleGray,
			)
		}
		Box(modifier = Modifier.size((16 * u).dp), contentAlignment = Alignment.Center) {
			if (selected) {
				Text(
					text = "✓",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (14 * u).sp),
					color = Plan.Teal,
					// F-E (owner default, 2026-11-16): the mark is hidden from TalkBack - the row already reads as selected.
					modifier = Modifier.popIn(check).clearAndSetSemantics { },
				)
			}
		}
	}
}

/**
 * This week (P8): seven 12u dots spread across the row, each named 6u under it in Geist 9/11. Today is a teal ring
 * (radius 5.25u, stroke 1.5u, no fill) labelled "Today" in teal from the dot's left edge; the next six days are
 * #2A3346 dots with the phone's one-letter day names in #5C6B85, centred. One element for screen readers.
 */
@Composable
private fun WeekRow(ring: () -> Float) {
	val u = figmaUnit()
	val label = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (9 * u).sp, lineHeight = (11 * u).sp, lineHeightStyle = FIGMA_LINE_BOX)
	val today = java.time.LocalDate.now()
	Row(
		horizontalArrangement = Arrangement.SpaceBetween,
		modifier = Modifier
			.fillMaxWidth()
			.padding(bottom = (2 * u).dp)
			.clearAndSetSemantics { contentDescription = "This week. Today is ready to be day 1." },
	) {
		for (i in 0 until 7) {
			Column(
				horizontalAlignment = if (i == 0) Alignment.Start else Alignment.CenterHorizontally,
				verticalArrangement = Arrangement.spacedBy((6 * u).dp),
				modifier = Modifier.width((12 * u).dp),
			) {
				if (i == 0) {
					Canvas(modifier = Modifier.size((12 * u).dp)) {
						drawFeelRing(progress = ring(), strokeWidth = (1.5 * u).dp.toPx(), arc = Plan.Teal, track = null)
					}
					Text(
						text = "Today",
						style = label,
						color = Plan.Teal,
						maxLines = 1,
						softWrap = false,
						modifier = Modifier.wrapContentWidth(Alignment.Start, unbounded = true),
					)
				} else {
					Box(modifier = Modifier.size((12 * u).dp).background(Plan.Dot, CircleShape))
					Text(
						// The phone's own narrow day name (fully qualified: Compose has its own TextStyle).
						text = today.plusDays(i.toLong()).dayOfWeek.getDisplayName(java.time.format.TextStyle.NARROW, java.util.Locale.getDefault()),
						style = label,
						color = Auth.FaintText,
						maxLines = 1,
						softWrap = false,
						modifier = Modifier.wrapContentWidth(Alignment.CenterHorizontally, unbounded = true),
					)
				}
			}
		}
	}
}
