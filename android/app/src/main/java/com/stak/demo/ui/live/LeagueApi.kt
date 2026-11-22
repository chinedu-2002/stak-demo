package com.stak.demo.ui.live

/**
 * The shared league's API on the config file's apiBaseUrl (design section 9; backend/src/routes/league.ts): the
 * caller's standing and ledger, the boards, practice orders, the name and photo other players see, and the whole
 * account's deletion. Every call carries the account's Firebase ID token, refreshed when it has under five minutes
 * left; a 401 refreshes it once and sends the same request once more (design 9.0), and so does a 403
 * email_not_verified while the session knows the address is verified - a token whose claim is stale (finish brief 2,
 * A8, 2026-11-16). Nothing else is retried here (LeagueErrors.retriesOnce), and that one retry is sent only while the
 * phone still holds the session the call left with (finish brief 3, A4; [call]). Nothing logs a token or a body.
 * Mirrors ios Live/LeagueApi.swift.
 */
internal object LeagueApi {
	/** A 2xx answer: its object and the text it came from (the store keeps the text as its offline copy). */
	class Answer(val tree: JsonObj, val text: String)

	sealed class Reply {
		class Ok(val answer: Answer) : Reply()
		/** The HTTP status (0 = no answer) and the API's error code when it sent one. */
		class Failed(val status: Int, val code: String?) : Reply()
	}

	/** GET /api/league/me (9.2). */
	suspend fun me(): Reply = call("GET", "/api/league/me", null)

	/** GET /api/league/leaderboard (9.5): the top five and one row either side of the caller. */
	suspend fun leaderboard(period: String): Reply = call("GET", "/api/league/leaderboard?period=$period&top=5&around=1", null)

	/** POST /api/league/orders (9.4): filled on the server at the live price - the app never sends one. */
	suspend fun order(body: Map<String, Any>): Reply = call("POST", "/api/league/orders", JsonWriter.write(body))

	/** PUT /api/league/me/profile (9.6): the name other players see. */
	suspend fun putProfile(displayName: String): Reply = call("PUT", "/api/league/me/profile", JsonWriter.write(mapOf("displayName" to displayName)))

	/** PUT /api/league/me/photo (9.7): a JPEG of at most 300,000 bytes, base64. */
	suspend fun putPhoto(base64Jpeg: String): Reply =
		call("PUT", "/api/league/me/photo", JsonWriter.write(mapOf("contentType" to "image/jpeg", "data" to base64Jpeg)))

	/**
	 * GET /api/me once after a live sign-in, best effort: it creates the website's users/{uid} profile doc, as the
	 * website's own first call does (design 10.3).
	 */
	suspend fun touchProfileDoc() {
		call("GET", "/api/me", null)
	}

	/**
	 * DELETE /api/me (9.10; decision O9, owner 2026-11-16): the league data, the website's profile doc and the Firebase
	 * account itself. Ok = deleted: the route answers 204 with no body, so any 2xx counts and no body is read.
	 * The call is noted before it leaves (lead ruling L3, 2026-11-16): when its answer never arrives and a later token
	 * refresh finds the account gone, the delete did go through and the phone finishes the wipe (AuthSession.deletedOnServer).
	 */
	suspend fun deleteAccount(): Reply {
		AuthSession.markDeleteSent()
		return call("DELETE", "/api/me", null)
	}

	/**
	 * One call, with its single retry. A 401 - and a 403 email_not_verified from a token whose claim is behind what the
	 * session knows (finish brief 2, A8, 2026-11-16) - is sent once more after one forced refresh; that second answer
	 * stands.
	 * The retry is the first send's account's alone (finish brief 3, lead ruling A4, 2026-11-16): the session's uid is
	 * noted before the first send, and the retry goes out only while the session is still that uid - asked before the
	 * forced refresh and again when it is back. It used to take the token of whatever session the phone held by then,
	 * so a log out and another sign-in while the first answer was out sent the same request as the other account - a
	 * DELETE /api/me or an order among them, which cannot be taken back. Now nothing more is sent, and the first
	 * answer stands as the failure it was.
	 */
	private suspend fun call(method: String, path: String, body: String?): Reply {
		val owner = AuthSession.uid
		val first = send(method, path, body, AuthSession.idToken())
		if (first !is Reply.Failed || !LeagueErrors.retriesOnce(first.status, first.code, AuthSession.verified)) return first
		if (!LeagueErrors.retryKeepsItsAccount(owner, AuthSession.uid)) return first
		val refreshed = AuthSession.idToken(forceRefresh = true)
		if (!LeagueErrors.retryKeepsItsAccount(owner, AuthSession.uid)) return first
		return send(method, path, body, refreshed)
	}

	/** One send with the account's Bearer token; with no token - no live session - it fails at once (status 0, "signed_out"). */
	private suspend fun send(method: String, path: String, body: String?, token: String?): Reply {
		val base = LiveConfig.apiBase
		if (token == null || base.isEmpty()) return Reply.Failed(0, "signed_out")
		val headers = buildMap {
			put("Authorization", "Bearer $token")
			if (body != null) put("Content-Type", "application/json; charset=utf-8")
		}
		val answer = LiveHttp.transport(method, base + path, headers, body)
		if (answer.status in 200..299) {
			val text = answer.body.orEmpty()
			// A 2xx with no object (GET /api/me's own shape aside) still went through: an empty tree.
			return Reply.Ok(Answer(JsonTree.obj(text) ?: JsonObj(emptyMap()), text))
		}
		return Reply.Failed(answer.status, LeagueErrors.code(JsonTree.obj(answer.body)))
	}
}
