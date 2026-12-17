package com.stak.demo.ui

import android.os.Build
import android.view.accessibility.AccessibilityManager
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.updateTransition
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.indication
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.requiredSizeIn
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.LiveRegionMode
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.liveRegion
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.R
import com.stak.demo.ui.theme.Geist
import kotlinx.coroutines.delay

/**
 * Undo after Unsave (owner pick, 2026-11-15, "3, 4, 5,7 on any": mock-up idea 5, option Undo, not a flip
 * back to Save). Stock detail's two Unsave buttons and a collection's long-press Remove go through [unsave]:
 * it notes what the stock had, runs the three removals Unsave always ran (this run's deck save, My STAK
 * with its saved day, the stock's saved stories), then raises [SaveUndoPill]. [undo] puts back exactly what
 * was noted. The pill shows 4 s (longer when the phone's accessibility timeout asks for it), then the
 * removal stands; a new unsave replaces it. Memory only: a relaunch keeps the removal, and a change of
 * account drops it (Session.applyAccount). The Discover deck's Saved chip keeps its own pill without Undo:
 * the card stays there to save again. Mirrors ios StakDemo/SaveUndo.swift.
 */
object SaveUndo {
	/** What one unsave took away. A plain class: every unsave is its own pill, even for the same stock. */
	class Snapshot(
		val symbol: String,
		/** It was saved in this deck run (DeckSession.saved). */
		val inDeckRun: Boolean,
		/** It was in My STAK. */
		val held: Boolean,
		/** Its place in My STAK's set (-1 when it was not there): the set keeps insertion order. */
		val heldAt: Int,
		/** The epoch day it was saved on this account; null for a save older than the record (the persona's seed). */
		val savedDay: Long?,
		/** The saved stories that saved it: NewsSaves ids whose ticker is the symbol. */
		val storyIds: Set<String>,
		/** The page that ran the unsave, if it stays up: Stock detail turns its CTAs back to the saved block. */
		val onUndo: (() -> Unit)?,
	)

	/** The unsave the pill offers to undo; null = no pill. */
	var pending by mutableStateOf<Snapshot?>(null)
		private set

	fun unsave(symbol: String, onUndo: (() -> Unit)? = null) {
		val held = MyStakHoldings.tickers
		val snapshot = Snapshot(
			symbol = symbol,
			inDeckRun = symbol in com.stak.demo.ui.discover.DeckSession.saved,
			held = symbol in held,
			heldAt = held.indexOf(symbol),
			savedDay = MyStakHoldings.savedEpochDay(symbol),
			storyIds = com.stak.demo.ui.news.NewsSaves.ids.filter { com.stak.demo.ui.news.NewsArticleFeed.tickerOf(it) == symbol }.toSet(),
			onUndo = onUndo,
		)
		// The three removals, as Unsave always ran them (Codex audit 2026-09-04; Codex review, PR #167 mirror).
		com.stak.demo.ui.discover.DeckSession.saved = com.stak.demo.ui.discover.DeckSession.saved - symbol
		MyStakHoldings.remove(symbol)
		com.stak.demo.ui.news.NewsSaves.removeStories(symbol)
		pending = snapshot
	}

	/** Undo: exactly what the unsave took away comes back, and the pill goes with no second toast. */
	fun undo() {
		val s = pending ?: return
		if (s.inDeckRun) com.stak.demo.ui.discover.DeckSession.saved = com.stak.demo.ui.discover.DeckSession.saved + s.symbol
		if (s.held) MyStakHoldings.restore(s.symbol, s.savedDay, s.heldAt)
		com.stak.demo.ui.news.NewsSaves.restore(s.storyIds)
		pending = null
		s.onUndo?.invoke()
	}

	/** The pill's time ran out: the removal stands. A newer unsave is left alone. */
	fun expire(snapshot: Snapshot) {
		if (pending === snapshot) pending = null
	}

	/** A change of account never carries the last account's pill. */
	fun reset() {
		pending = null
	}
}

/** The chip colour of the deck toast (1:1965, rgb(36,43,61)), nearly opaque here because the pill sits on any page. */
private val UndoPillBg = Color(0xFF242B3D).copy(alpha = 0.92f)
private val UndoTeal = Color(0xFF69B3CA)

/**
 * The "Removed from My STAK" pill with Undo (owner pick, 2026-11-15: mock-up idea 5; picture of record
 * claude.ai/artifact/5CsBquWyuBKN1CVqfeBeps). StakRoot draws it above every page, so it shows on the page
 * the Unsave lands on: centred, status bar + 78u from the top, 39u tall, radius 18u, side padding 16u, the
 * outline bookmark 17u, gap 9u, "Removed from My STAK" (Geist Medium 12u, white), gap 16u, "Undo" (Geist
 * SemiBold 12u, #69B3CA). Undo is its own button with a 48dp hit area around the word that moves no glyph.
 * Screen readers hear the pill as a polite live region and reach Undo as a button. `visible` = false (the
 * account lock is up) hides it while its time keeps running. M7 (owner, 2026-11-21: "All of them" to option 15, "Soft
 * fades instead of hard cuts inside pages: loading screens, the toast and the Undo pill"; lead, finish brief 5): it
 * fades in over 150 ms and out over 200 ms ([UndoPillFade]); its 4 s and its place are unchanged. Mirrors ios
 * StakDemo/SaveUndo.swift.
 */
@Composable
internal fun SaveUndoPill(visible: Boolean = true) {
	val pending = SaveUndo.pending
	val context = LocalContext.current
	if (pending != null) {
		// 4 s, or the longer time the phone's accessibility settings ask for (owner pick, 2026-11-15); then the
		// removal stands. Keyed by the snapshot: a new unsave starts its own 4 s.
		LaunchedEffect(pending) {
			val manager = context.getSystemService(AccessibilityManager::class.java)
			val ms = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q && manager != null) {
				manager.getRecommendedTimeoutMillis(4000, AccessibilityManager.FLAG_CONTENT_TEXT or AccessibilityManager.FLAG_CONTENT_CONTROLS)
			} else {
				4000
			}
			delay(ms.toLong())
			SaveUndo.expire(pending)
		}
	}
	// The account lock hides it at once, as before, so Undo never acts from behind the gate - not even mid-fade.
	if (!visible) return
	// M7: the pill on show. A new unsave over a shown pill keeps it up (its own 4 s above); the pill fades only as it
	// comes and as it goes.
	val shown = updateTransition(targetState = pending, label = "undoPill")
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Box(modifier = Modifier.fillMaxSize()) {
		shown.AnimatedVisibility(
			visible = { it != null },
			modifier = Modifier.align(Alignment.TopCenter),
			enter = fadeIn(tween(UndoPillFade.IN_MILLIS, easing = EaseOut)),
			exit = fadeOut(tween(UndoPillFade.OUT_MILLIS, easing = EaseOut)),
		) {
		Row(
			verticalAlignment = Alignment.CenterVertically,
			modifier = Modifier
				.statusBarsPadding()
				.padding(top = (78 * u).dp)
				// The pill swallows its own taps: a touch beside Undo never reaches the page beneath.
				.pointerInput(Unit) { detectTapGestures { } }
				// A shaped fill, not a clip: Undo's 48dp hit area reaches past the pill's 39u.
				.background(UndoPillBg, RoundedCornerShape((18 * u).dp))
				.padding(horizontal = (16 * u).dp)
				.height((39 * u).dp)
				.semantics(mergeDescendants = true) { liveRegion = LiveRegionMode.Polite },
		) {
			Image(painterResource(R.drawable.ic_save_bookmark), null, modifier = Modifier.size((17 * u).dp))
			Spacer(modifier = Modifier.width((9 * u).dp))
			Text(
				text = "Removed from My STAK",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp),
				color = Color.White,
			)
			Spacer(modifier = Modifier.width((16 * u).dp))
			val press = remember { MutableInteractionSource() }
			Box(contentAlignment = Alignment.Center) {
				Text(
					text = "Undo",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.SemiBold, fontSize = (12 * u).sp),
					color = UndoTeal,
					// The press fades the word (PressDim) while the hit box below takes the touch; the hit box speaks for it.
					modifier = Modifier.indication(press, com.stak.demo.ui.theme.PressDim).clearAndSetSemantics { },
				)
				Box(
					modifier = Modifier
						.matchParentSize()
						// At least 48dp each way, centred on the word: requiredSizeIn lets the hit box overflow the
						// word's own box, so neither the glyph nor the pill moves.
						.requiredSizeIn(minWidth = 48.dp, minHeight = 48.dp)
						.fillMaxSize()
						.semantics { contentDescription = "Undo" }
						.clickable(
							interactionSource = press,
							indication = null,
							role = Role.Button,
							onClick = { SaveUndo.undo() },
						),
				)
			}
		}
		}
	}
}

/** M7's fades for the Undo pill and the deck toast (lead, finish brief 5): in over 150 ms, out over 200 ms. */
internal object UndoPillFade {
	const val IN_MILLIS = 150
	const val OUT_MILLIS = 200
}
