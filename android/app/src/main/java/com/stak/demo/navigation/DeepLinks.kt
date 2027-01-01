package com.stak.demo.navigation

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.core.net.toUri

/**
 * Links the app is opened with (09 · Auth recovery, 2026-10-07): the password-reset mail's
 * stak://reset / https://stak.app/reset lands on Auth · Set a new password (1:5892). MainActivity
 * records the pending link; StakRoot consumes it once the splash is out of the way.
 * Since X1 (lead, finish brief 5, 2026-11-22) this is its only path, a cold start's too: Set a new password lost its
 * navDeepLink pair, through which Navigation had opened a cold start's link itself - restarting the task and opening
 * the page before the splash and past the account lock (walk 5, W5-4). The manifest's two filters stay.
 *
 * Notification taps and app links (owner, 2026-11-15, round 2): stak://news/{storyId},
 * stak://discover and stak://stock/{symbol}. MainActivity records them in [link] (a fresh start or
 * a running app, never a restored activity); StakRoot opens them once the splash and the lock are
 * out of the way, for a signed-in account only. Unlike the reset link they have no navDeepLink:
 * Navigation would open them straight from the launch intent, past the splash and the lock.
 * (Neither has the reset link since X1, for that same reason.)
 * Both kinds are opened only by a resumed activity, the one on screen (StakTest walk, 2026-11-16):
 * these fields are process-wide, and a paused copy once opened a link out of sight.
 * Mirrors ios DeepLinks.swift.
 */
object DeepLinks {
	const val RESET = "reset"
	var pending by mutableStateOf<String?>(null)

	/** True when the intent's data is the reset link. */
	fun isReset(data: android.net.Uri?): Boolean = data != null &&
		((data.scheme == "stak" && data.host == "reset") || (data.host == "stak.app" && data.path?.trimEnd('/') == "/reset"))

	/** A place a notification or a stak:// link opens. */
	sealed class Link {
		/** A story by id: an authored story opens its article page, a live story (Stage 4) its live page, any other id the News tab (never the pager's first story). */
		data class News(val id: String) : Link()
		/** The Discover deck - the morning deck reminder's tap. */
		object Discover : Link()
		/** A stock page by ticker, the saved flavour when the stock is in My STAK (as the inbox's stock rows open it). */
		data class Stock(val symbol: String) : Link()
	}

	/** The link waiting for the splash, the lock and a signed-in shell; null once StakRoot has opened it. */
	var link by mutableStateOf<Link?>(null)

	/** stak://discover: the morning deck reminder opens the deck. */
	val DISCOVER_URI: android.net.Uri = "stak://discover".toUri()

	/** stak://news/{storyId}: an authored story's id, or a live story's. */
	fun newsUri(storyId: String): android.net.Uri = ("stak://news/" + android.net.Uri.encode(storyId)).toUri()

	// Any app can send these to the exported activity: only these shapes pass, and the rest is ignored
	// (a malformed or missing story id is an unknown story: the News tab).
	private val STORY_ID = Regex("[A-Za-z0-9-]{1,80}")
	private val SYMBOL = Regex("[A-Z0-9.-]{1,10}")

	/** The place a stak://news, stak://discover or stak://stock link names; null for any other data. */
	fun parse(data: android.net.Uri?): Link? {
		if (data == null || data.scheme != "stak") return null
		val first = data.pathSegments.firstOrNull()
		return when (data.host) {
			"discover" -> Link.Discover
			"news" -> Link.News(first?.takeIf { STORY_ID.matches(it) }.orEmpty())
			"stock" -> first?.uppercase(java.util.Locale.US)?.takeIf { SYMBOL.matches(it) }?.let { Link.Stock(it) }
			else -> null
		}
	}
}
