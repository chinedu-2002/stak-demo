package com.stak.demo.ui.live

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.stak.demo.ui.StakStore
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import org.json.JSONArray
import org.json.JSONObject

/**
 * One real price-move alert and the story behind it (owner, 2026-11-15, round 2), as PriceMoves
 * built it from the STAK backend: the move at the time of the alert, the one-sentence reason, the
 * gist bullets and, when the company had news, its first article. [id] is
 * "live-{SYM}-{yyyyMMdd}", the trading day the move belongs to, so one stock alerts once a day.
 */
data class LiveStory(
	val id: String,
	val symbol: String,
	/** The company's name for the price card; the symbol when the app has none for it. */
	val company: String,
	val changePercent: Double,
	val price: Double,
	/** "NVDA is up 4.2% today" / "NVDA closed up 4.2% Friday" - the inbox row and the notification. */
	val title: String,
	/** One sentence: why it moved - the second line of the row and the notification. */
	val reason: String,
	/** The daily-move bullet texts (up to three); empty when the backend sent none. */
	val gist: List<String>,
	// The company's first news article; blank when there was none.
	val headline: String,
	val summary: String,
	val source: String,
	val url: String,
	val image: String,
	/** The article's publish time, unix seconds; 0 without an article. */
	val datetime: Long,
	/** When the alert was made, epoch milliseconds. */
	val createdAt: Long,
	// The article's body on the live page: its explanation, then why it matters.
	val explanation: String = "",
	val whyItMatters: String = "",
)

/**
 * The account's live stories (owner, 2026-11-15, round 2): every real price-move alert, newest
 * first, kept as JSON per account in StakStore ("live.stories": the newest 20, none older than three
 * days). They are the inbox's live rows and the pages stak://news/live-... opens. "live.alerted"
 * remembers which stock already alerted on which trading day, even after its story was dropped.
 * Session.applyAccount() loads it. Mirrors ios Live/PriceMoves.swift (the LiveStory struct) and
 * StakNotifications.swift (the account's list, `live`); iOS has no LiveStories.swift (round 2 parity,
 * 2026-11-16).
 */
object LiveStories {
	private const val KEY = "live.stories"
	private const val ALERTED = "live.alerted"
	private const val KEEP = 20
	private const val MAX_AGE_MS = 3L * 24 * 60 * 60 * 1000

	var stories by mutableStateOf(listOf<LiveStory>())
		private set

	/** Restores the current account's stories, without the ones that aged out. */
	fun load() {
		stories = prune(read())
	}

	fun story(id: String): LiveStory? = stories.firstOrNull { it.id == id }

	/** True while the story can be opened: the inbox row and the notification tap check this. */
	fun has(id: String): Boolean = story(id) != null

	/** True when this stock already alerted for that trading day ([id] is its story id). */
	fun alerted(id: String): Boolean = has(id) || id in (StakStore.getSet(ALERTED) ?: emptySet())

	/** A new alert: first in the list, persisted, and remembered as alerted. */
	fun add(story: LiveStory) {
		stories = prune(listOf(story) + stories.filterNot { it.id == story.id })
		StakStore.putString(KEY, JSONArray().also { arr -> stories.forEach { arr.put(toJson(it)) } }.toString())
		// Only the last few days matter for "once per trading day"; the set stays small.
		val since = LocalDate.now().minusDays(5).toString().replace("-", "")
		val kept = (StakStore.getSet(ALERTED) ?: emptySet()).filter { it.substringAfterLast('-') >= since }.toSet()
		StakStore.putSet(ALERTED, kept + story.id)
	}

	private fun prune(list: List<LiveStory>): List<LiveStory> {
		val now = System.currentTimeMillis()
		return list.filter { now - it.createdAt <= MAX_AGE_MS }.sortedByDescending { it.createdAt }.take(KEEP)
	}

	/** A failed restore is swallowed, like the other stores: the account simply has no live stories. */
	private fun read(): List<LiveStory> {
		val raw = StakStore.getString(KEY) ?: return emptyList()
		return runCatching {
			val arr = JSONArray(raw)
			(0 until arr.length()).mapNotNull { i -> arr.optJSONObject(i)?.let { fromJson(it) } }
		}.getOrDefault(emptyList())
	}

	private fun toJson(s: LiveStory): JSONObject = JSONObject()
		.put("id", s.id)
		.put("symbol", s.symbol)
		.put("company", s.company)
		.put("changePercent", s.changePercent)
		.put("price", s.price)
		.put("title", s.title)
		.put("reason", s.reason)
		.put("gist", JSONArray(s.gist))
		.put("headline", s.headline)
		.put("summary", s.summary)
		.put("source", s.source)
		.put("url", s.url)
		.put("image", s.image)
		.put("datetime", s.datetime)
		.put("createdAt", s.createdAt)
		.put("explanation", s.explanation)
		.put("whyItMatters", s.whyItMatters)

	private fun fromJson(o: JSONObject): LiveStory? {
		val id = o.optString("id", "")
		if (id.isEmpty()) return null
		val gist = o.optJSONArray("gist")
		return LiveStory(
			id = id,
			symbol = o.optString("symbol", ""),
			company = o.optString("company", ""),
			changePercent = o.optDouble("changePercent", 0.0),
			price = o.optDouble("price", 0.0),
			title = o.optString("title", ""),
			reason = o.optString("reason", ""),
			gist = if (gist == null) emptyList() else (0 until gist.length()).map { gist.optString(it, "") }.filter { it.isNotBlank() },
			headline = o.optString("headline", ""),
			summary = o.optString("summary", ""),
			source = o.optString("source", ""),
			url = o.optString("url", ""),
			image = o.optString("image", ""),
			datetime = o.optLong("datetime", 0L),
			createdAt = o.optLong("createdAt", 0L),
			explanation = o.optString("explanation", ""),
			whyItMatters = o.optString("whyItMatters", ""),
		)
	}

	/** "Just now", "12m", "3h", "2d" - the compact age the News rows use ("Reuters · 2d"). */
	internal fun ago(epochMillis: Long, now: Long = System.currentTimeMillis()): String {
		val minutes = ((now - epochMillis) / 60_000L).coerceAtLeast(0L)
		return when {
			minutes < 1 -> "Just now"
			minutes < 60 -> "${minutes}m"
			minutes < 24 * 60 -> "${minutes / 60}h"
			else -> "${minutes / (24 * 60)}d"
		}
	}

	/** True when the alert was made today, by the phone's calendar: the inbox's TODAY group. */
	internal fun isToday(epochMillis: Long): Boolean =
		Instant.ofEpochMilli(epochMillis).atZone(ZoneId.systemDefault()).toLocalDate() == LocalDate.now()
}
