package com.stak.demo.ui.theme

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.tween
import androidx.compose.foundation.IndicationNodeFactory
import androidx.compose.foundation.interaction.InteractionSource
import androidx.compose.foundation.interaction.PressInteraction
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.toRect
import androidx.compose.ui.graphics.drawscope.ContentDrawScope
import androidx.compose.ui.graphics.drawscope.drawIntoCanvas
import androidx.compose.ui.node.DelegatableNode
import androidx.compose.ui.node.DrawModifierNode
import androidx.compose.ui.node.invalidateDraw
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/**
 * The app's press feedback (product audit, 2026-09-05: every tappable was
 * `indication = null`, so nothing acknowledged a touch). While pressed the
 * target draws at 70% - a quiet fade like Instagram's and Spotify's, with
 * no ripple to fight the frames' flat surfaces. It is a FADE of the
 * target's own pixels, never a painted overlay: the first cut drew a black
 * rect at 30% on top, which on a target with no fill of its own (the tab
 * bar's icons, the top bars' glyphs) showed as a black box (user,
 * 2026-09-05: "when I'm tapping each nav icon I see a black color").
 * Scrims and the video surfaces stay indication-free. Mirrors ios
 * PressDimStyle (opacity 0.7).
 *
 * M5 (owner, 2026-11-21: "All of them" to the lead's option 6, "Every tap shows. Quick taps on scrolling pages currently
 * get no visible press"; lead, finish brief 5): Compose holds a press inside a scrolling page back 100 ms and, for a tap
 * quicker than that, reports the press and its release together, so the switch to 70% and back fell in one frame and
 * never showed. A release now keeps the dim until 100 ms after the press, then eases back over 150 ms
 * ([PressDimTiming]); a press is still the instant 70%, and a cancel (a drag or scroll taking the touch) still clears it
 * at once. Still the fade of the target's own pixels: no ripple, no scale.
 */
object PressDim : IndicationNodeFactory {
	override fun create(interactionSource: InteractionSource): DelegatableNode = PressDimNode(interactionSource)
	override fun equals(other: Any?): Boolean = other === this
	override fun hashCode(): Int = javaClass.hashCode()
}

/** M5's timing (lead, finish brief 5): pure, for the JVM test (SheetMotionTest). */
internal object PressDimTiming {
	/** The house dim: the target at 70% while pressed (2026-09-05). */
	const val DIM = 0.7f

	/** A quick tap shows the dim for at least this long, from its press. */
	const val QUICK_TAP_MILLIS = 100L

	/** Then it eases back to full over this long. */
	const val RELEASE_MILLIS = 150

	/** How long a release keeps the dim before it eases back: what is left of the 100 ms since the press (0 once it is up). */
	fun holdMillis(pressedForMillis: Long): Long = (QUICK_TAP_MILLIS - pressedForMillis).coerceIn(0L, QUICK_TAP_MILLIS)
}

private class PressDimNode(private val interactionSource: InteractionSource) : Modifier.Node(), DrawModifierNode {
	/** 1 = at rest, DIM = pressed. */
	private val alpha = Animatable(1f)
	private var pressedAt = 0L
	private var easeBack: Job? = null

	override fun onAttach() {
		coroutineScope.launch {
			interactionSource.interactions.collect { interaction ->
				when (interaction) {
					is PressInteraction.Press -> {
						easeBack?.cancel()
						pressedAt = android.os.SystemClock.uptimeMillis()
						alpha.snapTo(PressDimTiming.DIM)
						invalidateDraw()
					}
					is PressInteraction.Release -> {
						easeBack?.cancel()
						val hold = PressDimTiming.holdMillis(android.os.SystemClock.uptimeMillis() - pressedAt)
						easeBack = coroutineScope.launch {
							delay(hold)
							alpha.animateTo(1f, tween(PressDimTiming.RELEASE_MILLIS, easing = EaseOut)) { invalidateDraw() }
						}
					}
					is PressInteraction.Cancel -> {
						easeBack?.cancel()
						alpha.snapTo(1f)
						invalidateDraw()
					}
					else -> Unit
				}
			}
		}
	}

	override fun ContentDrawScope.draw() {
		val a = alpha.value
		if (a >= 1f) {
			drawContent()
			return
		}
		// A layer at 70% (easing back to full after a release): everything the node draws (the content, plus any
		// fill or border placed AFTER the clickable in the chain) fades as one, and a target with no fill fades only
		// its glyph - no box.
		layerPaint.alpha = a
		drawIntoCanvas { canvas ->
			canvas.saveLayer(size.toRect(), layerPaint)
			drawContent()
			canvas.restore()
		}
	}

	private val layerPaint = androidx.compose.ui.graphics.Paint()
}
