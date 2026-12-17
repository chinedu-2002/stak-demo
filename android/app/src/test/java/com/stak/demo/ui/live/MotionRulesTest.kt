package com.stak.demo.ui.live

import androidx.compose.animation.core.AnimationVector2D
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.VectorConverter
import androidx.compose.animation.core.VectorizedAnimationSpec
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.IntSize
import com.stak.demo.navigation.Push
import com.stak.demo.ui.components.MainTab
import com.stak.demo.ui.components.TabTap
import com.stak.demo.ui.components.Warmup
import com.stak.demo.ui.onboarding.BACK_TARGET_MIN_DP
import com.stak.demo.ui.onboarding.SPLASH_HOLD_MILLIS
import com.stak.demo.ui.onboarding.prunesOnDispose
import com.stak.demo.ui.onboarding.unsavedPhoto
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.math.abs

/**
 * Round 5, step 5a (owner, 2026-11-21: "when i was using claude app on my phone i love how everything is smooth and easy
 * navigation thats what i want on stak mobile", then "All of them"; the lead's motion values M1-M10, finish brief 5): the
 * pure rules under the push (M1), predictive back's photo guard (M2) with the pruning that goes with it since step 5d
 * (Z15), the tab re-tap (M8), the launch timings (M9) and the back target (M10). It sits beside the live tests because
 * this is the app's one JVM test folder. What the screen shows is walk 7's to see.
 * Step 5j (J3; owner, 2026-12-16: "Follow exactly (Recommended)"): which pop follows the finger and on which curve - the
 * last two tests. How close the system's progress is to the finger is walk 8's to measure.
 */
class MotionRulesTest {
	@Test
	fun thePushRunsOnTheLeadsValues() {
		// M1: 300 ms, CubicBezierEasing(0.2, 0, 0, 1) for both pages, the page beneath at -30%; Reduce Motion's crossfade 200 ms.
		assertEquals(300, Push.MILLIS)
		assertEquals(200, Push.REDUCED_MILLIS)
		assertEquals(0.3f, Push.BENEATH, 0f)
		assertEquals(CubicBezierEasing(0.2f, 0f, 0f, 1f), Push.Easing)
		// Both ends pinned, and a decelerating curve: well past half way at a third of the time.
		assertEquals(0f, Push.Easing.transform(0f), 1e-4f)
		assertEquals(1f, Push.Easing.transform(1f), 1e-4f)
		assertTrue(Push.Easing.transform(1f / 3f) > 0.5f)
	}

	@Test
	fun thePageBeneathRestsAtMinusThirtyPercent() {
		// The walk's sizes: 1080 px (411 dp at 2.625), 1440, 720 and a two-column frame's 1554.
		assertEquals(-324, Push.beneathOffset(1080))
		assertEquals(-432, Push.beneathOffset(1440))
		assertEquals(-216, Push.beneathOffset(720))
		assertEquals(-466, Push.beneathOffset(1554))
		assertEquals(0, Push.beneathOffset(0))
	}

	/**
	 * The styled edges (Push.popEnterBeneath, Push.exitBeneath): the page the NavHost draws on top is cut by a box that
	 * runs on the very spec of the slide beside it, so the box's edge and the other page's edge are one pixel column on
	 * every frame - no gap and no overlap. Checked here with Compose's own animation arithmetic (the vectorized tween and
	 * the IntSize / IntOffset converters the transitions use), each millisecond of the 300.
	 */
	@Test
	fun aStyledEdgeMeetsThePageBesideItOnOnePixelColumnEveryFrame() {
		val box = Push.spec<IntSize>().vectorize(IntSize.VectorConverter)
		val slide = Push.spec<IntOffset>().vectorize(IntOffset.VectorConverter)
		val still = AnimationVector2D(0f, 0f)
		val height = 2400
		for (width in listOf(1080, 1440, 1024, 720, 591, 1554, 2560)) {
			for (ms in 0..Push.MILLIS) {
				val nanos = ms * 1_000_000L
				// Back played by a navigate: the arriving page's box grows 0 -> width while the leaving page slides 0 -> width.
				val grown = box.getValueFromNanos(nanos, IntSize.VectorConverter.convertToVector(IntSize(0, height)), IntSize.VectorConverter.convertToVector(IntSize(width, height)), still)
				val leftEdge = slide.getValueFromNanos(nanos, IntOffset.VectorConverter.convertToVector(IntOffset.Zero), IntOffset.VectorConverter.convertToVector(IntOffset(width, 0)), still)
				assertEquals("back at $width px, $ms ms", IntOffset.VectorConverter.convertFromVector(leftEdge).x, IntSize.VectorConverter.convertFromVector(grown).width)
				// The forward push played by a pop: the leaving page's box shrinks width -> 0 while the arriving page slides width -> 0.
				val shrunk = box.getValueFromNanos(nanos, IntSize.VectorConverter.convertToVector(IntSize(width, height)), IntSize.VectorConverter.convertToVector(IntSize(0, height)), still)
				val arriving = slide.getValueFromNanos(nanos, IntOffset.VectorConverter.convertToVector(IntOffset(width, 0)), IntOffset.VectorConverter.convertToVector(IntOffset.Zero), still)
				assertEquals("forward at $width px, $ms ms", IntOffset.VectorConverter.convertFromVector(arriving).x, IntSize.VectorConverter.convertFromVector(shrunk).width)
			}
			// And it ends where a plain push ends: the box whole (or gone), the slide home.
			assertEquals(width, IntSize.VectorConverter.convertFromVector(box.getValueFromNanos(Push.MILLIS * 1_000_000L, IntSize.VectorConverter.convertToVector(IntSize(0, height)), IntSize.VectorConverter.convertToVector(IntSize(width, height)), still)).width)
		}
	}

	@Test
	fun backIsTakenForThePhotoOnlyWhileOneIsUnsaved() {
		// M2: Profile setup's and Edit profile's system Back is theirs only while leaving would discard a picked photo.
		assertFalse(unsavedPhoto(shown = null, kept = null, copying = false))
		assertFalse(unsavedPhoto(shown = "file:///avatar_1.jpg", kept = "file:///avatar_1.jpg", copying = false))
		assertTrue(unsavedPhoto(shown = "file:///avatar_2.jpg", kept = "file:///avatar_1.jpg", copying = false))
		assertTrue(unsavedPhoto(shown = "file:///avatar_2.jpg", kept = null, copying = false))
		// The account's photo removed on the page, not saved yet: leaving keeps the account's photo - Back is still theirs.
		assertTrue(unsavedPhoto(shown = null, kept = "file:///avatar_1.jpg", copying = false))
		// A copy on its way.
		assertTrue(unsavedPhoto(shown = null, kept = null, copying = true))
		assertTrue(unsavedPhoto(shown = "file:///avatar_1.jpg", kept = "file:///avatar_1.jpg", copying = true))
	}

	@Test
	fun everyWayOutPrunesTheAvatarCopies() {
		// Z15 (lead ruling, finish brief 5d): the page prunes as it leaves the composition exactly when its system Back is
		// NOT its own - so a clean page left by the NavHost's Back (M2) still prunes the copies a killed session left -
		// and never while a pick is unsaved: a page recreated, or covered for a while, keeps the copy its state names, and
		// the ways out that discard it (the back circle, its own Back) prune themselves.
		val states = listOf(
			Triple(null, null, false),
			Triple("file:///avatar_1.jpg", "file:///avatar_1.jpg", false),
			Triple("file:///avatar_2.jpg", "file:///avatar_1.jpg", false),
			Triple("file:///avatar_2.jpg", null, false),
			Triple(null, "file:///avatar_1.jpg", false),
			Triple(null, null, true),
			Triple("file:///avatar_1.jpg", "file:///avatar_1.jpg", true),
		)
		for ((shown, kept, copying) in states) {
			assertEquals("$shown / $kept / $copying", !unsavedPhoto(shown, kept, copying), prunesOnDispose(shown, kept, copying))
		}
		// The clean page: no photo at all, or the account's own shown.
		assertTrue(prunesOnDispose(shown = null, kept = null, copying = false))
		assertTrue(prunesOnDispose(shown = "file:///avatar_1.jpg", kept = "file:///avatar_1.jpg", copying = false))
		// An unsaved pick, or a copy on its way: never from the dispose.
		assertFalse(prunesOnDispose(shown = "file:///avatar_2.jpg", kept = "file:///avatar_1.jpg", copying = false))
		assertFalse(prunesOnDispose(shown = null, kept = null, copying = true))
	}

	@Test
	fun aTapOnTheTabOnShowScrollsItsPageToTheTop() {
		// M8: another tab switches; the tab on show scrolls to the top; Discover keeps its authored re-tap (1:2330).
		for (selected in MainTab.entries) {
			for (tapped in MainTab.entries) {
				val expected = when {
					tapped != selected -> TabTap.SWITCH
					tapped == MainTab.Discover -> TabTap.RESET_DECK
					else -> TabTap.SCROLL_TO_TOP
				}
				assertEquals("$selected <- $tapped", expected, TabTap.of(selected = selected, tapped = tapped))
			}
		}
		assertEquals(TabTap.SCROLL_TO_TOP, TabTap.of(MainTab.Home, MainTab.Home))
		assertEquals(TabTap.SCROLL_TO_TOP, TabTap.of(MainTab.News, MainTab.News))
		assertEquals(TabTap.SCROLL_TO_TOP, TabTap.of(MainTab.MySTAK, MainTab.MySTAK))
		assertEquals(TabTap.SCROLL_TO_TOP, TabTap.of(MainTab.Simulate, MainTab.Simulate))
		assertEquals(TabTap.RESET_DECK, TabTap.of(MainTab.Discover, MainTab.Discover))
	}

	@Test
	fun theLaunchIsShorter() {
		// M9: the splash holds 600 ms (the prototype's 1200), Home's first-open warm-up 400 ms (700), the deck's and a
		// stock page's stay 700 ms.
		assertEquals(600L, SPLASH_HOLD_MILLIS)
		assertEquals(400L, Warmup.millis(Warmup.HOME))
		assertEquals(700L, Warmup.millis(Warmup.DECK))
		assertEquals(700L, Warmup.millis(Warmup.STOCK))
		assertEquals(Warmup.WARMUP_MILLIS, Warmup.millis(Warmup.DECK))
	}

	@Test
	fun theBackTargetIsAtLeastFortyEightDp() {
		// M10: the tap box around the 40u circle is at least 48 dp each way.
		assertEquals(48, BACK_TARGET_MIN_DP)
	}

	/**
	 * J3 (= W10; owner, 2026-12-16: "Follow exactly (Recommended)" - "The page moves exactly with your finger, which matches
	 * your 'back follows the finger' pick. Pages you leave with the Back button keep their current smooth slide."; lead,
	 * finish brief 5j): which pop follows the finger, and on which curve. navigation-compose 2.8.9 builds a back gesture's
	 * pop while the leaving page is still the NavController's current entry, and a pop already made once the page beneath
	 * is (Push.followsFinger names the source lines); StakRoot asks it for every house pop (byFinger).
	 */
	@Test
	fun onlyABackGesturesPreviewFollowsTheFinger() {
		// A back gesture: the NavController has not popped yet - the leaving page is still its current entry.
		assertTrue(Push.followsFinger(top = "stock", leaving = "stock"))
		// A pop already made - a Back circle or button, a control that pops, the 3-button or a keyboard's Back key: the page
		// beneath is the current entry by the time the transition is built.
		assertFalse(Push.followsFinger(top = "main", leaving = "stock"))
		// READ NEXT's equal story pages are told apart by entry id.
		assertFalse(Push.followsFinger(top = "story-apple", leaving = "story-apple-again"))
		// No current entry at all: never a gesture.
		assertFalse(Push.followsFinger(top = null, leaving = "stock"))
		// The gesture's curve is M1's twin with no easing - the same 300 ms, so the progress maps to the same play time; a
		// pop already made keeps M1's own curve exactly.
		assertEquals(tween<IntOffset>(Push.MILLIS, easing = LinearEasing), Push.popSpec<IntOffset>(finger = true))
		assertEquals(Push.spec<IntOffset>(), Push.popSpec<IntOffset>(finger = false))
		assertEquals(tween<IntOffset>(300, easing = CubicBezierEasing(0.2f, 0f, 0f, 1f)), Push.popSpec<IntOffset>(finger = false))
		// Reduce Motion is unchanged: the 200 ms crossfade, gesture or not.
		for (finger in listOf(true, false)) {
			assertEquals(fadeIn(tween(Push.REDUCED_MILLIS)), Push.popEnter(reduce = true, finger = finger))
			assertEquals(fadeOut(tween(Push.REDUCED_MILLIS)), Push.popExit(reduce = true, finger = finger))
		}
	}

	/**
	 * J3: while a back gesture seeks the pop, the transition's play time is the progress x 300 ms (Compose 1.7.2's
	 * SeekableTransitionState.seekToFraction), so on the twin both pages sit where the progress puts them, every millisecond
	 * and on every width: the leaving page at progress x its width, the page beneath from -30% to 0 in step. Both curves
	 * start and end on the same pixels, so the commit's run to the end and a cancel's run back meet M1's rest poses. M1's
	 * curve runs well ahead (walk 7 part B: finger 40% across, page 71% out). Compose's own arithmetic, as the seam test.
	 */
	@Test
	fun aBackGestureMovesBothPagesLinearlyWithItsProgress() {
		val twin = Push.popSpec<IntOffset>(finger = true).vectorize(IntOffset.VectorConverter)
		val eased = Push.popSpec<IntOffset>(finger = false).vectorize(IntOffset.VectorConverter)
		val still = AnimationVector2D(0f, 0f)
		fun x(spec: VectorizedAnimationSpec<AnimationVector2D>, ms: Int, from: Int, to: Int): Int =
			IntOffset.VectorConverter.convertFromVector(
				spec.getValueFromNanos(ms * 1_000_000L, IntOffset.VectorConverter.convertToVector(IntOffset(from, 0)), IntOffset.VectorConverter.convertToVector(IntOffset(to, 0)), still),
			).x
		for (width in listOf(1080, 1440, 1024, 720, 591, 1554, 2560)) {
			val beneath = Push.beneathOffset(width)
			for (ms in 0..Push.MILLIS) {
				val progress = ms / Push.MILLIS.toFloat()
				// The leaving page (Push.popExit: 0 -> its width) and the page beneath (Push.popEnter: -30% -> 0), each within the
				// half pixel its IntOffset rounds by.
				assertTrue("leaving at $width px, $ms ms", abs(x(twin, ms, 0, width) - progress * width) <= 0.501f)
				assertTrue("beneath at $width px, $ms ms", abs(x(twin, ms, beneath, 0) - beneath * (1f - progress)) <= 0.501f)
			}
			// The same start and end as M1's pop, for both pages.
			assertEquals(x(eased, 0, 0, width), x(twin, 0, 0, width))
			assertEquals(width, x(twin, Push.MILLIS, 0, width))
			assertEquals(x(eased, Push.MILLIS, 0, width), x(twin, Push.MILLIS, 0, width))
			assertEquals(beneath, x(twin, 0, beneath, 0))
			assertEquals(0, x(twin, Push.MILLIS, beneath, 0))
			assertEquals(x(eased, Push.MILLIS, beneath, 0), x(twin, Push.MILLIS, beneath, 0))
		}
		// 40% of the way: the twin is at 40% exactly; M1's curve has already taken the page past 70% - what walk 7 part B saw.
		assertEquals(432, x(twin, 120, 0, 1080))
		assertTrue(x(eased, 120, 0, 1080) > 0.7f * 1080)
	}
}
