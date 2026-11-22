package com.stak.demo.ui.live

/**
 * Firebase Auth REST's answers read as the app uses them (design 9.14), kept free of Android classes so the JVM unit
 * tests check them: the error mapping and the token and account fields. FirebaseAuthRest makes the calls.
 * Mirrors ios Live/FirebaseAuthRest.swift (Failure, mapped, tokens).
 */

/** A signed-in account's tokens; `expiresIn` in seconds. */
internal class AuthTokens(val idToken: String, val refreshToken: String, val expiresIn: Double, val uid: String, val email: String)

/** What accounts:lookup says about the account. */
internal class AuthAccount(
	val email: String,
	val emailVerified: Boolean,
	val displayName: String,
	val photoUrl: String,
	/** Milliseconds since 1970 (Firebase's createdAt); 0 when it is not given. */
	val createdAtMs: Double,
)

/** Firebase's error, mapped to what the pages do with it; `message` is the line under the form field (design 9.14). */
internal enum class AuthFailure(val message: String) {
	EMAIL_EXISTS("An account with this email already exists"),
	BAD_CREDENTIALS("Email or password is incorrect"),
	DISABLED("This account is disabled"),
	TOO_MANY_ATTEMPTS("Too many attempts. Try again later."),
	// The field rules keep the AuthRules wording.
	WEAK_PASSWORD("Use at least ${com.stak.demo.ui.onboarding.AuthRules.PASSWORD_MIN} characters"),
	INVALID_EMAIL("That doesn’t look like an email address"),
	/** The refresh token stopped working (TOKEN_EXPIRED, USER_DISABLED, INVALID_REFRESH_TOKEN): the session is over. */
	SESSION_OVER("Sign in again to continue."),
	/**
	 * USER_NOT_FOUND: the account no longer exists. The session is over as with SESSION_OVER, and AuthSession reads it
	 * as the proof that a Delete account call whose answer never arrived went through (lead ruling L3, 2026-11-16).
	 */
	ACCOUNT_GONE("Sign in again to continue."),
	/** No answer at all: offline, a timeout, the service out of reach. */
	NETWORK("Couldn’t reach STAK. Check your connection."),
	OTHER("Something went wrong. Try again."),
}

/** A call's answer: the value, or why there is none. */
internal sealed class AuthReply<out T> {
	class Ok<T>(val value: T) : AuthReply<T>()
	class Failed(val failure: AuthFailure) : AuthReply<Nothing>()
}

internal object FirebaseAuthErrors {
	/**
	 * Firebase's `{ "error": { "code": 400, "message": "EMAIL_EXISTS" } }` message as a failure. It may carry a suffix
	 * after " : " ("WEAK_PASSWORD : Password should be at least 6 characters"): only the part before it counts.
	 * Projects with email enumeration protection send INVALID_LOGIN_CREDENTIALS for both a wrong password and an
	 * unknown address.
	 */
	fun failure(message: String?): AuthFailure = when (message.orEmpty().substringBefore(" : ").trim()) {
		"EMAIL_EXISTS" -> AuthFailure.EMAIL_EXISTS
		"INVALID_LOGIN_CREDENTIALS", "INVALID_PASSWORD", "EMAIL_NOT_FOUND" -> AuthFailure.BAD_CREDENTIALS
		"USER_DISABLED" -> AuthFailure.DISABLED
		"TOO_MANY_ATTEMPTS_TRY_LATER" -> AuthFailure.TOO_MANY_ATTEMPTS
		"WEAK_PASSWORD" -> AuthFailure.WEAK_PASSWORD
		"INVALID_EMAIL" -> AuthFailure.INVALID_EMAIL
		"TOKEN_EXPIRED", "INVALID_REFRESH_TOKEN", "INVALID_ID_TOKEN" -> AuthFailure.SESSION_OVER
		// The account no longer exists (lead ruling L3, 2026-11-16): the session is over, for this reason.
		"USER_NOT_FOUND" -> AuthFailure.ACCOUNT_GONE
		else -> AuthFailure.OTHER
	}

	/** The session cannot go on: its refresh token is dead (SESSION_OVER) or its account is gone (ACCOUNT_GONE). */
	fun endsSession(failure: AuthFailure): Boolean = failure == AuthFailure.SESSION_OVER || failure == AuthFailure.ACCOUNT_GONE

	/** A whole answer: no answer is the network; a 2xx carrying a JSON object is no failure (null); anything else is Firebase's error. */
	fun of(status: Int, body: JsonObj?): AuthFailure? = when {
		status == 0 -> AuthFailure.NETWORK
		status in 200..299 -> if (body == null) AuthFailure.OTHER else null
		else -> failure(body?.obj("error")?.str("message"))
	}

	/** The token endpoint: an account disabled since cannot refresh either - its session is over (design 9.14). */
	fun refresh(failure: AuthFailure): AuthFailure = if (failure == AuthFailure.DISABLED) AuthFailure.SESSION_OVER else failure

	/** What a failed token refresh does to the live session (AuthSession.idToken). */
	enum class RefreshEnd {
		/** The network, a busy service: the session stands and the next call tries again. */
		KEEP,
		/** The session is over: the shell takes the Log out path (design 10.3). */
		LOG_OUT,
		/** The account is gone after this phone asked the server to delete it: the shell finishes Delete account's wipe. */
		FINISH_DELETE,
	}

	/**
	 * A refresh that failed with `failure` while a Delete account call had (`deleteSent`) or had not left this phone
	 * for this session's account (lead ruling L3, 2026-11-16): USER_NOT_FOUND after such a call is the delete that went
	 * through although its answer never arrived, so the phone is wiped instead of logged out with its state kept.
	 */
	fun refreshEnd(failure: AuthFailure, deleteSent: Boolean): RefreshEnd = when {
		failure == AuthFailure.ACCOUNT_GONE && deleteSent -> RefreshEnd.FINISH_DELETE
		endsSession(failure) -> RefreshEnd.LOG_OUT
		else -> RefreshEnd.KEEP
	}
}

internal object FirebaseAuthParse {
	/** accounts:signUp's and accounts:signInWithPassword's answer; null when a token or the uid is missing. */
	fun tokens(body: JsonObj, fallbackEmail: String): AuthTokens? {
		val idToken = body.text("idToken")
		val refreshToken = body.text("refreshToken")
		val uid = body.text("localId")
		if (idToken.isEmpty() || refreshToken.isEmpty() || uid.isEmpty()) return null
		return AuthTokens(idToken, refreshToken, seconds(body, "expiresIn"), uid, body.text("email").ifEmpty { fallbackEmail })
	}

	/** securetoken's answer, in snake_case; null when a token is missing. The email is not part of it. */
	fun refreshed(body: JsonObj): AuthTokens? {
		val idToken = body.text("id_token")
		val refreshToken = body.text("refresh_token")
		if (idToken.isEmpty() || refreshToken.isEmpty()) return null
		return AuthTokens(idToken, refreshToken, seconds(body, "expires_in"), body.text("user_id"), "")
	}

	/** accounts:lookup's first user; null when there is none. */
	fun account(body: JsonObj): AuthAccount? {
		val user = body.objects("users").firstOrNull() ?: return null
		return AuthAccount(
			email = user.text("email"),
			emailVerified = user.bool("emailVerified") ?: false,
			displayName = user.text("displayName"),
			photoUrl = user.text("photoUrl"),
			createdAtMs = user.text("createdAt").toDoubleOrNull() ?: user.num("createdAt") ?: 0.0,
		)
	}

	/** Firebase sends the lifetime as a string of seconds ("3600"); an hour when it is missing. */
	private fun seconds(body: JsonObj, name: String): Double = body.text(name).toDoubleOrNull() ?: body.num(name) ?: 3600.0
}
