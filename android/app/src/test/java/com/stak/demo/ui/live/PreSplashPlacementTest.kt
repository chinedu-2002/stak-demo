package com.stak.demo.ui.live

import com.stak.demo.ui.components.StakFit
import com.stak.demo.ui.onboarding.PreSplashPlacement
import org.junit.Assert.assertEquals
import org.junit.Test

/**
 * Where the first frame's views are put so that the Compose splash takes over without a sideways step (finish brief
 * 3, A2, 2026-11-17). It sits beside the live tests because this is the app's one JVM test folder; its subject is
 * ui/onboarding/PreSplashView.kt. The sizes are the StakTest walk's (2026-11-16); the fits are StakWindow's own
 * (StakFit.of), so the frame and the column are the ones Compose lays out. No view is built and no device is asked:
 * what the two toolkits draw is the walk's to measure.
 */
class PreSplashPlacementTest {
	/** The views' own centring, for comparison: FrameLayout and LinearLayout gravity divide whole numbers. */
	private fun byGravity(space: Int, size: Int): Int = (space - size) / 2

	/** The 390 dp canvas in px, as both splashes size it. */
	private fun canvas(density: Float): Int = PreSplashPlacement.roundToPx(390f, density)

	@Test
	fun composeRoundsTheHalfPixelUp() {
		// An even free width: one answer.
		assertEquals(28, PreSplashPlacement.centred(1080, 1024))
		assertEquals(byGravity(1080, 1024), PreSplashPlacement.centred(1080, 1024))
		// An odd one: Compose's left gap takes the half pixel, gravity's loses it - the 1 px step of the hand-over.
		assertEquals(65, PreSplashPlacement.centred(720, 591))
		assertEquals(64, byGravity(720, 591))
		assertEquals(1, PreSplashPlacement.centred(1, 0))
		assertEquals(0, PreSplashPlacement.centred(0, 0))
		assertEquals(0, PreSplashPlacement.centred(591, 591))
	}

	@Test
	fun aThingWiderThanItsSpaceOverhangsByTheSameRule() {
		// Even: -45 either way (the 1170 px canvas on a 1080 px phone).
		assertEquals(-45, PreSplashPlacement.centred(1080, 1170))
		assertEquals(-45, byGravity(1080, 1170))
		// Odd: Math.round(-94.5f) is -94, and whole-number division stops at -94 too - no step from this level alone.
		assertEquals(-94, PreSplashPlacement.centred(591, 780))
		assertEquals(-94, byGravity(591, 780))
		assertEquals(0, PreSplashPlacement.centred(0, 1))
		assertEquals(-1, PreSplashPlacement.centred(0, 3))
	}

	@Test
	fun aDpSizeIsRoundedAsComposeRoundsIt() {
		assertEquals(1024, canvas(2.625f))
		assertEquals(1170, canvas(3f))
		assertEquals(780, canvas(2f))
		// The mark: 49.43 dp.
		assertEquals(130, PreSplashPlacement.roundToPx(49.43f, 2.625f))
		assertEquals(148, PreSplashPlacement.roundToPx(49.43f, 3f))
		assertEquals(99, PreSplashPlacement.roundToPx(49.43f, 2f))
	}

	@Test
	fun onAPhoneOfStandardSizeTheCanvasStaysWhereGravityPutIt() {
		// 411x914 dp (1080x2400 at 420 dpi): the width sets the unit, the frame is the window.
		val pixel = StakFit.of(1080, 2400, 2.625f)
		assertEquals(1080, PreSplashPlacement.roundToPx(pixel.frameWidth.value, 2.625f))
		assertEquals(28, PreSplashPlacement.canvasLeft(pixel, windowPx = 1080, canvasPx = canvas(2.625f), density = 2.625f))
		assertEquals(byGravity(1080, 1024), PreSplashPlacement.canvasLeft(pixel, 1080, canvas(2.625f), 2.625f))
		// 360x800 dp (1080x2400 at 480 dpi): the canvas is wider than the window and overhangs evenly.
		val narrow = StakFit.of(1080, 2400, 3f)
		assertEquals(-45, PreSplashPlacement.canvasLeft(narrow, windowPx = 1080, canvasPx = canvas(3f), density = 3f))
		assertEquals(byGravity(1080, 1170), PreSplashPlacement.canvasLeft(narrow, 1080, canvas(3f), 3f))
	}

	@Test
	fun inAShrunkColumnTheCanvasFollowsComposesTwoRoundings() {
		// 360x640 dp (720x1280 at 320 dpi): the height sets the unit, so the frame is one 390u column of 591 px.
		val short = StakFit.of(720, 1280, 2f)
		assertEquals(false, short.wide)
		assertEquals(591, PreSplashPlacement.roundToPx(short.frameWidth.value, 2f))
		// The frame at 65 (64.5 up), the canvas at -94 in it (-94.5 up): -29. One centring of the canvas in the window,
		// which is what the views did, gives -30 - the pixel the splash stepped at the hand-over (walk, 2026-11-16).
		assertEquals(-29, PreSplashPlacement.canvasLeft(short, windowPx = 720, canvasPx = canvas(2f), density = 2f))
		assertEquals(-30, byGravity(720, 780))
	}

	@Test
	fun onAWideWindowThePagesColumnIsALevelOfItsOwn() {
		// 2208x1840 at 420 dpi with a 60 dp taskbar (158 px) outside the frame: two columns, the splash in one.
		val fold = StakFit.of(2208, 1840, 2.625f, blockPx = 158)
		assertEquals(true, fold.wide)
		val frame = PreSplashPlacement.roundToPx(fold.frameWidth.value, 2.625f)
		val column = PreSplashPlacement.roundToPx(fold.columnWidth.value, 2.625f)
		assertEquals(1554, frame)
		assertEquals(777, column)
		// 327 (frame in window) + 389 (column in frame, 388.5 up) - 123 (canvas in column, -123.5 up).
		assertEquals(327 + 389 - 123, PreSplashPlacement.canvasLeft(fold, windowPx = 2208, canvasPx = canvas(2.625f), density = 2.625f))
		assertEquals(592, byGravity(2208, 1024))
		// 2560x1600 at 320 dpi with a 120 px taskbar: every free width is even, so nothing moves.
		val tablet = StakFit.of(2560, 1600, 2f, blockPx = 120)
		assertEquals(true, tablet.wide)
		assertEquals(byGravity(2560, 780), PreSplashPlacement.canvasLeft(tablet, windowPx = 2560, canvasPx = canvas(2f), density = 2f))
	}

	@Test
	fun theBallRunsPastOnlyOnALargeScreenWhoseColumnIsNarrowerThanTheWindow() {
		// Owner, 2026-11-21 ("Let it run past", put for tablets; its option reads "phones unchanged"): PreSplashView
		// stops clipping its canvas, and StakWindow's one-column frame stops clipping while the splash is up, exactly
		// where a LARGE screen's frame is narrower than the window (StakFit.splashRunsPast; parity check, 2026-11-21:
		// iOS lets it run past on an iPad only).
		// Phones of standard size - the width sets u, the frame is the window: nothing changes (walk 4's pixel check).
		val pixel = StakFit.of(1080, 2400, 2.625f)
		val narrow = StakFit.of(1080, 2400, 3f)
		assertEquals(false, pixel.frameNarrowerThanWindow)
		assertEquals(false, narrow.frameNarrowerThanWindow)
		assertEquals(false, pixel.splashRunsPast(large = false))
		assertEquals(false, narrow.splashRunsPast(large = false))
		// A phone shorter than 19.5:9 under "shrink" (360x640 dp): a narrower column with navy beside it - and still
		// the cut at the column's edge that round 3 drew, as on an iPhone SE: a phone is never a large screen.
		val short = StakFit.of(720, 1280, 2f)
		assertEquals(true, short.frameNarrowerThanWindow)
		assertEquals(false, short.splashRunsPast(large = false))
		// The tablet sizes: S7 2560x1600/320 and S5 2208x1840/420 (two columns), S6 1600x2560/320 (one, held upright).
		val s7 = StakFit.of(2560, 1600, 2f, blockPx = 120)
		val s5 = StakFit.of(2208, 1840, 2.625f, blockPx = 158)
		val s6 = StakFit.of(1600, 2560, 2f, blockPx = 120)
		for (fit in listOf(s7, s5, s6)) {
			assertEquals(true, fit.frameNarrowerThanWindow)
			assertEquals(true, fit.splashRunsPast(large = true))
		}
		assertEquals(false, s6.wide)
		// A large screen's window that the column fills (a split-screen window shaped like a 360x800 dp phone) keeps
		// its clip: there is no navy beside the column to run into.
		assertEquals(false, narrow.splashRunsPast(large = true))
		// A two-column frame leaves 195u beside the column: more than the ball's 140.6u overhang (the art's last pixel,
		// measured 2026-11-21), so that frame keeps its clip and the ball is still drawn whole.
		for (fit in listOf(s7, s5)) {
			assertEquals(true, fit.wide)
			assertEquals(195f, (fit.frameWidth.value - fit.columnWidth.value) / 2f / fit.u, 0.01f)
		}
	}

	@Test
	fun theShellGroundsTheFramesSideAreasOnlyWhileTheSplashRunsPastIntoThem() {
		// Lead ruling D18 (finish brief 4b, 2026-11-21; walk 4's D1 at S7): while the splash is up, the shell - MAIN, no
		// phonePage - paints navy across a two-column frame, so the ball beside Home's column fades at the column's rate.
		val s7 = StakFit.of(2560, 1600, 2f, blockPx = 120)
		val s5 = StakFit.of(2208, 1840, 2.625f, blockPx = 158)
		for (fit in listOf(s7, s5)) {
			assertEquals(true, fit.splashSideGround(large = true, splashUp = true))
			// At rest - the splash's page gone - nothing is painted: the side areas are StakWindow's navy, as before.
			assertEquals(false, fit.splashSideGround(large = true, splashUp = false))
		}
		// A one-column frame (S6, held upright): its side areas lie outside the frame, beyond the arriving page's box.
		val s6 = StakFit.of(1600, 2560, 2f, blockPx = 120)
		assertEquals(true, s6.splashRunsPast(large = true))
		assertEquals(false, s6.splashSideGround(large = true, splashUp = true))
		// A large screen's window that the column fills (shaped like a 360x800 dp phone): no side area at all.
		val narrow = StakFit.of(1080, 2400, 3f)
		assertEquals(false, narrow.splashSideGround(large = true, splashUp = true))
		// Phones never, whatever the flag (StakWindow gives a phone no LocalSplashBleed): standard sizes, one under
		// "shrink", and one held sideways - a wide fit, as under the fullscreen video's turn.
		val sideways = StakFit.of(2400, 1080, 2.625f)
		assertEquals(true, sideways.wide)
		for (fit in listOf(StakFit.of(1080, 2400, 2.625f), narrow, StakFit.of(720, 1280, 2f), sideways)) {
			assertEquals(false, fit.splashSideGround(large = false, splashUp = true))
			assertEquals(false, fit.splashSideGround(large = false, splashUp = false))
		}
	}

	@Test
	fun onAOneColumnTabletTheSplashFadesItselfAndOnlyThere() {
		// X2 (lead, finish brief 5, 2026-11-22): a large screen's one-column frame narrower than the window (S6, a tablet
		// held upright) - where the ball runs past the frame itself - gets the splash's own fade and StakWindow's veil.
		val s6 = StakFit.of(1600, 2560, 2f, blockPx = 120)
		assertEquals(false, s6.wide)
		assertEquals(true, s6.splashFadesItself(large = true))
		// Two-column frames keep the NavHost's fade and D18's ground: the ball stays inside the frame there.
		val s7 = StakFit.of(2560, 1600, 2f, blockPx = 120)
		val s5 = StakFit.of(2208, 1840, 2.625f, blockPx = 158)
		for (fit in listOf(s7, s5)) {
			assertEquals(false, fit.splashFadesItself(large = true))
			assertEquals(true, fit.splashSideGround(large = true, splashUp = true))
		}
		// A large screen's window the column fills: nothing runs past, nothing changes.
		assertEquals(false, StakFit.of(1080, 2400, 3f).splashFadesItself(large = true))
		// Phones never, whatever their shape ("phones unchanged"): standard sizes, one under "shrink", one sideways.
		for (fit in listOf(StakFit.of(1080, 2400, 2.625f), StakFit.of(1080, 2400, 3f), StakFit.of(720, 1280, 2f), StakFit.of(2400, 1080, 2.625f))) {
			assertEquals(false, fit.splashFadesItself(large = false))
		}
	}

	@Test
	fun theCanvasPivotsAndScalesExactlyAsComposeDoes() {
		// X3 (lead, finish brief 5, 2026-11-22): Compose scales the splash canvas by figmaUnit() - StakWindow's fit.u - about
		// TransformOrigin(0.5f, 0f), half the canvas node's ROUNDED width. The first frame now takes both from the same
		// numbers. At 411x914 dp (1080x2400 at 2.625) the canvas is 1024 px: the pivot is 512, where px(390)/2 gave 511.875.
		val pixel = StakFit.of(1080, 2400, 2.625f)
		assertEquals(512f, PreSplashPlacement.canvasPivotX(canvas(2.625f)), 0f)
		assertEquals(0.5f * canvas(2.625f), PreSplashPlacement.canvasPivotX(canvas(2.625f)), 0f)
		// The pivot of before, half of 390 dp in unrounded px, is off by 0.125 px there - the hand-over's last step.
		val before = (390.0 * 2.625).toFloat() / 2f
		assertEquals(511.875f, before, 0f)
		assertEquals(0.125f, PreSplashPlacement.canvasPivotX(canvas(2.625f)) - before, 0f)
		// The scale is the fit's own float - bit for bit what figmaUnit() returns there.
		assertEquals(pixel.u.toRawBits(), PreSplashPlacement.canvasScale(pixel).toRawBits())
		// Every size of the walks: the pivot is half the rounded canvas and the scale the fit's unit.
		val sizes = listOf(
			Triple(StakFit.of(1080, 2400, 3f), 3f, 1170),
			Triple(StakFit.of(720, 1280, 2f), 2f, 780),
			Triple(StakFit.of(2208, 1840, 2.625f, blockPx = 158), 2.625f, 1024),
			Triple(StakFit.of(2560, 1600, 2f, blockPx = 120), 2f, 780),
			Triple(StakFit.of(1600, 2560, 2f, blockPx = 120), 2f, 780),
		)
		for ((fit, density, canvasPx) in sizes) {
			assertEquals(canvasPx, canvas(density))
			assertEquals(canvasPx / 2f, PreSplashPlacement.canvasPivotX(canvas(density)), 0f)
			assertEquals(fit.u.toRawBits(), PreSplashPlacement.canvasScale(fit).toRawBits())
		}
	}

	@Test
	fun theMarkAndTheLinesAreCentredLevelByLevel() {
		// The title is the widest, so the pair and the column are its width: it starts at 0, the others in the middle.
		val lefts = PreSplashPlacement.columnLefts(markPx = 130, titlePx = 709, subtitlePx = 596)
		assertEquals(0, lefts.title)
		// 579 / 2 = 289.5 -> 290 (gravity: 289); 113 / 2 = 56.5 -> 57 (gravity: 56).
		assertEquals(290, lefts.mark)
		assertEquals(57, lefts.subtitle)
		assertEquals(289, byGravity(709, 130))
		assertEquals(56, byGravity(709, 596))
		// Even free widths: where gravity put them.
		val even = PreSplashPlacement.columnLefts(markPx = 148, titlePx = 810, subtitlePx = 680)
		assertEquals(byGravity(810, 148), even.mark)
		assertEquals(byGravity(810, 680), even.subtitle)
		assertEquals(0, even.title)
	}

	@Test
	fun aSubtitleWiderThanTheTitleMovesThePairNotTheRule() {
		// Not today's copy, but the rule holds whichever line is the widest: the pair (mark over title) is centred in
		// the column first, then the mark in the pair - two roundings, as SplashScreen's nested columns make.
		val lefts = PreSplashPlacement.columnLefts(markPx = 99, titlePx = 400, subtitlePx = 501)
		assertEquals(0, lefts.subtitle)
		// The pair is 400 wide in 501: 50.5 -> 51. The mark in the pair: 150.5 -> 151.
		assertEquals(51, lefts.title)
		assertEquals(51 + 151, lefts.mark)
	}
}
