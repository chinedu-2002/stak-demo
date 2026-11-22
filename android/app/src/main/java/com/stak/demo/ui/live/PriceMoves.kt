package com.stak.demo.ui.live

import android.app.job.JobInfo
import android.app.job.JobParameters
import android.app.job.JobScheduler
import android.app.job.JobService
import android.content.ComponentName
import android.content.Context
import com.stak.demo.ui.MyStakHoldings
import com.stak.demo.ui.Session
import com.stak.demo.ui.SystemNotifier
import com.stak.demo.ui.UserProfile
import com.stak.demo.ui.components.CopyLimits
import java.time.DayOfWeek
import java.time.LocalDate
import java.time.ZoneId
import java.time.ZonedDateTime
import java.time.format.DateTimeFormatter
import java.time.temporal.TemporalAdjusters
import java.util.Locale
import java.util.concurrent.atomic.AtomicBoolean
import kotlin.math.abs
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.cancel
import kotlinx.coroutines.cancelChildren
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

/**
 * Real price-move alerts (owner, 2026-11-15, round 2: "if they buy stock on robinhood and the price
 * of stock drops down or go up there should be a notification reason why ... it directly take them
 * to the news sections"; the trigger "should be real based event happening").
 *
 * A check asks the STAK backend (StakApi) about up to 25 of the account's stocks - its paper
 * positions first, then its saves - and alerts on a move at least as big as the account's price
 * threshold (Settings, 3% by default), while Price moves and notifications are on and the phone
 * allows them: once per stock per trading day, at most three per check, the largest moves first.
 * An alert is a LiveStory - the title, one sentence of why (the daily-move route), the gist and the
 * company's first news article - and it joins the inbox at once.
 *
 * Two kinds of check. Each return to the foreground (StakRoot), and the tab shell's first showing
 * after sign-in (MainShell), only adds inbox rows, which light the bell - at most every five minutes.
 * Every 30 minutes in the background (PriceMoveJobService: JobScheduler, any network, kept over
 * a restart) the alerts also go to the shade on the "Price moves" channel, and the tap opens
 * stak://news/live-{SYM}-{yyyyMMdd}, the live story page. Failures are silent: no row and no
 * notification, and nothing is marked alerted, so the next check tries again.
 * Mirrors ios PriceMoves.swift (BGAppRefreshTask "com.stak.demo.pricemoves").
 */
object PriceMoves {
	private const val JOB_ID = 801
	private const val PERIOD_MS = 30L * 60 * 1000
	private const val MAX_TICKERS = 25
	private const val MAX_ALERTS = 3
	/** The reason when the backend could only restate the move (its fallback without an AI key). */
	const val GENERIC_REASON = "One of your picks is moving. Tap to see why."
	/** The reason is one sentence of at most this many characters (CopyLimits.hardSentence). */
	private const val REASON_MAX_CHARS = 120
	/**
	 * Foreground checks at most every five minutes (was two): one check makes up to 32 calls - the market
	 * status, 25 quotes, then a reason and a story for each of three alerts - and the backend takes 120 a
	 * minute from one address (backend/src/index.ts publicLimiter); app switches also come in bursts. iOS
	 * keeps the same gap (round 2 parity, 2026-11-16).
	 */
	private const val FOREGROUND_GAP_MS = 5L * 60 * 1000

	private val running = AtomicBoolean(false)
	private var lastForeground = 0L

	/** Signed in with Price moves and notifications on; what the phone allows is checked when a check runs. */
	private fun wanted(): Boolean = Session.signedIn && UserProfile.priceAlerts && UserProfile.notificationsOn

	/** Schedules the 30-minute background check while the account wants alerts, else cancels it. */
	fun sync(context: Context) {
		val jobs = context.getSystemService(JobScheduler::class.java) ?: return
		if (!wanted()) {
			jobs.cancel(JOB_ID)
			return
		}
		// Already scheduled: scheduling it again would restart its period.
		if (jobs.getPendingJob(JOB_ID) != null) return
		val job = JobInfo.Builder(JOB_ID, ComponentName(context, PriceMoveJobService::class.java))
			.setPeriodic(PERIOD_MS)
			.setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY)
			// Kept over a restart (RECEIVE_BOOT_COMPLETED is declared for the deck reminder).
			.setPersisted(true)
			.build()
		runCatching { jobs.schedule(job) }
	}

	/**
	 * One check; [background] (the 30-minute job) also posts to the shade. Call it on the main thread:
	 * the stores are read and written there, and StakApi does the network on the IO dispatcher.
	 */
	suspend fun check(context: Context, background: Boolean) {
		val app = context.applicationContext
		if (!wanted() || !SystemNotifier.osAllows(app)) return
		val now = System.currentTimeMillis()
		if (!background && now - lastForeground < FOREGROUND_GAP_MS) return
		if (!running.compareAndSet(false, true)) return
		try {
			val demo = Session.demoAccount
			val threshold = UserProfile.priceThreshold
			// Held paper picks first, then the saves in alphabetical order: a restored set has no order of its
			// own, so which 25 a check reads would change from run to run. iOS sorts them the same way (round 2
			// parity, 2026-11-16).
			val tickers = (com.stak.demo.ui.simulate.PaperPortfolio.positions.map { it.spec.symbol } + MyStakHoldings.tickers.sorted())
				.filter { it.isNotBlank() }
				.distinct()
				.take(MAX_TICKERS)
			if (tickers.isEmpty()) return
			// The gap starts only for a foreground check that will reach the backend: an account with nothing to
			// watch does not block the next check, as on iOS (round 2 parity, 2026-11-16).
			if (!background) lastForeground = now
			val session = marketSession(StakApi.marketStatus())
			// Five quotes at a time: the backend asks its market-data provider for each one.
			val quotes = tickers.chunked(5).flatMap { group ->
				coroutineScope { group.map { sym -> async { sym to StakApi.quote(sym) } }.awaitAll() }
			}
			val moves = quotes
				.mapNotNull { (sym, quote) -> quote?.let { sym to it } }
				.filter { (sym, quote) -> abs(quote.changePercent) >= threshold && !LiveStories.alerted(storyId(sym, session.day)) }
				.sortedByDescending { abs(it.second.changePercent) }
				.take(MAX_ALERTS)
			// One time for the whole batch, less each move's rank in milliseconds: the inbox lists the newest
			// first, so the largest move leads it as it leads the check. Stamped as each alert was built, the
			// smallest of three came out on top (round 2 parity, 2026-11-16; iOS stamps its batch the same way).
			val batchTime = System.currentTimeMillis()
			for ((rank, move) in moves.withIndex()) {
				val (sym, quote) = move
				val story = build(sym, quote, session, createdAt = batchTime - rank) ?: continue
				// The account may have changed while the backend answered: an alert belongs to the account it was made for.
				if (!wanted() || Session.demoAccount != demo) return
				LiveStories.add(story)
				if (background) {
					SystemNotifier.post(app, SystemNotifier.PRICE_MOVES, notificationId(story.id), story.title, story.reason, com.stak.demo.navigation.DeepLinks.newsUri(story.id))
				}
			}
		} finally {
			running.set(false)
		}
	}

	/**
	 * The alert for one move, stamped [createdAt] (the check's batch time less its rank); null when why it
	 * moved or its news could not be fetched (silent: the next check tries again).
	 */
	private suspend fun build(sym: String, quote: StakApi.Quote, session: MarketSession, createdAt: Long): LiveStory? {
		val facts = if (com.stak.demo.ui.news.NewsArticleFeed.hasStockFacts(sym)) com.stak.demo.ui.news.NewsArticleFeed.stockFacts(sym) else null
		// The short name is what headlines say ("NVIDIA", not "NVIDIA Corp."): the news route matches on it.
		val name = facts?.shortName ?: sym
		val move = StakApi.dailyMove(sym, quote.changePercent, name, session.closed, session.closeRef) ?: return null
		// No article is not a failure: the live page then shows the reason and the gist. A news call
		// that failed is one, though (round 2 spec: failures are silent and retried) - made now, the
		// alert would be marked for the day and its story could never join it (review, 2026-11-15).
		val news = StakApi.companyNews(sym, name) ?: return null
		val article = news.firstOrNull { it.headline.isNotEmpty() }
		val raw = move.bullets.firstOrNull() ?: CopyLimits.oneSentence(move.explanation)
		val reason = if (raw.isBlank() || restatesMove(raw)) GENERIC_REASON else CopyLimits.hardSentence(raw, REASON_MAX_CHARS)
		return LiveStory(
			id = storyId(sym, session.day),
			symbol = sym,
			company = facts?.name ?: sym,
			changePercent = quote.changePercent,
			price = quote.price,
			title = title(sym, quote.changePercent, session),
			reason = reason,
			gist = move.bullets.take(3),
			headline = article?.headline.orEmpty(),
			summary = article?.summary.orEmpty(),
			source = article?.source.orEmpty(),
			// Only web addresses leave the app (the Source row) or load (the hero). The hero takes https
			// alone: the app allows no cleartext to news hosts, so an http image would never load and the
			// page would keep the hero's grey box instead of "no image, no hero" (review, 2026-11-15).
			url = article?.url?.takeIf { isWeb(it) }.orEmpty(),
			image = article?.image?.takeIf { it.startsWith("https://") }.orEmpty(),
			datetime = article?.datetime ?: 0L,
			createdAt = createdAt,
			explanation = article?.explanation.orEmpty(),
			whyItMatters = article?.whyItMatters.orEmpty(),
		)
	}

	/** "NVDA is up 4.2% today"; while the market is closed, "NVDA closed up 4.2% Friday" (round 2 spec, Stage 4). */
	private fun title(sym: String, pct: Double, session: MarketSession): String {
		val size = String.format(Locale.US, "%.1f", abs(pct))
		val way = if (pct < 0) "down" else "up"
		return if (session.closed) "$sym closed $way $size% ${session.titleRef}" else "$sym is $way $size% today"
	}

	/** The title's last word - "today", "yesterday", "Friday" - which the live page's price card repeats. */
	fun moveWhen(title: String): String = title.substringAfterLast("% ", "today")

	/** "live-{SYM}-{yyyyMMdd}" for the trading day; a symbol's other characters become "-" so the id stays a valid stak://news link. */
	private fun storyId(sym: String, day: LocalDate): String =
		"live-" + sym.replace(Regex("[^A-Za-z0-9-]"), "-") + "-" + day.format(DateTimeFormatter.BASIC_ISO_DATE)

	/** One shade entry per story; clear of the deck reminder's 800. */
	private fun notificationId(id: String): Int = 10_000 + (id.hashCode() and 0x7fffffff) % 100_000

	private fun isWeb(link: String): Boolean = link.startsWith("https://") || link.startsWith("http://")

	/**
	 * The backend's fallbacks only restate the move - "NVDA is up +4.21% today." when no AI key
	 * answered, "NVIDIA (NVDA) was up +4.21% today." with none configured (backend/src/routes/stock.ts
	 * computeDailyMove) - and a restated move is no reason.
	 */
	private val RESTATED = Regex("""^(?:.{1,100} \([A-Z0-9.^-]{1,12}\)|[A-Z0-9.^-]{1,12}) (?:is|was) (?:roughly flat|(?:up|down) [+-]?\d+(?:\.\d+)?%)(?: today| at today's close| at .{1,30}'s close)?\.?$""")

	private fun restatesMove(text: String): Boolean = RESTATED.matches(text.trim())

	/** Where the US market stands: open, or closed since the session of [day] (US Eastern), which [closeRef] names. */
	private class MarketSession(val closed: Boolean, val closeRef: String, val day: LocalDate) {
		/** "close" is the backend's word for today's finished session: the title says "today". */
		val titleRef: String get() = if (closeRef == "close") "today" else closeRef
	}

	/**
	 * The session a quote belongs to, on the US Eastern clock - the backend's own rule (backend/src/routes/
	 * dailyBrief.ts getMarketStatus: closed with no holiday after 9:30 is today's session) and iOS's
	 * marketDay (round 2 parity, 2026-11-16; this read the holiday field nowhere before). A weekend belongs
	 * to Friday. While the market is open, to today. Closed from 9:30 on a day that is no holiday, to
	 * today's close - "close", so the title says "today" and the id is today's, also on an early close.
	 * Otherwise - before the open, or on a holiday at any hour - to the previous weekday ("yesterday",
	 * "Friday" on a Monday). [status] is the backend's market status; when that call failed the clock
	 * stands in: open from 9:30 to 16:00, no holiday.
	 */
	private fun marketSession(status: StakApi.MarketStatus?): MarketSession {
		val et = ZonedDateTime.now(ZoneId.of("America/New_York"))
		val today = et.toLocalDate()
		val minutes = et.hour * 60 + et.minute
		if (et.dayOfWeek == DayOfWeek.SATURDAY || et.dayOfWeek == DayOfWeek.SUNDAY) {
			return MarketSession(closed = true, closeRef = "Friday", day = today.with(TemporalAdjusters.previous(DayOfWeek.FRIDAY)))
		}
		if (status?.open ?: (minutes in 570 until 960)) return MarketSession(closed = false, closeRef = "today", day = today)
		if (status?.holiday != true && minutes >= 570) return MarketSession(closed = true, closeRef = "close", day = today)
		return if (et.dayOfWeek == DayOfWeek.MONDAY) MarketSession(closed = true, closeRef = "Friday", day = today.minusDays(3))
		else MarketSession(closed = true, closeRef = "yesterday", day = today.minusDays(1))
	}
}

/**
 * The 30-minute background check (PriceMoves): JobScheduler starts it on any network, also after a
 * restart. Only the system binds it (BIND_JOB_SERVICE); it is not exported.
 */
class PriceMoveJobService : JobService() {
	// A check's failures are silent by design: nothing it throws may take the app down.
	private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main + CoroutineExceptionHandler { _, _ -> })

	override fun onStartJob(params: JobParameters): Boolean {
		// StakApp.onCreate restores the session before any service runs; init is a no-op after that.
		Session.init(this)
		scope.launch {
			try {
				PriceMoves.check(applicationContext, background = true)
			} finally {
				// A job the system stopped is not finished again.
				if (isActive) jobFinished(params, false)
			}
		}
		return true
	}

	override fun onStopJob(params: JobParameters): Boolean {
		scope.coroutineContext.cancelChildren()
		// The periodic job simply runs again at its next period.
		return false
	}

	override fun onDestroy() {
		scope.cancel()
		super.onDestroy()
	}
}
