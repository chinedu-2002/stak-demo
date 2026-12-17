package com.stak.demo.ui.onboarding

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.AnimationVector1D
import androidx.compose.animation.core.EaseInOut
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.togetherWith
import androidx.compose.foundation.Image
import androidx.compose.foundation.ScrollState
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.gestures.animateScrollBy
import androidx.compose.foundation.gestures.scrollBy
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.DrawScope
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.lerp
import androidx.compose.ui.layout.onGloballyPositioned
import androidx.compose.ui.layout.positionInRoot
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.R
import com.stak.demo.ui.components.rememberReduceMotion
import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import com.stak.demo.ui.theme.Geist
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * The onboarding feel pass (owner picks 2026-11-16, "all": P1 feel, P2 the step bar, P3 + P4 the reactions said by
 * the STAK mark): the shared pieces every onboarding screen uses, with the clickable prototype's values
 * (scratchpad onboarding/prototype app.js + style.css). STAK's own brand only: teal #69B3CA on the #2A3346 track,
 * the STAK mark, no other company's character, colours or sounds. Mirrors ios Onboarding/OnboardingFeel.swift.
 */
internal object Feel {
	val Track = Color(0xFF2A3346)
	val Teal = Color(0xFF69B3CA)
	/** The glow's top colour: the CTA gradient's light stop. */
	val TealHi = Color(0xFFA6E4F7)
	val Card = Color(0xFF181F30)
	/** The voice circle's 1u inside border: #69B3CA at 40%. */
	val TealRim = Color(0x6669B3CA)
}

/**
 * The value the step bar last showed (P2), memory only: each bar fills from it to its own value. 01 Welcome sets
 * 1/6; a retake's entry (each Taste & risk Change / Retake) and a resumed flow (P14) clear it, so their first bar is
 * drawn at its value without filling. Mirrors ios OnboardingProgress.
 */
internal object OnboardingProgress {
	var shown: Float? = null
}

/**
 * The step bar (P2): 5u, radius 2.5u, #2A3346 track, #69B3CA fill, beside "STEP n OF 6" (12u from the back circle
 * and from the label). On its first composition it fills from [OnboardingProgress.shown] to [value]: forward waits
 * 250 ms (the push is still landing), then 450 ms FastOutSlowIn, and with [glowOnFill] the fill glows once (#69B3CA
 * -> #A6E4F7 in 150 ms EaseOut, back in 450 ms EaseInOut: the reveal's 6/6); back shrinks in 300 ms EaseOut; equal or
 * Reduce Motion draws the value. Read in the draw phase only. Hidden from screen readers: the label says the step.
 */
@Composable
internal fun StepProgressBar(value: Float, modifier: Modifier = Modifier, glowOnFill: Boolean = false) {
	val u = figmaUnit()
	val reduceMotion = rememberReduceMotion()
	// Where this bar starts, read once; from here on it is the value shown.
	val from = remember {
		val start = OnboardingProgress.shown ?: value
		OnboardingProgress.shown = value
		start
	}
	val fraction = remember { Animatable(if (reduceMotion) value else from) }
	val glow = remember { Animatable(0f) }
	LaunchedEffect(Unit) {
		when {
			reduceMotion || kotlin.math.abs(from - value) < 0.0001f -> fraction.snapTo(value)
			value > from -> {
				delay(250)
				fraction.animateTo(value, tween(450, easing = FastOutSlowInEasing))
				if (glowOnFill) {
					glow.animateTo(1f, tween(150, easing = EaseOut))
					glow.animateTo(0f, tween(450, easing = EaseInOut))
				}
			}
			else -> fraction.animateTo(value, tween(300, easing = EaseOut))
		}
	}
	Box(
		modifier = modifier
			.height((5 * u).dp)
			.clearAndSetSemantics { }
			.drawBehind {
				val r = CornerRadius((2.5 * u).dp.toPx())
				drawRoundRect(color = Feel.Track, cornerRadius = r)
				val w = size.width * fraction.value.coerceIn(0f, 1f)
				if (w > 0f) drawRoundRect(color = lerp(Feel.Teal, Feel.TealHi, glow.value), size = Size(w, size.height), cornerRadius = r)
			},
	)
}

/**
 * The scroll column a reaction may have to bring into view on a short phone (prototype revealInScroll): its state,
 * and its viewport's bottom in root coordinates, measured by [revealViewport] placed before verticalScroll.
 */
internal class RevealScroll(val state: ScrollState) {
	internal var viewportBottom = Float.NaN

	/** Scrolls by how far [bottom] (root px) runs past the viewport, plus 14u: 250 ms EaseOut, at once under Reduce Motion. */
	suspend fun reveal(bottom: Float, u: Float, density: Density, reduceMotion: Boolean) {
		if (bottom.isNaN() || viewportBottom.isNaN()) return
		val over = bottom - viewportBottom + with(density) { (14 * u).dp.toPx() }
		if (over <= 0f) return
		if (reduceMotion) state.scrollBy(over) else state.animateScrollBy(over, tween(250, easing = EaseOut))
	}
}

/** Measures the scroll column's viewport for [RevealScroll]; chain it before `verticalScroll`. */
internal fun Modifier.revealViewport(reveal: RevealScroll): Modifier =
	onGloballyPositioned { reveal.viewportBottom = it.positionInRoot().y + it.size.height }

/**
 * The guide voice (P3 + P4): the reaction line said by the STAK mark. A 32u #181F30 circle with a 1u teal-40% rim
 * and the 18u mark, 8u, then a #181F30 bubble (12u corners, 4u at the bottom-start), 10u x 12u padding, Geist 12/16
 * white, at most 280u wide and two lines; bottom-aligned, at the content's start or [centered]. No face, no eyes, no
 * name, no idle motion, and nothing at all while [text] is empty, so every screen at rest is its frame.
 * Motion (prototype Reaction.voice): the first line pops the circle in at 120 ms (alpha 120 ms, scale 0.6 -> 1
 * spring(0.6, 500)) and raises the bubble at 180 ms (6u, 220 ms EaseOut); a new line nods the mark (-8 deg in 80 ms
 * EaseOut, back in 180 ms EaseInOut), crossfades the text (out 120 ms, in 160 ms EaseOut after 120 ms) and resizes the
 * bubble (200 ms EaseOut); cleared, it fades out in 120 ms. Reduce Motion: fades only. A first composition with a line
 * (a screen returned to) shows it at once. The line is a polite live region; 150 ms after a change it scrolls itself
 * into view through [reveal] when the phone is short.
 */
@Composable
internal fun GuideVoice(text: String, modifier: Modifier = Modifier, centered: Boolean = false, reveal: RevealScroll? = null) {
	val u = figmaUnit()
	val density = LocalDensity.current
	val reduceMotion = rememberReduceMotion()
	// The line drawn: it outlives a cleared text until the fade-out ends.
	var line by remember { mutableStateOf(text) }
	val last = remember { arrayOf(text) }
	val voiceAlpha = remember { Animatable(1f) }
	val markAlpha = remember { Animatable(1f) }
	val markScale = remember { Animatable(1f) }
	val markTurn = remember { Animatable(0f) }
	val bubbleAlpha = remember { Animatable(1f) }
	// Units below rest.
	val bubbleDrop = remember { Animatable(0f) }
	val bottom = remember { floatArrayOf(Float.NaN) }
	LaunchedEffect(text) {
		val before = last[0]
		last[0] = text
		if (text == before) return@LaunchedEffect
		if (text.isEmpty()) {
			voiceAlpha.animateTo(0f, tween(120, easing = LinearEasing))
			line = ""
			return@LaunchedEffect
		}
		if (before.isEmpty()) {
			// The first reaction on this screen: set the entrance's start pose before the line is drawn.
			voiceAlpha.snapTo(1f)
			markAlpha.snapTo(0f)
			markScale.snapTo(if (reduceMotion) 1f else 0.6f)
			markTurn.snapTo(0f)
			bubbleAlpha.snapTo(0f)
			bubbleDrop.snapTo(if (reduceMotion) 0f else 6f)
			line = text
			launch {
				delay(120)
				launch { markAlpha.animateTo(1f, tween(120, easing = LinearEasing)) }
				if (!reduceMotion) markScale.animateTo(1f, spring(dampingRatio = 0.6f, stiffness = 500f))
			}
			launch {
				delay(180)
				launch { bubbleAlpha.animateTo(1f, tween(if (reduceMotion) 150 else 220, easing = if (reduceMotion) LinearEasing else EaseOut)) }
				if (!reduceMotion) bubbleDrop.animateTo(0f, tween(220, easing = EaseOut))
			}
		} else {
			line = text
			// A line that arrives while the voice is still entering or leaving finishes the entrance first.
			launch { voiceAlpha.animateTo(1f, tween(120, easing = LinearEasing)) }
			launch { markAlpha.animateTo(1f, tween(120, easing = LinearEasing)) }
			launch { markScale.animateTo(1f, spring(dampingRatio = 0.6f, stiffness = 500f)) }
			launch { bubbleAlpha.animateTo(1f, tween(150, easing = EaseOut)) }
			launch { bubbleDrop.animateTo(0f, tween(150, easing = EaseOut)) }
			if (!reduceMotion) {
				launch {
					markTurn.animateTo(-8f, tween(80, easing = EaseOut))
					markTurn.animateTo(0f, tween(180, easing = EaseInOut))
				}
			}
		}
		delay(150)
		reveal?.reveal(bottom[0], u, density, reduceMotion)
	}
	Box(
		modifier = modifier
			.fillMaxWidth()
			// The slot keeps 16u while empty (prototype .react-slot min-height), so the sections under it sit at rest
			// where they will sit once it speaks.
			.heightIn(min = (16 * u).dp)
			// One node speaks the line, politely, each time it changes; the circle is decoration.
			.clearAndSetSemantics {
				if (line.isNotEmpty()) contentDescription = line
				liveRegion = LiveRegionMode.Polite
			},
		contentAlignment = if (centered) Alignment.TopCenter else Alignment.TopStart,
	) {
		if (line.isNotEmpty()) {
			Row(
				verticalAlignment = Alignment.Bottom,
				horizontalArrangement = Arrangement.spacedBy((8 * u).dp),
				modifier = Modifier
					.onGloballyPositioned { bottom[0] = it.positionInRoot().y + it.size.height }
					.graphicsLayer { alpha = voiceAlpha.value },
			) {
				VoiceMark(
					size = 32f,
					mark = 18f,
					modifier = Modifier.graphicsLayer {
						alpha = markAlpha.value
						scaleX = markScale.value
						scaleY = markScale.value
						rotationZ = markTurn.value
					},
				)
				Box(
					modifier = Modifier
						.graphicsLayer {
							alpha = bubbleAlpha.value
							translationY = bubbleDrop.value * u * this.density
						}
						.widthIn(max = (280 * u).dp)
						.background(
							Feel.Card,
							RoundedCornerShape(topStart = (12 * u).dp, topEnd = (12 * u).dp, bottomEnd = (12 * u).dp, bottomStart = (4 * u).dp),
						)
						.padding(horizontal = (12 * u).dp, vertical = (10 * u).dp),
				) {
					AnimatedContent(
						targetState = line,
						transitionSpec = {
							if (reduceMotion) {
								fadeIn(tween(160, easing = LinearEasing)) togetherWith ExitTransition.None using SizeTransform(clip = false) { _, _ -> snap() }
							} else {
								fadeIn(tween(160, delayMillis = 120, easing = EaseOut)) togetherWith fadeOut(tween(120, easing = LinearEasing)) using
									SizeTransform(clip = false) { _, _ -> tween(200, easing = EaseOut) }
							}
						},
						label = "guideLine",
					) { shown ->
						Text(
							text = shown,
							style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
							color = Color.White,
							maxLines = 2,
						)
					}
				}
			}
		}
	}
}

/** The voice's circle: #181F30, a 1u teal-40% rim inside it, the STAK mark at its centre (32u/18u). */
@Composable
internal fun VoiceMark(size: Float, mark: Float, modifier: Modifier = Modifier) {
	val u = figmaUnit()
	Box(
		modifier = modifier
			.size((size * u).dp)
			.background(Feel.Card, CircleShape)
			.border((1 * u).dp, Feel.TealRim, CircleShape),
		contentAlignment = Alignment.Center,
	) {
		Image(painter = painterResource(R.drawable.ic_stak_logo_mark), contentDescription = null, modifier = Modifier.size((mark * u).dp))
	}
}

/**
 * pop (P1): the logo or glyph inside a chosen tile or card, 1.00 -> 1.15 in 100 ms EaseOut -> 1.00 in 160 ms
 * EaseInOut. Only that element scales: the tile or card never moves. Callers skip it under Reduce Motion.
 */
internal suspend fun Animatable<Float, AnimationVector1D>.pop() {
	animateTo(1.15f, tween(100, easing = EaseOut))
	animateTo(1f, tween(160, easing = EaseInOut))
}

/** popIn (P1): a mark or check that appears - alpha 0 -> 1 over 120 ms, scale 0.6 -> 1 with spring(0.6, 500); Reduce Motion: alpha only. */
internal class PopInState(shown: Boolean, reduceMotion: Boolean) {
	val alpha = Animatable(if (shown) 1f else 0f)
	val scale = Animatable(if (shown || reduceMotion) 1f else 0.6f)

	suspend fun play() {
		if (alpha.value >= 1f && scale.value >= 1f) return
		coroutineScope {
			launch { alpha.animateTo(1f, tween(120, easing = LinearEasing)) }
			scale.animateTo(1f, spring(dampingRatio = 0.6f, stiffness = 500f))
		}
	}
}

internal fun Modifier.popIn(state: PopInState): Modifier = graphicsLayer {
	alpha = state.alpha.value
	scaleX = state.scale.value
	scaleY = state.scale.value
}

/**
 * A popIn keyed by [key] (the mark that appears, the initial that changes): a new key pops in when [enabled]. The
 * first composition shows it at rest, so a screen returned to is drawn as it was left, and the new state is made in
 * the same composition as the change, so the first frame never flashes the mark at full strength.
 */
@Composable
internal fun rememberPopIn(key: Any?, enabled: Boolean = true): PopInState {
	val reduceMotion = rememberReduceMotion()
	val composed = remember { booleanArrayOf(false) }
	val state = remember(key) { PopInState(shown = !(composed[0] && enabled), reduceMotion = reduceMotion) }
	SideEffect { composed[0] = true }
	LaunchedEffect(state) { state.play() }
	return state
}

/** rise (P1): alpha 0 -> 1 and y +distance u -> 0 over the duration, EaseOut; Reduce Motion: alpha only, 150 ms. */
internal class RiseState(shown: Boolean) {
	val alpha = Animatable(if (shown) 1f else 0f)
	/** Units below rest. */
	val drop = Animatable(0f)

	suspend fun play(reduceMotion: Boolean, distance: Float = 6f, duration: Int = 220, delayMs: Long = 0) {
		alpha.snapTo(0f)
		drop.snapTo(if (reduceMotion) 0f else distance)
		if (delayMs > 0) delay(delayMs)
		coroutineScope {
			launch { alpha.animateTo(1f, tween(if (reduceMotion) 150 else duration, easing = if (reduceMotion) LinearEasing else EaseOut)) }
			if (!reduceMotion) drop.animateTo(0f, tween(duration, easing = EaseOut))
		}
	}
}

internal fun Modifier.rise(state: RiseState, u: Float): Modifier = graphicsLayer {
	alpha = state.alpha.value
	translationY = state.drop.value * u * this.density
}

/**
 * The ring (P8 today's dot, P12 and P9 the Discover pills; P11's You're all set drew one until that page was removed -
 * Y1, owner 2026-11-22): a [track] circle and an [arc] from
 * 12 o'clock with round caps, the stroke's outer edge on the box edge - Discover's deck-ring colours. Nothing of the
 * arc is drawn at 0, so a ring about to draw shows no cap dot.
 */
internal fun DrawScope.drawFeelRing(progress: Float, strokeWidth: Float, arc: Color, track: Color? = Feel.Track) {
	val inset = strokeWidth / 2f
	val box = Size(size.width - strokeWidth, size.height - strokeWidth)
	if (track != null) drawCircle(color = track, radius = box.minDimension / 2f, style = Stroke(width = strokeWidth))
	if (progress > 0.001f) {
		drawArc(
			color = arc,
			startAngle = -90f,
			sweepAngle = 360f * progress.coerceAtMost(1f),
			useCenter = false,
			topLeft = Offset(inset, inset),
			size = box,
			style = Stroke(width = strokeWidth, cap = StrokeCap.Round),
		)
	}
}
