package com.stak.demo.ui.live

import androidx.compose.animation.core.AnimationVector1D
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.VectorConverter
import androidx.compose.animation.core.tween
import com.stak.demo.ui.UndoPillFade
import com.stak.demo.ui.components.SheetMotionRules
import com.stak.demo.ui.components.StakSpring
import com.stak.demo.ui.components.Warmup
import com.stak.demo.ui.discover.DeckFling
import com.stak.demo.ui.discover.SaveChipWords
import com.stak.demo.ui.theme.PressDimTiming
import kotlin.math.PI
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Round 5, step 5b (owner, 2026-11-21: "when i was using claude app on my phone i love how everything is smooth and easy
 * navigation thats what i want on stak mobile. everything motion, animation was on point", then "All of them"; the lead's
 * motion values M3-M7, finish brief 5): the pure rules under the sheets (M3 rise and slide, M4 drag to close, M2's back
 * seek), the press timing (M5), the flicks (M6), the fades (M7), and the round's small board items X4-X6. The springs
 * and tweens are checked with Compose's own animation arithmetic. What the screen shows is walk 7's to see.
 */
class SheetMotionTest {
	@Test
	fun theSheetsRunOnTheLeadsValues() {
		// M3: enter 300 ms on CubicBezierEasing(0, 0, 0.2, 1); exit 250 ms on CubicBezierEasing(0.4, 0, 1, 1).
		assertEquals(300, SheetMotionRules.ENTER_MILLIS)
		assertEquals(250, SheetMotionRules.EXIT_MILLIS)
		assertEquals(CubicBezierEasing(0f, 0f, 0.2f, 1f), SheetMotionRules.EnterEasing)
		assertEquals(CubicBezierEasing(0.4f, 0f, 1f, 1f), SheetMotionRules.ExitEasing)
		// M4: past 30% of the height, or faster than 1200 dp/s down; an upward drag at 0.3x.
		assertEquals(0.3f, SheetMotionRules.CLOSE_FRACTION, 0f)
		assertEquals(1200f, SheetMotionRules.CLOSE_VELOCITY_DP_PER_SECOND, 0f)
		assertEquals(0.3f, SheetMotionRules.OVERDRAG, 0f)
		// The enter decelerates (well up by a third of its time), the exit accelerates (barely moved by a third).
		assertTrue(SheetMotionRules.EnterEasing.transform(1f / 3f) > 0.5f)
		assertTrue(SheetMotionRules.ExitEasing.transform(1f / 3f) < 0.25f)
	}

	@Test
	fun aDragFollowsTheFingerDownAndResistsUp() {
		val height = 1500f
		// Down 1:1.
		assertEquals(0.2f, SheetMotionRules.dragFraction(300f, height), 1e-6f)
		assertEquals(1f, SheetMotionRules.dragFraction(1500f, height), 1e-6f)
		// Up past rest at 0.3x: a 200 px pull lifts the sheet 60 px.
		assertEquals(-60f / height, SheetMotionRules.dragFraction(-200f, height), 1e-6f)
		// No height yet (not measured): the sheet stays put.
		assertEquals(0f, SheetMotionRules.dragFraction(300f, 0f), 0f)
		// A drag picks the sheet up where it is: travelFor is dragFraction's inverse, both ways.
		for (f in listOf(-0.04f, 0f, 0.12f, 0.5f, 0.95f)) {
			assertEquals("at $f", f, SheetMotionRules.dragFraction(SheetMotionRules.travelFor(f, height), height), 1e-6f)
		}
	}

	@Test
	fun aReleaseClosesPastThirtyPercentOrOnAFastFlickDown() {
		assertFalse(SheetMotionRules.closes(0.29f, 0f))
		assertFalse(SheetMotionRules.closes(0.3f, 0f))
		assertTrue(SheetMotionRules.closes(0.31f, 0f))
		assertFalse(SheetMotionRules.closes(0.05f, 1200f))
		assertTrue(SheetMotionRules.closes(0.05f, 1201f))
		// A fast flick UP never closes it; a slow release short of 30% returns.
		assertFalse(SheetMotionRules.closes(0.2f, -3000f))
		assertFalse(SheetMotionRules.closes(-0.02f, 400f))
	}

	@Test
	fun anExitFromWhereTheSheetIsRunsTheRestOfTheCurve() {
		// From rest: the whole 250 ms; from the bottom: nothing left.
		assertEquals(250, SheetMotionRules.exitMillisFrom(0f))
		assertEquals(0, SheetMotionRules.exitMillisFrom(1f))
		assertEquals(250, SheetMotionRules.exitMillisFrom(-0.05f))
		var last = Int.MAX_VALUE
		for (step in 0..20) {
			val from = step / 20f
			val t0 = SheetMotionRules.exitTime(from)
			// exitTime finds the exit's own time for the place.
			assertEquals("place at $from", from, SheetMotionRules.ExitEasing.transform(t0), 1e-4f)
			val remaining = SheetMotionRules.exitMillisFrom(from)
			assertTrue("shorter from further down ($from)", remaining <= last)
			last = remaining
			if (remaining == 0) continue
			// Compose's own tween on the tail, from the sheet's place to the bottom, draws the exit's curve from t0 on:
			// no jump at the start, no restart, the same end.
			val tail = tween<Float>(remaining, easing = SheetMotionRules.exitTail(t0)).vectorize(Float.VectorConverter)
			for (ms in 0..remaining) {
				val drawn = tail.getValueFromNanos(ms * 1_000_000L, AnimationVector1D(from), AnimationVector1D(1f), AnimationVector1D(0f)).value
				val exitTime = t0 + (1f - t0) * ms / remaining
				assertEquals("from $from at $ms ms", SheetMotionRules.ExitEasing.transform(exitTime), drawn, 2e-3f)
			}
		}
	}

	@Test
	fun backFollowsTheGestureOneToOne() {
		// M2 for the sheets: the gesture's progress is the share of its height the sheet moves down, as a drag (M4) - and
		// a commit then runs the rest of the exit from that place (the test above).
		assertEquals(0f, SheetMotionRules.backFraction(0f), 0f)
		assertEquals(0.25f, SheetMotionRules.backFraction(0.25f), 0f)
		assertEquals(0.6f, SheetMotionRules.backFraction(0.6f), 0f)
		assertEquals(1f, SheetMotionRules.backFraction(1f), 0f)
		// Out-of-range progress is held to the sheet's span.
		assertEquals(0f, SheetMotionRules.backFraction(-0.2f), 0f)
		assertEquals(1f, SheetMotionRules.backFraction(1.3f), 0f)
	}

	@Test
	fun aBackGestureTakesTheSheetWhereItIs() {
		// Review, 2026-11-22: a gesture begun while the sheet is still rising (60% of its height below rest, say) holds it
		// there until the gesture's own 1:1 place has caught up - it never snaps the sheet up to rest first.
		assertEquals(0.6f, SheetMotionRules.backFraction(0f, from = 0.6f), 0f)
		assertEquals(0.6f, SheetMotionRules.backFraction(0.3f, from = 0.6f), 0f)
		assertEquals(0.6f, SheetMotionRules.backFraction(0.6f, from = 0.6f), 0f)
		assertEquals(0.8f, SheetMotionRules.backFraction(0.8f, from = 0.6f), 0f)
		assertEquals(1f, SheetMotionRules.backFraction(1.3f, from = 0.6f), 0f)
		// From rest it is the 1:1 rule above, and a sheet lifted by a resisted drag (below 0) takes the gesture's place.
		for (progress in listOf(0f, 0.25f, 0.6f, 1f)) {
			assertEquals(SheetMotionRules.backFraction(progress), SheetMotionRules.backFraction(progress, from = 0f), 0f)
			assertEquals(progress, SheetMotionRules.backFraction(progress, from = -0.05f), 0f)
		}
	}

	@Test
	fun theReturnIsTheIosM1SpringAndNeverPassesRest() {
		// iOS FlowAnim.spring: interpolatingSpring(mass 1, stiffness 322.27, damping 35.904) - response 0.35 s, damping 1.0.
		assertEquals((2 * PI / 0.35).let { it * it }.toFloat(), StakSpring.STIFFNESS, 0.01f)
		assertEquals(35.904f, 2f * StakSpring.OMEGA, 0.001f)
		assertEquals(1f, StakSpring.spec<Float>().dampingRatio, 0f)
		// Speed toward rest is kept up to OMEGA x |offset|; speed away from rest is dropped.
		assertEquals(-500f, StakSpring.returnVelocity(offset = 300f, velocity = -500f), 0f)
		assertEquals(-StakSpring.OMEGA * 300f, StakSpring.returnVelocity(offset = 300f, velocity = -50_000f), 1e-2f)
		assertEquals(0f, StakSpring.returnVelocity(offset = 300f, velocity = 2_000f), 0f)
		assertEquals(0f, StakSpring.returnVelocity(offset = -120f, velocity = -2_000f), 0f)
		assertEquals(900f, StakSpring.returnVelocity(offset = -120f, velocity = 900f), 0f)
		assertEquals(0f, StakSpring.returnVelocity(offset = 0f, velocity = 900f), 0f)
		// With Compose's spring arithmetic: from 300 px at the capped speed toward rest it never crosses rest; at twice
		// the cap it would (which is why the cap is there).
		val spring = StakSpring.spec<Float>().vectorize(Float.VectorConverter)
		fun minOver(velocity: Float): Float {
			var min = Float.MAX_VALUE
			for (ms in 0..1500) {
				val v = spring.getValueFromNanos(ms * 1_000_000L, AnimationVector1D(300f), AnimationVector1D(0f), AnimationVector1D(velocity)).value
				if (v < min) min = v
			}
			return min
		}
		assertTrue(minOver(StakSpring.returnVelocity(300f, -50_000f)) > -0.01f)
		assertTrue(minOver(-2f * StakSpring.OMEGA * 300f) < -1f)
	}

	@Test
	fun aFlickFliesOnAtTheFingersSpeedNeverSlowerThanAuthored() {
		// M6: the authored fly-off is 280 ms, its fade 300.
		assertEquals(280, DeckFling.FLY_MILLIS)
		assertEquals(300, DeckFling.FADE_MILLIS)
		assertEquals(300, DeckFling.fadeMillis(280))
		// A still, upward or slow release flies the authored 280 ms.
		assertEquals(280, DeckFling.flyMillis(remainingPx = 1100f, releasePxPerMs = 0f))
		assertEquals(280, DeckFling.flyMillis(remainingPx = 1100f, releasePxPerMs = -2f))
		assertEquals(280, DeckFling.flyMillis(remainingPx = 1100f, releasePxPerMs = 1f))
		// A fast one flies sooner: EaseOut then leaves at the finger's speed (Compose's own tween, 1 ms in).
		for (speed in listOf(8f, 12f, 20f)) {
			val ms = DeckFling.flyMillis(remainingPx = 1100f, releasePxPerMs = speed)
			assertTrue("$speed px/ms flies in $ms ms", ms < 280)
			val fly = tween<Float>(ms, easing = EaseOut).vectorize(Float.VectorConverter)
			val firstMs = fly.getValueFromNanos(1_000_000L, AnimationVector1D(0f), AnimationVector1D(1100f), AnimationVector1D(0f)).value
			assertEquals("start speed at $speed px/ms", speed, firstMs, speed * 0.06f)
			// The fade keeps the authored 300 : 280, so the ghost is gone as it lands.
			assertEquals(ms * 300f / 280f, DeckFling.fadeMillis(ms).toFloat(), 0.51f)
		}
		// Nothing left to fly: the authored length.
		assertEquals(280, DeckFling.flyMillis(remainingPx = 0f, releasePxPerMs = 9f))
	}

	@Test
	fun aQuickTapStillShowsItsPress() {
		// M5: the house dim 0.7; a quick tap keeps it until 100 ms after its press, then eases back over 150 ms.
		assertEquals(0.7f, PressDimTiming.DIM, 0f)
		assertEquals(100L, PressDimTiming.QUICK_TAP_MILLIS)
		assertEquals(150, PressDimTiming.RELEASE_MILLIS)
		// Inside a scrolling page Compose reports press and release together: the whole 100 ms.
		assertEquals(100L, PressDimTiming.holdMillis(0L))
		assertEquals(60L, PressDimTiming.holdMillis(40L))
		assertEquals(0L, PressDimTiming.holdMillis(100L))
		// A press held longer eases back at once.
		assertEquals(0L, PressDimTiming.holdMillis(450L))
	}

	@Test
	fun theHardCutsAreSoftFades() {
		// M7: the warm-up frame out over 200 ms; the deck toast and the Undo pill in over 150, out over 200.
		assertEquals(200, Warmup.FADE_MILLIS)
		assertEquals(150, UndoPillFade.IN_MILLIS)
		assertEquals(200, UndoPillFade.OUT_MILLIS)
	}

	@Test
	fun aZeroReturnReadsAsTheWebsiteDoes() {
		// X5 (the website's N23h): a return that prints as zero at one decimal is "0.0%", no sign, in the label grey.
		for (zero in listOf(0.0, 0.04, -0.04, -0.0, Double.NaN)) {
			assertEquals("$zero", "0.0%", LeagueText.boardPct(zero))
			assertTrue("$zero", LeagueText.printsZero(zero))
		}
		assertEquals("+4.2%", LeagueText.boardPct(4.2))
		assertEquals("+2.4%", LeagueText.boardPct(2.4))
		assertEquals("-3.0%", LeagueText.boardPct(-3.0))
		assertEquals("+41.2%", LeagueText.boardPct(41.2))
		assertFalse(LeagueText.printsZero(0.06))
		assertFalse(LeagueText.printsZero(-0.06))
		assertEquals("+0.1%", LeagueText.boardPct(0.06))
		assertEquals("-0.1%", LeagueText.boardPct(-0.06))
	}

	@Test
	fun allTimeDropsTheWeeksWords() {
		// X4: the live board's All time says neither "this week" nor the explainer's This-week sentence (C4's demo board).
		assertEquals("12 picks this week", LeagueText.youPicks(12, allTime = false))
		assertEquals("12 picks", LeagueText.youPicks(12, allTime = true))
		assertEquals("1 pick", LeagueText.youPicks(1, allTime = true))
		assertEquals(
			"Percentage return, not dollar size, so everyone competes on the same scale. This week ranks the trailing 7 days.",
			LeagueText.explainer(allTime = false),
		)
		assertEquals("Percentage return, not dollar size, so everyone competes on the same scale.", LeagueText.explainer(allTime = true))
		assertFalse(LeagueText.explainer(allTime = true).contains("week"))
	}

	@Test
	fun thePracticeDecksChipNeverSpeaksOfMyStak() {
		// X6: "Save" / "Unsave" on the practice deck; Discover's chip keeps its My STAK words.
		assertEquals("Save", SaveChipWords.PRACTICE.save)
		assertEquals("Unsave", SaveChipWords.PRACTICE.unsave)
		assertFalse(SaveChipWords.PRACTICE.save.contains("My STAK"))
		assertFalse(SaveChipWords.PRACTICE.unsave.contains("My STAK"))
		assertEquals("Save to My STAK", SaveChipWords.MY_STAK.save)
		assertEquals("Remove from My STAK", SaveChipWords.MY_STAK.unsave)
	}
}
