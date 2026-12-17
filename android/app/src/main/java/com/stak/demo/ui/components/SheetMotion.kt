package com.stak.demo.ui.components

import androidx.activity.compose.BackHandler
import androidx.activity.compose.PredictiveBackHandler
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.EnterExitState
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.Easing
import androidx.compose.animation.core.SpringSpec
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshots.Snapshot
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import kotlin.coroutines.cancellation.CancellationException
import kotlin.math.abs
import kotlin.math.roundToInt
import kotlin.math.sqrt
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.launch

/**
 * M3 · M4 · the sheets' half of M2 (owner, 2026-11-21: "when i was using claude app on my phone i love how everything is
 * smooth and easy navigation thats what i want on stak mobile. everything motion, animation was on point", then "All of
 * them" to the lead's options 14, "Sheets rise from the bottom and slide down when closed, instead of appearing all at
 * once.", 9, "Drag a sheet down to close it.", and 12, "Back follows your finger."; the values are the lead's M3 and M4,
 * finish brief 5). One motion for every hand-built sheet - the practice-buy ticket (Discover, Simulate, Stock detail),
 * the sell sheet, Stock detail's Saved to My STAK and News's save success:
 * - enter: the sheet slides up from below (its own height -> 0) over 300 ms on CubicBezierEasing(0, 0, 0.2, 1), the scrim
 *   fading from 0 to its authored alpha over the same 300 ms;
 * - exit: it slides down over 250 ms on CubicBezierEasing(0.4, 0, 1, 1), the scrim fading out with it. An exit that starts
 *   where a drag or a back gesture left the sheet runs the rest of that curve from there, so it never jumps or restarts;
 * - drag (M4): the sheet follows a downward drag 1:1 from its handle or its body; let go past 30% of its height, or
 *   flicked down faster than 1200 dp/s, it closes exactly as its own dismiss does (the receipt's Keep exploring / Done,
 *   the sell receipt's View portfolio), otherwise it returns on the critically damped M1 spring with no overshoot; an
 *   upward drag past rest moves it 0.3x and returns;
 * - system Back (M2): with predictive back on, the sheet follows the gesture 1:1, as it follows a drag - the gesture's
 *   progress is the share of its height it moves down - so it goes down under the thumb; a release short of the system's
 *   commit returns it, a commit runs the rest of the exit from there; a plain Back press plays the exit. A layer that can
 *   follow the gesture takes a PredictiveBackHandler, as M2 says (step 5a left the sheets on BackHandler until this
 *   motion existed).
 * The authored ticket -> receipt morph (SMART_ANIMATE 350) stays the sheets' own AnimatedContent. Under Reduce Motion
 * (Android's "Remove animations") the enter and exit fade instead of slide (I-09), which Compose then plays at once; a
 * drag still moves the sheet. The rules are pure ([SheetMotionRules], [StakSpring]) and JVM-tested (SheetMotionTest).
 * Mirrors ios Components/SheetMotion.swift (SheetMotion, StakSpring): there M3's rise is the M1 spring the brief allows
 * iOS and the fall is easeIn 0.25 s, (0.42, 0, 1, 1); iOS has no system back gesture for a sheet.
 */
internal object SheetMotionRules {
	/** M3: the enter's length. */
	const val ENTER_MILLIS = 300

	/** M3: the enter's curve. */
	val EnterEasing: Easing = CubicBezierEasing(0f, 0f, 0.2f, 1f)

	/** M3: the exit's length. */
	const val EXIT_MILLIS = 250

	/** M3: the exit's curve. */
	val ExitEasing: Easing = CubicBezierEasing(0.4f, 0f, 1f, 1f)

	/** M4: a release past this share of the sheet's height closes it. */
	const val CLOSE_FRACTION = 0.3f

	/** M4: ... and so does a downward flick faster than this, in dp per second. */
	const val CLOSE_VELOCITY_DP_PER_SECOND = 1200f

	/** M4: an upward drag past rest moves the sheet this much of the finger's travel. */
	const val OVERDRAG = 0.3f

	/**
	 * Where a finger [travelPx] from the sheet's rest (down positive) puts a sheet [heightPx] tall, as a share of its height:
	 * down 1:1, up past rest at [OVERDRAG].
	 */
	fun dragFraction(travelPx: Float, heightPx: Float): Float {
		if (heightPx <= 0f) return 0f
		return (if (travelPx >= 0f) travelPx else travelPx * OVERDRAG) / heightPx
	}

	/** The finger travel that holds the sheet at [fraction]: a drag picks the sheet up where it is. */
	fun travelFor(fraction: Float, heightPx: Float): Float =
		if (fraction >= 0f) fraction * heightPx else fraction * heightPx / OVERDRAG

	/** Whether a release closes the sheet: dragged past 30% of its height, or flicked down faster than 1200 dp/s. */
	fun closes(fraction: Float, velocityDpPerSecond: Float): Boolean =
		fraction > CLOSE_FRACTION || velocityDpPerSecond > CLOSE_VELOCITY_DP_PER_SECOND

	/**
	 * A back gesture's progress (0..1) moves the sheet down that share of its height: 1:1, as a drag does (M4). Seeking
	 * the exit's ease-in curve instead would leave the sheet behind the thumb for the first third of the gesture.
	 * [from] is where the gesture found the sheet (review, 2026-11-22): one still rising, or on its way back from a
	 * gesture let go, waits there until the gesture's own place has caught up, as a drag picks the sheet up where it is
	 * ([travelFor]) - it used to snap to rest under a gesture begun inside the 300 ms rise. At rest, or lifted, it is 1:1.
	 */
	fun backFraction(progress: Float, from: Float = 0f): Float = maxOf(from, progress.coerceIn(0f, 1f))

	/** The point of the exit's time (0..1) at which the exit has moved the sheet down [fraction] of its height. */
	fun exitTime(fraction: Float): Float {
		if (fraction <= 0f) return 0f
		if (fraction >= 1f) return 1f
		var low = 0f
		var high = 1f
		repeat(40) {
			val mid = (low + high) / 2f
			if (ExitEasing.transform(mid) < fraction) low = mid else high = mid
		}
		return (low + high) / 2f
	}

	/** What is left of the 250 ms exit for a sheet already down [fraction] of its height. */
	fun exitMillisFrom(fraction: Float): Int = ((1f - exitTime(fraction)) * EXIT_MILLIS).roundToInt()

	/**
	 * The rest of the exit's curve from [fromTime] on, rescaled to run 0..1: an animation from the sheet's place to the
	 * bottom on this easing, over [exitMillisFrom], draws exactly the exit's own curve from that point.
	 */
	fun exitTail(fromTime: Float): Easing {
		val t0 = fromTime.coerceIn(0f, 1f)
		val y0 = ExitEasing.transform(t0)
		return Easing { s -> if (y0 >= 1f) 1f else (ExitEasing.transform(t0 + (1f - t0) * s) - y0) / (1f - y0) }
	}
}

/**
 * The critically damped return of M4 and M6: the M1 spring the iOS app already runs (FlowAnim.spring, response 0.35 s,
 * damping fraction 1.0, i.e. interpolatingSpring(mass 1, stiffness 322.27, damping 35.904)) in Compose's terms - the
 * same stiffness, damping ratio 1. Critically damped, it never bounces past rest; [returnVelocity] keeps the finger's
 * release speed only where that holds (owner, 2026-09-05: no overshoot, no scale on the cards). Mirrors ios
 * Components/SheetMotion.swift (StakSpring).
 */
internal object StakSpring {
	/** The M1 spring's stiffness (response 0.35 s): (2 pi / 0.35)^2. */
	const val STIFFNESS = 322.27f

	/** Its natural frequency, rad/s. */
	val OMEGA: Float = sqrt(STIFFNESS)

	/** The spring itself; [visibilityThreshold] for values that are fractions rather than pixels. */
	fun <T> spec(visibilityThreshold: T? = null): SpringSpec<T> =
		spring(dampingRatio = 1f, stiffness = STIFFNESS, visibilityThreshold = visibilityThreshold)

	/**
	 * The release speed a return to rest keeps, from [offset] (any unit) at [velocity] (the same unit per second). Speed
	 * toward rest carries on into the spring, at most OMEGA x |offset|, the most a critically damped spring can take
	 * without passing rest. Speed away from rest is dropped: it would carry a swipe that did not commit on past the
	 * finger, or a news card past its drag limit.
	 */
	fun returnVelocity(offset: Float, velocity: Float): Float {
		if (offset == 0f || velocity == 0f) return 0f
		val towardRest = (offset > 0f) != (velocity > 0f)
		if (!towardRest) return 0f
		val cap = OMEGA * abs(offset)
		return velocity.coerceIn(-cap, cap)
	}
}

/**
 * One sheet's motion while its host keeps it composed ([SheetHost]): where it is, as a share of its own height, so a
 * sheet that grows or shrinks (the receipt morph, the keyboard) stays put at rest.
 * [shown]: the host is composed with its sheet already up - a page that returns with its sheet still open (after the
 * account lock, from under a page pushed over it, a restored process): the sheet is at rest at once, as it was before
 * M3, instead of rising a second time (review, 2026-11-22). A sheet that opens starts all below, and rises.
 */
internal class SheetMotion(private val scope: CoroutineScope, shown: Boolean = false) {
	/** 1 = all below the screen (the first frame and the end of the exit), 0 = at rest, below 0 = lifted by a resisted drag. */
	private val hidden = Animatable(if (shown) 0f else 1f, visibilityThreshold = 0.0005f)

	/** Reduce Motion's enter and exit: a fade in place of the slide (I-09); a drag or a back gesture slides again. */
	private var fading by mutableStateOf(false)

	/** Reduce Motion, as the host last read it. */
	internal var reduce = false

	/** A close is under way: the sheet takes no new drag or back gesture. */
	var closing = false
		private set

	/** Where the sheet is now. */
	val fraction: Float get() = hidden.value

	/** The scrim's share of its authored alpha: it follows the sheet. */
	fun scrimAlpha(): Float = (1f - hidden.value).coerceIn(0f, 1f)

	/** The sheet surface's alpha: whole, except in Reduce Motion's fade. */
	fun sheetAlpha(): Float = if (fading) scrimAlpha() else 1f

	/** How far down the surface is drawn, in px, for a sheet [heightPx] tall. */
	fun sheetShift(heightPx: Float): Float = if (fading) 0f else hidden.value * heightPx

	/** The rest of the exit, read without subscribing a composition to every frame of the motion. */
	fun exitMillis(): Int = SheetMotionRules.exitMillisFrom(Snapshot.withoutReadObservation { hidden.value })

	/** M3: up from wherever it is (all below, the first time) to rest. */
	suspend fun enter() {
		closing = false
		fading = reduce
		hidden.animateTo(0f, tween(SheetMotionRules.ENTER_MILLIS, easing = SheetMotionRules.EnterEasing))
	}

	/** M3: down from wherever it is, on the rest of the exit's curve. */
	suspend fun exit() {
		closing = true
		fading = reduce
		val from = hidden.value
		val t0 = SheetMotionRules.exitTime(from)
		hidden.animateTo(1f, tween(SheetMotionRules.exitMillisFrom(from), easing = SheetMotionRules.exitTail(t0)))
	}

	/** Starts the exit at once, from a drag's release or a committed back gesture; the host's own exit carries it on. */
	fun close() {
		closing = true
		scope.launch { exit() }
	}

	/** A finger takes the sheet. */
	fun grab() {
		fading = false
	}

	/** The sheet follows the finger. */
	fun dragTo(fraction: Float) {
		scope.launch { hidden.snapTo(fraction) }
	}

	/** Back to rest on the M1 spring, keeping what [StakSpring.returnVelocity] allows of [velocityPerSecond] (heights per second). */
	fun settle(velocityPerSecond: Float) {
		if (closing) return
		scope.launch {
			hidden.animateTo(0f, StakSpring.spec(0.0005f), StakSpring.returnVelocity(hidden.value, velocityPerSecond))
		}
	}

	/** M4: a drag let go at [fraction], moving at [velocityDpPerSecond] (and [velocityPerSecond] heights per second). */
	fun release(fraction: Float, velocityDpPerSecond: Float, velocityPerSecond: Float, onClose: () -> Unit) {
		if (closing) return
		if (SheetMotionRules.closes(fraction, velocityDpPerSecond)) {
			close()
			onClose()
		} else {
			settle(velocityPerSecond)
		}
	}

	/** M2: a back gesture at [progress] holds the sheet that share of its height down - never above [from], where the gesture found it. */
	suspend fun seek(progress: Float, from: Float = 0f) {
		if (closing) return
		fading = false
		hidden.snapTo(SheetMotionRules.backFraction(progress, from))
	}
}

/** The motion of the sheet its [SheetHost] is showing; null outside one (the sheet then sits still, as it did). */
internal val LocalSheetMotion = staticCompositionLocalOf<SheetMotion?> { null }

/**
 * Shows a hand-built sheet while [visible]: it rises (M3) as it comes and slides down as it goes, staying composed until
 * its exit is over. A host keeps its own open flag exactly as before - the flag is still the sheet's state. A sheet that
 * rides out with its page (B2, B20: the host leaves [visible] on) is carried by the page's push as before.
 */
@Composable
internal fun SheetHost(visible: Boolean, content: @Composable () -> Unit) {
	val reduce = rememberReduceMotion()
	val keyboard = LocalSoftwareKeyboardController.current
	AnimatedVisibility(visible = visible, enter = EnterTransition.None, exit = ExitTransition.None, label = "sheet") {
		val scope = rememberCoroutineScope()
		// A host first composed with its sheet already up starts its presence at Visible; one that opens starts at PreEnter
		// (AnimatedVisibility, Compose 1.7.2). Only the second rises (SheetMotion's `shown`; review, 2026-11-22).
		val motion = remember { SheetMotion(scope, shown = transition.currentState == EnterExitState.Visible) }
		SideEffect { motion.reduce = reduce }
		// The sheet's presence: AnimatedVisibility keeps it composed until this ends - exactly the rest of its exit.
		transition.animateFloat(
			transitionSpec = { if (targetState == EnterExitState.PostExit) tween(motion.exitMillis()) else snap() },
			label = "sheetPresence",
		) { if (it == EnterExitState.Visible) 1f else 0f }
		LaunchedEffect(transition.targetState) {
			if (transition.targetState == EnterExitState.PostExit) {
				// The keyboard goes as the sheet starts down, as it did when the sheet vanished at once.
				keyboard?.hide()
				motion.exit()
			} else {
				motion.enter()
			}
		}
		// A sheet on its way out takes no touch (review, 2026-11-22). It stays composed for the 250 ms of its slide (M3),
		// and the slide carries its controls down under the finger: a second tap on the ticket's "Not yet" or the sell
		// sheet's "Back" could land on the Confirm button passing beneath it and place the buy, or sell the position -
		// before M3 these closes took the sheet away in one frame. Every touch is taken before the sheet's children see
		// it (the Initial pass, parent first) from the frame the host's flag turns off, or a drag or a Back lets the sheet
		// go; a press already down then ends as a cancel, not a tap. A sheet at rest, or riding out with its page (B2,
		// B20: no exit runs), is untouched. The box is the size its content already is - every hosted sheet fills its
		// page.
		Box(
			modifier = Modifier.fillMaxSize().pointerInput(motion) {
				awaitPointerEventScope {
					while (true) {
						val event = awaitPointerEvent(PointerEventPass.Initial)
						if (motion.closing || transition.targetState == EnterExitState.PostExit) event.changes.forEach { it.consume() }
					}
				}
			},
		) {
			CompositionLocalProvider(LocalSheetMotion provides motion) { content() }
		}
	}
}

/** A sheet scaffold's hold on its host's motion: the motion, and the scaffold's own dismiss, which a drag that closes it runs. */
internal class SheetDrag(val motion: SheetMotion, val close: State<() -> Unit>)

/** For a sheet scaffold: its host's motion with [onDismiss] (M4: a drag closes the sheet exactly as its dismiss does); null outside a [SheetHost]. */
@Composable
internal fun rememberSheetDrag(onDismiss: () -> Unit): SheetDrag? {
	val motion = LocalSheetMotion.current ?: return null
	val close = rememberUpdatedState(onDismiss)
	return remember(motion) { SheetDrag(motion, close) }
}

/** The scrim follows its sheet (M3): 0 below the screen, its authored alpha at rest. Goes before the scrim's background. */
internal fun Modifier.sheetScrim(sheet: SheetDrag?): Modifier =
	if (sheet == null) this else this.graphicsLayer { alpha = sheet.motion.scrimAlpha() }

/**
 * The sheet surface's motion (M3, M4): the drag on its handle and body, the slide, and - while a resisted upward drag
 * lifts it - its own [fill] carried down to the screen's edge, so no gap opens under it. Goes first on the surface,
 * before its clip and background; the drag reads the finger in the page's own space, so the moving sheet never moves
 * the measurement. Taps inside the sheet still reach its controls.
 */
internal fun Modifier.sheetSurface(sheet: SheetDrag?, fill: Color): Modifier {
	if (sheet == null) return this
	val motion = sheet.motion
	return this
		.pointerInput(motion) {
			var travel = 0f
			var active = false
			// A2 (lead ruling, finish brief 5e, 2026-11-22; review G5): the drag's speed comes from the shared DragLift, which
			// is fed each drag change and the up that ends the drag (detectVerticalDragsWithLift) - this site kept its own
			// VelocityTracker, fed from the drag callback only, so a sheet dragged a little, held still, then let go could
			// still close on the 1200 dp/s rule at the speed of its last movement. A release after a rest has no speed: it
			// closes past 30% of the height, as before, and otherwise returns from still. The thresholds are unchanged.
			detectVerticalDragsWithLift(
				onDragStart = {
					active = !motion.closing
					if (active) {
						travel = SheetMotionRules.travelFor(motion.fraction, size.height.toFloat())
						motion.grab()
					}
				},
				onDragEnd = { lift ->
					if (active) {
						active = false
						val height = size.height.toFloat()
						// Down positive, px/s; none when the finger had stopped before it lifted (A2).
						val v = lift.velocity(viewConfiguration.maximumFlingVelocity).y
						motion.release(
							fraction = SheetMotionRules.dragFraction(travel, height),
							velocityDpPerSecond = v / density,
							velocityPerSecond = if (height > 0f) v / height else 0f,
							onClose = sheet.close.value,
						)
					}
				},
				onDragCancel = {
					if (active) {
						active = false
						motion.settle(0f)
					}
				},
			) { change, dragAmount ->
				if (active) {
					change.consume()
					travel += dragAmount
					motion.dragTo(SheetMotionRules.dragFraction(travel, size.height.toFloat()))
				}
			}
		}
		.graphicsLayer {
			translationY = motion.sheetShift(size.height)
			alpha = motion.sheetAlpha()
		}
		.drawBehind {
			val lift = -motion.sheetShift(size.height)
			if (lift > 0f) drawRect(fill, topLeft = Offset(0f, size.height - 1f), size = Size(size.width, lift + 1f))
		}
}

/**
 * System Back for a sheet (M2): inside a [SheetHost] the sheet follows the gesture down and a commit runs [onBack] (the
 * same close as before) while the exit carries on from there; a cancelled gesture returns the sheet on the M1 spring.
 * Outside one, a plain BackHandler. [enabled] exactly as the BackHandler it replaces.
 */
@Composable
internal fun SheetBackHandler(enabled: Boolean, onBack: () -> Unit) {
	val motion = LocalSheetMotion.current
	if (motion == null) {
		BackHandler(enabled = enabled, onBack = onBack)
		return
	}
	val back by rememberUpdatedState(onBack)
	PredictiveBackHandler(enabled = enabled) { progress ->
		// A sheet a drag already let go of has run its dismiss: this Back (in the frame before the host's flag turns the
		// handler off) moves nothing and closes nothing twice. The progress is still collected, as the handler requires.
		val already = motion.closing
		// Where the gesture finds the sheet: one still rising waits there for the gesture (SheetMotionRules.backFraction).
		val from = motion.fraction
		try {
			progress.collect { event -> if (!already) motion.seek(event.progress, from) }
			if (!already) {
				motion.close()
				back()
			}
		} catch (e: CancellationException) {
			if (!already) motion.settle(0f)
			throw e
		}
	}
}
