package com.stak.demo.ui.components

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.os.Build
import android.view.Window
import android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_NOTHING
import android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_PAN
import android.view.WindowManager.LayoutParams.SOFT_INPUT_ADJUST_UNSPECIFIED
import android.view.WindowManager.LayoutParams.SOFT_INPUT_MASK_ADJUST
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.ui.platform.LocalContext

/**
 * One lift for the keyboard under a hand-built sheet that takes typing (StakTest walk, 2026-11-16):
 * the practice-buy ticket (SheetScaffold - Discover, Simulate, Stock detail) and the sell sheet
 * (SimSheet - Pick detail). Those sheets lift their own content with imePadding (owner, 2026-11-15).
 * The manifest names no windowSoftInputMode, so the system resolved the window to adjust=pan and ALSO
 * panned it when Custom took focus while the field still sat where the keyboard lands: the root moved up
 * 230 px (Pick detail sell) and 171 px (Stock detail buy), the handle and the page's top bar slid under
 * the status bar, and an empty band of 230 to 250 px opened between the sheet and the keyboard.
 *
 * While such a sheet is up its window is ADJUST_NOTHING, so imePadding alone lifts it and the gap above
 * the keyboard is the sheet's own 30u pad; the window gets its mode back when the last sheet leaves.
 * Every other screen keeps the system's pan (adjustResize for the whole app is the owner's open
 * question, round 2 follow-up). Android 11 and later only: there the keyboard reaches imePadding in every
 * mode (only the pan's visible insets leave it out under ADJUST_NOTHING). Below that it reaches it only
 * under adjustResize, so imePadding reads 0 and the pan stays the one lift.
 */
@Composable
internal fun SheetKeyboardLift() {
	if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) return
	val window = LocalContext.current.findActivity()?.window ?: return
	DisposableEffect(window) {
		SheetKeyboard.hold(window)
		onDispose { SheetKeyboard.release(window) }
	}
}

/** Per window: how many keyboard sheets are up, and the soft-input mode to give back when the last one leaves. */
private object SheetKeyboard {
	private class Hold(val saved: Int) {
		var count = 0
	}

	// Should two sheets ever be composed at once, the window is lent once and given back once, by the last to leave.
	private val holds = java.util.WeakHashMap<Window, Hold>()

	fun hold(window: Window) {
		holds.getOrPut(window) {
			val saved = window.attributes.softInputMode
			window.setSoftInputMode((saved and SOFT_INPUT_MASK_ADJUST.inv()) or SOFT_INPUT_ADJUST_NOTHING)
			Hold(saved)
		}.count++
	}

	fun release(window: Window) {
		val hold = holds[window] ?: return
		hold.count--
		if (hold.count > 0) return
		holds.remove(window)
		// A window handed back "unspecified" keeps the adjust mode it was last given (ViewRootImpl: "Don't lose
		// the mode we last auto-computed") - here ADJUST_NOTHING, for every screen after. With no mode of its
		// own this window had been resolved to pan (the walk read sim={adjust=pan}), so pan is what it gets back.
		val adjust = hold.saved and SOFT_INPUT_MASK_ADJUST
		window.setSoftInputMode(if (adjust == SOFT_INPUT_ADJUST_UNSPECIFIED) hold.saved or SOFT_INPUT_ADJUST_PAN else hold.saved)
	}
}

private fun Context.findActivity(): Activity? = when (this) {
	is Activity -> this
	is ContextWrapper -> baseContext.findActivity()
	else -> null
}
