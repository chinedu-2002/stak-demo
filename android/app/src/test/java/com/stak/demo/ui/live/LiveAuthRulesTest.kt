package com.stak.demo.ui.live

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * What the live auth pages decide (finish brief 2, 2026-11-16: the lead's rulings A4 to A7 and A10; finish brief 3,
 * same day: A5, A7 and A8, in the sections marked "brief 3"; finish brief 4, 2026-11-21: A3, marked "brief 4"). Each
 * decision is a pure function, so nothing here makes an account, signs in or sends an email.
 */
class LiveAuthRulesTest {
	// ---- A4 ---------------------------------------------------------------------------------------------------------

	@Test
	fun anAccountThatWasMadeIsKeptWhateverBecameOfThePage() {
		// The usual case: a signed-out phone with no session, before and after. Whether the page is still there is not asked.
		assertTrue(LiveAuthRules.keepsSignUp(signedIn = false, uidAtStart = null, uidNow = null))
		// A second sign-up from the same form replaces the pending one it found when it left.
		assertTrue(LiveAuthRules.keepsSignUp(signedIn = false, uidAtStart = "uid-old", uidNow = "uid-old"))
		// The pending session it left with was forgotten since - the verification page, on its way out, found that
		// account deleted (A6), or a sign-in and a sign-out came between: a signed-out phone with no session holds no
		// other account, so the new one is kept, as it is for a phone that never held a session (review, 2026-11-16).
		assertTrue(LiveAuthRules.keepsSignUp(signedIn = false, uidAtStart = "uid-old", uidNow = null))
	}

	@Test
	fun anAnswerForAPhoneThatMovedOnToAnotherAccountIsDropped() {
		// Signed in meanwhile - the persona, a local account or a live one: its session is not this answer's to overwrite.
		assertFalse(LiveAuthRules.keepsSignUp(signedIn = true, uidAtStart = null, uidNow = null))
		assertFalse(LiveAuthRules.keepsSignUp(signedIn = true, uidAtStart = null, uidNow = "uid-live"))
		// A sign-in that waits on its own link took the session while the sign-up was out.
		assertFalse(LiveAuthRules.keepsSignUp(signedIn = false, uidAtStart = null, uidNow = "uid-other"))
		assertFalse(LiveAuthRules.keepsSignUp(signedIn = false, uidAtStart = "uid-old", uidNow = "uid-other"))
		// Signed in is signed in, whatever became of the session it left with.
		assertFalse(LiveAuthRules.keepsSignUp(signedIn = true, uidAtStart = "uid-old", uidNow = "uid-old"))
		assertFalse(LiveAuthRules.keepsSignUp(signedIn = true, uidAtStart = "uid-old", uidNow = null))
	}

	// ---- A5 ---------------------------------------------------------------------------------------------------------

	@Test
	fun addressesMatchTrimmedAndWhateverTheCase() {
		assertTrue(LiveAuthRules.sameAddress("emeka@example.com", "emeka@example.com"))
		assertTrue(LiveAuthRules.sameAddress("emeka@example.com", "  Emeka@Example.COM "))
		assertTrue(LiveAuthRules.sameAddress(" EMEKA@EXAMPLE.COM", "emeka@example.com"))
		assertFalse(LiveAuthRules.sameAddress("emeka@example.com", "emeka@example.co"))
		assertFalse(LiveAuthRules.sameAddress("emeka@example.com", "emeka+1@example.com"))
		// No address names no account - two blanks never match.
		assertFalse(LiveAuthRules.sameAddress("", ""))
		assertFalse(LiveAuthRules.sameAddress("   ", " "))
	}

	@Test
	fun emailExistsForThisPhonesOwnPendingSignUpIsPickedUpAgain() {
		// Back from the verification page or from 08 Permissions, or a resumed flow: the same address, typed again.
		assertTrue(LiveAuthRules.resumesPendingSignUp(AuthFailure.EMAIL_EXISTS, pendingCreated = true, pendingEmail = "emeka@example.com", typedEmail = "emeka@example.com"))
		assertTrue(LiveAuthRules.resumesPendingSignUp(AuthFailure.EMAIL_EXISTS, pendingCreated = true, pendingEmail = "emeka@example.com", typedEmail = "Emeka@Example.com "))
	}

	@Test
	fun emailExistsForAnyOtherAccountStaysTheLineUnderTheEmailField() {
		// Somebody else's address: nothing on this phone is waiting for it.
		assertFalse(LiveAuthRules.resumesPendingSignUp(AuthFailure.EMAIL_EXISTS, pendingCreated = true, pendingEmail = "emeka@example.com", typedEmail = "maya@example.com"))
		// No pending sign-up - or a sign-in that waits on its link, which is "returning", not a sign-up made here.
		assertFalse(LiveAuthRules.resumesPendingSignUp(AuthFailure.EMAIL_EXISTS, pendingCreated = false, pendingEmail = "emeka@example.com", typedEmail = "emeka@example.com"))
		assertFalse(LiveAuthRules.resumesPendingSignUp(AuthFailure.EMAIL_EXISTS, pendingCreated = true, pendingEmail = "", typedEmail = ""))
		// Only EMAIL_EXISTS starts it: every other answer is the form's own, as before.
		for (failure in AuthFailure.entries.filter { it != AuthFailure.EMAIL_EXISTS }) {
			assertFalse("$failure", LiveAuthRules.resumesPendingSignUp(failure, pendingCreated = true, pendingEmail = "emeka@example.com", typedEmail = "emeka@example.com"))
		}
	}

	@Test
	fun theSignInThatPicksItUpMustBeThePendingAccount() {
		// The typed password signs in to the pending account: go on.
		assertNull(LiveAuthRules.resumeRefusal(signIn = null, pendingUid = "uid-1", signedInUid = "uid-1"))
		// Another uid - the pending one was deleted and the address taken again elsewhere: the existing line, as today.
		assertEquals(AuthFailure.EMAIL_EXISTS, LiveAuthRules.resumeRefusal(signIn = null, pendingUid = "uid-1", signedInUid = "uid-2"))
		assertEquals(AuthFailure.EMAIL_EXISTS, LiveAuthRules.resumeRefusal(signIn = null, pendingUid = null, signedInUid = "uid-2"))
		assertEquals(AuthFailure.EMAIL_EXISTS, LiveAuthRules.resumeRefusal(signIn = null, pendingUid = "", signedInUid = ""))
		assertEquals(AuthFailure.EMAIL_EXISTS, LiveAuthRules.resumeRefusal(signIn = null, pendingUid = "uid-1", signedInUid = null))
	}

	@Test
	fun aWrongPasswordKeepsTheExistingLineAndNoAnswerIsTheNetworkLine() {
		// A wrong password: "An account with this email already exists", under the email field - no new words.
		assertEquals(AuthFailure.EMAIL_EXISTS, LiveAuthRules.resumeRefusal(AuthFailure.BAD_CREDENTIALS, "uid-1", null))
		assertEquals("An account with this email already exists", LiveAuthRules.resumeRefusal(AuthFailure.BAD_CREDENTIALS, "uid-1", null)!!.message)
		// No answer: the page's network line.
		assertEquals(AuthFailure.NETWORK, LiveAuthRules.resumeRefusal(AuthFailure.NETWORK, "uid-1", null))
		// Any other refusal of the sign-in leaves the sign-up's own answer standing too.
		for (failure in listOf(AuthFailure.DISABLED, AuthFailure.TOO_MANY_ATTEMPTS, AuthFailure.OTHER, AuthFailure.SESSION_OVER, AuthFailure.ACCOUNT_GONE)) {
			assertEquals("$failure", AuthFailure.EMAIL_EXISTS, LiveAuthRules.resumeRefusal(failure, "uid-1", null))
		}
	}

	@Test
	fun aPickedUpAccountGoesOnByWhetherItsAddressIsVerified() {
		// What accounts:lookup said wins.
		assertTrue(LiveAuthRules.resumedVerified(lookedUp = true, sessionVerified = false))
		assertFalse(LiveAuthRules.resumedVerified(lookedUp = false, sessionVerified = false))
		assertFalse(LiveAuthRules.resumedVerified(lookedUp = false, sessionVerified = true))
		// An answer that could not be read: what the phone already knew.
		assertTrue(LiveAuthRules.resumedVerified(lookedUp = null, sessionVerified = true))
		assertFalse(LiveAuthRules.resumedVerified(lookedUp = null, sessionVerified = false))
	}

	// ---- A6 ---------------------------------------------------------------------------------------------------------

	@Test
	fun userNotFoundSaysTheAccountIsGone() {
		// The backend's cleanup deleted a sign-up left unverified for 24 hours: Firebase answers USER_NOT_FOUND.
		val gone = FirebaseAuthErrors.failure("USER_NOT_FOUND")
		assertEquals(LiveAuthRules.Gone.YES, LiveAuthRules.gone(gone))
		assertTrue(LiveAuthRules.refreshSaysGone(FirebaseAuthErrors.refresh(gone)))
	}

	@Test
	fun aRefusedTokenAsksItsRefresh() {
		for (message in listOf("INVALID_ID_TOKEN", "TOKEN_EXPIRED", "INVALID_REFRESH_TOKEN")) {
			assertEquals(message, LiveAuthRules.Gone.ASK_REFRESH, LiveAuthRules.gone(FirebaseAuthErrors.failure(message)))
		}
		// The refresh's own answer: a dead or disabled session is not a deleted account, and a refresh that went through
		// (null) or got no answer proves nothing.
		assertFalse(LiveAuthRules.refreshSaysGone(AuthFailure.SESSION_OVER))
		assertFalse(LiveAuthRules.refreshSaysGone(FirebaseAuthErrors.refresh(AuthFailure.DISABLED)))
		assertFalse(LiveAuthRules.refreshSaysGone(AuthFailure.NETWORK))
		assertFalse(LiveAuthRules.refreshSaysGone(null))
	}

	@Test
	fun noAnswerOrABusyServiceSaysNothingAboutTheAccount() {
		for (failure in listOf(AuthFailure.NETWORK, AuthFailure.OTHER, AuthFailure.TOO_MANY_ATTEMPTS, AuthFailure.DISABLED, AuthFailure.BAD_CREDENTIALS)) {
			assertEquals("$failure", LiveAuthRules.Gone.NO, LiveAuthRules.gone(failure))
		}
	}

	// ---- brief 3, A5 -----------------------------------------------------------------------------------------------

	@Test
	fun aCallActsOnlyOnTheSessionItStartedWith() {
		// Finish brief 3, A5 (2026-11-16): "Verify email" and "Resend link" wait on the network; after each wait they
		// mark verified, sign in or forget only while the phone still holds the session they started with.
		assertTrue(LiveAuthRules.stillTheCallsSession(uidAtStart = "uid-1", uidNow = "uid-1"))
		// A sign-up answered late, or a sign-in took the session: that account is not this call's to mark or sign in.
		assertFalse(LiveAuthRules.stillTheCallsSession(uidAtStart = "uid-1", uidNow = "uid-2"))
		// The session was forgotten meanwhile (the account found gone, a sign-out): nothing is left to act on.
		assertFalse(LiveAuthRules.stillTheCallsSession(uidAtStart = "uid-1", uidNow = null))
		// A call that started with no session never acts, whatever the phone holds later.
		assertFalse(LiveAuthRules.stillTheCallsSession(uidAtStart = null, uidNow = null))
		assertFalse(LiveAuthRules.stillTheCallsSession(uidAtStart = null, uidNow = "uid-2"))
	}

	// ---- brief 3, A7 and A8 ----------------------------------------------------------------------------------------

	@Test
	fun aFailedCallOnTheVerificationPageSaysWhatHappenedInWordsThePagesHave() {
		// Finish brief 3, A7 (2): one mapping for "Verify email", the automatic re-check, "Resend link" and the first send.
		val network = "Couldn’t reach STAK. Check your connection."
		val tooMany = "Too many attempts. Try again later."
		val other = "Something went wrong. Try again."
		// No answer at all: the connection line - and only then.
		assertEquals(network, LiveAuthRules.verificationLine(FirebaseAuthErrors.of(0, null)!!))
		// Firebase's own "too many": its auth line.
		assertEquals(tooMany, LiveAuthRules.verificationLine(FirebaseAuthErrors.failure("TOO_MANY_ATTEMPTS_TRY_LATER")))
		// Firebase did answer, with a refusal the page has no words of its own for: not a connection to check.
		assertEquals(other, LiveAuthRules.verificationLine(FirebaseAuthErrors.failure("OPERATION_NOT_ALLOWED")))
		assertEquals(other, LiveAuthRules.verificationLine(FirebaseAuthErrors.failure("USER_DISABLED")))
		// An answer that cannot be read (a 2xx with no object, a 500 with no body).
		assertEquals(other, LiveAuthRules.verificationLine(FirebaseAuthErrors.of(200, null)!!))
		assertEquals(other, LiveAuthRules.verificationLine(FirebaseAuthErrors.of(500, null)!!))
		// A refresh token that stopped working, a refused ID token, and a page with no session (AuthSession.token).
		assertEquals(other, LiveAuthRules.verificationLine(FirebaseAuthErrors.failure("INVALID_REFRESH_TOKEN")))
		assertEquals(other, LiveAuthRules.verificationLine(FirebaseAuthErrors.failure("INVALID_ID_TOKEN")))
		assertEquals(other, LiveAuthRules.verificationLine(AuthFailure.SESSION_OVER))
		// Every failure reads as one of the three lines: no new words.
		for (failure in AuthFailure.entries) {
			assertTrue("$failure", LiveAuthRules.verificationLine(failure) in setOf(network, tooMany, other))
		}
	}

	@Test
	fun onlyNoAnswerIsAConnectionToCheck() {
		// What the page used to say for every failure that was not a deleted account - untrue whenever Firebase answered.
		val network = "Couldn’t reach STAK. Check your connection."
		for (failure in AuthFailure.entries.filter { it != AuthFailure.NETWORK }) {
			assertFalse("$failure", LiveAuthRules.verificationLine(failure) == network)
		}
		// Never the card's "New link sent", and never the session's "Sign in again to continue.", whatever the failure.
		for (failure in AuthFailure.entries) {
			assertFalse("$failure", LiveAuthRules.verificationLine(failure).contains("sent", ignoreCase = true))
			assertFalse("$failure", LiveAuthRules.verificationLine(failure).contains("Sign in again"))
		}
	}

	@Test
	fun aResendWithNoTokenReadsByTheRefreshsOwnFailure() {
		// Finish brief 3, A8: AuthSession.token hands back why there is no token; the page words it by the same mapping.
		// The refresh got no answer: the connection line.
		assertEquals("Couldn’t reach STAK. Check your connection.", LiveAuthRules.verificationLine(FirebaseAuthErrors.refresh(AuthFailure.NETWORK)))
		// The refresh token is dead, or its account was disabled since: the session is over, not the connection.
		assertEquals("Something went wrong. Try again.", LiveAuthRules.verificationLine(FirebaseAuthErrors.refresh(FirebaseAuthErrors.failure("TOKEN_EXPIRED"))))
		assertEquals("Something went wrong. Try again.", LiveAuthRules.verificationLine(FirebaseAuthErrors.refresh(AuthFailure.DISABLED)))
		// securetoken itself busy.
		assertEquals("Too many attempts. Try again later.", LiveAuthRules.verificationLine(FirebaseAuthErrors.refresh(AuthFailure.TOO_MANY_ATTEMPTS)))
		// An account that is gone is not worded at all: the page goes back (A6).
		assertTrue(LiveAuthRules.refreshSaysGone(FirebaseAuthErrors.refresh(FirebaseAuthErrors.failure("USER_NOT_FOUND"))))
	}

	@Test
	fun theFirstSendsFailureIsThisSessionsOnly() {
		// Finish brief 3, A7 (1): LiveAuth notes the failed first send with the uid it was for.
		assertEquals(AuthFailure.NETWORK, LiveAuthRules.firstSendFailure(noteUid = "uid-1", noteFailure = AuthFailure.NETWORK, sessionUid = "uid-1"))
		assertEquals(AuthFailure.TOO_MANY_ATTEMPTS, LiveAuthRules.firstSendFailure("uid-1", AuthFailure.TOO_MANY_ATTEMPTS, "uid-1"))
		// The send went out: no note.
		assertNull(LiveAuthRules.firstSendFailure(noteUid = null, noteFailure = null, sessionUid = "uid-1"))
		// A note another session left - a sign-up whose page never opened - says nothing about this one.
		assertNull(LiveAuthRules.firstSendFailure(noteUid = "uid-1", noteFailure = AuthFailure.NETWORK, sessionUid = "uid-2"))
		// No session, no note to read.
		assertNull(LiveAuthRules.firstSendFailure(noteUid = "uid-1", noteFailure = AuthFailure.NETWORK, sessionUid = null))
		assertNull(LiveAuthRules.firstSendFailure(noteUid = null, noteFailure = AuthFailure.NETWORK, sessionUid = null))
	}

	@Test
	fun thePageOpensAsAFailedResendLeavesItWhenTheFirstSendFailed() {
		// The first send went out: the page as it always opened - no line, the 30 s before "Resend link".
		val sent = LiveAuthRules.opening(firstSendFailure = null, noLinkYet = false, resendSeconds = 30)
		assertNull(sent.notice)
		assertEquals(30, sent.resendWait)
		// It failed: the inline line is there on arrival, in the words a failed Resend uses, and the link can be tapped.
		// (The failed send that leaves the arrival note also marks the account "no link yet": brief 4, A3.)
		val offline = LiveAuthRules.opening(firstSendFailure = AuthFailure.NETWORK, noLinkYet = true, resendSeconds = 30)
		assertEquals("Couldn’t reach STAK. Check your connection.", offline.notice)
		assertEquals(LiveAuthRules.verificationLine(AuthFailure.NETWORK), offline.notice)
		assertEquals(0, offline.resendWait)
		// Sign in to an unverified account again and again: Firebase stops sending.
		val throttled = LiveAuthRules.opening(firstSendFailure = AuthFailure.TOO_MANY_ATTEMPTS, noLinkYet = true, resendSeconds = 30)
		assertEquals("Too many attempts. Try again later.", throttled.notice)
		assertEquals(0, throttled.resendWait)
		val refused = LiveAuthRules.opening(firstSendFailure = AuthFailure.OTHER, noLinkYet = true, resendSeconds = 30)
		assertEquals("Something went wrong. Try again.", refused.notice)
		assertEquals(0, refused.resendWait)
	}

	// ---- brief 4, A3 -----------------------------------------------------------------------------------------------

	@Test
	fun noLinkYetIsThisSessionsAccountOnly() {
		// Finish brief 4, A3 (2026-11-21): the phone keeps, per uid, the account whose first send failed.
		assertTrue(LiveAuthRules.noLinkYet(noteUid = "uid-1", sessionUid = "uid-1"))
		// Another account's session never reads it; with no note, or no session, there is no link missing to speak of.
		assertFalse(LiveAuthRules.noLinkYet(noteUid = "uid-1", sessionUid = "uid-2"))
		assertFalse(LiveAuthRules.noLinkYet(noteUid = null, sessionUid = "uid-1"))
		assertFalse(LiveAuthRules.noLinkYet(noteUid = "uid-1", sessionUid = null))
		assertFalse(LiveAuthRules.noLinkYet(noteUid = null, sessionUid = null))
	}

	@Test
	fun aFailedFirstSendMarksItsAccountAndOneThatWentOutMarksNone() {
		// Create account's or Sign in's own send failed, whatever the reason: that account has no link yet.
		for (failure in AuthFailure.entries) {
			assertEquals("$failure", "uid-1", LiveAuthRules.noLinkAfterFirstSend(uid = "uid-1", failure = failure))
		}
		// It went out: no account is marked - as a first send that goes out drops the older arrival note too.
		assertNull(LiveAuthRules.noLinkAfterFirstSend(uid = "uid-1", failure = null))
	}

	@Test
	fun aLinkThatWentOutOrAVerifiedAddressEndsItForThatAccountOnly() {
		// A Resend Firebase took, or the address found verified: the account has its link, or needs none.
		assertNull(LiveAuthRules.noLinkAfterSentOrVerified(noteUid = "uid-1", uid = "uid-1"))
		// Another account's note is not this call's to drop.
		assertEquals("uid-1", LiveAuthRules.noLinkAfterSentOrVerified(noteUid = "uid-1", uid = "uid-2"))
		assertEquals("uid-1", LiveAuthRules.noLinkAfterSentOrVerified(noteUid = "uid-1", uid = null))
		// Nothing noted stays nothing.
		assertNull(LiveAuthRules.noLinkAfterSentOrVerified(noteUid = null, uid = "uid-1"))
		assertNull(LiveAuthRules.noLinkAfterSentOrVerified(noteUid = null, uid = null))
	}

	@Test
	fun theSubtitleSaysWhatHappened() {
		// No link went out yet: what happened, and what fixes it - U+2019 as the existing lines write it.
		assertEquals(
			"We couldn’t send a verification link to emeka@example.com yet. Tap Resend link to try again.",
			LiveAuthRules.verificationSubtitle(email = " emeka@example.com ", noLinkYet = true),
		)
		assertTrue(LiveAuthRules.verificationSubtitle("emeka@example.com", noLinkYet = true).contains("couldn’t"))
		// Otherwise the line it always was, word for word.
		assertEquals(
			"We sent a verification link to emeka@example.com. Open it to verify your address.",
			LiveAuthRules.verificationSubtitle(email = "emeka@example.com", noLinkYet = false),
		)
	}

	@Test
	fun notVerifiedYetPointsToResendWhileNoLinkHasGoneOut() {
		assertEquals("Not verified yet. Tap Resend link, then open the link in your email.", LiveAuthRules.notVerifiedLine(noLinkYet = true))
		// Otherwise unchanged.
		assertEquals("Not verified yet. Open the link in your email.", LiveAuthRules.notVerifiedLine(noLinkYet = false))
	}

	@Test
	fun theLinkIsReadyAtOnceWheneverNoLinkHasGoneOut() {
		// A page opened again with no link out yet - the A5 pick-up, Back and in again: the arrival line was taken by the
		// first opening (one-shot, A7), but the link is still ready at 0 s rather than counting down to nothing.
		val again = LiveAuthRules.opening(firstSendFailure = null, noLinkYet = true, resendSeconds = 30)
		assertNull(again.notice)
		assertEquals(0, again.resendWait)
		// A link went out (the first send, or a Resend since): the 30 s countdown, no line.
		val sent = LiveAuthRules.opening(firstSendFailure = null, noLinkYet = false, resendSeconds = 30)
		assertNull(sent.notice)
		assertEquals(30, sent.resendWait)
	}

	// ---- A7 ---------------------------------------------------------------------------------------------------------

	@Test
	fun aLiveAccountsResetGoesToItsSignInAddress() {
		// The EMAIL field was retyped on the phone: the reset still goes to, and names, the address the account signs in with.
		assertEquals("emeka@example.com", LiveAuthRules.resetAddress(live = true, sessionEmail = "emeka@example.com", profileEmail = "stranger@example.com"))
		assertEquals("emeka@example.com", LiveAuthRules.resetAddress(live = true, sessionEmail = " emeka@example.com ", profileEmail = ""))
		// Never the field's address for a live account, even with no session address to offer.
		assertEquals("", LiveAuthRules.resetAddress(live = true, sessionEmail = "", profileEmail = "stranger@example.com"))
	}

	@Test
	fun thePersonaAndALocalAccountKeepTheFieldsAddress() {
		// Nothing is sent for them; Check your email shows the field's address, as before.
		assertEquals("hamza@gmail.com", LiveAuthRules.resetAddress(live = false, sessionEmail = "", profileEmail = "hamza@gmail.com"))
		assertEquals("typed@example.com", LiveAuthRules.resetAddress(live = false, sessionEmail = "left-over@example.com", profileEmail = "typed@example.com"))
		assertEquals("", LiveAuthRules.resetAddress(live = false, sessionEmail = "", profileEmail = ""))
	}

	// ---- A10 --------------------------------------------------------------------------------------------------------

	@Test
	fun deleteAccountDropsTheLastLiveUidNoteExceptForThePersona() {
		// A live account (and a local one, which has no note): the note goes with the state it spoke for.
		assertTrue(LiveAuthRules.deleteForgetsLiveUid(demoAccount = false))
		// The persona's delete wipes its own bucket only: a logged-out live account's kept state, and its note, stay.
		assertFalse(LiveAuthRules.deleteForgetsLiveUid(demoAccount = true))
	}
}
