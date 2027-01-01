package com.stak.demo.ui.components

import androidx.compose.foundation.gestures.detectVerticalDragGestures
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.PointerEvent
import androidx.compose.ui.input.pointer.PointerEventPass
import androidx.compose.ui.input.pointer.PointerInputChange
import androidx.compose.ui.input.pointer.PointerInputScope
import androidx.compose.ui.input.pointer.changedToUpIgnoreConsumed
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.input.pointer.util.addPointerInputChange
import androidx.compose.ui.unit.Velocity
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.launch

/**
 * A2 (lead ruling, finish brief 5e, 2026-11-22; review G5): "a release must see the lift." The four drags that keep the
 * finger's speed - a sheet's drag to close (M4), the Discover deck, the practice deck and Home's news cards (M6) - fed
 * their velocity trackers from the drag callback only. Compose's drag detector reports a change only when the finger
 * moved and its end carries no up event, and the tracker measures against its newest sample, not against now: a drag
 * that stopped and rested before the finger lifted still let go at the speed of its last movement - a sheet held still,
 * then released, could close on the flick rule; a held card left or came home at the old speed.
 * Here the lift is seen where it happens ([detectVerticalDragsWithLift], the one piece all four sites use): the up
 * change itself is fed to Compose's VelocityTracker, whose own rule (ui 1.7.2 addPointerInputChange, its fix for
 * b/238654963: an up more than 40 ms after the last move means the pointer had stopped) then drops the old samples, as
 * it does in Compose's own draggable. The rule is restated below with the events' own times - never the clock when the
 * end is handled, so a busy main thread cannot turn a real flick into a rest - because the decks' fling commit needs
 * the same answer ([DragLift.rested]). Pure, for the JVM tests (DragLiftTest).
 * What changes: WHETHER a release that rested leaves (a sheet's 1200 dp/s flick, a deck's 1.2 px/ms fling) and what speed
 * a return carries. The commit thresholds are unchanged, and once a release has decided to leave, the deck's fly-off is
 * never slower than its authored speed (M6; DeckFling).
 * Android only: finish brief 5e gives A2 no iOS twin.
 */
internal object LiftRules {
	/** Compose's own window (ui 1.7.2 VelocityTracker: AssumePointerMoveStoppedMilliseconds, and the 40 ms of its up-event fix). */
	const val STOPPED_MILLIS = 40L

	/**
	 * Had the finger stopped before it lifted? Yes when the lift ([liftMillis], the up event's own time) came more than
	 * 40 ms after the last move the drag reported ([lastMoveMillis], that event's own time). A drag with no lift - a
	 * cancelled one - has no release at all, so it counts as stopped: it never flings and carries no speed.
	 */
	fun rested(lastMoveMillis: Long, liftMillis: Long?): Boolean =
		liftMillis == null || liftMillis - lastMoveMillis > STOPPED_MILLIS

	/** The speed a release carries: what the tracker measured, or none when the finger had stopped ([rested]). */
	fun speed(tracked: Float, rested: Boolean): Float = if (rested) 0f else tracked
}

/**
 * One drag's release (A2): Compose's VelocityTracker fed with the drag's changes and with the up that ends it, and the
 * two event times [LiftRules.rested] reads. [detectVerticalDragsWithLift] drives it and hands it to the site's
 * onDragEnd; a site only reads [velocity] and [rested].
 */
internal class DragLift {
	private val tracker = VelocityTracker()

	/** A drag is under way: only then is an up the lift. */
	private var dragging = false

	/** The event time of the last change the drag reported. */
	private var lastMoveMillis = 0L

	/** The event time of the up that ended the drag; null until it is seen. */
	private var liftMillis: Long? = null

	/** The drag has started (the detector's onDragStart): a new measurement. */
	internal fun start() {
		dragging = true
		lastMoveMillis = 0L
		liftMillis = null
		tracker.resetTracking()
	}

	/** One change of the drag, from the detector's drag callback. */
	internal fun move(change: PointerInputChange) {
		lastMoveMillis = change.uptimeMillis
		tracker.addPointerInputChange(change)
	}

	/**
	 * Every pointer event of the node, on the Initial pass - before the detector, which reads the Main pass, ends the
	 * drag on it. The lift is the event the detector ends on: a pointer goes up and none stays down (while another
	 * finger is down the detector carries the drag on with that one). Its up change goes to the tracker.
	 * An up that arrives consumed is no lift (step 5e's review, 5E-A2-1, 2026-11-22): the detector takes a consumed
	 * change for a cancel and calls onDragCancel, never onDragEnd. That is how a cancel from the system arrives - Compose
	 * synthesises it as every pointer going up, the change consumed from the start, on the last event's own time (ui
	 * 1.7.2 onCancelPointerInput) - and it was recorded here as a lift 0 ms after the last move: a flick. Nothing read
	 * it (a cancel is handed no DragLift), but [LiftRules.rested] says a cancelled drag has no lift, and now it has
	 * none. An up that only a child consumes, on the Main pass, is still unconsumed here: the detector cancels on that
	 * one too, and nothing reads this then either.
	 */
	internal fun see(event: PointerEvent) {
		if (!dragging) return
		val up = event.changes.firstOrNull { it.changedToUpIgnoreConsumed() } ?: return
		if (event.changes.any { it.pressed }) return
		if (up.isConsumed) return
		liftMillis = up.uptimeMillis
		tracker.addPointerInputChange(up)
	}

	/** The drag is over - ended or cancelled. */
	internal fun end() {
		dragging = false
	}

	/** The finger had stopped before it lifted (or the drag was cancelled): this release is no flick. */
	val rested: Boolean get() = LiftRules.rested(lastMoveMillis, liftMillis)

	/** The release speed in px/s (down and right positive), each axis held to [maximum]; none after a rest. */
	fun velocity(maximum: Float): Velocity {
		val tracked = tracker.calculateVelocity(Velocity(maximum, maximum))
		val still = rested
		return Velocity(LiftRules.speed(tracked.x, still), LiftRules.speed(tracked.y, still))
	}
}

/**
 * detectVerticalDragGestures with the lift seen (A2): the same detector and the same callbacks, except that onDragEnd is
 * handed the drag's [DragLift]. Beside the detector, in the same pointer-input node, an observer reads every event on
 * the Initial pass and shows it to the DragLift; a node's Initial pass runs before its Main pass, so by the time the
 * detector calls onDragEnd for an up, the DragLift has that up. The observer consumes nothing and changes no gesture.
 */
internal suspend fun PointerInputScope.detectVerticalDragsWithLift(
	onDragStart: (Offset) -> Unit = { },
	onDragEnd: (DragLift) -> Unit = { },
	onDragCancel: () -> Unit = { },
	onVerticalDrag: (change: PointerInputChange, dragAmount: Float) -> Unit,
) {
	val lift = DragLift()
	coroutineScope {
		// Undispatched, as Compose starts a pointer-input block itself: the observer is waiting before the next event.
		launch(start = CoroutineStart.UNDISPATCHED) {
			awaitPointerEventScope {
				while (true) lift.see(awaitPointerEvent(PointerEventPass.Initial))
			}
		}
		detectVerticalDragGestures(
			onDragStart = {
				lift.start()
				onDragStart(it)
			},
			onDragEnd = {
				onDragEnd(lift)
				lift.end()
			},
			onDragCancel = {
				lift.end()
				onDragCancel()
			},
		) { change, dragAmount ->
			lift.move(change)
			onVerticalDrag(change, dragAmount)
		}
	}
}
