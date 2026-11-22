package com.stak.demo.ui.onboarding

import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.togetherWith
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.systemBarsPadding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.R
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors
import kotlinx.coroutines.delay
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.offset

/**
 * Onboarding · 06 Preparing deck — Figma node 1554:8998.
 *
 * The closing loader: the box-and-coins hero (same flattened render as
 * the intro), "Building your first deck..." in Sora SemiBold 22, and a
 * live spinner with "Reading your brand picks". Auto-advances into the
 * account flow once the deck is "ready".
 */
@Composable
fun PreparingDeckScreen(onDone: () -> Unit) {
	val u = figmaUnit()
	LaunchedEffect(Unit) {
		delay(1800) // prototype: "After delay 1800ms" → 07 Taste reveal
		onDone()
	}
	// P7 (owner pick, 2026-11-16): inside the same 1800 ms the caption names the three inputs the taste reads - the
	// authored line at 0 ms, then 600 and 1200 ms.
	val reduceMotion = com.stak.demo.ui.components.rememberReduceMotion()
	val density = LocalDensity.current
	var step by remember { mutableIntStateOf(0) }
	LaunchedEffect(Unit) {
		delay(600)
		step = 1
		delay(600)
		step = 2
	}
	// Authored rhythm (1:634, frame y minus the 44 status bar): the frame is
	// TOP-anchored — illustration ink top 245, headline box 648 h28, caption
	// row 694. The flattened hero render carries 66u of baked background
	// above its ink inside the 488u box, so the box tops out at 135.
	Box(
		modifier = Modifier
			.fillMaxSize()
			.background(StakColors.Bg)
			.systemBarsPadding()
			.padding(horizontal = (24 * u).dp),
	) {
		Image(
			painter = painterResource(R.drawable.intro_hero_box),
			contentDescription = null,
			contentScale = ContentScale.Fit,
			modifier = Modifier
				.align(Alignment.TopCenter)
				.offset(y = (135 * u).dp)
				.size((342 * u).dp, (488 * u).dp),
		)
		Text(
			text = "Building your first deck...",
			style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (22 * u).sp, lineHeight = (28 * u).sp, textAlign = TextAlign.Center, lineHeightStyle = FIGMA_LINE_BOX),
			color = StakColors.TextPrimary,
			modifier = Modifier
				.align(Alignment.TopCenter)
				.offset(y = (604 * u).dp)
				.fillMaxWidth(),
		)
		Row(
			verticalAlignment = Alignment.CenterVertically,
			horizontalArrangement = Arrangement.spacedBy((5 * u).dp),
			modifier = Modifier
				.align(Alignment.TopCenter)
				.offset(y = (650 * u).dp),
		) {
			Spinner()
			val caption = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (15 * u).sp, lineHeightStyle = FIGMA_LINE_BOX)
			// The slot is as wide as the authored line (an invisible copy sizes it), so the spinner never moves and the
			// row at rest is the frame. Each step: the old line fades out in 120 ms while the new one rises 4u and fades in
			// over 180 ms EaseOut; Reduce Motion swaps them at once.
			Box(contentAlignment = Alignment.CenterStart) {
				Text(text = "Reading your brand picks", style = caption, color = Auth.FaintText, modifier = Modifier.alpha(0f).clearAndSetSemantics { })
				AnimatedContent(
					targetState = step,
					transitionSpec = {
						if (reduceMotion) {
							EnterTransition.None togetherWith ExitTransition.None using SizeTransform(clip = false)
						} else {
							(fadeIn(tween(180, easing = EaseOut)) + slideInVertically(tween(180, easing = EaseOut)) { with(density) { (4 * u).dp.roundToPx() } }) togetherWith
								fadeOut(tween(120, easing = LinearEasing)) using SizeTransform(clip = false)
						}
					},
					contentAlignment = Alignment.CenterStart,
					label = "loaderCaption",
				) { s ->
					Text(
						text = when (s) {
							0 -> "Reading your brand picks"
							1 -> "Matching your goal"
							else -> "Setting your risk style"
						},
						style = caption,
						color = Auth.FaintText,
					)
				}
			}
		}
	}
}

/** 14dp rotating three-quarter arc in the caption gray. */
@Composable
private fun Spinner() {
	val u = figmaUnit()
	// Reduce Motion and off-screen stop (owner, 2026-11-15, round 2): the arc turns only while the
	// phone allows motion and this page is on screen; otherwise it rests in its authored pose (0).
	val angle = if (com.stak.demo.ui.components.rememberContinuousMotion()) {
		val transition = rememberInfiniteTransition(label = "spinner")
		val turning by transition.animateFloat(
			initialValue = 0f,
			targetValue = 360f,
			animationSpec = infiniteRepeatable(tween(900, easing = LinearEasing)),
			label = "spinnerAngle",
		)
		turning
	} else {
		0f
	}
	Canvas(modifier = Modifier.size((14 * u).dp).rotate(angle)) {
		val stroke = (2.94 * u).dp.toPx()
		drawArc(
			color = Auth.FaintText,
			// The authored ring (1:683) opens at the top-left quadrant: the arc
			// runs from 12 o'clock clockwise to 9 (exact-design audit 2026-09-04).
			startAngle = 270f,
			sweepAngle = 270f,
			useCenter = false,
			topLeft = Offset(stroke / 2f, stroke / 2f),
			size = Size(size.width - stroke, size.height - stroke),
			style = Stroke(width = stroke, cap = StrokeCap.Butt),
		)
	}
}
