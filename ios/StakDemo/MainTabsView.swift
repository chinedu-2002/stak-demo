import SwiftUI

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

/// The prototype's transition vocabulary for shell navigation: forwardPush
/// = the authored "PUSH LEFT 300 ease-out" (FlowAnim.pushRight — in from
/// the leading edge, out to the trailing); houseBack = the authored "PUSH
/// RIGHT 300 ease-out" (FlowAnim.pushLeft — in from the trailing edge, out
/// to the leading); dissolve = the authored 300ms cross-fade; instant = no
/// animation at all.
private enum NavStyle {
	case houseBack
	case forwardPush
	case dissolve
	case instant

	var transition: AnyTransition {
		switch self {
		case .houseBack: FlowAnim.pushLeft.transition
		case .forwardPush: FlowAnim.pushRight.transition
		case .dissolve: .opacity
		case .instant: .identity
		}
	}

	/// Pushes ride the house 300 ease-out; the shell's dissolves are the
	/// authored 300 (not the auth flow's 350).
	var animation: Animation {
		switch self {
		case .dissolve: .easeOut(duration: 0.3)
		default: FlowAnim.pushRight.animation
		}
	}

	/// While a page covers it, the content below parks one screen toward
	/// the edge it must re-enter from when this style pops: the trailing
	/// side for the house back push, the leading side for a forward push,
	/// in place for dissolves and instant cuts.
	func parkedShift(_ width: CGFloat) -> CGFloat {
		switch self {
		case .houseBack: width
		case .forwardPush: -width
		case .dissolve, .instant: 0
		}
	}
}

/// The bottom-tab shell — mirrors android/ MainShell (StakNavHost.kt).
/// The bar hides while Home is in its first-run state (the scrim + pill
/// own the bottom). Tab switches are the prototype's "Swap overlay ·
/// Instant" unless an authored PUSH LEFT edge lands on a tab — then the
/// whole tab page, bar and hoisted ticket included, plays the forward
/// push. Pushed pages keep the house Push Right entry; every pop picks
/// its authored style (house back, forward push, dissolve or instant),
/// and cross-tab edges retarget `tab` before the pop reveals the shell.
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
	}
	/// Hoisted Discover buy ticket — the sheet's scrim covers the tab bar
	/// (frame 1:1970), so the shell owns it, mirroring Android MainShell.
	/// Codex audit (2026-09-04): carries the FRONT card's spec.
	@State private var discoverBuy: BuySpec? = nil
	/// 1:4232 / 85:895: the Simulate ticket also covers the tab bar. It
	/// carries the tapped row's spec (PLTR or COST) the way discoverBuy does.
	@State private var simulateBuy: BuySpec? = nil
	/// 1:2330: Discover tab re-tap -> the deck restarts (from its end state).
	@State private var discoverResetKey = 0

	/// One-shot style flags: how the next tab swap / pushed-stack change
	/// moves. Committed immediately before the mutation they steer.
	@State private var tabStyle = NavStyle.instant
	@State private var navStyle = NavStyle.forwardPush
	/// Where covered content parks — see NavStyle.parkedShift. Set before every push and pop (pageWidth); the start
	/// value is never shown (owner pick C, 2026-11-16: nothing reads the screen).
	@State private var parkedShift: CGFloat = 0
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

	var body: some View {
		ZStack {
			tabShell
				// While a page covers it the shell waits one screen toward
				// the active pop style's entry side, so a house back pop
				// reveals it sliding in from the trailing edge exactly like
				// the authored PUSH RIGHT (a forward-push pop from leading).
				.offset(x: pushed.isEmpty ? 0 : parkedShift)
				// Owner pick C (2026-11-16): a covered shell takes no touches - on a wide window its parked copy sits
				// in the navy beside the frame, where a tap would reach it; on an iPhone it is off screen or under the
				// page anyway.
				.allowsHitTesting(pushed.isEmpty)
				// Only a pushed page's modal holds the swipe back (idea 4): on a wide window a pane's sheet, ticket or
				// fullscreen video belongs to the pane, never to a page pushed over the pair (owner pick C, 2026-11-16).
				.transformPreference(EdgeSwipeBlockedKey.self) { blocked in blocked = false }
				.id(tab)
				.transition(tabStyle.transition)

			ForEach(pushed) { entry in
				// Swipe back answers for the top page only (owner's pick, idea 4, 2026-11-15).
				let isTop = entry.id == pushed.last?.id
				// isTop: a READ NEXT push covers the previous article without
				// unmounting it (the parked page carries the pop transitions),
				// so the covered page is told explicitly - it releases its hero
				// player instead of playing on under the new article.
				pageView(entry.page, isTop: entry.id == pushed.last?.id)
					// Owner pick C (2026-11-16): on a wide window a pushed page is one phone column, centred, navy beside
					// it, covering the shell's panes; in a one-column frame these frames are the page's own (no change).
					.frame(width: fit.wide ? fit.columnWidth : nil)
					.clipShape(VerticalBleed())
					.frame(maxWidth: .infinity, maxHeight: .infinity)
					.background(StakColors.bg.ignoresSafeArea())
					// A covered page takes no touches (its parked copy can sit beside the frame on a wide window).
					.allowsHitTesting(isTop)
					// Only the top page's modal holds the swipe back: a covered page reports none (idea 4).
					.transformPreference(EdgeSwipeBlockedKey.self) { blocked in
						if !isTop { blocked = false }
					}
					// VoiceOver's escape (the two-finger Z) runs the page's own Back, as the edge swipe does: the top
					// page only, never under a modal (owner's pick, idea 4, 2026-11-15; picks spec).
					.accessibilityAction(.escape) {
						if isTop, !pageModalUp, discoverBuy == nil, simulateBuy == nil { goBack(entry.page) }
					}
					.offset(x: entry.id == pushed.last?.id ? 0 : parkedShift)
					.id(entry.id)
					.transition(navStyle.transition)
			}

			// Swipe back on iPhone (owner's pick, idea 4, option A, 2026-11-15; picks spec): a drag from the
			// leading edge of the top pushed page runs exactly that page's own Back (backAction). Off while a
			// modal is up on the page or a hoisted ticket is up; a page the shell runs no Back for gets none.
			// Keyed by the entry, so each page's strip starts fresh. Android: no change - its system Back already
			// runs the authored pop.
			if let top = pushed.last, !pageModalUp, discoverBuy == nil, simulateBuy == nil, let back = backAction(top.page) {
				EdgeSwipeBack(onBack: back)
					// Its strip runs along the page column's leading edge (owner pick C, 2026-11-16).
					.frame(width: fit.wide ? fit.columnWidth : nil)
					.frame(maxWidth: .infinity)
					.id(top.id)
			}

			// Undo after Unsave (owner's pick, idea 5, 2026-11-15): above every page, so it shows where the user
			// lands - the collection under a stock page's Unsave, or the page itself. Keyed by the Unsave, so a
			// new one replaces it.
			// Hidden while the account lock is up, as android hides it under LOCK (the 4 s timer keeps running).
			if let undo = saveUndo.pending, !locked {
				UndoPill(onUndo: { SaveUndo.shared.undo() })
					.id(undo.id)
			}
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
		// wipe - Session.deleteAccount, then 01 Welcome, as ProfileView's own success goes - instead of logging out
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
			// The first launch after sign-in asks the phone once per account while notifications are on
			// (owner, 2026-11-15; round 2 spec stage 3).
			SystemNotifier.askOnFirstLaunch()
			// The shell is up after a launch, the lock or a sign-in: a price-move check that adds inbox rows only
			// (round 2 spec stage 4).
			PriceMoves.checkInForeground()
			// ...and a live account's standing (finish brief 2, I3): League reads it again on each return to the
			// foreground, which a cold launch is not - the app showed the last kept figures until Simulate opened.
			// Android's ON_START reads it at a cold start too (StakRoot). Nothing runs for the persona or a local account.
			League.shared.refreshMe()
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
	/// already has: a story and a stock page enter Instant over whatever is open (1:1228 / 1:1785), and a
	/// tab is the Instant swap with the pushed pages cleared.
	private func openPendingLink() {
		guard let link = links.pendingLink else { return }
		links.pendingLink = nil
		switch link {
		case .news(let id):
			// A story the News pages render opens its article, and a price-move alert's id its live story (round 2
			// spec stage 4); any other id lands on the News tab, never the Apple fallback that article(_:) serves.
			if NewsArticleFeed.pageOrder.contains(id) {
				pushInstant(.newsDetail(article: id))
			} else if StakNotifications.shared.liveStory(id) != nil {
				pushInstant(.liveStory(id: id))
			} else {
				landOnTab(.news)
			}
		case .discover:
			landOnTab(.discover)
		case .stock(let symbol):
			pushInstant(.stockDetail(fromMyStak: MyStakHoldings.shared.tickers.contains(symbol), symbol: symbol))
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
					// Authored (101:1005): View in My STAK -> My STAK, PUSH LEFT 300; the pane empties.
					onViewInMyStak: { paneStories = []; switchTab(.myStak, .forwardPush) },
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
				onOpenArticle: { id in pushInstant(.newsDetail(article: id)) }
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
							// The board-only sections: a stock opens its detail.
							onOpenStock: { symbol in pushInstant(.stockDetail(fromMyStak: false, symbol: symbol)) },
							onOpenSavedStock: { symbol in pushInstant(.stockDetail(fromMyStak: true, symbol: symbol)) },
							// A pushed page or the lock gate covers Home: its gauge stops breathing until Home is seen
							// again (owner, 2026-11-15; round 2 spec stage 2, follow-up I20), and the deck day is
							// refreshed when it shows again (follow-up I21). Last argument - memberwise order.
							covered: !pushed.isEmpty || locked
						)
					case .news:
						// Authored (1:1228): Story tile -> News detail unsaved, Instant. On a wide window the story opens
						// in the column beside the list instead (owner pick C, 2026-11-16).
						NewsView(onOpenArticle: { id in
							if fit.wide { paneStories = [id] } else { pushInstant(.newsDetail(article: id)) }
						})
					case .discover:
						DiscoverView(
							resetKey: discoverResetKey,
							// Authored (1:1785): Learn more -> Stock Detail folded, Instant.
							onLearnMore: { symbol in pushInstant(.stockDetail(fromMyStak: false, symbol: symbol)) },
							onPracticeBuy: { discoverBuy = $0 },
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
							// Collection, Instant - serving the tapped collection.
							onOpenCollection: { id in pushInstant(.collection(id: id)) },
							onStartSwiping: { switchTab(.discover) }
						)
					case .simulate:
						SimulateView(
							// Authored (1:3898): every listed edge is Instant.
							onOpenPortfolio: { pushInstant(.simPortfolio) },
							// Every pick tile / row opens ITS pick (Codex parity audit, 2026-09-04).
							onOpenPick: { symbol in pushInstant(.simPick(symbol: symbol)) },
							onOpenLeaderboard: { pushInstant(.leaderboard) },
							// Authored (1:3964): All saved staks -> the My STAK tab.
							onOpenMyStak: { switchTab(.myStak) },
							onOpenDiscover: { switchTab(.discover) },
							onPracticeBuy: { simulateBuy = $0 }
						)
					}
				}
				.frame(maxWidth: .infinity, maxHeight: .infinity)
				if !(tab == .home && homeFirstRun) {
					// authored height includes the home-indicator zone, so the
					// shell lets it run to the physical bottom of the screen.
					// One stable bar on every tab (user, 2026-08-23): only the
					// active tab changes.
					MainTabBar(selected: Binding(get: { tab }, set: { switchTab($0) }), onReselect: { if $0 == .discover { discoverResetKey += 1 } })
				}
			}
			.ignoresSafeArea(edges: .bottom)

			// 11 · States - Home · Loading (1:6057) and Deck · Loading (1:6189) cover the page AND the tab
			// bar while the tab warms up on its first open this process (Components/Skeletons.swift).
			if tab == .home { WarmupOverlay(Warmup.home) { HomeLoadingSkeleton() } }
			if tab == .discover { WarmupOverlay(Warmup.deck) { DeckLoadingSkeleton() } }

			// Hoisted tickets — their scrims cover the tab bar, and living
			// inside the tab page they ride any forward-push tab switch out
			// with it.
			if tab == .discover, let spec = discoverBuy {
				DiscoverBuyFlow(
					spec: spec,
					onClose: { discoverBuy = nil },
					// Authored (85:1205): View in My STAK -> Overview, PUSH
					// LEFT 300 — deck + sheet leave together as the tab
					// switches; Keep exploring -> deck, DISSOLVE 300.
					onFilledPrimary: { switchTab(.myStak, .forwardPush) { discoverBuy = nil } },
					onFilledSecondary: { withAnimation(.easeOut(duration: 0.3)) { discoverBuy = nil } },
					// Codex audit (2026-09-04): the receipt's Bought count (1:2330)
					// - the ticket lives here, so the shell reports the fill. Last
					// argument: onFilled is DiscoverBuyFlow's last stored property.
					onFilled: { DeckSession.shared.bought += 1 }
				)
				.transition(.opacity)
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
					// it; Done -> home, DISSOLVE 300.
					onFilledPrimary: { push(.simPortfolio) { simulateBuy = nil } },
					onFilledSecondary: { withAnimation(.easeOut(duration: 0.3)) { simulateBuy = nil } }
				)
				.transition(.opacity)
			}
		}
	}

	@ViewBuilder
	private func pageView(_ page: PushedPage, isTop: Bool) -> some View {
		switch page {
		case .newsDetail(let article):
			// The article's back motion is not authored - it mirrors the
			// instant entry. Every page's Back goes through backAction, which
			// the edge swipe runs too (idea 4).
			NewsDetailView(
				articleId: article,
				onBack: { goBack(page) },
				// Authored (101:1005): View in My STAK -> My STAK Overview,
				// PUSH LEFT 300 - the article chain leaves trailing while the
				// shell, already retargeted to My STAK, enters from leading.
				onViewInMyStak: { pop(.forwardPush, all: true, landing: .myStak) },
				// READ NEXT rows push the next story's article (user, 2026-08-25).
				// allowRepeat: after a swipe the page's READ NEXT can list the
				// story this entry was opened for (pager, 2026-08-31).
				onOpenArticle: { id in pushInstant(.newsDetail(article: id), allowRepeat: true) },
				// Only the top of the pushed stack owns a live hero player.
				isTop: isTop
			)
		case .stockDetail(let fromMyStak, let symbol):
			StockDetailWarmup { StockDetailView(
				// The My STAK entry's authored Back -> Collection is Instant
				// (16:1012); the Discover entry's back is unauthored and
				// keeps its instant pop.
				onBack: { goBack(page) },
				fromMyStak: fromMyStak,
				symbol: symbol,
				// Authored (92:969 / 71:949): success "View in My STAK" ->
				// Overview, PUSH LEFT 300.
				onViewInMyStak: { pop(.forwardPush, all: true, landing: .myStak) },
				// Authored (92:969): "Keep exploring" -> deck, DISSOLVE 300.
				onKeepExploring: { pop(.dissolve, all: true, landing: .discover) },
				// Authored (1:2382): the Discover entry's Practice buy lands
				// on the Simulate tab, Instant.
				onPracticeBuyToSimulate: { pop(.instant, all: true, landing: .simulate) },
				// Authored (1:2579): the open state's tab bar SWAPs - pop the
				// detail instantly and land on the tapped tab.
				onTab: { pop(.instant, all: true, landing: $0) },
				// Owner (2026-11-15, "Tap to see why"): a News signal tile that names a feed story opens
				// that story - the story edge every News surface plays (1:1228, Instant); the article's
				// instant Back returns to this page.
				onOpenArticle: { id in pushInstant(.newsDetail(article: id)) }
			) }
		case .collection(let id):
			CollectionView(
				// Unknown ids serve the authored AI & Tech sample.
				collection: StakCollections.collection(id),
				// Authored (1:3333): Back -> Overview Instant; every stock
				// card -> the saved Stock Detail of ITS ticker, Instant
				// (Codex parity audit, 2026-09-04).
				onBack: { goBack(page) },
				onOpenStock: { ticker in pushInstant(.stockDetail(fromMyStak: true, symbol: ticker)) },
				// Codex audit (2026-09-04): Add stock -> the Discover deck,
				// Instant - swiping the deck is the app's only add path, so
				// the tile hops there like the open state's tab-bar SWAPs.
				onAddStock: { pop(.instant, all: true, landing: .discover) }
			)
		case .profile:
			// 08 · Profile (1:5665): Back = the house back pop; YOUR STAK rows open Taste & risk, the paper
			// portfolio and the leaderboard; ACCOUNT rows open the settings pages; Delete account clears to Create account.
			ProfileView(
				onBack: { goBack(page) },
				onLogOut: onLogOut,
				onOpenSetting: { kind in push(.settings(kind)) },
				onEditProfile: { if pushed.last?.page != .editProfile { push(.editProfile) } },
				onOpenTasteRisk: { push(.tasteRisk) },
				onOpenPortfolio: { push(.simPortfolio) },
				onOpenLeaderboard: { push(.leaderboard) },
				onAccountDeleted: onAccountDeleted
			)
		case .editProfile:
			// Profile · Edit (1:5782): house push in, house back out; Save pops back to the hub, which observes
			// UserProfile. Pops only while this page is still on top (a second tap on Save during the pop).
			EditProfileView(
				onBack: { goBack(page) },
				onSaved: { if pushed.last?.page == .editProfile { pop() } },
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
				}
			)
		case .tasteRisk:
			TasteRiskView(
				onBack: { goBack(page) },
				// The quiz steps are the onboarding frames; the retake flow returns here after 07.
				// P2 (owner pick, 2026-11-16): a retake's first step shows its bar value without filling.
				onRetakeQuiz: { QuizRetake.active = true; OnboardingProgress.shown = nil; push(.quiz(.brandPicks)) },
				onChangeRisk: { QuizRetake.active = true; OnboardingProgress.shown = nil; push(.quiz(.risk)) },
				onChangeGoal: { QuizRetake.active = true; OnboardingProgress.shown = nil; push(.quiz(.goal)) },
				// P9 (owner pick, 2026-11-16): the Daily goal row reopens Your plan alone, in change mode.
				onChangeDailyGoal: { QuizRetake.active = true; OnboardingProgress.shown = nil; push(.quiz(.dailyGoal)) }
			)
		case .quiz(let start):
			QuizRetakeFlow(start: start, onDone: { if case .quiz? = pushed.last?.page { pop() } })
		case .checkEmail(let email):
			CheckEmailView(email: email, onBack: { goBack(page) })
		case .setPassword:
			// A signed-in account returns to where it was; "Sign in" from here is the same pop.
			SetPasswordView(onBack: { goBack(page) }, onSaved: { pop() }, onSignIn: { pop() })
		case .notifications:
			NotificationsView(onBack: { goBack(page) }, onOpen: { item in
				// User (2026-10-07): a row opens where its information comes from - the stock, the paper pick,
				// or the tab (the News brief, the Simulate recap, the Discover deck). A page pushes over the
				// inbox so Back returns here; a tab leaves the inbox with the forward push.
				switch item.target {
				case .stock(let symbol): push(.stockDetail(fromMyStak: MyStakHoldings.shared.tickers.contains(symbol), symbol: symbol))
				// Owner (2026-11-15): "Tap to see why" opens the story behind the move, pushed over the inbox; a story
				// id the feed does not carry keeps the stock route (article() would serve Apple). Both enter Instant,
				// the article's own story edge (1:1228) and the stock page's (1:1785), as android enters NEWS_DETAIL
				// and the stock route (round 2 follow-up I1); Back is their instant pop to the inbox.
				case .story(let articleId, let symbol):
					if NewsArticleFeed.hasArticle(articleId) {
						pushInstant(.newsDetail(article: articleId))
					} else {
						pushInstant(.stockDetail(fromMyStak: MyStakHoldings.shared.tickers.contains(symbol), symbol: symbol))
					}
				// A price-move alert opens its live story, pushed over the inbox like a story and Instant like
				// android's NEWS_LIVE (round 2 spec stage 4, follow-up I1). A story the account no longer keeps
				// opens the stock page instead, as android does (follow-up I24).
				case .live(let id, let symbol):
					if StakNotifications.shared.liveStory(id) != nil {
						pushInstant(.liveStory(id: id))
					} else {
						pushInstant(.stockDetail(fromMyStak: MyStakHoldings.shared.tickers.contains(symbol), symbol: symbol))
					}
				case .pick(let symbol): if PaperPortfolio.shared.pickSpec(symbol) != nil { push(.simPick(symbol: symbol)) } else { push(.simPortfolio) }
				case .news: pop(.forwardPush, all: true, landing: .news)
				case .simulate: pop(.forwardPush, all: true, landing: .simulate)
				case .discover: pop(.forwardPush, all: true, landing: .discover)
				}
			})
		case .settings(let kind):
			SettingsView(kind: kind, onBack: { goBack(page) })
		case .simPortfolio:
			SimPortfolioView(
				// Authored (1:4496): Back -> Simulate home, Instant; rows and
				// Sell pills open the Pick detail of THEIR ticker, Instant.
				onBack: { goBack(page) },
				onOpenPick: { symbol in pushInstant(.simPick(symbol: symbol)) }
			)
		case .simPick(let symbol):
			PickDetailView(
				symbol: symbol,
				// Authored (1:4631): both Backs land on Portfolio, Instant,
				// however the pick was opened.
				onBack: { goBack(page) },
				// Authored (73:855): Back to Simulate -> home, PUSH LEFT 300;
				// View portfolio -> Portfolio, DISSOLVE 300.
				onSellBackToSimulate: { pop(.forwardPush, all: true, landing: .simulate) },
				onSellViewPortfolio: { dissolveToPortfolio() }
			)
		case .leaderboard:
			// Authored (1:4124): Back -> Simulate home, Instant.
			LeaderboardView(onBack: { goBack(page) })
		case .liveStory(let id):
			// A price-move alert's live story (round 2 spec stage 4): the article template, so it moves like the
			// article - Back is the article's instant pop.
			LiveStoryView(storyId: id, onBack: { goBack(page) })
		}
	}

	/// What a pushed page's own Back runs. Its back control (the back circle, and Pick detail's Back button) calls
	/// it through `onBack`, and the edge swipe and VoiceOver's escape call this same function, so the two cannot
	/// drift: the same pop style, the same side effects (owner's pick, idea 4, 2026-11-15; picks spec). nil = the
	/// shell runs no Back for the page: the taste-quiz retake steps back inside its own flow (QuizRetakeFlow,
	/// whose first step's Back ends the retake through onDone), so it gets no swipe from here.
	private func backAction(_ page: PushedPage) -> (() -> Void)? {
		switch page {
		// The article's unauthored back mirrors its Instant entry; the stock page's is Instant (16:1012), the
		// collection's (1:3333), the portfolio's (1:4496) and the leaderboard's (1:4124) too; the live story moves
		// like the article.
		case .newsDetail, .stockDetail, .collection, .simPortfolio, .leaderboard, .liveStory:
			return { pop(.instant) }
		// The house back pop.
		case .profile, .tasteRisk, .checkEmail, .setPassword, .notifications, .settings:
			return { pop() }
		// Pops only while this page is still on top (a second tap on Save during the pop).
		case .editProfile:
			return { if pushed.last?.page == .editProfile { pop() } }
		// Both Backs land on Portfolio, Instant, however the pick was opened (1:4631).
		case .simPick:
			return { backToPortfolio() }
		case .quiz:
			return nil
		}
	}

	/// Runs the page's Back (backAction) - nothing for a page the shell runs no Back for.
	private func goBack(_ page: PushedPage) {
		if let back = backAction(page) { back() }
	}

	/// SWAP taps stay instant; an authored PUSH LEFT edge that lands on a
	/// tab passes .forwardPush and the whole tab page slides out trailing
	/// while the target enters from leading, 300 ease-out. `also` runs in
	/// the same transaction (e.g. dismissing a hoisted ticket with it).
	/// Home's first run ends (the pill or any tab hop): the user is a returning user from here on.
	private func endFirstRun() {
		homeFirstRun = false
		Session.shared.completeFirstRun()
	}

	private func switchTab(_ target: MainTab, _ style: NavStyle = .instant, also: () -> Void = {}) {
		tabStyle = style
		if style == .instant {
			tab = target
			also()
		} else {
			withAnimation(style.animation) {
				tab = target
				also()
			}
		}
	}

	/// The house forward push. `also` runs inside the same animation (e.g.
	/// the Simulate ticket leaving with the page it scrims, 85:895).
	private func push(_ page: PushedPage, also: () -> Void = {}) {
		// Double-tap during the 300ms slide would stack the same page
		// twice (audit 2026-08-25).
		guard pushed.last?.page.id != page.id else { return }
		navStyle = .forwardPush
		parkedShift = pageWidth
		withAnimation(FlowAnim.pushRight.animation) {
			pushed.append(PushedEntry(page: page))
			also()
		}
	}

	/// Appends with no animation - the prototype's "Instant".
	/// `allowRepeat`: the article pager can legally push the very story it
	/// was opened for - a swiped-to page's READ NEXT lists it; instant pushes
	/// cover the row before a second tap can land, so the double-tap guard
	/// is not needed there.
	private func pushInstant(_ page: PushedPage, allowRepeat: Bool = false) {
		guard allowRepeat || pushed.last?.page.id != page.id else { return }
		parkedShift = pageWidth
		pushed.append(PushedEntry(page: page))
	}

	/// Every pop chooses its authored style. The style flag, the parking
	/// side and any tab retarget are committed one frame ahead - hidden
	/// under the opaque top page - so the outgoing page leaves on the
	/// style's exit edge while the revealed content enters from the
	/// opposite one. `all` clears the whole chain: pages sandwiched between
	/// the top and the shell go silently in that hidden frame, and only the
	/// top plays the pop transition.
	private func pop(_ style: NavStyle = .houseBack, all: Bool = false, landing: MainTab? = nil) {
		guard !pushed.isEmpty else { return }
		if let landing {
			tabStyle = .instant
			tab = landing
		}
		if style == .instant {
			if all { pushed.removeAll() } else { pushed.removeLast() }
			return
		}
		if all, pushed.count > 1 { pushed.removeFirst(pushed.count - 1) }
		navStyle = style
		parkedShift = style.parkedShift(pageWidth)
		DispatchQueue.main.async {
			withAnimation(style.animation) {
				if !pushed.isEmpty { pushed.removeLast() }
			}
		}
	}

	/// Pick detail's Backs always land on Portfolio (1:4631): pop when it
	/// sits directly below, else swap the pick for Portfolio - Instant
	/// either way - so Portfolio's own Back still returns to Simulate home.
	private func backToPortfolio() {
		if case .simPortfolio? = pushed.dropLast().last?.page {
			pop(.instant)
		} else if !pushed.isEmpty {
			pushed[pushed.count - 1] = PushedEntry(page: .simPortfolio)
		}
	}

	/// Sell success "View portfolio" (73:855): dissolve-pop to the
	/// Portfolio below, or cross-fade the pick into Portfolio when the
	/// pick was opened straight from Simulate home - 300 ease-out.
	private func dissolveToPortfolio() {
		if case .simPortfolio? = pushed.dropLast().last?.page {
			pop(.dissolve)
		} else {
			navStyle = .dissolve
			parkedShift = 0
			DispatchQueue.main.async {
				withAnimation(NavStyle.dissolve.animation) {
					if !pushed.isEmpty {
						pushed[pushed.count - 1] = PushedEntry(page: .simPortfolio)
					}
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

/// Swipe back on iPhone (owner's pick, idea 4, option A, 2026-11-15; picks spec): a 20 pt strip along the
/// leading edge of the top pushed page. A drag that starts in it runs the page's own Back - what its back
/// circle runs (MainTabsView.backAction) - once per gesture: when it has gone more than 60 pt along and mostly
/// sideways, or its predicted end passes 120 pt. Nothing shows at rest and the page does not follow the finger
/// (that was option C); touches that start outside the strip reach the page as before, so the story pager still
/// swipes between stories. Widths are points, as the iPhone's own edge gesture measures them, not artboard units.
/// Android needs none: its system Back already runs the authored pop.
private struct EdgeSwipeBack: View {
	let onBack: () -> Void
	/// This gesture has gone back already. Private wrapped state - not a memberwise argument.
	@State private var fired = false

	var body: some View {
		Color.clear
			.frame(width: 20)
			.frame(maxHeight: .infinity)
			.contentShape(Rectangle())
			.gesture(
				DragGesture()
					.onChanged { value in
						guard !fired, EdgeSwipeBack.goesBack(value) else { return }
						fired = true
						onBack()
					}
					.onEnded { value in
						if !fired, EdgeSwipeBack.goesBack(value) { onBack() }
						fired = false
					}
			)
			.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
			// Nothing for VoiceOver to land on: its escape gesture runs the same Back (MainTabsView).
			.accessibilityHidden(true)
	}

	/// More than 60 pt along and mostly sideways, or a flick whose predicted end passes 120 pt.
	private static func goesBack(_ value: DragGesture.Value) -> Bool {
		let along: CGFloat = value.translation.width
		let across: CGFloat = abs(value.translation.height)
		return (along > 60 && across < along) || value.predictedEndTranslation.width > 120
	}
}

/// Undo after Unsave (owner's pick, idea 5, 2026-11-15; picks spec, as pictured): the deck's "Removed from My
/// STAK" pill with an Undo of its own - centred (the deck's own toast sits at x 111), at the status bar + 78 like
/// the deck's - 39 tall, r18, 16 side pads, the chip colour rgb(36,43,61) at 92%, the outline bookmark 17
/// (IcSaveBookmark, the deck chip's), 9, "Removed from My STAK" Geist Medium 12 white, 16, "Undo" Geist SemiBold
/// 12 teal #69B3CA. Undo's hit box is at least 44 pt each way: padding the layout takes back, so no glyph moves.
/// It comes and goes without motion (none is authored). Mirrors android SaveUndoPill (ui/SaveUndo.kt), which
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
