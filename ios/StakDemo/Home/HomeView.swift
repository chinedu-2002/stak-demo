import SwiftUI
import UIKit
// The news deck's pan fails at once on a touch away from a card, which needs the recogniser's writable state.
import UIKit.UIGestureRecognizerSubclass

/// Palette of the CHINEDU "02 · Home" frames.
private enum Home {
	static let cardBg = Color(argb: 0xFF171D2C)
	static let tabBg = Color(argb: 0xFF060C1D)
	static let teal = Color(argb: 0xFF69B3CA)
	static let cardInk = Color(argb: 0xFF0E162B)
	static let paperWhite = Color(argb: 0xFFF9F9F9)
	static let navCircle = Color(argb: 0xFF192238)
}

/// One 236.86x278.45 news card of the deck in its frame pose — offsets are
/// from the parent card's center (350x397), rotation about its own center.
/// All values are artboard units, multiplied by `figmaUnit` at use.
private struct DeckCard {
	let bg: Color
	let bodyWeight: StakFont.Weight
	let bodySize: CGFloat
	let titleBodyGap: CGFloat
	let offsetX: CGFloat
	let offsetY: CGFloat
	let rotation: Double
	let maxUpU: CGFloat
}

/// Front card straight, the two behind rotated; later cards draw on top.
/// Story text comes from NewsDeckFeed; card bottoms sit at
/// 397.4/527.2/602.7 in the 397 card, so the up-drag clamps at bottom-397.
private let deckCards: [DeckCard] = [
	DeckCard(
		bg: Home.paperWhite,
		bodyWeight: .light,
		bodySize: 12,
		titleBodyGap: 12,
		offsetX: 6.2,
		offsetY: 59.73,
		rotation: 0,
		maxUpU: 0.4
	),
	DeckCard(
		bg: Home.teal,
		bodyWeight: .regular,
		bodySize: 11.89,
		titleBodyGap: 17,
		offsetX: 8.33,
		offsetY: 189.44,
		rotation: -3.72,
		maxUpU: 130.2
	),
	DeckCard(
		bg: Home.paperWhite,
		bodyWeight: .light,
		bodySize: 12,
		titleBodyGap: 12,
		offsetX: -0.02,
		offsetY: 264.57,
		rotation: -7.68,
		maxUpU: 205.7
	)
]

/// Shared per-card drag offsets (pt): the crisp deck takes the gesture,
/// the blurred band copy mirrors the same motion. Each card can be
/// dragged up to reveal its full info and eases back to the authored
/// rest pose when the thumb leaves (user, 2026-08-22).
private final class DeckDragState: ObservableObject {
	@Published var offsets: [CGFloat] = [0, 0, 0]
	/// The card kept above its siblings: during the drag and its return home on M1's spring (M6; NewsDeck.settle clears
	/// it when the spring is done - it was a 0.3 s ease-back).
	@Published var raised: Int = -1
	var active: Int = -1
}

/// 02 · Home — CHINEDU "Home first run" (1:958) and "Home Main" (1:1097),
/// dev-ready geometry from "Home Main" (118:1633).
/// Ported from android/ ui/home/HomeScreen.kt.
///
/// Both frames share the whole content stack: the top nav (STAK logo,
/// bell + profile circles, "Good Morning, Hamza") — which SCROLLS with the
/// content per 118:1633 — the Market Mood card with its clipped news-deck
/// stack, the "Why this matters" row and the teal deck banner. First run
/// replaces the tab bar with a bottom scrim and the frosted "See Todays
/// Pick" pill; tapping it reveals Home Main (prototype: Swap overlay ·
/// Instant). The tab bar itself lives in MainTabsView so the other tabs
/// share it.
struct HomeView: View {
	let firstRun: Bool
	let onSeeTodaysPick: () -> Void
	var onProfile: () -> Void = {}
	/// The bell opens the inbox (product audit, 2026-09-05).
	var onBell: () -> Void = {}
	var onOpenNews: () -> Void = {}
	var onOpenMyStak: () -> Void = {}
	var onOpenDeck: () -> Void = {}
	/// The board-only Trending strip and Saved peek (FigJam Home board, 2026-09-14).
	var onOpenStock: (String) -> Void = { _ in }
	/// A saved stock opens the My STAK flavour of Stock Detail (review 2026-09-14).
	var onOpenSavedStock: (String) -> Void = { _ in }
	/// The app coming back to the foreground renews the day's deck, so Go to Deck never opens a stale
	/// day (owner, 2026-11-15; round 2 spec 1d). Private wrapped state - not a memberwise argument.
	@Environment(\.scenePhase) private var scenePhase
	/// A page pushed over the tabs, or the account lock's gate, covers Home (MainTabsView keeps this page
	/// mounted under both): the Market Mood gauge's idle breathe stops until Home is seen again (owner,
	/// 2026-11-15; round 2 spec stage 2, follow-up I20), and Home shown again refreshes the deck's day like
	/// android's ON_RESUME (follow-up I21). Declared last - memberwise order.
	var covered: Bool = false

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		GeometryReader { geo in
			ZStack(alignment: .bottom) {
				// Dev-ready Home Main (118:1633): the top nav SCROLLS with the
				// content — the greeting block lives inside scroll content.
				// The page keeps its scroll place across tab hops (owner, 2026-11-15; round 2 spec stage 2).
				TabPageScroll(place: "home") {
					VStack(spacing: 0) {
						TopNav(onProfile: onProfile, onBell: onBell)
							.padding(.horizontal, 17 * u)
						Spacer().frame(height: 21 * u)
						VStack(spacing: 0) {
							MarketMoodCard(onOpenNews: onOpenNews, covered: covered)
							Spacer().frame(height: 10 * u)
							WhyThisMattersCard(onOpenMyStak: onOpenMyStak)
							Spacer().frame(height: 20 * u)
							DeckBanner(onOpenDeck: onOpenDeck, firstRun: firstRun)
							// The board's Trending stocks and Saved peek follow the authored
							// stack (FigJam Home board, 2026-09-14); first run keeps them under
							// the scrim, so the pill still sits on the frame's geometry.
							// Grouped: a ViewBuilder block takes ten children at most (Swift 5.9).
							Group {
								Spacer().frame(height: 20 * u)
								TrendingStrip(onOpenStock: onOpenStock)
								Spacer().frame(height: 12 * u)
								SavedPeekCard(onOpenStock: onOpenSavedStock, onOpenMyStak: onOpenMyStak, onOpenDeck: onOpenDeck)
								Spacer().frame(height: 20 * u)
							}
							// First run keeps room for the scrim pill.
							if firstRun {
								Spacer().frame(height: 140 * u)
							}
						}
						.padding(.horizontal, 20 * u)
					}
					.frame(maxWidth: .infinity)
				}
				if firstRun {
					// The frame pins the scrim 41px above the deck banner (Tab bar
					// y629 vs banner y670) — anchor to the same content geometry:
					// banner top = status inset + 626, so the scrim starts 585 below
					// the inset and runs to the physical bottom of the screen.
					FirstRunOverlay(onSeeTodaysPick: onSeeTodaysPick)
						.frame(height: geo.size.height + geo.safeAreaInsets.bottom - 585 * u)
						.offset(y: geo.safeAreaInsets.bottom)
				}
			}
			.frame(maxWidth: .infinity, maxHeight: .infinity)
		}
		.background(StakColors.bg.ignoresSafeArea())
		// The deck renews each morning (owner, 2026-11-15; round 2 spec 1d): Home appearing, or the app
		// returning to the foreground, starts a later day's deck. Mirrors android HomeScreen.kt.
		.onAppear { DeckSession.shared.refreshDay() }
		.onChange(of: scenePhase) { _, phase in
			if phase == .active { DeckSession.shared.refreshDay() }
		}
		// Back from a pushed page, or unlocked, Home shows again: android's ON_RESUME refreshes it there too
		// (round 2 follow-up I21).
		.onChange(of: covered) { _, isCovered in
			if !isCovered { DeckSession.shared.refreshDay() }
		}
	}
}

/// Top nav — logo row with bell/profile circles + greeting (Figma 131px
/// block). Scrolls with the content (118:1633); authored side inset 17.
private struct TopNav: View {
	let onProfile: () -> Void
	var onBell: () -> Void = {}
	@ObservedObject var profile = UserProfile.shared
	@ObservedObject var notifications = StakNotifications.shared
	/// Time-of-day in the user's own timezone (device clock); re-read every
	/// 30s so an open app rolls over at noon / 5pm.
	@State private var greeting = Greeting.now()
	private let clock = Timer.publish(every: 30, on: .main, in: .common).autoconnect()

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		VStack(alignment: .leading, spacing: 0) {
			HStack(spacing: 0) {
				Image("StakLogoMark")
					.resizable()
					.frame(width: 26.48 * u, height: 26.48 * u)
				Spacer().frame(width: 4.49 * u)
				Image("IcStakWordmark")
					.resizable()
					.frame(width: 78.16 * u, height: 14.98 * u)
					.accessibilityLabel("STAK")
				Spacer()
				// Bell + stateful unread dot (151:1207): the authored badge
				// (cx26.25 cy11.667 r2.917 #FF8030) shows while untouched
				// notifications exist and clears once they're opened and read.
				ZStack(alignment: .topLeading) {
					Image("IcNavBell")
						.resizable()
						.frame(width: 35 * u, height: 35 * u)
					if notifications.hasUnread {
						Circle()
							.fill(Color(argb: 0xFFFF8030))
							.frame(width: 5.833 * u, height: 5.833 * u)
							.offset(x: 23.333 * u, y: 8.75 * u)
					}
				}
				.contentShape(Rectangle())
				// I-07 (owner ruling 2026-11-21, "All of them": item 6; M5 of finish brief 5): the bell dims while pressed,
				// as android's PressDim on it does (it was a tap with no pressed state). Its screen-reader element is as before.
				.pressDimButton { onBell() }
				// Screen readers (owner, 2026-11-15; round 2 spec stage 2): one element announced as a
				// button, the unread dot spoken as its value, activated like the tap. No pixel changes.
				.accessibilityElement(children: .ignore)
				.accessibilityLabel("Notifications")
				.accessibilityValue(notifications.hasUnread ? "\(notifications.unreadCount) new" : "")
				.accessibilityAddTraits(.isButton)
				.accessibilityAction { onBell() }
				Spacer().frame(width: 4 * u)
				Button(action: onProfile) {
					ZStack {
						Circle().fill(Home.navCircle)
						// The picked photo when one exists (Codex audit 2026-09-04),
						// as on the Profile hub; else the authored glyph (118:1633).
						// I-14 (M11 of finish brief 5): decoded once per photo (UserProfile.photo), no longer in every
						// render of this bar - the 30 s greeting tick and each inbox change included. The same image.
						if let photo = profile.photo {
							Image(uiImage: photo)
								.resizable()
								.scaledToFill()
								.frame(width: 35 * u, height: 35 * u)
								.clipShape(Circle())
						} else {
							Image("IcNavPerson")
								.resizable()
								.frame(width: 12.99 * u, height: 13.64 * u)
								// 118:1683/1684: the 24 icon box sits at circle centre
								// (+0.5, -0.5) and the glyph at (+0.49, -0.18) inside it,
								// so the glyph rests at (+0.99, -0.68), not dead centre -
								// exact-design audit 2026-09-04.
								.offset(x: 0.99 * u, y: -0.68 * u)
						}
					}
					.frame(width: 35 * u, height: 35 * u)
				}
				.buttonStyle(.pressDim)
				.accessibilityLabel("Profile")
			}
			.frame(height: 35 * u)
			Spacer().frame(height: 10 * u)
			Text("\(greeting), \(profile.greetingName)")
				.onReceive(clock) { _ in greeting = Greeting.now() }
				.font(StakFont.sora(16 * u, .semiBold))
				.stakLineHeight(20 * u, size: 16 * u, face: .sora)
				.foregroundStyle(Color.white)
				// The page's heading for screen readers, as android marks it (round 2 follow-up I10). No pixel changes.
				.accessibilityAddTraits(.isHeader)
		}
		.padding(.top, 22 * u)
		.frame(maxWidth: .infinity, alignment: .leading)
		.background(StakColors.bg)
	}
}

/// Market Mood — 350x397 #171d2c card with the clipped news-deck stack.
private struct MarketMoodCard: View {
	let onOpenNews: () -> Void
	/// A pushed page or the lock gate covers Home: the gauge stops breathing (owner, 2026-11-15; round 2 spec
	/// stage 2, follow-up I20). Declared after onOpenNews - memberwise order; HomeView passes it second.
	var covered: Bool = false

	/// The deck's drag offsets, owned here and observed by the two NewsDeck copies alone (I-03; owner ruling 2026-11-21,
	/// "All of them" to the lead's option 5, "only the card you drag gets redrawn"; finish brief 5 M11): @State keeps the
	/// one instance for the card's life without subscribing this card to it. As a @StateObject it ran this whole body -
	/// the title and its two lines, the gauge's row, the card's press - again on every frame of a lift; now a frame runs
	/// only the decks that draw the moving card. Same instance, same decks, same pixels. Private wrapped state - not a
	/// memberwise argument. Android's twin (R12): the deck reads the drag in its layout phase.
	@State private var deckDrags = DeckDragState()

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		ZStack {
			// Covered, the deck's lift rests (M12): its pan sits on the window.
			NewsDeck(drags: deckDrags, interactive: true, covered: covered)
			// The frame's bottom strip (1:1175, 30px) backdrop-blurs the stack —
			// redraw the same deck blurred, clipped to the card's last 30 units.
			// An oversized child gets centered in the 30-unit band; shift it up
			// by (397-30)/2 so the stack's bottom edge lines up with the band.
			// Opaque ground: backdrop blur replaces everything behind the strip;
			// without it the blurred cards' soft alpha edges let the crisp deck
			// below show through. Radius render-calibrated on Android against the
			// frame's blurred title ink (band diff 9.55 -> 8.23); verify the 2.6u
			// visual on a simulator once this compiles on the Mac.
			ZStack {
				Home.cardBg
				NewsDeck(drags: deckDrags, interactive: false)
			}
				.frame(maxWidth: .infinity)
				.frame(height: 397 * u)
				.blur(radius: 2.6 * u)
				.offset(y: -183.5 * u)
				.frame(height: 30 * u)
				.frame(maxWidth: .infinity)
				.clipped()
				.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .bottom)
				// Decorative copy: clipped() limits drawing, not hit testing -
				// without this the band eats the deck's drags (audit 2026-08-25).
				.allowsHitTesting(false)
				// Nor does VoiceOver read the copy: the crisp deck above already reads each story once
				// (android clears the band's semantics; round 2 follow-up I12).
				.accessibilityHidden(true)
			HStack(spacing: 0) {
				VStack(alignment: .leading, spacing: 4 * u) {
					Text("Market Mood")
						.font(StakFont.sora(20 * u, .medium))
						.stakLineHeight(25 * u, size: 20 * u, face: .sora)
						.foregroundStyle(Color.white)
						// Card titles read as headings (owner, 2026-11-15; round 2 spec stage 2).
						.accessibilityAddTraits(.isHeader)
					// Backend-served with the mood score in production (the words
					// change with the market); authored demo copy this phase.
					(
						Text(MarketMoodFeed.statusLead).foregroundColor(Home.teal)
							+ Text(MarketMoodFeed.statusRest).foregroundColor(Color.white)
					)
					.font(StakFont.geist(12 * u))
					// 118:1693 renders a 16 pitch (32 for two lines). SwiftUI
					// lineSpacing is ADDITIVE over the face's natural line height
					// (Geist 1.30 x 12 = 15.6), so the extra is 0.4, not 4 -
					// exact-design audit 2026-09-04.
					.lineSpacing(0.4 * u)
				}
				.frame(width: 180 * u, alignment: .leading)
				Spacer().frame(width: 46 * u)
				MarketMoodGauge(covered: covered)
			}
			// 118:1690 centres at 50%+0.45 (row left 34, gauge at 260 in the
			// render); plain centring lands at 33.55 - exact-design audit 2026-09-04.
			.offset(x: 0.45 * u)
			.padding(.top, 25 * u)
			.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
		}
		.frame(maxWidth: .infinity)
		.frame(height: 397 * u)
		.background(Home.cardBg)
		.clipShape(RoundedRectangle(cornerRadius: 8 * u))
		.contentShape(Rectangle())
		// I-07 (owner ruling 2026-11-21, "All of them": item 6; M5 of finish brief 5): the card dims while pressed, as
		// android's PressDim on it does; a page scroll or a card's lift (NewsDeckPan) takes the touch and the press goes.
		.pressDimButton(action: onOpenNews)
	}
}

/// The stacked news cards in their frame poses — front card straight, the
/// two behind rotated; offsets are from the parent card's center (350x397).
/// Story text comes from NewsDeckFeed (backend-proxied breaking news in
/// production). A drag lifts the touched card above its siblings, reveals
/// its full info, and eases back to the authored rest pose on release;
/// the card is picked with a rotation-aware point test, topmost first.
/// M12 / I-04 (owner ruling 2026-11-21, "All of them" to the lead's option 11, "Home scrolls even when your finger starts
/// on the Market Mood card"; finish brief 5): the lift claims only an upward pull, more up than sideways, that starts
/// on a card (NewsDeckPan); every other drag on the card - downward, sideways, or from where no card is - scrolls Home.
/// It was a full-card high-priority drag that took every vertical drag there. M6 (item 7): a card goes home with the
/// finger's release speed into M1's critically damped spring - the speed toward rest only, so it never passes its pose.
private struct NewsDeck: View {
	@ObservedObject var drags: DeckDragState
	let interactive: Bool
	/// A pushed page or the lock gate covers Home: the lift's pan rests, as it sits on the window (M12). Declared last -
	/// memberwise order.
	var covered: Bool = false
	/// Absolute-translation tracker so drags accumulate clamped DELTAS like
	/// the Android build (reversing after over-drag responds immediately).
	@State private var lastDragY: CGFloat = 0

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		let stories = NewsDeckFeed.stories()
		ZStack {
			ForEach(deckCards.indices, id: \.self) { i in
				NewsDeckCard(card: deckCards[i], story: stories[i])
					.offset(y: drags.offsets[i])
					// raised persists ~0.3s after release so the returning card
					// keeps its lift for the whole ease-back (audit 2026-08-25) - for the whole spring since M6.
					.zIndex(drags.offsets[i] != 0 || drags.raised == i ? 1 : 0)
			}
			if interactive {
				// The deck's bounds for the pan (it takes no touches itself): an upward pull from a card lifts it.
				NewsDeckPan(
					enabled: !covered,
					onPick: { point in pickCard(at: point, u: u) },
					onBegan: { i in
						drags.active = i
						lastDragY = 0
						drags.raised = i
					},
					onChanged: { translation in follow(translation, u: u) },
					onEnded: { speed in settle(speed) }
				)
				.allowsHitTesting(false)
				.accessibilityHidden(true)
			}
		}
	}

	/// The lifted card follows the pull (unchanged): clamped deltas, from rest up to where its bottom edge enters the card.
	private func follow(_ translation: CGFloat, u: CGFloat) {
		let i = drags.active
		guard i >= 0 else { return }
		let delta = translation - lastDragY
		lastDragY = translation
		let maxUp = deckCards[i].maxUpU * u
		drags.offsets[i] = min(0, max(-maxUp, drags.offsets[i] + delta))
	}

	/// The finger lets go (`speed` in points per second, down positive; 0 when the system cancels): home on M1's
	/// critically damped spring with the speed toward rest (M6; android's StakSpring), the card kept above its siblings
	/// until it is there.
	private func settle(_ speed: CGFloat) {
		let i = drags.active
		drags.active = -1
		lastDragY = 0
		guard i >= 0 else { return }
		let offset: CGFloat = drags.offsets[i]
		withAnimation(StakSpring.settle(offset: offset, velocity: speed), completionCriteria: .removed) {
			drags.offsets[i] = 0
		} completion: {
			if drags.raised == i, drags.active != i { drags.raised = -1 }
		}
	}

	/// Topmost card whose rotated 236.86x278.45 rect contains the point;
	/// the deck area is the 350x397 mood card.
	private func pickCard(at p: CGPoint, u: CGFloat) -> Int {
		for i in deckCards.indices.reversed() {
			let card = deckCards[i]
			let cx = 175 * u + card.offsetX * u
			let cy = 198.5 * u + card.offsetY * u + drags.offsets[i]
			let rad = -card.rotation * .pi / 180
			let dx = p.x - cx
			let dy = p.y - cy
			let lx = dx * CGFloat(cos(rad)) + dy * CGFloat(sin(rad))
			let ly = -dx * CGFloat(sin(rad)) + dy * CGFloat(cos(rad))
			if abs(lx) <= 236.86 * u / 2, abs(ly) <= 278.45 * u / 2 {
				return i
			}
		}
		return -1
	}
}

/// The news deck's lift gesture (M12 / I-04 of finish brief 5; owner ruling 2026-11-21, "All of them": item 11). A
/// SwiftUI drag cannot decline once it has started, so the lift is a UIKit pan on the window's root view, the pattern of
/// the shell's interactive back (MainTabsView EdgePanBack): it gives up the moment a touch lands anywhere but on a news
/// card (NewsDeck's own rotation-aware pick), begins only for a pull that goes up more than sideways, and Home's scroll
/// waits for it only while such a touch could still be a lift - so a downward or sideways drag, or one from the card's
/// empty top, scrolls the page as anywhere else. The view lies over the deck only to give the pan the deck's bounds and
/// coordinates: it takes no touches. Off while a page or the lock gate covers Home (`enabled`). Bridged with
/// UIViewRepresentable, as iOS 17 allows (UIGestureRecognizerRepresentable needs iOS 18). Android's twin is unchanged: M12
/// names this an iPhone item.
private struct NewsDeckPan: UIViewRepresentable {
	/// Home is on screen with nothing over it.
	let enabled: Bool
	/// The card under a point of the deck, topmost first; -1 for none (NewsDeck.pickCard).
	let onPick: (CGPoint) -> Int
	/// A lift begins on this card.
	let onBegan: (Int) -> Void
	/// The pull from where the touch landed, in points (up negative).
	let onChanged: (CGFloat) -> Void
	/// The finger's speed as it lifts (points per second, down positive); 0 when the system cancels.
	let onEnded: (CGFloat) -> Void

	func makeCoordinator() -> Coordinator { Coordinator() }

	func makeUIView(context: Context) -> NewsDeckPanView {
		let view = NewsDeckPanView()
		view.coordinator = context.coordinator
		return view
	}

	func updateUIView(_ uiView: NewsDeckPanView, context: Context) {
		let coordinator: Coordinator = context.coordinator
		coordinator.onPick = onPick
		coordinator.onBegan = onBegan
		coordinator.onChanged = onChanged
		coordinator.onEnded = onEnded
		coordinator.enabled = enabled
		uiView.pan?.isEnabled = enabled
	}

	static func dismantleUIView(_ uiView: NewsDeckPanView, coordinator: Coordinator) {
		coordinator.enabled = false
		uiView.detach()
	}

	/// Reports the lift to NewsDeck and decides when the pan may start.
	final class Coordinator: NSObject, UIGestureRecognizerDelegate {
		var enabled = false
		var onPick: (CGPoint) -> Int = { _ in -1 }
		var onBegan: (Int) -> Void = { _ in }
		var onChanged: (CGFloat) -> Void = { _ in }
		var onEnded: (CGFloat) -> Void = { _ in }
		/// The card the current touch landed on; -1 for none.
		var card = -1

		/// An upward pull, more up than sideways, from a card (I-04).
		func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
			guard enabled, card >= 0, let pan = gestureRecognizer as? UIPanGestureRecognizer else { return false }
			let pull: CGPoint = pan.translation(in: pan.view)
			return pull.y < 0 && abs(pull.y) > abs(pull.x)
		}

		/// Home's scroll waits until a touch on a card is ruled out as a lift; a touch anywhere else has already failed
		/// the pan when it lands (NewsDeckRecognizer), so nothing waits there. Only a scroll view's own pan waits: its
		/// touches still reach the card's press at once.
		func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldBeRequiredToFailBy otherGestureRecognizer: UIGestureRecognizer) -> Bool {
			guard let scroll = otherGestureRecognizer.view as? UIScrollView else { return false }
			return otherGestureRecognizer === scroll.panGestureRecognizer
		}

		@objc func pulled(_ pan: UIPanGestureRecognizer) {
			switch pan.state {
			case .began:
				onBegan(card)
				onChanged(pan.translation(in: pan.view).y)
			case .changed:
				onChanged(pan.translation(in: pan.view).y)
			case .ended:
				onEnded(pan.velocity(in: pan.view).y)
			case .cancelled:
				onEnded(0)
			default:
				break
			}
		}
	}

	/// The pan: it gives up the moment a touch lands anywhere but on a news card, so no scroll view is held up by it there.
	final class NewsDeckRecognizer: UIPanGestureRecognizer {
		/// The view over the deck: its bounds and coordinates are the deck's.
		weak var deck: UIView?
		/// Picks the card under the touch.
		weak var picker: NewsDeckPan.Coordinator?

		override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
			super.touchesBegan(touches, with: event)
			guard state == .possible else { return }
			guard let deck, let picker, let touch = touches.first else {
				state = .failed
				return
			}
			let point: CGPoint = touch.location(in: deck)
			let card: Int = deck.bounds.contains(point) ? picker.onPick(point) : -1
			picker.card = card
			if card < 0 { state = .failed }
		}
	}

	/// Lies over the deck and takes no touches. The pan goes on the window's root view, the app's own view tree, as the
	/// shell's interactive back does.
	final class NewsDeckPanView: UIView {
		weak var coordinator: NewsDeckPan.Coordinator?
		private(set) var pan: NewsDeckRecognizer?

		override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? { nil }

		override func didMoveToWindow() {
			super.didMoveToWindow()
			detach()
			guard window != nil, let coordinator, let root = rootView() else { return }
			let recognizer = NewsDeckRecognizer(target: coordinator, action: #selector(NewsDeckPan.Coordinator.pulled(_:)))
			recognizer.deck = self
			recognizer.picker = coordinator
			recognizer.delegate = coordinator
			recognizer.maximumNumberOfTouches = 1
			// A tap on a card reaches the card's press and its Open News at once; the pan never holds its end back.
			recognizer.delaysTouchesEnded = false
			recognizer.isEnabled = coordinator.enabled
			root.addGestureRecognizer(recognizer)
			pan = recognizer
		}

		/// Takes the pan off the view it was added to.
		func detach() {
			if let pan { pan.view?.removeGestureRecognizer(pan) }
			pan = nil
		}

		/// The window's root view: this view's last ancestor below the window.
		private func rootView() -> UIView? {
			var view: UIView = self
			while let parent = view.superview {
				if parent is UIWindow { return view }
				view = parent
			}
			return nil
		}
	}
}

/// One 236.86x278.45 news card of the deck, placed by its rotated-bounds center.
private struct NewsDeckCard: View {
	let card: DeckCard
	let story: NewsDeckFeed.Story

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		VStack(alignment: .leading, spacing: card.titleBodyGap * u) {
			Text(story.title)
				.font(StakFont.sora(16 * u, .medium))
				.foregroundStyle(Home.cardInk)
				.frame(width: 202.9 * u, alignment: .leading)
			Text(story.body)
				.font(StakFont.geist(card.bodySize * u, card.bodyWeight))
				.foregroundStyle(Home.cardInk)
				.frame(width: 189.31 * u, alignment: .leading)
		}
		.padding(.leading, 14.43 * u)
		.padding(.top, 23.77 * u)
		.frame(width: 236.86 * u, height: 278.45 * u, alignment: .topLeading)
		.background(card.bg, in: RoundedRectangle(cornerRadius: 6.79 * u))
		.rotationEffect(.degrees(card.rotation))
		.offset(x: card.offsetX * u, y: card.offsetY * u)
	}
}

/// "Why this matters to you" — 350x91 card (1:1037) with the glass caution
/// ball art. Shaped background, no clip — the visible ball never reaches
/// the card edges, only transparent padding overhangs.
private struct WhyThisMattersCard: View {
	let onOpenMyStak: () -> Void

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		ZStack {
			// Authored (1:1043/1:1044): the 105x105 image box sits at (3, -7)
			// with the source mapped 1:1 (no crop) — the ball itself stays
			// inside the card; only the box's transparent padding overhangs.
			Image("HomeCautionGlass")
				.resizable()
				.frame(width: 105 * u, height: 105 * u)
				.offset(x: 3 * u, y: -7 * u)
				.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
			VStack(alignment: .leading, spacing: 6 * u) {
				Text("Why this matters to you")
					// Authored (1:1040): Sora Regular 14 / lh15.
					.font(StakFont.sora(14 * u))
					// 118:1715 line box 15 < Sora's natural 17.64 (1.26 x 14): a
					// fixed-height frame gives the authored box with the glyphs
					// centred and overflowing symmetrically, as Figma lays it out -
					// exact-design audit 2026-09-04.
					.frame(height: 15 * u)
					.foregroundStyle(Color.white)
					.accessibilityAddTraits(.isHeader)
				// Backend-served summary of why today's news matters to THIS
				// user (holdings + risk profile); authored demo copy this phase.
				Text(WhyThisMattersFeed.body())
					.font(StakFont.geist(12 * u, .light))
					// 118:1717 pitch 15 vs Geist's natural 15.6: lineSpacing is
					// additive and cannot go negative, so 0 is the closest (the old
					// +3 gave an 18.6 pitch); 0.6/line residual - exact-design audit
					// 2026-09-04.
					.foregroundStyle(Color.white)
					.frame(width: 198 * u, alignment: .leading)
			}
			.padding(.leading, 127 * u)
			.frame(maxWidth: .infinity, alignment: .leading)
		}
		.frame(maxWidth: .infinity)
		.frame(height: 91 * u)
		.background(Home.cardBg, in: RoundedRectangle(cornerRadius: 8 * u))
		.contentShape(Rectangle())
		// I-07 (owner ruling 2026-11-21, "All of them": item 6; M5 of finish brief 5): the card dims while pressed, its
		// fill included, as android's PressDim on it does (it was a tap with no pressed state).
		.pressDimButton(action: onOpenMyStak)
	}
}

/// Teal deck banner with the box-and-coins art and Go to Deck chip; the whole banner opens the deck.
/// Chinedu_Mobile draws it twice (owner audit 2026-11-15): Home first run 1:951 is 350x116 with the
/// copy 22.5 from its top and 10 above the chip; Home Main 1:1090 is 350x99, copy 15 from its top, 8.
/// Mirrors android ui/home/HomeScreen.kt DeckBanner.
private struct DeckBanner: View {
	let onOpenDeck: () -> Void
	/// Added 2026-11-15, after onOpenDeck: callers pass (onOpenDeck:, firstRun:) in this order.
	let firstRun: Bool
	/// Observed (owner's pick, idea 3, 2026-11-15): the sentence follows today's run and the streak, and HomeView's
	/// refreshDay() (appear, foreground, uncovered) lands a new day's run here. Private wrapped state - not a
	/// memberwise argument; callers keep passing (onOpenDeck:, firstRun:).
	@ObservedObject private var session = DeckSession.shared
	/// Observed: a save or an Unsave can empty the account's deck, which reads as done (idea 3).
	@ObservedObject private var holdings = MyStakHoldings.shared

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		// Today's deck in one sentence (owner's pick, idea 3, 2026-11-15; picks spec): the cards left, the day
		// streak, or done until tomorrow - and before the first swipe the authored line, so the persona's Home
		// stays the frame. DeckSession.bannerLine is the one pure function, mirrored by android's.
		let line: String = DeckSession.bannerLine(seen: session.seen, streak: session.currentStreak(), deckEmpty: session.noCardsLeft(holdings: holdings))
		ZStack {
			// The illustration zone of the frame (box + coins + shadow), cropped
			// from the banner render so its pose is exact; the teal it carries is
			// the same banner fill it sits on. The 1:1191 node's in-banner slice
			// (121.5x116 at x13), baked from the 2x frame render.
			Image("HomeBannerIllustration")
				.resizable()
				.scaledToFit()
				.frame(width: 121.5 * u, height: 116 * u)
				.offset(x: 13 * u)
				.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
			// "Promo copy" is a top-aligned auto-layout column in both frames (1:952 / 1:1091).
			VStack(alignment: .leading, spacing: (firstRun ? 10 : 8) * u) {
				// Hard one sentence (owner, 2026-11-15): whatever copy this banner is given, it
				// shows one sentence within the budget (Components/CopyLimits.swift).
				Text(CopyLimits.hardSentence(line, maxChars: CopyLimits.bannerMaxChars))
					.font(StakFont.geist(12 * u, .light))
					// Two lines kept, as authored (1:1090 / 1:951): a one-line deck sentence no longer lifts
					// the Go to Deck chip 15u. Mirrors android HomeScreen.kt DeckBanner minLines = 2 (2026-11-16).
					.lineLimit(2, reservesSpace: true)
					// 118:1722 pitch 15 vs Geist's natural 15.6: additive lineSpacing
					// cannot go negative, so 0 (was +3 -> 18.6) - exact-design audit
					// 2026-09-04.
					.foregroundStyle(Color.black)
				// No button of its own: the authored connection is on the whole
				// banner (1:1184), whose tap target includes this chip.
				HStack(spacing: 3 * u) {
					Text("Go to Deck")
						.font(StakFont.geist(11.49 * u, .medium))
						.stakLineHeight(15 * u, size: 11.49 * u, face: .geist)
						.foregroundStyle(Color.white)
					Image("IcArrowRightSmall")
						.resizable()
						.frame(width: 16 * u, height: 16 * u)
				}
				.frame(width: 123 * u, height: 32 * u)
				.background(StakColors.bg, in: RoundedRectangle(cornerRadius: 15 * u))
			}
			.frame(width: 156 * u, alignment: .leading)
			.padding(.top, (firstRun ? 22.5 : 15) * u)
			.padding(.leading, 184 * u)
			.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
		}
		.frame(maxWidth: .infinity)
		.frame(height: (firstRun ? 116 : 99) * u)
		.background(Home.teal)
		.clipShape(RoundedRectangle(cornerRadius: 8 * u))
		.contentShape(Rectangle())
		// I-07 (owner ruling 2026-11-21, "All of them": item 6; M5 of finish brief 5): the banner dims while pressed, its
		// teal included, as android's PressDim on it does (it was a tap with no pressed state).
		.pressDimButton(action: onOpenDeck)
	}
}

/// First-run bottom treatment — scrim fading to bg over its first 98.7px
/// (43.68% of the frame's 226px overlay) + the frosted "See Todays Pick"
/// pill 105px below the overlay's top edge (1:958: overlay y629, pill y734).
private struct FirstRunOverlay: View {
	let onSeeTodaysPick: () -> Void

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		// The pill is anchored to the content geometry like the scrim: 105 below
		// the overlay top (= 70 above the edge on the 844 frame); on taller
		// screens it stays with the banner it belongs to (mirrors Android,
		// 2026-09-05).
		ZStack(alignment: .top) {
			VStack(spacing: 0) {
				LinearGradient(
					stops: [
						.init(color: Color(argb: 0x000A1020), location: 0),
						.init(color: StakColors.bg, location: 1)
					],
					startPoint: .top,
					endPoint: .bottom
				)
				.frame(height: 98.7 * u)
				StakColors.bg
			}
			// The scrim swallows every touch (product audit, 2026-09-05: a drag
			// that started on the dimmed deck banner beneath it opened the deck
			// and ended the first run). The pill is a sibling above it, so its
			// taps still land.
			.contentShape(Rectangle())
			.gesture(DragGesture(minimumDistance: 0))
			Button(action: onSeeTodaysPick) {
				// user, 2026-09-04: grammar fixed, frame typo not copied.
				Text("See Today’s Pick")
					.font(StakFont.geist(12 * u, .medium))
					.foregroundStyle(Color.white)
					// 1:1083/1:1093: the label box sits at pill centre +0.5 with a
					// 7.524/5.643 top/bottom padding split, so its cap box rests
					// 1.44 below centre (render: caps at 128-136 in the 105-156
					// pill) - exact-design audit 2026-09-04.
					.offset(y: 1.44 * u)
					.frame(width: 136 * u, height: 51 * u)
					// The authored pill (1:1081) is a Figma glass stack; matched to
					// its RENDER in the 2x export of 1:958: a cool-tinted 8% wash and
					// a rim that glows only on the two caps (0.57 / 0.49 white) and
					// holds 0.21 along the straight top and bottom runs (mirrors
					// Android, 2026-09-05).
					.background(Color(argb: 0x15C8D7FF), in: Capsule())
					.overlay(
						Capsule().strokeBorder(
							LinearGradient(
								stops: [
									.init(color: Color.white.opacity(0.57), location: 0),
									.init(color: Color.white.opacity(0.21), location: 0.19),
									.init(color: Color.white.opacity(0.21), location: 0.81),
									.init(color: Color.white.opacity(0.49), location: 1)
								],
								startPoint: .leading,
								endPoint: .trailing
							),
							lineWidth: 0.94 * u
						)
					)
			}
			.buttonStyle(.pressDim)
			.padding(.top, 105 * u)
		}
		.frame(maxWidth: .infinity)
	}
}

/// The Market Mood gauge, drawn from the AUTHORED SVG primitives of
/// 1:1159 (Group 314): ring center (28.4509, 28.4509), centerline
/// r24.8946, stroke 7.1127 in the 56.9018x28.8371 canvas; three
/// 60-degree segments (green 180..120, neutral 120..60, red 60..0);
/// the needle is the exact authored path - tip (48.8472, 16.37), base
/// (28.0396, 28.2577)/(26.7526, 25.6491) - with the pivot blob at
/// (27.8686, 26.7203) r1.5806. Rest = the authored pose verbatim (axis
/// 26.27 deg from the blob); live values rotate about the blob center.
struct MarketMoodGauge: View {
	/// Shared with the News mood row (Codex audit 2026-09-04), which passes
	/// 40.97 / 56.9018 so the compact gauge is this same drawing.
	var scale: CGFloat = 1
	/// A pushed page or the lock gate covers Home: the breathe stops until the gauge is seen again (owner,
	/// 2026-11-15; round 2 spec stage 2, follow-up I20). Declared after scale - memberwise order;
	/// MarketMoodCard passes it alone.
	var covered: Bool = false
	/// Needle pose in math degrees CCW from +x — rests at the authored
	/// default; no entry sweep (the frame's pose is the rest state).
	@State private var sweepDeg: Double = MarketMoodFeed.demoAngleDeg
	/// Breathe offset in math degrees, -0.8...0.8 autoreversing over 2.4s; 0 (the authored pose) while
	/// the breathe is off.
	@State private var wobbleDeg: Double = -0.8
	/// Which start of the breathe is current: a stop made before a queued start lands cancels that start
	/// (the deck's flyGen guard, Discover/DiscoverView.swift).
	@State private var breathGen = 0
	/// Reduce Motion (Settings > Accessibility > Motion) holds the needle still on its authored pose
	/// (owner, 2026-11-15; round 2 spec stage 2). Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	/// The gauge is inside the screen: Home scrolled past the Market Mood card stops the breathe until the card
	/// comes back (round 2 follow-up I20; android tests the gauge's bounds in its window the same way). Measured
	/// in the global space against the window (stakFit) - it saves work only, nothing on screen changes. Private wrapped
	/// state - not a memberwise argument.
	@State private var onScreen = true

	/// The idle breathe runs only while the gauge can be seen and motion is wanted: not under a pushed page or
	/// the lock gate (`covered`), and not scrolled out of the screen.
	private var breathes: Bool { !reduceMotion && !covered && onScreen }

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit
	/// The window the on-screen test measures against (StakWindow; owner pick C, 2026-11-16): a Split View or Stage
	/// Manager window is smaller than the iPad's screen. Private wrapped state - not a memberwise argument.
	@Environment(\.stakFit) private var stakFit

	var body: some View {
		let u = figmaUnit * scale
		let k = u   // canvas pt per authored unit (canvas width = 56.9018u)
		ZStack {
			GaugeArc(startDeg: 180)
				.stroke(Color(argb: 0xFF61A57F), style: StrokeStyle(lineWidth: 7.1127 * k, lineCap: .butt))
			GaugeArc(startDeg: 240)
				.stroke(Color(argb: 0xFFD8CFCF), style: StrokeStyle(lineWidth: 7.1127 * k, lineCap: .butt))
			GaugeArc(startDeg: 300)
				.stroke(Color(argb: 0xFFDE4E71), style: StrokeStyle(lineWidth: 7.1127 * k, lineCap: .butt))
			GaugeNeedle()
				.fill(Color.white)
				// Rotate the authored needle group about the authored blob
				// center; math degrees run CCW, rotationEffect CW - flip sign.
				.rotationEffect(
					.degrees(authoredAxisDeg - (sweepDeg + wobbleDeg)),
					anchor: UnitPoint(x: 27.8686 / 56.9018, y: 26.7203 / 28.8371)
				)
		}
		.frame(width: 56.9018 * u, height: 28.8371 * u)
		.background {
			// Where the gauge is on the screen, read as the page scrolls (round 2 follow-up I20). A background
			// takes the gauge's own frame and draws nothing.
			GeometryReader { g in
				let visible: Bool = g.frame(in: CoordinateSpace.global).intersects(CGRect(origin: .zero, size: stakFit.window))
				Color.clear
					.onAppear { onScreen = visible }
					.onChange(of: visible) { _, now in onScreen = now }
			}
		}
		.onAppear {
			breathe(breathes)
			// Moves to the live worldwide reading once it arrives (user's
			// call, 2026-08-21); no-op while MarketMoodFeed.live is false.
			MarketMoodFeed.refresh { angle in
				withAnimation(.easeOut(duration: 0.9)) { sweepDeg = angle }
			}
		}
		// Reduce Motion switched on, a page pushed over Home, the lock gate or the card scrolled off the
		// screen stops the breathe; seen again (and with motion wanted) it starts again (owner, 2026-11-15;
		// round 2 spec stage 2, follow-up I20).
		.onChange(of: breathes) { _, on in breathe(on) }
	}

	/// Starts or stops the idle breathe. A change made without animation replaces the running repeat,
	/// so a stop settles the needle on the authored pose (wobble 0); a start snaps to the low end and
	/// begins the repeat one run-loop turn later, after that pose is drawn - the breathe then spans
	/// -0.8...0.8 exactly as before. Android's gauge (ui/home/HomeScreen.kt) follows the same spec.
	private func breathe(_ on: Bool) {
		breathGen += 1
		let gen = breathGen
		var still = Transaction()
		still.disablesAnimations = true
		withTransaction(still) { wobbleDeg = on ? -0.8 : 0 }
		guard on else { return }
		DispatchQueue.main.async {
			guard gen == breathGen else { return }
			// Idle breathe, tween 2400 EaseInOutSine reversing (cubic-bezier
			// 0.37, 0, 0.63, 1 is the sine ease-in-out curve).
			withAnimation(.timingCurve(0.37, 0, 0.63, 1, duration: 2.4).repeatForever(autoreverses: true)) {
				wobbleDeg = 0.8
			}
		}
	}
}

/// One 60-degree gauge segment on the centerline radius 25.6, pivot at the
/// gauge's bottom-center. Screen angles: 180 = left (green end), sweeping
/// clockwise over the top to 360 = right (red end).
private struct GaugeArc: Shape {
	let startDeg: Double

	func path(in rect: CGRect) -> Path {
		let k = rect.width / 56.9018
		var path = Path()
		path.addArc(
			center: CGPoint(x: 28.4509 * k, y: 28.4509 * k),
			radius: 24.8946 * k,
			startAngle: .degrees(startDeg),
			endAngle: .degrees(startDeg + 60),
			// In SwiftUI's y-down space `clockwise: false` sweeps with
			// increasing screen angle — visually clockwise, like Compose's
			// positive sweepAngle.
			clockwise: false
		)
		return path
	}
}

/// The white needle (1:1159) — the exact authored path: tapered blade to
/// the tip plus the pivot blob. Rotation happens on the view, about the
/// authored blob center.
private struct GaugeNeedle: Shape {
	func path(in rect: CGRect) -> Path {
		let k = rect.width / 56.9018
		var path = Path()
		path.move(to: CGPoint(x: 48.8472 * k, y: 16.37 * k))
		path.addLine(to: CGPoint(x: 28.0396 * k, y: 28.2577 * k))
		path.addLine(to: CGPoint(x: 26.7526 * k, y: 25.6491 * k))
		path.closeSubpath()
		let r = 1.5806 * k
		path.addEllipse(in: CGRect(x: (27.8686 - 1.5806) * k, y: (26.7203 - 1.5806) * k, width: r * 2, height: r * 2))
		return path
	}
}

/// Authored needle axis (blob center -> tip) in math degrees.
private let authoredAxisDeg = 26.27
