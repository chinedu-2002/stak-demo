package com.stak.demo

import android.app.Application
import dagger.hilt.android.HiltAndroidApp

@HiltAndroidApp
class StakApp : Application() {
	override fun onCreate() {
		super.onCreate()
		// Persisted session: restores sign-in state + profile before the
		// splash decides where to go. Lives here, not in a composable's
		// remember {} - composition must not mutate app state (audit 2026-09-04).
		com.stak.demo.ui.Session.init(this)
		// Notifications (owner, 2026-11-15, round 2): both channels exist before anything posts, and the
		// morning deck reminder is armed for the restored account (MainActivity re-arms it on every stop).
		com.stak.demo.ui.SystemNotifier.createChannels(this)
		com.stak.demo.ui.DeckReminder.sync(this)
		// Real price moves (round 2, Stage 4): the 30-minute background check follows the restored account.
		com.stak.demo.ui.live.PriceMoves.sync(this)
	}
}
