package com.stak.demo.ui.onboarding

import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.compose.runtime.getValue
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.platform.LocalView
import androidx.compose.foundation.border
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors

/**
 * The taste reveal's entrance (owner, 2026-11-16): the first bar starts once the page has settled, each next
 * one 120 ms later, and each fills in 700 ms (FastOutSlowIn). Mirrors ios TasteRevealView's Reveal timings.
 */
private const val REVEAL_START_MS = 250
private const val REVEAL_STAGGER_MS = 120
private const val REVEAL_FILL_MS = 700

/** One taste bar — label, strength word (its own gray), fill fraction of the track. */


/**
 * Onboarding · 07 Taste reveal — Figma node 1554:9051 ("STEP 6 OF 6").
 *
 * The quiz result: teal eyebrow, "Here's what you're into." headline,
 * the #181f30 taste card with four strength bars that fill in on arrival
 * and come to rest at their exact Figma widths (owner, 2026-11-16: "this
 * should be animated"; supersedes the 2026-09-04 no-entry-animation note),
 * the Risk style chip ("Growth-Oriented" ›) and the "Let's go!" / Back CTAs.
 * `isTop` (A-H2, lead ruling W8, finish brief 5h, 2026-12-15; the twin of ios U1 a): is this page the entry on top?
 * The Risk style picker is shown only then (below). The NavHost's page passes the stack's own answer; the default
 * keeps the picker as it was for any other caller.
 */
@Composable
fun TasteRevealScreen(onBack: () -> Unit, onLetsGo: () -> Unit, isTop: Boolean = true) {
	val u = figmaUnit()
	// Product audit (2026-09-05): the Risk style row opens a picker sheet.
	var showRisk by rememberSaveable { mutableStateOf(false) }
	// Product audit (2026-09-05): the bars come from the user's picks and answers, not fixed copy.
	val profile = com.stak.demo.ui.UserProfile
	val bars = TasteModel.bars(profile.brandPicks, profile.goal, profile.risk)
	// Owner, 2026-11-16 ("this should be animated. i dont like how it is static"): the bars fill in one after
	// another, each strength word fades in as its bar lands, and a light tick marks the end; at rest the card is
	// the frame exactly. Reduce Motion (or animations off) shows the filled card at once. Saveable, so it plays
	// once per visit: Back from 08 Permissions (again since Your plan left the onboarding, lead ruling C2,
	// 2026-11-21) or a rotation does not replay it. Mirrors ios TasteRevealView.
	val reduceMotion = com.stak.demo.ui.components.rememberReduceMotion()
	var revealed by rememberSaveable { mutableStateOf(reduceMotion) }
	var settled by rememberSaveable { mutableStateOf(reduceMotion) }
	val view = LocalView.current
	LaunchedEffect(Unit) {
		if (settled) return@LaunchedEffect
		revealed = true
		kotlinx.coroutines.delay((REVEAL_START_MS + (bars.size - 1) * REVEAL_STAGGER_MS + REVEAL_FILL_MS).toLong())
		com.stak.demo.ui.components.StakHaptics.tick(view)
		settled = true
	}
	// P1 (owner pick, 2026-11-16, from the prototype): with the entrance only, the Risk style row rises in as the last
	// bar starts (610 ms) and "Your deck adjusts as you swipe." 40 ms later (6u, 220 ms EaseOut); a settled reveal or
	// Reduce Motion shows them in place. Read in the draw phase.
	val lastBarStart = REVEAL_START_MS + (bars.size - 1) * REVEAL_STAGGER_MS
	val rowRise = animateFloatAsState(
		targetValue = if (revealed) 1f else 0f,
		animationSpec = if (reduceMotion || settled) snap() else tween(220, delayMillis = lastBarStart, easing = EaseOut),
		label = "riskRowRise",
	)
	val lineRise = animateFloatAsState(
		targetValue = if (revealed) 1f else 0f,
		animationSpec = if (reduceMotion || settled) snap() else tween(220, delayMillis = lastBarStart + 40, easing = EaseOut),
		label = "adjustLineRise",
	)

	Artboard(modifier = Modifier.background(StakColors.Bg)) {
		Row(
			verticalAlignment = Alignment.CenterVertically,
			modifier = Modifier.fillMaxWidth().padding(horizontal = (20 * u).dp).padding(top = (10 * u).dp, bottom = (4 * u).dp),
		) {
			AuthBackCircle(onClick = onBack)
			// P2 (owner pick, 2026-11-16): 5/6 -> 6/6 with the first taste bar, then one glow - the quiz is done.
			StepProgressBar(value = 1f, glowOnFill = true, modifier = Modifier.weight(1f).padding(horizontal = (12 * u).dp))
			Text(
				text = "STEP 6 OF 6",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (10 * u).sp, letterSpacing = (0.9 * u).sp),
				color = Auth.FaintText,
			)
		}

		Column(
			verticalArrangement = Arrangement.spacedBy((16 * u).dp),
			modifier = Modifier
				.weight(1f)
				.fillMaxWidth()
				.verticalScroll(rememberScrollState())
				.padding(horizontal = (24 * u).dp)
				.padding(top = (14 * u).dp),
		) {
			Text(
				text = "YOUR STARTING STAK TASTE",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (10 * u).sp, letterSpacing = (0.9 * u).sp),
				color = Auth.LinkTeal,
			)
			Column(verticalArrangement = Arrangement.spacedBy((12 * u).dp)) {
				Text(
					text = "Here’s what you’re into.",
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (26 * u).sp, lineHeight = (33 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = StakColors.TextPrimary,
				)
				Text(
					text = "Built from your picks. It gets smarter with every swipe.",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp),
					color = Auth.SubtitleGray,
				)
			}

			// Taste card — four strength bars.
			Column(
				verticalArrangement = Arrangement.spacedBy((14 * u).dp),
				modifier = Modifier
					.fillMaxWidth()
					.background(Auth.InputBg, RoundedCornerShape((16 * u).dp))
					.padding((16 * u).dp),
			) {
				bars.forEachIndexed { i, bar ->
					val start = REVEAL_START_MS + i * REVEAL_STAGGER_MS
					val fill by animateFloatAsState(
						targetValue = if (revealed) bar.fraction else 0f,
						animationSpec = when {
							reduceMotion -> snap()
							// A Risk style change after the reveal moves the bar without the entrance's delay.
							settled -> tween(400, easing = FastOutSlowInEasing)
							else -> tween(REVEAL_FILL_MS, delayMillis = start, easing = FastOutSlowInEasing)
						},
						label = "tasteBar$i",
					)
					val wordAlpha by animateFloatAsState(
						targetValue = if (revealed) 1f else 0f,
						// Linear, as the prototype fades the word (plan parity fix, 2026-11-16; was the default FastOutSlowIn).
						animationSpec = if (reduceMotion || settled) snap() else tween(220, delayMillis = start + REVEAL_FILL_MS - 220, easing = LinearEasing),
						label = "tasteWord$i",
					)
					Column(verticalArrangement = Arrangement.spacedBy((6 * u).dp)) {
						Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically) {
							Text(
								text = bar.label,
								style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
								color = StakColors.TextPrimary,
								modifier = Modifier.weight(1f),
							)
							Text(
								text = bar.strength,
								style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (10 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
								color = bar.strengthColor,
								modifier = Modifier.graphicsLayer { alpha = wordAlpha },
							)
						}
						Box(
							modifier = Modifier
								.fillMaxWidth()
								.height((5 * u).dp)
								.background(Auth.DividerLine, RoundedCornerShape((2.5 * u).dp)),
						) {
							Box(
								modifier = Modifier
									.fillMaxWidth(fill)
									.height((5 * u).dp)
									.background(Auth.LinkTeal, RoundedCornerShape((2.5 * u).dp)),
							)
						}
					}
				}
			}

			// Risk style chip.
			Row(
				verticalAlignment = Alignment.CenterVertically,
				horizontalArrangement = Arrangement.spacedBy((10 * u).dp),
				modifier = Modifier
					.fillMaxWidth()
					.graphicsLayer {
						alpha = rowRise.value
						translationY = (1f - rowRise.value) * 6f * u * this.density
					}
					.background(Auth.InputBg, RoundedCornerShape((14 * u).dp))
					.clickable(
						interactionSource = remember { MutableInteractionSource() },
						indication = com.stak.demo.ui.theme.PressDim,
					) { showRisk = true }
					.padding(start = (16 * u).dp, end = (14 * u).dp, top = (13 * u).dp, bottom = (13 * u).dp),
			) {
				Column(verticalArrangement = Arrangement.spacedBy((2 * u).dp), modifier = Modifier.weight(1f)) {
					Text(
						text = "Risk style",
						style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp),
						color = StakColors.Muted,
					)
					Text(
						text = com.stak.demo.ui.UserProfile.riskStyle,
						style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (14 * u).sp),
						color = StakColors.TextPrimary,
					)
				}
				Text(
					text = "›",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (15 * u).sp),
					color = Auth.LinkTeal,
				)
			}

			Text(
				text = "Your deck adjusts as you swipe.",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp, textAlign = TextAlign.Center),
				color = Auth.FaintText,
				modifier = Modifier
					.fillMaxWidth()
					.graphicsLayer {
						alpha = lineRise.value
						translationY = (1f - lineRise.value) * 6f * u * this.density
					},
			)
		}

		Column(
			verticalArrangement = Arrangement.spacedBy((10 * u).dp),
			modifier = Modifier.fillMaxWidth().padding(top = (8 * u).dp, bottom = (26 * u).dp),
		) {
			// Copy fix: 1:746 authors "Lets go!" -> "Let's go!" (exact-design audit 2026-09-04).
			AuthCta(text = "Let's go!", onClick = onLetsGo)
			AuthSecondaryButton(text = "Back", onClick = onBack)
			// A-H2 (lead ruling W8, finish brief 5h, 2026-12-15): only while this page is the entry on top. The picker is a
			// window of its own above the activity, so under the account lock's gate - which the re-lock pushes over this
			// page in a retake, and which holds the page composed for its 350 ms - it stood above the gate, live: a row's tap
			// below writes the risk style and saves it. Now it leaves the composition as the gate is pushed (no window above
			// the gate, nothing to tap, the window's focus free for the gate's ask - A-H1) and, showRisk being kept, comes
			// back when the unlock has put this page on top again, as it came back before.
			if (showRisk && isTop) RiskStyleSheet(onDismiss = { showRisk = false })
		}
	}
}

/**
 * The risk style picker behind the reveal's "Risk style ›" row (product
 * audit, 2026-09-05): the four 05 Risk answers, current one checked; a
 * tap re-answers the quiz and the reveal follows. Mirrors ios RiskStyleSheet.
 */
@OptIn(androidx.compose.material3.ExperimentalMaterial3Api::class)
@Composable
internal fun RiskStyleSheet(onDismiss: () -> Unit) {
	val u = figmaUnit()
	val view = LocalView.current
	androidx.compose.material3.ModalBottomSheet(
		onDismissRequest = onDismiss,
		// The phone column's width (owner pick C, 2026-11-16): on every phone 390u is the screen width, so the sheet
		// is unchanged there. iOS's picker is a system sheet (a form sheet on iPad): Platform difference
		// (system-owned, 2026-11-16).
		sheetMaxWidth = (390 * u).dp,
		containerColor = Auth.InputBg,
		scrimColor = Color(0x80000000),
		dragHandle = null,
		shape = RoundedCornerShape(topStart = (16 * u).dp, topEnd = (16 * u).dp),
	) {
		Column(
			verticalArrangement = Arrangement.spacedBy((8 * u).dp),
			modifier = Modifier.fillMaxWidth().padding(horizontal = (20 * u).dp).padding(top = (18 * u).dp, bottom = (30 * u).dp),
		) {
			Text("Risk style", style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (17 * u).sp), color = StakColors.TextPrimary)
			Text("How you’d react to a 10% overnight drop. Change it any time.", style = TextStyle(fontFamily = Geist, fontSize = (12 * u).sp), color = Auth.SubtitleGray, modifier = Modifier.padding(bottom = (6 * u).dp))
			listOf(
				TasteModel.RISK_BUY_MORE to ("Buy more after checking why" to "Comfortable with dips if the story holds"),
				TasteModel.RISK_HOLD to ("Hold and watch it closely" to "I can handle short-term drops"),
				TasteModel.RISK_STEP_AWAY to ("Step away for now" to "Big drops make me uncomfortable"),
				TasteModel.RISK_SELL_SOME to ("Sell some, reduce risk" to "I’d rather protect part of my money"),
			).forEach { (index, copy) ->
				val selected = com.stak.demo.ui.UserProfile.riskStyle == TasteModel.riskStyle(index) && (com.stak.demo.ui.UserProfile.risk == index || com.stak.demo.ui.UserProfile.risk < 0)
				Row(
					verticalAlignment = Alignment.CenterVertically,
					modifier = Modifier
						.fillMaxWidth()
						.background(StakColors.Bg, RoundedCornerShape((12 * u).dp))
						.border((1 * u).dp, if (selected) Color(0x8069B3CA) else Color(0x1AFFFFFF), RoundedCornerShape((12 * u).dp))
						.clickable(interactionSource = remember { MutableInteractionSource() }, indication = com.stak.demo.ui.theme.PressDim) {
							// A light select (P1, owner pick 2026-11-16, from the prototype's sheet rows).
							com.stak.demo.ui.components.StakHaptics.select(view)
							com.stak.demo.ui.UserProfile.risk = index
							com.stak.demo.ui.UserProfile.riskStyle = TasteModel.riskStyle(index)
							// P14: the re-answered risk is kept on the phone too (not in a retake or signed in).
							OnboardingDraft.saveRisk(index)
							com.stak.demo.ui.Session.saveProfile()
							onDismiss()
						}
						.padding(horizontal = (14 * u).dp, vertical = (12 * u).dp),
				) {
					Column(verticalArrangement = Arrangement.spacedBy((2 * u).dp), modifier = Modifier.weight(1f)) {
						Text(TasteModel.riskStyle(index) + " · " + copy.first, style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (13 * u).sp), color = StakColors.TextPrimary)
						Text(copy.second, style = TextStyle(fontFamily = Geist, fontSize = (11 * u).sp), color = Auth.SubtitleGray)
					}
					if (selected) Text("✓", style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (14 * u).sp), color = Auth.LinkTeal)
				}
			}
		}
	}
}
