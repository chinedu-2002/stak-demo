package com.stak.demo.ui.live

import android.content.Context
import android.content.ContextWrapper
import android.content.SharedPreferences
import kotlinx.coroutines.runBlocking
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test

/**
 * The live session's file as the app writes it and reads it back (lead rulings L2 and L3, 2026-11-16). The account a
 * verification page waits on must be in the file, never in memory: a flow closed on that page and reopened
 * (OnboardingDraft, P14) is a new process that has only the file, and a verified email sign-up must still finish as
 * the live account. The mark a Delete account call leaves belongs to its session and goes with it. The file here is an
 * in-memory stand-in (android's own is a stub on the JVM); no account is made and nothing is sent.
 */
class AuthSessionTest {
	private fun tokens(uid: String, expiresIn: Double = 3600.0) = AuthTokens("id-$uid", "refresh-$uid", expiresIn, uid, "$uid@example.com")

	@Before
	fun start() {
		AuthSession.init(context)
		AuthSession.clear()
	}

	@After
	fun end() {
		AuthSession.clear()
		LiveHttp.transport = network
	}

	@Test
	fun aPendingSignUpIsWrittenToTheSessionFile() {
		// Create account: the session, unverified, and the mark that it was created here.
		AuthSession.save(tokens("uid-1"), verified = false)
		AuthSession.markPending(created = true)
		assertEquals("uid-1", file.values["auth_uid"])
		assertEquals("created", file.values["auth_pending"])
		assertEquals(false, file.values["auth_verified"])
		assertTrue(AuthSession.pendingCreated)
		assertFalse(AuthSession.pendingReturning)
		assertFalse(AuthSession.verified)
		// The link was opened: Profile setup's Proceed may sign it in as the live account.
		AuthSession.markVerified()
		assertEquals(true, file.values["auth_verified"])
		assertTrue(AuthSession.pendingCreated && AuthSession.verified)
	}

	@Test
	fun aRelaunchReadsThePendingSignUpBackFromTheFile() {
		// The file as an earlier run left it, closed after the link was opened: this process wrote none of it.
		file.values["auth_uid"] = "uid-1"
		file.values["auth_email"] = "uid-1@example.com"
		file.values["auth_verified"] = true
		file.values["auth_pending"] = "created"
		assertEquals("uid-1", AuthSession.uid)
		assertEquals("uid-1@example.com", AuthSession.email)
		assertTrue(AuthSession.verified)
		assertTrue(AuthSession.pendingCreated)
		assertFalse(AuthSession.pendingReturning)
	}

	@Test
	fun aSignInWaitingOnTheLinkIsReturningNotCreated() {
		AuthSession.save(tokens("uid-2"), verified = false)
		AuthSession.markPending(created = false)
		assertEquals("returning", file.values["auth_pending"])
		assertTrue(AuthSession.pendingReturning)
		assertFalse(AuthSession.pendingCreated)
	}

	@Test
	fun forgettingThePendingAccountKeepsTheSession() {
		AuthSession.save(tokens("uid-1"), verified = false)
		AuthSession.markPending(created = true)
		// LiveAuth.forget: a social pill, a sign-in.
		AuthSession.clearPending()
		assertFalse(AuthSession.pendingCreated)
		assertFalse(AuthSession.pendingReturning)
		assertFalse(file.values.containsKey("auth_pending"))
		assertEquals("uid-1", AuthSession.uid)
	}

	@Test
	fun signOutTakesThePendingAccountAndTheDeleteMarkWithIt() {
		AuthSession.save(tokens("uid-1"), verified = true)
		AuthSession.markPending(created = true)
		AuthSession.markDeleteSent()
		AuthSession.clear()
		assertNull(AuthSession.uid)
		assertFalse(AuthSession.verified)
		assertFalse(AuthSession.pendingCreated)
		assertFalse(AuthSession.deleteSent)
		assertTrue(file.values.isEmpty())
	}

	@Test
	fun aDeleteMarkBelongsToTheSessionThatSentIt() {
		// No session: nothing to mark.
		AuthSession.markDeleteSent()
		assertFalse(AuthSession.deleteSent)
		AuthSession.save(tokens("uid-1"), verified = true)
		assertFalse(AuthSession.deleteSent)
		AuthSession.markDeleteSent()
		assertTrue(AuthSession.deleteSent)
		assertEquals("uid-1", file.values["auth_delete_sent"])
		// Another account's session on this phone is not the one that asked.
		AuthSession.save(tokens("uid-2"), verified = true)
		assertFalse(AuthSession.deleteSent)
	}

	@Test
	fun theServersAnswerMarksTheAccountGoneUntilThePhoneIsWiped() {
		AuthSession.save(tokens("uid-1"), verified = true)
		assertFalse(AuthSession.deletedOnServer)
		val before = AuthSession.ended
		// An answer for an account this session does not hold changes nothing.
		AuthSession.accountDeleted("uid-9")
		assertFalse(AuthSession.deletedOnServer)
		assertEquals(before, AuthSession.ended)
		// DELETE /api/me answered for this session's account: the shell is told (ended) and finds it gone.
		AuthSession.accountDeleted("uid-1")
		assertTrue(AuthSession.deletedOnServer)
		assertEquals(before + 1, AuthSession.ended)
		// Session.deleteAccount ends in clear(): the wipe is done.
		AuthSession.clear()
		assertFalse(AuthSession.deletedOnServer)
	}

	@Test
	fun aRefreshWithNoAnswerKeepsTheSession() {
		// A token past its time, and a network that does not answer.
		AuthSession.save(tokens("uid-1", expiresIn = 0.0), verified = true)
		AuthSession.markDeleteSent()
		var calls = 0
		LiveHttp.transport = { _, _, _, _ ->
			calls += 1
			LiveHttp.Answer(0, null)
		}
		val before = AuthSession.ended
		assertNull(runBlocking { AuthSession.idToken() })
		assertEquals(1, calls)
		// Offline proves nothing about the account: no end, no wipe, the session stands for the next call.
		assertEquals(before, AuthSession.ended)
		assertFalse(AuthSession.deletedOnServer)
		assertEquals("uid-1", AuthSession.uid)
		assertTrue(AuthSession.deleteSent)
	}

	@Test
	fun aTokenWithTimeLeftIsServedWithoutACall() {
		AuthSession.save(tokens("uid-1"), verified = true)
		LiveHttp.transport = { _, _, _, _ -> throw AssertionError("no call is expected") }
		assertEquals("id-uid-1", runBlocking { AuthSession.idToken() })
	}

	@Test
	fun aTokenComesWithTheReasonWhenThereIsNone() {
		// Finish brief 2, A6 (2026-11-16): the verification page reads the refresh's own failure, to tell an account
		// that no longer exists from a call that got no answer.
		// No session on the phone: nothing to refresh, and no call.
		LiveHttp.transport = { _, _, _, _ -> throw AssertionError("no call is expected") }
		val none = runBlocking { AuthSession.token() }
		assertEquals(AuthFailure.SESSION_OVER, (none as AuthReply.Failed).failure)
		assertFalse(LiveAuthRules.refreshSaysGone(none.failure))
		// A token with time left: served as it is.
		AuthSession.save(tokens("uid-1"), verified = false)
		assertEquals("id-uid-1", (runBlocking { AuthSession.token() } as AuthReply.Ok).value)
		// Past its time, and a network that does not answer: the reason is the network - not a gone account - and the
		// pending sign-up stands for the next try.
		AuthSession.save(tokens("uid-1", expiresIn = 0.0), verified = false)
		AuthSession.markPending(created = true)
		LiveHttp.transport = { _, _, _, _ -> LiveHttp.Answer(0, null) }
		val offline = runBlocking { AuthSession.token() }
		assertEquals(AuthFailure.NETWORK, (offline as AuthReply.Failed).failure)
		assertFalse(LiveAuthRules.refreshSaysGone(offline.failure))
		assertNull(runBlocking { AuthSession.idToken() })
		assertEquals("uid-1", AuthSession.uid)
		assertTrue(AuthSession.pendingCreated)
	}

	@Test
	fun aForcedRefreshAsksEvenWhileTheTokenHasTimeLeft() {
		// The verification page puts a refused token to one forced refresh (A6); a stale verified claim gets one too (A8).
		AuthSession.save(tokens("uid-1"), verified = true)
		var calls = 0
		LiveHttp.transport = { _, _, _, _ ->
			calls += 1
			LiveHttp.Answer(0, null)
		}
		assertEquals(AuthFailure.NETWORK, (runBlocking { AuthSession.token(forceRefresh = true) } as AuthReply.Failed).failure)
		assertEquals(1, calls)
		// The token it had is still the session's: without the force it is served again, with no call.
		assertEquals("id-uid-1", runBlocking { AuthSession.idToken() })
		assertEquals(1, calls)
	}

	@Test
	fun theVerificationPagesCallsFailWithTheirReasonAndLeaveTheSessionAsItIs() {
		// Finish brief 3 (2026-11-16), A7 (2) and A8: "Verify email" and "Resend link" hand back WHY they failed, so the
		// page can tell no answer from a refusal; A5: they act on the session they started with, and with none they
		// stop before any call. (Here because these two calls read the same session file as the tests above.)
		LiveHttp.transport = { _, _, _, _ -> throw AssertionError("no call is expected") }
		assertEquals(AuthFailure.SESSION_OVER, (runBlocking { LiveAuth.checkVerified() } as LiveAuth.Check.Failed).failure)
		assertEquals(AuthFailure.SESSION_OVER, (runBlocking { LiveAuth.resendVerification() } as LiveAuth.Resend.Failed).failure)
		assertEquals("Something went wrong. Try again.", LiveAuthRules.verificationLine(AuthFailure.SESSION_OVER))
		// A pending sign-up, its token good, and a network that does not answer: the reason is the network, each call
		// asks once, and the session and its "created" mark stand - nothing is marked verified and nothing is forgotten.
		AuthSession.save(tokens("uid-1"), verified = false)
		AuthSession.markPending(created = true)
		var calls = 0
		LiveHttp.transport = { _, _, _, _ ->
			calls += 1
			LiveHttp.Answer(0, null)
		}
		assertEquals(AuthFailure.NETWORK, (runBlocking { LiveAuth.checkVerified() } as LiveAuth.Check.Failed).failure)
		assertEquals(1, calls)
		assertEquals(AuthFailure.NETWORK, (runBlocking { LiveAuth.resendVerification() } as LiveAuth.Resend.Failed).failure)
		assertEquals(2, calls)
		assertEquals("Couldn’t reach STAK. Check your connection.", LiveAuthRules.verificationLine(AuthFailure.NETWORK))
		assertEquals("uid-1", AuthSession.uid)
		assertTrue(AuthSession.pendingCreated)
		assertFalse(AuthSession.verified)
		// A failed "Resend link" is not a first send: it leaves no note for the page to open with.
		assertNull(LiveAuth.firstSendFailure())
	}

	@Test
	fun aFailedCheckLeavesASessionThatReplacedItsOwnAlone() {
		// While "Verify email" waits on its lookup, another session takes the phone (a sign-up that answered late), and
		// the lookup then gets no answer: the session that is there now is neither marked nor forgotten. Only this
		// failing path can run here - no answer body can be read on the JVM (org.json is a stub), so the guard on the
		// answered path (finish brief 3, A5) is held by LiveAuthRulesTest's stillTheCallsSession vectors.
		AuthSession.save(tokens("uid-1"), verified = false)
		AuthSession.markPending(created = true)
		LiveHttp.transport = { _, _, _, _ ->
			AuthSession.save(tokens("uid-2"), verified = false)
			LiveHttp.Answer(0, null)
		}
		assertTrue(runBlocking { LiveAuth.checkVerified() } is LiveAuth.Check.Failed)
		assertEquals("uid-2", AuthSession.uid)
		assertFalse(AuthSession.verified)
		assertEquals("id-uid-2", runBlocking { AuthSession.idToken() })
	}

	@Test
	fun theNoLinkNoteBelongsToItsSessionAndGoesWithIt() {
		// Finish brief 4, A3 (2026-11-21): a first send that failed leaves its account "no link yet" - in memory, per uid,
		// and not one-shot - until a send for it goes through, its address is verified, or the session is cleared. A
		// first send cannot be run here (no answer body can be read on the JVM), so the note is put as noteFirstSend
		// puts it, through the rule.
		AuthSession.save(tokens("uid-1"), verified = false)
		AuthSession.markPending(created = true)
		AuthSession.noLinkUid = LiveAuthRules.noLinkAfterFirstSend("uid-1", AuthFailure.NETWORK)
		assertTrue(LiveAuth.noLinkYet())
		// Read again and again, as every opening of the page reads it: still true.
		assertTrue(LiveAuth.noLinkYet())
		// Nothing of it is written to the session file: only the session's own keys are there.
		assertEquals(setOf("auth_uid", "auth_email", "auth_verified", "auth_exp", "auth_id_token", "auth_refresh_token", "auth_pending"), file.values.keys)
		// A Resend and a check that get no answer send nothing and verify nothing: the account still has no link.
		LiveHttp.transport = { _, _, _, _ -> LiveHttp.Answer(0, null) }
		assertTrue(runBlocking { LiveAuth.resendVerification() } is LiveAuth.Resend.Failed)
		assertTrue(runBlocking { LiveAuth.checkVerified() } is LiveAuth.Check.Failed)
		assertTrue(LiveAuth.noLinkYet())
		// Another account's session never reads it - and the first account's, back on the phone, still does.
		AuthSession.save(tokens("uid-2"), verified = false)
		assertFalse(LiveAuth.noLinkYet())
		AuthSession.save(tokens("uid-1"), verified = false)
		assertTrue(LiveAuth.noLinkYet())
		// The session cleared - Log out, a persona or local sign-in, an account found gone: the note goes with it.
		AuthSession.clear()
		assertNull(AuthSession.noLinkUid)
		assertFalse(LiveAuth.noLinkYet())
		AuthSession.save(tokens("uid-1"), verified = false)
		assertFalse(LiveAuth.noLinkYet())
	}

	private companion object {
		/** The session file: AuthSession keeps the first one it is given, so every test shares this one. */
		val file = FakePrefs()
		val context: Context = FakeContext(file)
		/** The phone's real transport, put back after each test. */
		val network = LiveHttp.transport
	}
}

/** A context that hands out one preferences file: all AuthSession.init asks of it. */
private class FakeContext(private val prefs: SharedPreferences) : ContextWrapper(null) {
	override fun getApplicationContext(): Context = this

	override fun getSharedPreferences(name: String?, mode: Int): SharedPreferences = prefs
}

/** An in-memory SharedPreferences: `values` is what the file holds once an edit is applied. */
private class FakePrefs : SharedPreferences {
	val values = LinkedHashMap<String, Any?>()

	override fun getAll(): MutableMap<String, *> = LinkedHashMap(values)

	override fun getString(key: String?, defValue: String?): String? = values[key] as? String ?: defValue

	@Suppress("UNCHECKED_CAST")
	override fun getStringSet(key: String?, defValues: MutableSet<String>?): MutableSet<String>? = values[key] as? MutableSet<String> ?: defValues

	override fun getInt(key: String?, defValue: Int): Int = values[key] as? Int ?: defValue

	override fun getLong(key: String?, defValue: Long): Long = values[key] as? Long ?: defValue

	override fun getFloat(key: String?, defValue: Float): Float = values[key] as? Float ?: defValue

	override fun getBoolean(key: String?, defValue: Boolean): Boolean = values[key] as? Boolean ?: defValue

	override fun contains(key: String?): Boolean = values.containsKey(key)

	override fun edit(): SharedPreferences.Editor = Edit()

	override fun registerOnSharedPreferenceChangeListener(listener: SharedPreferences.OnSharedPreferenceChangeListener?) = Unit

	override fun unregisterOnSharedPreferenceChangeListener(listener: SharedPreferences.OnSharedPreferenceChangeListener?) = Unit

	/** One edit: a clear first, then the removals, then the puts - the order the platform applies them in. */
	private inner class Edit : SharedPreferences.Editor {
		private val puts = LinkedHashMap<String, Any?>()
		private val removals = LinkedHashSet<String>()
		private var clearAll = false

		private fun put(key: String?, value: Any?): SharedPreferences.Editor {
			if (key != null) puts[key] = value
			return this
		}

		override fun putString(key: String?, value: String?): SharedPreferences.Editor = put(key, value)

		override fun putStringSet(key: String?, values: MutableSet<String>?): SharedPreferences.Editor = put(key, values)

		override fun putInt(key: String?, value: Int): SharedPreferences.Editor = put(key, value)

		override fun putLong(key: String?, value: Long): SharedPreferences.Editor = put(key, value)

		override fun putFloat(key: String?, value: Float): SharedPreferences.Editor = put(key, value)

		override fun putBoolean(key: String?, value: Boolean): SharedPreferences.Editor = put(key, value)

		override fun remove(key: String?): SharedPreferences.Editor {
			if (key != null) removals += key
			return this
		}

		override fun clear(): SharedPreferences.Editor {
			clearAll = true
			return this
		}

		override fun commit(): Boolean {
			apply()
			return true
		}

		override fun apply() {
			if (clearAll) values.clear()
			removals.forEach { values.remove(it) }
			for ((key, value) in puts) {
				if (value == null) values.remove(key) else values[key] = value
			}
		}
	}
}
