package com.stak.demo.ui.live

import android.content.pm.ActivityInfo
import com.stak.demo.ui.components.StakFit
import com.stak.demo.ui.components.StakOrientation
import com.stak.demo.ui.components.settled
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The orientation the app asks for (finish brief 2, A1, 2026-11-16; owner pick "yes": phones stay portrait, a large
 * screen turns with the user). It sits beside the live tests because this is the app's one JVM test folder; its
 * subject is ui/components/StakWindow.kt. The values are the platform's own numbers: no device is asked.
 * Since finish brief 3, A1 (2026-11-17) both answers are requests the code sends: the manifest asks for nosensor,
 * the display's natural orientation, and no longer for portrait.
 */
class StakOrientationTest {
	@Test
	fun aLargeScreenAsksForAnExplicitOrientation() {
		val large = StakOrientation.baseFor(large = true)
		// FULL_USER: the user's own rotation choice, all four directions.
		assertEquals(ActivityInfo.SCREEN_ORIENTATION_FULL_USER, large)
		assertEquals(13, large)
		// Never UNSPECIFIED again: Theme.STAK's translucent style (Android 12+) makes Android 13 and 14 pass over that
		// request, and the display then kept the portrait the manifest asked for at the time (StakTest walk, 2026-11-16).
		assertNotEquals(ActivityInfo.SCREEN_ORIENTATION_UNSPECIFIED, large)
		assertNotEquals(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT, large)
	}

	@Test
	fun aPhoneAsksForPortrait() {
		// The phone's lock is this request (MainActivity.onCreate sends it over the manifest's nosensor): an explicit
		// PORTRAIT, and not NOSENSOR again - that is the display's natural orientation, whichever way that lies.
		val phone = StakOrientation.baseFor(large = false)
		assertEquals(ActivityInfo.SCREEN_ORIENTATION_PORTRAIT, phone)
		assertEquals(1, phone)
		assertNotEquals(ActivityInfo.SCREEN_ORIENTATION_NOSENSOR, phone)
	}

	// ---- After the fullscreen video: has the window settled? (finish brief 3, A3, 2026-11-16) -------------------------

	/** A landscape tablet (2560x1600 at density 2) with its 60 dp taskbar outside the frame: the fit kept under the video. */
	private val keptTablet = StakFit.of(2560, 1600, 2f, blockPx = 120)

	/** The same tablet turned a quarter under the video. */
	private val turnedTablet = StakFit.of(1600, 2560, 2f, blockPx = 120)

	/** The kept window again, its taskbar not back yet. */
	private val tabletBarsOut = StakFit.of(2560, 1600, 2f, blockPx = 0)

	@Test
	fun aTabletThatFollowsTheSensorIsSettledInAnyOtherWindow() {
		// Auto-rotate on: turned under the video it stays turned, so there is no turn back to wait out - as before.
		assertTrue(settled(turnedTablet, keptTablet, large = true, rotationLocked = false))
		// Only the system bars' return is bridged: the same window, the taskbar's band not yet back.
		assertFalse(settled(tabletBarsOut, keptTablet, large = true, rotationLocked = false))
		assertTrue(settled(StakFit.of(2560, 1600, 2f, blockPx = 120), keptTablet, large = true, rotationLocked = false))
	}

	@Test
	fun aRotationLockedTabletWaitsForTheKeptWindow() {
		// The lock turns it back to the locked side when the video lets go: the turned window is not a place to lay
		// the article out (a deep scroll place can be clamped there for good). It waits, as a phone waits for upright.
		assertFalse(settled(turnedTablet, keptTablet, large = true, rotationLocked = true))
		// Back in the kept window, the bars still out: not yet - the same bridge as with auto-rotate on.
		assertFalse(settled(tabletBarsOut, keptTablet, large = true, rotationLocked = true))
		// The kept fit itself: settled. (StakWindow's 1.5 s limit ends the wait for a window that never comes back.)
		assertTrue(settled(StakFit.of(2560, 1600, 2f, blockPx = 120), keptTablet, large = true, rotationLocked = true))
		// Locked in portrait and watched in landscape is the same rule the other way round.
		assertFalse(settled(keptTablet, turnedTablet, large = true, rotationLocked = true))
		assertTrue(settled(StakFit.of(1600, 2560, 2f, blockPx = 120), turnedTablet, large = true, rotationLocked = true))
	}

	@Test
	fun aPhonesRuleDoesNotKnowTheLock() {
		val keptPhone = StakFit.of(1080, 2400, 2.625f)
		val sideways = StakFit.of(2400, 1080, 2.625f)
		// Still turning back to portrait: wait. Upright again: settled - also in a window that is not the kept one.
		val uprightElsewhere = StakFit.of(1080, 2200, 2.625f)
		for (locked in listOf(false, true)) {
			assertFalse("locked $locked", settled(sideways, keptPhone, large = false, rotationLocked = locked))
			assertTrue("locked $locked", settled(StakFit.of(1080, 2400, 2.625f), keptPhone, large = false, rotationLocked = locked))
			assertTrue("locked $locked", settled(uprightElsewhere, keptPhone, large = false, rotationLocked = locked))
		}
	}

	@Test
	fun theRotationLockIsTheSystemSettingAtZero() {
		// Settings.System.ACCELEROMETER_ROTATION, as the platform's own rotation policy reads it: 0 (or missing) is
		// locked, anything else follows the sensor.
		assertTrue(StakOrientation.rotationLocked(0))
		assertFalse(StakOrientation.rotationLocked(1))
		assertFalse(StakOrientation.rotationLocked(2))
	}
}
