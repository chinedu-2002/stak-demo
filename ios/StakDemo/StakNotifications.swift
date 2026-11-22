import SwiftUI

/// The notification inbox behind the Home bell (product audit, 2026-09-05: the
/// bell only cleared its dot and opened nothing). The demo account carries its
/// authored activity; a new account gets its welcome. Read state persists per
/// account (StakStore). The orange dot on the bell marks UNREAD items
/// (designer, 2026-08-22) and clears once the inbox has been opened.
/// Mirrors android StakNotifications.kt.
final class StakNotifications: ObservableObject {
	static let shared = StakNotifications()

	struct Item: Identifiable {
		let id: String
		let title: String
		let body: String
		let time: String
		/// `today` groups the row under TODAY (else EARLIER) on the Notifications page (1:5927).
		var today: Bool = true
		/// Where a tapped row goes (user, 2026-10-07: a row "should take the user where the information is
		/// coming from"). Declared last - memberwise order.
		var target: Target = .discover
	}

	/// The stock, the paper pick, the story, or the tab the information came from.
	enum Target {
		case stock(String), pick(String), discover, news, simulate
		/// The story behind a move (owner, 2026-11-15: a price-move row's "Tap to see why" opens the news
		/// that explains it): the article page for `articleId`, pushed over the inbox so Back returns
		/// there; an id the feed does not carry keeps the stock route for `symbol`. For move rows this
		/// replaces the 2026-10-07 stock-page mapping. Mirrors android StakNotifications.kt Target.Story.
		case story(articleId: String, symbol: String)
		/// A price-move alert's own story page (owner, 2026-11-15: "it should be real based event happening";
		/// round 2 spec stage 4): the live story `id` ("live-NVDA-20261113"), pushed over the inbox. A story the
		/// account no longer keeps opens the stock page for `symbol` instead, as android's Target.Story does
		/// (round 2 follow-up I24).
		case live(id: String, symbol: String)
	}

	// The persona's inbox as authored (Chinedu_Mobile 1:5927, 2026-10-07). The move row opens the owner's
	// NVDA up-day story (round 2 spec 1a/1b, owner 2026-11-15); its copy and look are unchanged.
	private static let demo: [Item] = [
		Item(id: "nvda-up", title: "NVDA is up 4.2% today", body: "One of your picks is moving. Tap to see why.", time: "2h", target: .story(articleId: "nvda-up-day", symbol: "NVDA")),
		Item(id: "brief-ready", title: "Your daily brief is ready", body: "Three stories matter for your STAK this morning.", time: "8h", target: .news),
		Item(id: "order-filled", title: "Practice order filled", body: "0.2048 NVDA at $122.10 · paper", time: "9h", target: .pick("NVDA")),
		Item(id: "weekly-recap", title: "Weekly recap", body: "Your paper portfolio gained +1.9% last week.", time: "1d", today: false, target: .simulate),
		Item(id: "deck-complete", title: "Deck complete", body: "You finished Friday’s deck. 12 of 12.", time: "3d", today: false)
	]
	/// 1:5927 authors the two newest rows unread and the rest read - the persona's inbox before its first open.
	private static let demoRead: Set<String> = ["order-filled", "weekly-recap", "deck-complete"]

	/// A first-time user's inbox, and how it ages: the welcome is stamped with the
	/// account's creation day and "Save a stock" leaves once the first save exists,
	/// so an active new account on a later day is not greeted as brand new
	/// (audit 2026-09-07). Mirrors android.
	private static func welcome() -> [Item] {
		let age = createdAgo()
		let welcome = Item(
			id: "welcome", title: "Welcome to STAK, \(UserProfile.shared.greetingName)",
			body: DeckSession.shared.seen > 0 ? "Your deck is in Discover. Swipe down for the next card, save what you like."
				: "Your first deck is waiting in Discover. Swipe down for the next card, save what you like.",
			time: age
		)
		if MyStakHoldings.shared.count > 0 { return [welcome] }
		return [welcome, Item(id: "first-save", title: "Save a stock to start your STAK", body: "Saved stocks power My STAK and the Simulate leaderboard.", time: age)]
	}

	/// "Just now" on the creation day, then "1d", "6d", "2w" like the persona's authored rows.
	private static func createdAgo() -> String {
		guard let created = StakStore.string("created_day").flatMap(Int.init) else { return "Just now" }
		let days = Int(Date().timeIntervalSince1970 / 86400) - created
		if days <= 0 { return "Just now" }
		if days < 7 { return "\(days)d" }
		return "\(days / 7)w"
	}

	/// Derived from the account's live state, so a first save updates the inbox at once. Price-move alerts come
	/// first, newest first (round 2 spec stage 4).
	var items: [Item] { live.map { Self.liveRow($0) } + (StakStore.demoAccount ? Self.demo : Self.welcome()) }
	@Published private(set) var readIds: Set<String> = []
	/// Price-move alerts from the STAK backend, newest first (owner, 2026-11-15; round 2 spec stage 4;
	/// Live/PriceMoves.swift finds them): each one is an inbox row and the live story page it opens. Kept per
	/// account (StakStore "live.stories"): the newest 20, none older than three days.
	@Published private(set) var live: [LiveStory] = []

	var unreadCount: Int { items.filter { !readIds.contains($0.id) }.count }
	/// The Home bell's dot.
	var hasUnread: Bool { unreadCount > 0 }

	/// Restores the inbox for the current account.
	func load() {
		// StakStore.demoAccount, never Session.shared: this runs inside Session's init (Codex review, PR #167).
		readIds = StakStore.stringSet("notif.read") ?? (StakStore.demoAccount ? Self.demoRead : [])
		live = Self.kept(Self.storedLive())
	}

	/// A check's new alerts (PriceMoves): an alert for the same stock and trading day replaces the old one.
	func addLive(_ stories: [LiveStory]) {
		let ids = Set(stories.map(\.id))
		live = Self.kept(stories + live.filter { !ids.contains($0.id) })
		if let data = try? JSONEncoder().encode(live) { StakStore.set(data, for: "live.stories") }
	}

	/// The live story behind an alert id ("live-NVDA-20261113"), while the account keeps it.
	func liveStory(_ id: String) -> LiveStory? {
		live.first { $0.id == id }
	}

	/// "Just now", "5m", "2h", "1d": an alert row's age, and its story's on the live story page.
	static func age(_ date: Date) -> String {
		let minutes = Int(Date().timeIntervalSince(date) / 60)
		if minutes < 1 { return "Just now" }
		if minutes < 60 { return "\(minutes)m" }
		if minutes < 24 * 60 { return "\(minutes / 60)h" }
		return "\(minutes / (24 * 60))d"
	}

	/// An alert as a row: its title and its one-sentence reason, under TODAY when it came in today; it opens its
	/// live story. Read state works as for every row: opening the inbox reads it.
	private static func liveRow(_ story: LiveStory) -> Item {
		let made = Date(timeIntervalSince1970: story.createdAt)
		return Item(id: story.id, title: story.title, body: story.reason, time: age(made), today: Calendar.current.isDateInToday(made), target: .live(id: story.id, symbol: story.symbol))
	}

	private static func storedLive() -> [LiveStory] {
		guard let data = StakStore.data("live.stories"), let stories = try? JSONDecoder().decode([LiveStory].self, from: data) else { return [] }
		return stories
	}

	/// The newest 20, none older than three days.
	private static func kept(_ stories: [LiveStory]) -> [LiveStory] {
		let oldest = Date().timeIntervalSince1970 - 3 * 86400
		let fresh = stories.filter { $0.createdAt >= oldest }
		return Array(fresh.sorted { $0.createdAt > $1.createdAt }.prefix(20))
	}

	/// Opening the inbox reads everything - like an activity feed.
	func markAllRead() {
		readIds = Set(items.map(\.id))
		StakStore.set(readIds, for: "notif.read")
	}

	private init() {}
}
