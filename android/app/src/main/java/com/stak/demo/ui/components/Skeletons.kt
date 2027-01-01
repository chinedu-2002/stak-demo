package com.stak.demo.ui.components

import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.ContentScale
import com.stak.demo.R
import com.stak.demo.ui.theme.StakColors
import kotlinx.coroutines.delay

/**
 * 11 · States — the loading frames (Chinedu_Mobile 1:6057 Home · Loading, 1:6189 Deck · Loading,
 * 1:6360 Stock detail · Loading, 2026-10-07). Each is the authored frame itself, baked from its 2x
 * export with the status bar cropped off (sk_*.png, drawn at the screen's width = the artboard
 * unit) and the tab bar split out so it anchors to the screen bottom like the live bar.
 *
 * WHEN THEY SHOW (demo rule, the file authors no loading motion): the first time a page is
 * opened in a process it warms up behind its skeleton for WARMUP_MILLIS - Home and the deck
 * behind the whole-screen frames (tab bar included), a stock page behind the content frame
 * under its real top bar. Nothing is fetched in this build, so the window is the signal.
 * M9 (owner, 2026-11-21: "All of them" to option 17, "A shorter wait from launch to Home"; lead, finish brief 5):
 * Home's window is 400 ms ([HOME_MILLIS]), the deck's and the stock page's stay WARMUP_MILLIS ([millis]); the
 * first-run Home takes none (X7, StakNavHost's MainShell). M7 (owner, 2026-11-21: "All of them" to option 15, "Soft
 * fades instead of hard cuts inside pages: loading screens, the toast and the Undo pill"; lead, finish brief 5): when
 * the window closes the frame crossfades out over 200 ms ([FADE_MILLIS]) - the page beneath is already drawn, so the
 * content comes in as the skeleton goes - where it used to vanish in one frame.
 * Mirrors ios Components/Skeletons.swift.
 */
object Warmup {
	const val HOME = "home"
	const val DECK = "deck"
	const val STOCK = "stock"
	const val WARMUP_MILLIS = 700L
	/** Home · Loading's window since M9 (2026-11-21): 400 ms. */
	const val HOME_MILLIS = 400L
	/** M7 (2026-11-21): the frame's crossfade out, after its window. */
	const val FADE_MILLIS = 200
	private val done = mutableSetOf<String>()

	fun pending(key: String): Boolean = key !in done
	/** The warm-up is spent; since M11 its frame's pictures leave the decoded-bitmap cache too (StakBitmaps.release). */
	fun finish(key: String) {
		done += key
		StakBitmaps.release(pictures(key))
	}

	/** How long [key]'s page warms up behind its frame (M9): Home 400 ms, the deck and a stock page 700 ms. */
	fun millis(key: String): Long = if (key == HOME) HOME_MILLIS else WARMUP_MILLIS

	/**
	 * M11 (owner, 2026-11-21: "All of them" to option 2; lead, finish brief 5): the pictures of [key]'s frame - decoded
	 * ahead by the splash (StakBitmapPlan.launch) for their one showing, let go by [finish].
	 */
	fun pictures(key: String): List<Int> = when (key) {
		HOME -> listOf(R.drawable.sk_home, R.drawable.sk_home_tabbar)
		DECK -> listOf(R.drawable.sk_deck, R.drawable.sk_deck_tabbar)
		STOCK -> listOf(R.drawable.sk_stock)
		else -> emptyList()
	}
}

/** Covers its parent with `skeleton` until the page's warm-up window closes, then crossfades it out (M7); nothing once it has. */
@Composable
fun WarmupOverlay(key: String, skeleton: @Composable () -> Unit) {
	var show by remember { mutableStateOf(Warmup.pending(key)) }
	if (!show) return
	val fade = remember { Animatable(1f) }
	LaunchedEffect(Unit) {
		delay(Warmup.millis(key))
		Warmup.finish(key)
		// M7: out over 200 ms on the house fade curve; a page left during the fade has spent its warm-up already.
		fade.animateTo(0f, tween(Warmup.FADE_MILLIS, easing = EaseOut))
		show = false
	}
	Box(modifier = Modifier.fillMaxSize().graphicsLayer { alpha = fade.value }.background(StakColors.Bg)) { skeleton() }
}

/** Home · Loading (1:6057): the greeting, mood deck, why-card and banner placeholders over the skeleton tab bar. */
@Composable
fun HomeLoadingSkeleton() = BakedSkeleton(content = R.drawable.sk_home, tabBar = R.drawable.sk_home_tabbar)

/** Deck · Loading (1:6189): the Discover header, ring, queue slabs, gesture hint and CTA ghosts over the skeleton tab bar. */
@Composable
fun DeckLoadingSkeleton() = BakedSkeleton(content = R.drawable.sk_deck, tabBar = R.drawable.sk_deck_tabbar)

/** Stock detail · Loading (1:6360): everything under the real top bar - price hero, chart, modules, CTAs. */
@Composable
fun StockDetailLoadingSkeleton() = BakedSkeleton(content = R.drawable.sk_stock, tabBar = null, statusBar = false)

// M11 (2026-11-21): both pictures come from the decoded-bitmap cache the splash filled (StakBitmaps) - the same
// BitmapPainter painterResource gave, without its decode in the first frame of the page's push, dissolve or tab hop.
@Composable
private fun BakedSkeleton(content: Int, tabBar: Int?, statusBar: Boolean = true) {
	Column(modifier = Modifier.fillMaxSize().then(if (statusBar) Modifier.statusBarsPadding() else Modifier)) {
		Image(
			painter = StakBitmaps.painter(content),
			contentDescription = "Loading",
			contentScale = ContentScale.FillWidth,
			alignment = Alignment.TopCenter,
			modifier = Modifier.fillMaxWidth().weight(1f).clipToBounds(),
		)
		if (tabBar != null) {
			Box(modifier = Modifier.fillMaxWidth().background(Color(0xFF060C1D)).navigationBarsPadding()) {
				Image(painter = StakBitmaps.painter(tabBar), contentDescription = null, contentScale = ContentScale.FillWidth, modifier = Modifier.fillMaxWidth())
			}
		}
	}
}
