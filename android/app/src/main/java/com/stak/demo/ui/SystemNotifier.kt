package com.stak.demo.ui

import android.Manifest
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.content.ContextCompat

/**
 * System notifications (owner, 2026-11-15, round 2: the notification plumbing). 08 Permissions and
 * the settings page promise price moves and a daily deck, and nothing was ever posted. This is the one
 * door to the shade: the two channels, what the phone allows, posting with the monochrome STAK mark
 * (ic_stat_stak), and a tap that opens its stak:// link in MainActivity itself (DeepLinks). The
 * morning deck reminder posts through it (DeckReminder), and the price-move alerts post here too.
 * Notification id 800 is the deck reminder's. The iOS twin is the AppDelegate's
 * UNUserNotificationCenter delegate (round 2 spec, Stage 3).
 */
object SystemNotifier {
	/** The channels as the round-2 spec names them (owner, 2026-11-15). */
	const val PRICE_MOVES = "price_moves"
	const val DAILY_DECK = "daily_deck"

	/** Both channels, made at app start before anything posts (a channel's importance is fixed once it exists). */
	fun createChannels(context: Context) {
		NotificationManagerCompat.from(context).createNotificationChannelsCompat(
			listOf(
				NotificationChannelCompat.Builder(PRICE_MOVES, NotificationManagerCompat.IMPORTANCE_DEFAULT).setName("Price moves").build(),
				NotificationChannelCompat.Builder(DAILY_DECK, NotificationManagerCompat.IMPORTANCE_DEFAULT).setName("Daily deck").build(),
			),
		)
	}

	/** True when the phone lets STAK post: the app's notifications are on and, on Android 13+, the permission is granted. */
	fun osAllows(context: Context): Boolean =
		NotificationManagerCompat.from(context).areNotificationsEnabled() &&
			(Build.VERSION.SDK_INT < 33 || ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

	/**
	 * The account asked for notifications - the phone granted them, a kind was turned on where the phone
	 * allows them, or the settings page's "Open phone settings" was tapped: the account's own answer
	 * (08 Permissions' notificationsOn) is on again, and the morning reminder is re-armed.
	 */
	fun turnOn(context: Context) {
		if (!UserProfile.notificationsOn) {
			UserProfile.notificationsOn = true
			Session.saveProfile()
		}
		DeckReminder.sync(context)
		// ...and so is the 30-minute price-move check (round 2, Stage 4).
		com.stak.demo.ui.live.PriceMoves.sync(context)
	}

	/**
	 * Sign in never reaches the OS (08 Permissions belongs to Create account), so the persona's alerts were
	 * dropped on Android 13+. The first shell after sign-in asks once per account (StakStore "notif.asked")
	 * while the account wants notifications and the permission is not granted. True = ask now; the ask is
	 * recorded first, so it is never repeated.
	 */
	fun takeSignInAsk(context: Context): Boolean {
		if (Build.VERSION.SDK_INT < 33) return false
		if (!Session.signedIn || !UserProfile.notificationsOn) return false
		if (ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) return false
		if (StakStore.getBoolean("notif.asked", false)) return false
		StakStore.putBoolean("notif.asked", true)
		return true
	}

	/** Posts one notification on [channel], silently nothing when the phone does not allow it; a tap opens [link]. */
	fun post(context: Context, channel: String, id: Int, title: String, body: String, link: Uri) {
		if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) return
		if (Build.VERSION.SDK_INT >= 33 && ContextCompat.checkSelfPermission(context, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED) return
		val notification = NotificationCompat.Builder(context, channel)
			.setSmallIcon(com.stak.demo.R.drawable.ic_stat_stak)
			.setContentTitle(title)
			.setContentText(body)
			.setStyle(NotificationCompat.BigTextStyle().bigText(body))
			.setAutoCancel(true)
			.setContentIntent(openIntent(context, link, id))
			.build()
		try {
			NotificationManagerCompat.from(context).notify(id, notification)
		} catch (e: SecurityException) {
			// The permission was withdrawn between the check and the post: nothing to show.
		}
	}

	/**
	 * A tap starts MainActivity itself, never a receiver, carrying the link: a cold start reads it in
	 * onCreate, a running app in onNewIntent (CLEAR_TOP + SINGLE_TOP reuse the one activity).
	 */
	fun openIntent(context: Context, link: Uri, requestCode: Int): PendingIntent = PendingIntent.getActivity(
		context,
		requestCode,
		Intent(Intent.ACTION_VIEW, link, context, com.stak.demo.MainActivity::class.java)
			.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP),
		PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE,
	)

	/** Log out and Delete account: the account's notifications leave the shade, its reminder and price-move check stop, a waiting link is dropped. */
	fun signedOut(context: Context) {
		NotificationManagerCompat.from(context).cancelAll()
		DeckReminder.sync(context)
		com.stak.demo.ui.live.PriceMoves.sync(context)
		com.stak.demo.navigation.DeepLinks.link = null
	}
}
