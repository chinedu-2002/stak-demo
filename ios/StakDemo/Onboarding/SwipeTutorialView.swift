import SwiftUI

/// One deck card's designed content (art + copy at the front-card scale) —
/// the shared Discover card grammar (template 1:1740). Mirrors DECK in
/// android/ ui/discover/DiscoverScreen.kt (private on iOS, so restated here).
private struct DeckCard {
	let art: String
	let ticker: String
	let headline: String
	let price: String
	let change: String
	let tip: String
	let cardTop: Color
	let artBg: Color

	/// "NVDA · NVIDIA Corp" -> "NVDA": the practice Save keeps symbols (P5), as Discover's DeckCard.symbol does.
	var symbol: String { ticker.components(separatedBy: " · ").first ?? ticker }
}

private let deck: [DeckCard] = [
	DeckCard(
		art: "DiscCardNVDA", ticker: "NVDA · NVIDIA Corp",
		headline: "Chip demand is outrunning supply, and NVIDIA sets the prices.",
		price: "$122.10", change: "▲ 2.4% today",
		tip: "Chip stocks swing hard. Small stakes, long views.",
		cardTop: Color(argb: 0xFF152A47), artBg: Color(argb: 0xFF142844)
	),
	DeckCard(
		art: "DiscCardAAPL", ticker: "AAPL · Apple Inc",
		headline: "Two billion devices, and every one of them keeps paying Apple.",
		price: "$229.35", change: "▲ 1.2% today",
		tip: "Steady giants move slower. Stable stocks often do.",
		// One colour for every card, the Figma front card's (1:1854; owner, 2026-11-15: "make same colour for all cards").
		cardTop: Color(argb: 0xFF152A47), artBg: Color(argb: 0xFF142844)
	),
	DeckCard(
		art: "DiscCardGOOGL", ticker: "GOOGL · Alphabet Inc",
		headline: "Search pays for everything, and nine billion-user products ride behind it.",
		price: "$178.90", change: "▲ 0.8% today",
		tip: "Ad money tracks the economy. Some quarters drift.",
		// One colour for every card (owner, 2026-11-15), as above.
		cardTop: Color(argb: 0xFF152A47), artBg: Color(argb: 0xFF142844)
	)
]

// The tutorial deck (1:344) is the Discover deck at 87.4% — the same
// authored queue slabs behind a live front card built from the shared
// Discover card template. Slab poses template-matched to the frame.
private let deckScale: CGFloat = 305.75 / 350

/// The authored mid slab (1:344, 273.5 wide) over the front card (305.75): the queue's next-card geometry.
private let midScale: CGFloat = 273.5 / 305.75

/// Onboarding · 03 Swipe tutorial — Figma node 1:344 (CHINEDU file, "STEP 3 OF 6").
///
/// The stacked swipe deck: the authored queue slabs (AAPL and GOOGL at
/// their designed tilts) behind a live front card from the Discover
/// template at the frame's 87.4% scale. Swiping down reshuffles: the
/// front card flies off to the back of the queue and the next design
/// takes the front row, cycling in order. Chevrons + "Swipe down" hint
/// under the stack, Continue/Back below.
///
/// The swipe IS the Discover deck's swipe (user, 2026-09-07: the practice
/// swipe must be Discover's swipe down, nothing else): commit-first ghost
/// fly-off, fling commit, the mid slab crossfading into the live next card
/// as the drag reveals it, the new front promoting from the slab geometry;
/// a dragged or flying card stays whole past the deck bounds. Same numbers
/// as DiscoverView at this deck's 87.4% unit.
///
/// Owner picks of 2026-11-16 ("all"): P2 - the step bar (3/6) beside the label. P1 - until the first touch the
/// chevrons breathe and the front card shows the swipe (24 deck units down at 1.8 s and again 4 s later, springing
/// back; never more than twice); after the third swipe Continue's glow brightens once. P3 + P4 - after the first
/// swipe or Save the STAK mark's line takes the hint's slot, centred. P5 - Save responds: the chip reads "Saved" with
/// the filled glyph on every card of that stock, a firm tap plays and the mark says so. C3 (owner, 2026-11-21: "also
/// is not letting me click unsaved. just only saved") - a tap on Saved unsaves: the chip reads Save again, the real
/// deck's light unsave tick plays and the mark says "Unsaved. On your real deck it leaves My STAK." It is a demo
/// ("anything user does should not have a inter in the main product"): nothing is written to My STAK, the deck, its
/// ring, the streak or the taste either way - only this page's own state and the draft below. In a retake the chip
/// stays inert and nothing is kept. P14 - outside a retake the swipes, saves, the first touch, the glow and the line
/// are kept on the phone, so a return or a relaunch picks up where the practice was. Reduce Motion: no breathe, no
/// nudge, no glow. Ported from android/ ui/onboarding/SwipeTutorialScreen.kt.
struct SwipeTutorialView: View {
	let onBack: () -> Void
	let onContinue: () -> Void

	/// Committed swipes - the deck position (P14: from the draft outside a retake). Defaults read statics only.
	@State private var swiped: Int = QuizRetake.active ? 0 : OnboardingDraft.shared.practiceSwiped
	/// The practice saves (symbols): Save adds one (P5), a tap on Saved takes it out (C3, 2026-11-21); never in a retake.
	@State private var saved: Set<String> = QuizRetake.active ? [] : OnboardingDraft.shared.practiceSaved
	/// The first touch ends the coaching for good (P1).
	@State private var touched: Bool = QuizRetake.active ? false : OnboardingDraft.shared.practiceTouched
	/// The one-time Continue glow has played (P1).
	@State private var glowed: Bool = QuizRetake.active ? false : OnboardingDraft.shared.practiceGlowed
	/// What the STAK mark says in the hint's slot; "" = the hint shows (P3 + P4).
	@State private var line: String = SwipeTutorialView.startLine()
	/// Continue's glow multiplier: 1 as authored, 3 at the glow's peak (P1).
	@State private var ctaGlow: CGFloat = 1
	/// Bumped by the first touch, so a nudge's spring-back never fires late.
	@State private var nudgeGen = 0
	/// When the coaching started: the chevrons breathe from it.
	@State private var breatheStart = Date()
	/// One firm tap per practice Save (P5; StakHaptics.confirm on android).
	@State private var feelSave = 0
	/// One light tap per practice unsave - the tick the real deck's unsave plays (C3, lead 2026-11-21; DiscoverView's
	/// feelTick, StakHaptics.tick on android).
	@State private var feelUnsave = 0
	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	@State private var dragOffset: CGFloat = 0
	@State private var frontOpacity: Double = 1
	// Promote progress: 0 = the authored mid-slab geometry (y 21 / 273.5
	// wide), 1 = settled in the front slot.
	@State private var promote: CGFloat = 1
	// Swipes must NEVER be eaten (Discover, user 2026-09-02): the deck
	// advances the moment a swipe commits and the swiped card flies off as
	// a non-interactive GHOST above the live deck - the finger owns the new
	// front card immediately, so any cadence lands.
	@State private var flyingCard: DeckCard? = nil
	@State private var flyOffset: CGFloat = 0
	@State private var flyFade: Double = 0
	@State private var flyGen = 0

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		let u2 = u * deckScale
		Artboard {
			// P2 (owner pick, 2026-11-16): the step bar between the back circle and the label, 12u from each.
			HStack(spacing: 0) {
				AuthBackCircle(action: onBack)
				StepProgressBar(value: 3.0 / 6.0)
					.padding(.horizontal, 12 * u)
				Text("STEP 3 OF 6")
					.font(StakFont.geist(10 * u, .medium))
					.tracking(0.9 * u)
					.foregroundStyle(Auth.faintText)
			}
			.padding(.horizontal, 20 * u)
			.padding(.top, 10 * u)
			.padding(.bottom, 4 * u)

			VStack(alignment: .leading, spacing: 18 * u) {
				VStack(alignment: .leading, spacing: 12 * u) {
					Text("Now try a few swipes.")
						.font(StakFont.sora(24 * u, .semiBold))
						.stakLineHeight(31 * u, size: 24 * u, face: .sora)
						.foregroundStyle(StakColors.textPrimary)
					Text("Swipe down for the next card. Save what you like.")
						.font(StakFont.geist(12 * u))
						.foregroundStyle(Auth.subtitleGray)
				}
				.frame(maxWidth: .infinity, alignment: .leading)

				VStack(spacing: 0) {
					// The deck — the authored queue slabs stay put while the live
					// front card cycles. User's motion (2026-08-21): swipe down
					// reshuffles the front card to the back and the next takes the
					// front row in an organized sequence — the Discover grammar.
					ZStack(alignment: .topLeading) {
						let reveal = min(1, max(0, dragOffset / (110 * u2)))
						Image("TutorialCardGOOGL")
							.resizable()
							.frame(width: 238.75 * u, height: 290.75 * u)
							.offset(x: 33.5 * u, y: 0)
						// As the drag exposes the mid slab it crossfades into the LIVE
						// next card at the SAME authored geometry (Discover's rule), so
						// the queue always tells the truth.
						Image("TutorialCardAAPL")
							.resizable()
							.frame(width: 273.5 * u, height: 309.5 * u)
							.offset(x: 15.5 * u, y: 21 * u)
							.opacity(1 - reveal)
						let next = deck[(swiped + 1) % 3]
						FrontDeckCard(card: next, onSave: {}, u: u2, saved: saved.contains(next.symbol))
							.scaleEffect(midScale, anchor: .top)
							.opacity(reveal)
							.frame(maxWidth: .infinity, alignment: .top)
							.offset(y: 21 * u)
							.allowsHitTesting(false)
						// The promote: from the authored mid-slab geometry (y 21,
						// 273.5 wide) into the front slot as `promote` settles - the
						// queue visibly steps forward.
						// P5 (owner pick, 2026-11-16): its chip saves the practice card; C3 (2026-11-21): Saved unsaves it (practiceSave).
						let front = deck[swiped % 3]
						FrontDeckCard(card: front, onSave: { practiceSave(front) }, u: u2, saved: saved.contains(front.symbol))
							.scaleEffect(midScale + (1 - midScale) * promote, anchor: .top)
							.opacity(frontOpacity)
							.frame(maxWidth: .infinity, alignment: .top)
							.offset(y: 47.5 * u - 26.5 * u * (1 - promote) + dragOffset)
						if let ghost = flyingCard {
							// The swiped-away card flying off above the live deck;
							// input falls through to the front card.
							FrontDeckCard(card: ghost, onSave: {}, u: u2, saved: saved.contains(ghost.symbol))
								.opacity(flyFade)
								.frame(maxWidth: .infinity, alignment: .top)
								.offset(y: 47.5 * u + flyOffset)
								.allowsHitTesting(false)
						}
					}
					.frame(width: 306 * u, height: 423.07 * u, alignment: .topLeading)
					// Unclipped and above its siblings, like Discover: a dragged or
					// flying card stays WHOLE past the deck bounds, passing over the
					// hint/CTA zone like a real card deck.
					.zIndex(1)
					.contentShape(Rectangle())
					.gesture(
						DragGesture()
							.onChanged { value in
								dragOffset = max(0, value.translation.height)
							}
							.onEnded { value in
								let committed = max(0, value.translation.height)
								// Commit on distance OR on a fling (the predicted end
								// folds velocity in) - a fast short flick advances too,
								// the Instagram rule (Discover, 2026-09-02).
								let flung = value.predictedEndTranslation.height > 110 * u2 && committed > 20 * u2
								// M6 (owner ruling 2026-11-21, "All of them": item 7; finish brief 5): the practice swipe is
								// Discover's swipe (user, 2026-09-07), so it carries the finger's release speed the same way -
								// DeckFling for the fly-off, StakSpring for the way back. The commit rule above is unchanged.
								let speed: CGFloat = value.velocity.height
								if committed > 110 * u2 || flung {
									// The swipe count once this one lands (P3 reactions, P1 glow, P14 draft).
									let count = swiped + 1
									// The frame's card shuffle, commit-first: the swiped
									// card becomes the ghost and the deck advances NOW - a
									// second swipe grabs the next card even while the
									// ghost is still flying.
									flyingCard = deck[swiped % 3]
									flyGen += 1
									let gen = flyGen
									var reset = Transaction()
									reset.disablesAnimations = true
									withTransaction(reset) {
										flyOffset = committed
										flyFade = 1
										swiped += 1
										dragOffset = 0
										// The new front takes over at the mid-slab geometry
										// the finger just revealed, then promotes forward.
										promote = 0
										// A velocity flick can commit before the crossfade
										// finished - pick the alpha up from the reveal.
										frontOpacity = Double(min(1, committed / (110 * u2)))
									}
									// M6: on at the finger's speed, never slower than the authored 0.28 / 0.3 (DeckFling); I-09
									// (android's twin too): under Reduce Motion the ghost fades where it is, as Discover's.
									let flyTo: CGFloat = 500 * u2
									let fly: Double = DeckFling.fly(remaining: flyTo - committed, speed: speed)
									let fade: Double = DeckFling.fade(fly: fly)
									let flies: Bool = !reduceMotion
									DispatchQueue.main.async {
										if flies { withAnimation(.easeOut(duration: fly)) { flyOffset = flyTo } }
										withAnimation(.easeOut(duration: fade)) { flyFade = 0 }
										withAnimation(.easeOut(duration: 0.2)) { promote = 1 }
										withAnimation(.easeOut(duration: 0.12)) { frontOpacity = 1 }
									}
									DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
										if gen == flyGen { flyingCard = nil }
									}
									afterSwipe(count)
								} else {
									// M6: M1's critically damped spring with the finger's speed toward rest (none past it) - it
									// was Compose's tween(180), FastOutSlowIn; android's is the same spring now.
									withAnimation(StakSpring.settle(offset: committed, velocity: speed)) { dragOffset = 0 }
								}
							}
					)
					// P1: any touch on the deck - a drag, a tap, the chip - ends the coaching for good. Outermost, so it
					// runs beside the swipe and the chip and never takes their touches.
					.simultaneousGesture(
						DragGesture(minimumDistance: 0)
							.onChanged { _ in touch() }
					)

					Spacer().frame(height: 9 * u)

					// Gesture hint — twin chevrons at 50% + "Swipe down". P1: they breathe until the first touch.
					// P3 + P4: after the first swipe or Save the hint fades out (150 ms) and the STAK mark's line takes
					// its slot, centred; a two-line bubble grows into the free space below (up to 52u).
					ZStack(alignment: .top) {
						VStack(spacing: 4 * u) {
							PracticeChevrons(breathing: !touched && !reduceMotion, start: breatheStart, u: u)
							Text("Swipe down")
								.font(StakFont.geist(8.73 * u))
								.foregroundStyle(Auth.faintText)
						}
						.opacity(line.isEmpty ? 1 : 0)
						.animation(reduceMotion ? nil : .linear(duration: 0.15), value: line.isEmpty)
						.accessibilityHidden(!line.isEmpty)
						GuideVoice(text: line, centered: true)
					}

					Spacer(minLength: 0)
				}
				.frame(maxWidth: .infinity)
				.padding(.top, 10 * u)
			}
			.padding(.horizontal, 24 * u)
			.padding(.top, 14 * u)

			VStack(spacing: 10 * u) {
				// P1: the glow brightens once after the third swipe (glow x3, then back).
				AuthCta(text: "Continue", glow: ctaGlow, action: onContinue)
				AuthSecondaryButton(text: "Back", action: onBack)
			}
			.padding(.top, 8 * u)
			.padding(.bottom, 26 * u)
		}
		.background(StakColors.bg.ignoresSafeArea())
		// A practice swipe that commits plays Discover's light tick (round 2 follow-up I9; android's
		// SwipeTutorialScreen plays StakHaptics.tick there). `swiped` changes only when a swipe commits.
		.sensoryFeedback(.impact(weight: .light), trigger: swiped)
		// P5: a practice Save plays the firm confirm, as a Save does everywhere (StakHaptics.confirm on android).
		.sensoryFeedback(.impact(weight: .medium), trigger: feelSave)
		// C3: a practice unsave plays the light tick, as the real deck's unsave does (StakHaptics.tick on android).
		.sensoryFeedback(.impact(weight: .light), trigger: feelUnsave)
		// P1 nudge: 1.8 s in (the 300 ms push plus 1.5 s) the front card shows the swipe, and again 4 s after that,
		// while nothing has been touched.
		.task {
			guard !touched, !reduceMotion else { return }
			try? await Task.sleep(for: .seconds(1.8))
			if Task.isCancelled { return }
			// The UI work hops to the main queue, the house form after an await.
			DispatchQueue.main.async { nudge() }
			try? await Task.sleep(for: .seconds(4))
			if Task.isCancelled { return }
			DispatchQueue.main.async { nudge() }
		}
	}

	/// The line already said when the practice comes back (P14); "" on a first visit or in a retake.
	private static func startLine() -> String {
		guard !QuizRetake.active else { return "" }
		let draft = OnboardingDraft.shared
		if !draft.practiceLine.isEmpty { return draft.practiceLine }
		guard draft.practiceSwiped > 0 || !draft.practiceSaved.isEmpty else { return "" }
		return lineAfter(max(1, draft.practiceSwiped), saved: !draft.practiceSaved.isEmpty)
	}

	/// The STAK mark's line after swipe n (P3; the prototype's lineAfter).
	private static func lineAfter(_ n: Int, saved: Bool) -> String {
		if n == 1 { return "That’s it. One swipe, next card." }
		if n == 2 { return saved ? "One more." : "Like one? Tap Save on the card." }
		return "You’ve got it. Your daily deck has 12 cards like these."
	}

	/// The mark says a line; outside a retake it is kept (P14).
	private func say(_ text: String) {
		line = text
		if !QuizRetake.active { OnboardingDraft.shared.practiceLine = text }
	}

	/// A swipe committed (`count` = swipes so far): the line, the kept count, and after the third the one-time glow.
	private func afterSwipe(_ count: Int) {
		// In a Profile retake Save stays inert, so swipe 2 never asks for it: the spec's line without P5 (review,
		// 2026-11-16). Mirrors android SwipeTutorialScreen afterSwipe.
		say(Self.lineAfter(count, saved: !saved.isEmpty || QuizRetake.active))
		if !QuizRetake.active { OnboardingDraft.shared.practiceSwiped = count }
		guard count == 3, !glowed else { return }
		glowed = true
		if !QuizRetake.active { OnboardingDraft.shared.practiceGlowed = true }
		guard !reduceMotion else { return }
		// Continue's two authored teal shadows brighten to 3x over 250 ms EaseOut, back over 600 ms EaseInOut.
		withAnimation(.easeOut(duration: 0.25)) { ctaGlow = 3 }
		DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
			withAnimation(.easeInOut(duration: 0.6)) { ctaGlow = 1 }
		}
	}

	/// The first touch ends the coaching for good: the breathing stops, a nudge in flight goes home, nothing nudges
	/// again (outside a retake it is kept).
	private func touch() {
		guard !touched else { return }
		touched = true
		nudgeGen += 1
		if !QuizRetake.active { OnboardingDraft.shared.practiceTouched = true }
		// A nudge in flight hands the card back at once - android's snapTo(0f), the prototype's stopNudge (review,
		// 2026-11-16; was a spring back) - and a drag then takes the offset over from rest.
		if dragOffset != 0 {
			var still = Transaction()
			still.disablesAnimations = true
			withTransaction(still) { dragOffset = 0 }
		}
	}

	/// P5 (owner pick, 2026-11-16): Save on a practice card - the chip reads Saved on every card of that stock, a firm
	/// tap, the mark's line. C3 (lead's ruling, 2026-11-21; supersedes the 2026-11-15 one-way rule for the practice
	/// only): a tap on Saved unsaves - the chip reads Save again, the real deck's light tick, the mark's line - and the
	/// draft keeps the new set. Nothing goes to My STAK or the deck either way. Inert in a retake.
	private func practiceSave(_ card: DeckCard) {
		touch()
		guard !QuizRetake.active else { return }
		if saved.contains(card.symbol) {
			saved.remove(card.symbol)
			OnboardingDraft.shared.practiceSaved = saved
			feelUnsave += 1
			say("Unsaved. On your real deck it leaves My STAK.")
			return
		}
		saved.insert(card.symbol)
		OnboardingDraft.shared.practiceSaved = saved
		feelSave += 1
		say("That’s a save. On your real deck it goes to My STAK.")
	}

	/// P1 nudge: the front card slides 24 deck units down over 350 ms EaseInOut, driving the offset a finger drives
	/// (so the next card shows through as under a finger), then springs back (response 0.31, damping 0.6; about 2
	/// units of overshoot). A touch on the way takes over.
	private func nudge() {
		guard !touched, !reduceMotion else { return }
		let u2 = figmaUnit * deckScale
		let gen = nudgeGen
		withAnimation(.easeInOut(duration: 0.35)) { dragOffset = 24 * u2 }
		DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
			guard gen == nudgeGen, !touched else { return }
			withAnimation(.spring(response: 0.31, dampingFraction: 0.6)) { dragOffset = 0 }
		}
	}
}

/// The hint's twin chevrons (1:487 / 1:489). Still: the authored pair at 50%. Breathing (P1, until the first touch;
/// never under Reduce Motion): the pair at full strength while each chevron runs 0.5 -> 1 -> 0.5 alpha and 0 -> 3u ->
/// 0 down over 1.2 s (ease in and out each way), the lower one 150 ms behind - only while the page is up (the
/// timeline pauses when it stops). Mirrors android's breathe.
private struct PracticeChevrons: View {
	let breathing: Bool
	let start: Date
	let u: CGFloat

	var body: some View {
		TimelineView(.animation(minimumInterval: nil, paused: !breathing)) { context in
			let t = context.date.timeIntervalSince(start)
			VStack(spacing: 1 * u) {
				ChevronDown(u: u)
					.opacity(breathing ? 0.5 + 0.5 * Self.wave(t) : 1)
					.offset(y: breathing ? 3 * u * CGFloat(Self.wave(t)) : 0)
				ChevronDown(u: u)
					.opacity(breathing ? 0.5 + 0.5 * Self.wave(t - 0.15) : 1)
					.offset(y: breathing ? 3 * u * CGFloat(Self.wave(t - 0.15)) : 0)
			}
			.opacity(breathing ? 1 : 0.5)
		}
	}

	/// 0 -> 1 -> 0 over 1.2 s, eased in and out each way; 0 before the chevron's start.
	private static func wave(_ t: Double) -> Double {
		guard t > 0 else { return 0 }
		return (1 - cos(2 * Double.pi * t / 1.2)) / 2
	}
}

/// The full-size front card (350-wide template) with its live Save chip.
/// The deck's layer structure: every boundary in the frame is a
/// brightness step plus a thin dark rim (the authored exports carry it).
/// NVDA's dark chrome makes its own step; light-topped cards need the
/// rim — a tight dark seam hugging the edge — so the card reads as its
/// own layer over the queue in EVERY state. Mirrors FrontDeckCard in
/// android/ ui/discover/DiscoverScreen.kt at the passed unit.
private struct FrontDeckCard: View {
	let card: DeckCard
	let onSave: () -> Void
	let u: CGFloat
	/// The practice saved this stock (P5): the chip reads "Saved". Declared last - memberwise order.
	var saved = false

	var body: some View {
		DeckCardBody(card: card, onSave: onSave, u: u, saved: saved)
			.background {
				// Concentric 1pt strokes fading out over a 6u reach.
				let reach = 6 * u
				ForEach(Array(stride(from: CGFloat(0), to: reach, by: 1)), id: \.self) { d in
					let t = d / reach
					RoundedRectangle(cornerRadius: 22 * u + d)
						.stroke(Color(argb: 0xFF060B16).opacity(0.5 * (1 - t) * (1 - t)), lineWidth: 1)
						.padding(-d)
				}
			}
	}
}

/// The authored card template (1:1740, shared by all three designs):
/// art 340x229 at y4, overlay at 258 -> gap 25 — every literal at the
/// passed unit so the tutorial renders it at the frame's 87.4% scale.
private struct DeckCardBody: View {
	let card: DeckCard
	let onSave: (() -> Void)?
	let u: CGFloat
	/// The practice saved this stock (P5): the chip reads "Saved". Declared last - memberwise order.
	var saved = false

	var body: some View {
		VStack(spacing: 25 * u) {
			ZStack(alignment: .topTrailing) {
				Image(card.art)
					.resizable()
					.frame(width: 340 * u, height: 229 * u)
					.background(card.artBg)
					.clipShape(RoundedRectangle(cornerRadius: 18 * u))
				// Every card draws the chip live at the template's authored spot (art x264 y6, 340-264-72=4), as
				// Android does. F11 (onboarding spec, 2026-11-16): the old note "NVDA's chip is baked into its art" was
				// stale - disc_card_nvda.png is byte-identical on both platforms (md5 5f914715...) and carries no chip
				// (Discover calls it "the chip-less export of 1:1910"), so the practice NVDA card drew none on iOS.
				SaveChip(u: u, saved: saved)
					.padding(.top, 6 * u)
					.padding(.trailing, 4 * u)
					// The hit box below speaks for the chip: read once, as a button (X6).
					.accessibilityHidden(true)
				if let onSave {
					Button(action: onSave) {
						Color.clear.frame(width: 86 * u, height: 38 * u)
					}
					.buttonStyle(.pressDim)
					// X6 (lead, finish brief 5, 2026-11-22: "the practice deck's Save/Saved chip tells screen readers only
					// "Save" / "Saved" (and the unsave action as "Unsave"), never "My STAK""): nothing in the practice
					// reaches My STAK, so its chip has its own words, not Discover's "Save to My STAK" / "Remove from My
					// STAK" - it was an unlabelled button. No pixel changes. Mirrors android SaveChipWords.PRACTICE.
					.accessibilityLabel(saved ? "Saved" : "Save")
					.accessibilityHint(saved ? "Unsave" : "")
					.padding(.top, 2 * u)
					.padding(.trailing, 6 * u)
				}
			}
			// This frame's card authors looser text gaps than a uniform 87.4%
			// scale of the Discover card (1:1627) — the row insets are render-fitted
			// against the 2x export of 1:344. Re-fitted 2026-09-05 with the Android
			// build: the old (0.85, 0.85, 1.65, 0.4) left every row 2.2-3.2 low, so
			// the body now starts 1.35 ABOVE the template gap (negative padding).
			VStack(alignment: .leading, spacing: 19 * u) {
				VStack(alignment: .leading, spacing: 8 * u) {
					Text(card.ticker)
						.font(StakFont.geist(10 * u))
						.foregroundStyle(Disc.muted)
					Text(card.headline)
						.font(StakFont.geist(16 * u))
						.stakLineHeight(23 * u, size: 16 * u, face: .geist)
						.foregroundStyle(Color.white)
						.padding(.top, 0.55 * u)
					HStack(alignment: .bottom, spacing: 9 * u) {
						Text(card.price)
							.font(StakFont.sora(20 * u, .semiBold))
							.foregroundStyle(Color.white)
						Text(card.change)
							.font(StakFont.geist(11 * u, .medium))
							.foregroundStyle(Disc.green)
							.padding(.bottom, 2 * u)
					}
					.padding(.top, 0.95 * u)
				}
				HStack(spacing: 8 * u) {
					Text("TIP")
						.font(StakFont.geist(10 * u, .medium))
						.tracking(0.9 * u)
						.foregroundStyle(Disc.teal)
					Text(card.tip)
						.font(StakFont.geist(11 * u))
						.stakLineHeight(15 * u, size: 11 * u, face: .geist)
						.foregroundStyle(Disc.body)
						.frame(maxWidth: .infinity, alignment: .leading)
				}
				.padding(.horizontal, 12 * u)
				.padding(.vertical, 9 * u)
				.background(Disc.tealTint, in: RoundedRectangle(cornerRadius: 10 * u))
				.padding(.top, 0.1 * u)
			}
			.frame(maxWidth: .infinity, alignment: .leading)
			.padding(.horizontal, 18 * u)
			.padding(.bottom, 16 * u)
			.padding(.top, -1.35 * u)
		}
		.padding(.top, 4 * u)
		.padding(.bottom, 4 * u)
		.frame(width: 350 * u)
		.background(
			LinearGradient(colors: [card.cardTop, Color(argb: 0xFF0C1526)], startPoint: .top, endPoint: .bottom),
			in: RoundedRectangle(cornerRadius: 22 * u)
		)
	}
}

/// rgba(255,255,255,0.09) Save pill with the small bookmark; "Saved" with the filled glyph once the practice saved
/// the stock (P5, owner pick 2026-11-16 - the 1:2042 state Discover's chip draws); back to Save when a tap unsaves it
/// (C3, 2026-11-21), as on Discover.
private struct SaveChip: View {
	let u: CGFloat
	/// The 1:2042 "Saved" state. Declared last - memberwise order.
	var saved = false

	var body: some View {
		HStack(spacing: 6 * u) {
			Text(saved ? "Saved" : "Save")
				.font(StakFont.geist(12 * u, .medium))
				.foregroundStyle(Color.white)
			Image(saved ? "IcDeckSavedBookmark" : "IcSaveBookmark")
				.resizable()
				.frame(width: 12 * u, height: 12 * u)
		}
		.padding(.horizontal, 13 * u)
		.padding(.vertical, 7 * u)
		// parity with Discover's render-measured chip (2026-09-04)
		.background(Disc.saveChipBg, in: RoundedRectangle(cornerRadius: 16 * u))
	}
}

/// The authored 13.97x6.98 down-chevron (1:487 / 1:489): the exported
/// vector - stroke #5C6B85 at 1.75, round caps, the glyph inset inside
/// its frame. Was a hand-drawn corner-to-corner #819ABB 1.6 stroke
/// (exact-design audit 2026-09-04).
private struct ChevronDown: View {
	let u: CGFloat

	var body: some View {
		Image("SwipeChevron")
			.resizable()
			.frame(width: 13.97 * u, height: 6.98 * u)
	}
}
