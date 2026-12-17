package com.stak.demo.ui.live

import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.input.pointer.PointerEvent
import androidx.compose.ui.input.pointer.PointerId
import androidx.compose.ui.input.pointer.PointerInputChange
import androidx.compose.ui.input.pointer.util.VelocityTracker
import androidx.compose.ui.unit.Velocity
import com.stak.demo.ui.components.DragLift
import com.stak.demo.ui.components.LiftRules
import com.stak.demo.ui.components.SheetMotionRules
import com.stak.demo.ui.components.StakSpring
import com.stak.demo.ui.discover.DeckFling
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Round 5, step 5e (lead ruling A2, finish brief 5e, 2026-11-22: "a release must see the lift"; review G5): the pure
 * rule under the four drags that keep the finger's speed - a sheet's drag to close, the Discover deck, the practice
 * deck, Home's news cards - and what it does to each site's own rule. The lead's four cases: a flick, a 41 ms rest, a
 * 400 ms rest, a cancelled drag. The speeds are Compose's own tracker arithmetic; the events are Compose's own types,
 * built by hand (a hand-built change carries no raw screen position, so through them only the times can be checked -
 * which is all the rule reads). What a finger does on a phone is walk 7's to see.
 */
class DragLiftTest {
	/** The walk phone's density (1080 px wide at 411 dp). */
	private val density = 2.625f

	/** A finger moving [pxPerStep] px every 8 ms, as Compose's tracker measures it (px/s, down positive). */
	private fun trackedSpeed(pxPerStep: Float): Float {
		val tracker = VelocityTracker()
		for (i in 0..8) tracker.addPosition(1_000L + i * 8L, Offset(0f, i * pxPerStep))
		return tracker.calculateVelocity().y
	}

	private fun move(at: Long, y: Float, pointer: Long = 1L): PointerInputChange =
		PointerInputChange(PointerId(pointer), at, Offset(200f, y), true, at - 8L, Offset(200f, y - 20f), true, isInitiallyConsumed = false)

	private fun up(at: Long, y: Float, pointer: Long = 1L): PointerInputChange =
		PointerInputChange(PointerId(pointer), at, Offset(200f, y), false, at - 8L, Offset(200f, y), true, isInitiallyConsumed = false)

	private fun held(at: Long, y: Float, pointer: Long): PointerInputChange =
		PointerInputChange(PointerId(pointer), at, Offset(120f, y), true, at - 8L, Offset(120f, y), true, isInitiallyConsumed = false)

	/** The up Compose synthesises for a cancel from the system (ui 1.7.2 onCancelPointerInput): consumed from the start, on the last event's own time. */
	private fun cancelledUp(at: Long, y: Float, pointer: Long = 1L): PointerInputChange =
		PointerInputChange(PointerId(pointer), at, Offset(200f, y), false, at, Offset(200f, y), true, isInitiallyConsumed = true)

	/** A drag of three moves ending at 1016 ms, then the lift [restMillis] later. */
	private fun dragThenLift(restMillis: Long): DragLift {
		val lift = DragLift()
		lift.start()
		lift.move(move(1_000L, 300f))
		lift.move(move(1_008L, 320f))
		lift.move(move(1_016L, 340f))
		lift.see(PointerEvent(listOf(up(1_016L + restMillis, 340f))))
		return lift
	}

	@Test
	fun theWindowIsComposesOwn() {
		// Compose ui 1.7.2: AssumePointerMoveStoppedMilliseconds = 40, and the up-event fix resets past 40 ms.
		assertEquals(40L, LiftRules.STOPPED_MILLIS)
	}

	@Test
	fun aFlickKeepsItsSpeed() {
		// The lift 8 ms after the last move: no rest. Up to the 40th millisecond it is still one motion.
		assertFalse(LiftRules.rested(lastMoveMillis = 1_016L, liftMillis = 1_024L))
		assertFalse(LiftRules.rested(lastMoveMillis = 1_016L, liftMillis = 1_056L))
		assertFalse(dragThenLift(restMillis = 8L).rested)
		assertFalse(dragThenLift(restMillis = 40L).rested)
		// 30 px every 8 ms is 3750 px/s, and a flick carries all of it.
		val tracked = trackedSpeed(30f)
		assertEquals(3_750f, tracked, 40f)
		assertEquals(tracked, LiftRules.speed(tracked, rested = false), 0f)
		// The sites, as before A2: a sheet 10% down closes on the 1200 dp/s rule; a deck swipe is a fling; a card on its
		// way home keeps its speed toward rest.
		assertTrue(SheetMotionRules.closes(0.1f, LiftRules.speed(tracked, rested = false) / density))
		assertTrue(DeckFling.flung(maxPxPerMs = 3.75f, rested = false))
		assertEquals(-900f, StakSpring.returnVelocity(offset = 200f, velocity = LiftRules.speed(-900f, rested = false)), 0f)
	}

	@Test
	fun aFortyOneMillisecondRestIsARest() {
		assertTrue(LiftRules.rested(lastMoveMillis = 1_016L, liftMillis = 1_057L))
		val lift = dragThenLift(restMillis = 41L)
		assertTrue(lift.rested)
		assertEquals(Velocity.Zero, lift.velocity(8_000f))
		// The same flick's speed, measured before the finger stopped, is not carried.
		val tracked = trackedSpeed(30f)
		assertEquals(0f, LiftRules.speed(tracked, rested = true), 0f)
		// The sheet 10% down returns - it would have closed on the old speed - and returns from still.
		assertFalse(SheetMotionRules.closes(0.1f, LiftRules.speed(tracked, rested = true) / density))
		assertEquals(0f, StakSpring.returnVelocity(offset = 0.1f, velocity = LiftRules.speed(-2f, rested = true)), 0f)
		// The deck: no fling, whatever its fastest event was.
		assertFalse(DeckFling.flung(maxPxPerMs = 3.75f, rested = true))
	}

	@Test
	fun aFourHundredMillisecondRestIsARest() {
		assertTrue(LiftRules.rested(lastMoveMillis = 1_016L, liftMillis = 1_416L))
		val lift = dragThenLift(restMillis = 400L)
		assertTrue(lift.rested)
		assertEquals(Velocity.Zero, lift.velocity(8_000f))
		assertFalse(DeckFling.flung(maxPxPerMs = 9f, rested = true))
		assertFalse(SheetMotionRules.closes(0.29f, LiftRules.speed(trackedSpeed(60f), rested = true) / density))
		// What a rest does not change: the commit thresholds. Past 30% of its height the sheet still closes, and a card
		// dragged past the deck's commit distance still leaves - at the authored 280 ms, never slower (M6).
		assertTrue(SheetMotionRules.closes(0.31f, LiftRules.speed(trackedSpeed(60f), rested = true) / density))
		assertEquals(DeckFling.FLY_MILLIS, DeckFling.flyMillis(remainingPx = 1_000f, releasePxPerMs = LiftRules.speed(3.75f, rested = true)))
		// And a flick that did leave still flies sooner than the authored length.
		assertTrue(DeckFling.flyMillis(remainingPx = 1_000f, releasePxPerMs = LiftRules.speed(12f, rested = false)) < DeckFling.FLY_MILLIS)
	}

	@Test
	fun aCancelledDragHasNoRelease() {
		// No lift at all: it never flings and carries no speed.
		assertTrue(LiftRules.rested(lastMoveMillis = 1_016L, liftMillis = null))
		assertEquals(0f, LiftRules.speed(3_750f, LiftRules.rested(1_016L, null)), 0f)
		val lift = DragLift()
		lift.start()
		lift.move(move(1_000L, 300f))
		lift.move(move(1_008L, 320f))
		lift.end()
		assertTrue(lift.rested)
		assertEquals(Velocity.Zero, lift.velocity(8_000f))
		assertFalse(DeckFling.flung(maxPxPerMs = 3.75f, rested = lift.rested))
		// An up that comes once the drag is over is not its lift.
		lift.see(PointerEvent(listOf(up(1_012L, 320f))))
		assertTrue(lift.rested)
	}

	@Test
	fun aCancelFromTheSystemIsNoLift() {
		// Step 5e's review (5E-A2-1, 2026-11-22): the cancel above is the one where another gesture consumes a move. A
		// cancel from the system reaches the drag as an event - Compose synthesises every pointer going up, the change
		// consumed from the start, on the last event's own time - and the detector, for which a consumed change is a
		// cancel, calls onDragCancel. Seen while the drag is still under way, it is no lift either: taken for one it read
		// as a flick, 0 ms after the last move.
		val lift = DragLift()
		lift.start()
		lift.move(move(1_000L, 300f))
		lift.move(move(1_008L, 320f))
		lift.see(PointerEvent(listOf(cancelledUp(1_008L, 320f))))
		assertTrue(lift.rested)
		assertEquals(Velocity.Zero, lift.velocity(8_000f))
		assertFalse(DeckFling.flung(maxPxPerMs = 3.75f, rested = lift.rested))
		// Two fingers down when it comes: both go up consumed, and it is still no lift.
		val two = DragLift()
		two.start()
		two.move(move(1_000L, 300f))
		two.move(move(1_008L, 320f))
		two.see(PointerEvent(listOf(cancelledUp(1_008L, 320f), cancelledUp(1_008L, 500f, pointer = 2L))))
		assertTrue(two.rested)
		// The same up unconsumed, at the same moment, is the lift - and a flick.
		val real = DragLift()
		real.start()
		real.move(move(1_000L, 300f))
		real.move(move(1_008L, 320f))
		real.see(PointerEvent(listOf(up(1_008L, 320f))))
		assertFalse(real.rested)
	}

	@Test
	fun theLiftIsTheLastFingerUp() {
		// While another finger stays down the detector carries the drag on with it: the first finger's up is not the
		// lift. The lift is the event that leaves no pointer down, on its own time.
		val lift = DragLift()
		lift.start()
		lift.move(move(1_000L, 300f))
		lift.move(move(1_008L, 320f))
		lift.see(PointerEvent(listOf(up(1_012L, 320f), held(1_012L, 500f, pointer = 2L))))
		assertTrue(lift.rested)
		lift.see(PointerEvent(listOf(up(1_600L, 500f, pointer = 2L))))
		// 592 ms after the last move: the second finger rested.
		assertTrue(lift.rested)
		// The same two fingers, the second lifting at once: a flick.
		val quick = DragLift()
		quick.start()
		quick.move(move(1_000L, 300f))
		quick.move(move(1_008L, 320f))
		quick.see(PointerEvent(listOf(up(1_012L, 320f), held(1_012L, 500f, pointer = 2L))))
		quick.see(PointerEvent(listOf(up(1_020L, 500f, pointer = 2L))))
		assertFalse(quick.rested)
	}

	@Test
	fun eachDragIsMeasuredAfresh() {
		// A drag that rested, then a new one that flicks: the first one's lift is forgotten at the new start.
		val lift = dragThenLift(restMillis = 400L)
		assertTrue(lift.rested)
		lift.end()
		lift.start()
		assertTrue(lift.rested)
		lift.move(move(5_000L, 300f))
		lift.move(move(5_008L, 320f))
		lift.see(PointerEvent(listOf(up(5_016L, 320f))))
		assertFalse(lift.rested)
	}

	@Test
	fun theDecksFlingThresholdIsUnchanged() {
		// "Commit thresholds do not change": faster than 1.2 px/ms, exactly as the two decks had it.
		assertEquals(1.2f, DeckFling.FLING_PX_PER_MS, 0f)
		assertFalse(DeckFling.flung(maxPxPerMs = 1.2f, rested = false))
		assertTrue(DeckFling.flung(maxPxPerMs = 1.21f, rested = false))
		assertFalse(DeckFling.flung(maxPxPerMs = 0f, rested = false))
	}
}
