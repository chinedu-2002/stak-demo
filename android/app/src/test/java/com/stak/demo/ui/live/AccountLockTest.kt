package com.stak.demo.ui.live

import com.stak.demo.navigation.StakRoutes
import com.stak.demo.ui.onboarding.AccountLock
import com.stak.demo.ui.onboarding.RecentsPrivacy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Round 5, step 5e (lead ruling A1, finish brief 5e, 2026-11-22; review NAV-1): the account lock's pure rules - when
 * the gate goes up over a page (the re-lock), when it asks, when an unlock acts. The bug they repair needs a phone with
 * a screen lock: the gate, pushed while the app left the foreground, asked while the activity was stopped, where
 * androidx.biometric starts nothing and answers nothing, and the user came back to the splash backdrop for good.
 * BiometricManager and BiometricPrompt themselves cannot run on the JVM; what the prompt does on a phone is walk 7's to
 * see, with a PIN set for the walk. It sits beside the live tests because this is the app's one JVM test folder.
 * A-H1 (lead ruling W1, finish brief 5h, 2026-12-15): walk 7 part A saw it, on StakTest with a PIN set. Asked for
 * before STAK's window is on screen - the relaunch after process death with the gate up, a return under the system
 * photo picker - the unlock screen is taken away by the system with the code of the user's own cancel, and the gate
 * rested on its retry line until a tap. So the gate now asks when its page is started AND STAK's window has the input
 * focus: a test of state, made when either turns true. The sequences below play the walk's cases (its logs:
 * round5/walk7/B, D1_logcat_relaunch.txt, F3d_logcat_whole.txt, B1_logcat_whole_block.txt); what the system's own
 * check does with the ask is walk 7c's to see.
 * Step 5j (J2; owner, 2026-12-16: "Hide it (Recommended)"): the recent-apps picture's rule (RecentsPrivacy) - the last
 * two tests. What the recents screen then shows is walk 8's to see.
 */
class AccountLockTest {
	private val yes: () -> Boolean = { true }
	private val no: () -> Boolean = { false }

	@Test
	fun theGateGoesUpOnlyOnAPhoneThatCanAsk() {
		// A1 b: the conditions the re-lock always had - signed in, Account security on, a page that is neither the gate
		// nor the splash - and now a phone that can ask.
		assertTrue(AccountLock.relocks(signedIn = true, accountLock = true, route = StakRoutes.MAIN, canAsk = yes))
		assertFalse(AccountLock.relocks(signedIn = true, accountLock = true, route = StakRoutes.MAIN, canAsk = no))
		assertFalse(AccountLock.relocks(signedIn = false, accountLock = true, route = StakRoutes.MAIN, canAsk = yes))
		assertFalse(AccountLock.relocks(signedIn = true, accountLock = false, route = StakRoutes.MAIN, canAsk = yes))
		// Already at the gate, still on the splash, or no page yet: nothing is pushed.
		assertFalse(AccountLock.relocks(signedIn = true, accountLock = true, route = StakRoutes.LOCK, canAsk = yes))
		assertFalse(AccountLock.relocks(signedIn = true, accountLock = true, route = StakRoutes.SPLASH, canAsk = yes))
		assertFalse(AccountLock.relocks(signedIn = true, accountLock = true, route = null, canAsk = yes))
	}

	@Test
	fun everyOtherPageRelocks() {
		// Over whatever was open: a tab, a pushed page, a sheet's page, Set a new password, and 06 Preparing deck - whose
		// hand-over to Home then waits for the unlock (A1 h; StakNavHost's level-triggered hand-over).
		val pages = listOf(
			StakRoutes.MAIN, StakRoutes.STOCK_DETAIL, StakRoutes.MYSTAK_STOCK, StakRoutes.COLLECTION, StakRoutes.NEWS_DETAIL,
			StakRoutes.NEWS_LIVE, StakRoutes.SIM_PORTFOLIO, StakRoutes.SIM_PICK, StakRoutes.LEADERBOARD, StakRoutes.PROFILE,
			StakRoutes.EDIT_PROFILE, StakRoutes.NOTIFICATIONS, StakRoutes.TASTE_RISK, StakRoutes.SETTINGS, StakRoutes.SET_PASSWORD,
			StakRoutes.PREPARING_DECK,
		)
		for (page in pages) {
			assertTrue(page, AccountLock.relocks(signedIn = true, accountLock = true, route = page, canAsk = yes))
			// A phone with nothing enrolled gets no gate on a return, from any of them.
			assertFalse(page, AccountLock.relocks(signedIn = true, accountLock = true, route = page, canAsk = no))
		}
	}

	@Test
	fun thePhoneIsAskedLastAndOnlyWhenTheRestHolds() {
		// canAsk is a call into the system: it is made only when everything else already says the gate would go up.
		var calls = 0
		val counted: () -> Boolean = { calls++; true }
		AccountLock.relocks(signedIn = false, accountLock = true, route = StakRoutes.MAIN, canAsk = counted)
		AccountLock.relocks(signedIn = true, accountLock = false, route = StakRoutes.MAIN, canAsk = counted)
		AccountLock.relocks(signedIn = true, accountLock = true, route = StakRoutes.LOCK, canAsk = counted)
		AccountLock.relocks(signedIn = true, accountLock = true, route = StakRoutes.SPLASH, canAsk = counted)
		AccountLock.relocks(signedIn = true, accountLock = true, route = null, canAsk = counted)
		assertEquals(0, calls)
		AccountLock.relocks(signedIn = true, accountLock = true, route = StakRoutes.MAIN, canAsk = counted)
		assertEquals(1, calls)
	}

	/**
	 * The gate's flags, wired exactly as BiometricGate wires them to [AccountLock]: `started` and `stopped` are its
	 * page's ON_START and ON_STOP, `tapped` a tap on the gate or Back, `succeeded` / `errored` the prompt's two answers.
	 * `armed` (step 5e's review, 5E-A1-1, 2026-11-22): this page's next start asks - a new gate's first start does, an
	 * ask uses it up, and only a stop that finds no ask out sets it again.
	 * A-H1 (lead ruling W1, finish brief 5h, 2026-12-15): `focused` / `unfocused` are STAK's window being handed the
	 * input focus and losing it (to the system's prompt, a picker, the notification shade). The gate keeps the two
	 * states - is its page started, has the window the focus - and makes ONE test of state ([AccountLock.asks]) each
	 * time either turns true; `armed` is the token of the next ask, whichever of the two uses it. The constructor is the
	 * gate's first composition: it is handed the state its page and its window already have ([pageStarted],
	 * [windowFocused]) and makes the test once for each that holds, as the ON_START observer and the focus watcher do
	 * when they are set up. [canAsk] false is a phone with nothing enrolled: the gate passes through where it would ask.
	 * Review of step 5h (2026-12-15): `tapped` asks the retry line itself, as the gate's tap now does (Back always did).
	 * And an unlock does one thing more in the app than `succeeded` plays: it pops the gate's page, which stops at once
	 * with no ask out - a sequence that needs that order calls `stopped` after it
	 * (afterAnUnlockTheFocusComingBackAsksNothing).
	 */
	private class Gate(
		private var pageStarted: Boolean = false,
		private var windowFocused: Boolean = false,
		private val canAsk: Boolean = true,
	) {
		var armed = true
		var asking = false
		var failed = false
		var prompts = 0
		var unlocks = 0

		// After the flags above, which the first tests write.
		init {
			if (pageStarted) askIfDue()
			if (windowFocused) askIfDue()
		}

		private fun askIfDue() {
			val due = AccountLock.asks(armed = armed, asking = asking, started = pageStarted, focused = windowFocused)
			if (due) { failed = false; prompt() }
		}

		fun started() {
			pageStarted = true
			askIfDue()
		}

		fun stopped() {
			pageStarted = false
			if (AccountLock.armsOnStop(asking)) armed = true
		}

		fun focused() {
			windowFocused = true
			askIfDue()
		}

		fun unfocused() { windowFocused = false }

		fun tapped() {
			if (AccountLock.retries(failed)) { failed = false; prompt() }
		}

		fun succeeded() { asking = false; unlocks++ }

		fun errored() { asking = false; failed = true }

		private fun prompt() {
			if (!canAsk) { armed = false; unlocks++; return }
			armed = false
			asking = true
			prompts++
		}
	}

	@Test
	fun theGateAsksOnlyWhenAllFourHold() {
		// A-H1: the rule's whole table. Of its sixteen rows one asks - armed, no ask out, the page started, the window
		// focused. (Until A-H1 the rule was the first two alone, tested at the page's start: asksOnStart.)
		val either = listOf(false, true)
		var asked = 0
		for (armed in either) for (asking in either) for (started in either) for (focused in either) {
			val asks = AccountLock.asks(armed = armed, asking = asking, started = started, focused = focused)
			val row = "armed=$armed asking=$asking started=$started focused=$focused"
			if (armed && !asking && started && focused) assertTrue(row, asks) else assertFalse(row, asks)
			if (asks) asked++
		}
		assertEquals(1, asked)
		assertTrue(AccountLock.asks(armed = true, asking = false, started = true, focused = true))
		// Started without the focus - the relaunch after process death, a return under the system photo picker: not yet.
		assertFalse(AccountLock.asks(armed = true, asking = false, started = true, focused = false))
		// The focus without a started page: not yet.
		assertFalse(AccountLock.asks(armed = true, asking = false, started = false, focused = true))
		// An ask is out: never a second one.
		assertFalse(AccountLock.asks(armed = true, asking = true, started = true, focused = true))
		// ... and only when the gate is waiting to ask (step 5e's review, 5E-A1-1): a start or a focus that nothing armed
		// asks nothing, with or without an ask out.
		assertFalse(AccountLock.asks(armed = false, asking = false, started = true, focused = true))
		assertFalse(AccountLock.asks(armed = false, asking = true, started = true, focused = true))
		// What arms the next ask: the stop before it, when it finds no ask out - the app has really left the gate.
		assertTrue(AccountLock.armsOnStop(asking = false))
		assertFalse(AccountLock.armsOnStop(asking = true))
	}

	@Test
	fun aColdStartAsksOnce() {
		// On a cold start the gate is composed with its page started and STAK's window focused - the splash has been on
		// screen. The start's test asks; the focus watcher's first reading, in the same frame, finds the token used: one
		// ask, at once, as before A-H1.
		val gate = Gate(pageStarted = true, windowFocused = true)
		assertEquals(1, gate.prompts)
		assertTrue(gate.asking)
		assertFalse(gate.armed)
		// The system's prompt holds the focus while it is up and hands it back when it goes: the unlock ends the ask, and
		// the focus coming back asks nothing.
		gate.unfocused()
		gate.succeeded()
		gate.focused()
		assertFalse(gate.asking)
		assertEquals(1, gate.prompts)
		assertEquals(1, gate.unlocks)
	}

	@Test
	fun aRelockAsksOnTheReturnNotWhileStopped() {
		// A1 c: pushed at ON_STOP, the gate is composed while the activity is stopped - and asks nothing there (it used
		// to, into a prompt that could not start). The ask comes when the app is in front again.
		val gate = Gate()
		assertEquals(0, gate.prompts)
		assertFalse(gate.asking)
		// A-H1: in front means its window on screen. The page starts first and asks nothing yet; the ask comes when the
		// window is handed the focus, a moment later on a plain return.
		gate.started()
		assertEquals(0, gate.prompts)
		assertFalse(gate.failed)
		gate.focused()
		assertEquals(1, gate.prompts)
		assertTrue(gate.asking)
	}

	@Test
	fun afterProcessDeathTheGateAsksWhenTheFocusArrives() {
		// W1 (walk 7 part A, D1_logcat_relaunch.txt): the system had ended the process with the gate up. Restored, the
		// gate's page is started - and resumed, and top resumed - 1.9 s before STAK's window is on screen; the ask made
		// there was taken away 0.25 s later. Now nothing asks there: the token is kept and no retry line shows.
		val gate = Gate(pageStarted = true, windowFocused = false)
		assertEquals(0, gate.prompts)
		assertFalse(gate.asking)
		assertTrue(gate.armed)
		assertFalse(gate.failed)
		// The window is on screen and is handed the focus: one ask.
		gate.focused()
		assertEquals(1, gate.prompts)
		assertTrue(gate.asking)
		// The prompt's own window takes the focus, the PIN is right, the focus comes back: still one.
		gate.unfocused()
		gate.succeeded()
		gate.focused()
		assertEquals(1, gate.prompts)
		assertEquals(1, gate.unlocks)
	}

	@Test
	fun underTheSystemPhotoPickerTheGateWaitsForTheFocus() {
		// W1 (walk 7 part A, F3d_logcat_whole.txt): Edit profile's photo picker - another app's page in STAK's own task -
		// was on top when the app left. On the return STAK is started and never resumed; the ask made at that start was
		// taken away 0.17 s later, and any ask would be while the picker is on top.
		val gate = Gate()
		gate.started()
		assertEquals(0, gate.prompts)
		// A long time under the picker, the app left and opened again meanwhile: each stop finds no ask out, each start
		// finds no focus, and nothing asks.
		gate.stopped()
		gate.started()
		gate.stopped()
		gate.started()
		assertEquals(0, gate.prompts)
		assertFalse(gate.asking)
		assertFalse(gate.failed)
		// The picker closes and STAK's window is handed the focus: one ask.
		gate.focused()
		assertEquals(1, gate.prompts)
		assertTrue(gate.asking)
	}

	@Test
	fun aGateWithTheFocusAsksAtItsStart() {
		// The other order: the window has the focus while the page is not started (a stop that took no focus away). The
		// ask comes with the start, which reads the focus as it is.
		val gate = Gate(pageStarted = false, windowFocused = true)
		assertEquals(0, gate.prompts)
		gate.started()
		assertEquals(1, gate.prompts)
		// And again after a real leave that never took the focus: the stop arms, the start asks.
		gate.errored()
		gate.stopped()
		gate.started()
		assertEquals(2, gate.prompts)
		assertFalse(gate.failed)
	}

	@Test
	fun theSystemsCredentialScreenDoesNotMakeItAskTwice() {
		// Android 9 and older: the credential screen androidx.biometric opens is its own activity, so this one stops and
		// starts again around it with the ask still out. That stop arms nothing, so that start asks nothing. The order
		// this test walks is the one where the prompt's answer follows the start - result and restart handled in one
		// main-thread message, the answer posted behind them (Android 9). The other order is the next test.
		// A-H1: the screen also takes the window's focus and hands it back; the focus coming back asks nothing either.
		val gate = Gate(pageStarted = true, windowFocused = true)
		gate.unfocused()
		gate.stopped()
		gate.started()
		gate.focused()
		assertEquals(1, gate.prompts)
		gate.succeeded()
		assertEquals(1, gate.prompts)
		// Cancelled on that screen instead: the same stop, start and focus, then the error - the gate rests on the retry
		// line.
		val cancelled = Gate(pageStarted = true, windowFocused = true)
		cancelled.unfocused()
		cancelled.stopped()
		cancelled.started()
		cancelled.focused()
		cancelled.errored()
		assertEquals(1, cancelled.prompts)
		assertTrue(cancelled.failed)
	}

	@Test
	fun theCredentialScreensAnswerMayComeBeforeTheStart() {
		// Step 5e's review (5E-A1-1, 2026-11-22; read in source, not seen on a device): Android 8.0 and 8.1 hand a stopped
		// activity its result in one main-thread message and restart it in another, so the prompt's posted answer can run
		// BEFORE the start that follows the credential screen. With `!asking` alone that start asked again, and a
		// cancelled PIN screen came straight back - by a race, on any cancel. The stop found the ask out and armed
		// nothing, so the start asks nothing in this order too: one prompt, then the retry line.
		val cancelled = Gate(pageStarted = true, windowFocused = true)
		cancelled.unfocused()
		cancelled.stopped()
		cancelled.errored()
		cancelled.started()
		cancelled.focused()
		assertEquals(1, cancelled.prompts)
		assertTrue(cancelled.failed)
		assertFalse(cancelled.asking)
		// One tap asks again; cancelled once more in the same order it rests again - a tap each time, never a loop.
		cancelled.tapped()
		assertEquals(2, cancelled.prompts)
		cancelled.unfocused()
		cancelled.stopped()
		cancelled.errored()
		cancelled.started()
		cancelled.focused()
		assertEquals(2, cancelled.prompts)
		assertTrue(cancelled.failed)
		// Leaving the app from that retry line is still a real leave: the stop finds no ask out, and the return asks.
		cancelled.unfocused()
		cancelled.stopped()
		cancelled.started()
		cancelled.focused()
		assertEquals(3, cancelled.prompts)
		assertFalse(cancelled.failed)
		// The right PIN in that order: the answer has let the gate go before the start comes, and nothing asks again.
		val unlocked = Gate(pageStarted = true, windowFocused = true)
		unlocked.unfocused()
		unlocked.stopped()
		unlocked.succeeded()
		unlocked.started()
		unlocked.focused()
		assertEquals(1, unlocked.prompts)
		assertFalse(unlocked.failed)
	}

	@Test
	fun theCredentialScreenAsksOnceWhicheverOfAnswerStartAndFocusComesFirst() {
		// A-H1 (c): with the focus there are three things that follow the credential screen - its answer (A), the page's
		// start (S) and the window's focus (F) - and the stop under that screen armed none of them. In every order, for
		// the right PIN and for a cancel: one prompt.
		for (cancel in listOf(false, true)) for (order in listOf("ASF", "AFS", "SAF", "SFA", "FAS", "FSA")) {
			val label = "$order cancel=$cancel"
			val gate = Gate(pageStarted = true, windowFocused = true)
			gate.unfocused()
			gate.stopped()
			assertFalse(label, gate.armed)
			for (step in order) {
				when (step) {
					'A' -> if (cancel) gate.errored() else gate.succeeded()
					'S' -> gate.started()
					else -> gate.focused()
				}
			}
			assertEquals(label, 1, gate.prompts)
			assertFalse(label, gate.asking)
			assertEquals(label, cancel, gate.failed)
		}
	}

	@Test
	fun aCancelledPromptRestsUntilATapOrARealReturn() {
		val gate = Gate(pageStarted = true, windowFocused = true)
		gate.unfocused()
		gate.errored()
		gate.focused()
		// No start follows a cancel, so nothing asks again by itself - and the focus the prompt hands back asks nothing
		// (A-H1); the retry line is up.
		assertEquals(1, gate.prompts)
		assertTrue(gate.failed)
		assertTrue(AccountLock.retries(failed = true))
		// A tap (or Back) asks again, and takes the line down.
		gate.tapped()
		assertEquals(2, gate.prompts)
		assertFalse(gate.failed)
		// While that ask is out a tap does nothing: the retry needs the line.
		gate.tapped()
		assertEquals(2, gate.prompts)
		assertFalse(AccountLock.retries(failed = false))
		// Cancelled again, then the app left and came back: the stop finds no ask out and arms the return, which asks with
		// no tap.
		gate.unfocused()
		gate.errored()
		gate.focused()
		gate.unfocused()
		gate.stopped()
		gate.started()
		gate.focused()
		assertEquals(3, gate.prompts)
		assertFalse(gate.failed)
	}

	@Test
	fun aCancelAndTheFocusComingBackAsksNothing() {
		// A-H1 (b): the prompt is cancelled, fails, or is taken away by the system, and STAK's window has the focus again.
		// Nothing armed that focus, so the gate rests on the retry line - whichever of the answer and the focus is first.
		val answerFirst = Gate(pageStarted = true, windowFocused = true)
		answerFirst.unfocused()
		answerFirst.errored()
		answerFirst.focused()
		assertEquals(1, answerFirst.prompts)
		assertTrue(answerFirst.failed)
		assertFalse(answerFirst.asking)
		val focusFirst = Gate(pageStarted = true, windowFocused = true)
		focusFirst.unfocused()
		focusFirst.focused()
		focusFirst.errored()
		assertEquals(1, focusFirst.prompts)
		assertTrue(focusFirst.failed)
		assertFalse(focusFirst.asking)
	}

	@Test
	fun aRealLeaveFromTheRetryLineAsksOnceWhenTheFocusComes() {
		val gate = Gate(pageStarted = true, windowFocused = true)
		gate.unfocused()
		gate.errored()
		gate.focused()
		assertTrue(gate.failed)
		// Home from the retry line: the focus goes and the page stops with no ask out, which arms the return.
		gate.unfocused()
		gate.stopped()
		assertTrue(gate.armed)
		// Back in the app the page starts first, its window not on screen yet: nothing asks, the line still stands.
		gate.started()
		assertEquals(1, gate.prompts)
		assertTrue(gate.failed)
		// The window is handed the focus: one ask, with no tap, and the line comes down.
		gate.focused()
		assertEquals(2, gate.prompts)
		assertTrue(gate.asking)
		assertFalse(gate.failed)
		// A tap that lands just after that ask - in the frame before the line is drawn away - finds the line down and
		// asks nothing more (review of step 5h, 2026-12-15: the tap asks the line itself, as Back does).
		gate.tapped()
		assertEquals(2, gate.prompts)
		// A tap on the line in the moment between that start and the focus asks instead - and the focus then finds the
		// token used: still one ask for the return.
		val early = Gate(pageStarted = true, windowFocused = true)
		early.unfocused()
		early.errored()
		early.focused()
		early.unfocused()
		early.stopped()
		early.started()
		early.tapped()
		assertEquals(2, early.prompts)
		early.focused()
		assertEquals(2, early.prompts)
	}

	@Test
	fun theFocusLostAndFoundAgainWhileRestingAsksNothing() {
		// Resting on the retry line, the window loses the focus and gets it back without the app leaving - the
		// notification shade pulled down and closed, twice. No stop armed anything: no ask, and the line stays.
		val gate = Gate(pageStarted = true, windowFocused = true)
		gate.unfocused()
		gate.errored()
		gate.focused()
		gate.unfocused()
		gate.focused()
		gate.unfocused()
		gate.focused()
		assertEquals(1, gate.prompts)
		assertTrue(gate.failed)
		assertFalse(gate.asking)
		// One tap still asks.
		gate.tapped()
		assertEquals(2, gate.prompts)
	}

	@Test
	fun theFocusFlickeringRightAfterAnAskAsksNothing() {
		// The ask is out and the focus goes to the prompt's window, comes back for a frame, goes again: the token is used
		// and an ask is out, so there is no second prompt - nor at a start that lands in the same frame.
		val gate = Gate(pageStarted = true, windowFocused = false)
		gate.focused()
		assertEquals(1, gate.prompts)
		gate.unfocused()
		gate.focused()
		gate.unfocused()
		gate.focused()
		gate.started()
		assertEquals(1, gate.prompts)
		assertTrue(gate.asking)
		assertFalse(gate.failed)
	}

	@Test
	fun aCancelThatArrivesAfterTheReturnRestsOnTheRetryLine() {
		// The app left with the prompt up and the system's cancel reaches the gate only after its next start: that start
		// holds (an ask is out), the error then puts the retry line up, and one tap asks. Never two prompts at once.
		// A-H1: the focus that comes with that return holds as well.
		val gate = Gate(pageStarted = true, windowFocused = true)
		gate.unfocused()
		gate.stopped()
		gate.started()
		gate.focused()
		assertEquals(1, gate.prompts)
		gate.errored()
		assertTrue(gate.failed)
		gate.tapped()
		assertEquals(2, gate.prompts)
	}

	@Test
	fun aPhoneThatCannotAskPassesThroughWhenTheRuleHolds() {
		// A-H1 (h): the pass-through of a phone with nothing enrolled is made where the gate would ask - now at the first
		// moment the rule holds - once, and it never shows the retry line.
		val gate = Gate(pageStarted = true, windowFocused = false, canAsk = false)
		assertEquals(0, gate.unlocks)
		gate.focused()
		assertEquals(1, gate.unlocks)
		assertEquals(0, gate.prompts)
		assertFalse(gate.asking)
		assertFalse(gate.failed)
		gate.unfocused()
		gate.focused()
		gate.started()
		assertEquals(1, gate.unlocks)
		// On a cold start that moment is the gate's first frame, as before.
		val cold = Gate(pageStarted = true, windowFocused = true, canAsk = false)
		assertEquals(1, cold.unlocks)
		assertEquals(0, cold.prompts)
		assertFalse(cold.failed)
	}

	@Test
	fun afterAnUnlockTheFocusComingBackAsksNothing() {
		// Review of step 5h (2026-12-15; read in navigation-runtime 2.8.9, NavController.popEntryFromBackStack): an unlock
		// pops the gate's page, so the page stops at once - with no ask out, which ARMS it (armsOnStop) - while the gate
		// stays composed for its 350 ms fade-out and the system's prompt hands STAK's window the focus back. Only the page
		// being no longer started keeps that focus from asking a second time. The answer first, then the focus:
		val gate = Gate(pageStarted = true, windowFocused = true)
		gate.unfocused()
		gate.succeeded()
		gate.stopped()
		assertTrue(gate.armed)
		gate.focused()
		gate.unfocused()
		gate.focused()
		assertEquals(1, gate.prompts)
		assertEquals(1, gate.unlocks)
		assertFalse(gate.asking)
		assertFalse(gate.failed)
		// ... and the focus first, then the answer and the stop it brings.
		val focusFirst = Gate(pageStarted = true, windowFocused = true)
		focusFirst.unfocused()
		focusFirst.focused()
		focusFirst.succeeded()
		focusFirst.stopped()
		focusFirst.unfocused()
		focusFirst.focused()
		assertEquals(1, focusFirst.prompts)
		assertEquals(1, focusFirst.unlocks)
		// The pass-through of a phone that cannot ask is an unlock too: its page stops armed, and a focus that goes and
		// comes through the fade-out lets nothing through a second time.
		val open = Gate(pageStarted = true, windowFocused = false, canAsk = false)
		open.focused()
		open.stopped()
		assertTrue(open.armed)
		open.unfocused()
		open.focused()
		assertEquals(1, open.unlocks)
		assertEquals(0, open.prompts)
		assertFalse(open.failed)
	}

	@Test
	fun anUnlockActsOnlyWhileTheGateIsThePageOnTop() {
		// A1 e: a late or repeated answer finds another page on top and pops nothing.
		assertTrue(AccountLock.unlocks(StakRoutes.LOCK))
		assertFalse(AccountLock.unlocks(StakRoutes.MAIN))
		assertFalse(AccountLock.unlocks(StakRoutes.STOCK_DETAIL))
		assertFalse(AccountLock.unlocks(StakRoutes.PREPARING_DECK))
		assertFalse(AccountLock.unlocks(null))
	}

	@Test
	fun theGateAsksWithWhatThePhoneIsCheckedFor() {
		// One constant for the check and the prompt (A1 a): a Class 2 biometric or the screen lock's own credential.
		assertEquals(
			androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK or androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL,
			AccountLock.AUTHENTICATORS,
		)
		assertEquals(0x80FF, AccountLock.AUTHENTICATORS)
	}

	/**
	 * J2 (= A1 g; owner, 2026-12-16: "Hide it (Recommended)" - "On Android 13 and newer, STAK's card in recent apps shows a
	 * blank screen. Screenshots still work."; lead, finish brief 5j): the recent-apps picture is hidden while an account is
	 * signed in with Account security on, and only then (RecentsPrivacy.hides) - whether or not the phone can ask: the rule
	 * is the setting, not the gate. MainActivity applies it at its start and at each change of the two values.
	 */
	@Test
	fun theRecentsPictureIsHiddenOnlyWhileSignedInWithAccountSecurityOn() {
		assertTrue(RecentsPrivacy.hides(signedIn = true, accountLock = true))
		assertFalse(RecentsPrivacy.hides(signedIn = true, accountLock = false))
		assertFalse(RecentsPrivacy.hides(signedIn = false, accountLock = true))
		assertFalse(RecentsPrivacy.hides(signedIn = false, accountLock = false))
		// The two values as an account lives them: a first start, signed out; 08 Permissions turns Account security on
		// before the account exists; 09's Proceed signs it in; Log out turns both off (Session.signOut); the persona's Sign
		// in keeps the setting off (Session.signIn(demo = true)).
		val lived = listOf(false to false, false to true, true to true, false to false, true to false)
		assertEquals(listOf(false, false, true, false, false), lived.map { (signedIn, lock) -> RecentsPrivacy.hides(signedIn, lock) })
	}

	@Test
	fun theRecentsPictureIsHiddenOnAndroid13AndNewerOnly() {
		// "On Android 13 and newer" (the owner's text): Activity.setRecentsScreenshotEnabled is API 33; nothing below it.
		assertEquals(33, RecentsPrivacy.MIN_SDK)
		assertFalse(RecentsPrivacy.applies(26))
		assertFalse(RecentsPrivacy.applies(32))
		assertTrue(RecentsPrivacy.applies(33))
		assertTrue(RecentsPrivacy.applies(34))
		assertTrue(RecentsPrivacy.applies(36))
	}
}
