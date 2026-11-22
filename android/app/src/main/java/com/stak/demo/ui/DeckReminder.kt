package com.stak.demo.ui

import android.app.AlarmManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import androidx.core.app.NotificationManagerCompat
import java.time.LocalDate
import java.time.ZonedDateTime

/**
 * The morning deck reminder (owner, 2026-11-15, round 2; the settings page promised "One reminder
 * when a fresh deck lands each morning"): one notification a day at 08:00 local time while the
 * account is signed in with Daily deck and notifications on, unless today's deck was already
 * opened. Copy: "Today's deck is ready" / "Twelve fresh cards, picked from your taste."; the tap
 * opens stak://discover (DeepLinks).
 *
 * One inexact alarm for the next 08:00 (no exact-alarm permission): armed at app start, whenever
 * the app stops, when a setting changes, after it fires, and after a restart
 * (DeckReminderBootReceiver). The account is checked again when it fires, so a stale alarm posts
 * nothing. Per-account StakStore keys: "deck.opened" and "deck.reminded" (ISO dates). The iOS
 * twin is a UNCalendarNotificationTrigger rescheduled when the scene backgrounds.
 */
object DeckReminder {
	internal const val ACTION = "com.stak.demo.action.DECK_REMINDER"
	internal const val EXTRA_DAY = "deck_day"
	/** The alarm's request code and the reminder's notification id: one reminder at a time, replaced rather than stacked. */
	private const val ID = 800
	const val TITLE = "Today's deck is ready"
	const val BODY = "Twelve fresh cards, picked from your taste."

	/** Signed in with Daily deck and notifications on; what the phone allows is checked when the reminder posts. */
	private fun wanted(): Boolean = Session.signedIn && UserProfile.dailyDeck && UserProfile.notificationsOn

	/** Arms the alarm for the next 08:00 local time when the reminder is wanted, else cancels it. */
	fun sync(context: Context) {
		val alarms = context.getSystemService(AlarmManager::class.java) ?: return
		if (!wanted()) {
			alarms.cancel(alarm(context, 0L))
			return
		}
		val now = ZonedDateTime.now()
		val eightToday = now.toLocalDate().atTime(8, 0).atZone(now.zone)
		val next = if (now.isBefore(eightToday)) eightToday else eightToday.plusDays(1)
		alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, next.toInstant().toEpochMilli(), alarm(context, next.toLocalDate().toEpochDay()))
	}

	/** The Discover deck is on screen: today's deck counts as opened, and a reminder still in the shade leaves it. */
	fun deckOpened(context: Context) {
		val today = LocalDate.now().toString()
		if (StakStore.getString("deck.opened") == today) return
		StakStore.putString("deck.opened", today)
		NotificationManagerCompat.from(context).cancel(ID)
	}

	/** The alarm's work: today's reminder, once, if it is still due; then tomorrow's alarm. */
	internal fun fire(context: Context, day: Long) {
		val today = LocalDate.now()
		val stamp = today.toString()
		// A late alarm from another day, a deck already opened today or a reminder already sent today posts nothing.
		if (wanted() && day == today.toEpochDay() && StakStore.getString("deck.opened") != stamp && StakStore.getString("deck.reminded") != stamp) {
			StakStore.putString("deck.reminded", stamp)
			SystemNotifier.post(context, SystemNotifier.DAILY_DECK, ID, TITLE, BODY, com.stak.demo.navigation.DeepLinks.DISCOVER_URI)
		}
		sync(context)
	}

	private fun alarm(context: Context, day: Long): PendingIntent = PendingIntent.getBroadcast(
		context,
		ID,
		Intent(context, DeckReminderReceiver::class.java).setAction(ACTION).putExtra(EXTRA_DAY, day),
		PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
	)
}

/** The 08:00 alarm lands here. Not exported: only the app's own alarm reaches it. */
class DeckReminderReceiver : BroadcastReceiver() {
	override fun onReceive(context: Context, intent: Intent) {
		if (intent.action != DeckReminder.ACTION) return
		// StakApp.onCreate restores the session before any receiver runs; init is a no-op after that.
		Session.init(context)
		DeckReminder.fire(context, intent.getLongExtra(DeckReminder.EXTRA_DAY, -1L))
	}
}

/** A restart drops every alarm: re-arm the reminder. The one exported receiver; it acts on the system's boot broadcast alone. */
class DeckReminderBootReceiver : BroadcastReceiver() {
	override fun onReceive(context: Context, intent: Intent) {
		if (intent.action != Intent.ACTION_BOOT_COMPLETED) return
		Session.init(context)
		DeckReminder.sync(context)
	}
}
