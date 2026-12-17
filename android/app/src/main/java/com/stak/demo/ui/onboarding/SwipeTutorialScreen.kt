package com.stak.demo.ui.onboarding

import com.stak.demo.ui.theme.FIGMA_LINE_BOX
import androidx.compose.animation.core.Animatable
import androidx.compose.animation.core.EaseInOut
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.StartOffset
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.spring
import androidx.compose.animation.core.tween
import androidx.compose.foundation.gestures.awaitEachGesture
import androidx.compose.foundation.gestures.awaitFirstDown
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.State
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.ui.input.pointer.PointerEventPass
import com.stak.demo.ui.components.detectVerticalDragsWithLift
import androidx.compose.ui.semantics.clearAndSetSemantics
import kotlinx.coroutines.delay
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.input.pointer.pointerInput
import com.stak.demo.ui.discover.DeckCard
import androidx.compose.ui.zIndex
import androidx.compose.ui.graphics.TransformOrigin
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.stak.demo.R
import com.stak.demo.ui.discover.DECK
import com.stak.demo.ui.discover.DeckRowTweaks
import com.stak.demo.ui.discover.FrontDeckCard
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.Sora
import com.stak.demo.ui.theme.StakColors
import kotlin.math.roundToInt
import kotlinx.coroutines.launch

// The tutorial deck (1:344) is the Discover deck at 87.4% — the same
// authored queue slabs behind a live front card built from the shared
// Discover card template. Slab poses template-matched to the frame.
private const val DECK_SCALE = 305.75f / 350f

/** The authored mid slab (1:344, 273.5 wide) over the front card (305.75): the queue's next-card geometry. */
private const val MID_SCALE = 273.5f / 305.75f

/**
 * Onboarding · 03 Swipe tutorial — Figma node 1:344 (CHINEDU file, "STEP 3 OF 6").
 *
 * The stacked swipe deck: the authored queue slabs (AAPL and GOOGL at
 * their designed tilts) behind a live front card from the Discover
 * template at the frame's 87.4% scale. Swiping down reshuffles: the
 * front card flies off to the back of the queue and the next design
 * takes the front row, cycling in order. Chevrons + "Swipe down" hint
 * under the stack, Continue/Back below.
 *
 * The swipe IS the Discover deck's swipe (user, 2026-09-07: the practice
 * swipe must be Discover's swipe down, nothing else): commit-first ghost
 * fly-off, fling commit, the mid slab crossfading into the live next card
 * as the drag reveals it, the new front promoting from the slab geometry;
 * a dragged or flying card stays whole past the deck bounds. Same numbers
 * as DiscoverScreen at this deck's 87.4% unit.
 */
@Composable
fun SwipeTutorialScreen(onBack: () -> Unit, onContinue: () -> Unit) {
	// Owner picks 2026-11-16 ("all"): the step bar at 3/6 (P2); until the first touch the chevrons breathe and the
	// front card shows the swipe twice (P1); after a swipe or a Save the STAK mark speaks in the hint's place (P3 + P4);
	// Save answers - "Saved", a firm tap, the line - and writes nothing to My STAK (P5), and a tap on Saved takes it
	// back (C3, 2026-11-21); the third swipe makes Continue glow once (P1). The practice comes back as it was left (P14
	// draft); a Profile retake starts fresh, keeps nothing and leaves the chip inert.
	val retake = remember { com.stak.demo.ui.QuizRetake.active }
	var swiped by rememberSaveable { mutableIntStateOf(if (retake) 0 else OnboardingDraft.practiceSwiped) }
	// P5: the practice cards saved here (C3: a tap on Saved takes one out again): never written to My STAK or the deck run.
	var saved by rememberSaveable { mutableStateOf(if (retake) emptySet() else OnboardingDraft.practiceSaved) }
	// P1: any touch on the deck ends the coaching for good.
	var touched by rememberSaveable { mutableStateOf(if (retake) false else OnboardingDraft.practiceTouched) }
	var glowed by rememberSaveable { mutableStateOf(if (retake) false else OnboardingDraft.practiceGlowed) }
	// P3 + P4: the voice's line, kept so a return shows it at once.
	var line by rememberSaveable { mutableStateOf(if (retake) "" else OnboardingDraft.practiceLine) }
	// Swipes must NEVER be eaten (Discover, user 2026-09-02): the deck
	// advances the moment a swipe commits, and the swiped card flies off as
	// a non-interactive GHOST above the live deck - the finger owns the new
	// front card immediately, so any cadence lands.
	var flyingCard by remember { mutableStateOf<DeckCard?>(null) }
	val flyOffset = remember { Animatable(0f) }
	val flyFade = remember { Animatable(1f) }
	val topOffset = remember { Animatable(0f) }
	// `enter` is the PROMOTE progress: 0 = the authored mid-slab geometry
	// (y 21 / 273.5 wide), 1 = settled in the front slot.
	val enter = remember { Animatable(1f) }
	val frontFade = remember { Animatable(1f) }
	val scope = rememberCoroutineScope()
	val density = LocalDensity.current
	val u = figmaUnit()
	val u2 = u * DECK_SCALE
	// The practice swipe is Discover's swipe (user, 2026-09-07), haptic included: the same light
	// tick as the swipe commits (owner, 2026-11-15, round 2).
	val view = androidx.compose.ui.platform.LocalView.current
	val reduceMotion = com.stak.demo.ui.components.rememberReduceMotion()
	val reduceMotionNow by rememberUpdatedState(reduceMotion)
	val moving = com.stak.demo.ui.components.rememberContinuousMotion()
	// Continue's glow boost (P1): x3 once after the third swipe.
	val glow = remember { Animatable(1f) }
	val keep: () -> Unit = { OnboardingDraft.savePractice(swiped, saved, touched, glowed, line) }
	val touch: () -> Unit = {
		if (!touched) {
			touched = true
			// A nudge in flight hands the card back to the finger.
			scope.launch { topOffset.snapTo(0f) }
			keep()
		}
	}
	// The voice's line after each committed swipe (prototype lineAfter), and the glow at the third.
	val afterSwipe: (Int) -> Unit = { n ->
		line = when (n) {
			1 -> "That’s it. One swipe, next card."
			// In a Profile retake Save stays inert, so swipe 2 never asks for it: the spec's line without P5 (review,
			// 2026-11-16).
			2 -> if (saved.isNotEmpty() || retake) "One more." else "Like one? Tap Save on the card."
			else -> "You’ve got it. Your daily deck has 12 cards like these."
		}
		if (n == 3 && !glowed) {
			glowed = true
			if (!reduceMotionNow) {
				scope.launch {
					glow.animateTo(3f, tween(250, easing = EaseOut))
					glow.animateTo(1f, tween(600, easing = EaseInOut))
				}
			}
		}
		keep()
	}
	// P5: Save answers once per card - the chip reads "Saved" on every card of that stock, a firm tap, the line.
	val practiceSave: (DeckCard) -> Unit = { card ->
		touch()
		if (card.symbol !in saved) {
			saved = saved + card.symbol
			com.stak.demo.ui.components.StakHaptics.confirm(view)
			line = "That’s a save. On your real deck it goes to My STAK."
			keep()
		}
	}
	// C3 (owner, 2026-11-21: "also is not letting me click unsaved. just only saved"; lead ruling, finish brief 4c): a tap
	// on the Saved chip unsaves - every card of that stock reads Save again, the real deck's Unsave haptic (its tick), the
	// lead's line, and the draft keeps the new set. Nothing reaches My STAK either way. Supersedes the 2026-11-15
	// one-way ruling for this practice deck only; a Profile retake's chip stays inert.
	val practiceUnsave: (DeckCard) -> Unit = { card ->
		touch()
		if (card.symbol in saved) {
			saved = saved - card.symbol
			com.stak.demo.ui.components.StakHaptics.tick(view)
			line = "Unsaved. On your real deck it leaves My STAK."
			keep()
		}
	}
	// P1 coaching until the first touch: 1800 ms in (the 300 ms push + 1500) the front card slides 24 deck units
	// down (350 ms EaseInOut) and springs back (spring(0.6, 400)), driving the same offset a finger drives, so the
	// next card shows through; again 4000 ms after, if still untouched; never more. Off under Reduce Motion.
	val coaching = !touched && !reduceMotion
	val nudge: suspend () -> Unit = {
		topOffset.animateTo(with(density) { (24 * u2).dp.toPx() }, tween(350, easing = EaseInOut))
		topOffset.animateTo(0f, spring(dampingRatio = 0.6f, stiffness = 400f))
	}
	LaunchedEffect(coaching) {
		if (!coaching) return@LaunchedEffect
		delay(1800)
		launch { nudge() }
		delay(4000)
		nudge()
	}

	Artboard(modifier = Modifier.background(StakColors.Bg)) {
		Row(
			verticalAlignment = Alignment.CenterVertically,
			modifier = Modifier.fillMaxWidth().padding(horizontal = (20 * u).dp).padding(top = (10 * u).dp, bottom = (4 * u).dp),
		) {
			AuthBackCircle(onClick = onBack)
			StepProgressBar(value = 3f / 6f, modifier = Modifier.weight(1f).padding(horizontal = (12 * u).dp))
			Text(
				text = "STEP 3 OF 6",
				style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Medium, fontSize = (10 * u).sp, letterSpacing = (0.9 * u).sp),
				color = Auth.FaintText,
			)
		}

		Column(
			verticalArrangement = Arrangement.spacedBy((18 * u).dp),
			modifier = Modifier
				.weight(1f)
				.fillMaxWidth()
				.padding(horizontal = (24 * u).dp)
				.padding(top = (14 * u).dp),
		) {
			Column(verticalArrangement = Arrangement.spacedBy((12 * u).dp)) {
				Text(
					text = "Now try a few swipes.",
					style = TextStyle(fontFamily = Sora, fontWeight = FontWeight.SemiBold, fontSize = (24 * u).sp, lineHeight = (31 * u).sp, lineHeightStyle = FIGMA_LINE_BOX),
					color = StakColors.TextPrimary,
				)
				Text(
					text = "Swipe down for the next card. Save what you like.",
					style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (12 * u).sp),
					color = Auth.SubtitleGray,
				)
			}

			Column(
				horizontalAlignment = Alignment.CenterHorizontally,
				modifier = Modifier.weight(1f).fillMaxWidth().padding(top = (10 * u).dp),
			) {
				// The deck — the authored queue slabs stay put while the live
				// front card cycles. User's motion (2026-08-21): swipe down
				// reshuffles the front card to the back and the next takes the
				// front row in an organized sequence — the Discover grammar.
				// The card rows: this frame's card authors looser text gaps than a
				// uniform 87.4% scale of the Discover card (1:1627) — render-fitted
				// against the 2x export of 1:344 (re-fitted 2026-09-05 on StakTest
				// after FIGMA_LINE_BOX: the old (0.85, 0.85, 1.65, 0.4) left every
				// card row 2.2-3.2 low).
				val rows = DeckRowTweaks(overlay = -1.35f, headline = 0.55f, price = 0.95f, tip = 0.1f)
				Box(
					modifier = Modifier
						.size((306 * u).dp, (423.07 * u).dp)
						// UNCLIPPED and above its siblings, like Discover: a dragged
						// or flying card stays WHOLE past the deck bounds, passing
						// over the hint/CTA zone like a real card deck.
						.zIndex(1f)
						// Keyed on u (owner pick C, 2026-11-16): a resize, fold or rotation restarts the detector with the
						// new commit distances and fly-off.
						.pointerInput(u) {
							// The commit decision reads a PLAIN var written in the
							// drag callback itself - never the animatable, whose
							// queued snapTo can lag the finger on starved frames.
							var dragTotal = 0f
							var maxVel = 0f
							// M6 (owner, 2026-11-21: "All of them" to option 7, "Flicks keep your finger's speed on the Discover
							// deck"; finish brief 5): the practice swipe is Discover's swipe (user, 2026-09-07), so it carries
							// the finger's release speed the same way - DeckFling for the fly-off, StakSpring for the way back.
							// The commit rule below is unchanged.
							// A2 (lead ruling, finish brief 5e, 2026-11-22; review G5): as Discover's deck, the release comes from the
							// shared DragLift, which sees the lift (detectVerticalDragsWithLift): a practice swipe that stopped and
							// rested before the finger lifted lets go with no speed and is no fling (DeckFling.flung).
							detectVerticalDragsWithLift(
								onDragStart = { dragTotal = 0f; maxVel = 0f },
								onDragEnd = { lift ->
									val committed = dragTotal
									val flung = com.stak.demo.ui.discover.DeckFling.flung(maxVel, lift.rested)
									// Down positive, px/s; none after a rest (A2).
									val release = lift.velocity(viewConfiguration.maximumFlingVelocity).y
									scope.launch {
										val commitPx = with(density) { (110 * u2).dp.toPx() }
										// Commit on distance OR on a fling - a fast short
										// flick advances too (the Instagram rule).
										if (committed > commitPx || (flung && committed > with(density) { (20 * u2).dp.toPx() })) {
											com.stak.demo.ui.components.StakHaptics.tick(view)
											// The frame's card shuffle, commit-first: the swiped
											// card becomes the ghost and the deck advances NOW -
											// a second swipe grabs the next card even while the
											// ghost is still flying.
											flyingCard = DECK[swiped % 3]
											flyFade.snapTo(1f)
											flyOffset.snapTo(committed)
											swiped += 1
											// P3 + P4: the voice answers the swipe; the third makes Continue glow (P1).
											afterSwipe(swiped)
											topOffset.snapTo(0f)
											// The new front takes over at the mid-slab geometry
											// the finger just revealed, then promotes forward.
											enter.snapTo(0f)
											// A velocity flick can commit before the crossfade
											// finished - pick the alpha up from the reveal.
											frontFade.snapTo((committed / commitPx).coerceIn(0f, 1f))
											launch { frontFade.animateTo(1f, tween(120, easing = EaseOut)) }
											// M6: on at the finger's speed, never slower than the authored 280 / 300 (DeckFling); I-09's
											// deck part: under Reduce Motion the ghost fades where it is, as Discover's.
											val flyTo = with(density) { (500 * u2).dp.toPx() }
											val flyMillis = com.stak.demo.ui.discover.DeckFling.flyMillis(remainingPx = flyTo - committed, releasePxPerMs = release / 1000f)
											if (!reduceMotionNow) launch { flyOffset.animateTo(flyTo, tween(flyMillis, easing = EaseOut)) }
											launch { enter.animateTo(1f, tween(200, easing = EaseOut)) }
											flyFade.animateTo(0f, tween(com.stak.demo.ui.discover.DeckFling.fadeMillis(flyMillis), easing = EaseOut))
											flyingCard = null
										} else {
											// M6: the critically damped M1 spring with the speed toward rest - was tween(180).
											topOffset.animateTo(0f, com.stak.demo.ui.components.StakSpring.spec(), com.stak.demo.ui.components.StakSpring.returnVelocity(topOffset.value, release))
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
						}
						// P1: the first touch anywhere on the deck (a drag, a tap, the Save chip) ends the coaching for
						// good. Observes the down on the Initial pass and consumes nothing; keyed on u like the drag.
						.pointerInput(u) {
							awaitEachGesture {
								awaitFirstDown(requireUnconsumed = false, pass = PointerEventPass.Initial)
								touch()
							}
						},
				) {
					val commitPx = with(density) { (110 * u2).dp.toPx() }
					// Z8 (lead ruling, finish brief 5d, 2026-11-22): the two slabs come from the decoded-bitmap cache - a start
					// that is signed out prepares them once the splash has gone and holds them until the onboarding ends. The
					// same BitmapPainter painterResource gave.
					Image(
						painter = com.stak.demo.ui.components.StakBitmaps.painter(R.drawable.tutorial_card_googl),
						contentDescription = null,
						modifier = Modifier.offset(x = (33.5 * u).dp, y = 0.dp).size((238.75 * u).dp, (290.75 * u).dp),
					)
					// As the drag exposes the mid slab it crossfades into the LIVE
					// next card at the SAME authored geometry (Discover's rule), so
					// the queue always tells the truth.
					Image(
						painter = com.stak.demo.ui.components.StakBitmaps.painter(R.drawable.tutorial_card_aapl),
						contentDescription = null,
						modifier = Modifier
							.offset(x = (15.5 * u).dp, y = (21 * u).dp)
							.size((273.5 * u).dp, (309.5 * u).dp)
							.graphicsLayer { alpha = 1f - (topOffset.value / commitPx).coerceIn(0f, 1f) },
					)
					FrontDeckCard(
						card = DECK[(swiped + 1) % 3],
						onSave = {},
						// P5: every card of a saved stock reads "Saved".
						saved = DECK[(swiped + 1) % 3].symbol in saved,
						u = u2,
						rows = rows,
						// X6 (lead, finish brief 5, 2026-11-22): the practice deck's chips never speak of My STAK.
						chipWords = com.stak.demo.ui.discover.SaveChipWords.PRACTICE,
						modifier = Modifier
							.align(Alignment.TopCenter)
							.offset(y = (21 * u).dp)
							.graphicsLayer {
								alpha = (topOffset.value / commitPx).coerceIn(0f, 1f)
								transformOrigin = TransformOrigin(0.5f, 0f)
								scaleX = MID_SCALE
								scaleY = MID_SCALE
							},
					)
					FrontDeckCard(
						card = DECK[swiped % 3],
						// P5 (owner pick, 2026-11-16): Save answers; C3 (2026-11-21): Saved answers too, unsaving. Nothing
						// reaches My STAK. In a Profile retake the chip stays inert, as before (no onUnsave: a Saved chip
						// would have no tap target there).
						onSave = if (retake) ({}) else ({ practiceSave(DECK[swiped % 3]) }),
						onUnsave = if (retake) null else ({ practiceUnsave(DECK[swiped % 3]) }),
						saved = DECK[swiped % 3].symbol in saved,
						u = u2,
						rows = rows,
						// X6 (lead, finish brief 5, 2026-11-22: "the practice deck's Save/Saved chip tells screen readers only
						// "Save" / "Saved" (and the unsave action as "Unsave"), never "My STAK""): its own words, not
						// Discover's "Save to My STAK" / "Remove from My STAK".
						chipWords = com.stak.demo.ui.discover.SaveChipWords.PRACTICE,
						modifier = Modifier
							.align(Alignment.TopCenter)
							.offset(y = (47.5 * u).dp)
							.offset { IntOffset(0, topOffset.value.roundToInt()) }
							.graphicsLayer {
								// The promote: from the authored mid-slab geometry
								// (y 21, 273.5 wide) into the front slot as `enter`
								// settles - the queue visibly steps forward.
								alpha = frontFade.value
								transformOrigin = TransformOrigin(0.5f, 0f)
								val e = enter.value
								translationY = (21f - 47.5f) * u * this.density * (1f - e)
								val s = MID_SCALE + (1f - MID_SCALE) * e
								scaleX = s
								scaleY = s
							},
					)
					flyingCard?.let { ghost ->
						// The swiped-away card flying off above the live deck;
						// no handlers - input falls through to the front card.
						FrontDeckCard(
							card = ghost,
							onSave = {},
							saved = ghost.symbol in saved,
							u = u2,
							rows = rows,
							chipWords = com.stak.demo.ui.discover.SaveChipWords.PRACTICE,
							modifier = Modifier
								.align(Alignment.TopCenter)
								.offset(y = (47.5 * u).dp)
								.offset { IntOffset(0, flyOffset.value.roundToInt()) }
								.graphicsLayer { alpha = flyFade.value },
						)
					}
				}
				Spacer(modifier = Modifier.size((9 * u).dp))
				// The hint and the guide voice share one slot (P3 + P4): after the first swipe or Save the hint fades
				// (150 ms) and the STAK mark speaks in its place, centred; two lines grow into the free space under it.
				// Gone for good once the mark has spoken: an unsave (C3) can empty `saved` again under its line.
				val hintGone = swiped > 0 || saved.isNotEmpty() || line.isNotEmpty()
				val hintAlpha = remember { Animatable(if (hintGone) 0f else 1f) }
				LaunchedEffect(hintGone) {
					if (hintGone) {
						if (reduceMotion) hintAlpha.snapTo(0f) else hintAlpha.animateTo(0f, tween(150, easing = LinearEasing))
					}
				}
				Box(contentAlignment = Alignment.TopCenter, modifier = Modifier.fillMaxWidth()) {
					// Gesture hint — twin chevrons at 50% + "Swipe down".
					Column(
						horizontalAlignment = Alignment.CenterHorizontally,
						verticalArrangement = Arrangement.spacedBy((4 * u).dp),
						modifier = Modifier
							.graphicsLayer { alpha = hintAlpha.value }
							.then(if (hintGone) Modifier.clearAndSetSemantics { } else Modifier),
					) {
						// P1: until the first touch the pair breathes (alpha 0.5 -> 1 -> 0.5, 3u down and back, 1200 ms,
						// the lower one 150 ms behind); stopped, it is the authored still pair at 50%.
						val breathing = coaching && moving
						val upper: State<Float>?
						val lower: State<Float>?
						if (breathing) {
							val breathe = rememberInfiniteTransition(label = "breathe")
							upper = breathe.animateFloat(0f, 1f, infiniteRepeatable(tween(1200, easing = LinearEasing)), label = "breatheUpper")
							lower = breathe.animateFloat(0f, 1f, infiniteRepeatable(tween(1200, easing = LinearEasing), initialStartOffset = StartOffset(150)), label = "breatheLower")
						} else {
							upper = null
							lower = null
						}
						Column(
							verticalArrangement = Arrangement.spacedBy((1 * u).dp),
							modifier = Modifier.alpha(if (breathing) 1f else 0.5f),
						) {
							ChevronDown(u, upper)
							ChevronDown(u, lower)
						}
						Text(
							text = "Swipe down",
							style = TextStyle(fontFamily = Geist, fontWeight = FontWeight.Normal, fontSize = (8.73 * u).sp),
							color = Auth.FaintText,
						)
					}
					GuideVoice(text = line, centered = true)
				}
			}
		}

		Column(
			verticalArrangement = Arrangement.spacedBy((10 * u).dp),
			modifier = Modifier.fillMaxWidth().padding(top = (8 * u).dp, bottom = (26 * u).dp),
		) {
			AuthCta(text = "Continue", glowBoost = { glow.value }, onClick = onContinue)
			AuthSecondaryButton(text = "Back", onClick = onBack)
		}
	}
}

/**
 * The authored 13.97x6.98 down-chevron (1:487 / 1:489): the exported
 * vector - stroke #5C6B85 at 1.75, round caps, the glyph inset inside
 * its frame. Was a hand-drawn corner-to-corner #819ABB 1.6 stroke
 * (exact-design audit 2026-09-04).
 */
@Composable
private fun ChevronDown(u: Float, breath: State<Float>? = null) {
	Image(
		painter = painterResource(R.drawable.ic_swipe_chevron),
		contentDescription = null,
		modifier = Modifier
			.size((13.97 * u).dp, (6.98 * u).dp)
			.then(
				if (breath == null) {
					Modifier
				} else {
					Modifier.graphicsLayer {
						val b = breathOf(breath.value)
						alpha = 0.5f + 0.5f * b
						translationY = 3f * u * this.density * b
					}
				},
			),
	)
}

/** The breathe (P1): 0 -> 1 -> 0 over one loop, each half 600 ms EaseInOut. */
private fun breathOf(phase: Float): Float = EaseInOut.transform(if (phase < 0.5f) phase * 2f else (1f - phase) * 2f)
