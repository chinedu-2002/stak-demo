package com.stak.demo.ui.live

import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.Locale
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONObject

/**
 * The STAK backend's public routes behind the real price-move alerts (owner, 2026-11-15, round 2:
 * the alert "should be real based event happening"). Four plain GETs, no account and no token:
 * the market's status, a stock's quote, why it moved (Gemini + Google Search on the backend) and
 * the company's news. Each call returns null on any failure - no network, a timeout, an error
 * status, a body it cannot read - and the caller stays silent (PriceMoves).
 *
 * [BASE] is the Android emulator's view of the laptop's own backend (10.0.2.2 is the host machine):
 * replace it with the deployed API URL. Plain http reaches 10.0.2.2 and localhost in DEBUG builds
 * only (src/debug/res/xml/network_security_config.xml through the src/debug manifest overlay); a
 * release build stays https-only, so it reaches nothing until BASE is an https address.
 * Mirrors ios StakApi.swift.
 */
object StakApi {
	/** The STAK backend without the live config file. Replace with the deployed API URL. */
	const val DEFAULT_BASE = "http://10.0.2.2:3001"

	/**
	 * The STAK backend: the live config file's apiBaseUrl when it is in the APK (decision O12, owner 2026-11-16: round
	 * two's calls read the same API the league does), else [DEFAULT_BASE].
	 */
	val BASE: String get() = LiveConfig.apiBase.ifEmpty { DEFAULT_BASE }

	/** GET /api/stock/{SYM} -> quote: the last price and today's move in percent. */
	class Quote(val price: Double, val changePercent: Double)

	/** GET /api/stock/{SYM}/daily-move: the explanation and its bullet texts (empty when the backend sent none). */
	class DailyMove(val explanation: String, val bullets: List<String>)

	/** One article of GET /api/news/company/{SYM}; blank strings for what the backend left out. */
	class Article(
		val headline: String,
		val source: String,
		val url: String,
		val image: String,
		/** Unix seconds; 0 when unknown. */
		val datetime: Long,
		val summary: String,
		val explanation: String,
		val whyItMatters: String,
	)

	/** The US market right now: [open] while it trades; [holiday] when today is a market holiday. */
	class MarketStatus(val open: Boolean, val holiday: Boolean)

	/**
	 * GET /api/daily-brief/market-status -> {"isOpen", "holiday"}: null when the call fails. The backend's
	 * holiday is a name on a holiday and null on any other day; PriceMoves needs it to tell a holiday from
	 * today's finished session (round 2 parity, 2026-11-16; iOS reads it the same way).
	 */
	suspend fun marketStatus(): MarketStatus? {
		val root = getJson("/api/daily-brief/market-status", 10_000) ?: return null
		if (!root.has("isOpen") || root.isNull("isOpen")) return null
		return MarketStatus(open = root.optBoolean("isOpen"), holiday = (root.opt("holiday") as? String)?.isNotBlank() == true)
	}

	/** GET /api/stock/{SYM}: null when the call fails or the backend has no quote for the symbol. */
	suspend fun quote(symbol: String): Quote? {
		val root = getJson("/api/stock/" + segment(symbol), 15_000) ?: return null
		val q = root.optJSONObject("quote") ?: return null
		val price = q.optDouble("price")
		val pct = q.optDouble("changePercent")
		if (price.isNaN() || price.isInfinite() || pct.isNaN() || pct.isInfinite()) return null
		return Quote(price, pct)
	}

	/**
	 * GET /api/stock/{SYM}/daily-move?pct=..&name=..&sentences=3, plus marketClosed=1 and closeRef
	 * while the market is closed (the website's own call shape, frontend/src/lib/api.ts getDailyMove).
	 */
	suspend fun dailyMove(symbol: String, changePercent: Double, name: String, marketClosed: Boolean, closeRef: String): DailyMove? {
		val query = StringBuilder()
			.append("?pct=").append(String.format(Locale.US, "%.2f", changePercent))
			.append("&name=").append(param(name))
			.append("&sentences=3")
		if (marketClosed) query.append("&marketClosed=1&closeRef=").append(param(closeRef))
		// Gemini with search grounding: the backend tries up to three keys of 8 s each.
		val root = getJson("/api/stock/" + segment(symbol) + "/daily-move" + query, 40_000) ?: return null
		val bullets = root.optJSONArray("bullets")?.let { arr ->
			(0 until arr.length()).mapNotNull { i -> arr.optJSONObject(i)?.text("text")?.ifEmpty { null } }
		} ?: emptyList()
		val explanation = root.text("explanation")
		if (explanation.isEmpty() && bullets.isEmpty()) return null
		return DailyMove(explanation, bullets)
	}

	/** GET /api/news/company/{SYM}?name=..: the articles in the backend's order (empty when there are none), null when the call fails. */
	suspend fun companyNews(symbol: String, name: String): List<Article>? {
		val root = getJson("/api/news/company/" + segment(symbol) + "?name=" + param(name), 40_000) ?: return null
		val arr = root.optJSONArray("articles") ?: return emptyList()
		return (0 until arr.length()).mapNotNull { i ->
			val a = arr.optJSONObject(i) ?: return@mapNotNull null
			Article(
				headline = a.text("headline"),
				source = a.text("source"),
				url = a.text("url"),
				image = a.text("image"),
				datetime = a.optLong("datetime", 0L),
				summary = a.text("summary"),
				explanation = a.text("explanation"),
				whyItMatters = a.text("whyItMatters"),
			)
		}
	}

	/** One GET on the IO dispatcher; the parsed body of a 2xx answer, null for anything else. */
	private suspend fun getJson(path: String, readTimeoutMs: Int): JSONObject? = withContext(Dispatchers.IO) {
		var conn: HttpURLConnection? = null
		try {
			val c = (URL(BASE + path).openConnection() as HttpURLConnection).apply {
				connectTimeout = 8_000
				readTimeout = readTimeoutMs
				setRequestProperty("Accept", "application/json")
			}
			conn = c
			if (c.responseCode !in 200..299) null
			else c.inputStream.bufferedReader().use { JSONObject(it.readText()) }
		} catch (e: CancellationException) {
			throw e
		} catch (e: Exception) {
			// Offline, refused, timed out, not JSON: silent, the next check tries again.
			null
		} finally {
			conn?.disconnect()
		}
	}

	private fun segment(value: String): String = android.net.Uri.encode(value)

	private fun param(value: String): String = URLEncoder.encode(value, "UTF-8")

	/** A string field, trimmed; "" when it is missing or JSON null (org.json would hand back the word "null"). */
	private fun JSONObject.text(name: String): String = if (isNull(name)) "" else optString(name, "").trim()
}
