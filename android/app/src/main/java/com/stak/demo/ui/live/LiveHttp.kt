package com.stak.demo.ui.live

import java.net.HttpURLConnection
import java.net.URL
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * One HTTP call for the shared league's live paths (owner, 2026-11-16; design 9 and 10): Firebase Auth's REST API
 * and the STAK API's /api/league routes. HttpURLConnection on the IO dispatcher, as StakApi does: no new dependency.
 * Nothing here logs a request, a token or a body. `transport` is the one seam a test swaps for recorded answers, so
 * no real account is created and no email is sent while this is built or checked (house rule, 2026-11-16).
 * Mirrors the URLSession calls of ios Live/FirebaseAuthRest.swift and Live/LeagueApi.swift.
 */
internal object LiveHttp {
	/** The status (0 = no answer: offline, refused, timed out) and the body, when there was one. */
	class Answer(val status: Int, val body: String?)

	/** The phone's network - (method, url, headers, body) to the answer; a test puts recorded answers here instead. */
	@Volatile
	var transport: suspend (String, String, Map<String, String>, String?) -> Answer = { method, url, headers, body -> connect(method, url, headers, body) }

	/** An Android-restricted API key checks the caller's package, as Google's own clients send it (iOS sends its bundle id). */
	const val PACKAGE = "com.stak.demo"

	private suspend fun connect(method: String, url: String, headers: Map<String, String>, body: String?): Answer = withContext(Dispatchers.IO) {
		var conn: HttpURLConnection? = null
		try {
			val c = (URL(url).openConnection() as HttpURLConnection).apply {
				requestMethod = method
				// 10 s to connect and 20 s to the first byte (iOS waits 20 s, 30 s in all); never an answer from a cache.
				connectTimeout = 10_000
				readTimeout = 20_000
				useCaches = false
				setRequestProperty("Accept", "application/json")
				headers.forEach { (name, value) -> setRequestProperty(name, value) }
				if (body != null) doOutput = true
			}
			conn = c
			if (body != null) c.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
			val status = c.responseCode
			val stream = if (status in 200..299) c.inputStream else c.errorStream
			Answer(status, stream?.bufferedReader(Charsets.UTF_8)?.use { it.readText() })
		} catch (e: CancellationException) {
			throw e
		} catch (e: Exception) {
			// Offline, refused, timed out, a malformed URL: no answer.
			Answer(0, null)
		} finally {
			conn?.disconnect()
		}
	}
}
