package com.stak.demo.ui.onboarding

import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.R
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * Onboarding · 01 Welcome — Figma node 1554:8475.
 *
 * Value-prop intro after the splash: headline + subcopy, the blue box
 * spilling glass brand coins (the whole Figma group flattened into one
 * bundled render, glows included), and the sharp gradient "Get started"
 * CTA with the "Takes about a minute" caption.
 *
 * Owner picks 2026-11-16 ("all"): the caption reads "Takes a couple of minutes" (P15); the hero lands on the first
 * arrival - 200 ms in it fades up over 260 ms EaseOut while it rises 14u and grows from 97% with spring(0.7, 220) -
 * then floats 3u (y = 3u sin(2 pi t / 3200 ms)) while the page is on screen (P1). Back and a resumed flow only float;
 * Reduce Motion keeps the authored pose. Welcome counts as step 1 of 6 for the step bar (P2).
 * P13's "Already have an account? Sign in" row under the caption left with P13 (owner, 2026-11-21; lead ruling C5,
 * finish brief 4c): Create account comes before this page again and carries the Sign in link, and the hero's weighted
 * box has the ~30u the row took back, so the art is drawn in its authored 342x488 box as before the picks.
 */
@Composable
fun IntroScreen(onGetStarted: () -> Unit) {
	val u = figmaUnit()
	val reduceMotion = com.stak.demo.ui.components.rememberReduceMotion()
	// The land plays once (P14 keeps it across a closed app); Back and Reduce Motion show the authored pose.
	val land = remember { !OnboardingDraft.heroLanded && !reduceMotion }
	val heroAlpha = remember { Animatable(if (land) 0f else 1f) }
	// 1 = 14u low at 97%, 0 = at rest.
	val heroLift = remember { Animatable(if (land) 1f else 0f) }
	var floating by remember { mutableStateOf(!land) }
	LaunchedEffect(Unit) {
		OnboardingProgress.shown = 1f / 6f
		OnboardingDraft.markHeroLanded()
		if (!land) return@LaunchedEffect
		delay(200)
		launch { heroAlpha.animateTo(1f, tween(260, easing = EaseOut)) }
		heroLift.animateTo(0f, spring(dampingRatio = 0.7f, stiffness = 220f))
		floating = true
	}
	// The float runs only while the page is on screen and motion is allowed; stopped, the hero rests as drawn.
	val float = if (floating && com.stak.demo.ui.components.rememberContinuousMotion()) {
		rememberInfiniteTransition(label = "heroFloat").animateFloat(
			initialValue = 0f,
			targetValue = 1f,
			animationSpec = infiniteRepeatable(tween(3200, easing = LinearEasing)),
			label = "heroFloatPhase",
		)
	} else {
		null
	}
	Artboard(modifier = Modifier.background(StakColors.Bg)) {
		Column(
			verticalArrangement = Arrangement.spacedBy((16 * u).dp),
			modifier = Modifier
				.weight(1f)
				.fillMaxWidth()
				.padding(horizontal = (24 * u).dp)
				.padding(top = (24 * u).dp),
		) {
			// Authored gap 12 (title box 68+62 -> subtitle 142). Sora 26 at line
			// height 31 is BELOW the face's natural 32.8, and Compose does not let
			// a line box shrink under natural, so the two-line title measures 1.8
			// taller than the frame's 62; the gap absorbs it (StakTest vs the 2x
			// export of 1:179, 2026-09-05: subtitle sat +1.8 under the title).
			Column(verticalArrangement = Arrangement.spacedBy((10.2 * u).dp)) {
				Text(
					text = "Find stocks you actually understand.",
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (26 * u).sp, lineHeight = (31 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = StakColors.TextPrimary,
				)
				Text(
					// The authored two-line shape breaks after "simple," (1:179). With the
					// static Geist face the run is ~0.7% narrower than Figma's, so "clear"
					// slipped onto line 1 - the break is explicit (2026-09-05).
					text = "STAK turns brands you already know into simple,\nclear stock ideas, so you can invest with confidence.",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (14 * u).sp, lineHeight = (21 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Auth.SubtitleGray,
					modifier = Modifier.width((342 * u).dp),
				)
			}
			// Hero — flattened Figma group (render bounds 342x488 at 1x),
			// scaled to the artboard unit so proportions hold on wide devices.
			Box(
				// The hero art render sits at authored y235 (Hero frame y200 +
				// 34.95; the flattened group's first vector tops out at 235.5 in
				// 1:179). The old 33.15 was measured while the title block ran 1.8
				// tall - that excess now lives in the title/subtitle gap above, so
				// the pad is the authored one again (StakTest, 2026-09-05).
				modifier = Modifier.weight(1f).fillMaxWidth(),
				contentAlignment = Alignment.TopCenter,
			) {
				Image(
					// Z8 (lead ruling, finish brief 5d, 2026-11-22): from the decoded-bitmap cache - a start that is signed out
					// prepares this picture once the splash has gone and holds it until the onboarding ends (06 Preparing
					// deck draws it once more). The same BitmapPainter painterResource gave.
					painter = com.stak.demo.ui.components.StakBitmaps.painter(R.drawable.intro_hero_box),
					contentDescription = null,
					contentScale = ContentScale.Fit,
					modifier = Modifier
						.padding(top = (34.95 * u).dp)
						.size((342 * u).dp, (488 * u).dp)
						// The land and the float are layer transforms: the layout never moves (P1).
						.graphicsLayer {
							alpha = heroAlpha.value
							val lift = heroLift.value
							val bob = float?.let { 3f * kotlin.math.sin(2f * kotlin.math.PI.toFloat() * it.value) } ?: 0f
							translationY = (14f * lift + bob) * u * this.density
							val s = 1f - 0.03f * lift
							scaleX = s
							scaleY = s
						},
				)
			}
		}
		Column(
			horizontalAlignment = Alignment.CenterHorizontally,
			verticalArrangement = Arrangement.spacedBy((10 * u).dp),
			modifier = Modifier.fillMaxWidth().padding(top = (8 * u).dp, bottom = (26 * u).dp),
		) {
			AuthCta(text = "Get started", onClick = onGetStarted)
			Text(
				// P15 (owner pick, 2026-11-16): the promise stays true with the steps the picks add (was "Takes about a minute").
				text = "Takes a couple of minutes",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp),
				color = Auth.FaintText,
			)
		}
	}
}
