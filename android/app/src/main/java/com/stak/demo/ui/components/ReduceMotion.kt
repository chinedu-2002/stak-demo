package com.stak.demo.ui.components

import android.content.ContentResolver
import android.database.ContentObserver
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.currentStateAsState

/**
 * Reduce Motion for the app's continuous animations (owner, 2026-11-15, round 2): Android has no
 * separate switch - "Remove animations" (Settings > Accessibility) and the Developer options
 * animator duration scale both write Settings.Global.ANIMATOR_DURATION_SCALE, and 0 means the
 * phone wants no motion. Read live through a ContentObserver, the way Compose reads it for its own
 * animation clock, so a change made while STAK is open lands at once. The iOS twin reads
 * accessibilityReduceMotion.
 */
@Composable
internal fun rememberReduceMotion(): Boolean {
	val resolver = androidx.compose.ui.platform.LocalContext.current.applicationContext.contentResolver
	var reduce by remember(resolver) { mutableStateOf(animatorScaleOff(resolver)) }
	DisposableEffect(resolver) {
		val observer = object : ContentObserver(Handler(Looper.getMainLooper())) {
			override fun onChange(selfChange: Boolean) {
				reduce = animatorScaleOff(resolver)
			}
		}
		runCatching { resolver.registerContentObserver(Settings.Global.getUriFor(Settings.Global.ANIMATOR_DURATION_SCALE), false, observer) }
		onDispose { runCatching { resolver.unregisterContentObserver(observer) } }
	}
	return reduce
}

private fun animatorScaleOff(resolver: ContentResolver): Boolean =
	runCatching { Settings.Global.getFloat(resolver, Settings.Global.ANIMATOR_DURATION_SCALE, 1f) == 0f }.getOrDefault(false)

/**
 * Whether an endless animation (an idle breathe, a spinner) may run now: Reduce Motion is off and
 * its page is on screen - its lifecycle is at least STARTED, so a page pushed over it, the account
 * lock and the app going to the background all stop it, not merely pause it. A caller that can
 * scroll out of view adds its own on-screen check. Stopped, the animation leaves composition and
 * the drawing rests in its authored pose (owner, 2026-11-15, round 2).
 */
@Composable
internal fun rememberContinuousMotion(): Boolean {
	val reduce = rememberReduceMotion()
	val state by androidx.lifecycle.compose.LocalLifecycleOwner.current.lifecycle.currentStateAsState()
	return !reduce && state.isAtLeast(Lifecycle.State.STARTED)
}
