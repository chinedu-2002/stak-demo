package com.stak.demo.ui.live

import com.stak.demo.ui.Session
import com.stak.demo.ui.UserProfile
import com.stak.demo.ui.capitalizeWords
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

/**
 * The auth pages' live steps (shared league, owner 2026-11-16; design 10.3), used only when LiveConfig.available:
 * Create account makes a website account and sends its verification link, Sign in signs in to one, the verification
 * page asks whether the link was opened, Forgot password sends Firebase's reset email, and Delete account deletes the
 * server account first (decision O9). Without the config file every page keeps its demo behaviour. Each step is a
 * suspend function the page calls from its own scope; Create account's and Delete account's run in the league's, so a
 * page that closes does not cut them short (finish brief 2, A4, 2026-11-16). What each step decides is in
 * LiveAuthRules. Mirrors ios Live/LiveAuth.swift.
 */
internal object LiveAuth {
	/**
	 * The reserved demo pair (design 10.3): it opens the authored persona offline, the way every sign-in did before the
	 * live build - it is the pair the device walks type. Any other email and password sign in to the website's account
	 * system.
	 */
	fun isDemoPair(email: String, password: String): Boolean = email.trim().lowercase() == "nedu@stak.app" && password == "demo1234"

	/** How Create account's live sign-up ended. */
	sealed class SignUp {
		/** A new account - or this phone's own pending sign-up, picked up again with its address not verified yet (A5): the verification page. */
		object Verify : SignUp()
		/** This phone's own pending sign-up, picked up again with its address verified (A5): on as the verification page continues one - 01 Welcome (C5, 2026-11-21). */
		object Verified : SignUp()
		class Failed(val failure: AuthFailure) : SignUp()
	}

	/** One sign-up at a time: a second tap, from a page left and reopened, waits for the first one's answer and its session. */
	private val signingUp = Mutex()

	/**
	 * Create account: the website account, its session kept unverified, and the verification email (a send that fails
	 * is what Resend link is for - and the verification page opens saying so, [noteFirstSend]).
	 * It runs in the league's scope, the way deleteServerAccount does (finish brief 2, lead ruling A4, 2026-11-16): in the
	 * page's own scope a page left mid-call cancelled it, and the account then existed at Firebase with nothing of it
	 * on the phone. Now an account that was made keeps its session and its "created" mark whatever became of the page;
	 * only the page's navigation is skipped when it is gone (the caller stops waiting, and CREATE_ACCOUNT's wiring
	 * pushes only while it is on top). The one answer not kept is that of a phone that has moved on to another account
	 * meanwhile (LiveAuthRules.keepsSignUp).
	 * When the answer is EMAIL_EXISTS for this phone's own pending sign-up, the page picks that account up again instead
	 * of ending there (lead ruling A5; [resumePendingSignUp]).
	 */
	suspend fun signUp(email: String, password: String): SignUp = League.background {
		signingUp.withLock {
			val before = AuthSession.uid
			when (val reply = FirebaseAuthRest.signUp(email, password)) {
				is AuthReply.Ok -> {
					if (LiveAuthRules.keepsSignUp(Session.signedIn, before, AuthSession.uid)) {
						AuthSession.save(reply.value, verified = false)
						AuthSession.markPending(created = true)
						noteFirstSend(reply.value.uid, FirebaseAuthRest.sendVerification(reply.value.idToken))
						SignUp.Verify
					} else {
						// The phone is another account's by now: no page is left waiting on this one, and none may open on it.
						SignUp.Failed(AuthFailure.OTHER)
					}
				}
				is AuthReply.Failed ->
					if (LiveAuthRules.resumesPendingSignUp(reply.failure, AuthSession.pendingCreated, AuthSession.email, email)) {
						resumePendingSignUp(email, password)
					} else {
						SignUp.Failed(reply.failure)
					}
			}
		}
	}

	/**
	 * Create account answered EMAIL_EXISTS and the account that exists is this phone's own pending sign-up (finish
	 * brief 2, lead ruling A5, 2026-11-16) - after Back from the verification page or from 01 Welcome, or in a
	 * resumed flow. It used to end on "An account with this email already exists", and Sign in, the only way on,
	 * finished it as a RETURNING account with the quiz answers dropped. Now the typed address and password sign in:
	 * when that is the pending account (the same uid), its session is kept with the fresh tokens and its mark stays
	 * "created" - never "returning" - and it goes on as a new account does: to the verification page while the address
	 * is not verified, with no email sent by itself (the page's Resend link is there), or straight on, as that page
	 * continues a verified new account, when it is. A wrong password or another account leaves the line the sign-up
	 * answered with; no answer is the page's network line (LiveAuthRules.resumeRefusal).
	 */
	private suspend fun resumePendingSignUp(email: String, password: String): SignUp {
		val pending = AuthSession.uid
		val tokens = when (val reply = FirebaseAuthRest.signIn(email, password)) {
			is AuthReply.Failed -> return SignUp.Failed(LiveAuthRules.resumeRefusal(reply.failure, pending, null) ?: AuthFailure.EMAIL_EXISTS)
			is AuthReply.Ok -> reply.value
		}
		LiveAuthRules.resumeRefusal(null, pending, tokens.uid)?.let { return SignUp.Failed(it) }
		val lookup = FirebaseAuthRest.lookup(tokens.idToken)
		if (lookup is AuthReply.Failed && lookup.failure == AuthFailure.NETWORK) return SignUp.Failed(AuthFailure.NETWORK)
		// The phone moved on while the two calls were out (a sign-in, another session), or the pending sign-up is no
		// longer there (a social pill, a session forgotten): this account's are left alone.
		if (!LiveAuthRules.keepsSignUp(Session.signedIn, pending, AuthSession.uid) || !AuthSession.pendingCreated) return SignUp.Failed(AuthFailure.EMAIL_EXISTS)
		val account = (lookup as? AuthReply.Ok)?.value
		val verified = LiveAuthRules.resumedVerified(account?.emailVerified, AuthSession.verified)
		// The same account's fresh tokens; the pending mark is not touched, so it stays "created".
		AuthSession.save(tokens, verified = verified)
		// Not verified: the page opens again, and says whether a link went out (A3: that note is not one-shot).
		if (!verified) return SignUp.Verify
		// Verified: this account needs no link any more (A3).
		AuthSession.noLinkUid = LiveAuthRules.noLinkAfterSentOrVerified(AuthSession.noLinkUid, tokens.uid)
		// As "Verify email" leaves a new account it found verified (checkVerified): its own email and month joined.
		account?.let { adopt(it, returning = false) }
		return SignUp.Verified
	}

	/** How a live sign-in ended. */
	sealed class SignIn {
		/** Verified: Session.signInLive has run - Home Main. */
		object SignedIn : SignIn()
		/** Not verified yet: a new link went out - the verification page. */
		object Verify : SignIn()
		class Failed(val failure: AuthFailure) : SignIn()
	}

	/** Sign in with a website account (design 10.3): verified -> the live session; unverified -> a fresh link and the verification page, then Home Main. */
	suspend fun signIn(email: String, password: String): SignIn {
		val tokens = when (val reply = FirebaseAuthRest.signIn(email, password)) {
			is AuthReply.Failed -> return SignIn.Failed(reply.failure)
			is AuthReply.Ok -> reply.value
		}
		val account = when (val reply = FirebaseAuthRest.lookup(tokens.idToken)) {
			// A session that ended between the two calls is not this form's to explain (ACCOUNT_GONE as SESSION_OVER always
			// was: lead ruling L3 split USER_NOT_FOUND out of it, 2026-11-16).
			is AuthReply.Failed -> return SignIn.Failed(if (FirebaseAuthErrors.endsSession(reply.failure)) AuthFailure.OTHER else reply.failure)
			is AuthReply.Ok -> reply.value
		}
		AuthSession.save(tokens, verified = account.emailVerified)
		if (account.emailVerified) {
			// Verified: whatever its first send once did, this account needs no link now (A3).
			AuthSession.noLinkUid = LiveAuthRules.noLinkAfterSentOrVerified(AuthSession.noLinkUid, tokens.uid)
			adopt(account, returning = true)
			Session.signInLive(tokens.uid, created = false)
			return SignIn.SignedIn
		}
		AuthSession.markPending(created = false)
		noteFirstSend(tokens.uid, FirebaseAuthRest.sendVerification(tokens.idToken))
		return SignIn.Verify
	}

	/**
	 * The verification email that Create account or Sign in sends by itself did not go out (finish brief 3, lead
	 * ruling A7 (1), 2026-11-16): the failure, and the uid it was for. Both callers used to ignore the send's result,
	 * so the page they open said "We sent a verification link to {email}" and counted 30 seconds down to a Resend
	 * link with nothing on its way. The header's words are the owner's and stay; the page now takes this note once,
	 * as it opens, and arrives showing what a failed Resend leaves (LiveAuthRules.opening). In memory only, and not a
	 * navigation argument: it is true for one opening of one page. A send that goes out drops an older note.
	 */
	private var firstSendUid: String? = null
	private var firstSendFailed: AuthFailure? = null

	/** `failure` is the first send's, null when Firebase took it. */
	private fun noteFirstSend(uid: String, failure: AuthFailure?) {
		firstSendUid = uid.takeIf { failure != null }
		firstSendFailed = failure
		// Finish brief 4, A3 (2026-11-21): and whether this account has any link at all - kept until one goes out, the
		// address is verified or the session is cleared; read by every opening of the page, not taken once.
		AuthSession.noLinkUid = LiveAuthRules.noLinkAfterFirstSend(uid, failure)
	}

	/**
	 * The verification page, each time it opens: is no link known to have gone out for this session's account (finish
	 * brief 4, A3, 2026-11-21)? Then its subtitle says so, "Resend link" is ready at once, and a "not verified yet"
	 * answer points to it (LiveAuthRules.verificationSubtitle, opening, notVerifiedLine). Only read here.
	 */
	fun noLinkYet(): Boolean = LiveAuthRules.noLinkYet(AuthSession.noLinkUid, AuthSession.uid)

	/**
	 * The verification page asks as it opens: did this session's first send fail (A7 (1))? Only read here - the page
	 * drops the note with [firstSendTaken] once it is on screen, so composing never changes what the app holds.
	 */
	fun firstSendFailure(): AuthFailure? = LiveAuthRules.firstSendFailure(firstSendUid, firstSendFailed, AuthSession.uid)

	/** The verification page has opened with the note (or found none for its session): it is not shown twice. */
	fun firstSendTaken() {
		firstSendUid = null
		firstSendFailed = null
	}

	/**
	 * What "Verify email" found. Gone (finish brief 2, lead ruling A6, 2026-11-16): the account no longer exists - a
	 * sign-up left unverified for 24 hours is deleted by the backend's cleanup; its pending sign-up and session are
	 * forgotten by then, and the page goes back to the one that opened it. Failed carries why (finish brief 3, A7 (2)):
	 * the page's line for it is LiveAuthRules.verificationLine's.
	 */
	sealed class Check {
		object Verified : Check()
		object NotYet : Check()
		object Gone : Check()
		class Failed(val failure: AuthFailure) : Check()
	}

	/**
	 * Verify email: was the link in the email opened? When it was, the ID token is refreshed so the API sees
	 * email_verified (the old token still says false and would be refused, design 10.3); a returning account then signs
	 * in, and a new one goes on with onboarding (Profile setup's Proceed signs it in, Session.signIn).
	 * An account that no longer exists is Gone, not a failed call: the page used to answer "Couldn’t reach STAK. Check
	 * your connection." for it, which was not true (A6).
	 * The session the check started with is the only one it acts on (finish brief 3, lead ruling A5, 2026-11-16): after
	 * each wait - the lookup, the forced refresh - it marks verified and signs in only while the phone still holds that
	 * uid. It used to act on whatever session was there by then: a sign-up answering late, with a new and unverified
	 * account's session, could be marked verified or signed in on the strength of another account's lookup. A check
	 * whose session has gone answers a failure and touches nothing.
	 */
	suspend fun checkVerified(): Check {
		// No session on the phone: nothing to ask about (AuthSession.token said the same a step later).
		val owner = AuthSession.uid ?: return Check.Failed(AuthFailure.SESSION_OVER)
		val token = when (val reply = AuthSession.token()) {
			is AuthReply.Failed -> return if (LiveAuthRules.refreshSaysGone(reply.failure)) Check.Gone.also { forgetGone(owner) } else Check.Failed(reply.failure)
			is AuthReply.Ok -> reply.value
		}
		val account = when (val reply = FirebaseAuthRest.lookup(token)) {
			is AuthReply.Failed -> return if (accountGone(reply.failure, owner)) Check.Gone.also { forgetGone(owner) } else Check.Failed(reply.failure)
			is AuthReply.Ok -> reply.value
		}
		// The lookup was `owner`'s. A session that is another's by now is not marked, adopted or signed in by it (A5).
		if (!LiveAuthRules.stillTheCallsSession(owner, AuthSession.uid)) return Check.Failed(AuthFailure.SESSION_OVER)
		if (!account.emailVerified) return Check.NotYet
		AuthSession.markVerified()
		// A3: verified, so no longer the account with no link yet.
		AuthSession.noLinkUid = LiveAuthRules.noLinkAfterSentOrVerified(AuthSession.noLinkUid, owner)
		val returning = AuthSession.pendingReturning
		adopt(account, returning)
		AuthSession.idToken(forceRefresh = true)
		// And again after the refresh's wait (A5): only `owner`, still the phone's session, is signed in.
		if (!LiveAuthRules.stillTheCallsSession(owner, AuthSession.uid)) return Check.Failed(AuthFailure.SESSION_OVER)
		if (returning) {
			AuthSession.clearPending()
			Session.signInLive(owner, created = false)
		}
		return Check.Verified
	}

	/** What "Resend link" came to (finish brief 2, lead ruling A6, 2026-11-16). */
	sealed class Resend {
		/** Firebase took the send (a 2xx): only now does the page say "New link sent". */
		object Sent : Resend()
		/** The account no longer exists: its pending sign-up and session are forgotten, and the page goes back. */
		object Gone : Resend()
		/** Nothing was sent: the page says so (LiveAuthRules.verificationLine) and the link can be tapped again. */
		class Failed(val failure: AuthFailure) : Resend()
	}

	/**
	 * Resend link on the verification page. The page used to say "New link sent" whatever became of the send - also
	 * for an account the backend's cleanup had deleted, to which nothing can be sent (A6).
	 * A send that never got a token fails with the token refresh's own reason (no answer, or a session that is over),
	 * and the page words it by the one mapping (finish brief 3, A7 (2) and A8: LiveAuthRules.verificationLine). Like
	 * the check, it acts only on the session it started with (A5).
	 */
	suspend fun resendVerification(): Resend {
		// No session on the phone: nothing to send for (AuthSession.token said the same a step later).
		val owner = AuthSession.uid ?: return Resend.Failed(AuthFailure.SESSION_OVER)
		val token = when (val reply = AuthSession.token()) {
			is AuthReply.Failed -> return if (LiveAuthRules.refreshSaysGone(reply.failure)) Resend.Gone.also { forgetGone(owner) } else Resend.Failed(reply.failure)
			is AuthReply.Ok -> reply.value
		}
		val failure = FirebaseAuthRest.sendVerification(token)
		if (failure == null) {
			// Finish brief 4, A3: a link went out for `owner` - the page's subtitle says "We sent" from now on.
			AuthSession.noLinkUid = LiveAuthRules.noLinkAfterSentOrVerified(AuthSession.noLinkUid, owner)
			return Resend.Sent
		}
		return if (accountGone(failure, owner)) Resend.Gone.also { forgetGone(owner) } else Resend.Failed(failure)
	}

	/**
	 * A call of the verification page failed with `failure` (A6): does that say its account is gone? USER_NOT_FOUND
	 * does outright. A refused token is put to one forced refresh, and securetoken's own USER_NOT_FOUND says so too.
	 * No answer, a busy service or anything else says nothing about the account (LiveAuthRules.gone).
	 * The refresh is asked only of `owner`, the session the call started with (finish brief 3, A5): when the phone
	 * holds another by now, that one is not refreshed on this call's behalf and nothing is learned from it.
	 * (AuthSession.token keeps to the session it started with too, so what it answers here is `owner`'s.)
	 */
	private suspend fun accountGone(failure: AuthFailure, owner: String): Boolean = when (LiveAuthRules.gone(failure)) {
		LiveAuthRules.Gone.YES -> true
		LiveAuthRules.Gone.ASK_REFRESH ->
			LiveAuthRules.stillTheCallsSession(owner, AuthSession.uid) &&
				LiveAuthRules.refreshSaysGone((AuthSession.token(forceRefresh = true) as? AuthReply.Failed)?.failure)
		LiveAuthRules.Gone.NO -> false
	}

	/**
	 * The account a verification page waited on no longer exists (A6): its pending sign-up and its session are forgotten,
	 * so Create account, where the page goes back to, makes the account again as a first try does. Only while the phone
	 * still holds that account's session: one taken since is not this call's to drop (LiveAuthRules.stillTheCallsSession).
	 */
	private fun forgetGone(owner: String) {
		if (LiveAuthRules.stillTheCallsSession(owner, AuthSession.uid)) AuthSession.clear()
	}

	/**
	 * Forgot password, Check your email's Resend link and Edit profile's Reset password: Firebase's reset email. Only a
	 * network failure comes back, so the pages never say whether an address has an account (design 10.3).
	 */
	suspend fun sendPasswordReset(email: String): AuthFailure? =
		if (FirebaseAuthRest.sendPasswordReset(email) == AuthFailure.NETWORK) AuthFailure.NETWORK else null

	/** Profile setup's Proceed for an email sign-up whose address is verified: the uid it becomes, once. */
	fun takeVerifiedSignUp(): String? {
		if (!LiveConfig.available || !AuthSession.pendingCreated || !AuthSession.verified) return null
		val uid = AuthSession.uid ?: return null
		AuthSession.clearPending()
		return uid
	}

	/**
	 * No account is pending any more: a social pill (a local account, decision O10), a sign-in, a sign-out. The pending
	 * account is kept on the phone (AuthSession, lead ruling L2, 2026-11-16), so it goes wherever the onboarding draft
	 * goes.
	 */
	fun forget() {
		AuthSession.clearPending()
	}

	/**
	 * Delete account on a live account (decision O9, owner 2026-11-16): DELETE /api/me removes the league data, the
	 * website's profile doc and the Firebase account. Runs in the league's scope, so the page closing does not cut it
	 * short. Null = the account is gone on the server - this call deleted it, or an earlier one had and only its answer
	 * was lost (lead ruling L3, 2026-11-16: this call's token refresh found the account gone). StakRoot then wipes the
	 * phone (AuthSession.ended), wherever the user is by now. Otherwise the failure's HTTP status (0 = no answer):
	 * nothing is wiped and the account stays signed in (ProfileScreen says so).
	 * A Log out tapped while the call was out leaves the shell no session to wipe: the state Log out kept for that
	 * account goes here instead (Session.forgetDeletedLiveAccount; review, 2026-11-16).
	 */
	suspend fun deleteServerAccount(): Int? = League.background {
		val owner = AuthSession.uid
		when (val reply = LeagueApi.deleteAccount()) {
			is LeagueApi.Reply.Ok -> {
				if (owner != null) {
					AuthSession.accountDeleted(owner)
					if (AuthSession.uid != owner) Session.forgetDeletedLiveAccount(owner)
				}
				null
			}
			is LeagueApi.Reply.Failed -> if (AuthSession.deletedOnServer) null else reply.status
		}
	}

	/**
	 * The website account's own name, email and month joined, so a returning account never shows the persona's. A
	 * returning account the website knows by no name reads "STAK User", the website's own fallback (design 7), rather
	 * than the persona's "Hamza".
	 */
	private fun adopt(account: AuthAccount, returning: Boolean) {
		if (account.displayName.isNotBlank()) {
			UserProfile.displayName = account.displayName.trim().capitalizeWords()
		} else if (returning) {
			UserProfile.displayName = League.UNNAMED
		}
		if (account.email.isNotBlank()) UserProfile.email = account.email
		League.joinedMonth(account.createdAtMs)?.let { UserProfile.joined = it }
	}
}
