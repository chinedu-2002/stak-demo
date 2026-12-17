package com.stak.demo.ui.live

import com.stak.demo.navigation.StakRoutes
import com.stak.demo.ui.onboarding.OnboardingFlow
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The onboarding's kept step and the stack it reopens on (P14), after the owner's removals of 2026-11-21 (lead rulings
 * C1, C2 and C5, finish brief 4c): no Quick check and no Your plan in the flow, and the account step back before the
 * onboarding. Y1 (owner, 2026-11-22: "both should be next to each other then loading state to the home section", then
 * "i saw another load section it was not in the figma design remove that and replace it with the loading section that
 * on figma design."; lead, finish brief 5d): 05 Risk and 07 Taste reveal are next to each other, 06 Preparing deck is
 * the loader between 09's Proceed and Home, and You're all set is gone - with where a launch then goes
 * (OnboardingFlow.launchRoutes). It sits beside the live tests because this is the app's one JVM test folder; its
 * subject is ui/onboarding/OnboardingDraft.kt (OnboardingFlow). The verification page's route is passed in as a plain
 * string: StakRoutes.verifyEmail encodes the address with android.net.Uri, which a JVM test cannot call.
 */
class OnboardingFlowTest {
	private val account = "onboarding/create-account?via=dissolve"
	private val welcome = "onboarding/intro?via=forward"
	private val verify = "auth/verify-email?email=ada%40example.com"

	/** The whole flow, bottom first: the stack a draft kept at 09 Profile setup reopens on. */
	private val whole = listOf(
		account, welcome, StakRoutes.BRAND_PICKS, StakRoutes.SWIPE_TUTORIAL, StakRoutes.GOAL, StakRoutes.RISK,
		StakRoutes.TASTE_REVEAL, StakRoutes.PERMISSIONS, StakRoutes.PROFILE_SETUP,
	)

	private fun resume(at: String?, verifyRoute: String? = null) = OnboardingFlow.resumeRoutes(at, verifyRoute)

	private fun launch(signedIn: Boolean, locked: Boolean = false, at: String? = null, verifyRoute: String? = null) =
		OnboardingFlow.launchRoutes(signedIn, locked, at, verifyRoute)

	@Test
	fun theRoutesAreTheOnesTheSplashAndTheWelcomeEdgeOpen() {
		// The splash's own Create account (StakNavHost) and the page Create account pushes for Google / Apple.
		assertEquals(StakRoutes.createAccount(via = "dissolve"), account)
		assertEquals(StakRoutes.intro(via = "forward"), welcome)
	}

	@Test
	fun nothingKeptOpensCreateAccountAsAFirstLaunchDoes() {
		// Empty: the splash then navigates to Create account itself.
		assertEquals(emptyList<String>(), resume(null))
		// A step no build of this app writes is no step either.
		assertEquals(emptyList<String>(), resume("somewhere_else"))
		assertEquals(emptyList<String>(), resume(""))
	}

	@Test
	fun theAccountStepComesFirstAndThePermissionsFollowTheReveal() {
		val stack = resume(OnboardingFlow.PROFILE_SETUP)
		assertEquals(whole, stack)
		assertEquals(account, stack.first())
		// C2 + C5: 07 Taste reveal -> 08 Permissions -> 09 Profile setup, with no account page after the onboarding.
		assertEquals(StakRoutes.PERMISSIONS, stack[stack.indexOf(StakRoutes.TASTE_REVEAL) + 1])
		assertEquals(1, stack.count { it.startsWith("onboarding/create-account") })
		// C1 + C2: neither removed page is ever rebuilt into a stack.
		assertFalse(stack.any { it.contains("quick-check") })
		assertFalse(stack.contains(StakRoutes.PLAN))
		// 03 Practice -> 04 Goal directly (C1).
		assertEquals(StakRoutes.GOAL, stack[stack.indexOf(StakRoutes.SWIPE_TUTORIAL) + 1])
	}

	@Test
	fun eachStepReopensOnItsOwnPageWithTheFlowBeneathIt() {
		val steps = listOf(
			OnboardingFlow.WELCOME, OnboardingFlow.BRAND_PICKS, OnboardingFlow.SWIPE_TUTORIAL, OnboardingFlow.GOAL,
			OnboardingFlow.RISK, OnboardingFlow.TASTE_REVEAL, OnboardingFlow.PERMISSIONS, OnboardingFlow.PROFILE_SETUP,
		)
		steps.forEachIndexed { i, step ->
			// Create account, then the steps up to this one.
			assertEquals(step, whole.take(i + 2), resume(step))
		}
	}

	@Test
	fun theAccountStepAndItsVerificationPageReopenBeforeTheOnboarding() {
		assertEquals(listOf(account), resume(OnboardingFlow.CREATE_ACCOUNT))
		assertEquals(listOf(account, verify), resume(OnboardingFlow.VERIFY_EMAIL, verify))
		// No address kept: the verification step reopens on Create account.
		assertEquals(listOf(account), resume(OnboardingFlow.VERIFY_EMAIL, null))
		// The address matters to that step only.
		assertEquals(resume(OnboardingFlow.GOAL), resume(OnboardingFlow.GOAL, verify))
	}

	@Test
	fun aQuickCheckKeptByAnEarlierBuildReopensAtGoal() {
		// C1: "A resume draft saved AT Quick check resumes at the next page."
		assertEquals("quick_check", OnboardingFlow.OLD_QUICK_CHECK)
		assertEquals(resume(OnboardingFlow.GOAL), resume(OnboardingFlow.OLD_QUICK_CHECK))
		assertEquals(StakRoutes.GOAL, resume(OnboardingFlow.OLD_QUICK_CHECK).last())
	}

	@Test
	fun aYourPlanKeptByAnEarlierBuildReopensAtPermissions() {
		// C2 with C5's order: the page after 07 Taste reveal is 08 Permissions now.
		assertEquals("plan", OnboardingFlow.OLD_PLAN)
		assertEquals(resume(OnboardingFlow.PERMISSIONS), resume(OnboardingFlow.OLD_PLAN))
		assertEquals(StakRoutes.PERMISSIONS, resume(OnboardingFlow.OLD_PLAN).last())
	}

	@Test
	fun eachOnboardingPageRecordsItsStep() {
		val never = { error("asked for a page that is not the verification page") }
		assertEquals(OnboardingFlow.CREATE_ACCOUNT, OnboardingFlow.stepFor(StakRoutes.CREATE_ACCOUNT, never))
		assertEquals(OnboardingFlow.WELCOME, OnboardingFlow.stepFor(StakRoutes.INTRO, never))
		assertEquals(OnboardingFlow.BRAND_PICKS, OnboardingFlow.stepFor(StakRoutes.BRAND_PICKS, never))
		assertEquals(OnboardingFlow.SWIPE_TUTORIAL, OnboardingFlow.stepFor(StakRoutes.SWIPE_TUTORIAL, never))
		assertEquals(OnboardingFlow.GOAL, OnboardingFlow.stepFor(StakRoutes.GOAL, never))
		assertEquals(OnboardingFlow.RISK, OnboardingFlow.stepFor(StakRoutes.RISK, never))
		assertEquals(OnboardingFlow.TASTE_REVEAL, OnboardingFlow.stepFor(StakRoutes.TASTE_REVEAL, never))
		assertEquals(OnboardingFlow.PERMISSIONS, OnboardingFlow.stepFor(StakRoutes.PERMISSIONS, never))
		assertEquals(OnboardingFlow.PROFILE_SETUP, OnboardingFlow.stepFor(StakRoutes.PROFILE_SETUP, never))
	}

	@Test
	fun theVerificationPageIsAStepOnlyForANewAccount() {
		assertEquals(OnboardingFlow.VERIFY_EMAIL, OnboardingFlow.stepFor(StakRoutes.VERIFY_EMAIL) { false })
		// A live Sign in's page for an unverified website account: the flow keeps the step it had.
		assertNull(OnboardingFlow.stepFor(StakRoutes.VERIFY_EMAIL) { true })
	}

	@Test
	fun pagesOutsideTheOnboardingRecordNothing() {
		val never = { error("asked for a page that is not the verification page") }
		// Your plan is Taste & risk's alone now (C2); the Quick check's route is gone (C1), and You're all set's (Y1).
		assertNull(OnboardingFlow.stepFor(StakRoutes.PLAN, never))
		assertNull(OnboardingFlow.stepFor("onboarding/quick-check", never))
		assertNull(OnboardingFlow.stepFor("onboarding/all-set", never))
		// Y1: 06 Preparing deck is the loader after 09's Proceed - the account exists, so it keeps no step (until then it
		// recorded the reveal it led to).
		assertNull(OnboardingFlow.stepFor(StakRoutes.PREPARING_DECK, never))
		for (route in listOf(
			StakRoutes.SPLASH, StakRoutes.LOCK, StakRoutes.SIGN_IN, StakRoutes.FORGOT_PASSWORD, StakRoutes.CHECK_EMAIL,
			StakRoutes.SET_PASSWORD, StakRoutes.MAIN, StakRoutes.TASTE_RISK, StakRoutes.PROFILE,
		)) {
			assertNull(route, OnboardingFlow.stepFor(route, never))
		}
		assertNull(OnboardingFlow.stepFor(null, never))
	}

	@Test
	fun everyRecordedStepReopens() {
		// No page records a step the resume does not know: each one reopens on a stack that ends on a page.
		val pages = listOf(
			StakRoutes.CREATE_ACCOUNT, StakRoutes.INTRO, StakRoutes.BRAND_PICKS, StakRoutes.SWIPE_TUTORIAL, StakRoutes.GOAL,
			StakRoutes.RISK, StakRoutes.TASTE_REVEAL, StakRoutes.PERMISSIONS, StakRoutes.PROFILE_SETUP,
		)
		for (page in pages) {
			val step = OnboardingFlow.stepFor(page) { false }
			assertTrue(page, step != null && resume(step).isNotEmpty())
		}
		assertTrue(resume(OnboardingFlow.stepFor(StakRoutes.VERIFY_EMAIL) { false }, verify).isNotEmpty())
	}

	@Test
	fun riskAndTheRevealAreNextToEachOtherAndNoLoaderIsEverReopened() {
		// Y1 (owner, 2026-11-22): "both should be next to each other" - 05 Risk, then 07 Taste reveal, in every stack.
		assertEquals(StakRoutes.TASTE_REVEAL, whole[whole.indexOf(StakRoutes.RISK) + 1])
		val steps = listOf(
			OnboardingFlow.CREATE_ACCOUNT, OnboardingFlow.VERIFY_EMAIL, OnboardingFlow.WELCOME, OnboardingFlow.BRAND_PICKS,
			OnboardingFlow.SWIPE_TUTORIAL, OnboardingFlow.GOAL, OnboardingFlow.RISK, OnboardingFlow.TASTE_REVEAL,
			OnboardingFlow.PERMISSIONS, OnboardingFlow.PROFILE_SETUP, OnboardingFlow.OLD_QUICK_CHECK, OnboardingFlow.OLD_PLAN,
		)
		for (step in steps) {
			val stack = resume(step, verify)
			// 06 Preparing deck (the loader before Home) and the removed You're all set are never rebuilt into a stack.
			assertFalse(step, stack.contains(StakRoutes.PREPARING_DECK))
			assertFalse(step, stack.any { it.contains("all-set") })
			// Nor is Home: a resumed flow is a signed-out one.
			assertFalse(step, stack.contains(StakRoutes.MAIN))
		}
		// The counter stays true: Welcome is step 1 of 6 (its bar), 02 to 05 read "STEP 2 OF 6" to "STEP 5 OF 6", and the
		// reveal, the sixth page after the account step, "STEP 6 OF 6" - straight after 05's "STEP 5 OF 6".
		assertEquals(1, whole.indexOf(welcome))
		assertEquals(5, whole.indexOf(StakRoutes.RISK))
		assertEquals(6, whole.indexOf(StakRoutes.TASTE_REVEAL))
	}

	@Test
	fun aLoaderKeptByAnEarlierBuildReopensAtTheReveal() {
		// Y1: an earlier build, where 06 sat between 05 and 07, kept the loader as the reveal's step. That draft reopens
		// at 07, with 05 straight beneath it.
		assertEquals("taste_reveal", OnboardingFlow.TASTE_REVEAL)
		val stack = resume("taste_reveal")
		assertEquals(StakRoutes.TASTE_REVEAL, stack.last())
		assertEquals(StakRoutes.RISK, stack[stack.size - 2])
		assertEquals(whole.take(7), stack)
	}

	@Test
	fun aSignedInLaunchOpensHomeAndNeverTheOnboarding() {
		// Y1: the account exists from 09's Proceed, so an app closed during 06 Preparing deck - or, on an earlier build,
		// at You're all set - is signed in at its next launch: Home (in its first run, which Session keeps), never 09.
		assertEquals(listOf(StakRoutes.MAIN), launch(signedIn = true))
		// Whatever step a draft might still name, the account comes first.
		for (step in listOf(OnboardingFlow.PROFILE_SETUP, OnboardingFlow.TASTE_REVEAL, OnboardingFlow.CREATE_ACCOUNT, "somewhere_else")) {
			assertEquals(step, listOf(StakRoutes.MAIN), launch(signedIn = true, at = step, verifyRoute = verify))
		}
		// Account security on: the lock gate first; Home follows the unlock.
		assertEquals(listOf(StakRoutes.LOCK), launch(signedIn = true, locked = true))
		assertEquals(listOf(StakRoutes.LOCK), launch(signedIn = true, locked = true, at = OnboardingFlow.PROFILE_SETUP))
	}

	@Test
	fun aSignedOutLaunchOpensCreateAccountOrTheKeptStep() {
		// A first launch, and a step no build writes: Create account, as the splash opened it before.
		assertEquals(listOf(account), launch(signedIn = false))
		assertEquals(listOf(account), launch(signedIn = false, at = "somewhere_else"))
		// A kept step: the stack it reopens on, unchanged - 09 Profile setup while no account exists yet.
		assertEquals(whole, launch(signedIn = false, at = OnboardingFlow.PROFILE_SETUP))
		assertEquals(resume(OnboardingFlow.RISK), launch(signedIn = false, at = OnboardingFlow.RISK))
		assertEquals(listOf(account, verify), launch(signedIn = false, at = OnboardingFlow.VERIFY_EMAIL, verifyRoute = verify))
		// The lock belongs to an account: signed out, it changes nothing.
		assertEquals(launch(signedIn = false, at = OnboardingFlow.GOAL), launch(signedIn = false, locked = true, at = OnboardingFlow.GOAL))
	}
}
