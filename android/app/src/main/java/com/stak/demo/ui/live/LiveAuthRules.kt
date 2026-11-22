package com.stak.demo.ui.live

/**
 * What the live auth pages decide (finish brief 2, 2026-11-16: the lead's rulings A4 to A7 and A10; finish brief 3,
 * same day: A5, A7 and A8, marked "brief 3" below; finish brief 4, 2026-11-21: A3, marked "brief 4"), kept free of
 * Android classes so the JVM unit tests check each one:
 * LiveAuth, Session and the pages only act on the answers. All of it is reached with the live config file alone;
 * without it no page asks. Mirrors ios Live/LiveAuth.swift.
 */
internal object LiveAuthRules {
	// ---- A4: Create account's answer, after the page that asked may have gone ---------------------------------------

	/**
	 * Create account's answer arrived: is the account it made this phone's to keep? An account made at Firebase keeps
	 * its session and its "created" mark even when the page that asked is gone - only the navigation is skipped then
	 * (lead ruling A4). The one answer that is dropped is the one a phone that has moved on would be damaged by: it
	 * signed in to an account meanwhile, or took another live session (a sign-in waiting on its own link), and that
	 * account's tokens are not this answer's to overwrite - as every late answer here gives way to the account the
	 * phone holds by then (AuthSession.token, AuthSession.accountDeleted). `uidAtStart` is the session the phone held
	 * when the request left, null for none.
	 * A signed-out phone that holds NO session by then has no other account to protect, whatever it held when the
	 * request left (review, 2026-11-16): the pending sign-up it left with was forgotten meanwhile - the verification
	 * page, on its way out, learned that it was deleted (A6, LiveAuth.forgetGone), or a sign-in and a sign-out came
	 * between. Dropping the answer there left the new account at Firebase with nothing of it on the phone - what A4
	 * rules out - and "An account with this email already exists" as the form's next answer.
	 */
	fun keepsSignUp(signedIn: Boolean, uidAtStart: String?, uidNow: String?): Boolean = !signedIn && (uidNow == null || uidNow == uidAtStart)

	// ---- A5: Create account answers EMAIL_EXISTS for this phone's own, still pending sign-up ------------------------

	/** Two typed addresses name one account: trimmed, whatever the case. An empty one names none. */
	fun sameAddress(first: String, second: String): Boolean {
		val one = first.trim()
		return one.isNotEmpty() && one.equals(second.trim(), ignoreCase = true)
	}

	/**
	 * Create account answered `failure`: is the account that already exists this phone's own sign-up, still waiting
	 * (lead ruling A5)? Yes when the answer is EMAIL_EXISTS and the phone holds a pending sign-up marked "created" for
	 * the typed address - after Back from the verification page or from 08 Permissions, or in a resumed flow. Then the
	 * page signs in to it and goes on, instead of ending on "An account with this email already exists" with Sign in as
	 * the only way out - which finished it as a returning account, the quiz answers dropped.
	 */
	fun resumesPendingSignUp(failure: AuthFailure, pendingCreated: Boolean, pendingEmail: String, typedEmail: String): Boolean =
		failure == AuthFailure.EMAIL_EXISTS && pendingCreated && sameAddress(pendingEmail, typedEmail)

	/**
	 * The sign-in that picks the pending sign-up up again (A5), `signIn` its failure or null: null back = it is that
	 * account, go on. A wrong password, an account that is not the pending one (another uid), or any other refusal
	 * leaves Create account's own answer standing - "An account with this email already exists" under the email field,
	 * as before; no answer at all is the page's network line.
	 */
	fun resumeRefusal(signIn: AuthFailure?, pendingUid: String?, signedInUid: String?): AuthFailure? = when {
		signIn == AuthFailure.NETWORK -> AuthFailure.NETWORK
		signIn != null -> AuthFailure.EMAIL_EXISTS
		pendingUid.isNullOrEmpty() || signedInUid != pendingUid -> AuthFailure.EMAIL_EXISTS
		else -> null
	}

	/**
	 * Is the picked-up account's address verified (A5)? What accounts:lookup just said; when its answer could not be
	 * read, what the phone knew already. Verified goes straight on as the verification page continues a verified new
	 * account; not verified opens that page, with no email sent by itself - its own "Verify email" asks again there.
	 */
	fun resumedVerified(lookedUp: Boolean?, sessionVerified: Boolean): Boolean = lookedUp ?: sessionVerified

	// ---- A6: the verification page learns that its account no longer exists -----------------------------------------

	/** How a failed call on the verification page bears on whether its account still exists (lead ruling A6). */
	enum class Gone {
		/** USER_NOT_FOUND: the account is gone. */
		YES,
		/** The token was refused: one forced refresh says whether its account is gone ([refreshSaysGone]). */
		ASK_REFRESH,
		/** The network, a busy service, anything else: nothing is learned about the account. */
		NO,
	}

	/**
	 * A pending sign-up older than 24 hours is deleted by the backend's cleanup; "Verify email", the automatic re-check
	 * and "Resend link" each learn of it from the failure of their own call (A6).
	 */
	fun gone(failure: AuthFailure): Gone = when (failure) {
		AuthFailure.ACCOUNT_GONE -> Gone.YES
		AuthFailure.SESSION_OVER -> Gone.ASK_REFRESH
		else -> Gone.NO
	}

	/** A token refresh's failure, or null when it went through: only USER_NOT_FOUND says the account is gone (A6). */
	fun refreshSaysGone(failure: AuthFailure?): Boolean = failure == AuthFailure.ACCOUNT_GONE

	// ---- brief 3, A5: the verification page's answer, after the phone may have moved on to another session ----------

	/**
	 * "Verify email", the automatic re-check and "Resend link" each wait on the network more than once, and each used
	 * to act, after the wait, on whatever session the phone held by then (finish brief 3, lead ruling A5, 2026-11-16).
	 * `uidAtStart` is the session the call started with: only while the phone still holds it may the call mark it
	 * verified, sign it in, forget it as gone, or put it to a token refresh. A session that is another's by then - a
	 * late sign-up's, or a sign-in's - is left exactly as it is, and the page hears a failure
	 * ([verificationLine]'s "Something went wrong. Try again."). A call that started with no session has none to act on.
	 */
	fun stillTheCallsSession(uidAtStart: String?, uidNow: String?): Boolean = uidAtStart != null && uidAtStart == uidNow

	// ---- brief 3, A7 and A8: what the verification page says when a call of its own failed --------------------------

	/**
	 * The verification page's inline line for a call that failed - "Verify email", the automatic re-check, "Resend
	 * link" and the first send alike (finish brief 3, lead ruling A7 (2), 2026-11-16; one mapping, no new words):
	 * - no answer at all: the page's connection line, "Couldn’t reach STAK. Check your connection.";
	 * - Firebase says the attempts came too fast: its own auth line, "Too many attempts. Try again later.";
	 * - anything else - another refusal, an answer that cannot be read, a refresh token that stopped working, a page
	 *   with no session: the auth pages' "Something went wrong. Try again.".
	 * The page used to say "Couldn’t reach STAK. Check your connection." for every failure that was not a deleted
	 * account, also when Firebase did answer - an untrue statement. A "Resend link" that never got a token follows
	 * the same mapping from the token refresh's own failure (A8). An account that no longer exists never reaches this:
	 * the page goes back instead (A6).
	 */
	fun verificationLine(failure: AuthFailure): String = when (failure) {
		AuthFailure.NETWORK -> AuthFailure.NETWORK.message
		AuthFailure.TOO_MANY_ATTEMPTS -> AuthFailure.TOO_MANY_ATTEMPTS.message
		else -> AuthFailure.OTHER.message
	}

	/**
	 * Did the verification email that Create account or Sign in sent by itself fail for THIS session (finish brief
	 * 3, lead ruling A7 (1), 2026-11-16)? LiveAuth notes such a failure with the uid it was for; the page that opens
	 * for that session takes it once. A note left by another session - a sign-up whose page never opened - says
	 * nothing about this one.
	 */
	fun firstSendFailure(noteUid: String?, noteFailure: AuthFailure?, sessionUid: String?): AuthFailure? =
		noteFailure.takeIf { noteUid != null && noteUid == sessionUid }

	/** How the verification page opens: its inline line (null = none) and the seconds before "Resend link" can be tapped. */
	class Opening(val notice: String?, val resendWait: Int)

	/**
	 * The header says "We sent a verification link to {email}" - the owner's words, kept (A7 (1)). When that first
	 * send failed it is not true, so the page arrives with what a failed "Resend link" leaves behind: the inline line
	 * in its slot, in [verificationLine]'s words, and the link ready to tap instead of counting down. When the send
	 * went out the page opens as it always did: no line, the full countdown.
	 * Since finish brief 4 (A3, 2026-11-21) the subtitle says itself what happened ([verificationSubtitle]), and the
	 * link is ready at 0 s whenever no link is known to have gone out for this account ([noLinkYet]) - on every opening,
	 * the A5 pick-up's included - while the inline line stays the one-shot arrival line it was (`firstSendFailure`).
	 */
	fun opening(firstSendFailure: AuthFailure?, noLinkYet: Boolean, resendSeconds: Int): Opening = Opening(
		notice = firstSendFailure?.let { verificationLine(it) },
		resendWait = if (firstSendFailure != null || noLinkYet) 0 else resendSeconds,
	)

	// ---- brief 4, A3: whether a verification link is known to have gone out, and what the page says -----------------

	/**
	 * Is THIS session's account the one with no verification link yet (finish brief 4, A3, 2026-11-21; the owner's
	 * "pick something good that other companies do": the subtitle says what happened, the error line says why, Resend
	 * fixes it)? The phone keeps, per uid and in memory (AuthSession.noLinkUid), the account whose first send failed,
	 * until a send for it goes through, its address is verified, or the session is cleared. Not one-shot, unlike the
	 * arrival line: a page opened again - the A5 pick-up, say - tells the same truth. Another account's session never
	 * reads it, and no session reads nothing.
	 */
	fun noLinkYet(noteUid: String?, sessionUid: String?): Boolean = noteUid != null && noteUid == sessionUid

	/**
	 * The account with no link yet after the first send for `uid` - the one Create account or Sign in makes by itself;
	 * `failure` null = it went out (A3). A failed one marks `uid`; one that went out leaves no account marked, as a sent
	 * first send drops the older arrival note too (LiveAuth.noteFirstSend).
	 */
	fun noLinkAfterFirstSend(uid: String, failure: AuthFailure?): String? = uid.takeIf { failure != null }

	/**
	 * The account with no link yet once a link went out for `uid` - a "Resend link" Firebase took - or its address was
	 * found verified (A3): `uid` is no longer it. A note for another account stays as it is, and so does this account's
	 * after a Resend that failed: that call never comes here.
	 */
	fun noLinkAfterSentOrVerified(noteUid: String?, uid: String?): String? = noteUid.takeUnless { it != null && it == uid }

	/** The line under "Check your email" (A3): what happened - no link went out yet, or the link that did. */
	fun verificationSubtitle(email: String, noLinkYet: Boolean): String =
		if (noLinkYet) "We couldn’t send a verification link to ${email.trim()} yet. Tap Resend link to try again."
		else "We sent a verification link to ${email.trim()}. Open it to verify your address."

	/** "Verify email" found the address not verified yet (A3): with no link out yet, the way to one comes first. */
	fun notVerifiedLine(noLinkYet: Boolean): String =
		if (noLinkYet) "Not verified yet. Tap Resend link, then open the link in your email."
		else "Not verified yet. Open the link in your email."

	// ---- A7: Edit profile's Reset password ----------------------------------------------------------------------------

	/**
	 * The address Edit profile's Reset password is for (lead ruling A7): a live account's sign-in address - the one
	 * Firebase's reset goes to, and the one Check your email then names. Never the profile's EMAIL field for it: the
	 * user can retype that on the phone alone, and the page would say a link was sent where none arrives, or send one
	 * to a stranger's account. The persona and a local account send nothing and keep showing the field's address.
	 */
	fun resetAddress(live: Boolean, sessionEmail: String, profileEmail: String): String = if (live) sessionEmail.trim() else profileEmail

	// ---- A10: Delete account and the note of the last live account ----------------------------------------------------

	/**
	 * Delete account: does the note of the last live account on this phone (Session's live.uid) go with it (lead ruling
	 * A10)? Yes for every account but the persona: the "new." state the note speaks for is the deleted account's own
	 * and is wiped with it, so the note would name an account that no longer exists (a local account has none to drop).
	 * The persona's delete wipes only its own bucket: a live account logged out earlier keeps its state for the day it
	 * signs back in, and the note of whose state that is stays with it.
	 */
	fun deleteForgetsLiveUid(demoAccount: Boolean): Boolean = !demoAccount
}
