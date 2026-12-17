package com.stak.demo.ui.discover

import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxScope
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableDoubleStateOf
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.Saver
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.SizeTransform
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.updateTransition
import androidx.compose.runtime.rememberUpdatedState
import com.stak.demo.ui.components.StakSpring
import com.stak.demo.ui.components.detectVerticalDragsWithLift
import com.stak.demo.ui.components.rememberSheetDrag
import com.stak.demo.ui.components.sheetScrim
import com.stak.demo.ui.components.sheetSurface
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.zIndex
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.nativeCanvas
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.StrokeJoin
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.layout.layout
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.heading
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.TextUnit
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.R
import com.stak.demo.ui.onboarding.drawFeelRing
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors
import kotlin.math.roundToInt
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

/** Palette of the CHINEDU "04 · Discover" frames. */
private object Disc {
	val SheetBg = Color(0xFF181F30)
	val Muted = Color(0xFF819ABB)
	val Faint = Color(0xFF5C6B85)
	val Body = Color(0xFFC8D2E0)
	val Teal = Color(0xFF69B3CA)
	val Green = Color(0xFF2FD08A)
	/** Down moves on a ticket (Codex parity audit 2026-09-04) - the Simulate red. */
	val Red = Color(0xFFFF5A6A)
	val ChipBg = Color(0xFF242B3D)
	val Divider = Color(0xFF2A3346)
	val BadgeInk = Color(0xFF9EADC7)
	val TipBg = Color(0x1A69B3CA)
	// #FFFFFF @ 9% - the Save pill on BOTH Discover frames (DE-STAK 1:2048,
	// CHINEDU 1:1759). 882ee783's "authored 15%" no longer reads anywhere
	// (user crop, 2026-09-04).
	val SaveChipBg = Color(0x17FFFFFF)
	val AmountBg = Color(0xFF0B1430)
	val AmountBorder = Color(0x1FFFFFFF)
	val AmountInk = Color(0xFFDCE7F7)
	val AmountSelBg = Color(0xFF0F2A38)
	val AmountSelBorder = Color(0xFF5DA8BF)
	val AmountSelInk = Color(0xFFA6E4F7)
	val BrightInk = Color(0xFFF2F6FC)
}

/** Down moves in red (owner, 2026-11-15): a value that starts with ▼, ↓ or "-" takes Disc.Red; every other one stays green. */
private fun moveColor(value: String): Color =
	if (value.startsWith("▼") || value.startsWith("↓") || value.startsWith("-")) Disc.Red else Disc.Green

private val CtaGradient = Brush.verticalGradient(
	0.0889f to Color(0xFFA6E4F7),
	0.3919f to Color(0xFF5DA8BF),
	0.7255f to Color(0xFF3C98B4),
	1f to Color(0xFF3C98B4),
)
private val CtaBorder = androidx.compose.ui.graphics.Brush.verticalGradient(
	0f to Color(0xA1659EAD),
	1f to Color(0x6E16363F),
)

/** A practice-buy ticket's stock values (Buy NVDA? 1:2159 / Buy AAPL? 1:3423). */
internal data class BuySpec(
	val title: String,
	val badge: String,
	val name: String,
	val priceLine: String,
	val change: String,
	val cashBefore: String,
	val cashAfter: String,
	val shares: String,
	val symbol: String,
) {
	/** "$122.10 today" -> 122.10: the price the paper order fills at. */
	val price: Double get() = priceLine.substringBefore(' ').removePrefix("$").replace(",", "").toDoubleOrNull() ?: 0.0

	/**
	 * Codex audit (2026-09-04): the ticket's shares and cash-after follow the
	 * chosen amount instead of the baked $25 strings. The authored $25 tickets
	 * round-trip byte-identically (25/122.10 -> 0.2048, 25/229.35 -> 0.1090,
	 * 25/178.90 -> 0.1397, 25/28.40 -> 0.8803, 25/947.20 -> 0.0264; $8,800 - 25
	 * -> $8,775.00), so the frames (1:1970 / 85:1205 et al) still render exact.
	 * `cash` is the live paper balance the ticket opened on (Simulate audit,
	 * same day): "Cash available" before and after both follow it.
	 */
	fun withAmount(amount: Double, cash: Double): BuySpec = copy(
		shares = String.format(java.util.Locale.US, "%.4f", if (price > 0.0) amount / price else 0.0),
		cashBefore = "$" + String.format(java.util.Locale.US, "%,.2f", cash),
		cashAfter = "$" + String.format(java.util.Locale.US, "%,.2f", cash - amount),
	)
}

internal val NVDA_BUY = BuySpec("Buy NVDA?", "N", "NVIDIA Corp", "$122.10 today", "\u25b2 2.4%", "$8,800.00", "$8,775.00", "0.2048", "NVDA")
internal val AAPL_BUY = BuySpec("Buy AAPL?", "A", "Apple", "$229.35 today", "\u25b2 1.2%", "$8,800.00", "$8,775.00", "0.1090", "AAPL")
internal val GOOGL_BUY = BuySpec("Buy GOOGL?", "G", "Alphabet", "$178.90 today", "\u25b2 0.8%", "$8,800.00", "$8,775.00", "0.1397", "GOOGL")

/**
 * Codex audit (2026-09-04): the deck's Practice buy serves the FRONT card's
 * ticket (NVDA / AAPL / GOOGL into the 1:1970 template); an unknown symbol
 * falls back to the frame's NVDA. Mirrors ios/StakDemo/Discover/DiscoverView.swift.
 */
internal fun buySpecFor(symbol: String): BuySpec = listOf(NVDA_BUY, AAPL_BUY, GOOGL_BUY).firstOrNull { it.symbol == symbol } ?: NVDA_BUY

// A BuySpec is not Saveable - a raised deck ticket survives by its symbol
// and is re-served from buySpecFor on restore (like SimBuySpecSaver).
internal val DiscoverBuySpecSaver: Saver<BuySpec?, String> = Saver(
	save = { it?.symbol },
	restore = { buySpecFor(it) },
)

/**
 * Codex audit (2026-09-04): the end-of-deck "Bought" (1:2330) counts the
 * practice orders THIS deck run filled - the shell's Discover ticket
 * reports each fill here (the Simulate / Stock Detail tickets do not).
 * Reset with the deck.
 */
internal object DeckSession {
	/**
	 * The whole run lives here, not in the screen's remember state
	 * (review, 2026-09-04): the Discover page leaves composition on every
	 * tab hop - Confirm -> "View in My STAK" -> back to the deck - and a
	 * screen-local `seen` would restart the deck while `bought` kept
	 * counting. One lifetime, one reset. Persisted per day (product audit,
	 * 2026-09-05): a relaunch resumes today's run, tomorrow lands a new deck.
	 */
	private val seenState = mutableIntStateOf(0)
	private val savedState = mutableStateOf(setOf<String>())
	private val boughtState = mutableIntStateOf(0)
	/** Where the run is in the cards still on the deck - swipes move it, a save-driven removal does not (Codex review, PR #166). */
	private val cursorState = mutableIntStateOf(0)
	/** The day streak (owner pick, 2026-11-15: mock-up idea 3): the stored count and the last day it counted. */
	private val streakState = mutableIntStateOf(0)
	// Every write counts as a change, as iOS's @Published does (review, 2026-11-16): load() on a new day then
	// makes Home read currentStreak() against the new date. With the default policy an unchanged day string
	// was no change, so after a day with no swipe and no other deck change Home kept "{n}-day streak, keep it
	// going today" for a streak already broken.
	private val streakDayState = mutableStateOf<String?>(null, androidx.compose.runtime.neverEqualPolicy())
	/**
	 * P9 (owner pick 2026-11-16): the pill the deck owes after this swipe - "Daily goal done". P12's "Day 1 of your
	 * streak" pill is REMOVED (owner, 2026-11-21: "I dont like how i will be swiping down on stock card and it is showing
	 * streak days remove that"); the streak itself still counts for Home's Go to Deck line.
	 */
	private var goalPending = false

	var seen: Int
		get() = seenState.intValue
		set(value) {
			// The run's first swipe counts the day for the streak (owner pick, 2026-11-15: mock-up idea 3).
			val firstSwipe = seenState.intValue == 0 && value >= 1
			// P9: this swipe reaches the daily goal (only swipes reach this setter; load and restart write the state).
			val goalReached = goalReachedBy(value)
			seenState.intValue = value
			persist()
			if (firstSwipe) countStreakDay()
			if (goalReached) {
				com.stak.demo.ui.StakStore.putString("deck.goal_day", runDay)
				goalPending = true
			}
		}
	var saved: Set<String>
		get() = savedState.value
		set(value) { savedState.value = value; persist() }
	var bought: Int
		get() = boughtState.intValue
		set(value) { boughtState.intValue = value; persist() }
	var cursor: Int
		get() = cursorState.intValue
		set(value) { cursorState.intValue = value; persist() }

	/** "Swipe today's deck again" and the tab re-tap from the end. */
	fun restart() {
		runDay = today()
		seenState.intValue = 0
		savedState.value = emptySet()
		boughtState.intValue = 0
		cursorState.intValue = 0
		persist()
	}

	private fun today(): String = java.time.LocalDate.now().toString()

	/**
	 * The day this run belongs to, set where a run starts (load, restart). Every write stores THIS
	 * day, so a swipe after midnight no longer relabels yesterday's run as today's, and
	 * refreshDay() swaps the run once the date moves on (owner, 2026-11-15: the deck renews each morning).
	 */
	private var runDay: String = today()

	/**
	 * A later day starts the day's deck without a relaunch (audit 2026-09-07). Discover and Home
	 * call it on every resume too (owner, 2026-11-15), so a deck finished last night turns over
	 * when the app comes back the next morning, still in memory.
	 */
	fun refreshDay() {
		if (runDay != today()) load()
	}

	/** Today's run, if one was saved; otherwise a fresh deck. */
	fun load() {
		val store = com.stak.demo.ui.StakStore
		runDay = today()
		if (store.getString("deck.day") == runDay) {
			seenState.intValue = store.getInt("deck.seen", 0)
			savedState.value = store.getSet("deck.saved") ?: emptySet()
			boughtState.intValue = store.getInt("deck.bought", 0)
			cursorState.intValue = store.getInt("deck.cursor", 0)
		} else {
			seenState.intValue = 0
			savedState.value = emptySet()
			boughtState.intValue = 0
			cursorState.intValue = 0
		}
		// The day streak sits beside the run, per account (owner pick, 2026-11-15: mock-up idea 3).
		streakState.intValue = store.getInt("deck.streak", 0)
		streakDayState.value = store.getString("deck.streak_day")
		// A pill owed to the last account or the last day is never shown to this one (P9).
		goalPending = false
	}

	/**
	 * The day streak Home's Go to Deck line shows (owner pick, 2026-11-15: mock-up idea 3): the stored
	 * count while its last counted day is today or yesterday, else 0 - a missed day ends it.
	 */
	fun currentStreak(): Int {
		val last = streakDayState.value ?: return 0
		val now = java.time.LocalDate.now()
		return if (last == now.toString() || last == now.minusDays(1).toString()) streakState.intValue else 0
	}

	/**
	 * A day counts at its run's FIRST swipe (owner pick, 2026-11-15, "on any": the first swipe, not the
	 * finished deck), when seen goes 0 -> 1 for [runDay]. The day already counted changes nothing, so
	 * restart() on the same day never counts twice; the day after the last counted one adds one; any
	 * other day starts over at 1. A Save tap alone never counts. Stored per account (StakStore):
	 * "deck.streak" and "deck.streak_day" (ISO yyyy-MM-dd, the local date).
	 */
	private fun countStreakDay() {
		val last = streakDayState.value
		if (last == runDay) return
		val dayBefore = java.time.LocalDate.parse(runDay).minusDays(1).toString()
		streakState.intValue = if (last == dayBefore) streakState.intValue + 1 else 1
		streakDayState.value = runDay
		val store = com.stak.demo.ui.StakStore
		store.putInt("deck.streak", streakState.intValue)
		store.putString("deck.streak_day", runDay)
		// P12's "Day 1 of your streak" pill used to be armed here; removed by the owner, 2026-11-21 (see goalPending).
	}

	/**
	 * P9 (owner pick, 2026-11-16): whether moving the run to [next] cards reaches the daily goal - 4 or 8 (12 has the
	 * authored Deck complete page; 0 is none), once a day ("deck.goal_day" holds the day it showed). Pure: the swipe
	 * asks it before it advances, to play success instead of its tick.
	 */
	fun goalReachedBy(next: Int): Boolean {
		val goal = com.stak.demo.ui.UserProfile.dailyGoal
		return (goal == 4 || goal == 8) && next == goal && com.stak.demo.ui.StakStore.getString("deck.goal_day") != runDay
	}

	/** The pill a swipe has earned (Daily goal done); cleared as it is taken. */
	fun takeToast(): DeckToast? = when {
		goalPending -> {
			goalPending = false
			DeckToast.GOAL_DONE
		}
		else -> null
	}

	/**
	 * Home's Go to Deck sentence for today's deck (owner pick, 2026-11-15, "3, 4, 5,7 on any": mock-up idea 3,
	 * "Deck-aware Home, with a streak"). Pure: `seen` is today's run, `streak` the day streak Home shows
	 * ([currentStreak]), `deckEmpty` true when this account's deck has no cards (deckCards()). Before any
	 * swipe with no streak it is the authored line, so the persona's Home stays frame-exact (1:951 / 1:1090).
	 * Home still passes it through CopyLimits.hardSentence(48): the longest real line, "11 cards left today,
	 * day 365 of your streak", is 43 characters. Mirrors ios DiscoverView.swift DeckSession.bannerLine.
	 */
	fun bannerLine(seen: Int, streak: Int, deckEmpty: Boolean): String {
		val left = DECK_SIZE - seen
		val cards = if (left == 1) "1 card" else "$left cards"
		return when {
			seen >= DECK_SIZE || deckEmpty -> "Deck done, fresh cards tomorrow"
			seen == 0 && streak >= 2 -> "$streak-day streak, keep it going today"
			seen == 0 -> "Take your first deck to build your taste"
			streak >= 2 -> "$cards left today, day $streak of your streak"
			else -> "$cards left in today's deck"
		}
	}

	private fun persist() {
		val store = com.stak.demo.ui.StakStore
		store.putString("deck.day", runDay)
		store.putInt("deck.seen", seenState.intValue)
		store.putSet("deck.saved", savedState.value)
		store.putInt("deck.bought", boughtState.intValue)
		store.putInt("deck.cursor", cursorState.intValue)
	}
}

/**
 * Which message the deck's toast pill shows (owner, 2026-11-15); GOAL_DONE (P9) by the owner's pick of 2026-11-16 -
 * the same pill, spot and 2.2 s. P12's DAY_ONE ("Day 1 of your streak") was removed by the owner on 2026-11-21.
 */
internal enum class DeckToast { SAVED, REMOVED, GOAL_DONE }

/**
 * M6 (owner, 2026-11-21: "All of them" to option 7, "Flicks keep your finger's speed on the Discover deck and Home's news
 * cards."; lead, finish brief 5): the swiped card's fly-off leaves at the finger's release speed, never slower than the
 * authored fly-off - tween(280, EaseOut) to 500u, the ghost fading over 300. The commit rule is unchanged (110u, or a
 * 1.2 px/ms flick past 20u), as is the rest pose; the snap-back is the critically damped StakSpring. Pure, for the JVM
 * test (SheetMotionTest). The onboarding practice deck runs the same numbers (user, 2026-09-07: "the practice swipe
 * must be Discover's swipe down, nothing else").
 * A2 (lead ruling, finish brief 5e, 2026-11-22; review G5): the fling half of that commit rule now sees the lift
 * ([flung]) - a swipe that stopped and rested before the finger lifted is no fling. Its threshold is unchanged.
 */
internal object DeckFling {
	/** The fling commit's threshold: a swipe whose fastest event ran faster than this, in px/ms, commits past 20u (2026-09-02). */
	const val FLING_PX_PER_MS = 1.2f

	/**
	 * A2: is this release a fling? As before, when the swipe's fastest event ([maxPxPerMs], each event's own distance
	 * over its own time, so a gesture a starved main thread delivered as one move still counts) beat the threshold - and
	 * now only when the finger had not stopped before it lifted ([rested], DragLift): a card flicked, then held still,
	 * then let go short of the 110u commit distance comes back instead of leaving at the flick it had long finished.
	 */
	fun flung(maxPxPerMs: Float, rested: Boolean): Boolean = maxPxPerMs > FLING_PX_PER_MS && !rested

	/** The authored fly-off: 280 ms on EaseOut. */
	const val FLY_MILLIS = 280

	/** The authored ghost fade beside it: 300 ms. */
	const val FADE_MILLIS = 300

	/** EaseOut, CubicBezierEasing(0, 0, 0.58, 1), leaves at 1 / 0.58 of its average speed. */
	private const val EASE_OUT_START = 1f / 0.58f

	/**
	 * How long the card flies its [remainingPx] when the finger let go at [releasePxPerMs] (down positive): the length at
	 * which EaseOut leaves at the finger's speed, capped at the authored 280 ms, so a slow release flies as before and a
	 * fast one keeps its pace. A release the tracker read as still or upward flies the authored 280 ms.
	 */
	fun flyMillis(remainingPx: Float, releasePxPerMs: Float): Int {
		if (remainingPx <= 0f || releasePxPerMs <= 0f) return FLY_MILLIS
		val atFingerSpeed = EASE_OUT_START * remainingPx / releasePxPerMs
		return atFingerSpeed.roundToInt().coerceIn(1, FLY_MILLIS)
	}

	/** The ghost's fade keeps the authored 300 : 280 to its flight, so it is gone as it lands rather than hanging there. */
	fun fadeMillis(flyMillis: Int): Int = (flyMillis * FADE_MILLIS / FLY_MILLIS.toFloat()).roundToInt()
}

/** One deck card's designed content (art + copy at the front-card scale). */
internal data class DeckCard(
	val artRes: Int,
	val ticker: String,
	val headline: String,
	val price: String,
	val change: String,
	val tip: String,
	val cardTop: Color,
	val artBg: Color,
) {
	/** "NVDA \u00b7 NVIDIA Corp" -> "NVDA" - the routing/holdings symbol. */
	val symbol: String get() = ticker.substringBefore(" \u00b7 ").trim()
}

internal val DECK = listOf(
	DeckCard(
		R.drawable.disc_card_nvda, "NVDA · NVIDIA Corp",
		"Chip demand is outrunning supply, and NVIDIA sets the prices.",
		"$122.10", "▲ 2.4% today", "Chip stocks swing hard. Small stakes, long views.",
		Color(0xFF152A47), Color(0xFF142844),
	),
	DeckCard(
		R.drawable.disc_card_aapl, "AAPL · Apple Inc",
		"Two billion devices, and every one of them keeps paying Apple.",
		"$229.35", "▲ 1.2% today", "Steady giants move slower. Stable stocks often do.",
		// One colour for every card, the Figma front card's (1:1854; owner, 2026-11-15: "make same colour for all cards").
		Color(0xFF152A47), Color(0xFF142844),
	),
	DeckCard(
		R.drawable.disc_card_googl, "GOOGL · Alphabet Inc",
		"Search pays for everything, and nine billion-user products ride behind it.",
		// One authored line (1:2061, 265 wide): the peek-card/tutorial copy
		// "Ad money moves with the economy, so some quarters just drift." runs 315u.
		"$178.90", "▲ 0.8% today", "Ad money tracks the economy. Some quarters drift.",
		// One colour for every card (owner, 2026-11-15), as above.
		Color(0xFF152A47), Color(0xFF142844),
	),
)

/**
 * A run is TWELVE cards cycling the three designed ones - the frame's
 * "1/12" ring and its 12/12 receipt (user, 2026-09-04, DE-STAK 04 ·
 * Discover 1:1916: the authored deck look wins). Every card lookup wraps
 * with `% DECK.size`. Mirrors ios/StakDemo/Discover/DiscoverView.swift.
 * The ring counts the cards SWIPED since owner, 2026-11-21 ("Count
 * swipes: 0/12"): 0/12 and an empty ring before any swipe, 12/12 at the
 * end, the receipt unchanged - so at rest it no longer shows the frame's
 * 1/12, which counted the card you are on.
 */
internal const val DECK_SIZE = 12

/**
 * The designed cards this account has NOT saved in the app: a save recorded on
 * this account (MyStakHoldings.add stamps its day) takes the card off the deck
 * until it is unsaved from My STAK; the persona's seeded holdings carry no day,
 * so its authored deck stands (user, 2026-09-08: a card already in My STAK
 * should not be on Discover, and Save only shows on cards not yet saved).
 */
internal fun deckCards(): List<DeckCard> {
	val held = com.stak.demo.ui.MyStakHoldings.tickers
	// 1:1910 (prototype read 2026-10-07): a card saved in THIS run stays on the deck with its Saved
	// chip until the swipe moves on; it leaves the pool from the next run (restart clears the run).
	val thisRun = DeckSession.saved
	return DECK.filter { it.symbol in thisRun || it.symbol !in held || com.stak.demo.ui.MyStakHoldings.daysSinceSaved(it.symbol) == null }
}

/** The card at a run position over the cards still on the deck (the full design set when none are). */
internal fun deckCardAt(position: Int): DeckCard {
	val cards = deckCards().ifEmpty { DECK }
	return cards[((position % cards.size) + cards.size) % cards.size]
}

/**
 * 04 · Discover — "first run" (CHINEDU 1:1627) with its states: the
 * swipe deck (twelve cards cycling the three designed ones), the Save chip
 * toast (1:1796), the Buy-NVDA practice sheet (1:1970) and the Order
 * filled sheet (85:1205). Swiping down advances the deck and the ring
 * counts along. Practice buy raises the ticket; confirming fills the
 * paper order.
 */
@Composable
internal fun DiscoverScreen(
	resetKey: Int = 0,
	// The tapped card's SYMBOL rides along - the detail page serves that
	// stock, not always AAPL (user, 2026-09-01).
	onLearnMore: (String) -> Unit = {},
	// Codex audit (2026-09-04): the CTA raises the FRONT card's ticket.
	onPracticeBuy: (BuySpec) -> Unit = {},
	// B4 (1:2330 Motion): the end-of-deck CTAs hop tabs via the shell.
	onPracticeBuySaves: () -> Unit = {},
	onReviewSaves: () -> Unit = {},
) {
	// Prototype: tapping the front card itself also opens the Stock Detail.
	// The buy ticket itself is raised by the shell (over the tab bar).
	var seen by DeckSession::seen
	var cursor by DeckSession::cursor
	// THIS deck run's saves: the end-of-deck "Saved" count AND the chip
	// state - the chip follows this run, not My STAK (1:1916 shows Save on
	// NVDA even though My STAK lists it; user, 2026-09-04).
	var savedCards by DeckSession::saved
	// 1:2330: Discover tab re-tap from the end of the deck restarts it - and
	// the run's counters with it. Only a CHANGE of the key counts: the deck is
	// re-composed every time the tab is re-entered, and a key left >0 by an
	// earlier re-tap must not restart a finished deck the user merely came
	// back to from My STAK / Simulate (prototype walk, 2026-09-05: "Review
	// saves in My STAK" -> Discover tab showed 1/12 instead of the kept end;
	// mirrors iOS's onChange(of: resetKey)).
	val initialResetKey = remember { resetKey }
	LaunchedEffect(Unit) { DeckSession.refreshDay() }
	// The deck renews each morning (owner, 2026-11-15): also on every resume, so an end-of-deck
	// receipt left open last night turns over when the app comes back with the page still composed.
	// Today's deck counts as opened while it is on screen (owner, 2026-11-15, round 2): the morning reminder
	// skips the day, or leaves the shade, once the user is here (DeckReminder).
	val context = androidx.compose.ui.platform.LocalContext.current
	androidx.lifecycle.compose.LifecycleEventEffect(androidx.lifecycle.Lifecycle.Event.ON_RESUME) { DeckSession.refreshDay(); com.stak.demo.ui.DeckReminder.deckOpened(context) }
	LaunchedEffect(resetKey) {
		if (resetKey != initialResetKey && seen >= DECK_SIZE) {
			DeckSession.restart()
		}
	}
	// The deck toast: null = hidden, else which message the pill shows (owner, 2026-11-15:
	// unsaving says "Removed from My STAK"). One state, so each message gets its full 2.2 s.
	var deckToast by remember { mutableStateOf<DeckToast?>(null) }
	// Swipes must NEVER be eaten (user, 2026-09-02 "when swiping card i
	// feel there is an error"): the deck advances the moment a swipe
	// commits, and the swiped card flies off as a non-interactive GHOST
	// above the live deck - the finger owns the new front card
	// immediately, so any cadence lands (the Instagram feel).
	var flyingCard by remember { mutableStateOf<DeckCard?>(null) }
	val flyOffset = remember { Animatable(0f) }
	val flyFade = remember { Animatable(1f) }
	val topOffset = remember { Animatable(0f) }
	// `enter` is the PROMOTE progress: 0 = the authored mid-slab geometry
	// (1:1701, y 36.39 / 313.14 wide), 1 = settled in the front slot.
	val enter = remember { Animatable(1f) }
	val frontFade = remember { Animatable(1f) }
	val scope = rememberCoroutineScope()
	val density = LocalDensity.current
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	// Haptics at the owner's named deck moments (2026-11-15, round 2): a swipe that commits,
	// Save and Unsave (StakHaptics).
	val view = androidx.compose.ui.platform.LocalView.current
	// I-09's deck part (Android's twin, finish brief 5): under Reduce Motion the swiped card fades where it is instead of
	// flying (Compose plays the fade at once there). Read through rememberUpdatedState: the drag's detector keeps the
	// lambdas it started with.
	val reduceMotion = com.stak.demo.ui.components.rememberReduceMotion()
	val reduceMotionNow by rememberUpdatedState(reduceMotion)

	/**
	 * The deck advances: the front card leaves and the next promotes on a
	 * swipe commit (from `committed` px of travel). Since the 2026-10-07
	 * prototype read the Save chip no longer calls this (1:1910 keeps the
	 * saved card on the deck); `saving` stays for parity with iOS.
	 * M6 (2026-11-21): `speed` is the finger's release speed in px/ms (down positive); the card flies on at it (DeckFling).
	 */
	val advance: suspend (Float, DeckCard?, Float) -> Unit = { committed, saving, speed ->
		val flyTo = with(density) { (500 * u).dp.toPx() }
		val flyMillis = DeckFling.flyMillis(remainingPx = flyTo - committed, releasePxPerMs = speed)
		if (seen >= DECK_SIZE - 1) {
			// The final card: the authored fly-off finishes
			// before the end-of-deck receipt lands (1:2330).
			// M6: at the finger's speed, never slower than the authored 280 / 300.
			if (!reduceMotionNow) scope.launch { topOffset.animateTo(flyTo, tween(flyMillis, easing = EaseOut)) }
			frontFade.animateTo(0f, tween(DeckFling.fadeMillis(flyMillis), easing = EaseOut))
			// The save lands once the card has left, so the card flying off is the one saved.
			saving?.let { com.stak.demo.ui.MyStakHoldings.add(it.symbol) }
			seen += 1
			// P9 (owner pick 2026-11-16): a Daily goal done pill this swipe earned (P12's Day 1 pill: removed, 2026-11-21).
			DeckSession.takeToast()?.let { deckToast = it }
			topOffset.snapTo(0f)
			frontFade.snapTo(1f)
		} else {
			// The frame's card shuffle (1:1627), commit-first:
			// the swiped card becomes the ghost and the deck
			// advances NOW - a second swipe grabs the next
			// card even while the ghost is still flying.
			flyingCard = saving ?: deckCardAt(cursor)
			flyFade.snapTo(1f)
			flyOffset.snapTo(committed)
			// A saved card leaves the pool now - the next card shifts into this cursor,
			// so only a swipe moves the cursor (Codex review, PR #166: AAPL was skipped).
			saving?.let { com.stak.demo.ui.MyStakHoldings.add(it.symbol) }
			seen += 1
			// P9 (owner pick 2026-11-16): a Daily goal done pill this swipe earned (P12's Day 1 pill: removed, 2026-11-21).
			DeckSession.takeToast()?.let { deckToast = it }
			if (saving == null) cursor += 1
			topOffset.snapTo(0f)
			// The new front takes over at the mid-slab geometry
			// the finger just revealed, then promotes forward.
			enter.snapTo(0f)
			// A velocity flick can commit before the crossfade
			// finished - pick the alpha up from the reveal.
			frontFade.snapTo((committed / with(density) { (110 * u).dp.toPx() }).coerceIn(0f, 1f))
			scope.launch { frontFade.animateTo(1f, tween(120, easing = EaseOut)) }
			// M6: the ghost flies on at the finger's speed, never slower than the authored 280, and fades in step (DeckFling).
			if (!reduceMotionNow) scope.launch { flyOffset.animateTo(flyTo, tween(flyMillis, easing = EaseOut)) }
			scope.launch { enter.animateTo(1f, tween(200, easing = EaseOut)) }
			flyFade.animateTo(0f, tween(DeckFling.fadeMillis(flyMillis), easing = EaseOut))
			flyingCard = null
		}
	}

	LaunchedEffect(deckToast) {
		if (deckToast != null) {
			delay(2200)
			deckToast = null
		}
	}

	Box(modifier = Modifier.fillMaxSize().background(StakColors.Bg)) {
		Column(modifier = Modifier.fillMaxSize().statusBarsPadding()) {
			// Header — Discover + progress ring, kicker below.
			// 1:2330 authors the whole header 10 lower than 1:1627 (ring y64 vs
			// 54) with an 8 kicker gap (y116) - exact-design audit 2026-09-04.
			val atEnd = seen >= DECK_SIZE || deckCards().isEmpty()
			Column(
				verticalArrangement = Arrangement.spacedBy(((if (atEnd) 8 else 5) * u).dp),
				modifier = Modifier.fillMaxWidth().padding(horizontal = (20 * u).dp).padding(top = ((if (atEnd) 20 else 10) * u).dp),
			) {
				// 1:1627 centres the 33-tall title in the 44-tall ring row (measured exact);
				// the end-of-deck frame (1:2330) authors the title 7.5 higher against the ring
				// (y62 vs ring y64) in #F2F6FC (1:2354) - exact-design audit 2026-09-04.
				Row(verticalAlignment = Alignment.CenterVertically, modifier = Modifier.fillMaxWidth()) {
					Text(
						text = "Discover",
						style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (26 * u).sp, lineHeight = (33 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = if (atEnd) Disc.BrightInk else Color.White,
						// The page heading for screen readers (owner, 2026-11-15, round 2).
						modifier = Modifier.offset(y = if (atEnd) (-7.5 * u).dp else 0.dp).semantics { heading() },
					)
					Spacer(modifier = Modifier.weight(1f))
					// "1/12" over the twelve-card run (user, 2026-09-04: the authored deck look wins).
					// Counts the cards SWIPED since owner, 2026-11-21 ("Count swipes: 0/12"): 0/12 with an empty ring before
					// any swipe, k/12 after k swipes, 12/12 at the end. A screen reader hears one phrase, "0 of 12 swiped"
					// (the lead's brief 4, the same words on iOS and the website), not the glyphs "0/12".
					val count = seen.coerceAtMost(DECK_SIZE)
					Box(
						contentAlignment = Alignment.Center,
						modifier = Modifier.size((44 * u).dp).clearAndSetSemantics { contentDescription = "$count of $DECK_SIZE swiped" },
					) {
						ProgressRing(progress = count / DECK_SIZE.toFloat(), u = u)
						Text(
							text = "$count/$DECK_SIZE",
							style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp, lineHeight = (14 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
							color = Color.White,
						)
					}
				}
				// 1:1656 authors the kicker #5C6B85 / tracking 0.9, inset 2 (Context
				// row px-2); 1:2362 authors it #819ABB / tracking 0.8, flush at x20 -
				// exact-design audit 2026-09-04.
				Text(
					text = "TODAY · AI & CHIPS",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, letterSpacing = ((if (atEnd) 0.8 else 0.9) * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					// Measured: this tracked caps run needs no advance-rounding compensation (it ran 4 wide with it).
					color = if (atEnd) Disc.Muted else Disc.Faint,
					modifier = Modifier.padding(start = ((if (atEnd) 0 else 2) * u).dp),
				)
			}
			Spacer(modifier = Modifier.height((27 * u).dp))
			if (seen >= DECK_SIZE || deckCards().isEmpty()) {
				EndOfDeck(
					seen = seen.coerceAtMost(DECK_SIZE),
					saved = savedCards.size,
					bought = DeckSession.bought,
					onPracticeBuySaves = onPracticeBuySaves,
					// A fresh run: the deck AND its counters start over.
					onSwipeAgain = { DeckSession.restart() },
					canReplay = deckCards().isNotEmpty(),
					onReviewSaves = onReviewSaves,
				)
			} else {
			// The front card cycles the three designs across the twelve-card run.
			val frontCard = deckCardAt(cursor)
			// Deck — a fixed composition: every dimension scales by the 390dp
			// artboard unit so proportions match the frame on any device.
			Column(horizontalAlignment = Alignment.CenterHorizontally, modifier = Modifier.weight(1f).fillMaxWidth()) {
				Box(
					modifier = Modifier
						.padding(horizontal = (20 * u).dp)
						.fillMaxWidth()
						.height((484.65 * u).dp)
						// UNCLIPPED and above its siblings: a dragged or flying
						// card stays WHOLE past the deck bounds (user, 2026-09-02
						// "i noticed a cut") - it passes over the hint/CTA zone
						// like a real card deck, fading as it goes.
						.zIndex(1f)
						// Keyed on u (owner pick C, 2026-11-16): a resize, fold or rotation restarts the detector with the
						// new commit distances and fly-off.
						.pointerInput(u) {
							// The commit decision reads a PLAIN var written in the
							// drag callback itself - never the animatable, whose
							// queued snapTo can lag the finger on starved frames.
							var dragTotal = 0f
							var maxVel = 0f
							// M6 (2026-11-21): the finger's release speed, from Compose's own tracker - it only decides how the
							// card moves on; the commit decision stays the per-event rule below.
							// A2 (lead ruling, finish brief 5e, 2026-11-22; review G5): that tracker is the shared DragLift now, fed
							// each drag change and the up that ends the swipe (detectVerticalDragsWithLift). A swipe that stopped
							// and rested before the finger lifted lets go with no speed - it flies the authored 280 ms when it has
							// committed on distance, and comes home from still when it has not - and it is no fling
							// (DeckFling.flung): the per-event rule and its 1.2 px/ms are as they were for a swipe that did not
							// rest.
							detectVerticalDragsWithLift(
								onDragStart = { dragTotal = 0f; maxVel = 0f },
								onDragEnd = { lift ->
									val committed = dragTotal
									val flung = DeckFling.flung(maxVel, lift.rested)
									// Down positive, px/s; none after a rest (A2).
									val release = lift.velocity(viewConfiguration.maximumFlingVelocity).y
									scope.launch {
										// Commit on distance OR on a fling - a fast short
										// flick advances too (the Instagram rule), and a
										// frame-starved gesture whose measured travel came
										// up short still lands (2026-09-02).
										if (committed > with(density) { (110 * u).dp.toPx() } ||
											(flung && committed > with(density) { (20 * u).dp.toPx() })
										) {
											// A light tick as the swipe commits - once per card, never during the drag.
											// The swipe that reaches the daily goal plays success instead (P9, owner pick 2026-11-16).
											if (DeckSession.goalReachedBy(seen + 1)) com.stak.demo.ui.components.StakHaptics.success(view) else com.stak.demo.ui.components.StakHaptics.tick(view)
											advance(committed, null, release / 1000f)
										} else {
											// M6: back to rest on the critically damped M1 spring, keeping the finger's speed toward
											// rest (none past it) - was tween(180).
											topOffset.animateTo(0f, StakSpring.spec(), StakSpring.returnVelocity(topOffset.value, release))
										}
									}
								},
							) { change, dragAmount ->
								// Each event carries its own dt, so even a gesture the
								// starved main thread coalesced into ONE move still
								// yields a velocity (px/ms).
								val dt = (change.uptimeMillis - change.previousUptimeMillis).coerceAtLeast(1L)
								maxVel = maxOf(maxVel, dragAmount / dt)
								change.consume()
								dragTotal = (dragTotal + dragAmount).coerceAtLeast(0f)
								val target = dragTotal
								scope.launch { topOffset.snapTo(target) }
							}
						},
				) {
					// The authored deck (1:1627): the layers behind the front
					// card ARE the real next cards (1:1701 = the next card,
					// 1:1660 = the one after - confirmed in the file metadata,
					// 2026-09-02). At rest the baked exports keep the frame
					// pixel-exact - the next card's own Save pill peeking at
					// the top is authored (user, 2026-09-04, DE-STAK 04 ·
					// Discover 1:1916: the authored deck look wins); as the
					// drag exposes the mid slab it crossfades into the LIVE
					// next card at the SAME authored geometry, so the queue
					// always tells the truth.
					val commitPx = with(density) { (110 * u).dp.toPx() }
					// M11 (owner, 2026-11-21: "All of them" to option 2; finish brief 5): the two slabs and the card arts come from
					// the decoded-bitmap cache the splash filled (StakBitmaps) - the same pictures, no longer decoded on the main
					// thread in the first frame of each Discover entry and again at each swipe.
					Image(
						painter = com.stak.demo.ui.components.StakBitmaps.painter(R.drawable.disc_peek_top),
						contentDescription = null,
						modifier = Modifier
							.align(Alignment.TopStart)
							.offset(x = (39 * u).dp, y = 0.dp)
							.size((273.66 * u).dp, (336.66 * u).dp),
					)
					Image(
						painter = com.stak.demo.ui.components.StakBitmaps.painter(R.drawable.disc_peek_mid),
						contentDescription = null,
						modifier = Modifier
							.align(Alignment.TopStart)
							.offset(x = (18 * u).dp, y = (24 * u).dp)
							.size((313.14 * u).dp, (352.87 * u).dp)
							.graphicsLayer { alpha = 1f - (topOffset.value / commitPx).coerceIn(0f, 1f) },
					)
					if (seen < DECK_SIZE - 1) {
						val next = deckCardAt(cursor + 1)
						FrontDeckCard(
							card = next,
							onSave = {},
							saved = next.symbol in savedCards,
							u = u,
							modifier = Modifier
								.align(Alignment.TopCenter)
								.offset(y = (36.39 * u).dp)
								.graphicsLayer {
									alpha = (topOffset.value / commitPx).coerceIn(0f, 1f)
									transformOrigin = androidx.compose.ui.graphics.TransformOrigin(0.5f, 0f)
									scaleX = 0.8947f
									scaleY = 0.8947f
								},
						)
					}
					// The Save chip follows THIS run: it shows until the card is
					// saved in this deck, whatever My STAK already holds (1:1916
					// shows Save on NVDA even though My STAK lists it; user,
					// 2026-09-04). Saving still lands the pick in My STAK.
					FrontDeckCard(
						card = frontCard,
						// 1:1910 (prototype read 2026-10-07): Save keeps the card on the deck - the chip turns
						// "Saved", the toast shows, and the swipe moves on. Supersedes the 2026-09-08
						// "save reads like a swipe" rule.
						onSave = { savedCards = savedCards + frontCard.symbol; deckToast = DeckToast.SAVED; com.stak.demo.ui.MyStakHoldings.add(frontCard.symbol); com.stak.demo.ui.components.StakHaptics.confirm(view) },
						saved = frontCard.symbol in savedCards,
						// Owner, 2026-11-15 ("i also want a user to unsave stock card"): a tap on the Saved
						// chip unsaves - the same Unsave as the stock page (this run's save, My STAK, the
						// stock's saved stories). The chip reads Save again, the card stays on the deck, and
						// the pill says "Removed from My STAK" (owner, 2026-11-15).
						onUnsave = {
							savedCards = savedCards - frontCard.symbol
							deckToast = DeckToast.REMOVED
							com.stak.demo.ui.MyStakHoldings.remove(frontCard.symbol)
							com.stak.demo.ui.news.NewsSaves.removeStories(frontCard.symbol)
							// Softer than Save's confirm (owner, 2026-11-15, round 2).
							com.stak.demo.ui.components.StakHaptics.tick(view)
						},
						u = u,
						modifier = Modifier
							.align(Alignment.TopCenter)
							.offset(y = (54.65 * u).dp)
							.offset { androidx.compose.ui.unit.IntOffset(0, topOffset.value.roundToInt()) }
							.graphicsLayer {
								// The promote: from the authored mid-slab geometry
								// (y 36.39, 313.14 wide) into the front slot as
								// `enter` settles - the queue visibly steps forward.
								alpha = frontFade.value
								transformOrigin = androidx.compose.ui.graphics.TransformOrigin(0.5f, 0f)
								val e = enter.value
								translationY = (36.39f - 54.65f) * u * this.density * (1f - e)
								val s = 0.8947f + 0.1053f * e
								scaleX = s
								scaleY = s
							}
							.clickable(
								interactionSource = remember { MutableInteractionSource() },
								indication = com.stak.demo.ui.theme.PressDim,
								onClick = { onLearnMore(frontCard.symbol) },
							),
					)
					flyingCard?.let { ghost ->
						// The swiped-away card flying off above the live deck;
						// no handlers - input falls through to the front card.
						FrontDeckCard(
							card = ghost,
							onSave = {},
							saved = ghost.symbol in savedCards,
							u = u,
							modifier = Modifier
								.align(Alignment.TopCenter)
								.offset(y = (54.65 * u).dp)
								.offset { androidx.compose.ui.unit.IntOffset(0, flyOffset.value.roundToInt()) }
								.graphicsLayer { alpha = flyFade.value },
						)
					}
				}
				Spacer(modifier = Modifier.height((10 * u).dp))
				Column(
					horizontalAlignment = Alignment.CenterHorizontally,
					verticalArrangement = Arrangement.spacedBy((5 * u).dp),
				) {
					Column(verticalArrangement = Arrangement.spacedBy((1 * u).dp), modifier = Modifier.alpha(0.5f)) {
						GestureChevron(u)
						GestureChevron(u)
					}
					Text(
						text = "Swipe down",
						style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = Disc.Faint,
					)
				}
				Spacer(modifier = Modifier.height((19 * u).dp))
				Row(horizontalArrangement = Arrangement.spacedBy((36 * u).dp)) {
					Box(
						contentAlignment = Alignment.Center,
						modifier = Modifier
							.size((120 * u).dp, (52 * u).dp)
							// Authored drop shadow (1:1783 Inspect): dy 12.28, blur
							// 12.28, #52AAC7 at 9% - the faint teal wash under the
							// button (render-verified; Learn more's is disabled).
							.drawBehind {
								val r = (6 * u).dp.toPx()
								val fw = drawContext.canvas.nativeCanvas
								val paint = android.graphics.Paint().apply { isAntiAlias = true }
								paint.color = android.graphics.Color.argb(23, 82, 170, 199)
								paint.maskFilter = android.graphics.BlurMaskFilter((12.28f * u).dp.toPx(), android.graphics.BlurMaskFilter.Blur.NORMAL)
								fw.drawRoundRect(0f, (12.28f * u).dp.toPx(), size.width, (12.28f * u).dp.toPx() + size.height, r, r, paint)
							}
							.background(CtaGradient, RoundedCornerShape((6 * u).dp))
							.border((0.36 * u).dp, CtaBorder, RoundedCornerShape((6 * u).dp))
							.clickable(
								interactionSource = remember { MutableInteractionSource() },
								indication = com.stak.demo.ui.theme.PressDim,
							) { onPracticeBuy(buySpecFor(frontCard.symbol)) },
					) {
						Text(
							text = "Practice buy",
							// 1:1784 authors lh 20.69 - exact-design audit 2026-09-04.
							style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (14 * u).sp, lineHeight = (20.69 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
							color = Color.White,
						)
					}
					Box(
						contentAlignment = Alignment.Center,
						modifier = Modifier
							.size((120 * u).dp, (52 * u).dp)
							.border((0.36 * u).dp, Color(0x54343B4F), RoundedCornerShape((6 * u).dp))
							.clickable(
								interactionSource = remember { MutableInteractionSource() },
								indication = com.stak.demo.ui.theme.PressDim,
								onClick = { onLearnMore(frontCard.symbol) },
							),
					) {
						Text(
							text = "Learn more",
							style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (15 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
							color = Disc.Muted,
						)
					}
				}
				Spacer(modifier = Modifier.height((19 * u).dp))
			}
			}
		}
		// Saved toast (frame 1:1796) - the pill sits at the authored x 111
		// (1:1965: x111 y122 w160), 4 left of the screen centre, not centred
		// (StakTest band-diff vs the 2x export, 2026-09-04: +10px right).
		// M7 (owner, 2026-11-21: "All of them" to option 15, "Soft fades instead of hard cuts inside pages: loading screens,
		// the toast and the Undo pill"; lead, finish brief 5): the pill fades in over 150 ms and out over 200 ms (the Undo
		// pill's UndoPillFade); its 2.2 s and its place are unchanged, and a new message over a shown pill swaps at once, as
		// before. Leaving, it keeps the message it showed.
		val toastShown = updateTransition(targetState = deckToast, label = "deckToast")
		toastShown.AnimatedVisibility(
			visible = { it != null },
			modifier = Modifier.align(Alignment.TopStart),
			enter = fadeIn(tween(com.stak.demo.ui.UndoPillFade.IN_MILLIS, easing = EaseOut)),
			exit = fadeOut(tween(com.stak.demo.ui.UndoPillFade.OUT_MILLIS, easing = EaseOut)),
		) {
		val toast = toastShown.targetState ?: toastShown.currentState ?: return@AnimatedVisibility
			// Toast 1:1965 authors rgba(36,43,61,0.48), r18, px16 py11, gap 9 and
			// a 17 bookmark (1:1966) - exact-design audit 2026-09-04. The removed pill
			// (owner, 2026-11-15; no frame) is the same pill with the chip's outline bookmark.
			Row(
				verticalAlignment = Alignment.CenterVertically,
				horizontalArrangement = Arrangement.spacedBy((9 * u).dp),
				modifier = Modifier
					.statusBarsPadding()
					.padding(start = (111 * u).dp, top = (78 * u).dp)
					.clip(RoundedCornerShape((18 * u).dp))
					// Authored (1:1796): translucent pill - the peek slab shows through.
					.background(Disc.ChipBg.copy(alpha = 0.48f))
					.padding(horizontal = (16 * u).dp)
					.height((39 * u).dp),
			) {
				when (toast) {
					DeckToast.SAVED -> Image(painterResource(R.drawable.ic_saved_bookmark), null, modifier = Modifier.size((17 * u).dp))
					DeckToast.REMOVED -> Image(painterResource(R.drawable.ic_save_bookmark), null, modifier = Modifier.size((17 * u).dp))
					// P9 (owner pick 2026-11-16): the same pill with a small full ring for the goal.
					DeckToast.GOAL_DONE -> DeckToastRing(u = u)
				}
				Text(
					text = when (toast) {
						DeckToast.SAVED -> "Saved to My STAK"
						DeckToast.REMOVED -> "Removed from My STAK"
						DeckToast.GOAL_DONE -> "Daily goal done: ${com.stak.demo.ui.UserProfile.dailyGoal} cards"
					},
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp),
					color = Color.White,
				)
			}
		}
	}
}

/**
 * The deck pill's ring (P9 Daily goal done; owner pick 2026-11-16): 17u, a 2u #2A3346 track and a full #69B3CA ring.
 * (P12's Day 1 pill, which filled it over 400 ms, was removed by the owner on 2026-11-21.)
 */
@Composable
private fun DeckToastRing(u: Float) {
	Canvas(modifier = Modifier.size((17 * u).dp)) {
		drawFeelRing(progress = 1f, strokeWidth = (2 * u).dp.toPx(), arc = Disc.Teal)
	}
}

/** The full-size front card (350 wide) with its live Save chip. */
@Composable
internal fun FrontDeckCard(
	card: DeckCard,
	onSave: () -> Unit,
	saved: Boolean = false,
	u: Float,
	modifier: Modifier = Modifier,
	rows: DeckRowTweaks = DeckRowTweaks(),
	// Hosts may hide the chip; the deck leaves it on - the live next card
	// crossfades into the authored mid slab, whose export carries its own
	// Save pill (user, 2026-09-04: the authored deck look wins).
	showSave: Boolean = true,
	/** A tap on the Saved chip (owner, 2026-11-15); null keeps a saved chip inert (the tutorial, the rear cards). */
	onUnsave: (() -> Unit)? = null,
	/** What the chip's two actions are called for a screen reader: Discover's name My STAK; the practice deck's do not (X6). */
	chipWords: SaveChipWords = SaveChipWords.MY_STAK,
) {
	Box(
		modifier = modifier
			.width((350 * u).dp)
			// The deck's layer structure: every boundary in the frame is a
			// brightness step plus a thin dark rim (the authored exports
			// carry it). NVDA's dark chrome makes its own step; light-topped
			// cards need the rim — a tight dark seam hugging the edge — so
			// the card reads as its own layer over the queue in EVERY state.
			.drawBehind {
				val corner = (22 * u).dp.toPx()
				val reach = (6 * u).dp.toPx()
				val step = 1.dp.toPx()
				var d = 0f
				while (d < reach) {
					val t = d / reach
					drawRoundRect(
						color = Color(0xFF060B16).copy(alpha = 0.5f * (1f - t) * (1f - t)),
						topLeft = Offset(-d, -d),
						size = Size(size.width + 2 * d, size.height + 2 * d),
						cornerRadius = CornerRadius(corner + d),
						style = Stroke(width = step),
					)
					d += step
				}
			},
	) {
		DeckCardBody(card = card, onSave = onSave, u = u, rows = rows, saved = saved, showSave = showSave, onUnsave = onUnsave, chipWords = chipWords)
	}
}

/**
 * The Save chip's spoken actions (TalkBack's "double tap to ..."). Discover's land in My STAK, so they say so; the
 * onboarding practice deck's never reach it (X6, lead, finish brief 5, 2026-11-22: "Save" / "Saved", and the unsave
 * action "Unsave", never "My STAK" - nothing in the practice reaches My STAK).
 */
internal class SaveChipWords(val save: String, val unsave: String) {
	companion object {
		val MY_STAK = SaveChipWords(save = "Save to My STAK", unsave = "Remove from My STAK")
		val PRACTICE = SaveChipWords(save = "Save", unsave = "Unsave")
	}
}

/**
 * Per-frame row-rhythm tweaks, in card-template px added ABOVE a row.
 * The tutorial frame (1:344) authors slightly looser text gaps than a
 * uniform 87.4% scale of the Discover card (1:1627) — values are
 * render-fitted against the 2x frame export. Discover uses the defaults.
 */
/** Signed vertical inset: like padding(top) but a negative value pulls the
 *  content up and shrinks the measured height by the same amount (Compose's
 *  padding rejects negatives). Used for the render-fitted deck row tweaks. */
internal fun Modifier.topInset(dp: Dp): Modifier = layout { measurable, constraints ->
	val dy = dp.roundToPx()
	val placeable = measurable.measure(constraints)
	layout(placeable.width, (placeable.height + dy).coerceAtLeast(0)) { placeable.placeRelative(0, dy) }
}

internal class DeckRowTweaks(
	val overlay: Float = 0f,
	val headline: Float = 0f,
	val price: Float = 0f,
	val tip: Float = 0f,
)

@Composable
private fun DeckCardBody(card: DeckCard, onSave: (() -> Unit)?, u: Float, rows: DeckRowTweaks = DeckRowTweaks(), saved: Boolean = false, showSave: Boolean = true, onUnsave: (() -> Unit)? = null, chipWords: SaveChipWords = SaveChipWords.MY_STAK) {
	Column(
		horizontalAlignment = Alignment.CenterHorizontally,
		// The authored card template (1:1740, shared by all three designs):
		// art 340x229 at y4, overlay at 258 -> gap 25.
		verticalArrangement = Arrangement.spacedBy((25 * u).dp),
		modifier = Modifier
			.fillMaxWidth()
			.clip(RoundedCornerShape((22 * u).dp))
			.background(Brush.verticalGradient(0f to card.cardTop, 1f to Color(0xFF0C1526)))
			.padding(top = (4 * u).dp, bottom = (4 * u).dp),
	) {
		Box(
			modifier = Modifier
				.size((340 * u).dp, (229 * u).dp)
				.clip(RoundedCornerShape((18 * u).dp))
				.background(card.artBg),
		) {
			Image(
				// M11 (2026-11-21): from the decoded-bitmap cache (StakBitmaps), for the deck and the practice deck alike - a
				// swipe's new front card, next card and ghost no longer decode their art in the commit's frame.
				painter = com.stak.demo.ui.components.StakBitmaps.painter(card.artRes),
				contentDescription = null,
				contentScale = ContentScale.Crop,
				modifier = Modifier.size((340 * u).dp, (229 * u).dp),
			)
			if (showSave) {
				// Every card draws the chip live at the template's authored spot
				// (art x264 y6); once saved it reads "Saved" with the filled glyph
				// (1:1910 / 1:2042). The NVDA art is the chip-less export of 1:1910.
				SaveChip(u = u, saved = saved, modifier = Modifier.align(Alignment.TopEnd).padding(top = (6 * u).dp, end = (4 * u).dp))
			}
			// The chip toggles (owner, 2026-11-15): Save saves; Saved unsaves where the host passes onUnsave.
			val chipTap = if (saved) onUnsave else onSave
			if (chipTap != null && showSave) {
				Box(
					modifier = Modifier
						.align(Alignment.TopEnd)
						.padding(top = (2 * u).dp, end = (6 * u).dp)
						.size((86 * u).dp, (38 * u).dp)
						// Screen readers (owner, 2026-11-15, round 2): the empty hit box speaks for the
						// chip - "Save" or "Saved", a button that says what a double tap does.
						.semantics { contentDescription = if (saved) "Saved" else "Save" }
						.clickable(
							interactionSource = remember { MutableInteractionSource() },
							indication = com.stak.demo.ui.theme.PressDim,
							onClickLabel = if (saved) chipWords.unsave else chipWords.save,
							role = Role.Button,
							onClick = chipTap,
						),
				)
			}
		}
		Column(
			verticalArrangement = Arrangement.spacedBy((19 * u).dp),
			modifier = Modifier.fillMaxWidth().padding(horizontal = (18 * u).dp).padding(bottom = (16 * u).dp).topInset((rows.overlay * u).dp),
		) {
			Column(verticalArrangement = Arrangement.spacedBy((8 * u).dp)) {
				Text(
					text = card.ticker,
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Disc.Muted,
				)
				Text(
					// Hard one sentence (owner, 2026-11-15): live data can never stack text on a
					// deck card; the authored headlines already fit (ui/components/CopyLimits.kt).
					text = com.stak.demo.ui.components.CopyLimits.hardSentence(
						card.headline,
						com.stak.demo.ui.components.CopyLimits.HEADLINE_MAX_CHARS,
					),
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (16 * u).sp, lineHeight = (23 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Color.White,
					modifier = Modifier.topInset((rows.headline * u).dp),
				)
				Row(
					verticalAlignment = Alignment.Bottom,
					horizontalArrangement = Arrangement.spacedBy((9 * u).dp),
					modifier = Modifier.topInset((rows.price * u).dp),
				) {
					Text(
						text = card.price,
						style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (20 * u).sp, lineHeight = (25 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = Color.White,
					)
					Text(
						text = card.change,
						style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (11 * u).sp, lineHeight = (14 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						// Every authored card is up (green); a down move takes the red (owner, 2026-11-15).
						color = moveColor(card.change),
						modifier = Modifier.padding(bottom = (2 * u).dp),
					)
				}
			}
			Row(
				verticalAlignment = Alignment.CenterVertically,
				horizontalArrangement = Arrangement.spacedBy((8 * u).dp),
				modifier = Modifier
					.topInset((rows.tip * u).dp)
					.fillMaxWidth()
					.clip(RoundedCornerShape((10 * u).dp))
					.background(Disc.TipBg)
					.padding(horizontal = (12 * u).dp, vertical = (9 * u).dp),
			) {
				Text(
					text = "TIP",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (10 * u).sp, letterSpacing = (0.9 * u).sp),
					color = Disc.Teal,
				)
				Text(
					// The tip keeps its one authored line (owner, 2026-11-15; CopyLimits.kt).
					text = com.stak.demo.ui.components.CopyLimits.capped(
						card.tip,
						com.stak.demo.ui.components.CopyLimits.TIP_MAX_CHARS,
					),
					// Measured exception (user screenshot, 2026-09-04): the authored
					// well (1:2061) is ONE line, 265 wide - the AAPL tip fits it by
					// 11u and the advance-rounding compensation added 12u, so it
					// wrapped ("...often / do."). The tip run takes no tracking.
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (11 * u).sp, lineHeight = (15 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Disc.Body,
					modifier = Modifier.weight(1f),
				)
			}
		}
	}
}

/** rgba(255,255,255,0.09) Save pill with the small bookmark; `saved` = the 1:2042 "Saved" state (filled #D9D9D9 glyph). */
@Composable
private fun SaveChip(u: Float, saved: Boolean = false, modifier: Modifier = Modifier) {
	Row(
		verticalAlignment = Alignment.CenterVertically,
		horizontalArrangement = Arrangement.spacedBy((6 * u).dp),
		modifier = modifier
			.clip(RoundedCornerShape((16 * u).dp))
			.background(Disc.SaveChipBg)
			.padding(horizontal = (13 * u).dp, vertical = (7 * u).dp)
			// The drawn chip is not read into the card's own label: its hit box speaks for it.
			.clearAndSetSemantics { },
	) {
		Text(
			text = if (saved) "Saved" else "Save",
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Color.White,
		)
		// The pill's own glyph (1:2050): 12 box, 8x10 bookmark, #AEAEAE stroke 1 -
		// not the hero's dark #0A1020 export (user crop, 2026-09-04).
		Image(painterResource(if (saved) R.drawable.ic_deck_saved_bookmark else R.drawable.ic_save_bookmark), null, modifier = Modifier.size((12 * u).dp))
	}
}

/**
 * 16x8 down-chevron: the authored export (1:1777) is a 2-wide #5C6B85
 * round stroke M2 1 L8 7 L14 1 - exact-design audit 2026-09-04.
 */
@Composable
private fun GestureChevron(u: Float) {
	Canvas(modifier = Modifier.size((16 * u).dp, (8 * u).dp)) {
		val px = size.width / 16f
		val p = Path().apply {
			moveTo(2f * px, 1f * px)
			lineTo(8f * px, 7f * px)
			lineTo(14f * px, 1f * px)
		}
		drawPath(p, Disc.Faint, style = Stroke(width = 2f * px, cap = StrokeCap.Round, join = StrokeJoin.Round))
	}
}

/** Shared sheet scaffold — #0a1020 scrim at 45% + r24 #181f30 sheet. */
@Composable
private fun SheetScaffold(onDismiss: () -> Unit, content: @Composable () -> Unit) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	// The sheet's imePadding is the only lift while it is up: no window pan on top (StakTest walk, 2026-11-16).
	com.stak.demo.ui.components.SheetKeyboardLift()
	// M3 + M4 (owner, 2026-11-21; finish brief 5): its host (SheetHost) raises it from below and takes it down, the scrim
	// following; a drag on the handle or the body follows the finger and, let go far or fast enough, closes it with this
	// sheet's own dismiss - the ticket's close, the receipt's Keep exploring / Done (SheetMotion.kt).
	val sheet = rememberSheetDrag(onDismiss)
	Box(modifier = Modifier.fillMaxSize()) {
		Box(
			modifier = Modifier
				.fillMaxSize()
				.sheetScrim(sheet)
				// Authored ticket scrim rgba(0,0,0,0.6) (1:2158).
				.background(Color(0x99000000))
				.clickable(
					interactionSource = remember { MutableInteractionSource() },
					indication = null,
					onClick = onDismiss,
				),
		)
		Column(
			modifier = Modifier
				.align(Alignment.BottomCenter)
				.fillMaxWidth()
				.sheetSurface(sheet, Disc.SheetBg)
				// Reconfirmation walk (2026-10-07): a tap on the sheet's own surface must not fall
				// through to the scrim's dismiss - the sheet swallows it (its CTAs still win the hit).
				.pointerInput(Unit) { detectTapGestures { } }
				.clip(RoundedCornerShape(topStart = (24 * u).dp, topEnd = (24 * u).dp))
				.background(Disc.SheetBg)
				// The keyboard lifts the sheet's content (owner, 2026-11-15): the Custom amount and
				// Confirm stay above it while the sheet's own fill runs on beneath. Zero while the
				// keyboard is down, so the authored sheet is unchanged at rest.
				.imePadding()
				.padding(horizontal = (20 * u).dp)
				.padding(top = (10 * u).dp)
				// Authored sheets (1:2159 et al) are bottom-anchored with a 30
				// pad that INCLUDES the home-indicator zone - no extra inset.
				.padding(bottom = (30 * u).dp),
		) {
			Box(
				modifier = Modifier
					.align(Alignment.CenterHorizontally)
					// Authored (1:2159): handle at y12–16, title at y32 — so 2
					// above the rect and 16 below it after the 10 top padding.
					.padding(bottom = (18 * u).dp)
					.size((40 * u).dp, (4 * u).dp)
					.background(Disc.Divider, RoundedCornerShape((2 * u).dp)),
			)
			content()
		}
	}
}

/** NVDA row used by both sheets — teal-tinted, badge + price + change. */
@Composable
private fun NvdaStockRow(spec: BuySpec = NVDA_BUY) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Row(
		verticalAlignment = Alignment.CenterVertically,
		horizontalArrangement = Arrangement.spacedBy((12 * u).dp),
		modifier = Modifier
			.fillMaxWidth()
			.clip(RoundedCornerShape((6 * u).dp))
			.background(Disc.TipBg)
			.padding(horizontal = (14 * u).dp, vertical = (12 * u).dp),
	) {
		Box(contentAlignment = Alignment.Center, modifier = Modifier.size((38 * u).dp).background(Disc.ChipBg, CircleShape)) {
			Text(
				text = spec.badge,
				style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (15 * u).sp),
				color = Disc.BadgeInk,
			)
		}
		Column(verticalArrangement = Arrangement.spacedBy((2 * u).dp), modifier = Modifier.weight(1f)) {
			Text(
				text = spec.name,
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (13 * u).sp, lineHeight = (17 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Color.White,
			)
			Text(
				text = spec.priceLine,
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Disc.Muted,
			)
		}
		Text(
			text = spec.change,
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = moveColor(spec.change),
		)
	}
}

@Composable
private fun SheetCta(text: String, onClick: () -> Unit, enabled: Boolean = true) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Box(
		contentAlignment = Alignment.Center,
		modifier = Modifier
			.fillMaxWidth()
			.height((52 * u).dp)
			.drawBehind {
				val r = (6 * u).dp.toPx()
				val paint = android.graphics.Paint().apply { isAntiAlias = true }
				paint.color = android.graphics.Color.argb(23, 82, 170, 199)
				paint.maskFilter = android.graphics.BlurMaskFilter((12.28f * u).dp.toPx(), android.graphics.BlurMaskFilter.Blur.NORMAL)
				drawContext.canvas.nativeCanvas.drawRoundRect(0f, (12.28f * u).dp.toPx(), size.width, (12.28f * u).dp.toPx() + size.height, r, r, paint)
			}
			.background(CtaGradient, RoundedCornerShape((6 * u).dp))
			.border((0.36 * u).dp, CtaBorder, RoundedCornerShape((6 * u).dp))
			.alpha(if (enabled) 1f else 0.5f)
			.clickable(
				interactionSource = remember { MutableInteractionSource() },
				indication = com.stak.demo.ui.theme.PressDim,
				enabled = enabled,
				onClick = onClick,
			),
	) {
		Text(
			text = text,
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (14 * u).sp),
			color = Color.White,
		)
	}
}

@Composable
private fun SheetSecondary(text: String, onClick: () -> Unit) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Box(
		contentAlignment = Alignment.Center,
		modifier = Modifier
			.fillMaxWidth()
			.height((52 * u).dp)
			// 1:2197 authors NO fill - the render's lighter band under Confirm is
			// the CTA's own glow (exact-design audit 2026-09-04); hairline only.
			.border((0.36 * u).dp, Color(0x54343B4F), RoundedCornerShape((6 * u).dp))
			.clickable(
				interactionSource = remember { MutableInteractionSource() },
				indication = com.stak.demo.ui.theme.PressDim,
				onClick = onClick,
			),
	) {
		Text(
			text = text,
			style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.Normal, fontSize = (14 * u).sp),
			color = Disc.Muted,
		)
	}
}

/** The authored amount pills (1:1970): $10 / $25 / $50 / $100 / Custom. */
private val AMOUNT_PILLS = listOf("$10" to 10.0, "$25" to 25.0, "$50" to 50.0, "$100" to 100.0, "Custom" to null)

/**
 * "Buy NVDA?" practice ticket content (frame 1:1970, sheet 1:2159).
 * Codex audit (2026-09-04): the pills drive `amount` through `onAmount`;
 * the host hands back `spec.withAmount(amount)` so "You get" follows.
 */
@Composable
private fun PracticeBuyContent(
	onConfirm: () -> Unit,
	onDismiss: () -> Unit,
	spec: BuySpec = NVDA_BUY,
	secondary: String = "Not yet",
	amount: Double,
	onAmount: (Double) -> Unit,
	/** Shared league (2026-11-16; design 11.2): a live account's order is out to the server - Confirm rests in its gated look. */
	placing: Boolean = false,
	/**
	 * A live account's ticket (finish brief 2, A9, 2026-11-16; design 9.12): Confirm also stays gated while the stake is
	 * under the server's minimum buy (LeagueOrders). The persona's and a local account's tickets pass false: unchanged.
	 */
	liveAccount: Boolean = false,
) {
	var selected by rememberSaveable { mutableIntStateOf(listOf(10.0, 25.0, 50.0, 100.0).indexOf(amount).let { if (it >= 0) it else AMOUNT_PILLS.lastIndex }) }
	var custom by rememberSaveable { mutableStateOf("") }
	// Owner (2026-11-15): picking Custom focuses its field, so the keyboard comes up with the sheet
	// lifted above it (SheetScaffold), and the keyboard's Done clears the focus again.
	val customFocus = remember { FocusRequester() }
	var focusCustom by remember { mutableStateOf(false) }
	val focusManager = LocalFocusManager.current
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Column(verticalArrangement = Arrangement.spacedBy((14 * u).dp), modifier = Modifier.fillMaxWidth()) {
		Text(
			text = spec.title,
			style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (18 * u).sp, lineHeight = (23 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Color.White,
			// The sheet's heading for screen readers, as iOS marks it (round 2 parity, 2026-11-16).
			modifier = Modifier.semantics { heading() },
		)
		NvdaStockRow(spec)
		// The authored 14 column gap alone (1:1970 / 1:4232). The old +1 / +1.5
		// ink nudges were measured under the trimmed line boxes; with
		// FIGMA_LINE_BOX they pushed the title 3.6 and the pill 3.2 above the
		// frame (StakTest vs the 2x export, 2026-09-05).
		Text(
			text = "Your paper stake starts at today’s price and tracks the real move live, in either direction.",
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (18 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Disc.Body,
		)
		Column(verticalArrangement = Arrangement.spacedBy((12 * u).dp), modifier = Modifier.fillMaxWidth()) {
			Row(horizontalArrangement = Arrangement.spacedBy((6 * u).dp)) {
				Text(
					text = "Cash available",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Disc.Muted,
				)
				Text(
					text = spec.cashBefore,
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = Disc.BrightInk,
				)
			}
			Row(horizontalArrangement = Arrangement.spacedBy((8 * u).dp), modifier = Modifier.fillMaxWidth()) {
				AMOUNT_PILLS.forEachIndexed { i, (label, value) ->
					val sel = i == selected
					Box(
						contentAlignment = Alignment.Center,
						modifier = Modifier
							.weight(1f)
							.clip(RoundedCornerShape((10 * u).dp))
							.background(if (sel) Disc.AmountSelBg else Disc.AmountBg)
							.border(
								if (sel) (0.5 * u).dp else (1 * u).dp,
								if (sel) Disc.AmountSelBorder else Disc.AmountBorder,
								RoundedCornerShape((10 * u).dp),
							)
							.clickable(
								interactionSource = remember { MutableInteractionSource() },
								indication = com.stak.demo.ui.theme.PressDim,
							) {
								// A preset above the cash on hand is refused and does not become the
								// selection (Codex review, PR #166); Custom re-applies whatever valid
								// amount its field already holds, else the last amount stands.
								if (value != null) {
									if (value <= com.stak.demo.ui.simulate.PaperPortfolio.cash) { selected = i; onAmount(value) }
								} else {
									// Custom publishes its field's value, or NO amount (0) until a valid
									// one is typed - never the preset it replaced (Codex review, PR #166).
									selected = i
									onAmount(custom.toDoubleOrNull()?.takeIf { it > 0.0 && it <= com.stak.demo.ui.simulate.PaperPortfolio.cash } ?: 0.0)
									focusCustom = true
								}
							}
							.padding(vertical = (8 * u).dp),
					) {
						Text(
							text = label,
							style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
							color = if (sel) Disc.AmountSelInk else Disc.AmountInk,
						)
					}
				}
			}
			if (selected == AMOUNT_PILLS.lastIndex) {
				// Codex audit (2026-09-04): Custom opens an inline amount under
				// the row. 1:1970 authors no field, so it borrows the pill
				// chrome (AmountBg + the selected border). A value > 0 and
				// within the cash available drives the ticket; anything else
				// leaves the amount where it was.
				BasicTextField(
					value = custom,
					onValueChange = { raw ->
						val text = raw.filter { it.isDigit() || it == '.' }.take(9)
						custom = text
						onAmount(text.toDoubleOrNull()?.takeIf { it > 0.0 && it <= com.stak.demo.ui.simulate.PaperPortfolio.cash } ?: 0.0)
					},
					singleLine = true,
					keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal, imeAction = ImeAction.Done),
					keyboardActions = KeyboardActions(onDone = { focusManager.clearFocus() }),
					textStyle = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, color = Disc.AmountInk, lineHeightStyle = FIGMA_LINE_BOX),
					cursorBrush = SolidColor(Disc.AmountSelBorder),
					decorationBox = { inner ->
						Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy((4 * u).dp)) {
							Text(
								text = "$",
								style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
								color = Disc.AmountInk,
							)
							Box(contentAlignment = Alignment.CenterStart, modifier = Modifier.weight(1f)) {
								if (custom.isEmpty()) {
									Text(
										text = "0.00",
										style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
										color = Disc.Muted,
									)
								}
								inner()
							}
						}
					},
					modifier = Modifier
						.focusRequester(customFocus)
						.fillMaxWidth()
						.clip(RoundedCornerShape((10 * u).dp))
						.background(Disc.AmountBg)
						.border((0.5 * u).dp, Disc.AmountSelBorder, RoundedCornerShape((10 * u).dp))
						.padding(horizontal = (12 * u).dp, vertical = (8 * u).dp),
				)
				// Runs after the field is attached, only for a pick of Custom (not a restored selection).
				LaunchedEffect(focusCustom) {
					if (focusCustom) {
						customFocus.requestFocus()
						focusCustom = false
					}
				}
			}
		}
		Row(
			horizontalArrangement = Arrangement.spacedBy((6 * u).dp, Alignment.CenterHorizontally),
			verticalAlignment = Alignment.Bottom,
			// Authored: chips → shares line is a 24 gap (14 + 10).
			modifier = Modifier.fillMaxWidth().padding(top = (10 * u).dp),
		) {
			Text(
				text = "You get",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Disc.Muted,
			)
			Text(
				text = spec.shares,
				style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (15 * u).sp, lineHeight = (19 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Disc.BrightInk,
			)
			Text(
				text = "shares of ${spec.symbol}",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Disc.Muted,
			)
		}
		Column(verticalArrangement = Arrangement.spacedBy((16 * u).dp), modifier = Modifier.fillMaxWidth()) {
			// Confirm only with a stake the cash covers (Codex review, PR #166) - and, for a live account, one the server
			// takes: at least its minimum buy (finish brief 2, A9, 2026-11-16).
			SheetCta(text = "Confirm practice buy", onClick = onConfirm, enabled = com.stak.demo.ui.simulate.PaperPortfolio.canBuy(amount) && !placing && com.stak.demo.ui.live.LeagueOrders.confirmable(liveAccount, amount))
			SheetSecondary(text = secondary, onClick = onDismiss)
		}
	}
}

/** "Order filled" sheet content (frame 85:1205, sheet 85:1394). */
@Composable
private fun OrderFilledContent(onPrimary: () -> Unit, onSecondary: () -> Unit, spec: BuySpec = NVDA_BUY, primary: String = "View in My STAK", secondary: String = "Keep exploring") {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Column(
		horizontalAlignment = Alignment.CenterHorizontally,
		verticalArrangement = Arrangement.spacedBy((14 * u).dp),
		modifier = Modifier.fillMaxWidth(),
	) {
		Image(painterResource(R.drawable.ic_sheet_check), null, modifier = Modifier.size((47 * u).dp))
		Text(
			text = "Order filled",
			style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (18 * u).sp, lineHeight = (23 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Color.White,
			// The sheet's heading for screen readers, as iOS marks it (round 2 parity, 2026-11-16).
			modifier = Modifier.semantics { heading() },
		)
		NvdaStockRow(spec)
		// Authored status line (85:1407): Geist 12 / lh 18, left-aligned, 14 below
		// the stock row - exact-design audit 2026-09-04 (was 14).
		Text(
			text = "Filled instantly · paper order",
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (18 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Disc.Body,
			modifier = Modifier.fillMaxWidth(),
		)
		Row(horizontalArrangement = Arrangement.spacedBy((6 * u).dp), modifier = Modifier.fillMaxWidth()) {
			Text(
				text = "Cash available",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Disc.Muted,
			)
			Text(
				text = spec.cashAfter,
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Disc.BrightInk,
			)
		}
		Row(
			horizontalArrangement = Arrangement.spacedBy((6 * u).dp, Alignment.CenterHorizontally),
			verticalAlignment = Alignment.Bottom,
			// Authored ticket (85:1408): Cash row 0-16, Shares line at 40 -> a 24 gap.
			modifier = Modifier.fillMaxWidth().padding(top = (10 * u).dp),
		) {
			Text(
				text = "You now hold",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Disc.Muted,
			)
			Text(
				text = spec.shares,
				style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (15 * u).sp, lineHeight = (19 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Disc.BrightInk,
			)
			Text(
				text = "shares of ${spec.symbol}",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
				color = Disc.Muted,
			)
		}
		Column(verticalArrangement = Arrangement.spacedBy((16 * u).dp), modifier = Modifier.fillMaxWidth()) {
			SheetCta(text = primary, onClick = onPrimary)
			SheetSecondary(text = secondary, onClick = onSecondary)
		}
	}
}

/** The practice ticket's three faces. */
private enum class SheetState { TICKET, FILLED, FAILED }

/**
 * "Couldn't place that trade" (Chinedu_Mobile 1:6036 · Practice buy · Failed, 2026-10-07): the
 * title, the red "Order not placed" line, the stock row, the reassurance, Try again (back to the
 * ticket) and Not now (close). Same 14 rhythm and 30 bottom pad as the other sheets.
 * Shared league (owner, 2026-11-16): a live account's refused order shows it too, and a refused sell reuses it
 * (decision O5, SellFlowHost); `line` is the reassurance - a closed market says when orders open (decision O3,
 * LeagueErrors.failedLine), everything else keeps the authored line.
 */
@Composable
internal fun OrderFailedContent(onTryAgain: () -> Unit, onNotNow: () -> Unit, spec: BuySpec, line: String = com.stak.demo.ui.live.LeagueErrors.AUTHORED_FAILED_LINE) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Column(verticalArrangement = Arrangement.spacedBy((14 * u).dp), modifier = Modifier.fillMaxWidth()) {
		Text(
			text = "Couldn’t place that trade",
			style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (18 * u).sp, lineHeight = (23 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Color.White,
			// The sheet's heading for screen readers, as iOS marks it (round 2 parity, 2026-11-16).
			modifier = Modifier.semantics { heading() },
		)
		Text(
			text = "Order not placed",
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Color(0xFFE5484D),
		)
		NvdaStockRow(spec)
		Text(
			text = line,
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (18 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Disc.Body,
			modifier = Modifier.fillMaxWidth(),
		)
		Column(verticalArrangement = Arrangement.spacedBy((16 * u).dp), modifier = Modifier.fillMaxWidth()) {
			SheetCta(text = "Try again", onClick = onTryAgain)
			SheetSecondary(text = "Not now", onClick = onNotNow)
		}
	}
}

/** 44dp progress ring — #2a3346 track + #69b3ca arc from 12 o'clock. */
@Composable
private fun ProgressRing(progress: Float, u: Float) {
	Canvas(modifier = Modifier.size((44 * u).dp)) {
		val stroke = (4 * u).dp.toPx()
		val inset = (4 * u).dp.toPx()
		val arcSize = androidx.compose.ui.geometry.Size(size.width - inset * 2f, size.height - inset * 2f)
		drawArc(
			color = Color(0xFF2A3346),
			startAngle = 0f, sweepAngle = 360f, useCenter = false,
			topLeft = Offset(inset, inset), size = arcSize,
			style = Stroke(width = stroke, cap = StrokeCap.Round),
		)
		// 0/12 is the track alone (owner, 2026-11-21: "The ring starts empty"): no zero-length arc, so no renderer can
		// leave its round cap as a teal dot at 12 o'clock.
		if (progress > 0f) {
			drawArc(
				color = Disc.Teal,
				startAngle = -90f, sweepAngle = 360f * progress, useCenter = false,
				topLeft = Offset(inset, inset), size = arcSize,
				style = Stroke(width = stroke, cap = StrokeCap.Round),
			)
		}
	}
}

/**
 * Discover · End of deck (CHINEDU 1:2330) — receipt stats + CTAs. The
 * authored copy stands ("Twelve cards, twelve signals" over the 12/12 run);
 * the tiles report THIS run's real Seen / Saved / Bought (user, 2026-09-04,
 * DE-STAK 04 · Discover 1:1916: the authored deck look wins).
 */
@Composable
private fun EndOfDeck(seen: Int, saved: Int, bought: Int, onPracticeBuySaves: () -> Unit, onSwipeAgain: () -> Unit, onReviewSaves: () -> Unit, canReplay: Boolean = true) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Column(
		horizontalAlignment = Alignment.CenterHorizontally,
		modifier = Modifier.fillMaxWidth().padding(horizontal = (20 * u).dp),
	) {
		// Authored column (1:2330): title box 190-218 (lh28), subtitle 226-242
		// (lh16), stats 274, CTA 396, review 457, footnote ~523.5, swipe 577.
		Spacer(modifier = Modifier.height((34 * u).dp))
		Text(
			text = "Deck complete",
			style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (22 * u).sp, lineHeight = (28 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Disc.BrightInk,
			// The page's heading for screen readers, as iOS marks it (round 2 parity, 2026-11-16).
			modifier = Modifier.semantics { heading() },
		)
		Spacer(modifier = Modifier.height((8 * u).dp))
		Text(
			text = "Twelve cards, twelve signals. Your taste graph got smarter.",
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp, lineHeight = (16 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Disc.Muted,
		)
		Spacer(modifier = Modifier.height((32 * u).dp))
		Row(horizontalArrangement = Arrangement.spacedBy((10 * u).dp)) {
			listOf("Seen" to "$seen", "Saved" to "$saved", "Bought" to "$bought").forEach { (label, value) ->
				Column(
					horizontalAlignment = Alignment.CenterHorizontally,
					verticalArrangement = Arrangement.spacedBy((4 * u).dp),
					modifier = Modifier
						.width((110 * u).dp)
						.clip(RoundedCornerShape((12 * u).dp))
						.background(Disc.SheetBg)
						.padding(horizontal = (10 * u).dp, vertical = (14 * u).dp),
				) {
					Text(
						text = label,
						style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = Disc.Muted,
					)
					Text(
						text = value,
						style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (20 * u).sp, lineHeight = (25 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
						color = Disc.BrightInk,
					)
				}
			}
		}
		Spacer(modifier = Modifier.height((52 * u).dp))
		SheetCta(text = "Practice buy your saves", onClick = onPracticeBuySaves)
		Spacer(modifier = Modifier.height((9 * u).dp))
		Box(
			contentAlignment = Alignment.Center,
			modifier = Modifier
				.fillMaxWidth()
				.height((52 * u).dp)
				.border((0.36 * u).dp, Color(0x54343B4F), RoundedCornerShape((6 * u).dp))
				.clickable(
					interactionSource = remember { MutableInteractionSource() },
					indication = com.stak.demo.ui.theme.PressDim,
					// B4 (1:2330 Motion): Review saves -> the My STAK tab, Instant.
					onClick = onReviewSaves,
				),
		) {
			Text(
				text = "Review saves in My STAK",
				style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.Normal, fontSize = (13 * u).sp),
				color = Disc.Muted,
			)
		}
		Spacer(modifier = Modifier.height((14 * u).dp))
		Text(
			text = "A new deck lands tomorrow with your morning brief.",
			style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (10 * u).sp, lineHeight = (13 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
			color = Disc.Muted,
		)
		Spacer(modifier = Modifier.height((40.5 * u).dp))
		// No replay when every card is saved: the run would only show the receipt again (Codex review, PR #166).
		if (canReplay) {
			Box(
				contentAlignment = Alignment.Center,
				modifier = Modifier
					.fillMaxWidth()
					.height((32 * u).dp)
					.clip(RoundedCornerShape((14 * u).dp))
					.clickable(
						interactionSource = remember { MutableInteractionSource() },
						indication = com.stak.demo.ui.theme.PressDim,
						onClick = onSwipeAgain,
					),
			) {
				Text(
					text = "Swipe today’s deck again",
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.Normal, fontSize = (13 * u).sp),
					color = Disc.Muted,
				)
			}
		}
	}
}

/**
 * Buy → Order-filled flow, reused by the Stock Detail page. Confirming
 * morphs the ticket into the success sheet IN PLACE - the authored
 * SMART_ANIMATE 350 ease-out (1:1970 -> 85:1205): content cross-fades
 * while the sheet height animates, nothing clipped (B1).
 */
@Composable
internal fun DiscoverBuyFlow(
	onClose: () -> Unit,
	spec: BuySpec = NVDA_BUY,
	filledPrimary: String = "View in My STAK",
	filledSecondary: String = "Keep exploring",
	ticketSecondary: String = "Not yet",
	// Hosts route the success CTAs to their authored edges (B2/B3/B13/
	// B20); left alone they fall back to a plain close.
	onFilledPrimary: () -> Unit = onClose,
	onFilledSecondary: () -> Unit = onClose,
	// Codex audit (2026-09-04): fired exactly once when Confirm fills the
	// paper order - the shell's Discover ticket counts it into
	// DeckSession.bought; the Simulate / Stock Detail tickets leave it alone.
	onFilled: () -> Unit = {},
	// The host's raise flag: false while the sheet only rides or fades out, so a system Back then
	// reaches the page behind it (owner, 2026-11-15).
	// M3 (owner, 2026-11-21): no close fades any more - false while the sheet rides out with its page or slides down.
	open: Boolean = true,
) {
	var filled by rememberSaveable { mutableStateOf(false) }
	// 11 · States - Practice buy · Failed (Chinedu_Mobile 1:6036, 2026-10-07): an order the ledger refused.
	var failed by rememberSaveable { mutableStateOf(false) }
	// Codex audit (2026-09-04): the chosen stake - the authored $25 by
	// default; both sheets read spec.withAmount(amount), so "You get",
	// "Cash available" after and "You now hold" follow the pills.
	var amount by rememberSaveable { mutableDoubleStateOf(25.0) }
	// Codex audit (2026-09-04, Simulate): "Cash available" is the live paper
	// cash, snapshotted as the ticket opens - Confirm moves the cash into
	// the position, so the receipt's after must stay "before - amount".
	val cashBefore by rememberSaveable { mutableDoubleStateOf(com.stak.demo.ui.simulate.PaperPortfolio.cash) }
	// Shared league (owner, 2026-11-16; design 11.2): a live account's order fills on the server at the live price.
	val liveAccount = com.stak.demo.ui.live.League.isLive
	// The order is out to the server: Confirm rests in its gated look and ignores taps.
	var placing by remember { mutableStateOf(false) }
	// One id per ticket, sent again by Try again so a lost answer never fills twice (design 9.4, OrderIds).
	var orderId by rememberSaveable { mutableStateOf(com.stak.demo.ui.live.OrderIds.mint()) }
	// Why the server refused it: the failed sheet's line (decision O3, LeagueErrors.failedLine).
	var refusedStatus by rememberSaveable { mutableIntStateOf(0) }
	var refusedCode by rememberSaveable { mutableStateOf<String?>(null) }
	// The server's fill: the receipt's price and cash after.
	var fill by remember { mutableStateOf<com.stak.demo.ui.live.LeagueOrderResult?>(null) }
	// The ticket's live quote, from the same API that fills (StakApi on the config's apiBaseUrl, decision O12).
	var quote by remember { mutableStateOf<com.stak.demo.ui.live.StakApi.Quote?>(null) }
	if (liveAccount) {
		LaunchedEffect(spec.symbol) { quote = com.stak.demo.ui.live.StakApi.quote(spec.symbol) }
	}
	val scope = rememberCoroutineScope()
	val live = if (liveAccount) leagueTicket(spec, amount, cashBefore, quote) else spec.withAmount(amount, cashBefore)
	// A success haptic when the paper order fills (owner, 2026-11-15, round 2) - every host's ticket.
	val view = androidx.compose.ui.platform.LocalView.current
	// System Back closes the open sheet exactly like its own dismiss, the scrim tap below (owner,
	// 2026-11-15): on Discover it no longer jumps to Home with the ticket still raised, and on Stock
	// detail it no longer pops the page from under the sheet. Composed after the shell's handler, so
	// it wins while the sheet is up. Mirrors SellFlowHost.
	// M2 for the sheets (owner, 2026-11-21: "Back follows your finger"; finish brief 5): with predictive back on, the
	// gesture draws the sheet down under the thumb and a release short of the commit puts it back (SheetBackHandler).
	com.stak.demo.ui.components.SheetBackHandler(enabled = open) { if (filled) onFilledSecondary() else onClose() }
	// The scrim tap is unauthored - it keeps the per-state plain dismiss.
	SheetScaffold(onDismiss = { if (filled) onFilledSecondary() else onClose() }) {
		AnimatedContent(
			targetState = if (filled) SheetState.FILLED else if (failed) SheetState.FAILED else SheetState.TICKET,
			transitionSpec = {
				ContentTransform(
					fadeIn(tween(350, easing = EaseOut)),
					fadeOut(tween(350, easing = EaseOut)),
					sizeTransform = SizeTransform(clip = false) { _, _ -> tween(350, easing = EaseOut) },
				)
			},
			contentAlignment = Alignment.BottomCenter,
			label = "buyMorph",
		) { state ->
			if (state == SheetState.TICKET) {
				PracticeBuyContent(
					// Every host's Confirm (Discover, Simulate, Stock Detail) fills
					// the order into the shared paper portfolio, then tells the host.
					// The order is checked again at confirm (Codex review, PR #166) - nothing fills past the cash on hand.
					onConfirm = {
						if (!filled && !placing && liveAccount) {
							// Shared league (owner, 2026-11-16; design 11.2): the server fills it at the live price - Confirm
							// dims while it is out; the answer is the receipt, or the failed sheet (1:6036) for a refusal (a
							// closed market, no live price, cash). Never sent again by itself (LeagueErrors.retriesOnce).
							placing = true
							scope.launch {
								val outcome = com.stak.demo.ui.live.League.buy(spec.symbol, amount, orderId)
								placing = false
								when (outcome) {
									is com.stak.demo.ui.live.League.Outcome.Filled -> {
										fill = outcome.result
										orderId = com.stak.demo.ui.live.OrderIds.next(orderId, filled = true)
										onFilled()
										filled = true
										com.stak.demo.ui.components.StakHaptics.success(view)
									}
									is com.stak.demo.ui.live.League.Outcome.Refused -> {
										refusedStatus = outcome.refusal.status
										refusedCode = outcome.refusal.code
										failed = true
									}
								}
							}
						} else if (!filled && !liveAccount) {
							val placed = if (!com.stak.demo.ui.simulate.PaperPortfolio.canBuy(amount)) {
								false
							} else {
								com.stak.demo.ui.simulate.PaperPortfolio.buy(spec, amount); onFilled(); true
							}
							// Practice buy · Failed (1:6036): the ledger would not take the order - the cash is untouched.
							if (placed) {
								filled = true
								com.stak.demo.ui.components.StakHaptics.success(view)
							} else {
								failed = true
							}
						}
					},
					onDismiss = onClose,
					spec = live,
					secondary = ticketSecondary,
					amount = amount,
					onAmount = { amount = it },
					placing = placing,
					liveAccount = liveAccount,
				)
			} else if (state == SheetState.FAILED) {
				val line = if (liveAccount) com.stak.demo.ui.live.LeagueErrors.failedLine(refusedCode?.let { com.stak.demo.ui.live.LeagueRefusal(refusedStatus, it) }) else com.stak.demo.ui.live.LeagueErrors.AUTHORED_FAILED_LINE
				OrderFailedContent(onTryAgain = { failed = false }, onNotNow = onClose, spec = live, line = line)
			} else {
				// Review 2026-09-04: "You now hold" is the whole holding after the
				// fill - a top-up shows the summed shares, not just this order's.
				val receiptShares = com.stak.demo.ui.simulate.PaperPortfolio.pickSpec(spec.symbol)?.shares ?: live.shares
				// A live account's receipt reads the server's fill: its price and the cash after (design 11.2).
				val filledOrder = fill
				val receipt = if (liveAccount && filledOrder != null) {
					live.copy(
						shares = receiptShares,
						priceLine = com.stak.demo.ui.simulate.PaperPortfolio.usd(filledOrder.trade.price) + " today",
						cashAfter = com.stak.demo.ui.simulate.PaperPortfolio.usd(filledOrder.trade.cashAfter),
					)
				} else {
					live.copy(shares = receiptShares)
				}
				OrderFilledContent(onPrimary = onFilledPrimary, onSecondary = onFilledSecondary, spec = receipt, primary = filledPrimary, secondary = filledSecondary)
			}
		}
	}
}

/**
 * A live account's ticket at the chosen stake (shared league, owner 2026-11-16; design 11.2): priced off the live
 * quote - "— today", "—" and "You get —" until it arrives or when it cannot be read (the catalogue ticket's form);
 * the server fills at its own price, so the receipt may differ by the move in between. Cash follows the server's
 * ledger. Mirrors ios DiscoverBuyFlow.ticket().
 */
private fun leagueTicket(spec: BuySpec, amount: Double, cash: Double, quote: com.stak.demo.ui.live.StakApi.Quote?): BuySpec {
	val atAmount = spec.withAmount(amount, cash)
	if (quote == null || quote.price <= 0.0) return atAmount.copy(priceLine = "— today", change = "—", shares = "—")
	return atAmount.copy(
		priceLine = com.stak.demo.ui.simulate.PaperPortfolio.usd(quote.price) + " today",
		change = com.stak.demo.ui.live.LeagueFormat.dayChange(quote.changePercent),
		shares = String.format(java.util.Locale.US, "%.4f", amount / quote.price),
	)
}
