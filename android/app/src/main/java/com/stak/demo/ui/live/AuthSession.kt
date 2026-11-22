package com.stak.demo.ui.live

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.setValue
import androidx.core.content.edit
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * The live account's session on this phone (shared league, owner 2026-11-16; design 10.2): its uid, email, verified
 * flag, token expiry and its ID and refresh tokens. The app declares no EncryptedSharedPreferences dependency, so the
 * session lives in its own private SharedPreferences file, stak_auth.xml, which both backup rule files exclude
 * (res/xml/backup_rules.xml, data_extraction_rules.xml): it never leaves the phone and is gone with the app's data.
 * Session.signOut() clears it, and so does every persona or local sign-in. Nothing here logs a token.
 * The account a verification page waits on, and a Delete account call that left this phone, are kept in the same
 * file (lead rulings L2 and L3, 2026-11-16) and go with the session.
 * Mirrors ios Live/AuthSession.swift (UserDefaults stak.auth.* and the Keychain item com.stak.demo.auth).
 */
object AuthSession {
	private const val PREFS = "stak_auth"
	private const val KEY_UID = "auth_uid"
	private const val KEY_EMAIL = "auth_email"
	private const val KEY_VERIFIED = "auth_verified"
	/** When the ID token stops working, in milliseconds since 1970. */
	private const val KEY_EXP = "auth_exp"
	private const val KEY_ID_TOKEN = "auth_id_token"
	private const val KEY_REFRESH_TOKEN = "auth_refresh_token"
	/**
	 * The account the verification page waits on: "created" (Create account - onboarding goes on to 08 Permissions
	 * and Profile setup's Proceed signs it in) or "returning" (Sign in - verified, it is signed in at once). Kept with
	 * the session, so a verification page reopened after the app was closed (OnboardingDraft, P14) still knows it.
	 * Lead ruling L2 (2026-11-16): it is never held in memory - with [KEY_UID] and [KEY_VERIFIED] beside it, a
	 * verification page or a later onboarding step reopened after a relaunch still finishes as the live account - and
	 * it goes wherever the onboarding draft goes: every sign-in (Session.signIn, signInLive) and sign-out.
	 */
	private const val KEY_PENDING = "auth_pending"
	private const val PENDING_CREATED = "created"
	private const val PENDING_RETURNING = "returning"
	/**
	 * The uid whose Delete account call left this phone (lead ruling L3, 2026-11-16). Until the session ends, a token
	 * refresh that finds that account gone means the delete went through although its answer never arrived.
	 */
	private const val KEY_DELETE_SENT = "auth_delete_sent"
	/** A token with less than five minutes left is refreshed before a call (design 9.0). */
	private const val MARGIN_MS = 5L * 60 * 1000

	private var prefs: SharedPreferences? = null

	/** One refresh at a time: callers that wait behind it reuse its token. */
	private val refreshing = Mutex()

	/**
	 * Bumped when the refresh token stops working for good (an account deleted or disabled since, a revoked
	 * session): StakRoot takes the Log out path (design 10.3) - or, when [deletedOnServer] is true by then, finishes
	 * Delete account's wipe (lead ruling L3, 2026-11-16).
	 */
	var ended by mutableIntStateOf(0)
		private set

	/**
	 * The uid the server no longer has: DELETE /api/me said so, or a token refresh found it gone (USER_NOT_FOUND)
	 * after that call had left this phone. In memory only: until the phone is wiped every refresh finds it gone again.
	 */
	@Volatile
	private var goneUid: String? = null

	/**
	 * The account on this phone known to have NO verification link yet (finish brief 4, A3, 2026-11-21): its uid, from a
	 * first send that failed (LiveAuth.noteFirstSend) until a send for it goes through (a "Resend link" Firebase took),
	 * its address is verified, or the session is cleared ([clear]). In memory only and per uid, as the lead ruled it, so
	 * nothing of it is in the session file: the verification page reads it each time it opens (LiveAuth.noLinkYet), and
	 * another account's session never matches it (LiveAuthRules.noLinkYet). LiveAuth writes it through the rules.
	 */
	@Volatile
	internal var noLinkUid: String? = null

	/** Session.init, before the stores load. */
	fun init(context: Context) {
		if (prefs == null) prefs = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
	}

	/** The signed-in or pending live account's Firebase uid; null = no live session on this phone. */
	val uid: String? get() = prefs?.getString(KEY_UID, null)
	val email: String get() = prefs?.getString(KEY_EMAIL, null).orEmpty()
	val verified: Boolean get() = prefs?.getBoolean(KEY_VERIFIED, false) ?: false

	/** A sign-up waits on the verification page: Profile setup's Proceed signs it in once it is verified. */
	val pendingCreated: Boolean get() = prefs?.getString(KEY_PENDING, null) == PENDING_CREATED

	/** A sign-in waits on the verification page: verified, it is signed in at once. */
	val pendingReturning: Boolean get() = prefs?.getString(KEY_PENDING, null) == PENDING_RETURNING

	/** Keeps a sign-up's or sign-in's tokens. */
	internal fun save(tokens: AuthTokens, verified: Boolean) {
		prefs?.edit {
			putString(KEY_UID, tokens.uid)
			putString(KEY_EMAIL, tokens.email)
			putBoolean(KEY_VERIFIED, verified)
			putLong(KEY_EXP, System.currentTimeMillis() + (tokens.expiresIn * 1000).toLong())
			putString(KEY_ID_TOKEN, tokens.idToken)
			putString(KEY_REFRESH_TOKEN, tokens.refreshToken)
		}
	}

	/** The email link was opened. */
	fun markVerified() {
		prefs?.edit { putBoolean(KEY_VERIFIED, true) }
	}

	fun markPending(created: Boolean) {
		prefs?.edit { putString(KEY_PENDING, if (created) PENDING_CREATED else PENDING_RETURNING) }
	}

	fun clearPending() {
		prefs?.edit { remove(KEY_PENDING) }
	}

	/**
	 * Delete account is about to ask the server (LeagueApi.deleteAccount): this session's uid is noted until the
	 * session ends (lead ruling L3, 2026-11-16).
	 */
	fun markDeleteSent() {
		val current = uid ?: return
		prefs?.edit { putString(KEY_DELETE_SENT, current) }
	}

	/** A Delete account call left this phone for the account this session still holds. */
	val deleteSent: Boolean get() = uid.let { it != null && it == prefs?.getString(KEY_DELETE_SENT, null) }

	/**
	 * The server deleted this session's account (lead ruling L3, 2026-11-16): its answer said so, or it never arrived
	 * and a later token refresh found the account gone. True until the shell has finished the wipe (StakRoot on
	 * [ended]; Session.deleteAccount ends in [clear]).
	 */
	val deletedOnServer: Boolean get() = goneUid.let { it != null && it == uid }

	/**
	 * DELETE /api/me answered for `owner`'s account (LiveAuth.deleteServerAccount): it is gone, and the shell wipes
	 * the phone - wherever the user is by now, so a Profile page closed meanwhile cannot leave the account's state behind.
	 */
	fun accountDeleted(owner: String) {
		if (uid != owner) return
		goneUid = owner
		ended += 1
	}

	/** Forgets the session: Log out, Delete account, and every persona or local sign-in. */
	fun clear() {
		// What was kept beside the session goes with it: the pending account (L2) and the delete marker (L3) are keys of
		// this file, and the account found gone is forgotten here - as is the account with no verification link yet (A3).
		goneUid = null
		noLinkUid = null
		// `this` is the Editor: every key of this file.
		prefs?.edit { this.clear() }
	}

	/**
	 * An ID token good for five more minutes, refreshed through securetoken when needed (design 10.2); null when
	 * signed out or when the refresh failed. A refresh that failed for good bumps [ended]. A sign-out (or another
	 * account) while the refresh was out wins: its answer is dropped.
	 */
	suspend fun idToken(forceRefresh: Boolean = false): String? = (token(forceRefresh) as? AuthReply.Ok)?.value

	/**
	 * [idToken] with the reason when there is no token (finish brief 2, A6, 2026-11-16): the refresh's own failure -
	 * no answer, a dead session, or ACCOUNT_GONE when securetoken no longer knows the account, which is how a
	 * verification page learns that its pending sign-up was deleted (the backend's cleanup of accounts left unverified
	 * for 24 hours). With no session on the phone, or another one by the time the refresh answers, there is nothing of
	 * this caller's to refresh: [NO_SESSION]. What a failed refresh does to the session is unchanged.
	 */
	internal suspend fun token(forceRefresh: Boolean = false): AuthReply<String> {
		val owner = uid ?: return NO_SESSION
		val stored = prefs?.getString(KEY_ID_TOKEN, null) ?: return NO_SESSION
		if (!forceRefresh && fresh()) return AuthReply.Ok(stored)
		return refreshing.withLock {
			if (uid != owner) return@withLock NO_SESSION
			// Another caller refreshed while this one waited: its token serves.
			if (!forceRefresh && fresh()) return@withLock prefs?.getString(KEY_ID_TOKEN, null)?.let { AuthReply.Ok(it) } ?: NO_SESSION
			val refreshToken = prefs?.getString(KEY_REFRESH_TOKEN, null) ?: return@withLock NO_SESSION
			when (val reply = FirebaseAuthRest.refresh(refreshToken)) {
				is AuthReply.Ok -> {
					if (uid != owner) return@withLock NO_SESSION
					val next = reply.value
					prefs?.edit {
						putLong(KEY_EXP, System.currentTimeMillis() + (next.expiresIn * 1000).toLong())
						putString(KEY_ID_TOKEN, next.idToken)
						putString(KEY_REFRESH_TOKEN, next.refreshToken)
					}
					AuthReply.Ok(next.idToken)
				}
				is AuthReply.Failed -> {
					if (uid != owner) return@withLock NO_SESSION
					when (FirebaseAuthErrors.refreshEnd(reply.failure, deleteSent)) {
						// The account is gone and Delete account's call had left this phone: the delete went through although
						// its answer never arrived (lead ruling L3, 2026-11-16). Noted before the caller hears null, so Delete
						// account's own retry reports no failure (ProfileScreen) and StakRoot finishes the wipe.
						FirebaseAuthErrors.RefreshEnd.FINISH_DELETE -> {
							goneUid = owner
							ended += 1
						}
						FirebaseAuthErrors.RefreshEnd.LOG_OUT -> ended += 1
						FirebaseAuthErrors.RefreshEnd.KEEP -> Unit
					}
					reply
				}
			}
		}
	}

	/** No session on this phone, or no longer the caller's: no token, and no refresh to speak of. */
	private val NO_SESSION = AuthReply.Failed(AuthFailure.SESSION_OVER)

	private fun fresh(): Boolean = (prefs?.getLong(KEY_EXP, 0L) ?: 0L) - System.currentTimeMillis() > MARGIN_MS
}
