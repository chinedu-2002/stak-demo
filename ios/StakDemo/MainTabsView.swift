import SwiftUI
import UIKit
// The interactive back's pan fails at once on a touch away from the edge, which needs the recogniser's writable state.
import UIKit.UIGestureRecognizerSubclass

/// A page pushed over the tab shell.
private enum PushedPage: Identifiable, Equatable {
	case newsDetail(article: String)
	case stockDetail(fromMyStak: Bool, symbol: String)
	/// Codex parity audit (2026-09-04): carries the tapped chip's
	/// collection id (MyStak/Collections.swift).
	case collection(id: String)
	case profile
	/// 09 Profile setup as the hub's edit page (user, 2026-09-07).
	case editProfile
	case notifications
	case settings(SettingsKind)
	/// 08 · Profile (2026-10-07): Taste & risk and the quiz it re-enters.
	case tasteRisk
	case quiz(QuizRetakeFlow.Start)
	/// 09 · Auth recovery from inside the app: Edit profile's "Email me a link" and the reset link.
	case checkEmail(email: String)
	case setPassword
	case simPortfolio
	/// Codex parity audit (2026-09-04): carries the tapped pick's ticker
	/// (Simulate/PickDetailView.swift PickSpecs).
	case simPick(symbol: String)
	case leaderboard
	/// A price-move alert's live story (owner, 2026-11-15; round 2 spec stage 4): the alert's id
	/// ("live-NVDA-20261113").
	case liveStory(id: String)

	var id: String {
		switch self {
		case .newsDetail(let article): return "newsDetail-\(article)"
		case .stockDetail(let fromMyStak, let symbol): return "stockDetail-\(fromMyStak)-\(symbol)"
		case .collection(let id): return "collection-\(id)"
		case .profile: return "profile"
		case .editProfile: return "editProfile"
		case .notifications: return "notifications"
		case .settings(let kind): return "settings-\(kind.rawValue)"
		case .tasteRisk: return "tasteRisk"
		case .quiz(let start): return "quiz-\(start)"
		case .checkEmail(let email): return "checkEmail-\(email)"
		case .setPassword: return "setPassword"
		case .simPortfolio: return "simPortfolio"
		case .simPick(let symbol): return "simPick-\(symbol)"
		case .leaderboard: return "leaderboard"
		case .liveStory(let id): return "liveStory-\(id)"
		}
	}
}

/// The shell's moves, by meaning. Since the owner's motion ruling (2026-11-21, "All of them" - items 12 and 13; M1 of
/// finish brief 5) both pushes play the platform's direction instead of the prototype's push from the left:
/// forwardPush - the new page slides in from the trailing edge over the old one, which moves 30% toward the leading
/// edge (parallax; no dim, no scale); houseBack - the reverse: the page leaves to the trailing edge while the one
/// beneath returns from -30%; both on M1's spring (FlowAnim.spring), and a 200 ms crossfade under Reduce Motion (M1;
/// I-09). dissolve = the authored 300 ms cross-fade; instant = no animation at all (tab switches stay instant, owner
/// 2026-08-23).
private enum NavStyle {
	case houseBack
	case forwardPush
	case dissolve
	case instant

	/// A page or tab page `width` wide arriving or leaving in this style; `reduce`: Reduce Motion is on.
	func transition(width: CGFloat, reduce: Bool) -> AnyTransition {
		switch self {
		case .houseBack: FlowAnim.pushLeft.transition(width: width, reduce: reduce)
		case .forwardPush: FlowAnim.pushRight.transition(width: width, reduce: reduce)
		case .dissolve: .opacity
		case .instant: .identity
		}
	}

	/// Pushes ride M1's spring (it was the house 300 ease-out), or Reduce Motion's crossfade; the shell's dissolves are
	/// the authored 300 (not the auth flow's 350).
	func timing(reduce: Bool) -> Animation {
		switch self {
		case .dissolve: .easeOut(duration: 0.3)
		default: reduce ? FlowAnim.reducedFade : FlowAnim.spring()
		}
	}

	/// While a page covers it, the content directly beneath waits where this style reveals it from (M1): 30% toward
	/// the leading edge for the house back (where the forward push left it), one width toward the trailing edge for a
	/// forward pop (the shell then comes in from the right over the leaving page), in place for dissolves, cuts and
	/// Reduce Motion's crossfades.
	func parkedShift(_ width: CGFloat, reduce: Bool) -> CGFloat {
		switch self {
		case .houseBack: reduce ? 0 : -0.3 * width
		case .forwardPush: reduce ? 0 : width
		case .dissolve, .instant: 0
		}
	}
}

/// Where the tab page or a pushed page sits (M1, M2): `top` follows the interactive back's pull, `beneath` (directly
/// under the top) waits at the parking place and returns to 0 as the top page is pulled across, `deep` (further down)
/// waits one width toward the leading edge, out of the frame, and `rest` is the uncovered tab page.
private enum ShiftRole {
	case rest
	case top
	case beneath
	case deep

	/// A pushed page `depth` below the top one.
	static func of(depth: Int) -> ShiftRole {
		if depth <= 0 { return .top }
		return depth == 1 ? .beneath : .deep
	}
}

/// A page that fades as one layer (M7 of finish brief 5: "dissolves fade each page as ONE layer"; motion audit I-05):
/// SwiftUI's opacity otherwise reaches each of the page's layers on its own, so half way through a dissolve the page
/// shows through its own cards (parity.md, the opacity row; android's alpha fades a page as one). `on` is fixed for a
/// page, so the page's identity never changes with it. Nothing changes at rest: every page is at full opacity there.
private struct OneLayerFade: ViewModifier {
	let on: Bool

	@ViewBuilder
	func body(content: Content) -> some View {
		if on {
			content.compositingGroup()
		} else {
			content
		}
	}
}

/// The interactive back's live pull (M2), in points from the page's resting place. Only BackDragShift observes it, so
/// a drag frame moves the two pages without running the shell's body again; MainTabsView holds it in @State - not
/// @StateObject - for that reason.
private final class BackDrag: ObservableObject {
	@Published var x: CGFloat = 0
}

/// Moves the tab page or a pushed page by its ShiftRole (M1, M2). The page directly beneath travels from its parking
/// place to 0 in step with the pull (-30% -> 0), as android's predictive back seeks the pop transition with the
/// gesture's progress.
private struct BackDragShift: ViewModifier {
	@ObservedObject var drag: BackDrag
	let role: ShiftRole
	/// Where the page directly beneath the top waits (MainTabsView's parkedShift).
	let parked: CGFloat
	/// The pushed pages' width: the frame's.
	let width: CGFloat

	func body(content: Content) -> some View {
		content.offset(x: shift)
	}

	private var shift: CGFloat {
		switch role {
		case .rest:
			return 0
		case .top:
			return drag.x
		case .beneath:
			let pulled: CGFloat = width > 0 ? min(1, max(0, drag.x / width)) : 0
			return parked * (1 - pulled)
		case .deep:
			return -width
		}
	}
}

/// K1 (owner, 2026-12-16: "Taps wait until any slide has finished, including a cancelled back swipe, in both apps";
/// finish brief 5k): how many of the shell's moves are playing - a push, a pop, View portfolio's swap, the interactive
/// back's release or its return after a short pull. Each adds one where it starts and takes it back in its own
/// withAnimation completion, which SwiftUI fires exactly once ("The completion callback will always be fired exactly
/// one time", Apple's withAnimation page, read 2026-12-16), so the count is 0 at rest. Only MoveShield observes it, so
/// a move's start and end do not run the shell's body again (as BackDrag); MainTabsView holds it in @State - not
/// @StateObject - for that reason. Android's twin is the NavHost's own signal: more than one page visible.
private final class MovesPlaying: ObservableObject {
	@Published var count = 0
}

/// K1: the clear layer over the shell's pages, tab page and Undo pill that takes every touch while one of the shell's
/// moves plays (MovesPlaying) - such a touch does nothing - and none at rest, so touches work again the moment the last
/// move has played out. Nothing drawn: rest poses never change. Hidden from VoiceOver, whose actions are not touches.
private struct MoveShield: View {
	@ObservedObject var moves: MovesPlaying

	var body: some View {
		Color.clear
			.contentShape(Rectangle())
			.ignoresSafeArea()
			.allowsHitTesting(moves.count > 0)
			.accessibilityHidden(true)
	}
}

/// The bottom-tab shell — mirrors android/ MainShell (StakNavHost.kt).
/// The bar hides while Home is in its first-run state (the scrim + pill
/// own the bottom). Tab switches are the prototype's "Swap overlay ·
/// Instant" unless an authored PUSH LEFT edge lands on a tab — then the
/// whole tab page, bar and hoisted ticket included, plays the forward
/// push. Every pushed page enters with the forward push and leaves with the house back - the detail pages that cut in
/// Instant included (owner ruling 2026-11-21, "All of them": items 12 and 13; M1 of finish brief 5); a pop to a tab
/// picks its authored style (forward push, dissolve or the instant tab swap), and cross-tab edges retarget `tab`
/// before the pop reveals the shell. A pull from the page column's leading edge drags the top page back (M2).
struct MainTabsView: View {
	var onLogOut: () -> Void = {}
	/// Delete account (FigJam Profile board, 2026-09-14): the session is gone, the app returns to Create account.
	var onAccountDeleted: () -> Void = {}
	/// The account lock's gate is up over the shell (RootFlowView's relocked). Like a pushed page it covers the
	/// tab page: Home's gauge stops breathing and the deck does not count as opened beneath it (owner, 2026-11-15;
	/// round 2 follow-up I20, I21 - android's LOCK route stops the shell's lifecycle the same way).
	/// Declared last - memberwise order.
	var locked: Bool = false
	@State private var tab = MainTab.home
	// First run (1:958) is for a FIRST-TIME user only: the account was created
	// here and the run has not been completed yet. An active/returning user -
	// Sign in, or any relaunch after the first run - lands on Home Main
	// (user, 2026-09-07). Completion persists in Session.
	@State private var homeFirstRun = Session.shared.firstRunPending
	@State private var pushed: [PushedEntry] = []

	/// One live entry on the pushed stack. Identity is PER PUSH (a fresh
	/// uid), not per page - an article chain can legally revisit a story
	/// (A -> B -> A via READ NEXT), and ForEach needs distinct ids for
	/// the twins, mirroring Android's per-push back-stack entries
	/// (audit 2026-08-25).
	private struct PushedEntry: Identifiable, Equatable {
		let id = UUID()
		let page: PushedPage
		/// The page's own enter has played out - the push that brought it in, or the Back that revealed it (rulings Z7
		/// and Z11, lead 2026-11-22; the twin of android's R11 - the owner's option 4 of 2026-11-21, "All of them":
		/// "Stories open cleanly. The video player is set up just after the page appears, not before"). Written for a
		/// story page only (markArrived, holdArrival), the one page that reads it: its hero builds its player then, not
		/// in the move's first frame. Declared last with a default - memberwise order.
		var arrived = false
	}
	/// Hoisted Discover buy ticket — the sheet's scrim covers the tab bar
	/// (frame 1:1970), so the shell owns it, mirroring Android MainShell.
	/// Codex audit (2026-09-04): carries the FRONT card's spec.
	@State private var discoverBuy: BuySpec? = nil
	/// 1:4232 / 85:895: the Simulate ticket also covers the tab bar. It
	/// carries the tapped row's spec (PLTR or COST) the way discoverBuy does.
	@State private var simulateBuy: BuySpec? = nil
	/// A hoisted ticket has begun to close (lead, 2026-11-22; finish brief 5e, I3 - the twin of android's review fix G1,
	/// ui/components/SheetMotion.kt SheetHost; DiscoverBuyFlow.leaving has the reason). The shell owns the two flags, as
	/// the tickets' host: a ticket sets its own where one of its closes begins, the shell clears it where it opens that
	/// ticket again (onPracticeBuy), and while it is set the ticket's Confirm places no order. A ticket that rides out
	/// with its page (View in My STAK, View portfolio) sets nothing. Private wrapped state - not a memberwise argument.
	@State private var discoverBuyLeaving = false
	@State private var simulateBuyLeaving = false
	/// 1:2330: Discover tab re-tap -> the deck restarts (from its end state).
	@State private var discoverResetKey = 0

	/// One-shot style flags: how the next tab swap / pushed-stack change
	/// moves. Committed immediately before the mutation they steer.
	@State private var tabStyle = NavStyle.instant
	@State private var navStyle = NavStyle.forwardPush
	/// Where covered content parks — see NavStyle.parkedShift. Set before every push and pop (pageWidth); the start
	/// value is never shown (owner pick C, 2026-11-16: nothing reads the screen).
	@State private var parkedShift: CGFloat = 0
	/// How the tab page stacks against the pushed pages, which sit from 1 up in stack order, each a thousandth above the
	/// page beneath it and never as far as 2 (M1: the arriving page draws on top, and a leaving page stays above the page
	/// it uncovers): 0 at rest; 0.5 for the tab page a forward-push tab switch brings in over the leaving one (kept at
	/// 0); 2 while a forward pop brings the shell in from the right over the leaving page. Private wrapped state - not a
	/// memberwise argument.
	@State private var shellZ: Double = 0
	/// The interactive back's pull (M2): held, not observed, so the shell's body does not run per drag frame
	/// (BackDrag). Private wrapped state - not a memberwise argument.
	@State private var backDrag = BackDrag()
	/// A released pull is carrying its page off (M2): the edge pan rests until that page has gone. Private wrapped
	/// state - not a memberwise argument.
	@State private var backLeaving = false
	/// A pop is playing (R1, lead 2026-12-12; finish brief 5f, amending F-I2: "a double tap on Back goes back ONE page,
	/// as a native navigation bar does"): from where its removal lands until it has played out (pop's completion), the
	/// page it uncovered ignores its on-screen Back and every other on-screen control that pops (goBack, pageView). A
	/// push ends it at once (push), and an instant pop never sets it; the edge swipe and VoiceOver's escape keep their
	/// own rules. 5J-R3 (lead, 2026-12-16; finish brief 5k, K1): the wait is the TOKEN of the pop that set it, not one
	/// flag - each landing that takes a page makes its own, and its completion clears the wait only while the wait
	/// still holds that token. With one Bool, pop A's completion cleared the wait a later pop B had set (A lands, a push
	/// ends A's wait, B lands, then A's completion), and the page B uncovered answered for the rest of B. nil = no wait;
	/// popPlaying reads it. Private wrapped state - not a memberwise argument.
	@State private var popWait: UUID? = nil
	/// K1 (owner, 2026-12-16: "Taps wait until any slide has finished, including a cancelled back swipe, in both apps";
	/// finish brief 5k): the shell's moves now playing (MovesPlaying), which the layer over the pages reads (MoveShield).
	/// Held, not observed, as backDrag is, so a move's start and end do not run the shell's body again. Private wrapped
	/// state - not a memberwise argument.
	@State private var movesPlaying = MovesPlaying()
	/// Reduce Motion: the pushes become the 200 ms crossfade and the page beneath waits in place (M1; I-09). Private
	/// wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	/// The reset mail's link while the shell is up (09 · Auth recovery): Set a new password, pushed.
	@ObservedObject private var links = DeepLinks.shared
	/// Undo after Unsave (owner's pick, idea 5, 2026-11-15): the pill lives here, above every page, so it shows on
	/// the page the user lands on. Private wrapped state - not a memberwise argument.
	@ObservedObject private var saveUndo = SaveUndo.shared
	/// The top pushed page has a modal up - a ticket, a save sheet, fullscreen video - as its host reports it
	/// (EdgeSwipeBlockedKey): the edge swipe and VoiceOver's escape wait for it (owner's pick, idea 4, 2026-11-15).
	/// Private wrapped state - not a memberwise argument.
	@State private var pageModalUp = false
	/// The window's fit (StakWindow; owner pick C, 2026-11-16): the frame and column widths, and whether the window is
	/// wide enough for two panes. Private wrapped state - not a memberwise argument.
	@Environment(\.stakFit) private var fit
	/// The wide window's story pane (owner pick C, 2026-11-16): the story opened from the News list, then any READ NEXT
	/// stories on top; its Back steps back through them. Private wrapped state - not a memberwise argument.
	@State private var paneStories: [String] = []

	/// The frame's width, not the screen's (owner pick C, 2026-11-16): a covered page parks one frame width aside,
	/// behind the frame's clip.
	private var pageWidth: CGFloat { fit.frameWidth }

	/// Where the tab page sits (M1): at rest when nothing is pushed, directly beneath one page, else out of the frame.
	private var shellRole: ShiftRole {
		if pushed.isEmpty { return .rest }
		return pushed.count == 1 ? .beneath : .deep
	}

	/// The interactive back may start (M2): a page the shell runs a Back for is on top, and nothing covers it - its own
	/// modal, a hoisted ticket, the account lock (whose gate a window-wide pan would otherwise reach through) or a
	/// released pull still carrying a page off.
	private var edgeBackOn: Bool {
		guard let top = pushed.last, !pageModalUp, !locked, !backLeaving, discoverBuy == nil, simulateBuy == nil else { return false }
		return backAction(top.page) != nil
	}

	/// A pop's wait is on (R1; popWait, with 5J-R3's token): what goBack, mayPop and every on-screen control that pops
	/// ask, and what the Profile hub reads through the environment (J1). Computed - not a memberwise argument.
	private var popPlaying: Bool { popWait != nil }

	var body: some View {
		ZStack {
			tabShell
				// While a page covers it the shell waits where the next pop reveals it from (M1): 30% toward the
				// leading edge under the top page, returning to 0 as that page is pulled or pushed away; a forward pop
				// brings it in from the trailing edge; under two pages or more, out of the frame (BackDragShift).
				.modifier(BackDragShift(drag: backDrag, role: shellRole, parked: parkedShift, width: pageWidth))
				// Owner pick C (2026-11-16): a covered shell takes no touches - on a wide window its parked copy sits
				// in the navy beside the frame, where a tap would reach it; on an iPhone it is off screen or under the
				// page anyway.
				.allowsHitTesting(pushed.isEmpty)
				// Only a pushed page's modal holds the swipe back (idea 4): on a wide window a pane's sheet, ticket or
				// fullscreen video belongs to the pane, never to a page pushed over the pair (owner pick C, 2026-11-16).
				.transformPreference(EdgeSwipeBlockedKey.self) { blocked in blocked = false }
				.id(tab)
				.transition(tabStyle.transition(width: pageWidth, reduce: reduceMotion))
				// Under the pushed pages (1 and up), except while a forward pop brings it in over the leaving page (shellZ).
				.zIndex(shellZ)

			ForEach(pushed) { entry in
				// Swipe back answers for the top page only (owner's pick, idea 4, 2026-11-15).
				let isTop = entry.id == pushed.last?.id
				// How far below the top this page is (M1, M2): it decides where the page waits (BackDragShift).
				let depth: Int = pushed.count - 1 - (pushed.firstIndex(where: { $0.id == entry.id }) ?? 0)
				// The page's place in the stack orders it (M1; review of round 5, 2026-11-22): from 1 up, a thousandth per
				// page, so a page that leaves keeps a higher zIndex than the page it uncovers. Every page used to share 1,
				// which left a Back onto another pushed page - Settings to Profile, a stock to its collection, a READ NEXT
				// story to the one before - to however SwiftUI orders a leaving view against a live one of the same zIndex:
				// drawn beneath it, the leaving page would vanish under the opaque page it uncovers and the Back read as a
				// cut (the same for the dissolve onto Portfolio and Reduce Motion's crossfade). Always under shellZ's 2.
				let stackZ: Double = 1 + Double(pushed.count - 1 - depth) * 0.001
				// isTop: a READ NEXT push covers the previous article without
				// unmounting it (the parked page carries the pop transitions),
				// so the covered page is told explicitly - it releases its hero
				// player instead of playing on under the new article.
				// arrived: a story page builds that player only once its own enter - its push, or the Back that reveals
				// it - has played out (Z7 / Z11).
				// The entry itself goes in (F-I2 of finish brief 5f; lead, 2026-11-22): the page's on-screen Back asks
				// whether this entry, by its id, is still the top one (goBack).
				pageView(entry, isTop: entry.id == pushed.last?.id, arrived: entry.arrived)
					// Owner pick C (2026-11-16): on a wide window a pushed page is one phone column, centred, navy beside
					// it, covering the shell's panes; in a one-column frame these frames are the page's own (no change).
					.frame(width: fit.wide ? fit.columnWidth : nil)
					.clipShape(VerticalBleed())
					.frame(maxWidth: .infinity, maxHeight: .infinity)
					.background(StakColors.bg.ignoresSafeArea())
					// A dissolve fades the page as one layer (M7 / I-05 of finish brief 5; android's alpha already does):
					// Keep exploring, View portfolio's cross-fade and Reduce Motion's pushes no longer show the page through
					// its own cards. Not the story pages, whose player and embed are left ungrouped until a device shows
					// them fading cleanly (the audit's caution).
					.modifier(OneLayerFade(on: !hostsPlayer(entry.page)))
					// A covered page takes no touches (its parked copy can sit beside the frame on a wide window).
					.allowsHitTesting(isTop)
					// Only the top page's modal holds the swipe back: a covered page reports none (idea 4).
					.transformPreference(EdgeSwipeBlockedKey.self) { blocked in
						if !isTop { blocked = false }
					}
					// VoiceOver's escape (the two-finger Z) runs the page's own Back, as the edge swipe does: the top
					// page only, never under a modal (owner's pick, idea 4, 2026-11-15; picks spec). It keeps that rule
					// of its own (F-I2 and R1 of finish brief 5f; lead, 2026-11-22 and 2026-12-12: "each escape is a
					// deliberate gesture"): it runs backAction itself, as the swipe does, and not goBack, whose tests -
					// the entry, and no pop playing (popPlaying) - are the on-screen Back's. What it does is unchanged.
					// G2 (lead, 2026-12-15; finish brief 5g - R5 of brief 5f): and never under the account lock - the
					// swipe's own `locked` test (edgeBackOn), so an escape made while the lock gate is up pops nothing.
					// RootFlowView hides the shell from VoiceOver for as long as the gate is up; this holds either way.
					.accessibilityAction(.escape) {
						if isTop, !pageModalUp, !locked, discoverBuy == nil, simulateBuy == nil, let back = backAction(entry.page) { back(false) }
					}
					// The top page follows the interactive back's pull; the one beneath waits at -30% and returns in
					// step; deeper ones wait out of the frame (M1, M2).
					.modifier(BackDragShift(drag: backDrag, role: ShiftRole.of(depth: depth), parked: parkedShift, width: pageWidth))
					.id(entry.id)
					.transition(navStyle.transition(width: pageWidth, reduce: reduceMotion))
					// Over the tab page, which stacks at 0 (shellZ), and over every page beneath it in the stack (stackZ).
					.zIndex(stackZ)
			}

			// K1 (owner, 2026-12-16: "Taps wait until any slide has finished, including a cancelled back swipe, in both
			// apps"; finish brief 5k): while one of the shell's moves plays - a push, a pop, View portfolio's swap, the
			// interactive back's release or its return after a short pull (movesPlaying) - no page takes a touch: this
			// clear layer over the pages and the tab page takes it, and it does nothing (refused, not queued). A layer, not
			// each page's allowsHitTesting, so a page that is leaving is covered too. Off at rest: the moment the last move
			// has played out, touches work again. A touch already down when a move starts keeps the target it began on.
			// The edge swipe is UIKit's, on the window's root view, and this layer is the app's own content inside it, so
			// the pan still gets every pull: it is the system Back's twin and never waits. Above everything here - the pages
			// (1 and up), a forward pop's shell (2), the edge's view (3) and the Undo pill (4), as on Android (5K-R1).
			MoveShield(moves: movesPlaying)
				.zIndex(4.5)

			// Back follows the finger (owner ruling 2026-11-21, "All of them": item 12; M2 of finish brief 5): a pull
			// from the top pushed page's leading edge drags that page to the right with the page beneath coming back in
			// step, and lets go into that page's own Back (backAction) or back into place. It claims only sideways
			// pulls that start at the edge (item 11, I-08), so scrolls there work. Off while the page has a modal up, a
			// hoisted ticket is up, the account lock covers the shell or a released pull is still carrying its page
			// off; a page the shell runs no Back for gets none. It runs along the page column's leading edge (owner
			// pick C, 2026-11-16). Android: predictive back seeks the same pop with the gesture.
			EdgePanBack(
				enabled: edgeBackOn,
				onBegan: { beginDragBack() },
				onChanged: { x in moveDragBack(x) },
				onEnded: { x, speed in endDragBack(x, speed) }
			)
			.frame(width: fit.wide ? fit.columnWidth : nil)
			.frame(maxWidth: .infinity, maxHeight: .infinity)
			.ignoresSafeArea()
			.allowsHitTesting(false)
			.accessibilityHidden(true)
			.zIndex(3)

			// Undo after Unsave (owner's pick, idea 5, 2026-11-15): above every page, so it shows where the user
			// lands - the collection under a stock page's Unsave, or the page itself. Its Undo acts on the newest Unsave.
			// Hidden while the account lock is up, as android hides it under LOCK (the 4 s timer keeps running).
			// M7 (owner ruling 2026-11-21, "All of them": item 15; finish brief 5): it fades in over 150 ms and out over
			// 200 ms (UndoPillFade) - it came and went in one frame; its 4 s and its place are unchanged. A new Unsave over
			// a shown pill keeps it up (it was keyed by the Unsave, so it went and came again), and the lock still hides it
			// at once, as android's does.
			ZStack {
				if saveUndo.pending != nil, !locked {
					UndoPill(onUndo: { SaveUndo.shared.undo() })
						.transition(.opacity)
				}
			}
			.animation(UndoPillFade.animation(showing: saveUndo.pending != nil), value: saveUndo.pending?.id)
			// Above the pages and the tab page, whatever their order (shellZ; the pages sit from 1 up, under 2).
			.zIndex(4)
		}
		.background(StakColors.bg.ignoresSafeArea())
		// What the top page reports through edgeSwipeBlocked(_:) - its sheet, ticket or fullscreen video (idea 4).
		.onPreferenceChange(EdgeSwipeBlockedKey.self) { up in
			pageModalUp = up
		}
		// Shared league (2026-11-16; design 10.3): a live session whose refresh token stopped working for good ends the
		// way Log out does.
		// Unless that refresh found the account gone after Delete account's call had left this phone (lead ruling L3,
		// 2026-11-16): the delete went through and only its answer was lost, so the phone finishes Delete account's
		// wipe - Session.deleteAccount, then Create account (C5, 2026-11-21), as ProfileView's own success goes - instead of logging out
		// with the account's state still on the phone.
		.onReceive(NotificationCenter.default.publisher(for: AuthSession.ended)) { _ in
			if AuthSession.deletedOnServer, !Session.shared.demoAccount {
				Session.shared.deleteAccount()
				onAccountDeleted()
			} else {
				onLogOut()
			}
		}
		.onAppear {
			if links.pendingReset { links.pendingReset = false; push(.setPassword) }
			openPendingLink()
			// Z11 (lead, 2026-11-22; the twin of android's R10 - the owner's option 3 of 2026-11-21, "All of them": "A
			// cleaner Splash -> Home. Background jobs (notifications, price checks) wait until Home has appeared instead
			// of competing with it"): the shell's start-up checks - SystemNotifier.askOnFirstLaunch,
			// PriceMoves.checkInForeground and League.refreshMe - no longer start here, in the shell's first frame inside
			// the move that shows it. RootFlowView starts them once that move has played out: the Splash -> Home
			// dissolve, the lock gate's, a sign-in's push or the loader's dissolve (RootFlowView.shellArrived, where
			// their notes went with them). Android's MainShell waits for its NavHost to settle (navSettled).
		}
		.onChange(of: links.pendingReset) { _, pending in
			if pending { links.pendingReset = false; push(.setPassword) }
		}
		.onChange(of: links.pendingLink) { _, link in
			if link != nil { openPendingLink() }
		}
	}

	/// An app link or notification tap (owner, 2026-11-15; round 2 spec stage 3), opened once the splash
	/// and the lock are behind. No prototype edge authors these entries, so each plays the motion its page
	/// already has: a story and a stock page enter with the forward push over whatever is open (they entered
	/// Instant, 1:1228 / 1:1785, until the owner's motion ruling of 2026-11-21, M1), and a tab is the Instant
	/// swap with the pushed pages cleared.
	private func openPendingLink() {
		guard let link = links.pendingLink else { return }
		links.pendingLink = nil
		switch link {
		case .news(let id):
			// A story the News pages render opens its article, and a price-move alert's id its live story (round 2
			// spec stage 4); any other id lands on the News tab, never the Apple fallback that article(_:) serves.
			if NewsArticleFeed.pageOrder.contains(id) {
				push(.newsDetail(article: id))
			} else if StakNotifications.shared.liveStory(id) != nil {
				push(.liveStory(id: id))
			} else {
				landOnTab(.news)
			}
		case .discover:
			landOnTab(.discover)
		case .stock(let symbol):
			push(.stockDetail(fromMyStak: MyStakHoldings.shared.tickers.contains(symbol), symbol: symbol))
		}
	}

	/// A link that names a tab: every pushed page goes and the tab shows, Instant. Like any tab hop, it
	/// ends Home's first run.
	private func landOnTab(_ target: MainTab) {
		endFirstRun()
		if pushed.isEmpty { switchTab(target) } else { pop(.instant, all: true, landing: target) }
	}

	/// The tab page, and on a wide landscape window (owner pick C, 2026-11-16) News and Discover paired with a second
	/// phone column: the tab with its bar on the left, the story the user opened or the deck's front-card stock page on
	/// the right; the other tabs are one column, centred. In a one-column frame the row is the frame (every iPhone:
	/// today's layout). body gives the whole row .id(tab), so a forward-push tab switch slides it out as one.
	/// Mirrors android MainShell (navigation/StakNavHost.kt).
	private var tabShell: some View {
		let paired: Bool = fit.wide && (tab == .news || tab == .discover)
		return HStack(alignment: .top, spacing: 0) {
			tabPage
				.frame(width: fit.wide ? fit.columnWidth : nil)
				.clipShape(VerticalBleed())
			if paired {
				sidePane
					.frame(width: fit.columnWidth)
					.clipShape(VerticalBleed())
			}
		}
		.frame(maxWidth: .infinity, maxHeight: .infinity)
	}

	/// The wide window's right column (owner pick C, 2026-11-16): beside News the story the user opened (READ NEXT
	/// stacks; Back steps back; the last Back empties it), beside the deck its front card's stock page.
	@ViewBuilder
	private var sidePane: some View {
		if tab == .news {
			if let story = paneStories.last {
				NewsDetailView(
					articleId: story,
					onBack: { paneBack() },
					// Authored (101:1005): View in My STAK -> My STAK, PUSH LEFT 300; the pane empties. With the switch, so
					// the story stays until the slide starts (switchTab commits its style a turn ahead; I-01, M1).
					onViewInMyStak: { switchTab(.myStak, .forwardPush) { paneStories = [] } },
					onOpenArticle: { id in paneStories.append(id) },
					// Live only while nothing covers the shell, as isTop is for a pushed page.
					isTop: pushed.isEmpty && !locked
				)
				// VoiceOver's escape runs the pane's Back, as it does a pushed page's - never under the article's own save
				// sheet (owner's pick, idea 4, 2026-11-15; review 2026-11-16). Before .id, so each story starts clear.
				.modifier(PaneEscape(onEscape: { paneBack() }))
				.id("\(paneStories.count)-\(story)")
			} else {
				// Before a story opens the column stays, empty navy, so the list keeps the left (plan default).
				Color.clear
			}
		} else {
			DiscoverStockPane(
				// Authored (92:969): View in My STAK -> My STAK, PUSH LEFT 300.
				onViewInMyStak: { switchTab(.myStak, .forwardPush) },
				// Authored (1:2382): Practice buy lands on the Simulate tab, Instant.
				onPracticeBuyToSimulate: { switchTab(.simulate) },
				// The story pushes over the pair (M1, owner 2026-11-21; it entered Instant).
				onOpenArticle: { id in push(.newsDetail(article: id)) }
			)
		}
	}

	/// The story pane's Back (owner pick C, 2026-11-16): one story back; the last Back empties the pane.
	private func paneBack() {
		if !paneStories.isEmpty { paneStories.removeLast() }
	}

	/// One tab page — content, the stable bar and any hoisted ticket. The
	/// whole container carries .id(tab) so a forward-push tab switch slides
	/// page + bar + ticket out as one, while SWAP taps stay instant.
	/// Owner pick C (2026-11-16): tabShell holds it - the left column on a wide window.
	private var tabPage: some View {
		ZStack {
			VStack(spacing: 0) {
				Group {
					switch tab {
					case .home:
						HomeView(
							firstRun: homeFirstRun,
							// Authored (1:958/1:1097 Motion): the pill and the deck
							// banner jump to the Discover deck ("first run" frame),
							// the mood card to News, the why-card to My STAK — all
							// Instant; first-run ends once the pick is seen.
							// First run ends on ANY tab hop, not only the pick: every tab
							// bar's Home tab is authored to Home Main (1:1354 -> 1:1097), so
							// 1:958 Market Mood -> News -> Home lands on Main, never back on
							// the scrim (prototype walk, 2026-09-05; mirrors Android). Only
							// the avatar's Profile push (1:1003, BACK) returns to first run.
							onSeeTodaysPick: { endFirstRun(); switchTab(.discover) },
							onProfile: { push(.profile) },
							// Product audit (2026-09-05): the bell opens the inbox.
							onBell: { push(.notifications) },
							onOpenNews: { endFirstRun(); switchTab(.news) },
							onOpenMyStak: { endFirstRun(); switchTab(.myStak) },
							onOpenDeck: { endFirstRun(); switchTab(.discover) },
							// The board-only sections: a stock opens its detail, with the forward push (M1, owner
							// 2026-11-21; it cut in Instant).
							onOpenStock: { symbol in push(.stockDetail(fromMyStak: false, symbol: symbol)) },
							onOpenSavedStock: { symbol in push(.stockDetail(fromMyStak: true, symbol: symbol)) },
							// A pushed page or the lock gate covers Home: its gauge stops breathing until Home is seen
							// again (owner, 2026-11-15; round 2 spec stage 2, follow-up I20), and the deck day is
							// refreshed when it shows again (follow-up I21). Last argument - memberwise order.
							covered: !pushed.isEmpty || locked
						)
					case .news:
						// Authored (1:1228): Story tile -> News detail unsaved, Instant - now the forward push (owner ruling
						// 2026-11-21, M1). On a wide window the story opens in the column beside the list instead (owner
						// pick C, 2026-11-16).
						NewsView(onOpenArticle: { id in
							if fit.wide { paneStories = [id] } else { push(.newsDetail(article: id)) }
						})
					case .discover:
						DiscoverView(
							resetKey: discoverResetKey,
							// Authored (1:1785): Learn more -> Stock Detail folded, Instant - now the forward push (M1).
							onLearnMore: { symbol in push(.stockDetail(fromMyStak: false, symbol: symbol)) },
							// M3 (owner ruling 2026-11-21): the ticket rises from below (SheetMotion).
							// The ticket opens again: its leaving flag is cleared first (finish brief 5e, I3; G1's twin).
							onPracticeBuy: { spec in
								discoverBuyLeaving = false
								withAnimation(SheetMotion.enter) { discoverBuy = spec }
							},
							// Authored (1:2330): the receipt's cross-tab CTAs are
							// instant SWAPs to My STAK / Simulate.
							onReviewSaves: { switchTab(.myStak) },
							onPracticeBuySaves: { switchTab(.simulate) },
							// A pushed page or the lock gate covers the deck: the morning reminder counts the deck
							// opened only once it shows (owner, 2026-11-15; round 2 spec stage 3, follow-up I21).
							// Last argument - memberwise order.
							covered: !pushed.isEmpty || locked
						)
					case .myStak:
						MyStakView(
							// Authored (1:3180 template): every collection card ->
							// Collection, Instant - serving the tapped collection; now
							// the forward push (M1, owner 2026-11-21).
							onOpenCollection: { id in push(.collection(id: id)) },
							onStartSwiping: { switchTab(.discover) }
						)
					case .simulate:
						SimulateView(
							// Authored (1:3898): every listed edge is Instant - the pushed ones now the forward push
							// (M1, owner 2026-11-21); the tab hops stay instant.
							onOpenPortfolio: { push(.simPortfolio) },
							// Every pick tile / row opens ITS pick (Codex parity audit, 2026-09-04).
							onOpenPick: { symbol in push(.simPick(symbol: symbol)) },
							onOpenLeaderboard: { push(.leaderboard) },
							// Authored (1:3964): All saved staks -> the My STAK tab.
							onOpenMyStak: { switchTab(.myStak) },
							onOpenDiscover: { switchTab(.discover) },
							// M3 (owner ruling 2026-11-21): the ticket rises from below (SheetMotion).
							// The ticket opens again: its leaving flag is cleared first (finish brief 5e, I3; G1's twin).
							onPracticeBuy: { spec in
								simulateBuyLeaving = false
								withAnimation(SheetMotion.enter) { simulateBuy = spec }
							}
						)
					}
				}
				.frame(maxWidth: .infinity, maxHeight: .infinity)
				if !(tab == .home && homeFirstRun) {
					// authored height includes the home-indicator zone, so the
					// shell lets it run to the physical bottom of the screen.
					// One stable bar on every tab (user, 2026-08-23): only the
					// active tab changes. A tap on the open tab scrolls its page to the top (M8).
					MainTabBar(selected: Binding(get: { tab }, set: { switchTab($0) }), onReselect: { reselect($0) })
				}
			}
			.ignoresSafeArea(edges: .bottom)

			// 11 · States - Home · Loading (1:6057) and Deck · Loading (1:6189) cover the page AND the tab
			// bar while the tab warms up on its first open this process (Components/Skeletons.swift).
			// X7 (lead, finish brief 5, 2026-11-22; walk 6): the first-run Home has no tab bar, so it gets no Home ·
			// Loading either - that frame's tab-bar placeholder flashed between "You're all set" and the first run, and
			// would flash the same after 06 Preparing deck, which hands over to Home since Y1 (owner, 2026-11-22). Its
			// warm-up is spent instead, so Home Main after the first run does not show it late. Mirrors android MainShell.
			if tab == .home {
				if homeFirstRun {
					// Nothing drawn, no touches taken: it only spends Home's warm-up as the first run shows.
					Color.clear
						.allowsHitTesting(false)
						.onAppear { Warmup.finish(Warmup.home) }
				} else {
					WarmupOverlay(Warmup.home) { HomeLoadingSkeleton() }
				}
			}
			if tab == .discover { WarmupOverlay(Warmup.deck) { DeckLoadingSkeleton() } }

			// Hoisted tickets — their scrims cover the tab bar, and living
			// inside the tab page they ride any forward-push tab switch out
			// with it.
			// M3 + M4 (owner ruling 2026-11-21, "All of them": items 14 and 9; finish brief 5): each ticket rises from
			// below by its own height as it opens (it appeared at once), and every close - the scrim, Back / Not yet,
			// Keep exploring, Done, a pull - slides it down (DiscoverBuyFlow animates its closes, as android's SheetHost
			// does; the two dissolves are slides now there too). The edges that leave with a page are unchanged.
			if tab == .discover, let spec = discoverBuy {
				DiscoverBuyFlow(
					spec: spec,
					onClose: { discoverBuy = nil },
					// Authored (85:1205): View in My STAK -> Overview, PUSH
					// LEFT 300 — deck + sheet leave together as the tab
					// switches; Keep exploring -> deck, DISSOLVE 300 - the slide down since M3.
					onFilledPrimary: { switchTab(.myStak, .forwardPush) { discoverBuy = nil } },
					onFilledSecondary: { discoverBuy = nil },
					// Codex audit (2026-09-04): the receipt's Bought count (1:2330)
					// - the ticket lives here, so the shell reports the fill. Before
					// `leaving`, DiscoverBuyFlow's last stored property - memberwise order.
					onFilled: { DeckSession.shared.bought += 1 },
					// The shell's flag: this ticket has begun to close (finish brief 5e, I3; G1's twin).
					leaving: $discoverBuyLeaving
				)
				.transition(SheetMotion.transition)
				// Above its siblings, so its slide down is not drawn under the page as it leaves.
				.zIndex(1)
			}
			if tab == .simulate, let spec = simulateBuy {
				DiscoverBuyFlow(
					spec: spec,
					onClose: { simulateBuy = nil },
					filledPrimary: "View portfolio",
					filledSecondary: "Done",
					ticketSecondary: "Back",
					// Authored (85:895): View portfolio -> Portfolio, PUSH LEFT
					// 300, the ticket leaving with the Simulate page beneath
					// it; Done -> home, DISSOLVE 300 - the slide down since M3.
					// M3: the ticket rides out on the Simulate page as Portfolio slides in over it, and goes once the push
					// has settled, unseen - as android's rides out with MAIN (B20) - rather than playing its own slide.
					onFilledPrimary: { push(.simPortfolio, settled: { SheetMotion.still { simulateBuy = nil } }) },
					onFilledSecondary: { simulateBuy = nil },
					// The shell's flag: this ticket has begun to close (finish brief 5e, I3; G1's twin). Last - memberwise order.
					leaving: $simulateBuyLeaving
				)
				.transition(SheetMotion.transition)
				// Above its siblings, so its slide down is not drawn under the page as it leaves.
				.zIndex(1)
			}
		}
	}

	/// `entry`: the page's own entry on the pushed stack (F-I2 of finish brief 5f; lead, 2026-11-22). Each page's
	/// on-screen Back hands it to goBack, which acts only while that entry - by its id, since READ NEXT can stack equal
	/// pages - is still the top one, and no pop is playing (R1, lead 2026-12-12). Every other on-screen control here
	/// that pops waits for a playing pop the same way (popPlaying): View in My STAK, Keep exploring, Practice buy, the
	/// stock page's tab bar, Add stock, Save, the retake's end, Set a new password's Saved and Sign in, an inbox row
	/// that lands on a tab, the sell receipt's two exits.
	/// G1 (lead, 2026-12-15; finish brief 5g - R4 of brief 5f): a page whose control does work BEFORE it pops is also
	/// handed the shell's own test, as `mayPop` (mayPop below), and asks it before the work: the stock page (Unsave on a
	/// My STAK stock; the save sheet's View in My STAK and Keep exploring), the story page (its save sheet's View in My
	/// STAK), Edit profile (Save) and the retake (Let's go, Your plan's Continue). A tap the pop would refuse then
	/// writes nothing. The tests at the pop stay.
	@ViewBuilder
	private func pageView(_ entry: PushedEntry, isTop: Bool, arrived: Bool) -> some View {
		switch entry.page {
		case .newsDetail(let article):
			// The article's back motion is not authored - it mirrored the
			// instant entry; since the owner's motion ruling (2026-11-21, M1) both
			// are the push. Every page's Back goes through backAction, which
			// the edge swipe runs too (idea 4).
			NewsDetailView(
				articleId: article,
				onBack: { goBack(entry) },
				// Authored (101:1005): View in My STAK -> My STAK Overview,
				// PUSH LEFT 300 - since M1 the shell, already retargeted to My STAK,
				// comes in from the trailing edge over the article chain.
				onViewInMyStak: { if !popPlaying { pop(.forwardPush, all: true, landing: .myStak) } },
				// READ NEXT rows push the next story's article (user, 2026-08-25).
				// allowRepeat: after a swipe the page's READ NEXT can list the
				// story this entry was opened for (pager, 2026-08-31).
				onOpenArticle: { id in push(.newsDetail(article: id), allowRepeat: true) },
				// Only the top of the pushed stack owns a live hero player.
				isTop: isTop,
				// G1 (lead, 2026-12-15; finish brief 5g): the shell's test at the tap, which the save sheet's View in My
				// STAK asks before it saves. Last - the init's order.
				mayPop: { mayPop(entry) }
			)
			// Rulings Z7 and Z11 (lead, 2026-11-22; the twin of android's R11 - the owner's option 4 of 2026-11-21,
			// "All of them": "Stories open cleanly. The video player is set up just after the page appears, not
			// before"): the hero builds its player once this page's own enter has played out - the push that brings
			// it in, or the Back that reveals it (push, pop). Until then it shows its poster and builds none, unless
			// Play is tapped first, which builds it at once (HeroImage). A story swiped to in the pager builds its
			// player at once, as before.
			.environment(\.storyArrived, arrived)
		case .stockDetail(let fromMyStak, let symbol):
			StockDetailWarmup { StockDetailView(
				// The My STAK entry's authored Back -> Collection is Instant
				// (16:1012); the Discover entry's back is unauthored. Both are
				// the house back since the owner's motion ruling (2026-11-21, M1).
				onBack: { goBack(entry) },
				fromMyStak: fromMyStak,
				symbol: symbol,
				// Authored (92:969 / 71:949): success "View in My STAK" ->
				// Overview, PUSH LEFT 300.
				onViewInMyStak: { if !popPlaying { pop(.forwardPush, all: true, landing: .myStak) } },
				// Authored (92:969): "Keep exploring" -> deck, DISSOLVE 300.
				onKeepExploring: { if !popPlaying { pop(.dissolve, all: true, landing: .discover) } },
				// Authored (1:2382): the Discover entry's Practice buy lands
				// on the Simulate tab, Instant.
				onPracticeBuyToSimulate: { if !popPlaying { pop(.instant, all: true, landing: .simulate) } },
				// Authored (1:2579): the open state's tab bar SWAPs - pop the
				// detail instantly and land on the tapped tab.
				onTab: { if !popPlaying { pop(.instant, all: true, landing: $0) } },
				// Owner (2026-11-15, "Tap to see why"): a News signal tile that names a feed story opens
				// that story - the story edge every News surface plays (1:1228, Instant; the push since
				// M1); the article's Back returns to this page.
				onOpenArticle: { id in push(.newsDetail(article: id)) },
				// G1 (lead, 2026-12-15; finish brief 5g): the shell's test at the tap, for the page's controls that do
				// work before they pop - Unsave on a My STAK stock, and the save sheet's two exits. Asked before the
				// work, so a refused tap unsaves and saves nothing. Last - the init's order.
				mayPop: { mayPop(entry) }
			) }
		case .collection(let id):
			CollectionView(
				// Unknown ids serve the authored AI & Tech sample.
				collection: StakCollections.collection(id),
				// Authored (1:3333): Back -> Overview Instant; every stock
				// card -> the saved Stock Detail of ITS ticker, Instant
				// (Codex parity audit, 2026-09-04). Both are the push and the
				// house back since the owner's motion ruling (2026-11-21, M1).
				onBack: { goBack(entry) },
				onOpenStock: { ticker in push(.stockDetail(fromMyStak: true, symbol: ticker)) },
				// Codex audit (2026-09-04): Add stock -> the Discover deck,
				// Instant - swiping the deck is the app's only add path, so
				// the tile hops there like the open state's tab-bar SWAPs.
				onAddStock: { if !popPlaying { pop(.instant, all: true, landing: .discover) } }
			)
		case .profile:
			// 08 · Profile (1:5665): Back = the house back pop; YOUR STAK rows open Taste & risk, the paper
			// portfolio and the leaderboard; ACCOUNT rows open the settings pages; Delete account clears to Create account.
			// J1 (owner, 2026-12-16: "Fix the log-out bug in both apps"; finish brief 5j - W13 of brief 5i): on the page a
			// pop has just uncovered, a control that acts at once - it does its work in place instead of pushing a page -
			// waits for the same rest as Back (R1, popPlaying). Walk 7c (android): two quick taps at the top edge of Edit
			// profile's Save signed the account out - the first saved and popped to this hub, the second landed on Log out.
			// Log out waits here, the same check the pops of every page take; the hub's own controls that act at once -
			// Terms of service, Privacy policy, Delete account's confirmation and Delete my account - ask the same flag
			// before their work (the environment value below; no initializer takes it). A deliberate tap after the pop has
			// played out works as before, and the hub reached by a push answers at once (a push ends the rest). Edit, the
			// YOUR STAK rows, Notifications and Contact support push a page and answer at once, as R1 rules. onAccountDeleted
			// stays as it was: Delete my account asks before its wipe, and a live delete's answer is the server's, not a
			// control (as RootFlowView's onAccountGone).
			ProfileView(
				onBack: { goBack(entry) },
				onLogOut: { if !popPlaying { onLogOut() } },
				onOpenSetting: { kind in push(.settings(kind)) },
				onEditProfile: { if pushed.last?.page != .editProfile { push(.editProfile) } },
				onOpenTasteRisk: { push(.tasteRisk) },
				onOpenPortfolio: { push(.simPortfolio) },
				onOpenLeaderboard: { push(.leaderboard) },
				onAccountDeleted: onAccountDeleted
			)
			// J1: the shell's R1 flag for the hub's controls that act at once inside the page (ProfileView): set where a
			// pop's removal lands, cleared in that pop's completion, which always runs once, and by any push (pop, push).
			// Since 5J-R3 (finish brief 5k) a completion clears only its own pop's wait (popWait's token), so the hub a
			// later pop uncovers keeps its wait until that pop has played out.
			.environment(\.popPlaying, popPlaying)
		case .editProfile:
			// Profile · Edit (1:5782): house push in, house back out; Save pops back to the hub, which observes
			// UserProfile. Pops only while this page is still on top (a second tap on Save during the pop).
			EditProfileView(
				onBack: { goBack(entry) },
				onSaved: { if !popPlaying, pushed.last?.page == .editProfile { pop() } },
				onResetPassword: {
					// Shared league (2026-11-16; design 10.3): a live account's reset is Firebase's email to its own
					// address, so Check your email's "We sent a reset link" is true when the page opens (decision O11).
					// The persona and local accounts stay offline. Sent once, while this page is the top one. Mirrors
					// android StakNavHost's EDIT_PROFILE; iOS sent nothing before the page's Resend link (found against
					// the twin, 2026-11-16).
					// Finish brief 2, A7/I11: a live account's reset goes to its SIGN-IN address (AuthSession.email), and
					// Check your email names that address. It used to take the profile's EMAIL field, which the user can
					// retype on this phone alone: the page then said a link was sent where none arrives, or a stranger's
					// account got it. The persona and a local account are as they were: nothing is sent, and the field's
					// address is shown (LiveAuth.resetAddress).
					let live: Bool = League.shared.isLive
					let address: String = LiveAuth.resetAddress(live: live, sessionEmail: AuthSession.email, profileEmail: UserProfile.shared.emailText)
					if live, !address.isEmpty, pushed.last?.page == .editProfile { LiveAuth.sendPasswordReset(email: address) { _ in } }
					push(.checkEmail(email: address))
				},
				// G1 (lead, 2026-12-15; finish brief 5g): the shell's test at the tap, which Save asks before it writes
				// anything - a Save the pop would refuse (a pop is playing, or this page is no longer the top entry)
				// saves nothing. onSaved's own test above stays. Last - memberwise order.
				mayPop: { mayPop(entry) }
			)
		case .tasteRisk:
			TasteRiskView(
				onBack: { goBack(entry) },
				// The quiz steps are the onboarding frames; the retake flow returns here after 07.
				// P2 (owner pick, 2026-11-16): a retake's first step shows its bar value without filling.
				onRetakeQuiz: { QuizRetake.active = true; OnboardingProgress.shown = nil; push(.quiz(.brandPicks)) },
				onChangeRisk: { QuizRetake.active = true; OnboardingProgress.shown = nil; push(.quiz(.risk)) },
				onChangeGoal: { QuizRetake.active = true; OnboardingProgress.shown = nil; push(.quiz(.goal)) },
				// P9 (owner pick, 2026-11-16): the Daily goal row reopens Your plan alone, in change mode.
				onChangeDailyGoal: { QuizRetake.active = true; OnboardingProgress.shown = nil; push(.quiz(.dailyGoal)) }
			)
		case .quiz(let start):
			// G1 (lead, 2026-12-15; finish brief 5g): `mayPop` is the shell's test at the tap, which the retake's end asks
			// before it writes (QuizRetakeFlow.finish). onDone's own test stays. Last - the init's order.
			QuizRetakeFlow(start: start, onDone: { if !popPlaying, case .quiz? = pushed.last?.page { pop() } }, mayPop: { mayPop(entry) })
		case .checkEmail(let email):
			CheckEmailView(email: email, onBack: { goBack(entry) })
		case .setPassword:
			// A signed-in account returns to where it was; "Sign in" from here is the same pop.
			SetPasswordView(onBack: { goBack(entry) }, onSaved: { if !popPlaying { pop() } }, onSignIn: { if !popPlaying { pop() } })
		case .notifications:
			NotificationsView(onBack: { goBack(entry) }, onOpen: { item in
				// User (2026-10-07): a row opens where its information comes from - the stock, the paper pick,
				// or the tab (the News brief, the Simulate recap, the Discover deck). A page pushes over the
				// inbox so Back returns here; a tab leaves the inbox with the forward push.
				switch item.target {
				case .stock(let symbol): push(.stockDetail(fromMyStak: MyStakHoldings.shared.tickers.contains(symbol), symbol: symbol))
				// Owner (2026-11-15): "Tap to see why" opens the story behind the move, pushed over the inbox; a story
				// id the feed does not carry keeps the stock route (article() would serve Apple). Both enter with the
				// article's own story edge (1:1228) and the stock page's (1:1785), as android enters NEWS_DETAIL and
				// the stock route (round 2 follow-up I1) - the forward push since M1 (owner, 2026-11-21; they were
				// Instant); Back is their house back to the inbox.
				case .story(let articleId, let symbol):
					if NewsArticleFeed.hasArticle(articleId) {
						push(.newsDetail(article: articleId))
					} else {
						push(.stockDetail(fromMyStak: MyStakHoldings.shared.tickers.contains(symbol), symbol: symbol))
					}
				// A price-move alert opens its live story, pushed over the inbox like a story and like android's
				// NEWS_LIVE (round 2 spec stage 4, follow-up I1). A story the account no longer keeps opens the stock
				// page instead, as android does (follow-up I24).
				case .live(let id, let symbol):
					if StakNotifications.shared.liveStory(id) != nil {
						push(.liveStory(id: id))
					} else {
						push(.stockDetail(fromMyStak: MyStakHoldings.shared.tickers.contains(symbol), symbol: symbol))
					}
				case .pick(let symbol): if PaperPortfolio.shared.pickSpec(symbol) != nil { push(.simPick(symbol: symbol)) } else { push(.simPortfolio) }
				case .news: if !popPlaying { pop(.forwardPush, all: true, landing: .news) }
				case .simulate: if !popPlaying { pop(.forwardPush, all: true, landing: .simulate) }
				case .discover: if !popPlaying { pop(.forwardPush, all: true, landing: .discover) }
				}
			})
		case .settings(let kind):
			SettingsView(kind: kind, onBack: { goBack(entry) })
		case .simPortfolio:
			SimPortfolioView(
				// Authored (1:4496): Back -> Simulate home, Instant; rows and
				// Sell pills open the Pick detail of THEIR ticker, Instant.
				// Both are the house back and the push since M1 (owner, 2026-11-21).
				onBack: { goBack(entry) },
				onOpenPick: { symbol in push(.simPick(symbol: symbol)) }
			)
		case .simPick(let symbol):
			PickDetailView(
				symbol: symbol,
				// Authored (1:4631): both Backs land on Portfolio, Instant,
				// however the pick was opened - with the house back since M1.
				onBack: { goBack(entry) },
				// Authored (73:855): Back to Simulate -> home, PUSH LEFT 300;
				// View portfolio -> Portfolio, DISSOLVE 300.
				// F-I2 (lead, 2026-11-22; finish brief 5f; kept by R2, 2026-12-12): the sell receipt's two exits act
				// only while this pick page is still the top entry, asked by its id as the page's own Back asks
				// (goBack). The receipt rides out with its page and keeps its controls, so a tap on Back to Simulate
				// while View portfolio's dissolve is taking the page off would pop the Portfolio beneath it too. And,
				// as every on-screen control that pops, not while a pop is playing (R1, popPlaying).
				onSellBackToSimulate: { if !popPlaying, pushed.last?.id == entry.id { pop(.forwardPush, all: true, landing: .simulate) } },
				onSellViewPortfolio: { if !popPlaying, pushed.last?.id == entry.id { dissolveToPortfolio() } },
				// G4 b (lead, 2026-12-15; finish brief 5g - the twin of android's T5, its onReceiptGestureClose): a PULL of
				// the receipt let go past the line runs View portfolio's edge on the entry test alone, never held by a
				// playing pop. The finger has moved the sheet by then, and the receipt has no close of its own to fall
				// back to (it rides out with this page): refused, it stayed where the finger let it go - out of sight
				// when pulled to the bottom - on a page that had not moved. The receipt's taps, View portfolio and its
				// scrim, keep both tests above: a refused tap has moved nothing. Last - memberwise order.
				onSellPullViewPortfolio: { if pushed.last?.id == entry.id { dissolveToPortfolio() } }
			)
		case .leaderboard:
			// Authored (1:4124): Back -> Simulate home, Instant - the house back since M1 (owner, 2026-11-21).
			LeaderboardView(onBack: { goBack(entry) })
		case .liveStory(let id):
			// A price-move alert's live story (round 2 spec stage 4): the article template, so it moves like the
			// article - Back is the article's pop.
			LiveStoryView(storyId: id, onBack: { goBack(entry) })
		}
	}

	/// What a pushed page's own Back runs. Its back control (the back circle, and Pick detail's Back button) calls
	/// it through `onBack`, and the edge swipe and VoiceOver's escape call this same function, so the two cannot
	/// drift: the same pop, the same side effects (owner's pick, idea 4, 2026-11-15; picks spec). The closure's
	/// argument says the interactive back has already carried the page off under the finger (M2): the pop is then
	/// instant. nil = the shell runs no Back for the page: the taste-quiz retake steps back inside its own flow
	/// (QuizRetakeFlow, whose first step's Back ends the retake through onDone), so it gets no swipe from here.
	private func backAction(_ page: PushedPage) -> ((Bool) -> Void)? {
		switch page {
		// Every Back is the house back since the owner's motion ruling (2026-11-21, "All of them": item 13; M1 of
		// finish brief 5). The article's unauthored back, the stock page's (16:1012), the collection's (1:3333), the
		// portfolio's (1:4496), the leaderboard's (1:4124) and the live story's cut back Instant before it.
		case .newsDetail, .stockDetail, .collection, .simPortfolio, .leaderboard, .liveStory,
			.profile, .tasteRisk, .checkEmail, .setPassword, .notifications, .settings:
			return { swiped in pop(swiped ? NavStyle.instant : NavStyle.houseBack) }
		// Pops only while this page is still on top (a second tap on Save during the pop).
		case .editProfile:
			return { swiped in
				if pushed.last?.page == .editProfile { pop(swiped ? NavStyle.instant : NavStyle.houseBack) }
			}
		// Both Backs land on Portfolio, however the pick was opened (1:4631).
		case .simPick:
			return { swiped in backToPortfolio(swiped: swiped) }
		case .quiz:
			return nil
		}
	}

	/// Runs the page's Back (backAction) - nothing for a page the shell runs no Back for.
	/// F-I2 (lead, 2026-11-22; finish brief 5f): only while the page is still the top of the stack, asked by its
	/// ENTRY's id - never by the page, since READ NEXT can stack equal pages. A page that a Back is already carrying
	/// off may still take a tap (whether a view inside its removal does is the Mac's to show): it pops nothing more.
	/// Asked here, at the tap, and again where the removal lands (pop).
	/// R1 (lead, 2026-12-12; finish brief 5f, amending F-I2: "a double tap on Back goes back ONE page, as a native
	/// navigation bar does"): and not while a pop is playing (popPlaying). The entry test alone could not do it (review
	/// of the pass): the first pop lands a run-loop turn after the tap, and from that render the page beneath IS the top
	/// entry, with its own Back circle in the same corner, so the second tap a hand makes was that page's Back and took
	/// a second page off. That page now waits until the pop has played out. A page being pushed answers at once - a
	/// push ends the wait - and nothing waits for a page's own push to settle: a page answers Back while it is still
	/// arriving. VoiceOver's escape and the edge swipe keep their own rules, as ruled: each runs backAction itself - the
	/// escape for the top page as last drawn and never under a modal, the swipe after its own test of the entry
	/// (endDragBack). Android's twin is F-A1 with R1: each Back circle asks its back-stack entry's id and waits for the
	/// NavHost to settle, its system Back untouched (android's pass, before walk 7).
	/// G1 (lead, 2026-12-15; finish brief 5g): the two tests are mayPop now, the one rule a page also asks before any
	/// work it does ahead of its pop; what goBack refuses is unchanged.
	/// K1 (owner, 2026-12-16: "Taps wait until any slide has finished, including a cancelled back swipe, in both apps";
	/// finish brief 5k): a touch now waits for every move of the shell (MoveShield), so "a page that a Back is already
	/// carrying off may still take a tap" and "a page answers Back while it is still arriving" above hold only for what
	/// is not a touch (VoiceOver's activations): a tap on a page's Back counts once its push, or the pop that uncovered
	/// it, has played out. The tests here are unchanged.
	private func goBack(_ entry: PushedEntry) {
		guard mayPop(entry) else { return }
		if let back = backAction(entry.page) { back(false) }
	}

	/// May an on-screen control on this entry's page that pops act now? The shell's one test at the tap: the page is
	/// still the top entry, asked by its ENTRY's id (F-I2), and no pop is playing (R1, popPlaying).
	/// G1 (lead, 2026-12-15; finish brief 5g - R4 of brief 5f: "a control whose job ends in a pop ... does NOTHING while
	/// R1's wait is on: the whole action is refused, so a tap inside the wait never leaves a half-done state"): some
	/// controls did their work first and were refused only at the pop, which left the work done and the page still up -
	/// Unsave on a My STAK stock page (the stock unsaved, the pill up), the save sheets' exits on the stock page (View
	/// in My STAK, Keep exploring) and the story page (View in My STAK), Edit profile's Save, the retake's end. Each
	/// such page is handed this test as `mayPop` (pageView) and asks it BEFORE the work; goBack asks it for every
	/// on-screen Back, so a page's test and the shell's stay one rule. A refused tap leaves no trace: nothing written,
	/// no pill, no announcement. Nothing can stay dead on it: popPlaying is cleared first in its pop's completion, which
	/// always runs once, and by every push (pop, push), and the entry test waits for nothing - it reads the stack as it
	/// stands. Not covered, as before: two taps handed over in ONE turn both pass (the first removal lands a run-loop
	/// turn later, where pop's own test takes one page). Android's twin is StakRoot.mayPop (navigation/StakNavHost.kt),
	/// handed to its screens under the same name.
	private func mayPop(_ entry: PushedEntry) -> Bool {
		!popPlaying && pushed.last?.id == entry.id
	}

	/// The page can host the article's video player or its YouTube embed (News/NewsDetailView.swift): the story and a
	/// price-move alert's live story. Their dissolves stay ungrouped (OneLayerFade) until a device shows grouped fades
	/// over a playing video are clean (motion audit I-05's caution).
	private func hostsPlayer(_ page: PushedPage) -> Bool {
		switch page {
		case .newsDetail, .liveStory:
			return true
		case .stockDetail, .collection, .profile, .editProfile, .notifications, .settings, .tasteRisk, .quiz, .checkEmail,
			.setPassword, .simPortfolio, .simPick, .leaderboard:
			return false
		}
	}

	/// Re-tapping the open tab (owner ruling 2026-11-21, "All of them": item 16; M8 of finish brief 5): its page
	/// scrolls back to the top. Discover keeps its authored re-tap (1:2330: a finished deck restarts). The keys are
	/// the pages' own TabPageScroll places (HomeView, NewsView, MyStakView, SimulateView). Mirrors android MainShell's
	/// re-tap (navigation/StakNavHost.kt; TabTap in ui/components/MainTabBar.kt).
	private func reselect(_ tapped: MainTab) {
		switch tapped {
		case .home: TabReselect.shared.scrollToTop("home")
		case .news: TabReselect.shared.scrollToTop("news")
		case .discover: discoverResetKey += 1
		case .myStak: TabReselect.shared.scrollToTop("mystak")
		case .simulate: TabReselect.shared.scrollToTop("simulate")
		}
	}

	/// Home's first run ends (the pill or any tab hop): the user is a returning user from here on.
	private func endFirstRun() {
		homeFirstRun = false
		Session.shared.completeFirstRun()
	}

	/// SWAP taps stay instant; an authored PUSH LEFT edge that lands on a
	/// tab passes .forwardPush and, since the owner's motion ruling (2026-11-21,
	/// M1), the target tab page slides in from the trailing edge over the
	/// leaving one, which moves 30% toward the leading edge. `also` runs in
	/// the same transaction (e.g. dismissing a hoisted ticket with it).
	/// An animated switch commits its style one run-loop turn ahead, as pop
	/// does, so the leaving tab page has rendered it and leaves by its edge
	/// (I-01: SwiftUI takes a removed view's transition from its last render).
	private func switchTab(_ target: MainTab, _ style: NavStyle = .instant, also: @escaping () -> Void = {}) {
		tabStyle = style
		if style == .instant {
			tab = target
			also()
			return
		}
		// The leaving tab page keeps 0; the arriving one draws over it (0.5), still under any pushed page (1 and up).
		shellZ = 0
		DispatchQueue.main.async {
			withAnimation(style.timing(reduce: reduceMotion)) {
				shellZ = 0.5
				tab = target
				also()
			}
		}
	}

	/// The forward push (owner ruling 2026-11-21, "All of them": item 13; M1 of finish brief 5): the page slides in
	/// from the trailing edge while the one beneath moves 30% toward the leading edge, on M1's spring - for every
	/// pushed page, the detail pages that cut in Instant included (pushInstant is gone). `also` runs inside the same
	/// animation. `allowRepeat`: the article pager can legally push the very story it was opened for - a swiped-to
	/// page's READ NEXT lists it. `settled` runs once the push has played out (M3, 2026-11-21: the Simulate ticket that
	/// rides out on its page under the arriving Portfolio, 85:895, goes then, unseen). Declared last with a default.
	private func push(_ page: PushedPage, allowRepeat: Bool = false, also: () -> Void = {}, settled: @escaping () -> Void = {}) {
		// Double-tap during the slide would stack the same page
		// twice (audit 2026-08-25).
		guard allowRepeat || pushed.last?.page.id != page.id else { return }
		// A push ends a playing pop's wait (R1, lead 2026-12-12; finish brief 5f): no earlier pop holds the page it brings.
		popWait = nil
		// K1 (finish brief 5k): the push is a move - no page takes a touch until it has played out (its completion).
		movesPlaying.count += 1
		navStyle = .forwardPush
		parkedShift = NavStyle.houseBack.parkedShift(pageWidth, reduce: reduceMotion)
		shellZ = 0
		let entry = PushedEntry(page: page)
		withAnimation(NavStyle.forwardPush.timing(reduce: reduceMotion), completionCriteria: .logicallyComplete) {
			if backDrag.x != 0 { backDrag.x = 0 }
			pushed.append(entry)
			also()
		} completion: {
			movesPlaying.count -= 1
			// The push has played out (Z7 / Z11): a story page builds its hero's player from here on.
			markArrived(entry)
			settled()
		}
	}

	/// A story page's own enter has played out - the push that brought it in, or the Back that revealed it (rulings Z7
	/// and Z11, lead 2026-11-22; the twin of android's R11, whose page waits for both the same way): its entry is
	/// marked, and the page - if it is still on the stack - builds its hero's player while it is the top one
	/// (pageView). Only a story page reads the mark, so no other move runs the shell's body again as it ends, and the
	/// mark goes with its entry when the page pops. Unanimated: nothing on screen changes with it.
	private func markArrived(_ entry: PushedEntry) {
		guard case .newsDetail = entry.page, let at = pushed.firstIndex(where: { $0.id == entry.id }) else { return }
		SheetMotion.still { pushed[at].arrived = true }
	}

	/// A story page that a pop is about to reveal (Z7 / Z11): its mark is taken back while the page that leaves still
	/// covers it, so its hero waits for the pop to play out as it waited for its own push; markArrived sets it again
	/// when the pop ends. A Play tap meanwhile builds the player at once (HeroImage).
	private func holdArrival(_ entry: PushedEntry) {
		guard case .newsDetail = entry.page, let at = pushed.firstIndex(where: { $0.id == entry.id }) else { return }
		pushed[at].arrived = false
	}

	/// Every pop chooses its authored style. The style flag, the parking
	/// side and any tab retarget are committed one frame ahead - hidden
	/// under the opaque top page - so the outgoing page leaves on the
	/// style's exit edge while the revealed content enters from the
	/// opposite one. `all` clears the whole chain: pages sandwiched between
	/// the top and the shell go silently in that hidden frame, and only the
	/// top plays the pop transition. A forward pop (every one in the tree
	/// clears to a tab: `all` and `landing`) brings the shell in from the
	/// trailing edge over the leaving page, which moves 30% toward the
	/// leading edge (M1).
	/// F-I2 (lead, 2026-11-22; finish brief 5f): a pop is for the page on top when it is asked for, and where the
	/// removal lands - a run-loop turn later - it takes that page only, asked by its ENTRY's id (READ NEXT can stack
	/// equal pages). Two Backs handed over in one turn both pass the test at the tap (goBack), and the second removal
	/// took the page beneath; the same for two taps on the sell receipt's View portfolio with Portfolio beneath
	/// (dissolveToPortfolio's pop branch) and for any other pop asked for twice in one turn.
	/// R1 (lead, 2026-12-12; finish brief 5f): from where a removal lands until the pop has played out (its
	/// completion), popPlaying holds the on-screen pops of the page it uncovered (goBack, pageView). A refused landing
	/// never sets it, and the completion always runs once, so the wait cannot outlive the pop; an instant pop - the
	/// swipe's, a link's, the stock page's tab bar - has nothing to play out and leaves it alone.
	/// 5J-R3 and K1 (lead, 2026-12-16; finish brief 5k): the landing that takes a page sets the wait to a token of its
	/// own, and its completion clears the wait only if it still holds that token - a push since then has ended it, or a
	/// later pop's landing holds its own. And the landing counts as a move until that completion (movesPlaying): no
	/// page takes a touch meanwhile (MoveShield).
	private func pop(_ style: NavStyle = .houseBack, all: Bool = false, landing: MainTab? = nil) {
		// The page this pop is for (F-I2): the top entry now, kept by its id for the landing below. No page, no pop.
		guard let leaving = pushed.last?.id else { return }
		if let landing {
			tabStyle = .instant
			tab = landing
		}
		if style == .instant {
			if all { pushed.removeAll() } else { pushed.removeLast() }
			if backDrag.x != 0 { backDrag.x = 0 }
			return
		}
		if all, pushed.count > 1 { pushed.removeFirst(pushed.count - 1) }
		navStyle = style
		parkedShift = style.parkedShift(pageWidth, reduce: reduceMotion)
		// Under Reduce Motion a forward pop is the 200 ms crossfade too (I-09; android's exitBeneath / enter fade): the
		// shell waits beneath, in place, while the leaving page fades off it - on top it would have cut in at once.
		shellZ = style == .forwardPush && !reduceMotion ? 2 : 0
		// Z7 / Z11 (lead, 2026-11-22; android's R11 waits for "the Back that reveals it" as for the push): a story this
		// pop reveals builds its hero's player once the pop has played out, not in the pop's first frame. An instant pop
		// (above) has no move to wait for: the interactive back has played out by then, and a tab landing shows no story.
		let revealed: PushedEntry? = pushed.count > 1 ? pushed[pushed.count - 2] : nil
		if let revealed { holdArrival(revealed) }
		DispatchQueue.main.async {
			// F-I2: only while that page is still the top one. An earlier landing of the same turn has taken it by then,
			// or something else is on top: nothing more goes. The story this pop would have uncovered gets its mark back
			// below either way.
			let takes: Bool = pushed.last?.id == leaving
			// R1: the page this removal uncovers waits until the pop has played out - under this pop's own token (5J-R3).
			// K1: and no page takes a touch while it plays.
			let token: UUID = UUID()
			if takes {
				popWait = token
				movesPlaying.count += 1
			}
			withAnimation(style.timing(reduce: reduceMotion), completionCriteria: .logicallyComplete) {
				if takes { pushed.removeLast() }
			} completion: {
				if takes {
					// Its own wait only (5J-R3): a push since the landing has ended it, or a later pop's landing holds another.
					if popWait == token { popWait = nil }
					movesPlaying.count -= 1
				}
				if let revealed { markArrived(revealed) }
			}
		}
	}

	/// Pick detail's Backs always land on Portfolio (1:4631), so that
	/// Portfolio's own Back still returns to Simulate home: with Portfolio
	/// directly below, a pop; else Portfolio goes beneath the pick first,
	/// hidden under it, and the pick leaves with the house back as every Back
	/// does since M1 (it used to be swapped for Portfolio in place, Instant).
	/// `swiped`: the interactive back has already carried the pick off (M2).
	private func backToPortfolio(swiped: Bool) {
		guard !pushed.isEmpty else { return }
		putPortfolioBeneath()
		pop(swiped ? NavStyle.instant : NavStyle.houseBack)
	}

	/// Portfolio directly beneath the top page, where Pick detail's Back lands (1:4631): there already, or put there
	/// now, unanimated and hidden under the page.
	private func putPortfolioBeneath() {
		guard !pushed.isEmpty else { return }
		if case .simPortfolio? = pushed.dropLast().last?.page { return }
		pushed.insert(PushedEntry(page: .simPortfolio), at: pushed.count - 1)
	}

	/// The interactive back's start (M2): the page beneath waits where the house back reveals it from, and for Pick
	/// detail its Portfolio goes beneath first (the Back lands there), so the pull uncovers the page it will land on.
	private func beginDragBack() {
		guard let top = pushed.last else { return }
		navStyle = .houseBack
		parkedShift = NavStyle.houseBack.parkedShift(pageWidth, reduce: reduceMotion)
		shellZ = 0
		if case .simPick = top.page { putPortfolioBeneath() }
	}

	/// The top page follows the finger 1:1, from its resting place to one page width (M2).
	private func moveDragBack(_ x: CGFloat) {
		backDrag.x = min(max(0, x), pageWidth)
	}

	/// The finger lifts (M2): past half the page, or flicked to the right faster than 500 pt/s, the page carries on off
	/// the trailing edge at the finger's speed on M1's spring, the page beneath coming back in step, and the page's own
	/// Back then pops it with nothing left to move; otherwise both return on the same spring. A pull the system
	/// cancels returns too. The speed carried over is at most the spring's own rate (StakSpring.omega), the most a
	/// critically damped spring takes without passing its target: SwiftUI gives both pages the same share of their
	/// distance per second, so a faster flick let go near the end sent the page beneath past its resting place and
	/// back - a bounce M1 does not have (review of round 5, 2026-11-22; the sheets, the deck and Home's cards cap their
	/// return the same way, StakSpring.returnVelocity).
	private func endDragBack(_ x: CGFloat, _ speed: CGFloat) {
		let width: CGFloat = max(1, pageWidth)
		let pulled: CGFloat = min(max(0, x), width)
		guard pulled / width > 0.5 || speed > 500, let top = pushed.last, let back = backAction(top.page) else {
			// K1 (owner, 2026-12-16: "including a cancelled back swipe"; finish brief 5k): the return is a move - no page
			// takes a touch until the page is back in place (the completion; at once when it had not moved).
			movesPlaying.count += 1
			withAnimation(FlowAnim.spring(), completionCriteria: .logicallyComplete) {
				backDrag.x = 0
			} completion: {
				movesPlaying.count -= 1
			}
			return
		}
		let leaving: UUID = top.id
		// The spring takes the finger's speed as a fraction of the distance still to go, per second - capped at the
		// spring's own rate, so neither page passes its place.
		let share: Double = Double(max(0, speed) / max(1, width - pulled))
		let carry: Double = min(share, StakSpring.omega)
		backLeaving = true
		// K1 (finish brief 5k): the release is a move too - no page takes a touch until the page has gone and its Back
		// has run (below, in the same change).
		movesPlaying.count += 1
		withAnimation(FlowAnim.spring(initialVelocity: carry), completionCriteria: .removed) {
			backDrag.x = width
		} completion: {
			var still = Transaction()
			still.disablesAnimations = true
			withTransaction(still) {
				backLeaving = false
				movesPlaying.count -= 1
				// The page the pull carried off is still on top: its Back, instant now. Anything else (a link that
				// pushed a page meanwhile) keeps the stack and puts the pull back.
				guard pushed.last?.id == leaving else {
					backDrag.x = 0
					return
				}
				back(true)
			}
		}
	}

	/// Sell success "View portfolio" (73:855): dissolve-pop to the
	/// Portfolio below, or cross-fade the pick into Portfolio when the
	/// pick was opened straight from Simulate home - 300 ease-out.
	/// Only while a pick page is on top (lead, 2026-11-22; finish brief 5e, I3 - A5 c's twin: the sell receipt's View
	/// portfolio cannot run its edge twice). The receipt rides out with its page, so a second tap on View portfolio - or
	/// on the receipt's scrim, or a pull, which run it too (SellFlowHost) - during the 300 ms found Portfolio on top and
	/// replaced it with a new copy of itself, dissolving a second time. The swap asks again when it lands, a run-loop
	/// turn after the tap (review of step 5e, 2026-11-22; RootFlowView.push checks twice the same way).
	/// F-I2 (lead, 2026-11-22; finish brief 5f): its one caller, the pick page's receipt (pageView), asks first whether
	/// that pick page is still the top entry, by its id; and the pop branch's removal asks again by the same id where
	/// it lands (pop), so two taps handed over in one turn no longer take the Portfolio beneath as well.
	/// G4 b (lead, 2026-12-15; finish brief 5g): the receipt asks from two places now - its taps (View portfolio, the
	/// scrim), which also wait for a playing pop, and a pull let go past the line, which asks the entry alone (pageView).
	private func dissolveToPortfolio() {
		guard case .simPick? = pushed.last?.page else { return }
		if case .simPortfolio? = pushed.dropLast().last?.page {
			pop(.dissolve)
		} else {
			navStyle = .dissolve
			parkedShift = 0
			DispatchQueue.main.async {
				// Still a pick page on top: two taps handed over in one turn both pass the guard above, and the
				// second swap would put a second Portfolio in place of the first. No page on top fails it too.
				let swaps: Bool
				if case .simPick? = pushed.last?.page { swaps = true } else { swaps = false }
				// K1 (finish brief 5k): the swap is a move - no page takes a touch until its cross-fade has played out.
				if swaps { movesPlaying.count += 1 }
				withAnimation(NavStyle.dissolve.timing(reduce: reduceMotion), completionCriteria: .logicallyComplete) {
					if swaps {
						pushed[pushed.count - 1] = PushedEntry(page: .simPortfolio)
					}
				} completion: {
					if swaps { movesPlaying.count -= 1 }
				}
			}
		}
	}
}

/// 11 · States - Stock detail · Loading (Chinedu_Mobile 1:6360, 2026-10-07): the content frame
/// under the page's real top bar (56 below the status bar) on the first stock open this process.
private struct StockDetailWarmup<Content: View>: View {
	@ViewBuilder let content: () -> Content

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		ZStack(alignment: .top) {
			content()
			WarmupOverlay(Warmup.stock) { StockDetailLoadingSkeleton() }
				.padding(.top, 56 * u)
		}
	}
}

/// Owner pick C (2026-11-16): on a wide window the deck's front-card stock page sits beside the deck and follows it -
/// each swipe brings the next card's page; at the end of the run the pane is empty. Its Back closes the page until the
/// next swipe. Stock Detail as built from Learn more: no second tab bar (the deck's column keeps the shell's), and Keep
/// exploring only closes its sheet. Mirrors android DiscoverStockPane (navigation/StakNavHost.kt).
private struct DiscoverStockPane: View {
	let onViewInMyStak: () -> Void
	let onPracticeBuyToSimulate: () -> Void
	let onOpenArticle: (String) -> Void
	/// Followed: each swipe moves the front card. Private wrapped state - not a memberwise argument.
	@ObservedObject private var deck = DeckSession.shared
	/// Followed: an earlier run's save takes a card off the deck. Private wrapped state - not a memberwise argument.
	@ObservedObject private var holdings = MyStakHoldings.shared
	/// The run position whose page the user closed with Back; nil = none. Private wrapped state - not a memberwise argument.
	@State private var closedAt: Int? = nil

	var body: some View {
		if let symbol = deck.frontSymbol(holdings: holdings), closedAt != deck.seen {
			StockDetailWarmup { StockDetailView(
				onBack: { closedAt = deck.seen },
				symbol: symbol,
				onViewInMyStak: onViewInMyStak,
				onPracticeBuyToSimulate: onPracticeBuyToSimulate,
				onOpenArticle: onOpenArticle
			) }
			// VoiceOver's escape closes the page as its Back does - never under its save sheet or buy ticket (owner's
			// pick, idea 4, 2026-11-15; review 2026-11-16). Before .id, so each card's page starts clear.
			.modifier(PaneEscape(onEscape: { closedAt = deck.seen }))
			.id(deck.seen)
		} else {
			Color.clear
		}
	}
}

/// VoiceOver's escape on a wide window's pane (owner pick C, 2026-11-16): the pane's own Back, held while the pane's
/// page has a modal up - its save sheet, buy ticket or fullscreen video, as the page reports it through
/// edgeSwipeBlocked(_:) - the way a pushed page's escape waits (owner's pick, idea 4, 2026-11-15; review 2026-11-16).
/// It reads the report here, below the tab shell's reset of the key. Android's pane Back meets the article's and the
/// stock page's save sheets first (their own BackHandlers in NewsDetailScreen.kt and StockDetailScreen.kt).
private struct PaneEscape: ViewModifier {
	let onEscape: () -> Void
	/// The pane's page has a modal up. Private wrapped state - not a memberwise argument.
	@State private var modalUp = false

	func body(content: Content) -> some View {
		content
			.onPreferenceChange(EdgeSwipeBlockedKey.self) { up in
				modalUp = up
			}
			.accessibilityAction(.escape) {
				if !modalUp { onEscape() }
			}
	}
}

/// A modal is up on a pushed page - its buy or sell ticket, its save sheet, fullscreen video (owner's pick,
/// idea 4, 2026-11-15; picks spec): the shell's edge swipe and VoiceOver's escape stay off until it goes, as
/// the page's Back sits under its scrim. Each host reports its own through `edgeSwipeBlocked(_:)`; MainTabsView
/// keeps the top page's report only.
struct EdgeSwipeBlockedKey: PreferenceKey {
	static let defaultValue: Bool = false
	static func reduce(value: inout Bool, nextValue: () -> Bool) { value = value || nextValue() }
}

extension View {
	/// Reports a modal up on this pushed page (idea 4) - added to what the page's own parts report, never
	/// clearing it.
	func edgeSwipeBlocked(_ up: Bool) -> some View {
		transformPreference(EdgeSwipeBlockedKey.self) { blocked in
			if up { blocked = true }
		}
	}
}

/// A pop of the shell is playing (R1, MainTabsView's popPlaying), handed to the page that pop has just uncovered (J1,
/// owner 2026-12-16: "Fix the log-out bug in both apps"; finish brief 5j): the Profile hub asks it before each of its
/// controls that acts at once inside the page - Terms of service, Privacy policy, Delete account's confirmation, Delete
/// my account - as the shell's own closures ask it for Log out and for every control that pops. False by default, which
/// is what every view the shell does not hand it to reads.
private struct PopPlayingKey: EnvironmentKey {
	static let defaultValue: Bool = false
}

extension EnvironmentValues {
	/// A pop of the shell is playing (PopPlayingKey). A view reads it as
	/// `@Environment(\.popPlaying) private var popPlaying`; MainTabsView alone sets it, on the Profile hub.
	var popPlaying: Bool {
		get { self[PopPlayingKey.self] }
		set { self[PopPlayingKey.self] = newValue }
	}
}

/// The interactive back's gesture (owner ruling 2026-11-21, "All of them": item 12, M2 of finish brief 5; item 11,
/// M12 / I-08). It replaces round two's option A strip (idea 4, 2026-11-15), a 20 pt SwiftUI overlay that took every
/// touch starting in it and ran the Back once the drag passed 60 pt, with the page never following the finger. Now a
/// UIKit pan on the window's root view claims only a pull that starts within 24 pt of the page column's leading edge
/// and goes to the right more than up or down: a vertical scroll that starts at the edge, the story pager and the back
/// circle get their touches as before, and a scroll view under the edge waits only until such a pull is ruled out.
/// MainTabsView moves the pages with the pull and decides on release. The view itself lies over the page column only
/// to say where its leading edge is: it takes no touches. Bridged with UIViewRepresentable, as iOS 17 allows
/// (UIGestureRecognizerRepresentable needs iOS 18). Points, not artboard units, as the iPhone's own edge gesture
/// measures them. Android: predictive back (AndroidManifest.xml, navigation/StakNavHost.kt).
private struct EdgePanBack: UIViewRepresentable {
	/// A page the shell runs a Back for is on top and nothing covers it (MainTabsView.edgeBackOn).
	let enabled: Bool
	let onBegan: () -> Void
	/// How far the finger has pulled to the right, in points.
	let onChanged: (CGFloat) -> Void
	/// The pull and the finger's speed to the right (points per second) as it lifts; 0 and 0 when the system cancels.
	let onEnded: (CGFloat, CGFloat) -> Void

	func makeCoordinator() -> Coordinator { Coordinator() }

	func makeUIView(context: Context) -> EdgePanView {
		let view = EdgePanView()
		view.coordinator = context.coordinator
		return view
	}

	func updateUIView(_ uiView: EdgePanView, context: Context) {
		let coordinator: Coordinator = context.coordinator
		coordinator.onBegan = onBegan
		coordinator.onChanged = onChanged
		coordinator.onEnded = onEnded
		coordinator.enabled = enabled
		uiView.pan?.isEnabled = enabled
	}

	static func dismantleUIView(_ uiView: EdgePanView, coordinator: Coordinator) {
		coordinator.enabled = false
		uiView.detach()
	}

	/// Reports the pull to MainTabsView and decides when the pan may start.
	final class Coordinator: NSObject, UIGestureRecognizerDelegate {
		var enabled = false
		var onBegan: () -> Void = {}
		var onChanged: (CGFloat) -> Void = { _ in }
		var onEnded: (CGFloat, CGFloat) -> Void = { _, _ in }

		/// A pull that goes to the right, more sideways than up or down (item 11, I-08).
		func gestureRecognizerShouldBegin(_ gestureRecognizer: UIGestureRecognizer) -> Bool {
			guard enabled, let pan = gestureRecognizer as? UIPanGestureRecognizer else { return false }
			let pull: CGPoint = pan.translation(in: pan.view)
			return pull.x > 0 && abs(pull.x) > abs(pull.y)
		}

		/// A scroll view under the edge - the story pager, a carousel, a page's own scroll - waits until this pull is
		/// ruled out, so a sideways pull from the edge goes back instead of paging. Away from the edge the pan has
		/// already failed when the touch lands (EdgePanRecognizer), so nothing waits there.
		func gestureRecognizer(_ gestureRecognizer: UIGestureRecognizer, shouldBeRequiredToFailBy otherGestureRecognizer: UIGestureRecognizer) -> Bool {
			otherGestureRecognizer.view is UIScrollView
		}

		@objc func pulled(_ pan: UIPanGestureRecognizer) {
			let x: CGFloat = pan.translation(in: pan.view).x
			switch pan.state {
			case .began:
				onBegan()
				onChanged(x)
			case .changed:
				onChanged(x)
			case .ended:
				onEnded(x, pan.velocity(in: pan.view).x)
			case .cancelled:
				onEnded(0, 0)
			default:
				break
			}
		}
	}

	/// The pan: it gives up the moment a touch lands anywhere but the 24 pt beside the column's leading edge (M2), so
	/// no scroll view is held up by it away from the edge.
	final class EdgePanRecognizer: UIPanGestureRecognizer {
		/// The view over the page column: its leading edge is where a pull must start.
		weak var edge: UIView?

		override func touchesBegan(_ touches: Set<UITouch>, with event: UIEvent) {
			super.touchesBegan(touches, with: event)
			guard state == .possible else { return }
			guard let edge, let touch = touches.first else {
				state = .failed
				return
			}
			let x: CGFloat = touch.location(in: edge).x
			if x < 0 || x >= 24 { state = .failed }
		}
	}

	/// Lies over the page column and takes no touches. The pan goes on the window's root view, the app's own view
	/// tree, so a sheet, a picker or the fullscreen video that the system presents over it never starts one.
	final class EdgePanView: UIView {
		weak var coordinator: EdgePanBack.Coordinator?
		private(set) var pan: EdgePanRecognizer?

		override func hitTest(_ point: CGPoint, with event: UIEvent?) -> UIView? { nil }

		override func didMoveToWindow() {
			super.didMoveToWindow()
			detach()
			guard window != nil, let coordinator, let root = rootView() else { return }
			let recognizer = EdgePanRecognizer(target: coordinator, action: #selector(EdgePanBack.Coordinator.pulled(_:)))
			recognizer.edge = self
			recognizer.delegate = coordinator
			recognizer.maximumNumberOfTouches = 1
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

/// Undo after Unsave (owner's pick, idea 5, 2026-11-15; picks spec, as pictured): the deck's "Removed from My
/// STAK" pill with an Undo of its own - centred (the deck's own toast sits at x 111), at the status bar + 78 like
/// the deck's - 39 tall, r18, 16 side pads, the chip colour rgb(36,43,61) at 92%, the outline bookmark 17
/// (IcSaveBookmark, the deck chip's), 9, "Removed from My STAK" Geist Medium 12 white, 16, "Undo" Geist SemiBold
/// 12 teal #69B3CA. Undo's hit box is at least 44 pt each way: padding the layout takes back, so no glyph moves.
/// It fades in over 150 ms and out over 200 ms (M7, UndoPillFade); no other motion is authored. Mirrors android
/// SaveUndoPill (ui/SaveUndo.kt), which
/// StakRoot draws over its NavHost (navigation/StakNavHost.kt), not in MainShell: there every pushed page covers
/// the shell, while here the shell's ZStack sits above its pushed pages.
private struct UndoPill: View {
	let onUndo: () -> Void

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		VStack(spacing: 0) {
			HStack(spacing: 16 * u) {
				HStack(spacing: 9 * u) {
					Image("IcSaveBookmark")
						.resizable()
						.frame(width: 17 * u, height: 17 * u)
						.accessibilityHidden(true)
					Text("Removed from My STAK")
						.font(StakFont.geist(12 * u, .medium))
						.foregroundStyle(Color.white)
				}
				Button(action: onUndo) {
					Text("Undo")
						.font(StakFont.geist(12 * u, .semiBold))
						.foregroundStyle(Disc.teal)
						// The 44 pt target (points, the platform's minimum): the label's hit box grows here...
						.padding(.horizontal, 9)
						.padding(.vertical, 15)
						.contentShape(Rectangle())
				}
				.buttonStyle(.pressDim)
				// ...and the layout takes the growth back, so "Undo" sits 16 from its text and 16 from the edge.
				.padding(.horizontal, -9)
				.padding(.vertical, -15)
			}
			.padding(.horizontal, 16 * u)
			.frame(height: 39 * u)
			.background(Disc.chipBg.opacity(0.92), in: RoundedRectangle(cornerRadius: 18 * u))
			.padding(.top, 78 * u)
			Spacer(minLength: 0)
		}
		.frame(maxWidth: .infinity)
	}
}
