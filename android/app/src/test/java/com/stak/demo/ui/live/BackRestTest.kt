package com.stak.demo.ui.live

import com.stak.demo.navigation.BackRest
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * Round 5, step 5f (lead ruling R1, finish brief 5f, 2026-12-12: "a double tap on Back goes back ONE page, as a native
 * navigation bar does"; item F-A1): the pure rules under every on-screen control that pops - the entry test (only the top
 * entry's controls act, by id) and the rest (the page a control's pop leaves on top ignores its own such controls until
 * the page that pop took away has played out). Which page a tap lands on, and when the NavHost settles, is walk 7's to
 * see. It sits beside the live tests because this is the app's one JVM test folder.
 * Step 5k (owner, 2026-12-16: "Taps wait until any slide has finished, including a cancelled back swipe"; finish brief
 * 5k, K1): and the slide rule - no such control acts while the NavHost shows more than one page (BackRest.slidePlays).
 */
class BackRestTest {
	/**
	 * The NavController and NavHost as the rules see them (navigation 2.8.9, read in source): [stack] is the back stack
	 * (entry ids, the top last); a page a push covers or a pop takes away stays among the [visible] entries until the
	 * transition [settle]s - the NavHost then completes every visible entry. [tap] is an on-screen control on a page that
	 * pops, wired exactly as StakRoot's popFrom is (BackRest.answers, then the action, then BackRest.after); [poppedBy]
	 * is StakRoot's popped, the entry test alone, which the two photo pages' own Back and - since T5 (lead ruling, finish
	 * brief 5f, 2026-12-15) - the sell receipt's gesture closes take. [systemBack] is the NavHost's own Back (system or
	 * predictive): it pops without asking and leaves no rest. [cancelledBackGesture] is the one settle that leaves a page
	 * listed (T4, same ruling; review:android-5f's 5F-R1).
	 * K1 (owner, 2026-12-16: "Taps wait until any slide has finished, including a cancelled back swipe"; finish brief 5k):
	 * [shown] is how many pages the NavHost shows (StakRoot's pagesShown) - two from a push or a pop until it [settle]s, and
	 * from a back swipe's start ([backSwipeStarts]) until its release has played out or its return has snapped back - and
	 * [tap] asks it as mayPop does. It is not [visible]: the NavController lists one page while a swipe shows two, and two
	 * at rest after a swipe let go short.
	 */
	private class Nav(vararg start: String) {
		val stack = start.toMutableList()
		private val transitioning = linkedSetOf<String>()
		var rest: BackRest.Rest? = null
		var shown = 1
			private set

		val top: String? get() = stack.lastOrNull()
		val visible: List<String> get() = transitioning.filter { it != top } + listOfNotNull(top)

		fun push(id: String) {
			top?.let { transitioning += it }
			stack += id
			shown = 2
		}

		fun pop() {
			transitioning += stack.removeAt(stack.lastIndex)
			shown = 2
		}

		/** popBackStack(route, inclusive = false): every page above [id] goes. */
		fun popTo(id: String) {
			while (top != id) pop()
		}

		/** navigate(id) { popUpTo(the top) { inclusive = true } }: the top goes, [id] comes, over the page beneath. */
		fun replace(id: String) {
			pop()
			push(id)
		}

		/** navigate(id) { popUpTo(0) { inclusive = true } }: the whole stack goes (a sign-out, a sign-in). */
		fun clearTo(id: String) {
			while (stack.isNotEmpty()) pop()
			push(id)
		}

		fun settle() {
			transitioning.clear()
			shown = 1
		}

		/**
		 * K1: a back swipe has begun - the NavHost shows the page beneath under the finger, and keeps showing both through
		 * the release or through the return after the swipe is let go short. The NavController lists nothing new: the
		 * gesture's start prepares both entries and emits nothing (NavHost.kt 514-522, NavController.kt 377-384).
		 */
		fun backSwipeStarts() {
			shown = 2
		}

		/**
		 * A predictive back let go before its commit: the NavHost prepared the top page and the one beneath when the
		 * gesture began, settles back on the top and completes only the entries it lists - so the page beneath, prepared
		 * and never completed, is listed from then on, until a later navigation [settle]s (NavHost.kt and NavController.kt
		 * 2.8.9: prepareForTransition emits nothing; markTransitionComplete then lists the prepared page at CREATED).
		 * K1: the return has snapped back here, so one page is shown again (AnimatedContent 1.7.2, 729-736).
		 */
		fun cancelledBackGesture() {
			settle()
			stack.getOrNull(stack.lastIndex - 1)?.let { transitioning += it }
		}

		fun tap(page: String, action: () -> Unit = { pop() }): Boolean {
			if (!BackRest.answers(page = page, top = top, rest = rest, visible = visible, shown = shown)) return false
			poppedBy(page, action)
			return true
		}

		fun poppedBy(page: String, action: () -> Unit = { pop() }): Boolean {
			if (top != page) return false
			action()
			// StakRoot's popped: the entry beneath the new top is navController.previousBackStackEntry.
			rest = BackRest.after(page = page, top = top, beneath = stack.getOrNull(stack.lastIndex - 1))
			return true
		}

		fun systemBack() = pop()
	}

	@Test
	fun theRulesThemselves() {
		// The entry test: only the top entry, by id (K1: each with one page shown, so no slide plays).
		assertTrue(BackRest.answers(page = "b", top = "b", rest = null, visible = listOf("b"), shown = 1))
		assertFalse(BackRest.answers(page = "a", top = "b", rest = null, visible = listOf("a", "b"), shown = 1))
		assertFalse(BackRest.answers(page = "a", top = null, rest = null, visible = emptyList(), shown = 1))
		// The rest: the resting page waits while the page its pop took away is still visible - and only that page waits.
		val rest = BackRest.Rest(resting = "b", leaving = "c")
		assertFalse(BackRest.answers(page = "b", top = "b", rest = rest, visible = listOf("c", "b"), shown = 1))
		assertTrue(BackRest.answers(page = "b", top = "b", rest = rest, visible = listOf("b"), shown = 1))
		assertTrue(BackRest.answers(page = "d", top = "d", rest = rest, visible = listOf("c", "b", "d"), shown = 1))
		// What a control leaves: the page now on top rests while the control's own page plays out; nothing moved, no rest.
		assertEquals(BackRest.Rest(resting = "b", leaving = "c"), BackRest.after(page = "c", top = "b", beneath = "a"))
		assertEquals(BackRest.Rest(resting = "b", leaving = "c"), BackRest.after(page = "c", top = "b", beneath = null))
		assertNull(BackRest.after(page = "c", top = "c", beneath = "b"))
		assertNull(BackRest.after(page = "c", top = null, beneath = null))
		// T4 (lead ruling, finish brief 5f, 2026-12-15): a control that pushed a page over its own took nothing away - its
		// page is the entry just beneath the new top - so no rest.
		assertNull(BackRest.after(page = "c", top = "d", beneath = "c"))
	}

	@Test
	fun twoQuickBacksOnSettingsOverProfileLandOnProfile() {
		// R3's check: the first tap pops Settings; the second, on the same spot, is either Settings' own circle as it
		// leaves (no longer the top entry) or the hub's own circle (resting): neither pops a second page.
		val nav = Nav("main", "profile", "settings")
		assertTrue(nav.tap("settings"))
		assertEquals("profile", nav.top)
		assertFalse(nav.tap("settings"))
		assertFalse(nav.tap("profile"))
		assertEquals(listOf("main", "profile"), nav.stack)
		// Once Settings has played out the hub's Back answers again.
		nav.settle()
		assertTrue(nav.tap("profile"))
		assertEquals("main", nav.top)
	}

	@Test
	fun noControlActsWhileTheNavHostShowsMoreThanOnePage() {
		// K1 (owner, 2026-12-16: "Taps wait until any slide has finished, including a cancelled back swipe"; finish brief
		// 5k): a slide plays exactly while the NavHost shows more than one page, and then even the top entry with no rest
		// is refused; with one page shown the rules above decide alone.
		assertFalse(BackRest.slidePlays(0))
		assertFalse(BackRest.slidePlays(1))
		assertTrue(BackRest.slidePlays(2))
		assertTrue(BackRest.slidePlays(3))
		assertTrue(BackRest.answers(page = "b", top = "b", rest = null, visible = listOf("b"), shown = 1))
		assertFalse(BackRest.answers(page = "b", top = "b", rest = null, visible = listOf("b"), shown = 2))
		assertFalse(BackRest.answers(page = "b", top = "b", rest = null, visible = listOf("a", "b"), shown = 2))
		assertFalse(BackRest.answers(page = "b", top = "b", rest = null, visible = listOf("a", "b", "c"), shown = 3))
		// The NavController's visible entries are no measure of it: two listed at rest after a swipe let go short, one shown.
		assertTrue(BackRest.answers(page = "b", top = "b", rest = null, visible = listOf("a", "b"), shown = 1))
	}

	@Test
	fun aPageAnswersBackOnceItsOwnPushHasPlayedOut() {
		// R1 had the page arriving answer at once (the entry test is by id, never the RESUMED test, and the page arriving is
		// the top entry from the navigate on). K1 (finish brief 5k): no control answers while the push still shows the page
		// beneath; the entry test alone would have let it.
		val nav = Nav("main", "profile")
		nav.push("settings")
		assertEquals(listOf("profile", "settings"), nav.visible)
		assertTrue(BackRest.answers(page = "settings", top = nav.top, rest = nav.rest, visible = nav.visible, shown = 1))
		assertFalse(nav.tap("settings"))
		assertEquals(listOf("main", "profile", "settings"), nav.stack)
		nav.settle()
		assertTrue(nav.tap("settings"))
		assertEquals("profile", nav.top)
	}

	@Test
	fun aPagePushedDuringARestWaitsOnlyForItsOwnPush() {
		// A push ends the rest for the page it brings: its id is its own. K1 (finish brief 5k): it waits for its own push to
		// play out, as every page does now, and no longer for anything else.
		val nav = Nav("main", "inbox", "stock")
		assertTrue(nav.tap("stock"))
		assertFalse(nav.tap("inbox"))
		nav.push("story")
		assertFalse(nav.tap("story"))
		assertTrue(BackRest.answers(page = "story", top = nav.top, rest = nav.rest, visible = nav.visible, shown = 1))
		nav.settle()
		assertTrue(nav.tap("story"))
		// That pop rests the inbox again, until the story has played out.
		assertFalse(nav.tap("inbox"))
		nav.settle()
		assertTrue(nav.tap("inbox"))
	}

	@Test
	fun theRestIsTheTransitionNeverAClock() {
		// However many taps come, the rest holds while the page the pop took away is visible, and ends when it settles.
		val nav = Nav("main", "profile", "settings")
		nav.tap("settings")
		repeat(50) { assertFalse(nav.tap("profile")) }
		assertEquals("profile", nav.top)
		nav.settle()
		assertTrue(nav.tap("profile"))
	}

	@Test
	fun aRefusedPopLeavesNoRest() {
		// A control whose action moves nothing leaves no rest, and its page still answers.
		val nav = Nav("main", "profile")
		assertTrue(nav.tap("profile") { })
		assertNull(nav.rest)
		assertTrue(nav.tap("profile"))
		// A tap the entry test refuses does nothing at all.
		val other = Nav("main", "profile", "settings")
		assertFalse(other.tap("profile"))
		assertEquals(listOf("main", "profile", "settings"), other.stack)
		assertNull(other.rest)
	}

	@Test
	fun thePickPagesPopOrReplaceRestsThePortfolioItBrings() {
		// The Portfolio beneath: a pop.
		val popped = Nav("main", "portfolio", "pick")
		assertTrue(popped.tap("pick"))
		assertEquals("portfolio", popped.top)
		assertFalse(popped.tap("pick"))
		assertFalse(popped.tap("portfolio"))
		// No Portfolio beneath (the pick opened from Simulate home): a replace that plays Back. The second tap is neither
		// the pick's (it no longer is the top entry, so no second Portfolio is pushed) nor the new Portfolio's own Back.
		val replaced = Nav("main", "pick")
		assertTrue(replaced.tap("pick") { replaced.replace("portfolio") })
		assertEquals(listOf("main", "portfolio"), replaced.stack)
		assertFalse(replaced.tap("pick") { replaced.replace("portfolio-2") })
		assertFalse(replaced.tap("portfolio"))
		assertEquals(listOf("main", "portfolio"), replaced.stack)
		replaced.settle()
		assertTrue(replaced.tap("portfolio"))
		assertEquals("main", replaced.top)
	}

	@Test
	fun createAccountsBackLeavesNoRestOnTheWelcomeItPushes() {
		// Create account's Back pushes 01 Welcome over itself (via=back). Create account stays on the back stack beneath it -
		// covered, not taken away - so it leaves no rest (T4, lead ruling, finish brief 5f, 2026-12-15; it used to rest
		// Welcome while the covered page played out): Welcome answers at once, as a pushed page does, while Create account's
		// own circle, no longer the top entry, is refused.
		// K1 (finish brief 5k): "at once" now means once its push has played out - no control answers during a slide.
		val nav = Nav("create")
		assertTrue(nav.tap("create") { nav.push("welcome") })
		assertNull(nav.rest)
		assertFalse(nav.tap("create") { nav.push("welcome-2") })
		assertEquals(listOf("create", "welcome"), nav.stack)
		assertFalse(nav.tap("welcome"))
		nav.settle()
		assertTrue(nav.tap("welcome"))
	}

	@Test
	fun aPageAPushCoveredLeavesNoRestSoACancelledBackSwipeCannotWakeOne() {
		// 5F-R1 (review:android-5f; lead ruling T4, finish brief 5f, 2026-12-15): Sign in alone on the stack (after Log out,
		// the forced sign-out, or Set a new password's "Changed your mind? Sign in" when signed out); its "Create account"
		// link finds no Create account to pop and pushes one over Sign in. Sign in is covered, not taken away: no rest.
		val nav = Nav("sign-in")
		assertTrue(nav.tap("sign-in") { nav.push("create") })
		assertEquals(listOf("sign-in", "create"), nav.stack)
		assertNull(nav.rest)
		nav.settle()
		// A back swipe on Create account, let go before the commit: Sign in, prepared and never completed, stays listed.
		nav.cancelledBackGesture()
		assertEquals(listOf("sign-in", "create"), nav.visible)
		// The rest the link used to leave would hold Create account's circle while Sign in is listed - until some later
		// navigation settled ...
		assertFalse(BackRest.answers(page = "create", top = "create", rest = BackRest.Rest(resting = "create", leaving = "sign-in"), visible = nav.visible, shown = nav.shown))
		// ... with none, the circle answers.
		assertTrue(nav.tap("create") { nav.push("welcome") })
		assertEquals(listOf("sign-in", "create", "welcome"), nav.stack)
	}

	@Test
	fun aCancelledBackSwipeKeepsThePageBeneathListedAndThePageAboveStillAnswers() {
		// T4's case for a real pop: the page a pop took away has left the back stack, so the page a cancelled back swipe
		// leaves listed - the one beneath the top, prepared and never completed - is never the rest's leaving page.
		val nav = Nav("main", "profile", "settings")
		assertTrue(nav.tap("settings"))
		nav.settle()
		nav.cancelledBackGesture()
		assertEquals(listOf("main", "profile"), nav.visible)
		assertTrue(nav.tap("profile"))
		assertEquals("main", nav.top)
		// The same when the swipe comes while the pop still plays: the NavHost completes what it lists as it settles back
		// (the page the pop took away among them), so only the page beneath stays listed.
		val early = Nav("main", "profile", "settings")
		assertTrue(early.tap("settings"))
		assertFalse(early.tap("profile"))
		early.cancelledBackGesture()
		assertEquals(listOf("main", "profile"), early.visible)
		assertTrue(early.tap("profile"))
	}

	@Test
	fun theSellReceiptsGestureClosesTakeTheEntryTestAlone() {
		// T5 (lead ruling, finish brief 5f, 2026-12-15; review:android-5f's 5F-R2): the pick page rests - a story a link pushed
		// over it while its receipt was up has just been taken away by its own circle. A tap on the receipt (View portfolio,
		// the scrim) waits and closes nothing; a gesture close (its system Back, a drag down) has started the sheet's slide
		// already, so it takes the entry test alone (StakRoot's popped): View portfolio's edge acts, and the Portfolio it
		// brings rests while the pick plays out.
		val nav = Nav("main", "pick", "story")
		assertTrue(nav.tap("story"))
		assertEquals("pick", nav.top)
		assertFalse(nav.tap("pick") { nav.replace("portfolio") })
		assertEquals(listOf("main", "pick"), nav.stack)
		assertTrue(nav.poppedBy("pick") { nav.replace("portfolio") })
		assertEquals(listOf("main", "portfolio"), nav.stack)
		assertFalse(nav.tap("portfolio"))
		// A second gesture finds the pick no longer on top: nothing more.
		assertFalse(nav.poppedBy("pick") { nav.replace("portfolio-2") })
		nav.settle()
		assertTrue(nav.tap("portfolio"))
		assertEquals("main", nav.top)
	}

	@Test
	fun aPopToTheShellRestsTheShellWhileTheWholeChainPlaysOut() {
		// View in My STAK, Back to Simulate, a tab row: every page above the shell goes; the old top is the one that leaves.
		val nav = Nav("main", "story-1", "story-2", "story-3")
		assertTrue(nav.tap("story-3") { nav.popTo("main") })
		assertEquals(BackRest.Rest(resting = "main", leaving = "story-3"), nav.rest)
		assertEquals(listOf("story-3", "story-2", "story-1", "main"), nav.visible)
		assertFalse(nav.tap("story-3") { nav.popTo("main") })
		assertFalse(nav.tap("main") { })
		nav.settle()
		assertTrue(nav.tap("main") { })
	}

	@Test
	fun readNextsEqualPagesAreToldApartById() {
		// Two story pages of the same route: the leaving one's circle and the uncovered one's are different entries.
		val nav = Nav("main", "story-apple", "story-apple-again")
		assertTrue(nav.tap("story-apple-again"))
		assertFalse(nav.tap("story-apple-again"))
		assertFalse(nav.tap("story-apple"))
		assertEquals(listOf("main", "story-apple"), nav.stack)
	}

	@Test
	fun theRestNeverSticks() {
		// K1 (finish brief 5k): each page below answers once the slide that brought it has played out (settle), as every
		// page does now; what this test holds - no rest is left behind - is unchanged.
		// An interrupted pop: a link pushes a page before the pop has played out; the settle ends every rest.
		val linked = Nav("main", "profile", "settings")
		linked.tap("settings")
		linked.push("story")
		assertFalse(linked.tap("story"))
		linked.settle()
		assertTrue(linked.tap("story"))
		linked.settle()
		assertTrue(linked.tap("profile"))

		// The lock gate: pushed while the app is stopped during the pop; the return settles on the gate, the unlock pops
		// it (not an on-screen control: no rest), and the page beneath answers once the gate's fade-out has played out.
		val locked = Nav("main", "profile", "settings")
		locked.tap("settings")
		locked.push("lock")
		locked.settle()
		locked.systemBack()
		assertEquals("profile", locked.top)
		assertFalse(locked.tap("profile"))
		locked.settle()
		assertTrue(locked.tap("profile"))

		// A sign-out clears the stack: Sign in is a new entry and answers.
		val signedOut = Nav("main", "profile", "settings")
		signedOut.tap("settings")
		signedOut.clearTo("sign-in")
		signedOut.settle()
		assertTrue(signedOut.tap("sign-in") { signedOut.replace("create") })

		// The NavHost's own Back (system or predictive) pops without a rest: the page it uncovers answers.
		val system = Nav("main", "profile", "settings")
		system.systemBack()
		assertNull(system.rest)
		system.settle()
		assertTrue(system.tap("profile"))

		// A process restore, or a recreated activity, is a new composition: the stack comes back, the rest does not.
		val restored = Nav("main", "profile")
		assertTrue(restored.tap("profile"))
	}

	@Test
	fun thePhotoPagesOwnBackTakesTheEntryTestAlone() {
		// Profile setup and Edit profile ask the rule themselves for their circle and Save; their system Back runs the same
		// way out (StakRoot's popped) and is held only by the entry test - and it rests the page it uncovers, as the circle.
		val nav = Nav("main", "profile", "edit", "check-email")
		assertTrue(nav.tap("check-email"))
		assertEquals("edit", nav.top)
		// The circle asks first and is ignored while Edit profile rests...
		assertFalse(BackRest.answers(page = "edit", top = nav.top, rest = nav.rest, visible = nav.visible, shown = nav.shown))
		// ... the system Back is not, and its pop rests the hub.
		assertTrue(nav.poppedBy("edit"))
		assertEquals("profile", nav.top)
		assertFalse(nav.tap("profile"))
		assertFalse(nav.poppedBy("edit"))
		nav.settle()
		assertTrue(nav.tap("profile"))
	}

	@Test
	fun aBackCircleTapInsideACancelledSwipesReturnDoesNothingThenGoesBackOnce() {
		// review-fix:android-5j's F-X1 (finish brief 5k, K1): a stock page right above the shell; a back swipe let go short.
		// While its return plays, the NavController still lists one page and the page is still the top entry with no rest,
		// so R1's rule alone would let the Back circle pop - leaving one entry while the NavHost is still in the gesture,
		// which froze it part-slid. Now nothing happens, however many taps come; once the return has snapped back the circle
		// goes back exactly once.
		val nav = Nav("main", "stock")
		nav.backSwipeStarts()
		assertEquals(listOf("stock"), nav.visible)
		assertTrue(BackRest.answers(page = "stock", top = nav.top, rest = nav.rest, visible = nav.visible, shown = 1))
		repeat(3) { assertFalse(nav.tap("stock")) }
		assertEquals(listOf("main", "stock"), nav.stack)
		nav.cancelledBackGesture()
		// Two entries listed at rest (T4), one page shown: the circle answers.
		assertEquals(listOf("main", "stock"), nav.visible)
		assertTrue(nav.tap("stock"))
		assertEquals(listOf("main"), nav.stack)
		assertFalse(nav.tap("stock"))
		assertEquals(listOf("main"), nav.stack)
	}

	@Test
	fun logOutInsideACancelledSwipesReturnDoesNothingThenSignsOutOnce() {
		// F-X1 on the Profile hub (J1's Log out acts at once and asks the same rule, ProfileScreen's mayAct): Log out inside a
		// let-go swipe's return clears nothing; a deliberate tap after the return signs out, and only that one.
		val nav = Nav("main", "profile")
		nav.backSwipeStarts()
		assertFalse(nav.tap("profile") { nav.clearTo("sign-in") })
		assertEquals(listOf("main", "profile"), nav.stack)
		nav.cancelledBackGesture()
		assertTrue(nav.tap("profile") { nav.clearTo("sign-in") })
		assertEquals(listOf("sign-in"), nav.stack)
		assertFalse(nav.tap("profile") { nav.clearTo("sign-in") })
		assertEquals(listOf("sign-in"), nav.stack)
	}
}
