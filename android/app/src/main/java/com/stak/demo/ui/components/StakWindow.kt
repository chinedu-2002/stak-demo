package com.stak.demo.ui.components

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.content.pm.ActivityInfo
import android.os.Build
import android.provider.Settings
import android.view.View
import android.view.Window
import android.view.WindowManager
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.consumeWindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBars
import androidx.compose.foundation.layout.requiredHeight
import androidx.compose.foundation.layout.requiredWidth
import androidx.compose.foundation.layout.tappableElement
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.SideEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.graphicsLayer
import kotlin.math.roundToInt
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalView
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat
import com.stak.demo.ui.theme.StakColors
import kotlinx.coroutines.delay

/**
 * Owner pick C (2026-11-16, "c"): how the 390x844 phone design fits THIS window. u = min(window width / 390,
 * window height / 844); the app is drawn in a frame as tall as the window and centred on the app's navy: the
 * whole window when its width sets u (every phone of standard size - today's layout exactly), else one 390u
 * phone column, or two side by side on a wide landscape window (840 dp or wider, and wider than tall).
 * On a LARGE screen (StakOrientation.largeScreen) a tappable bottom system bar - the taskbar - is not part of the
 * window that is fitted: the frame ends above it, top-aligned, and the navy shows behind the bar (StakTest size
 * walk, 2026-11-16: Discover's Practice buy and a pushed page's Unsave sat under the taskbar, whose icons took the
 * taps). A phone has no such band: its fit and its frame are the whole window, as before. An iPad has no tappable
 * system bar, so the iOS fit has no band.
 * Mirrors ios StakWindow.swift.
 */
internal data class StakFit(
	/** One Figma px in dp. */
	val u: Float,
	/** 840 dp or wider, and wider than tall: News and Discover pair two columns. */
	val wide: Boolean,
	/** Where the app is drawn. */
	val frameWidth: Dp,
	/** One phone column, 390u. */
	val columnWidth: Dp,
	/**
	 * The window's width. With [windowHeight] it is the whole window, as iOS's StakFit.window: the fullscreen
	 * player bounds its controls by the window's long side (owner pick C, 2026-11-16).
	 */
	val windowWidth: Dp,
	/** The window's height, a large screen's taskbar band included: the fullscreen video covers all of it. */
	val windowHeight: Dp,
	/**
	 * The frame's height: the window's on every phone; on a large screen the window's less the tappable bottom
	 * system bar (StakTest size walk, 2026-11-16).
	 */
	val frameHeight: Dp,
) {
	/** The band kept outside the frame, under it: 0 on every phone. The frame takes it out of the insets inside it. */
	val bottomBlock: Dp get() = windowHeight - frameHeight

	/**
	 * The frame is narrower than the window, with navy beside it: the height sets u - every large screen, and a phone
	 * shorter than 19.5:9 under "shrink" (owner, 2026-11-16). False wherever the width sets u (every phone of standard
	 * size), where the frame is the window's own width. On a large screen the 00 Splash's glass ball then runs past
	 * its phone column into the navy ([splashRunsPast]).
	 */
	val frameNarrowerThanWindow: Boolean get() = frameWidth < windowWidth

	/**
	 * Does the 00 Splash's glass ball run past its phone column into the navy beside it, to the window's edge (owner,
	 * 2026-11-21: "Let it run past"; LocalSplashBleed, PreSplashView)? Only on a LARGE screen ([large]:
	 * StakOrientation.largeScreen, asked of the display) whose frame is narrower than the window. Never on a phone, not
	 * even one shorter than 19.5:9 whose shrunk column has thin navy sides: the owner's pick was put for tablets
	 * ("Phones look the same either way") and its option reads "phones unchanged", so such a phone keeps the cut at its
	 * column's edge that it always had, as an iPhone does (ios StakWindowState.splashBleeds: an iPad only; parity
	 * check, 2026-11-21).
	 */
	fun splashRunsPast(large: Boolean): Boolean = large && frameNarrowerThanWindow

	/**
	 * Does the page the 00 Splash dissolves into paint a navy ground across the frame beside its column while the splash
	 * is up ([splashUp]: LocalSplashBleed's value)? Only on a large screen's two-column frame ([wide], [splashRunsPast]),
	 * where the ball runs past its column into navy that is still inside the frame. There the arriving page's opaque
	 * column covered the ball inside the column at the page's own fade-in rate, but nothing covered it beside the column,
	 * so there it showed at the splash's fade alone - inside the column its square: walk 4's D1 measured 0.57 against
	 * 0.33 of its strength at about 100 ms, a seam at the column's edge for about 100-270 ms of every Splash -> Home on a
	 * tablet. With the ground both are covered at one rate (lead ruling D18, finish brief 4b, 2026-11-21). The flow and
	 * lock pages already paint it (a wide phonePage's PhoneColumn), so the shell (MAIN, no phonePage) asks this; at rest
	 * it paints nothing. Never on a phone ([large] false): not a pixel changes there. Not on a one-column frame (a tablet
	 * held upright, S6): its side areas lie outside the frame, beyond the arriving page's own box, where a page cannot
	 * draw while it fades - from Android 6 a translucent alpha clips a view to its bounds unless it renders without
	 * overlap (View.setAlpha), and Compose's fade layers keep overlap on (CompositingStrategy.Auto). The same clip takes
	 * the leaving splash's own overflow away at the column's edge from the fade's first translucent frame, so there the
	 * dissolve shows no brighter band but the old cut through the ball for its 350 ms (read in the API 35 and Compose
	 * 1.7.2 sources, 2026-11-21, not yet seen on a device).
	 * Mirrors ios SplashSideGround (StakWindow.swift): there the shell, the lock gate and the flow arriving from the iPad
	 * splash fade as one layer, and a one-column iPad also gets navy beside its frame. Platform difference (open,
	 * 2026-11-21): on a tablet held upright iOS fades the ball evenly across the column's edge, android cuts it there for
	 * the dissolve's 350 ms - a question for the lead (review of round 4b).
	 * Settled by X2 (lead, finish brief 5, 2026-11-22: "iOS now fades it evenly. Make Android match"): on that frame the
	 * splash fades itself and StakWindow paints the veil beside it ([splashFadesItself], LocalSplashVeil).
	 */
	fun splashSideGround(large: Boolean, splashUp: Boolean): Boolean = splashUp && wide && splashRunsPast(large)

	/**
	 * Does the 00 Splash fade ITSELF in its 350 ms dissolve, with StakWindow's navy veil beside the frame meanwhile (X2,
	 * lead, finish brief 5, 2026-11-22; round 4b's finding)? On a large screen's ONE-column frame narrower than the window
	 * (a tablet held upright, S6), where the glass ball runs past the frame itself ([splashRunsPast], not [wide]). The
	 * NavHost's fade puts the page on a translucent layer as wide as the page, which clipped that run-past part away at
	 * the dissolve's first frame (the old cut for 350 ms); the splash's own alpha on each thing it draws keeps it whole,
	 * and the veil - navy at the arriving page's rate - fades it as the arriving page fades the rest: beside the frame and
	 * inside it alike, (1 - e) squared, as ios SplashSideGround does. A two-column frame keeps the NavHost's fade and
	 * [splashSideGround]; a phone never asks (no LocalSplashBleed), so not a pixel changes there.
	 */
	fun splashFadesItself(large: Boolean): Boolean = splashRunsPast(large) && !wide

	companion object {
		/** Outside StakWindow (nothing composes there today): a phone, never wide. */
		val Phone = StakFit(u = Float.NaN, wide = false, frameWidth = 0.dp, columnWidth = 0.dp, windowWidth = 0.dp, windowHeight = 0.dp, frameHeight = 0.dp)

		/**
		 * The same arithmetic, in the same order, as the old figmaUnit (widthPixels / density / 390f). [blockPx] is
		 * the tappable bottom system bar a large screen keeps outside the frame (StakOrientation.bottomBlockPx): the
		 * fit is taken on the window less that band (StakTest size walk, 2026-11-16). It is 0 on every phone, where
		 * the height fitted is heightPx itself and nothing here changes.
		 */
		fun of(widthPx: Int, heightPx: Int, density: Float, blockPx: Int = 0): StakFit {
			val w = widthPx / density
			val h = StakOrientation.fittedHeightPx(heightPx, blockPx) / density
			val byWidth = w / 390f
			val byHeight = h / 844f
			val widthSets = byWidth <= byHeight
			val u = if (widthSets) byWidth else byHeight
			val wide = w >= 840f && w > h
			val frame = if (widthSets) w else (if (wide) 780f else 390f) * u
			return StakFit(u = u, wide = wide, frameWidth = frame.dp, columnWidth = (390f * u).dp, windowWidth = w.dp, windowHeight = (heightPx / density).dp, frameHeight = h.dp)
		}
	}
}

/** The unit every figmaUnit() call reads. NaN = not provided (figmaUnit then falls back to the old screen unit). */
internal val LocalFigmaUnit = staticCompositionLocalOf { Float.NaN }

/** The window's fit: MainShell reads `wide` and the widths to pair its panes; phonePage to centre a page. */
internal val LocalStakFit = staticCompositionLocalOf { StakFit.Phone }

/** A layer over the WHOLE window, outside the phone column: the article's fullscreen video draws here. */
internal val LocalWindowLayer = staticCompositionLocalOf<MutableState<(@Composable () -> Unit)?>?> { null }

/**
 * True while the 00 Splash's page is composed: its PhoneColumn sets it (StakNavHost, phonePage's bleed; owner,
 * 2026-11-21: "Let it run past") - not SplashScreen, which the lock gate also draws as its backdrop and which must
 * leave the frame's clip on there (review, 2026-11-21). The splash's glass
 * ball overhangs its 390u phone column by 140.6u (the art's last pixel, measured 2026-11-21), and on a large screen's
 * window wider than the column it runs into the navy beside it, whole, until the window's edge clips it
 * (StakFit.splashRunsPast). The two-column frame of a wide window leaves 195u beside the column, so it never cuts the
 * ball; a ONE-column frame narrower than the window (a tablet held upright) would, so StakWindow's frame does not clip
 * while this is true, and the page composed meanwhile - the one the splash dissolves into - clips itself as the frame
 * would have (PhoneColumn). Provided on a large screen only: on a phone it is null, so the splash's column and the
 * frame clip as they always did - a phone under "shrink", whose frame is narrower than the window, keeps the cut at
 * its column's edge ("phones unchanged"; parity check, 2026-11-21). Null outside StakWindow too.
 * The shell (MainShell) reads it as well: while it is true the shell paints a navy ground across a two-column frame's
 * side areas, so the Splash -> Home dissolve fades the ball there at the column's rate (StakFit.splashSideGround; lead
 * ruling D18, 2026-11-21).
 */
internal val LocalSplashBleed = staticCompositionLocalOf<MutableState<Boolean>?> { null }

/**
 * X2 (lead, finish brief 5, 2026-11-22): while the 00 Splash fades itself (StakFit.splashFadesItself: a large screen's
 * one-column frame narrower than the window), its page puts its own fade's alpha here - the State, read only where it
 * is drawn - and StakWindow paints navy over the window beside the frame at 1 minus that alpha: the arriving page's own
 * fade-in, on the same clock, so the glass ball's run-past part leaves as the arriving page covers the rest of it. Navy
 * on the navy beside the frame: it never shows at rest. Provided on a large screen only; null on a phone.
 */
internal val LocalSplashVeil = staticCompositionLocalOf<MutableState<androidx.compose.runtime.State<Float>?>?> { null }

/**
 * The app's root (MainActivity.setContent): measures the window, provides u, and draws the app in its centred
 * frame on navy. While the OS picture-in-picture window is up or being entered, or the article's fullscreen
 * video is up, the fit taken at full size is kept: a phone turned sideways under fullscreen, or the tiny PiP
 * window, must not lay the app out again at another u (scroll places are pixels and would be lost). The kept fit
 * also outlives the fullscreen video until the window has settled ([settled]; review, 2026-11-16).
 */
@Composable
internal fun StakWindow(content: @Composable () -> Unit) {
	BoxWithConstraints(modifier = Modifier.fillMaxSize().background(StakColors.Bg)) {
		// A phone or a large screen: StakOrientation's test, on the DISPLAY. Asked again when the configuration
		// changes (a fold, a resize, another display): the activity handles those itself, so nothing else would.
		val activity = LocalContext.current.findActivity()
		val configuration = LocalConfiguration.current
		val large = remember(activity, configuration) { activity != null && StakOrientation.largeScreen(activity) }
		// On a large screen the fit is taken on the window less a tappable bottom system bar; a phone passes 0 and
		// measures exactly as before (StakTest size walk, 2026-11-16).
		val measured = StakFit.of(constraints.maxWidth, constraints.maxHeight, LocalDensity.current.density, if (large) windowBottomBlockPx() else 0)
		val kept = remember { arrayOfNulls<StakFit>(1) }
		val frozen = com.stak.demo.ui.news.NewsPip.inPip || com.stak.demo.ui.news.NewsPip.entering || StakOrientation.fullscreen
		// Leaving the fullscreen video from landscape: the freeze used to end with the video, while the phone was
		// still turning back, and the article was laid out once at the landscape fit (u 0.487 on a 411 dp phone) -
		// which clamps a deep scroll place for good. The kept fit now stays until the window has settled, or 1.5 s
		// (review, 2026-11-16). Every way out of fullscreen ends here: the glyph, Back, the PiP glyph, the clip's end.
		val held = kept[0]
		val settling = StakOrientation.settling
		// The rotation lock is asked only while a large screen settles (finish brief 3, A3): a phone never reads it.
		val turning = settling && held != null && !settled(measured, held, large, rotationLocked = large && activity != null && StakOrientation.rotationLocked(activity))
		val fit = held?.takeIf { frozen || turning } ?: measured.also { kept[0] = it }
		if (settling) {
			if (!turning) SideEffect { StakOrientation.settling = false }
			// A window that never comes back (multi-window, a resize under the video) cannot hold the old fit for ever.
			LaunchedEffect(Unit) {
				delay(SETTLE_TIMEOUT_MS)
				StakOrientation.settling = false
			}
		}
		val layer = remember { mutableStateOf<(@Composable () -> Unit)?>(null) }
		val splashBleed = remember { mutableStateOf(false) }
		val splashVeil = remember { mutableStateOf<androidx.compose.runtime.State<Float>?>(null) }
		// The splash bleeds on a large screen only (StakFit.splashRunsPast): a phone gets none and clips as before.
		CompositionLocalProvider(
			LocalFigmaUnit provides fit.u, LocalStakFit provides fit, LocalWindowLayer provides layer,
			LocalSplashBleed provides (if (large) splashBleed else null),
			LocalSplashVeil provides (if (large) splashVeil else null),
		) {
			Box(
				modifier = Modifier
					.align(Alignment.TopCenter)
					.requiredWidth(fit.frameWidth)
					// The frame's height, not the window's: on a large screen it ends above a tappable taskbar and
					// the navy shows behind the bar. On a phone the two are one number (StakTest size walk, 2026-11-16).
					.requiredHeight(fit.frameHeight)
					// A column narrower than the window clips: page slides and flying cards stop at its edge, as
					// they stop at a phone's screen edge. A phone-wide frame needs no clip (today's drawing). A frame
					// that ends above a taskbar clips too: nothing of the app is drawn in the bar's band.
					// Except while the 00 Splash is up on a large screen's one-column frame narrower than the window
					// (owner, 2026-11-21: "Let it run past"; LocalSplashBleed, StakFit.splashRunsPast): its glass ball
					// then runs past the column to the window's edge. A phone's frame keeps the clip it had, one under
					// "shrink" too.
					// The clip is read in the layer's own block, which first runs when the frame is placed - after the
					// splash's first composition has said so - so the first Compose frame is already the unclipped one
					// that PreSplashView draws. A two-column frame keeps its clip: the ball stays 54u inside it.
					.then(
						if (fit.frameWidth < maxWidth || fit.bottomBlock > 0.dp) {
							if (!fit.wide && fit.splashRunsPast(large)) Modifier.graphicsLayer { clip = !splashBleed.value } else Modifier.clipToBounds()
						} else {
							Modifier
						},
					)
					// The taskbar's band is already outside the frame, so it comes off the insets inside it: the tab
					// bar's band under its 86u, the sheets' keyboard lift and every other inset reader get only what
					// is left - nothing, under a taskbar. Without a band (every phone) no modifier is added.
					.then(if (fit.bottomBlock > 0.dp) Modifier.consumeWindowInsets(PaddingValues(bottom = fit.bottomBlock)) else Modifier),
			) { content() }
			// X2 (lead, finish brief 5, 2026-11-22): the veil beside a one-column frame while the splash fades itself
			// (LocalSplashVeil). Composed with the splash's page, it paints from the dissolve's first frame on; the alpha is
			// read in the draw block alone, so each frame redraws this box and recomposes nothing. The frame's edges are its
			// own pixels: Alignment.TopCenter rounds the free width's half as PreSplashPlacement.centred does.
			splashVeil.value?.let { fade ->
				Box(
					modifier = Modifier.fillMaxSize().drawBehind {
						val alpha = 1f - fade.value
						if (alpha > 0f) {
							val frame = fit.frameWidth.roundToPx()
							val left = com.stak.demo.ui.onboarding.PreSplashPlacement.centred(size.width.roundToInt(), frame)
							val right = left + frame
							drawRect(StakColors.Bg, topLeft = Offset.Zero, size = Size(left.toFloat(), size.height), alpha = alpha)
							drawRect(StakColors.Bg, topLeft = Offset(right.toFloat(), 0f), size = Size(size.width - right, size.height), alpha = alpha)
						}
					},
				)
			}
			layer.value?.invoke()
		}
	}
}

/** How long the kept fit may outlive the fullscreen video while the window has not settled (review, 2026-11-16). */
private const val SETTLE_TIMEOUT_MS = 1_500L

/**
 * Has the window settled after the fullscreen video (review, 2026-11-16)? Yes when the measured fit is the kept
 * one again. On a phone, also as soon as the window is upright again: the portrait lock turns it back. On a large
 * screen, also whenever the window is not the kept fit's window: the base orientation there is the user's own, a
 * tablet turned under the video stays turned, and there is no turn back to wait out - so only the system bars'
 * return is bridged there (the same window, the taskbar's band not yet back).
 * That holds while the tablet's auto-rotate is on. With its rotation LOCKED (StakOrientation.rotationLocked) the
 * base orientation (FULL_USER, StakOrientation.base) does turn it back to the locked side when the video lets go,
 * so there the kept window is waited for, as a phone waits for upright (finish brief 3, lead ruling A3,
 * 2026-11-16): nothing but the kept fit itself counts as settled, and the same 1.5 s limit ends the wait for a
 * window that never comes back. Before, such a tablet - turned under the video - was laid out once at the turned
 * window's fit while it turned back, which can clamp a deep scroll place (the review of finish brief 2 found it by
 * reading; not yet seen on a device). A phone's rule does not read the lock at all.
 */
internal fun settled(measured: StakFit, kept: StakFit, large: Boolean, rotationLocked: Boolean): Boolean = when {
	measured == kept -> true
	large && rotationLocked -> false
	large -> measured.windowWidth != kept.windowWidth || measured.windowHeight != kept.windowHeight
	else -> measured.windowHeight > measured.windowWidth
}

/**
 * The tappable bottom system bar this LARGE screen keeps outside the phone frame, in px (the rule is
 * StakOrientation.bottomBlockPx; StakTest size walk, 2026-11-16). The values are the window's own insets, as its
 * root view holds them: they are there before the app's first composition, so the Compose splash opens at
 * PreSplashView's unit, and they are the settled ones. Compose's inset values trail them - zeros until the first
 * dispatch, every in-between height while the system bars slide in or out, which would fit the whole app again
 * frame by frame. They are snapshot state, though: reading them here is what recomposes this when the window's
 * insets change, and they stand in for a view that has no window.
 */
@Composable
private fun windowBottomBlockPx(): Int {
	val view = LocalView.current
	val density = LocalDensity.current
	val tappable = WindowInsets.tappableElement.getBottom(density)
	val navigation = WindowInsets.navigationBars.getBottom(density)
	return StakOrientation.bottomBlockPx(view) ?: StakOrientation.bottomBlockPx(tappable, navigation, density.density)
}

private fun Context.findActivity(): Activity? = when (this) {
	is Activity -> this
	is ContextWrapper -> baseContext.findActivity()
	else -> null
}

/**
 * Owner pick (2026-11-16, "yes"): phones are locked to portrait; a display whose smallest width is 600 dp or more
 * (a tablet, an open foldable, a desktop display) turns with the user. Both are asked for here, in code: the
 * manifest's nosensor only starts the activity in the display's natural orientation (finish brief 3, A1,
 * 2026-11-17). Android 16 does the same on its own for an app targeting SDK 36; this makes every API level agree.
 * Decided on the DISPLAY (maximum window metrics), not the window: a small free-form or split window on a tablet
 * must not ask for portrait.
 * Mirrors ios OrientationLock.swift (AppDelegate's mask; Info.plist's ~ipad list).
 */
internal object StakOrientation {
	private var fullscreenState by mutableStateOf(false)

	/** True while the article's fullscreen video holds the orientation (FULL_SENSOR) - and StakWindow's fit. */
	var fullscreen: Boolean
		get() = fullscreenState
		set(value) {
			if (value == fullscreenState) return
			// Set in the same breath as the flag, so no composition can see the video gone and the hold not yet up.
			settling = !value
			fullscreenState = value
		}

	/**
	 * True from the moment the fullscreen video lets go until StakWindow has seen the window settle, or 1.5 s:
	 * the kept fit holds meanwhile, so a phone still turning back to portrait never lays the article out at the
	 * landscape fit and loses its scroll place (review, 2026-11-16). StakWindow clears it.
	 */
	var settling by mutableStateOf(false)

	fun largeScreen(activity: Activity): Boolean {
		val density = activity.resources.displayMetrics.density
		val smallest = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
			val b = activity.windowManager.maximumWindowMetrics.bounds
			minOf(b.width(), b.height()) / density
		} else {
			activity.resources.configuration.smallestScreenWidthDp.toFloat()
		}
		return smallest >= 600f
	}

	/**
	 * Portrait on a phone; on a large screen the user's own orientation, asked for as FULL_USER: their rotation choice
	 * - auto-rotate, or the rotation they locked - in all four directions, the twin of the iPad's four orientations.
	 * An explicit value on purpose, never UNSPECIFIED (StakTest walk, 2026-11-16): Theme.STAK is a translucent window
	 * on Android 12 and later (res/values-v31/themes.xml, the owner's no-launch-window ruling of 2026-09-07), and
	 * Android 13 and 14 take an UNSPECIFIED request only from an activity whose STYLE fills its parent (AOSP
	 * WindowContainer.getOrientation: `wc.providesOrientation() || orientation != SCREEN_ORIENTATION_UNSPECIFIED`;
	 * ActivityRecord.providesOrientation is mStyleFillsParent, which setTranslucent(false) does not change). So there
	 * the UNSPECIFIED this used to ask for was never used: the display kept the portrait the manifest asked for then
	 * until another app had been in front - a live change from phone size to a large landscape display stayed in
	 * portrait, and a cold start at tablet size could come up portrait and stay so for minutes. Android 12, 12L and
	 * 15 also read what setTranslucent(false) changes (fillsParent(); `mStyleFillsParent || mOccludesParent`) and took
	 * the old request once the first frame was up (review, 2026-11-16: the AOSP release branches of 12 to 15, read
	 * that day). An explicit value is taken from any visible activity on every one of them.
	 * A phone's answer is PORTRAIT, and it is this request that locks a phone now: the manifest asks for nosensor,
	 * the display's natural orientation (finish brief 3, A1, 2026-11-17), which on a phone is portrait already - so
	 * the request turns nothing, and from then on the phone stays upright whatever the sensor or another app does.
	 * Except in a dock: in a car dock, or a desk dock before Android 14, AOSP's default settings let the dock's
	 * sensor rotation stand until this request arrives (the manifest comment; reported to the lead 2026-11-21).
	 */
	fun base(activity: Activity): Int = baseFor(largeScreen(activity))

	/** [base] for a screen already known to be a large one or a phone's: the decision alone, without an activity. */
	fun baseFor(large: Boolean): Int =
		if (large) ActivityInfo.SCREEN_ORIENTATION_FULL_USER else ActivityInfo.SCREEN_ORIENTATION_PORTRAIT

	/**
	 * Has the user locked the rotation - auto-rotate off (finish brief 3, A3, 2026-11-16)? FULL_USER then pins a large
	 * screen to the locked side, and leaving the fullscreen video turns it back there ([settled] waits that turn out).
	 * The system setting is read as the platform's own rotation policy reads it (AOSP DisplayRotation: the user
	 * rotation mode is free only when Settings.System.ACCELEROMETER_ROTATION is not 0, and a missing value counts
	 * as 0). A setting that cannot be read is taken as not locked: the rule of before.
	 */
	fun rotationLocked(context: Context): Boolean =
		runCatching { rotationLocked(Settings.System.getInt(context.contentResolver, Settings.System.ACCELEROMETER_ROTATION, 0)) }.getOrDefault(false)

	/** The same from the setting's value: 0 is locked, anything else follows the sensor. */
	fun rotationLocked(accelerometerRotation: Int): Boolean = accelerometerRotation == 0

	/**
	 * Asks for the base orientation, unless the fullscreen video holds it. First, on a large screen, the window is
	 * let under the display cutout ([cutout]). That cures the letterbox beside a cutout and nothing else: the turn
	 * itself comes from [base]'s explicit value (StakTest walk, 2026-11-16).
	 * A request that already stands is not sent again. The activity starts with the manifest's nosensor, so the
	 * first call (MainActivity.onCreate) does send one - PORTRAIT on a phone, FULL_USER on a large screen - and a
	 * later call sends again only when another request stands by then: after the fullscreen video, or when a fold
	 * turns a large screen into a phone's or back (finish brief 3, A1, 2026-11-17: under the manifest's old
	 * "portrait" a phone's first call sent nothing).
	 */
	fun apply(activity: Activity) {
		cutout(activity)
		if (fullscreen) return
		val target = base(activity)
		if (activity.requestedOrientation != target) activity.requestedOrientation = target
	}

	/** Each window's own cutout mode, as the theme left it: what a phone keeps, and gets back after a fold. */
	private val ownCutoutModes = java.util.WeakHashMap<Window, Int>()

	/**
	 * A LARGE screen's window reaches under the display cutout: ALWAYS from Android 11, SHORT_EDGES on Android 9
	 * and 10 (StakTest size walk, 2026-11-16, Android 14 and older). Left at the theme's default mode, a landscape
	 * window on a large screen with a cutout was letterboxed beside it (letterboxReason=DISPLAY_CUTOUT). The mode
	 * cures that letterbox and only that: the live change from phone size to tablet size that stayed in portrait on
	 * the same walk had another cause - an UNSPECIFIED request, which Android 13 and 14 do not take from an activity
	 * of translucent style ([base]). A phone's window keeps its own mode exactly - its
	 * fullscreen video look is the owner's ruling (2026-09-05) - and a window that was large gets that mode back
	 * when a fold makes it a phone's. Set in code only: no theme or manifest change. Android 15 and later already
	 * read every mode as ALWAYS for an app that targets SDK 35 or more.
	 */
	private fun cutout(activity: Activity) {
		if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return
		val window = activity.window ?: return
		val attributes = window.attributes
		if (largeScreen(activity)) {
			val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
				WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_ALWAYS
			} else {
				WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES
			}
			if (attributes.layoutInDisplayCutoutMode == mode) return
			if (window !in ownCutoutModes) ownCutoutModes[window] = attributes.layoutInDisplayCutoutMode
			attributes.layoutInDisplayCutoutMode = mode
			window.attributes = attributes
		} else {
			val own = ownCutoutModes.remove(window) ?: return
			if (attributes.layoutInDisplayCutoutMode == own) return
			attributes.layoutInDisplayCutoutMode = own
			window.attributes = attributes
		}
	}

	/**
	 * The tappable bottom system bar that stays outside the phone frame on a large screen, in px: the taller of
	 * the tappable-element inset and a navigation-bar inset of 40 dp or more (StakTest size walk, 2026-11-16). A
	 * taskbar with buttons answers both - 60 dp at StakTest's tablet sizes. Under gesture navigation the taskbar is
	 * transient and insets nothing tappable, and its handle is a navigation-bar inset under 40 dp: 0, and the tab
	 * bar keeps its gesture band, as on a phone. Asked on a large screen only: a phone's band is always 0.
	 */
	fun bottomBlockPx(tappablePx: Int, navigationPx: Int, density: Float): Int =
		maxOf(tappablePx, if (navigationPx / density >= 40f) navigationPx else 0)

	/**
	 * The same from the insets of the window [view] is in - the settled values, there as soon as the view has a
	 * window (PreSplashView asks before Compose exists). Null: no window yet.
	 */
	fun bottomBlockPx(view: View): Int? {
		val insets = ViewCompat.getRootWindowInsets(view) ?: return null
		return bottomBlockPx(
			tappablePx = insets.getInsets(WindowInsetsCompat.Type.tappableElement()).bottom,
			navigationPx = insets.getInsets(WindowInsetsCompat.Type.navigationBars()).bottom,
			density = view.resources.displayMetrics.density,
		)
	}

	/**
	 * The height that is fitted, in px: the window's less the band (StakFit.of, and PreSplashView's own scale). A
	 * band that would leave nothing - a window caught mid-resize, shorter than its own insets - is not taken out,
	 * so u never reaches 0 because of it. With no band (every phone) it is the window's height itself.
	 */
	fun fittedHeightPx(heightPx: Int, blockPx: Int): Int = if (blockPx in 1 until heightPx) heightPx - blockPx else heightPx
}
