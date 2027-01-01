package com.stak.demo.ui.live

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** Firebase Auth REST's answers as the auth pages use them (design 9.14), from recorded shapes: no account is made and no email sent. */
class FirebaseAuthErrorsTest {
	private fun error(message: String) = TestJson.obj("""{ "error": { "code": 400, "message": "$message", "errors": [ { "message": "$message", "domain": "global", "reason": "invalid" } ] } }""")

	@Test
	fun eachMessageMapsToItsLine() {
		assertEquals(AuthFailure.EMAIL_EXISTS, FirebaseAuthErrors.failure("EMAIL_EXISTS"))
		// Projects with email enumeration protection send only the first for a wrong password and an unknown address.
		assertEquals(AuthFailure.BAD_CREDENTIALS, FirebaseAuthErrors.failure("INVALID_LOGIN_CREDENTIALS"))
		assertEquals(AuthFailure.BAD_CREDENTIALS, FirebaseAuthErrors.failure("INVALID_PASSWORD"))
		assertEquals(AuthFailure.BAD_CREDENTIALS, FirebaseAuthErrors.failure("EMAIL_NOT_FOUND"))
		assertEquals(AuthFailure.DISABLED, FirebaseAuthErrors.failure("USER_DISABLED"))
		assertEquals(AuthFailure.TOO_MANY_ATTEMPTS, FirebaseAuthErrors.failure("TOO_MANY_ATTEMPTS_TRY_LATER"))
		assertEquals(AuthFailure.INVALID_EMAIL, FirebaseAuthErrors.failure("INVALID_EMAIL"))
		assertEquals(AuthFailure.SESSION_OVER, FirebaseAuthErrors.failure("TOKEN_EXPIRED"))
		assertEquals(AuthFailure.SESSION_OVER, FirebaseAuthErrors.failure("INVALID_REFRESH_TOKEN"))
		// The account no longer exists: its own failure since lead ruling L3 (2026-11-16), not a plain dead session.
		assertEquals(AuthFailure.ACCOUNT_GONE, FirebaseAuthErrors.failure("USER_NOT_FOUND"))
		assertEquals(AuthFailure.OTHER, FirebaseAuthErrors.failure("OPERATION_NOT_ALLOWED"))
		assertEquals(AuthFailure.OTHER, FirebaseAuthErrors.failure(null))
	}

	@Test
	fun aGoneAccountEndsTheSessionAsADeadTokenDoes() {
		assertTrue(FirebaseAuthErrors.endsSession(AuthFailure.SESSION_OVER))
		assertTrue(FirebaseAuthErrors.endsSession(AuthFailure.ACCOUNT_GONE))
		for (failure in listOf(AuthFailure.NETWORK, AuthFailure.OTHER, AuthFailure.TOO_MANY_ATTEMPTS, AuthFailure.DISABLED, AuthFailure.BAD_CREDENTIALS)) {
			assertFalse("$failure", FirebaseAuthErrors.endsSession(failure))
		}
		// Both read the same on a form.
		assertEquals("Sign in again to continue.", AuthFailure.SESSION_OVER.message)
		assertEquals(AuthFailure.SESSION_OVER.message, AuthFailure.ACCOUNT_GONE.message)
	}

	@Test
	fun aLostDeleteAnswerIsFinishedByTheRefreshThatFindsTheAccountGone() {
		val gone = FirebaseAuthErrors.refresh(FirebaseAuthErrors.of(400, error("USER_NOT_FOUND"))!!)
		assertEquals(AuthFailure.ACCOUNT_GONE, gone)
		// Delete account's call had left this phone: the delete went through, so the phone is wiped (lead ruling L3).
		assertEquals(FirebaseAuthErrors.RefreshEnd.FINISH_DELETE, FirebaseAuthErrors.refreshEnd(gone, deleteSent = true))
		// No delete was asked here (the account was deleted elsewhere): the Log out path, as before.
		assertEquals(FirebaseAuthErrors.RefreshEnd.LOG_OUT, FirebaseAuthErrors.refreshEnd(gone, deleteSent = false))
		// A dead token after a delete that failed is still only a dead session: the account may well exist.
		assertEquals(FirebaseAuthErrors.RefreshEnd.LOG_OUT, FirebaseAuthErrors.refreshEnd(AuthFailure.SESSION_OVER, deleteSent = true))
		assertEquals(FirebaseAuthErrors.RefreshEnd.LOG_OUT, FirebaseAuthErrors.refreshEnd(FirebaseAuthErrors.refresh(AuthFailure.DISABLED), deleteSent = true))
		// No answer, or one the app cannot read, ends nothing: the next call tries again.
		for (failure in listOf(AuthFailure.NETWORK, AuthFailure.OTHER, AuthFailure.TOO_MANY_ATTEMPTS)) {
			assertEquals("$failure", FirebaseAuthErrors.RefreshEnd.KEEP, FirebaseAuthErrors.refreshEnd(failure, deleteSent = true))
			assertEquals("$failure", FirebaseAuthErrors.RefreshEnd.KEEP, FirebaseAuthErrors.refreshEnd(failure, deleteSent = false))
		}
	}

	@Test
	fun onlyThePartBeforeTheColonCounts() {
		assertEquals(AuthFailure.WEAK_PASSWORD, FirebaseAuthErrors.failure("WEAK_PASSWORD : Password should be at least 6 characters"))
		assertEquals(AuthFailure.TOO_MANY_ATTEMPTS, FirebaseAuthErrors.failure("TOO_MANY_ATTEMPTS_TRY_LATER : Access to this account has been temporarily disabled due to many failed login attempts."))
	}

	@Test
	fun theLinesAreTheDesigns() {
		assertEquals("An account with this email already exists", AuthFailure.EMAIL_EXISTS.message)
		assertEquals("Email or password is incorrect", AuthFailure.BAD_CREDENTIALS.message)
		assertEquals("This account is disabled", AuthFailure.DISABLED.message)
		assertEquals("Too many attempts. Try again later.", AuthFailure.TOO_MANY_ATTEMPTS.message)
		assertEquals("Couldn’t reach STAK. Check your connection.", AuthFailure.NETWORK.message)
		// The field rules keep the AuthRules wording.
		assertEquals("Use at least 8 characters", AuthFailure.WEAK_PASSWORD.message)
		assertEquals("That doesn’t look like an email address", AuthFailure.INVALID_EMAIL.message)
	}

	@Test
	fun aWholeAnswerIsReadByStatusFirst() {
		assertEquals(AuthFailure.NETWORK, FirebaseAuthErrors.of(0, null))
		assertNull(FirebaseAuthErrors.of(200, TestJson.obj("""{ "kind": "identitytoolkit#GetOobConfirmationCodeResponse", "email": "a@b.co" }""")))
		assertEquals(AuthFailure.OTHER, FirebaseAuthErrors.of(200, null))
		assertEquals(AuthFailure.EMAIL_EXISTS, FirebaseAuthErrors.of(400, error("EMAIL_EXISTS")))
		assertEquals(AuthFailure.OTHER, FirebaseAuthErrors.of(500, null))
		// The token endpoint: a disabled account's session is over.
		assertEquals(AuthFailure.SESSION_OVER, FirebaseAuthErrors.refresh(FirebaseAuthErrors.of(400, error("USER_DISABLED"))!!))
		assertEquals(AuthFailure.NETWORK, FirebaseAuthErrors.refresh(AuthFailure.NETWORK))
	}

	@Test
	fun aSignUpAnswerGivesTheTokens() {
		val tokens = FirebaseAuthParse.tokens(
			TestJson.obj("""{ "kind": "identitytoolkit#SignupNewUserResponse", "idToken": "id-token-1", "email": "emeka@example.com", "refreshToken": "refresh-token-1", "expiresIn": "3600", "localId": "uid-1" }"""),
			fallbackEmail = "typed@example.com",
		)!!
		assertEquals("id-token-1", tokens.idToken)
		assertEquals("refresh-token-1", tokens.refreshToken)
		assertEquals(3600.0, tokens.expiresIn, 1e-9)
		assertEquals("uid-1", tokens.uid)
		assertEquals("emeka@example.com", tokens.email)
		// No email in the answer: the typed one; no uid: no tokens.
		assertEquals("typed@example.com", FirebaseAuthParse.tokens(TestJson.obj("""{ "idToken": "a", "refreshToken": "b", "expiresIn": "60", "localId": "u" }"""), "typed@example.com")!!.email)
		assertNull(FirebaseAuthParse.tokens(TestJson.obj("""{ "idToken": "a", "refreshToken": "b", "expiresIn": "60" }"""), "typed@example.com"))
	}

	@Test
	fun aRefreshAnswerIsSnakeCase() {
		val tokens = FirebaseAuthParse.refreshed(TestJson.obj("""{ "access_token": "x", "expires_in": "3600", "token_type": "Bearer", "refresh_token": "refresh-2", "id_token": "id-2", "user_id": "uid-1", "project_id": "123" }"""))!!
		assertEquals("id-2", tokens.idToken)
		assertEquals("refresh-2", tokens.refreshToken)
		assertEquals("uid-1", tokens.uid)
		assertNull(FirebaseAuthParse.refreshed(TestJson.obj("""{ "expires_in": "3600" }""")))
	}

	@Test
	fun aLookupSaysWhetherTheAddressIsVerified() {
		val account = FirebaseAuthParse.account(TestJson.obj("""{ "kind": "identitytoolkit#GetAccountInfoResponse", "users": [ { "localId": "uid-1", "email": "emeka@example.com", "emailVerified": true, "displayName": "emeka okafor", "photoUrl": "https://lh3.googleusercontent.com/a/x", "createdAt": "1731772800000", "lastLoginAt": "1731772900000" } ] }"""))!!
		assertTrue(account.emailVerified)
		assertEquals("emeka@example.com", account.email)
		assertEquals("emeka okafor", account.displayName)
		assertEquals(1731772800000.0, account.createdAtMs, 1e-3)
		val fresh = FirebaseAuthParse.account(TestJson.obj("""{ "users": [ { "localId": "uid-2", "email": "new@example.com", "emailVerified": false } ] }"""))!!
		assertFalse(fresh.emailVerified)
		assertEquals("", fresh.displayName)
		assertEquals(0.0, fresh.createdAtMs, 1e-9)
		assertNull(FirebaseAuthParse.account(TestJson.obj("""{ "users": [] }""")))
	}
}
