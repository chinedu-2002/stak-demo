package com.stak.demo.ui.live

import java.net.URLEncoder

/**
 * Firebase Auth by its REST API (design 9.14): the website's accounts, with no SDK and no new dependency (owner,
 * 2026-11-16: the website and the apps share one account system). The key is the config file's (LiveConfig). Each
 * call is a suspend function; the network work runs on the IO dispatcher (LiveHttp), whose transport a test can
 * swap. Errors are mapped by FirebaseAuthErrors; nothing here logs a token, an email or a password.
 * Mirrors ios Live/FirebaseAuthRest.swift.
 */
internal object FirebaseAuthRest {
	private const val IDENTITY = "https://identitytoolkit.googleapis.com/v1/accounts:"
	private const val TOKEN = "https://securetoken.googleapis.com/v1/token?key="

	/** Create account: accounts:signUp. */
	suspend fun signUp(email: String, password: String): AuthReply<AuthTokens> {
		val body = JsonWriter.write(mapOf("email" to email, "password" to password, "returnSecureToken" to true))
		return tokens(identity("signUp", body), fallbackEmail = email)
	}

	/** Sign in: accounts:signInWithPassword. */
	suspend fun signIn(email: String, password: String): AuthReply<AuthTokens> {
		val body = JsonWriter.write(mapOf("email" to email, "password" to password, "returnSecureToken" to true))
		return tokens(identity("signInWithPassword", body), fallbackEmail = email)
	}

	/** The verification email (accounts:sendOobCode VERIFY_EMAIL); its link opens the website's /verify-email page. Null = sent. */
	suspend fun sendVerification(idToken: String): AuthFailure? {
		val (_, failure) = identity("sendOobCode", JsonWriter.write(mapOf("requestType" to "VERIFY_EMAIL", "idToken" to idToken)))
		return failure
	}

	/** The password-reset email (accounts:sendOobCode PASSWORD_RESET); its link opens the website's reset page. Null = sent. */
	suspend fun sendPasswordReset(email: String): AuthFailure? {
		val (_, failure) = identity("sendOobCode", JsonWriter.write(mapOf("requestType" to "PASSWORD_RESET", "email" to email)))
		return failure
	}

	/** The account's state (accounts:lookup): verified yet, its name and photo. */
	suspend fun lookup(idToken: String): AuthReply<AuthAccount> {
		val (body, failure) = identity("lookup", JsonWriter.write(mapOf("idToken" to idToken)))
		if (failure != null) return AuthReply.Failed(failure)
		val account = body?.let { FirebaseAuthParse.account(it) } ?: return AuthReply.Failed(AuthFailure.OTHER)
		return AuthReply.Ok(account)
	}

	/**
	 * A fresh ID token: securetoken's token endpoint, form-encoded, its answer in snake_case. A dead refresh token,
	 * or an account disabled since, is SESSION_OVER; an account deleted since (USER_NOT_FOUND) is ACCOUNT_GONE.
	 */
	suspend fun refresh(refreshToken: String): AuthReply<AuthTokens> {
		val answer = LiveHttp.transport(
			"POST",
			TOKEN + param(LiveConfig.apiKey),
			mapOf("Content-Type" to "application/x-www-form-urlencoded", "X-Android-Package" to LiveHttp.PACKAGE),
			"grant_type=refresh_token&refresh_token=" + param(refreshToken),
		)
		val body = JsonTree.obj(answer.body)
		FirebaseAuthErrors.of(answer.status, body)?.let { return AuthReply.Failed(FirebaseAuthErrors.refresh(it)) }
		val tokens = body?.let { FirebaseAuthParse.refreshed(it) } ?: return AuthReply.Failed(AuthFailure.OTHER)
		return AuthReply.Ok(tokens)
	}

	/** POSTs a JSON body to identitytoolkit's accounts:`method`; the answer's object, or the failure. */
	private suspend fun identity(method: String, body: String): Pair<JsonObj?, AuthFailure?> {
		val answer = LiveHttp.transport(
			"POST",
			IDENTITY + method + "?key=" + param(LiveConfig.apiKey),
			mapOf("Content-Type" to "application/json; charset=utf-8", "X-Android-Package" to LiveHttp.PACKAGE),
			body,
		)
		val json = JsonTree.obj(answer.body)
		val failure = FirebaseAuthErrors.of(answer.status, json)
		return (if (failure == null) json else null) to failure
	}

	private fun tokens(answer: Pair<JsonObj?, AuthFailure?>, fallbackEmail: String): AuthReply<AuthTokens> {
		val (body, failure) = answer
		if (failure != null) return AuthReply.Failed(failure)
		val tokens = body?.let { FirebaseAuthParse.tokens(it, fallbackEmail) } ?: return AuthReply.Failed(AuthFailure.OTHER)
		return AuthReply.Ok(tokens)
	}

	private fun param(value: String): String = URLEncoder.encode(value, "UTF-8")
}
