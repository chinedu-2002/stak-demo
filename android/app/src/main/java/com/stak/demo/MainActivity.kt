package com.stak.demo

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.res.Configuration
import android.os.Build
import android.os.Bundle
import android.view.TextureView
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.core.view.doOnPreDraw
import com.stak.demo.navigation.StakRoot
import com.stak.demo.ui.news.NewsPip
import com.stak.demo.ui.onboarding.PreSplashView
import com.stak.demo.ui.theme.StakTheme
import dagger.hilt.android.AndroidEntryPoint

@AndroidEntryPoint
// A FragmentActivity so BiometricPrompt can attach (the account lock, PR #167 mirror); setContent and edge-to-edge are unchanged.
class MainActivity : androidx.fragment.app.FragmentActivity() {
	/** The PiP window's rewind/play-pause/forward actions (user, 2026-08-31 video_app reference). */
	private val pipControls = object : BroadcastReceiver() {
		override fun onReceive(context: Context?, intent: Intent?) {
			if (intent?.action != NewsPip.ACTION) return
			val exo = NewsPip.player ?: return
			when (intent.getIntExtra(NewsPip.EXTRA, 0)) {
				NewsPip.PLAY -> exo.playWhenReady = true
				NewsPip.PAUSE -> exo.playWhenReady = false
				NewsPip.BACK15 -> exo.seekTo((exo.currentPosition - 15_000L).coerceAtLeast(0L))
				NewsPip.FWD15 -> exo.seekTo(
					if (exo.duration > 0) (exo.currentPosition + 15_000L).coerceAtMost(exo.duration)
					else exo.currentPosition + 15_000L,
				)
			}
			NewsPip.refresh(this@MainActivity)
		}
	}

	override fun onCreate(savedInstanceState: Bundle?) {
		super.onCreate(savedInstanceState)
		// A phone is locked to portrait; a display 600 dp or wider turns with the user (owner pick, 2026-11-16:
		// "yes"). Both are asked for here: the manifest's nosensor only starts the activity in the display's
		// natural orientation, from the activity record until this line (finish brief 3, A1, 2026-11-17). So a
		// phone, in portrait already (a car or desk dock aside: see the manifest), asks for PORTRAIT - its lock from
		// here on, and nothing turns - and a large screen asks for FULL_USER, an explicit value: this activity's
		// translucent style (values-v31) makes Android 13 and 14 pass over an UNSPECIFIED request. Asked before the
		// first frame, and again on every configuration change. It cannot make a cold start at tablet size come up
		// the way the user holds it by itself - whatever the manifest asks is applied first, and its old "portrait"
		// turned a large landscape display to portrait and this line turned it back (StakTest walk, 2026-11-16).
		// With nosensor a large screen in its natural rotation starts with no turn; held any other way it still
		// turns twice on Android 15 and older (the accepted remainder: see the manifest).
		com.stak.demo.ui.components.StakOrientation.apply(this)
		// The app is navy on every screen: force LIGHT status/navigation-bar
		// icons. The parameterless call picks icon colours from the device
		// theme, so a light-themed phone got black icons on the navy header
		// (Codex audit 2026-09-04). iOS pins the same via UIUserInterfaceStyle.
		enableEdgeToEdge(
			statusBarStyle = androidx.activity.SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
			navigationBarStyle = androidx.activity.SystemBarStyle.dark(android.graphics.Color.TRANSPARENT),
		)
		// J2 (= A1 g; owner, 2026-12-16: "Hide it (Recommended)" - "On Android 13 and newer, STAK's card in recent apps shows
		// a blank screen. Screenshots still work."; finish brief 5j): while an account is signed in with Account security on,
		// the recent-apps card shows the system's placeholder instead of the last page (RecentsPrivacy: setRecentsScreenshotEnabled,
		// never FLAG_SECURE; nothing below Android 13). Asked here in every onCreate - a fresh start, a recreated activity, a
		// restored process alike - and again at each change of either value, for as long as this activity lives.
		com.stak.demo.ui.onboarding.RecentsPrivacy.follow(this)
		ContextCompat.registerReceiver(
			this, pipControls, IntentFilter(NewsPip.ACTION), ContextCompat.RECEIVER_NOT_EXPORTED,
		)
		// A notification tap or a stak://news, discover or stock link (owner, 2026-11-15, round 2): StakRoot
		// opens it after the splash and the lock. Only a fresh start records it - a restored activity, or a
		// relaunch from Recents, hands back the same intent and must not open the place again.
		if (savedInstanceState == null && ((intent?.flags ?: 0) and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) == 0) {
			// The password-reset link (09 · Auth recovery): StakRoot opens Set a new password once the splash is done.
			// A5 a (lead ruling, finish brief 5e, 2026-11-22): recorded on a fresh start only, like the links below - it was
			// recorded on every onCreate, so a restored activity or a relaunch from Recents, which hand back the same intent,
			// would open Set a new password again (the review's note, read in source). A link that reaches a running app
			// still comes through onNewIntent.
			if (com.stak.demo.navigation.DeepLinks.isReset(intent?.data)) com.stak.demo.navigation.DeepLinks.pending = com.stak.demo.navigation.DeepLinks.RESET
			com.stak.demo.navigation.DeepLinks.parse(intent?.data)?.let { com.stak.demo.navigation.DeepLinks.link = it }
		}
		if (savedInstanceState == null) {
			// Cold start: the FIRST frame is the 00 Splash frame drawn with plain
			// views (PreSplashView), so the OS launch window (a navy blank on
			// Android 12+, no icon by the user's ruling) leaves as soon as the
			// process is up instead of after the Compose runtime has loaded.
			// Compose takes over right after that frame is on screen; StakRoot
			// opens on the identical SplashScreen, so nothing visibly changes.
			val first = PreSplashView(this)
			setContentView(first)
			first.doOnPreDraw {
				first.post {
					// The post can land after a finish (back before the first frame): skip it then.
					if (isFinishing || isDestroyed) return@post
					// The Android 12+ theme declares the window translucent so the OS skips its
					// own launch window (the navy blank the user ruled out) and the launcher
					// stays put until this first frame. That frame is up now, fully opaque, so
					// convert to an ordinary opaque activity: the launcher behind gets stopped
					// and picture-in-picture, recents and composition behave as before.
					if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) setTranslucent(false)
					// Asked once more with the first frame up. This is not what turns a large screen: setTranslucent(false)
					// leaves the activity's STYLE translucent, and the style is what Android 13 and 14 read before they
					// take an UNSPECIFIED request - so the request is the explicit FULL_USER (StakOrientation.base;
					// StakTest walk, 2026-11-16), which onCreate's own call has made already. A request that stands is
					// not sent again.
					com.stak.demo.ui.components.StakOrientation.apply(this@MainActivity)
					compose()
				}
			}
		} else {
			compose()
		}
	}

	override fun onNewIntent(intent: Intent) {
		super.onNewIntent(intent)
		// A running app opened by the reset mail's link.
		if (com.stak.demo.navigation.DeepLinks.isReset(intent.data)) com.stak.demo.navigation.DeepLinks.pending = com.stak.demo.navigation.DeepLinks.RESET
		// A running app opened by a notification tap or a stak:// link (owner, 2026-11-15, round 2).
		com.stak.demo.navigation.DeepLinks.parse(intent.data)?.let { com.stak.demo.navigation.DeepLinks.link = it }
	}

	/** The app's Compose content; see onCreate for why it may come one frame late. */
	private fun compose() {
		setContent {
			StakTheme {
				Box(modifier = Modifier.fillMaxSize()) {
					// Owner pick C (2026-11-16): the app is drawn at the window's unit in a centred frame on navy.
					com.stak.demo.ui.components.StakWindow { StakRoot() }
					// The OS PiP window shows this activity scaled down: while
					// shrunk, only the video renders. The article stays composed
					// beneath (it owns the player); composed AFTER StakRoot, this
					// TextureView claims the player's surface, and leaving PiP
					// removes it so the hero's own view re-claims (both sides
					// clear per-view, never blindly).
					val exo = NewsPip.player
					if (NewsPip.inPip && exo != null) {
						key(exo) {
							Box(modifier = Modifier.fillMaxSize().background(Color.Black)) {
								AndroidView(
									modifier = Modifier.fillMaxSize(),
									factory = { c -> TextureView(c).also { exo.setVideoTextureView(it) } },
									onRelease = { v -> exo.clearVideoTextureView(v) },
								)
							}
						}
					}
				}
			}
		}
	}

	override fun onStop() {
		super.onStop()
		// Closing the PiP window's X (or leaving the app with no PiP up,
		// e.g. via the task switcher) stops this activity - the newscast
		// must not keep talking invisibly in the background. In PiP the
		// video is visible, so it keeps playing.
		if (!NewsPip.inPip) NewsPip.player?.playWhenReady = false
		// The morning deck reminder is re-armed with the account's current settings whenever the app
		// leaves the screen (owner, 2026-11-15, round 2).
		com.stak.demo.ui.DeckReminder.sync(this)
	}

	override fun onDestroy() {
		unregisterReceiver(pipControls)
		super.onDestroy()
	}

	override fun onConfigurationChanged(newConfig: Configuration) {
		super.onConfigurationChanged(newConfig)
		// Folding, unfolding or moving to another display can cross the 600 dp line (owner pick, 2026-11-16).
		com.stak.demo.ui.components.StakOrientation.apply(this)
	}

	override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: Configuration) {
		super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
		NewsPip.inPip = isInPictureInPictureMode
		// The system has answered the PiP request: StakWindow's freeze now follows inPip alone (owner pick C, 2026-11-16).
		NewsPip.entering = false
	}

	override fun onUserLeaveHint() {
		super.onUserLeaveHint()
		// Leaving the app while a news clip plays floats it, like the
		// reference app (home gesture -> mini-player keeps going).
		if (!NewsPip.inPip && NewsPip.player?.playWhenReady == true) NewsPip.enter(this)
	}
}
