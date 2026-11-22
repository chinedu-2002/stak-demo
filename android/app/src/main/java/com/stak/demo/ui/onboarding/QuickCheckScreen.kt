package com.stak.demo.ui.onboarding

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseInOut
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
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
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.ui.components.StakHaptics
import com.stak.demo.ui.components.rememberReduceMotion
import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** The Quick check's own colours (prototype style.css: .ctx-card, .qrow, .result). */
private object Quick {
	val Card = Color(0xFF181F30)
	/** The deck card's up green, for the card's own "▲ 2.4% today" only: right and wrong never borrow it. */
	val Up = Color(0xFF2FD08A)
	val Line10 = Color(0x1AFFFFFF)
	val Teal50 = Color(0x8069B3CA)
	val Teal = Color(0xFF69B3CA)
	/** A wrong answer's border and mark: the app's muted grey, never the price red. */
	val Wrong = Color(0xFF819ABB)
	/** "Right." card: teal at 12% over the #181F30 fill. */
	val TealWash = Color(0x1F69B3CA)
}

private val ANSWERS = listOf(
	"You made 2.4% on it",
	"The price is up 2.4% since yesterday’s close",
	"It will rise 2.4% tomorrow",
)

/** The right answer's row. */
private const val RIGHT = 1

/**
 * Quick check (new screen, P6; owner pick 2026-11-16, "all") - no frame: the clickable prototype's page, built on
 * MatrixQuizScreen's skeleton so the screen-size build's treatment of it applies. One question on the practice's
 * NVDA card ("STEP 3 OF 6", the bar at 3.5/6): the card's own numbers (DECK[0]), "What does ▲ 2.4% today mean?",
 * three radio rows, then Check - one try. The rows lock, the chosen row is marked (✓ teal, or × grey and 200 ms later
 * the right row lights teal), a result card rises 12u (Right. / Not quite.) beside the STAK mark, which nods, and the
 * CTA turns "Continue". Saves nothing to the account; the draft keeps the choice and the check, so Back returns here
 * checked (P14). Never in a retake. Mirrors ios Onboarding/QuickCheckView.swift.
 */
@Composable
fun QuickCheckScreen(onBack: () -> Unit, onContinue: () -> Unit) {
	val u = figmaUnit()
	val density = LocalDensity.current
	val reduceMotion = rememberReduceMotion()
	val view = LocalView.current
	val scope = rememberCoroutineScope()
	val card = com.stak.demo.ui.discover.DECK[0]
	var choice by rememberSaveable { mutableIntStateOf(OnboardingDraft.quickChoice) }
	var checked by rememberSaveable { mutableStateOf(OnboardingDraft.quickChecked) }
	// The right row lights with a right answer at once, or 200 ms after a wrong one.
	var rightLit by rememberSaveable { mutableStateOf(OnboardingDraft.quickChecked) }
	val scroll = rememberScrollState()
	val reveal = remember(scroll) { RevealScroll(scroll) }
	// A page returned to after Check shows its result at once (no motion).
	val result = remember { RiseState(shown = checked) }
	val nod = remember { Animatable(0f) }
	val resultBottom = remember { floatArrayOf(Float.NaN) }

	val check: () -> Unit = {
		if (!checked && choice >= 0) {
			checked = true
			val right = choice == RIGHT
			OnboardingDraft.saveQuick(choice, true)
			// Right: success; wrong: a plain tick - no error buzz.
			if (right) StakHaptics.success(view) else StakHaptics.tick(view)
			if (right) rightLit = true else scope.launch { delay(200); rightLit = true }
			scope.launch { result.play(reduceMotion, distance = 12f, duration = 260) }
			if (!reduceMotion) {
				scope.launch {
					delay(200)
					nod.animateTo(-8f, tween(80, easing = EaseOut))
					nod.animateTo(0f, tween(180, easing = EaseInOut))
				}
			}
			scope.launch { delay(120); reveal.reveal(resultBottom[0], u, density, reduceMotion) }
		}
	}

	Artboard(modifier = Modifier.background(StakColors.Bg)) {
		Row(
			verticalAlignment = Alignment.CenterVertically,
			modifier = Modifier.fillMaxWidth().padding(horizontal = (20 * u).dp).padding(top = (10 * u).dp, bottom = (4 * u).dp),
		) {
			AuthBackCircle(onClick = onBack)
			StepProgressBar(value = 3.5f / 6f, modifier = Modifier.weight(1f).padding(horizontal = (12 * u).dp))
			Text(
				text = "STEP 3 OF 6",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (10 * u).sp, letterSpacing = (0.9 * u).sp),
				color = Auth.FaintText,
			)
		}

		Column(
			verticalArrangement = Arrangement.spacedBy((16 * u).dp),
			modifier = Modifier
				.weight(1f)
				.fillMaxWidth()
				.revealViewport(reveal)
				.verticalScroll(scroll)
				.padding(horizontal = (24 * u).dp)
				.padding(top = (14 * u).dp),
		) {
			// The practice card's own numbers; screen readers hear one sentence.
			Row(
				horizontalArrangement = Arrangement.SpaceBetween,
				verticalAlignment = Alignment.CenterVertically,
				modifier = Modifier
					.fillMaxWidth()
					.background(Quick.Card, RoundedCornerShape((14 * u).dp))
					.padding((16 * u).dp)
					.clearAndSetSemantics { contentDescription = "NVDA, NVIDIA Corp, $122.10, up 2.4% today" },
			) {
				Text(
					text = card.ticker,
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = StakColors.TextPrimary,
				)
				Column(horizontalAlignment = Alignment.End) {
					Text(
						text = card.price,
						style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (14 * u).sp, lineHeight = (18 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = StakColors.TextPrimary,
					)
					Text(
						text = card.change,
						style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp, lineHeight = (14 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = Quick.Up,
					)
				}
			}

			Column(verticalArrangement = Arrangement.spacedBy((12 * u).dp)) {
				Text(
					// A no-break space keeps "▲ 2.4%" on one line.
					text = "What does ▲ 2.4% today mean?",
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (24 * u).sp, lineHeight = (31 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = StakColors.TextPrimary,
				)
				Text(
					text = "From the NVDA card you just saw.",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Auth.SubtitleGray,
				)
			}

			// The rows, then the result 12u under them (the prototype's -4u on the 16u gap).
			Column(verticalArrangement = Arrangement.spacedBy((12 * u).dp)) {
				Column(verticalArrangement = Arrangement.spacedBy((8 * u).dp)) {
					ANSWERS.forEachIndexed { i, answer ->
						val mark = when {
							checked && i == choice -> i == RIGHT
							rightLit && i == RIGHT -> true
							else -> null
						}
						QuickRow(
							text = answer,
							selected = choice == i,
							right = mark,
							locked = checked,
							onClick = {
								choice = i
								OnboardingDraft.saveQuick(i, false)
								StakHaptics.select(view)
							},
						)
					}
				}
				if (checked) {
					val right = choice == RIGHT
					val shape = RoundedCornerShape((14 * u).dp)
					Column(
						verticalArrangement = Arrangement.spacedBy((6 * u).dp),
						modifier = Modifier
							.fillMaxWidth()
							.onGloballyPositioned { resultBottom[0] = it.positionInRoot().y + it.size.height }
							.rise(result, u)
							.background(Quick.Card, shape)
							.then(if (right) Modifier.background(Quick.TealWash, shape) else Modifier)
							.padding(horizontal = (16 * u).dp, vertical = (14 * u).dp)
							// The result is read out politely when it appears.
							.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
					) {
						Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy((8 * u).dp)) {
							// P4: the voice's circle at 24u (mark 14u); it nods 200 ms after Check.
							VoiceMark(size = 24f, mark = 14f, modifier = Modifier.graphicsLayer { rotationZ = nod.value })
							Text(
								text = if (right) "Right." else "Not quite.",
								style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (16 * u).sp, lineHeight = (20 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
								color = if (right) Quick.Teal else StakColors.TextPrimary,
							)
						}
						Text(
							text = if (right) {
								"It’s how far the price moved since yesterday’s close."
							} else {
								"It’s how far the price moved since yesterday’s close. It doesn’t say what you made or what comes next."
							},
							style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (17 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
							color = Auth.SubtitleGray,
						)
					}
				}
			}
		}

		Column(
			verticalArrangement = Arrangement.spacedBy((10 * u).dp),
			modifier = Modifier.fillMaxWidth().padding(top = (8 * u).dp, bottom = (26 * u).dp),
		) {
			AuthCta(
				text = if (checked) "Continue" else "Check",
				enabled = choice >= 0,
				onClick = { if (checked) onContinue() else check() },
			)
			AuthSecondaryButton(text = "Back", onClick = onBack)
		}
	}
}

/**
 * One answer row: #181F30, r14, min 56u, 8u x 14u, Geist Medium 13/17 white, an 18u mark box at the end. Borders
 * inside: 1u white 10%, 1u teal 50% when chosen; after Check 1.5u teal (right, "✓") or 1.5u #819ABB (wrong, "×"),
 * each change crossfading over 150 ms EaseOut and the mark popping in. A radio button that locks after Check.
 */
@Composable
private fun QuickRow(text: String, selected: Boolean, right: Boolean?, locked: Boolean, onClick: () -> Unit) {
	val u = figmaUnit()
	val shape = RoundedCornerShape((14 * u).dp)
	val border by animateColorAsState(
		targetValue = when (right) {
			true -> Quick.Teal
			false -> Quick.Wrong
			null -> if (selected && !locked) Quick.Teal50 else Quick.Line10
		},
		animationSpec = tween(150, easing = EaseOut),
		label = "quickRowBorder",
	)
	val width by animateDpAsState(if (right != null) (1.5 * u).dp else (1 * u).dp, tween(150, easing = EaseOut), label = "quickRowBorderWidth")
	val pop = rememberPopIn(key = right, enabled = right != null)
	Row(
		verticalAlignment = Alignment.CenterVertically,
		horizontalArrangement = Arrangement.spacedBy((10 * u).dp),
		modifier = Modifier
			.fillMaxWidth()
			.heightIn(min = (56 * u).dp)
			// PressDim over the whole row (fill, border and words), as the prototype's rows dim.
			.selectable(
				selected = selected,
				enabled = !locked,
				role = Role.RadioButton,
				interactionSource = remember { MutableInteractionSource() },
				indication = com.stak.demo.ui.theme.PressDim,
				onClick = onClick,
			)
			.background(Quick.Card, shape)
			.border(width, border, shape)
			.padding(horizontal = (14 * u).dp, vertical = (8 * u).dp),
	) {
		Text(
			text = text,
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (13 * u).sp, lineHeight = (17 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = StakColors.TextPrimary,
			modifier = Modifier.weight(1f),
		)
		Box(modifier = Modifier.size((18 * u).dp), contentAlignment = Alignment.Center) {
			if (right != null) {
				// The Risk style sheet's glyph precedent (plan flag F-E): text marks, Geist Medium 14.
				Text(
					text = if (right) "✓" else "×",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (14 * u).sp),
					color = if (right) Quick.Teal else Quick.Wrong,
					// F-E (owner default, 2026-11-16): the mark is hidden from TalkBack - the result card already says Right. / Not quite.
					modifier = Modifier.popIn(pop).clearAndSetSemantics { },
				)
			}
		}
	}
}
