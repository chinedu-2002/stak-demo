import SwiftUI

/// 04 · Discover — "first run" (CHINEDU 1:1627) with its states: the
/// swipe deck (twelve cards cycling the three designed ones - the
/// authored deck look wins; user, 2026-09-04, DE-STAK 04 · Discover
/// 1:1916), the Save toast (1:1796), the Buy practice ticket (1:1970)
/// and Order filled (85:1205), and the End-of-deck receipt (1:2330).
/// Ported from android/ ui/discover/DiscoverScreen.kt.
enum Disc {
	static let sheetBg = Color(argb: 0xFF181F30)
	static let muted = Color(argb: 0xFF819ABB)
	static let faint = Color(argb: 0xFF5C6B85)
	static let body = Color(argb: 0xFFC8D2E0)
	static let green = Color(argb: 0xFF2FD08A)
	/// Down moves on a ticket (Codex parity audit 2026-09-04) - the Simulate red.
	static let red = Color(argb: 0xFFFF5A6A)
	static let teal = Color(argb: 0xFF69B3CA)
	static let tealTint = Color(argb: 0x1A69B3CA)
	static let chipBg = Color(argb: 0xFF242B3D)
	static let divider = Color(argb: 0xFF2A3346)
	static let badgeInk = Color(argb: 0xFF9EADC7)
	static let brightInk = Color(argb: 0xFFF2F6FC)
	/// #FFFFFF @ 9% - the Save pill on BOTH Discover frames (DE-STAK 1:2048,
	/// CHINEDU 1:1759); the earlier 15% no longer reads anywhere (user crop,
	/// 2026-09-04).
	static let saveChipBg = Color(argb: 0x17FFFFFF)
	static let amountBg = Color(argb: 0xFF0B1430)
	static let amountBorder = Color(argb: 0x1FFFFFFF)
	static let amountInk = Color(argb: 0xFFDCE7F7)
	static let amountSelBg = Color(argb: 0xFF0F2A38)
	static let amountSelBorder = Color(argb: 0xFF5DA8BF)
	static let amountSelInk = Color(argb: 0xFFA6E4F7)
	static let ctaBorder = StakColors.ctaBorderGradient
}

/// M6 (owner ruling 2026-11-21, "All of them" to the lead's option 7, "Flicks keep your finger's speed on the Discover
/// deck and Home's news cards."; finish brief 5): the swiped card's fly-off leaves at the finger's release speed, never
/// slower than the authored fly-off - 0.28 s ease-out to 500u, the card fading over 0.3 s. The commit rule is unchanged
/// (110u, or a flick whose predicted end passes 110u after 20u), as is the rest pose; the snap-back is the critically
/// damped StakSpring. The onboarding practice deck runs the same numbers (user, 2026-09-07: "the practice swipe must be
/// Discover's swipe down, nothing else"). Mirrors android DeckFling (ui/discover/DiscoverScreen.kt).
enum DeckFling {
	/// The authored fly-off: 0.28 s ease-out.
	static let flySeconds: Double = 0.28
	/// The authored fade beside it: 0.3 s.
	static let fadeSeconds: Double = 0.3
	/// Ease-out, cubic (0, 0, 0.58, 1), leaves at 1 / 0.58 of its average speed.
	private static let easeOutStart: Double = 1 / 0.58

	/// How long (seconds) the card flies its `remaining` points when the finger let go at `speed` points per second
	/// (down positive): the length at which ease-out leaves at the finger's speed, capped at the authored 0.28 s, so a
	/// slow release flies as before and a fast one keeps its pace. A release read as still or upward flies the authored
	/// 0.28 s. Android's flyMillis.
	static func fly(remaining: CGFloat, speed: CGFloat) -> Double {
		if remaining <= 0 || speed <= 0 { return DeckFling.flySeconds }
		let atFingerSpeed: Double = DeckFling.easeOutStart * Double(remaining) / Double(speed)
		return min(max(atFingerSpeed, 0.001), DeckFling.flySeconds)
	}

	/// How long (seconds) the card fades beside a `fly`-second flight: the authored 0.3 : 0.28, so the card is gone as it
	/// lands rather than hanging there. Android's fadeMillis.
	static func fade(fly: Double) -> Double {
		fly * DeckFling.fadeSeconds / DeckFling.flySeconds
	}
}

let discCtaGradient = LinearGradient(
	stops: [
		.init(color: Color(argb: 0xFFA6E4F7), location: 0.0889),
		.init(color: Color(argb: 0xFF5DA8BF), location: 0.3919),
		.init(color: Color(argb: 0xFF3C98B4), location: 0.7255),
		.init(color: Color(argb: 0xFF3C98B4), location: 1)
	],
	startPoint: .top, endPoint: .bottom
)

/// A practice-buy ticket's stock values (Buy NVDA? 1:2159 / Buy AAPL? 1:3423).
struct BuySpec {
	let title: String
	let badge: String
	let name: String
	let priceLine: String
	let change: String
	let cashBefore: String
	let cashAfter: String
	let shares: String
	let symbol: String

	/// Codex audit (2026-09-04): "$122.10 today" -> 122.10 - the live ticket
	/// maths keys off the authored price line, so no second price table.
	var price: Double {
		Double(priceLine.split(separator: " ").first.map { $0.replacingOccurrences(of: "$", with: "").replacingOccurrences(of: ",", with: "") } ?? "") ?? 0
	}

	/// Codex audit (2026-09-04): this ticket at a chosen stake against the
	/// cash on hand - the shares and the cash after follow the amount, the
	/// cash before is `cash` (PaperPortfolio.shared.cash when the ticket
	/// opens; the authored seed is 8800). The authored $25 tickets
	/// round-trip byte-identically (25/122.10 -> "0.2048", 25/947.20 ->
	/// "0.0264"; $8,800.00 / $8,775.00). Review (2026-09-04): no cash
	/// default - the one caller passes it. Mirrors android
	/// ui/discover/DiscoverScreen.kt.
	func withAmount(_ amount: Double, cash: Double) -> BuySpec {
		BuySpec(
			title: title, badge: badge, name: name, priceLine: priceLine, change: change,
			cashBefore: PaperPortfolio.money(cash), cashAfter: PaperPortfolio.money(cash - amount),
			shares: String(format: "%.4f", amount / price), symbol: symbol
		)
	}
}

/// Codex audit (2026-09-04): the Practice buy ticket serves the FRONT card
/// (1:1970 authors "Buy NVDA?" only because NVDA leads the deck).
func buySpec(for symbol: String) -> BuySpec {
	switch symbol {
	case "AAPL": return aaplBuy
	case "GOOGL": return googlBuy
	default: return nvdaBuy
	}
}

/// Codex audit (2026-09-04): this run's practice-buy count for the
/// end-of-deck receipt (1:2330). The Discover ticket is hoisted into the
/// shell (MainTabsView), so the count lives outside the deck view.
/// Mirrors android ui/discover/DiscoverScreen.kt.
final class DeckSession: ObservableObject {
	static let shared = DeckSession()
	/// The whole run lives here, not in the view's @State (review,
	/// 2026-09-04): the Discover page is rebuilt on every tab hop -
	/// Confirm -> "View in My STAK" -> back to the deck - and a view-local
	/// `seen` would restart the deck while `bought` kept counting. One
	/// lifetime, one reset.
	@Published var seen = 0 {
		didSet {
			// The run's FIRST swipe counts its day for the streak (owner's pick, idea 3, 2026-11-15): seen going
			// 0 -> 1 or more. Loading a kept run is not a swipe, and a restart (back to 0) counts nothing itself.
			if oldValue == 0, seen >= 1, !loading { countStreakDay() }
			// P9 (owner pick, 2026-11-16): the swipe that brings the run to the daily goal marks it done - a restart
			// (0, never a goal) and a load are not swipes.
			if seen > oldValue, !loading { noteDailyGoal() }
			persist()
		}
	}
	@Published var saved: Set<String> = [] { didSet { persist() } }
	@Published var bought = 0 { didSet { persist() } }
	/// Where the run is in the cards still on the deck - swipes move it, a save-driven removal does not (Codex review, PR #167).
	@Published var cursor = 0 { didSet { persist() } }
	/// The day streak (owner's pick, idea 3, 2026-11-15; picks spec): how many days in a row a deck was swiped,
	/// and the last day that counted (ISO yyyy-MM-dd, local date). A day counts at its run's first swipe - a
	/// Save tap alone does not, nor a second run the same day. Kept per account kind (StakStore "deck.streak",
	/// "deck.streak_day") and read in load(); Home reads it through currentStreak(). Mirrors android DeckSession.
	@Published private(set) var streak = 0
	@Published private(set) var streakDay = ""

	/// "Swipe today's deck again" and the tab re-tap from the end.
	func restart() {
		// A restarted run is today's run (owner, 2026-11-15; round 2 spec 1d).
		runDay = Self.today()
		runDate = Date()
		seen = 0
		saved = []
		bought = 0
		cursor = 0
	}

	// Persisted per day (product audit, 2026-09-05): a relaunch resumes today's
	// run, tomorrow lands a new deck. Mirrors android DeckSession.
	private var loading = false
	/// The run's day key, in the phone's own calendar as before. I-14 (owner ruling 2026-11-21, "All of them"; finish
	/// brief 5 M11, "small repeated work leaves view bodies"): the formatter is made once and kept while the phone's locale
	/// and time zone stay the ones it was made under, where every call built a new one (each Home and Discover appear runs
	/// refreshDay); a change to either makes a new one, so every day reads as a new DateFormatter() reads it. Android's
	/// twin reads java.time's LocalDate, which builds no formatter (no counterpart change).
	private static func today() -> String {
		let locale: Locale = Locale.current
		let zone: TimeZone = TimeZone.current
		if let kept = DeckSession.dayFormat, kept.locale == locale, kept.zone == zone {
			return kept.formatter.string(from: Date())
		}
		let f = DateFormatter(); f.dateFormat = "yyyy-MM-dd"
		DeckSession.dayFormat = (locale: locale, zone: zone, formatter: f)
		return f.string(from: Date())
	}
	/// today()'s kept formatter, with the locale and time zone it was made under (I-14). Main thread only, as its callers.
	private static var dayFormat: (locale: Locale, zone: TimeZone, formatter: DateFormatter)? = nil
	/// The day THIS run belongs to (owner, 2026-11-15; round 2 spec 1d), set when a run starts - load()
	/// and restart() - and the day every write persists, so a swipe after midnight stays on its own
	/// run instead of relabelling yesterday's run as today's. Mirrors android DeckSession.
	private var runDay = DeckSession.today()
	/// When this run started (set with runDay, in load() and restart()): the streak reads the run's ISO day from
	/// it (idea 3), whatever calendar today() formats in.
	private var runDate = Date()

	/// Coming back on a later day starts that day's deck without a relaunch (audit 2026-09-07): Discover
	/// and Home call this when they appear and when the app returns to the foreground (owner, 2026-11-15).
	func refreshDay() {
		if runDay != Self.today() { load() }
	}

	func load() {
		loading = true
		let day = Self.today()
		if StakStore.string("deck.day") == day {
			seen = StakStore.int("deck.seen", default: 0)
			saved = StakStore.stringSet("deck.saved") ?? []
			bought = StakStore.int("deck.bought", default: 0)
			cursor = StakStore.int("deck.cursor", default: 0)
		} else {
			seen = 0; saved = []; bought = 0; cursor = 0
		}
		runDay = day
		runDate = Date()
		// The streak belongs to the account, not to the run: whatever day it last counted (idea 3).
		streak = StakStore.int("deck.streak", default: 0)
		streakDay = StakStore.string("deck.streak_day") ?? ""
		loading = false
	}

	/// The streak as Home shows it (idea 3): the kept count while its last day is today or yesterday - the
	/// chain still holds - else 0.
	func currentStreak() -> Int {
		let now = Date()
		return (streakDay == Self.isoDay(now) || streakDay == Self.isoDayBefore(now)) ? streak : 0
	}

	/// The run's first swipe (idea 3): its day already counted -> nothing; the day before it counted -> one
	/// more; anything else starts again at one. Then the run's day is the streak's last day.
	private func countStreakDay() {
		let day = Self.isoDay(runDate)
		guard streakDay != day else { return }
		streak = streakDay == Self.isoDayBefore(runDate) ? streak + 1 : 1
		streakDay = day
		StakStore.set(streak, for: "deck.streak")
		StakStore.set(streakDay, for: "deck.streak_day")
		// P12's "Day 1 of your streak" pill used to be armed here; removed by the owner, 2026-11-21 (see pendingGoalDone).
	}

	/// The Daily goal done pill a swipe earned, waiting for Discover (P9). P12's "Day 1 of your streak" pill is REMOVED
	/// (owner, 2026-11-21: "I dont like how i will be swiping down on stock card and it is showing streak days remove
	/// that"); the streak itself still counts for Home's Go to Deck line. Mirrors android DeckSession.goalPending.
	private var pendingGoalDone = false

	/// P9 (owner pick, 2026-11-16): the run reached the plan's daily goal of 4 or 8 - "Daily goal done", once a day
	/// (StakStore "deck.goal_day", the run's ISO day). A goal of 12 (or none) has no pill: the authored Deck complete
	/// page marks the full deck.
	private func noteDailyGoal() {
		let goal = UserProfile.shared.dailyGoal
		guard goal == 4 || goal == 8, seen == goal else { return }
		let day = Self.isoDay(runDate)
		guard StakStore.string("deck.goal_day") != day else { return }
		StakStore.set(day, for: "deck.goal_day")
		pendingGoalDone = true
	}

	/// The pill the last swipe earned (P9), taken once. File-private: DeckToast is.
	fileprivate func takeToast() -> DeckToast? {
		if pendingGoalDone {
			pendingGoalDone = false
			return .goalDone
		}
		return nil
	}

	/// "2026-11-16" - the ISO calendar day the streak keeps (picks spec: ISO yyyy-MM-dd, local date): Gregorian
	/// digits whatever the phone's calendar, like SystemNotifier.dayKey.
	private static func isoDay(_ date: Date) -> String {
		// I-14 (M11 of finish brief 5): made once and kept while the time zone stays the one it was made under - its
		// calendar and locale are fixed - where each call built a new one (twice per Home deck-banner render, through
		// currentStreak). A new time zone makes a new one, so each string is the one a new formatter gives.
		let zone: TimeZone = TimeZone.current
		if let kept = DeckSession.isoFormat, kept.zone == zone {
			return kept.formatter.string(from: date)
		}
		let f = DateFormatter()
		f.calendar = Calendar(identifier: .gregorian)
		f.locale = Locale(identifier: "en_US_POSIX")
		f.dateFormat = "yyyy-MM-dd"
		DeckSession.isoFormat = (zone: zone, formatter: f)
		return f.string(from: date)
	}
	/// isoDay's kept formatter, with the time zone it was made under (I-14). Main thread only, as its callers.
	private static var isoFormat: (zone: TimeZone, formatter: DateFormatter)? = nil

	/// The ISO day before the one `date` falls on - calendar arithmetic, so a month's end or a clock change
	/// still lands on yesterday.
	private static func isoDayBefore(_ date: Date) -> String {
		let yesterday = Calendar(identifier: .gregorian).date(byAdding: .day, value: -1, to: date) ?? date.addingTimeInterval(-86_400)
		return isoDay(yesterday)
	}

	/// No designed card is left on this account's deck - Discover shows its end state (DiscoverView's `cards`
	/// is empty), and Home reads the deck as done (idea 3).
	func noCardsLeft(holdings: MyStakHoldings) -> Bool {
		cardsOnDeck(saved: saved, holdings: holdings).isEmpty
	}

	/// Home's Go to Deck sentence for today's deck (owner's pick, idea 3, 2026-11-15; picks spec) - one pure
	/// function, the twin of android DeckSession's. `left` = 12 - seen; done = the run is through or the
	/// account's deck holds no cards. Before the first swipe the authored line stays (with no streak to tell),
	/// so the persona's Home is the frame. Home still cuts it to one sentence of 48 (CopyLimits); the longest
	/// real line, "11 cards left today, day 365 of your streak", is 43 (12 never shows: at seen 0 the streak line is used).
	static func bannerLine(seen: Int, streak: Int, deckEmpty: Bool) -> String {
		if seen >= deckSize || deckEmpty { return "Deck done, fresh cards tomorrow" }
		if seen == 0 {
			return streak >= 2 ? "\(streak)-day streak, keep it going today" : "Take your first deck to build your taste"
		}
		let left = deckSize - seen
		let cards: String = left == 1 ? "1 card" : "\(left) cards"
		return streak >= 2 ? "\(cards) left today, day \(streak) of your streak" : "\(cards) left in today's deck"
	}

	private func persist() {
		guard !loading else { return }
		StakStore.set(runDay, for: "deck.day")
		StakStore.set(seen, for: "deck.seen")
		StakStore.set(saved, for: "deck.saved")
		StakStore.set(bought, for: "deck.bought")
		StakStore.set(cursor, for: "deck.cursor")
	}
}

let nvdaBuy = BuySpec(
	title: "Buy NVDA?", badge: "N", name: "NVIDIA Corp", priceLine: "$122.10 today",
	change: "▲ 2.4%", cashBefore: "$8,800.00", cashAfter: "$8,775.00", shares: "0.2048", symbol: "NVDA"
)
let aaplBuy = BuySpec(
	title: "Buy AAPL?", badge: "A", name: "Apple", priceLine: "$229.35 today",
	change: "▲ 1.2%", cashBefore: "$8,800.00", cashAfter: "$8,775.00", shares: "0.1090", symbol: "AAPL"
)
let googlBuy = BuySpec(
	title: "Buy GOOGL?", badge: "G", name: "Alphabet", priceLine: "$178.90 today",
	change: "▲ 0.8%", cashBefore: "$8,800.00", cashAfter: "$8,775.00", shares: "0.1397", symbol: "GOOGL"
)

/// One deck card's designed content (art + copy at the front-card scale). Equatable for FrontDeckCard's == (I-03).
private struct DeckCard: Equatable {
	let art: String
	let ticker: String
	let headline: String
	let price: String
	let change: String
	let tip: String
	let cardTop: Color
	let artBg: Color

	/// "NVDA · NVIDIA Corp" -> "NVDA" - the routing/holdings symbol.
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
		// One authored line (1:2061, 265 wide): the peek-card/tutorial copy
		// "Ad money moves with the economy, so some quarters just drift." runs 315u.
		tip: "Ad money tracks the economy. Some quarters drift.",
		// One colour for every card (owner, 2026-11-15), as above.
		cardTop: Color(argb: 0xFF152A47), artBg: Color(argb: 0xFF142844)
	)
]

/// user, 2026-09-04 (DE-STAK 04 · Discover 1:1916): the authored deck look
/// wins - a twelve-card run ("1/12") cycling the three designed cards, as
/// the frames author it.
/// Owner, 2026-11-21 ("Count swipes: 0/12"): the ring counts the cards SWIPED, no longer the card on screen - 0/12
/// and an empty ring before any swipe, k/12 after k swipes, 12/12 at the end (the frame's "1/12" was the old count).
/// The run is still twelve cards and the end-of-deck receipt is unchanged. Mirrors android DECK_SIZE.
private let deckSize = 12

/// The designed cards still on this account's deck: a card this account saved in an earlier run (its save
/// carries a day) is off the deck until it is unsaved; one saved in THIS run (`saved`) stays with its Saved
/// chip, and the persona's seeded saves (no day) keep the authored deck (user, 2026-09-08; 1:1910). Discover's
/// `cards` and Home's banner line (DeckSession.noCardsLeft, idea 3) read the same rule.
private func cardsOnDeck(saved: Set<String>, holdings: MyStakHoldings) -> [DeckCard] {
	deck.filter { saved.contains($0.symbol) || !holdings.tickers.contains($0.symbol) || holdings.daysSinceSaved($0.symbol) == nil }
}

/// The front card's ticker while the run is on - nil once it has ended (the receipt shows) - read by the wide window's
/// stock pane beside the deck (owner pick C, 2026-11-16; MainTabsView's DiscoverStockPane). The rule of DiscoverView's
/// card(at: cursor) and its end state. Mirrors android deckCardAt(DeckSession.cursor) in DiscoverStockPane.
extension DeckSession {
	func frontSymbol(holdings: MyStakHoldings) -> String? {
		let cards = cardsOnDeck(saved: saved, holdings: holdings)
		guard seen < deckSize, !cards.isEmpty else { return nil }
		let index: Int = ((cursor % cards.count) + cards.count) % cards.count
		return cards[index].symbol
	}
}

struct DiscoverView: View {
	// Property order IS the memberwise-init argument order (Swift); the
	// only call site, MainTabsView, passes resetKey first - keep it first.
	/// 1:2330: a Discover tab re-tap from the end of the deck restarts it.
	var resetKey: Int = 0
	// The tapped card’s SYMBOL rides along - the detail page serves that
	// stock, not always AAPL (user, 2026-09-01).
	var onLearnMore: (String) -> Void = { _ in }
	/// Raised to the shell — the buy ticket scrims the TAB BAR too (frame
	/// 1:1970), so MainTabsView owns the overlay, mirroring Android's
	/// MainShell `discoverBuy` hoist.
	var onPracticeBuy: (BuySpec) -> Void = { _ in }
	/// Authored (1:2330): the end-of-deck receipt's cross-tab CTAs - instant
	/// SWAPs to My STAK ("Review saves") and Simulate ("Practice buy your
	/// saves"), raised to the shell.
	var onReviewSaves: () -> Void = {}
	var onPracticeBuySaves: () -> Void = {}
	/// A page pushed over the tabs, or the account lock's gate, covers the deck (MainTabsView keeps this page
	/// mounted under both). A covered deck is not on screen, so it does not count as today's deck opened for the
	/// morning reminder until it shows again (owner, 2026-11-15; round 2 spec stage 3, follow-up I21) -
	/// android's ON_RESUME never reaches a covered shell either. Declared last - memberwise order.
	var covered: Bool = false

	/// The run's position - proxies DeckSession so a tab hop keeps the deck.
	private var seen: Int {
		get { session.seen }
		nonmutating set { session.seen = newValue }
	}
	private var cursor: Int {
		get { session.cursor }
		nonmutating set { session.cursor = newValue }
	}
	/// The deck toast: nil = hidden, else which message the pill shows (owner, 2026-11-15: unsaving
	/// says "Removed from My STAK"). Mirrors android DiscoverScreen.kt deckToast.
	@State private var deckToast: DeckToast? = nil
	/// THIS RUN's saves (symbols) - the Save chip AND the receipt's Saved
	/// count read it; proxies DeckSession. The chip follows this run, not
	/// My STAK: 1:1916 shows Save on NVDA even though My STAK lists it
	/// (user, 2026-09-04) - 1:1627 vs 1:1796, the chip goes once the card
	/// is saved here. Private wrapped defaults stay out of the memberwise
	/// init - resetKey remains the first argument.
	private var savedCards: Set<String> {
		get { session.saved }
		nonmutating set { session.saved = newValue }
	}
	// Codex audit (2026-09-04): the shell's DISCOVER ticket reports fills here.
	@ObservedObject private var session = DeckSession.shared
	/// Observed so a save (or an Unsave in My STAK) re-reads the cards on the deck.
	@ObservedObject private var holdings = MyStakHoldings.shared
	/// The app coming back to the foreground renews the day's deck (owner, 2026-11-15; round 2 spec 1d).
	/// Private wrapped state - not a memberwise argument; resetKey stays first.
	@Environment(\.scenePhase) private var scenePhase
	/// One light tap in the hand each time a swipe commits or the Saved chip unsaves (owner, 2026-11-15;
	/// round 2 spec stage 2; the tick, follow-up I8) - only at those moments, never while dragging. The
	/// phone's own haptics setting decides whether it is felt. Private wrapped state - not a memberwise
	/// argument; resetKey stays first.
	@State private var feelTick = 0
	/// One firm tap each time the Save chip saves - the medium confirm a Save plays on every page (round 2
	/// follow-up I8; android's StakHaptics.confirm). Private wrapped state - not a memberwise argument.
	@State private var feelSave = 0
	/// The swipe that reaches the daily goal plays success instead of its tick (P9, owner pick 2026-11-16). Private
	/// wrapped state - not a memberwise argument.
	@State private var feelGoal = 0

	/// The front card's index - the twelve-card run cycles the three designed
	/// cards (user, 2026-09-04, 1:1916); past the twelfth the receipt (1:2330)
	/// replaces the deck.
	/// The designed cards this account has NOT saved in the app: a save recorded on
	/// this account (MyStakHoldings.add stamps its day) takes the card off the deck
	/// until it is unsaved from My STAK; the persona's seeded holdings carry no day,
	/// so its authored deck stands (user, 2026-09-08: a card already in My STAK
	/// should not be on Discover, and Save only shows on cards not yet saved).
	private var cards: [DeckCard] {
		// 1:1910 (prototype read 2026-10-07): a card saved in THIS run stays on the deck with its Saved
		// chip until the swipe moves on; it leaves the pool from the next run (restart clears the run).
		// The rule lives in cardsOnDeck, shared with Home's banner line (idea 3).
		cardsOnDeck(saved: session.saved, holdings: holdings)
	}

	/// The card at a run position over the cards still on the deck (the full design set when none are).
	private func card(at position: Int) -> DeckCard {
		let pool = cards.isEmpty ? deck : cards
		return pool[((position % pool.count) + pool.count) % pool.count]
	}


	/// 1:2330 "Swipe today's deck again" and the tab re-tap restart the run:
	/// the deck, this run's saves and its fills all return to zero.
	private func restart() { session.restart() }

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		ZStack {
			VStack(spacing: 0) {
				// Header — Discover + progress ring, kicker below.
				// 1:2330 authors the whole header 10 lower than 1:1627 (ring y64 vs
				// 54) with an 8 kicker gap (y116) - exact-design audit 2026-09-04.
				let atEnd = seen >= deckSize || cards.isEmpty
				VStack(alignment: .leading, spacing: (atEnd ? 8 : 5) * u) {
					// 1:1627 centres the 33-tall title in the 44-tall ring row (measured exact);
					// the end-of-deck frame (1:2330) authors the title 7.5 higher against the
					// ring (y62 vs ring y64) in #F2F6FC (1:2354) - exact-design audit 2026-09-04.
					HStack {
						Text("Discover")
							.font(StakFont.sora(26 * u, .semiBold))
							.stakLineHeight(33 * u, size: 26 * u, face: .sora)
							.foregroundStyle(atEnd ? Disc.brightInk : Color.white)
							.offset(y: atEnd ? -7.5 * u : 0)
							// Page and sheet titles read as headings (owner, 2026-11-15; round 2 spec stage 2).
							.accessibilityAddTraits(.isHeader)
						Spacer()
						// The counter and ring (1:1627 draws "1/12"; user, 2026-09-04) count the cards swiped (owner,
						// 2026-11-21, "Count swipes: 0/12"): 0/12 and an empty ring before any swipe, 12/12 at the end.
						let count = min(seen, deckSize)
						ZStack {
							ProgressRing(progress: CGFloat(count) / CGFloat(deckSize))
							Text("\(count)/\(deckSize)")
								.font(StakFont.sora(11 * u))
								.foregroundStyle(Color.white)
						}
						.frame(width: 44 * u, height: 44 * u)
						// A screen reader hears one phrase, "0 of 12 swiped", not the glyphs "0/12" (owner, 2026-11-21; the
						// same words on android, its clearAndSetSemantics, and on the website). No pixel changes.
						.accessibilityElement(children: .ignore)
						.accessibilityLabel("\(count) of \(deckSize) swiped")
					}
					// 1:1656 authors the kicker #5C6B85 / tracking 0.9, inset 2 (Context
					// row px-2); 1:2362 authors it #819ABB / tracking 0.8, flush at x20 -
					// exact-design audit 2026-09-04.
					Text("TODAY · AI & CHIPS")
						.font(StakFont.geist(10 * u, .medium))
						.tracking((atEnd ? 0.8 : 0.9) * u)
						.foregroundStyle(atEnd ? Disc.muted : Disc.faint)
						.padding(.leading, (atEnd ? 0 : 2) * u)
				}
				.padding(.horizontal, 20 * u)
				.padding(.top, (atEnd ? 20 : 10) * u)

				Spacer().frame(height: 27 * u)

				if seen >= deckSize || cards.isEmpty {
					EndOfDeck(
						onPracticeBuySaves: onPracticeBuySaves,
						onReviewSaves: onReviewSaves,
						onSwipeAgain: { restart() },
						seen: min(seen, deckSize),
						saved: savedCards.count,
						bought: session.bought,
						canReplay: !cards.isEmpty
					)
					Spacer(minLength: 0)
				} else {
					// Deck — a fixed composition: every dimension scales by the
					// 390pt artboard unit so proportions match the frame on any
					// device. The shuffle lives inside the deck bounds — the
					// diving card must never cover the gesture/CTA zone.
					VStack(spacing: 0) {
						// I-03 (owner ruling 2026-11-21, "All of them" to the lead's option 5, "only the card you drag gets
						// redrawn"; finish brief 5 M11): the deck - its cards and their drag, fly-off and promote - is its own view
						// (DeckStack), so a drag frame runs the deck alone, not this page's header, ring, buttons and toast.
						DeckStack(
							onLearnMore: onLearnMore,
							deckToast: $deckToast,
							feelTick: $feelTick,
							feelSave: $feelSave,
							feelGoal: $feelGoal
						)
						// Unclipped and above its siblings: a dragged or flying
						// card stays WHOLE past the deck bounds (2026-09-02).
						.zIndex(1)
						.padding(.horizontal, 20 * u)
						Spacer().frame(height: 10 * u)
						VStack(spacing: 5 * u) {
							VStack(spacing: 1 * u) {
								GestureChevron(u: u)
								GestureChevron(u: u)
							}
							.opacity(0.5)
							Text("Swipe down")
								.font(StakFont.geist(10 * u))
								.foregroundStyle(Disc.faint)
						}
						Spacer().frame(height: 19 * u)
						HStack(spacing: 36 * u) {
							// Codex audit (2026-09-04): the ticket serves the FRONT card.
							Button { onPracticeBuy(buySpec(for: card(at: cursor).symbol)) } label: {
								Text("Practice buy")
									.font(StakFont.geist(14 * u, .medium))
									.foregroundStyle(Color.white)
									.frame(width: 120 * u, height: 52 * u)
									// Authored drop shadow (1:1783 Inspect): dy 12.28, blur
									// 12.28, #52AAC7 at 9% (Learn more's is disabled).
									.background {
										RoundedRectangle(cornerRadius: 6 * u)
											.fill(Color(argb: 0xFF52AAC7))
											.opacity(0.09)
											.blur(radius: 12.28 * u)
											.offset(y: 12.28 * u)
									}
									.background(discCtaGradient, in: RoundedRectangle(cornerRadius: 6 * u))
									.overlay(RoundedRectangle(cornerRadius: 6 * u).strokeBorder(Disc.ctaBorder, lineWidth: 0.36 * u))
							}
							.buttonStyle(.pressDim)
							Button(action: { onLearnMore(card(at: cursor).symbol) }) {
								Text("Learn more")
									.font(StakFont.sora(12 * u))
									.foregroundStyle(Disc.muted)
									.frame(width: 120 * u, height: 52 * u)
									.overlay(RoundedRectangle(cornerRadius: 6 * u).strokeBorder(Color(argb: 0x54343B4F), lineWidth: 0.36 * u))
							}
							.buttonStyle(.pressDim)
						}
						Spacer(minLength: 19 * u)
					}
				}
			}

			// Saved toast (frame 1:1796) - the pill sits at the authored x 111
			// (1:1965: x111 y122 w160), 4 left of the screen centre, not centred
			// (Android band-diff vs the 2x export, 2026-09-04; mirrors android).
			// M7 (owner ruling 2026-11-21, "All of them": item 15; finish brief 5): the pill fades in over 150 ms and out
			// over 200 ms (UndoPillFade) - it came in at once and left on a bare withAnimation, a system spring (I-11); its
			// 2.2 s and its place are unchanged, and a new message over a shown pill swaps at once, as android's does.
			ZStack {
				if let toast = deckToast {
					VStack {
						HStack(spacing: 0) {
							// Toast 1:1965 authors rgba(36,43,61,0.48), r18, px16 py11, gap 9
							// and a 17 bookmark (1:1966) - exact-design audit 2026-09-04. The removed
							// pill (owner, 2026-11-15; no frame) is the same pill with the chip's outline bookmark.
							// Daily goal done (P9; owner pick 2026-11-16) is the same pill with a ring.
							HStack(spacing: 9 * u) {
								toastIcon(toast, u)
								Text(toastText(toast))
									.font(StakFont.geist(12 * u, .medium))
									.foregroundStyle(Color.white)
							}
							.padding(.horizontal, 16 * u)
							.frame(height: 39 * u)
							// Authored (1:1796): translucent pill — the peek slab shows through.
							.background(Disc.chipBg.opacity(0.48), in: RoundedRectangle(cornerRadius: 18 * u))
							Spacer(minLength: 0)
						}
						.padding(.leading, 111 * u)
						.padding(.top, 78 * u)
						Spacer()
					}
					.transition(.opacity)
					// Each message keeps its own 2.2 s (a switch - save, then unsave - starts it again), and an older
					// timer never hides a newer message.
					.task(id: toast) {
						try? await Task.sleep(nanoseconds: 2_200_000_000)
						if Task.isCancelled { return }
						// The UI work hops to the main queue, the house form after an await.
						DispatchQueue.main.async {
							if deckToast == toast { deckToast = nil }
						}
					}
				}
			}
			.animation(UndoPillFade.animation(showing: deckToast != nil), value: deckToast != nil)

		}
		.background(StakColors.bg.ignoresSafeArea())
		// Today's deck on screen is today's deck opened (owner, 2026-11-15; round 2 spec stage 3): the morning
		// reminder skips to tomorrow (SystemNotifier.deckOpened). A deck under a pushed page, or under the lock gate
		// a protected account meets coming back to the app, is not on screen (follow-up I21).
		.onAppear {
			DeckSession.shared.refreshDay()
			if !covered { SystemNotifier.deckOpened() }
		}
		// The deck renews each morning (owner, 2026-11-15; round 2 spec 1d): reopening the app on a later
		// day, still in memory and on this tab, lands that day's deck instead of yesterday's receipt.
		// Mirrors android DiscoverScreen.kt (ON_RESUME).
		.onChange(of: scenePhase) { _, phase in
			guard phase == .active else { return }
			DeckSession.shared.refreshDay()
			if !covered { SystemNotifier.deckOpened() }
		}
		// Back from a pushed page, or unlocked, the deck shows again: android's ON_RESUME on the uncovered shell.
		.onChange(of: covered) { _, isCovered in
			guard !isCovered else { return }
			DeckSession.shared.refreshDay()
			SystemNotifier.deckOpened()
		}
		// Only a CHANGE of the key restarts a finished deck - never the re-entry
		// itself, so a deck the user comes back to from My STAK / Simulate keeps
		// its end state (prototype walk 2026-09-05; Android mirrors this with a
		// remembered initial key).
		.onChange(of: resetKey) { if seen >= deckSize { restart() } }
		// Save, unsave and a committed swipe (round 2 spec stage 2): SwiftUI's own haptics (iOS 17), by
		// meaning (follow-up I8) - the light tick for a swipe and an unsave (android's StakHaptics.tick),
		// the medium confirm for a save (StakHaptics.confirm).
		.sensoryFeedback(.impact(weight: .light), trigger: feelTick)
		.sensoryFeedback(.impact(weight: .medium), trigger: feelSave)
		// P9 (owner pick, 2026-11-16): the swipe that reaches the daily goal (StakHaptics.success on android).
		.sensoryFeedback(.success, trigger: feelGoal)
	}

	/// The pill's 17u icon (1:1966): the filled bookmark for a save, the chip's outline one for an unsave; Daily goal
	/// done's full ring (P9; P12's Day 1 pill, whose ring filled, was removed by the owner on 2026-11-21).
	@ViewBuilder
	private func toastIcon(_ toast: DeckToast, _ u: CGFloat) -> some View {
		switch toast {
		case .saved:
			Image("IcSavedBookmark")
				.resizable()
				.frame(width: 17 * u, height: 17 * u)
		case .removed:
			Image("IcSaveBookmark")
				.resizable()
				.frame(width: 17 * u, height: 17 * u)
		case .goalDone:
			DeckToastRing()
				.frame(width: 17 * u, height: 17 * u)
		}
	}

	/// The pill's words; the goal's count comes from the plan (UserProfile.dailyGoal: 4 or 8).
	private func toastText(_ toast: DeckToast) -> String {
		switch toast {
		case .saved: return "Saved to My STAK"
		case .removed: return "Removed from My STAK"
		case .goalDone: return "Daily goal done: \(UserProfile.shared.dailyGoal) cards"
		}
	}
}

/// Discover's deck as its own view (I-03; owner ruling 2026-11-21, "All of them" to the lead's option 5, "only the card
/// you drag gets redrawn"; finish brief 5 M11): the queue slabs, the next card, the front card and the ghost, with the
/// drag, fly-off and promote that move them, moved here from DiscoverView as they were. Their state lives here, so a
/// drag frame runs this body alone - DiscoverView's header, ring, buttons and toast are not run again - and the cards
/// themselves are not run again while only their place, scale or opacity changes (FrontDeckCard's ==, `.equatable()`).
/// The toast and the haptics stay DiscoverView's, set through its bindings as before. Same cards, same motion, same
/// pixels at rest. Android's deck already moves its cards through Animatable offsets read in the layout and draw
/// phases (ui/discover/DiscoverScreen.kt), so a drag recomposes nothing there (no counterpart change).
private struct DeckStack: View {
	// Property order IS the memberwise-init argument order; the one call site (DiscoverView) passes them in this order.
	/// A tap on the front card opens its stock (DiscoverView's onLearnMore).
	let onLearnMore: (String) -> Void
	/// DiscoverView's toast and haptic triggers: a Save, an unsave and a committed swipe set them as they did there.
	@Binding var deckToast: DeckToast?
	@Binding var feelTick: Int
	@Binding var feelSave: Int
	@Binding var feelGoal: Int

	/// The run, as DiscoverView reads it (the same proxies; private wrapped state - not memberwise arguments).
	@ObservedObject private var session = DeckSession.shared
	/// Observed so a save (or an Unsave in My STAK) re-reads the cards on the deck.
	@ObservedObject private var holdings = MyStakHoldings.shared
	private var seen: Int {
		get { session.seen }
		nonmutating set { session.seen = newValue }
	}
	private var cursor: Int {
		get { session.cursor }
		nonmutating set { session.cursor = newValue }
	}
	/// This run's saves (DiscoverView's savedCards).
	private var savedCards: Set<String> {
		get { session.saved }
		nonmutating set { session.saved = newValue }
	}
	/// The cards still on the deck (DiscoverView's cards; the rule lives in cardsOnDeck).
	private var cards: [DeckCard] {
		cardsOnDeck(saved: session.saved, holdings: holdings)
	}

	/// The card at a run position over the cards still on the deck (the full design set when none are) - DiscoverView's
	/// card(at:).
	private func card(at position: Int) -> DeckCard {
		let pool = cards.isEmpty ? deck : cards
		return pool[((position % pool.count) + pool.count) % pool.count]
	}

	@State private var dragOffset: CGFloat = 0
	@State private var frontOpacity: Double = 1
	// Promote progress: 0 = the authored mid-slab geometry (1:1701,
	// y 36.39 / 313.14 wide), 1 = settled in the front slot.
	@State private var promote: CGFloat = 1
	// Swipes must NEVER be eaten (user, 2026-09-02, mirrors android): the
	// deck advances the moment a swipe commits and the swiped card flies
	// off as a non-interactive GHOST above the live deck - the finger
	// owns the new front card immediately, so any cadence lands.
	@State private var flyingCard: DeckCard? = nil
	@State private var flyOffset: CGFloat = 0
	@State private var flyFade: Double = 0
	@State private var flyGen = 0
	/// Reduce Motion: a swiped card fades where it is instead of flying off (I-09, finish brief 5). Private wrapped state
	/// - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	/// The front card's unscaled height, for its press dim's hit test (I-07). Private wrapped state - not a memberwise
	/// argument.
	@State private var frontCardHeight: CGFloat = 0
	/// The front card's press dim (I-07): pressed while a touch rests on the card, cleared once it moves into the swipe
	/// or when it started on the Save chip; back to idle as the touch ends or is cancelled. Private wrapped state - not a
	/// memberwise argument.
	@GestureState private var cardTouch = DeckCardTouch.idle

	/// The deck advances: the front card leaves and the next promotes - the swipe
	/// commit (from `committed` pt of travel) and the Save chip (from rest; user,
	/// 2026-09-08: a saved card must not stay on the deck) share it, so Save reads
	/// exactly like a swipe.
	/// M6 (owner ruling 2026-11-21, "All of them": item 7; finish brief 5): `speed` is the finger's release speed in points
	/// per second (down positive) and the card flies on at it, never slower than the authored 0.28 / 0.3 (DeckFling).
	/// I-09 (android's twin too): under Reduce Motion the card fades where it is instead of flying.
	private func advance(committed: CGFloat, speed: CGFloat = 0, saving: DeckCard? = nil) {
		let u = figmaUnit
		let flyTo: CGFloat = 500 * u
		let fly: Double = DeckFling.fly(remaining: flyTo - committed, speed: speed)
		let fade: Double = DeckFling.fade(fly: fly)
		let flies: Bool = !reduceMotion
		if seen >= deckSize - 1 {
			// The final card: the authored fly-off finishes
			// before the end-of-deck receipt lands (1:2330).
			if flies { withAnimation(.easeOut(duration: fly)) { dragOffset = flyTo } }
			withAnimation(.easeOut(duration: fade)) { frontOpacity = 0 }
			DispatchQueue.main.asyncAfter(deadline: .now() + fade) {
				// The save lands once the card has left, so the card flying off is the one saved.
				if let saving { MyStakHoldings.shared.add(saving.symbol) }
				seen += 1
				dragOffset = 0
				frontOpacity = 1
				promote = 1
			}
		} else {
			// The frame's card shuffle (1:1627), commit-first:
			// the swiped card becomes the ghost and the deck
			// advances NOW - a second swipe grabs the next
			// card even while the ghost is still flying.
			flyingCard = saving ?? card(at: cursor)
			flyGen += 1
			let gen = flyGen
			var reset = Transaction()
			reset.disablesAnimations = true
			withTransaction(reset) {
				flyOffset = committed
				flyFade = 1
				// A saved card leaves the pool now - the next card shifts into this cursor,
				// so only a swipe moves the cursor (Codex review, PR #167: AAPL was skipped).
				if let saving { MyStakHoldings.shared.add(saving.symbol) }
				seen += 1
				if saving == nil { cursor += 1 }
				dragOffset = 0
				// The new front takes over at the mid-slab geometry
				// the finger just revealed, then promotes forward.
				promote = 0
				// A velocity flick can commit before the crossfade
				// finished - pick the alpha up from the reveal.
				frontOpacity = Double(min(1, committed / (110 * u)))
			}
			DispatchQueue.main.async {
				// M6: on at the finger's speed (DeckFling); I-09: under Reduce Motion the ghost fades where it is.
				if flies { withAnimation(.easeOut(duration: fly)) { flyOffset = flyTo } }
				withAnimation(.easeOut(duration: fade)) { flyFade = 0 }
				withAnimation(.easeOut(duration: 0.2)) { promote = 1 }
				withAnimation(.easeOut(duration: 0.12)) { frontOpacity = 1 }
			}
			DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
				if gen == flyGen { flyingCard = nil }
			}
		}
	}

	/// Where the front card is in the deck's space - for its press dim's hit test (I-07): one card width at the promote's
	/// scale, centred, from its top edge down its own height.
	private func frontCardFrame(_ u: CGFloat) -> CGRect {
		let scale: CGFloat = 0.8947 + 0.1053 * promote
		let width: CGFloat = 350 * u * scale
		let top: CGFloat = 54.65 * u - 18.26 * u * (1 - promote) + dragOffset
		return CGRect(x: (350 * u - width) / 2, y: top, width: width, height: frontCardHeight * scale)
	}

	/// The front card's Save chip hit box in the deck's space (the template's art x 253-339, y 6-44): it takes its own
	/// press, so a touch there does not dim the card.
	private func frontChipFrame(_ u: CGFloat) -> CGRect {
		let card: CGRect = frontCardFrame(u)
		let scale: CGFloat = 0.8947 + 0.1053 * promote
		return CGRect(x: card.minX + 253 * u * scale, y: card.minY + 6 * u * scale, width: 86 * u * scale, height: 38 * u * scale)
	}

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		ZStack(alignment: .top) {
			// The authored deck (1:1627): the queued cards behind
			// are the DESIGNED ILLUSION — the exact authored
			// slabs, always (they give the illusion of a queue).
			// user, 2026-09-04 (DE-STAK 04 · Discover 1:1916): the
			// authored deck look wins - the baked exports, the next
			// card's own Save pill peeking at the top included.
			Image("DiscPeekTop")
				.resizable()
				.frame(width: 273.66 * u, height: 336.66 * u)
				.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
				.offset(x: 39 * u, y: 0)
			Image("DiscPeekMid")
				.resizable()
				.frame(width: 313.14 * u, height: 352.87 * u)
				.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
				.offset(x: 18 * u, y: 24 * u)
				.opacity(1 - min(1, max(0, dragOffset / (110 * u))))
			if seen < deckSize - 1 {
				// The design's queue is REAL cards (1:1701 = the next
				// card behind the front one - file metadata,
				// 2026-09-02): as the drag exposes the mid slab it
				// crossfades into the LIVE next card at the SAME
				// authored geometry, so the queue tells the truth.
				let next = card(at: cursor + 1)
				FrontDeckCard(card: next, onSave: {}, u: u, saved: savedCards.contains(next.symbol))
					// I-03: drawn again only when the card, the unit or its chip changes (FrontDeckCard's ==).
					.equatable()
					.scaleEffect(0.8947, anchor: .top)
					.opacity(min(1, max(0, dragOffset / (110 * u))))
					.offset(y: 36.39 * u)
					.allowsHitTesting(false)
			}
			let frontCard = card(at: cursor)
			// 1:1910 (prototype read 2026-10-07): Save keeps the card on the deck - the chip turns "Saved",
			// the toast shows, and the swipe moves on. Supersedes the 2026-09-08 "save reads like a swipe" rule.
			// Owner, 2026-11-15 ("i also want a user to unsave stock card"): a tap on the Saved chip
			// unsaves - the same Unsave as the stock page; the chip reads Save again, the card stays.
			FrontDeckCard(
				card: frontCard,
				onSave: { savedCards.insert(frontCard.symbol); deckToast = .saved; MyStakHoldings.shared.add(frontCard.symbol); feelSave += 1 },
				u: u,
				saved: savedCards.contains(frontCard.symbol),
				onUnsave: {
					savedCards.remove(frontCard.symbol)
					deckToast = .removed
					MyStakHoldings.shared.remove(frontCard.symbol); NewsSaves.shared.removeStories(ticker: frontCard.symbol)
					feelTick += 1
				}
			)
				// I-03: a drag frame moves, scales and fades it; its body runs again only when the card, the unit or the
				// chip changes (FrontDeckCard's ==).
				.equatable()
				// The height its press dim measures against (I-07), before the promote's scale.
				.background {
					GeometryReader { proxy in
						Color.clear
							.onAppear { frontCardHeight = proxy.size.height }
							.onChange(of: proxy.size.height) { _, height in frontCardHeight = height }
					}
				}
				// I-07 (owner ruling 2026-11-21, "All of them": item 6, "large cards on iPhone don't dim when
				// pressed"; M5 of finish brief 5): the card dims while pressed, as android's PressDim on it does -
				// held 100 ms for a quick tap, then eased back; a touch that moves into the swipe clears it at once,
				// and a touch on the Save chip dims the chip alone. The touch is read beside the swipe (below).
				.modifier(PressDimEffect(pressed: cardTouch == .pressed, cancelled: cardTouch == .cleared))
				.scaleEffect(0.8947 + 0.1053 * promote, anchor: .top)
				.opacity(frontOpacity)
				.offset(y: 54.65 * u - 18.26 * u * (1 - promote) + dragOffset)
				.onTapGesture { onLearnMore(frontCard.symbol) }
			if let ghost = flyingCard {
				// The swiped-away card flying off above the live
				// deck; input falls through to the front card.
				FrontDeckCard(card: ghost, onSave: {}, u: u, saved: savedCards.contains(ghost.symbol))
					// I-03: the flight moves and fades it; its body is not run again on the way (FrontDeckCard's ==).
					.equatable()
					.opacity(flyFade)
					.offset(y: 54.65 * u + flyOffset)
					.allowsHitTesting(false)
			}
		}
		.frame(maxWidth: .infinity)
		.frame(height: 484.65 * u, alignment: .top)
		.contentShape(Rectangle())
		.gesture(
			DragGesture()
				.onChanged { value in
					dragOffset = max(0, value.translation.height)
				}
				.onEnded { value in
					let committed = max(0, value.translation.height)
					// Commit on distance OR on a fling (the predicted
					// end folds velocity in) - a fast short flick
					// advances too, the Instagram rule (2026-09-02).
					let flung = value.predictedEndTranslation.height > 110 * u && committed > 20 * u
					// M6 (owner ruling 2026-11-21, "All of them": item 7): the finger's release speed (points per
					// second, down positive). It decides only how the card moves on; the commit rule stays the one above.
					let speed: CGFloat = value.velocity.height
					if committed > 110 * u || flung {
						advance(committed: committed, speed: speed)
						// P9 (owner pick, 2026-11-16): the pill this swipe earned - Daily goal done - in the
						// toast's slot (P12's Day 1 of a new account's streak: removed by the owner, 2026-11-21).
						let earned = session.takeToast()
						if let earned { deckToast = earned }
						// The swipe commits: one light tap (round 2 spec stage 2); the swipe that reaches the
						// daily goal plays success instead (P9).
						if earned == .goalDone { feelGoal += 1 } else { feelTick += 1 }
					} else {
						// M6: back to rest on M1's critically damped spring, keeping the finger's speed toward rest
						// (none past it) - it was .easeOut(0.18); android's tween(180) is the same spring now (I-11).
						withAnimation(StakSpring.settle(offset: committed, velocity: speed)) { dragOffset = 0 }
					}
				}
		)
		// The front card's press dim (I-07) reads the touch here, beside the swipe, so it never takes the
		// swipe's or the chip's touches (the practice deck's coaching reads its touch the same way).
		.simultaneousGesture(
			DragGesture(minimumDistance: 0)
				.updating($cardTouch) { value, touch, _ in
					touch = touch.next(start: value.startLocation, translation: value.translation, card: frontCardFrame(u), chip: frontChipFrame(u))
				}
		)
	}
}

/// The Daily goal done pill's 17u ring (P9; owner pick 2026-11-16): a 2u stroke (radius 7.5u), the #2A3346 track and a
/// full #69B3CA ring - Discover's deck-ring colours. (P12's Day 1 pill, which filled it over 400 ms, was removed by the
/// owner on 2026-11-21.)
private struct DeckToastRing: View {
	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		FillRing(progress: 1, lineWidth: 2 * u, track: Disc.divider, arc: Disc.teal)
	}
}

/// 44u progress ring — #2a3346 track + #69b3ca arc from 12 o'clock,
/// 4u round stroke inset 4u.
struct ProgressRing: View {
	let progress: CGFloat

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		ZStack {
			Circle()
				.stroke(Disc.divider, style: StrokeStyle(lineWidth: 4 * u, lineCap: .round))
			Circle()
				.trim(from: 0, to: progress)
				.stroke(Disc.teal, style: StrokeStyle(lineWidth: 4 * u, lineCap: .round))
				.rotationEffect(.degrees(-90))
				// Owner, 2026-11-21 ("Count swipes"): before any swipe the ring is empty - the track alone. A zero-length
				// arc with round caps could still leave a dot at 12 o'clock, so at 0 the arc is not drawn at all (android's
				// ProgressRing skips its drawArc at 0 the same way).
				.opacity(progress > 0 ? 1 : 0)
		}
		.padding(4 * u)
	}
}

/// The full-size front card (350u wide) with its live Save chip.
/// The deck's layer structure: every boundary in the frame is a
/// brightness step plus a thin dark rim (the authored exports carry
/// it). NVDA's dark chrome makes its own step; light-topped cards need
/// the rim — a tight dark seam hugging the edge — so the card reads as
/// its own layer over the queue in EVERY state.
/// Which message the deck's toast pill shows (owner, 2026-11-15). Mirrors android DeckToast.
private enum DeckToast {
	case saved
	case removed
	// P12's dayOne ("Day 1 of your streak") was removed by the owner on 2026-11-21.
	/// "Daily goal done: 4 cards" / "8 cards": the swipe that reaches the plan's goal (P9).
	case goalDone
}

/// Where the Discover front card's press dim stands for the touch on the deck (I-07; owner ruling 2026-11-21, item 6;
/// M5 of finish brief 5): `pressed` while a touch that started on the card rests there; `cleared` once it moves 10 pt -
/// the swipe's own start - or when it started off the card or on its Save chip, whose own press shows instead; back to
/// `idle` when the touch ends. Android's PressDim on the card gives the same three (Press, Cancel, Release).
private enum DeckCardTouch {
	case idle
	case pressed
	case cleared

	/// The state after this touch's latest move: a touch cleared stays cleared until it ends.
	func next(start: CGPoint, translation: CGSize, card: CGRect, chip: CGRect) -> DeckCardTouch {
		if self == .cleared { return .cleared }
		if !card.contains(start) || chip.contains(start) { return .cleared }
		if abs(translation.width) >= 10 || abs(translation.height) >= 10 { return .cleared }
		return .pressed
	}
}

private struct FrontDeckCard: View, Equatable {
	// Property order IS the memberwise-init argument order; every call site
	// goes card, onSave, u, saved[, showSave].
	let card: DeckCard
	let onSave: () -> Void
	let u: CGFloat
	var saved: Bool = false
	/// A card drawn without its Save chip. Unused since the rear stack went
	/// back to the authored exports (user, 2026-09-04, 1:1916) - every live
	/// card takes the default.
	var showSave = true
	/// A tap on the Saved chip (owner, 2026-11-15); nil keeps a saved chip inert. Added last:
	/// callers pass card, onSave, u, saved[, showSave][, onUnsave].
	var onUnsave: (() -> Void)? = nil

	/// I-03 (owner ruling 2026-11-21, "All of them": item 5; finish brief 5 M11): two of these draw the same card when
	/// the card, the unit, the chip's state and whether its Saved chip unsaves agree. The closures are left out - SwiftUI
	/// cannot compare them, and they only ever act on this same card - so the deck (`.equatable()`) does not run this
	/// body again on a frame that only moves the card. A new card, unit or chip state draws it again, with that render's
	/// closures.
	static func == (lhs: FrontDeckCard, rhs: FrontDeckCard) -> Bool {
		let sameChip: Bool = (lhs.onUnsave == nil) == (rhs.onUnsave == nil)
		let sameLook: Bool = lhs.u == rhs.u && lhs.saved == rhs.saved && lhs.showSave == rhs.showSave
		return lhs.card == rhs.card && sameLook && sameChip
	}

	var body: some View {
		DeckCardBody(card: card, onSave: onSave, u: u, saved: saved, showSave: showSave, onUnsave: onUnsave)
			.frame(width: 350 * u)
			.background { CardSeam(u: u) }
	}
}

/// Concentric 1pt rounded strokes reaching 6u out from the card edge,
/// #060b16 fading by 0.5·(1−t)² — mirrors the Kotlin drawBehind loop.
private struct CardSeam: View {
	let u: CGFloat

	var body: some View {
		let reach = 6 * u
		ZStack {
			ForEach(0..<Int(ceil(reach)), id: \.self) { i in
				let d = CGFloat(i)
				let t = d / reach
				RoundedRectangle(cornerRadius: 22 * u + d)
					.stroke(Color(argb: 0xFF060B16).opacity(0.5 * (1 - t) * (1 - t)), lineWidth: 1)
					.padding(-d)
			}
		}
	}
}

private struct DeckCardBody: View {
	let card: DeckCard
	let onSave: (() -> Void)?
	let u: CGFloat
	var saved: Bool = false
	/// False draws no chip and no hidden Save hit-target. Callers pass it after saved.
	var showSave = true
	/// The Saved chip's tap (owner, 2026-11-15). Declared last; callers pass it last.
	var onUnsave: (() -> Void)? = nil

	var body: some View {
		// A down move (▼, ↓ or "-") reads red, never in the gain green (owner, 2026-11-15; round 2
		// spec 1c). The authored cards are all up. Mirrors android DiscoverScreen.kt DeckCardBody.
		let changeDown = card.change.hasPrefix("\u{25BC}") || card.change.hasPrefix("\u{2193}") || card.change.hasPrefix("-")
		// The authored card template (1:1740, shared by all three designs):
		// art 340x229 at y4, overlay at 258 -> gap 25.
		VStack(spacing: 25 * u) {
			ZStack(alignment: .topTrailing) {
				Image(card.art)
					.resizable()
					.scaledToFill()
					.frame(width: 340 * u, height: 229 * u)
					.background(card.artBg)
					.clipShape(RoundedRectangle(cornerRadius: 18 * u))
				if showSave {
					// Every card draws the chip live at the template's authored
					// spot (art x264 y6); once saved it reads "Saved" with the filled
					// glyph (1:1910 / 1:2042). The NVDA art is the chip-less export of 1:1910.
					SaveChip(u: u, saved: saved)
						.padding(.top, 6 * u)
						.padding(.trailing, 4 * u)
						// The hit box below speaks for the chip (round 2 spec stage 2): read once, as a button.
						.accessibilityHidden(true)
				}
				// The chip toggles (owner, 2026-11-15): Save saves; Saved unsaves where the host passes
				// onUnsave. Mirrors android DiscoverScreen.kt DeckCardBody.
				if showSave, let chipTap = saved ? onUnsave : onSave {
					Button(action: chipTap) {
						Color.clear.frame(width: 86 * u, height: 38 * u)
					}
					.buttonStyle(.pressDim)
					// Screen readers (owner, 2026-11-15; round 2 spec stage 2): the clear hit box says what the
					// chip shows, and what a double tap does - android's onClickLabel (follow-up I14). No pixel changes.
					.accessibilityLabel(saved ? "Saved" : "Save")
					.accessibilityHint(saved ? "Remove from My STAK" : "Save to My STAK")
					.padding(.top, 2 * u)
					.padding(.trailing, 6 * u)
				}
			}
			VStack(alignment: .leading, spacing: 19 * u) {
				VStack(alignment: .leading, spacing: 8 * u) {
					Text(card.ticker)
						.font(StakFont.geist(10 * u))
						.stakLineHeight(13 * u, size: 10 * u, face: .geist)
						.foregroundStyle(Disc.muted)
					// Hard one sentence (owner, 2026-11-15): live data can never stack text on a
					// deck card; the authored headlines already fit (Components/CopyLimits.swift).
					Text(CopyLimits.hardSentence(card.headline, maxChars: CopyLimits.headlineMaxChars))
						.font(StakFont.geist(16 * u))
						.stakLineHeight(23 * u, size: 16 * u, face: .geist)
						.foregroundStyle(Color.white)
					HStack(alignment: .bottom, spacing: 9 * u) {
						Text(card.price)
							.font(StakFont.sora(20 * u, .semiBold))
							.stakLineHeight(25 * u, size: 20 * u, face: .sora)
							.foregroundStyle(Color.white)
						Text(card.change)
							.font(StakFont.geist(11 * u, .medium))
							.stakLineHeight(14 * u, size: 11 * u, face: .geist)
							.foregroundStyle(changeDown ? Disc.red : Disc.green)
							.padding(.bottom, 2 * u)
					}
				}
				HStack(alignment: .center, spacing: 8 * u) {
					Text("TIP")
						.font(StakFont.geist(10 * u, .medium))
						.tracking(0.9 * u)
						.foregroundStyle(Disc.teal)
					// The tip keeps its one authored line (owner, 2026-11-15; CopyLimits.swift).
					Text(CopyLimits.capped(card.tip, maxChars: CopyLimits.tipMaxChars))
						.font(StakFont.geist(11 * u))
						.stakLineHeight(15 * u, size: 11 * u, face: .geist)
						.foregroundStyle(Disc.body)
						.frame(maxWidth: .infinity, alignment: .leading)
				}
				.padding(.horizontal, 12 * u)
				.padding(.vertical, 9 * u)
				.background(Disc.tealTint, in: RoundedRectangle(cornerRadius: 10 * u))
			}
			.padding(.horizontal, 18 * u)
			.padding(.bottom, 16 * u)
		}
		.padding(.top, 4 * u)
		.padding(.bottom, 4 * u)
		.frame(maxWidth: .infinity)
		.background(
			LinearGradient(colors: [card.cardTop, Color(argb: 0xFF0C1526)], startPoint: .top, endPoint: .bottom),
			in: RoundedRectangle(cornerRadius: 22 * u)
		)
	}
}

/// rgba(255,255,255,0.15) Save pill with the small bookmark — 72x30 at
/// the template's authored spot.
private struct SaveChip: View {
	let u: CGFloat
	/// The 1:2042 "Saved" state (filled #D9D9D9 glyph). Declared last - memberwise order.
	var saved = false

	var body: some View {
		HStack(spacing: 6 * u) {
			Text(saved ? "Saved" : "Save")
				.font(StakFont.geist(12 * u, .medium))
				.foregroundStyle(Color.white)
			// The pill's own glyph (1:2050): 12 box, 8x10 bookmark, #AEAEAE stroke 1 -
			// not the hero's dark #0A1020 export (user crop, 2026-09-04).
			Image(saved ? "IcDeckSavedBookmark" : "IcSaveBookmark")
				.resizable()
				.frame(width: 12 * u, height: 12 * u)
		}
		.padding(.horizontal, 13 * u)
		.padding(.vertical, 7 * u)
		.background(Disc.saveChipBg, in: RoundedRectangle(cornerRadius: 16 * u))
	}
}

/// 16x8 down-chevron: the authored export (1:1777) is a 2-wide #5C6B85
/// round stroke M2 1 L8 7 L14 1 - exact-design audit 2026-09-04.
private struct GestureChevron: View {
	let u: CGFloat

	var body: some View {
		ChevronShape()
			.stroke(Disc.faint, style: StrokeStyle(lineWidth: 2 * u, lineCap: .round, lineJoin: .round))
			.frame(width: 16 * u, height: 8 * u)
	}
}

private struct ChevronShape: Shape {
	func path(in rect: CGRect) -> Path {
		let px = rect.width / 16
		var p = Path()
		p.move(to: CGPoint(x: 2 * px, y: 1 * px))
		p.addLine(to: CGPoint(x: 8 * px, y: 7 * px))
		p.addLine(to: CGPoint(x: 14 * px, y: 1 * px))
		return p
	}
}

/// Discover · End of deck (CHINEDU 1:2330) — receipt stats + CTAs.
private struct EndOfDeck: View {
	let onPracticeBuySaves: () -> Void
	let onReviewSaves: () -> Void
	let onSwipeAgain: () -> Void
	// Codex audit (2026-09-04): this run's real counts - 1:2330 authored
	// 12 / 7 / 2 as sample figures. Declared after the closures (memberwise
	// order); DiscoverView passes them last.
	var seen = 0
	var saved = 0
	var bought = 0
	/// No replay when every card is saved (Codex review, PR #167).
	var canReplay = true

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		VStack(spacing: 0) {
			// Authored column (1:2330): title 190, stats 274, CTA 396, swipe 577.
			Spacer().frame(height: 34 * u)
			Text("Deck complete")
				.font(StakFont.sora(22 * u, .semiBold))
				.foregroundStyle(Disc.brightInk)
				.accessibilityAddTraits(.isHeader)
			Spacer().frame(height: 8 * u)
			// Authored copy (1:2330) - the twelve-card run reads it literally
			// (user, 2026-09-04, 1:1916).
			Text("Twelve cards, twelve signals. Your taste graph got smarter.")
				.font(StakFont.geist(12 * u))
				.foregroundStyle(Disc.muted)
			Spacer().frame(height: 32 * u)
			HStack(spacing: 10 * u) {
				statTile("Seen", "\(seen)", u)
				statTile("Saved", "\(saved)", u)
				statTile("Bought", "\(bought)", u)
			}
			Spacer().frame(height: 52 * u)
			SheetCta(text: "Practice buy your saves", action: onPracticeBuySaves)
			Spacer().frame(height: 9 * u)
			// Grouped: a ViewBuilder block takes ten children at most (Swift 5.9).
			Group {
				// Authored (1:2330): Review saves -> My STAK Overview, Instant.
				Button(action: onReviewSaves) {
					Text("Review saves in My STAK")
						.font(StakFont.sora(13 * u))
						.foregroundStyle(Disc.muted)
						.frame(maxWidth: .infinity)
						.frame(height: 52 * u)
						.overlay(RoundedRectangle(cornerRadius: 6 * u).strokeBorder(Color(argb: 0x54343B4F), lineWidth: 0.36 * u))
				}
				.buttonStyle(.pressDim)
				Spacer().frame(height: 14 * u)
				Text("A new deck lands tomorrow with your morning brief.")
					.font(StakFont.geist(10 * u))
					.foregroundStyle(Disc.muted)
				Spacer().frame(height: 40.5 * u)
				if canReplay {
					Button(action: onSwipeAgain) {
						Text("Swipe today’s deck again")
							.font(StakFont.sora(13 * u))
							.foregroundStyle(Disc.muted)
							.frame(maxWidth: .infinity)
							.frame(height: 32 * u)
					}
					.buttonStyle(.pressDim)
				}
			}
		}
		.padding(.horizontal, 20 * u)
	}

	private func statTile(_ label: String, _ value: String, _ u: CGFloat) -> some View {
		VStack(spacing: 4 * u) {
			Text(label)
				.font(StakFont.geist(10 * u))
				.foregroundStyle(Disc.muted)
			Text(value)
				.font(StakFont.sora(20 * u, .semiBold))
				.foregroundStyle(Disc.brightInk)
		}
		.frame(width: 110 * u)
		.padding(.horizontal, 10 * u)
		.padding(.vertical, 14 * u)
		.background(Disc.sheetBg, in: RoundedRectangle(cornerRadius: 12 * u))
	}
}

// MARK: - Practice-buy sheets (1:1970 Buy / 85:1205 Order filled)

/// Shared sheet scaffold — 45% #0a1020 scrim + r24 #181f30 sheet.
/// M3 + M4 (owner ruling 2026-11-21, "All of them": items 14 and 9; finish brief 5): it rises and falls with its host's
/// SheetMotion.transition, the scrim following it, and a pull on its handle or body moves it; let go past the line, it
/// runs `onPullClose` (Components/SheetMotion.swift). Mirrors android SheetScaffold (sheetScrim, sheetSurface).
struct SheetScaffold<Content: View>: View {
	let onDismiss: () -> Void
	/// M4: what a pull let go past the line runs, with how far down the sheet was (0-1) - DiscoverBuyFlow, the one
	/// caller, closes the state on show the way its own Close/Back does. Declared before the content: the caller passes
	/// it - memberwise order.
	let onPullClose: (CGFloat) -> Void
	@ViewBuilder let content: Content

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit
	/// M4: the finger's hold on the surface. Private wrapped state - not a memberwise argument.
	@State private var pull = SheetPull()

	var body: some View {
		let u = figmaUnit
		ZStack(alignment: .bottom) {
			// Authored ticket scrim rgba(0,0,0,0.6) (1:2158).
			Color(argb: 0x99000000)
				.ignoresSafeArea()
				// M3: it fades in and out with the sheet and lightens as a pull takes the sheet down.
				.sheetScrim(pull)
				.onTapGesture(perform: onDismiss)
			// The sheet surface is hit-testable (opaque background), so a tap inside it never reaches the
			// scrim's dismiss - android SheetScaffold swallows it explicitly (reconfirmation walk 2026-10-07).
			VStack(spacing: 0) {
				// Authored (1:2159): handle at y10–14, title at y32 — 18 below
				// the rect after the 10 top padding.
				RoundedRectangle(cornerRadius: 2 * u)
					.fill(Disc.divider)
					.frame(width: 40 * u, height: 4 * u)
					.padding(.bottom, 18 * u)
				content
			}
			.padding(.horizontal, 20 * u)
			.padding(.top, 10 * u)
			.padding(.bottom, 30 * u)
			.frame(maxWidth: .infinity)
			.background(Disc.sheetBg, in: UnevenRoundedRectangle(topLeadingRadius: 24 * u, topTrailingRadius: 24 * u))
			// Keyboard-safe (owner, 2026-11-15; round 2 spec 1e): the sheet still runs under the home
			// indicator (the 30 pad includes it), but the Custom field's keyboard lifts it, so the field
			// and Confirm stay above the keys. Nothing moves while the keyboard is down. Mirrors android
			// SheetScaffold (imePadding).
			.ignoresSafeArea(.container, edges: .bottom)
			// M3 + M4: the rise and fall by its own height, the pull, the return.
			.sheetSurface($pull, fill: Disc.sheetBg, onPullClose: onPullClose)
		}
	}
}

/// Stock row used by the ticket sheets — teal-tinted, badge + price + change.
struct SheetStockRow: View {
	let spec: BuySpec

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		let changeDown: Bool = spec.change.hasPrefix("\u{25BC}") || spec.change.hasPrefix("\u{2193}") || spec.change.hasPrefix("-")
		HStack(spacing: 12 * u) {
			ZStack {
				Circle().fill(Disc.chipBg)
				Text(spec.badge)
					.font(StakFont.sora(15 * u, .semiBold))
					.foregroundStyle(Disc.badgeInk)
			}
			.frame(width: 38 * u, height: 38 * u)
			VStack(alignment: .leading, spacing: 2 * u) {
				Text(spec.name)
					.font(StakFont.geist(13 * u, .medium))
					.foregroundStyle(Color.white)
				Text(spec.priceLine)
					.font(StakFont.geist(10 * u))
					.foregroundStyle(Disc.muted)
			}
			.frame(maxWidth: .infinity, alignment: .leading)
			Text(spec.change)
				.font(StakFont.geist(12 * u, .medium))
				// A down move (▼, ↓ or "-") reads red, never in the gain green - the shared rule (owner,
				// 2026-11-15; round 2 spec 1c, follow-up I15). Mirrors android NvdaStockRow's moveColor.
				.foregroundStyle(changeDown ? Disc.red : Disc.green)
		}
		.padding(.horizontal, 14 * u)
		.padding(.vertical, 12 * u)
		.background(Disc.tealTint, in: RoundedRectangle(cornerRadius: 6 * u))
	}
}

struct SheetCta: View {
	let text: String
	let action: () -> Void

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		Button(action: action) {
			Text(text)
				.font(StakFont.geist(14 * u, .medium))
				.foregroundStyle(Color.white)
				.frame(maxWidth: .infinity)
				.frame(height: 52 * u)
				// Authored drop shadow (85:1394 Inspect): dy 12.28, blur 12.28,
				// #52AAC7 at 9% — the same glow the deck's Practice buy carries.
				.background {
					RoundedRectangle(cornerRadius: 6 * u)
						.fill(Color(argb: 0xFF52AAC7))
						.opacity(0.09)
						.blur(radius: 12.28 * u)
						.offset(y: 12.28 * u)
				}
				.background(discCtaGradient, in: RoundedRectangle(cornerRadius: 6 * u))
				.overlay(RoundedRectangle(cornerRadius: 6 * u).strokeBorder(Disc.ctaBorder, lineWidth: 0.36 * u))
		}
		.buttonStyle(.pressDim)
	}
}

struct SheetSecondary: View {
	let text: String
	let action: () -> Void

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		Button(action: action) {
			Text(text)
				.font(StakFont.sora(14 * u))
				.foregroundStyle(Disc.muted)
				.frame(maxWidth: .infinity)
				.frame(height: 52 * u)
				// 1:2197 authors NO fill - the render's lighter band under Confirm is
				// the CTA's own glow (exact-design audit 2026-09-04); hairline only.
				.contentShape(Rectangle())
				.overlay(RoundedRectangle(cornerRadius: 6 * u).strokeBorder(Color(argb: 0x54343B4F), lineWidth: 0.36 * u))
		}
		.buttonStyle(.pressDim)
	}
}

/// "Buy …?" practice ticket (frame 1:1970, sheet 1:2159) — content only;
/// DiscoverBuyFlow hosts the ONE scaffold both ticket and receipt share.
/// The authored pills' stakes (1:1970); index 4 is Custom.
private let practicePillAmounts: [Double] = [10, 25, 50, 100]

struct PracticeBuySheet: View {
	let spec: BuySpec
	let onConfirm: () -> Void
	let onDismiss: () -> Void
	/// 1:1970 authors "Not yet"; the Simulate ticket (1:4232) authors "Back".
	var secondary: String = "Not yet"
	/// Codex audit (2026-09-04): the chosen stake. DiscoverBuyFlow owns it
	/// (the receipt reads the same figures) and hands `spec` back already
	/// AT this amount. Declared last - memberwise order; the call site
	/// passes them last.
	var amount: Double = 25
	var onAmount: (Double) -> Void = { _ in }
	/// Shared league (2026-11-16; design 11.2): a live account's order is out to the server - Confirm rests in its
	/// gated half-strength look and takes no taps. Declared last - memberwise order.
	var placing: Bool = false

	@State private var selected = 1   // the authored $25 pill (1:1970); DiscoverBuyFlow opens at 25
	@State private var customText = ""
	/// The Custom field's keyboard (owner, 2026-11-15; round 2 spec 1e): picking Custom focuses the
	/// field; the keyboard's Done and Confirm clear it. Mirrors android DiscoverScreen.kt
	/// (FocusRequester, ImeAction.Done).
	@FocusState private var customFocused: Bool

	/// A pill selects its stake; Custom re-applies whatever valid amount
	/// its field already holds (else the last pill value stands).
	private func pick(_ i: Int) {
		// A preset above the cash on hand is refused and does not become the selection
		// (Codex review, PR #166); Custom re-applies whatever valid amount its field holds.
		if i < practicePillAmounts.count {
			let value = practicePillAmounts[i]
			if value <= PaperPortfolio.shared.cash { selected = i; onAmount(value) }
		} else {
			selected = i
			applyCustom()
			// The field appears with this pick: focus it once it is in the hierarchy (NewsView's search precedent).
			DispatchQueue.main.async { customFocused = true }
		}
	}

	/// Codex audit (2026-09-04): a typed stake counts once it parses to > 0
	/// and <= the cash available (PaperPortfolio; $8,800 seeded); anything
	/// else leaves the last pill value standing.
	private func applyCustom() {
		let raw = customText
			.replacingOccurrences(of: "$", with: "")
			.replacingOccurrences(of: ",", with: "")
			.trimmingCharacters(in: .whitespaces)
		// Custom publishes its field's value, or NO amount (0) until a valid one is
		// typed - never the preset it replaced (Codex review, PR #167).
		if let value = Double(raw), value > 0, value <= PaperPortfolio.shared.cash { onAmount(value) } else { onAmount(0) }
	}

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		// Confirm only with a stake the cash covers (Codex review, PR #167) - and, for a live account, one the server
		// takes: at least its minimum buy, $1.00 (LeagueOrders; design 9.12; finish brief 2, A9/I13). Under it the
		// order would be refused with 400 invalid_amount, and Custom can type less. The persona and a local account
		// are gated as before.
		let confirmable: Bool = PaperPortfolio.shared.canBuy(amount) && !placing && LeagueOrders.confirmable(live: League.shared.isLive, amount: amount)
		Group {
			VStack(alignment: .leading, spacing: 14 * u) {
				Text(spec.title)
					.font(StakFont.sora(18 * u, .semiBold))
					.foregroundStyle(Color.white)
					.accessibilityAddTraits(.isHeader)
				SheetStockRow(spec: spec)
				// The authored 14 column gap alone (1:1970 / 1:4232): the old +1 / +1.5
				// ink nudges predate the full line boxes (mirrors Android, 2026-09-05).
				Text("Your paper stake starts at today’s price and tracks the real move live, in either direction.")
					.font(StakFont.geist(12 * u))
					.stakLineHeight(18 * u, size: 12 * u, face: .geist)
					.foregroundStyle(Disc.body)
				VStack(alignment: .leading, spacing: 12 * u) {
					HStack(spacing: 6 * u) {
						Text("Cash available")
							.font(StakFont.geist(12 * u))
							.foregroundStyle(Disc.muted)
						Text(spec.cashBefore)
							.font(StakFont.geist(12 * u, .medium))
							.foregroundStyle(Disc.brightInk)
					}
					HStack(spacing: 8 * u) {
						ForEach(Array(["$10", "$25", "$50", "$100", "Custom"].enumerated()), id: \.offset) { i, label in
							let sel = i == selected
							Button { pick(i) } label: {
								Text(label)
									.font(StakFont.geist(12 * u, .medium))
									.foregroundStyle(sel ? Disc.amountSelInk : Disc.amountInk)
									.frame(maxWidth: .infinity)
									.padding(.vertical, 8 * u)
									.background(sel ? Disc.amountSelBg : Disc.amountBg, in: RoundedRectangle(cornerRadius: 10 * u))
									.overlay(
										RoundedRectangle(cornerRadius: 10 * u)
											.strokeBorder(sel ? Disc.amountSelBorder : Disc.amountBorder, lineWidth: sel ? 0.5 * u : 1 * u)
									)
							}
							.buttonStyle(.pressDim)
						}
					}
					if selected == 4 {
						// Codex audit (2026-09-04): Custom opens an inline amount
						// field directly under the pills (1:1970 authors the pill
						// only - its visuals stay as authored). Field chrome = the
						// pill palette: amountBg fill, amountSelBorder rim.
						HStack(spacing: 4 * u) {
							Text("$")
								.font(StakFont.geist(12 * u, .medium))
								.foregroundStyle(Disc.amountInk)
							TextField("0.00", text: $customText)
								.keyboardType(.decimalPad)
								.focused($customFocused)
								// Digits and one point, nine characters at most (mirrors android).
								.onChange(of: customText) { _, new in
									let clean = String(new.filter { $0.isNumber || $0 == "." }.prefix(9))
									if clean != new { customText = clean }
								}
								.textFieldStyle(.plain)
								.font(StakFont.geist(12 * u, .medium))
								.foregroundStyle(Disc.amountInk)
								// The decimal pad has no return key: a Done above the keys clears the focus (owner,
								// 2026-11-15; round 2 spec 1e). System keyboard chrome keeps the system button.
								.toolbar {
									ToolbarItemGroup(placement: .keyboard) {
										Spacer()
										Button("Done") { customFocused = false }
									}
								}
						}
						.padding(.horizontal, 12 * u)
						.padding(.vertical, 8 * u)
						.background(Disc.amountBg, in: RoundedRectangle(cornerRadius: 10 * u))
						.overlay(RoundedRectangle(cornerRadius: 10 * u).strokeBorder(Disc.amountSelBorder, lineWidth: 0.5 * u))
						.onChange(of: customText) { applyCustom() }
					}
				}
				// Authored: chips → shares line is a 24 gap (14 + 10).
				HStack(alignment: .bottom, spacing: 6 * u) {
					Text("You get")
						.font(StakFont.geist(12 * u))
						.foregroundStyle(Disc.muted)
					Text(spec.shares)
						.font(StakFont.sora(15 * u, .semiBold))
						.foregroundStyle(Disc.brightInk)
					Text("shares of \(spec.symbol)")
						.font(StakFont.geist(12 * u))
						.foregroundStyle(Disc.muted)
				}
				.frame(maxWidth: .infinity)
				.padding(.top, 10 * u)
				VStack(spacing: 16 * u) {
					// Confirm only with a stake the cash covers (Codex review, PR #167) and, live, the server takes
					// (`confirmable` above). It also drops the Custom field's keyboard (owner, 2026-11-15; spec 1e).
					SheetCta(text: "Confirm practice buy", action: { customFocused = false; onConfirm() })
						.disabled(!confirmable)
						.opacity(confirmable ? 1 : 0.5)
					SheetSecondary(text: secondary, action: onDismiss)
				}
			}
		}
	}
}

/// "Order filled" receipt (frame 85:1205, sheet 85:1394) — content only;
/// DiscoverBuyFlow hosts the ONE scaffold both ticket and receipt share.
struct OrderFilledSheet: View {
	let spec: BuySpec
	let onDismiss: () -> Void
	var primary: String = "View in My STAK"
	var secondary: String = "Keep exploring"
	/// Authored per-CTA exits (85:1205); nil falls back to onDismiss.
	var onPrimary: (() -> Void)? = nil
	var onSecondary: (() -> Void)? = nil

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		Group {
			VStack(spacing: 14 * u) {
				Image("IcSheetCheck")
					.resizable()
					.frame(width: 47 * u, height: 47 * u)
				Text("Order filled")
					.font(StakFont.sora(18 * u, .semiBold))
					.foregroundStyle(Color.white)
					.accessibilityAddTraits(.isHeader)
				SheetStockRow(spec: spec)
				// Authored status line (85:1407): Geist 12 / lh 18, left-aligned, 14 below
				// the stock row - exact-design audit 2026-09-04 (was 14).
				Text("Filled instantly · paper order")
					.font(StakFont.geist(12 * u))
					.stakLineHeight(18 * u, size: 12 * u, face: .geist)
					.foregroundStyle(Disc.body)
					.frame(maxWidth: .infinity, alignment: .leading)
				HStack(spacing: 6 * u) {
					Text("Cash available")
						.font(StakFont.geist(12 * u))
						.foregroundStyle(Disc.muted)
					Text(spec.cashAfter)
						.font(StakFont.geist(12 * u, .medium))
						.foregroundStyle(Disc.brightInk)
					Spacer()
				}
				HStack(alignment: .bottom, spacing: 6 * u) {
					Text("You now hold")
						.font(StakFont.geist(12 * u))
						.foregroundStyle(Disc.muted)
					Text(spec.shares)
						.font(StakFont.sora(15 * u, .semiBold))
						.foregroundStyle(Disc.brightInk)
					Text("shares of \(spec.symbol)")
						.font(StakFont.geist(12 * u))
						.foregroundStyle(Disc.muted)
				}
				.frame(maxWidth: .infinity)
				// Authored ticket (85:1408): Cash row 0-16, Shares line at 40 -> a 24 gap.
				.padding(.top, 10 * u)
				VStack(spacing: 16 * u) {
					SheetCta(text: primary, action: onPrimary ?? onDismiss)
					SheetSecondary(text: secondary, action: onSecondary ?? onDismiss)
				}
			}
		}
	}
}

/// "Couldn't place that trade" (Chinedu_Mobile 1:6036 · Practice buy · Failed, 2026-10-07): the
/// title, the red "Order not placed" line, the stock row, the reassurance, Try again (back to the
/// ticket) and Not now (close). Same 14 rhythm as the other sheets. A live account's refused sell
/// shows it too (SellFlowHost; owner, 2026-11-16, decision O5). Mirrors android OrderFailedContent.
struct OrderFailedSheet: View {
	let spec: BuySpec
	let onTryAgain: () -> Void
	let onNotNow: () -> Void
	/// The server refused the order because the US market is closed (owner, 2026-11-16; decision O3: orders are
	/// blocked while it is closed, no extended-hours fills): the reassurance says when orders open instead of
	/// "Prices are refreshing". Declared last - memberwise order.
	var marketClosed: Bool = false

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		let reassurance: String = marketClosed ? "The market is closed. Orders open at 9:30 ET." : "Prices are refreshing. Your paper cash wasn’t touched."
		VStack(alignment: .leading, spacing: 14 * u) {
			Text("Couldn’t place that trade")
				.font(StakFont.sora(18 * u, .semiBold))
				.foregroundStyle(Color.white)
				.accessibilityAddTraits(.isHeader)
			Text("Order not placed")
				.font(StakFont.geist(12 * u))
				.foregroundStyle(Color(argb: 0xFFE5484D))
			SheetStockRow(spec: spec)
			Text(reassurance)
				.font(StakFont.geist(12 * u))
				.stakLineHeight(18 * u, size: 12 * u, face: .geist)
				.foregroundStyle(Disc.body)
				.frame(maxWidth: .infinity, alignment: .leading)
			VStack(spacing: 16 * u) {
				SheetCta(text: "Try again", action: onTryAgain)
				SheetSecondary(text: "Not now", action: onNotNow)
			}
		}
		.frame(maxWidth: .infinity, alignment: .leading)
	}
}

/// Buy → Order-filled flow, reused by the Stock Detail page. Authored
/// SMART_ANIMATE 350 (ticket 1:1970 -> receipt 85:1205; the same component
/// backs 1:3423 -> 71:949 and 1:4232 -> 85:895): ONE sheet stays put while
/// its content cross-fades and its height eases to the receipt's - the whole sheet now, as each change of state runs
/// in the 350 ms ease-out (I-06 of finish brief 5; android's SizeTransform(tween(350, EaseOut))).
/// M3 + M4 (owner ruling 2026-11-21, "All of them": items 14 and 9; finish brief 5): every close the sheet makes - the
/// scrim, Not yet / Back, Not now, Keep exploring / Done, a pull past the line - slides it down (SheetMotion.exit, the
/// rest of that curve after a pull), as android's SheetHost does; the hosts' closes only change their state. The exits
/// that ride out with their page (View in My STAK, View portfolio) are the hosts' own, as before.
struct DiscoverBuyFlow: View {
	let spec: BuySpec
	let onClose: () -> Void
	var filledPrimary: String = "View in My STAK"
	var filledSecondary: String = "Keep exploring"
	var ticketSecondary: String = "Not yet"
	/// Authored per-CTA exits; nil falls back to onClose.
	var onFilledPrimary: (() -> Void)? = nil
	var onFilledSecondary: (() -> Void)? = nil
	var onTicketSecondary: (() -> Void)? = nil
	/// Codex audit (2026-09-04): fired exactly once when the order fills -
	/// the shell's DISCOVER flow counts it for the receipt (1:2330).
	/// Declared before `leaving` - memberwise order; MainTabsView passes it there.
	var onFilled: () -> Void = {}
	/// The sheet has begun to close (lead, 2026-11-22; finish brief 5e, I3 - the twin of android's review fix G1,
	/// ui/components/SheetMotion.kt SheetHost: "A sheet on its way out takes no touch"). The slide down (M3) carries
	/// Confirm under the spot of Not yet / Back, so a second tap could place the practice buy from a sheet that is
	/// leaving; whether a view inside a removal transition still takes a tap is the Mac's to show, so the flag closes
	/// it in logic. The HOST owns it - the view that shows and hides this flow, which outlives the sheet: this flow sets
	/// it where one of its closes begins (closing, pullClose), the host clears it where it opens the sheet again, and
	/// while it is set Confirm places no order, the receipt's primary goes nowhere and the sheet's controls take no
	/// touch. An exit that rides out with its page (View in My STAK, View portfolio) sets nothing and keeps its
	/// controls. Declared last, with no default, so no host can leave it out - memberwise order.
	@Binding var leaving: Bool

	@State private var filled = false
	/// 11 · States - Practice buy · Failed (Chinedu_Mobile 1:6036, 2026-10-07): an order the ledger refused.
	@State private var failed = false
	/// Codex audit (2026-09-04): the chosen stake - both sheets read the
	/// ticket AT this amount, so "You get", the cash after and "You now
	/// hold" agree (1:1970 / 85:1205).
	@State private var amount: Double = 25
	/// Codex audit (2026-09-04): the cash on hand when the ticket opened -
	/// read once, so the receipt's cash after (85:1205) holds still after
	/// the buy lands in PaperPortfolio.
	@State private var cashAtOpen: Double = PaperPortfolio.shared.cash
	/// Shared league (2026-11-16; design 11.2): a live account's order is out to the server.
	@State private var placing = false
	/// The server's fill - the receipt's price and cash after.
	@State private var fill: LeagueOrderResult? = nil
	/// The ticket's live quote: the price and the day's move in percent; nil until it arrives.
	@State private var quotePrice: Double? = nil
	@State private var quoteChange: Double? = nil
	/// One id per ticket: a retry of the same confirm replays on the server and never fills twice (design 9.4).
	@State private var orderId = UUID().uuidString
	/// The server's refusal was a closed market (decision O3): the failed sheet says when orders open.
	@State private var marketClosed = false

	var body: some View {
		let live = ticket()
		SheetScaffold(onDismiss: closing(onClose), onPullClose: { fraction in pullClose(fraction) }) {
			ZStack(alignment: .top) {
				if failed {
					OrderFailedSheet(spec: live, onTryAgain: { withAnimation(.easeOut(duration: 0.35)) { failed = false } }, onNotNow: closing(onClose), marketClosed: marketClosed)
						.transition(.opacity)
				} else if !filled {
					// Codex audit (2026-09-04): every host (Discover, Simulate, Stock
					// Detail) fills through here, so the paper buy lands once, before
					// the host's onFilled.
					PracticeBuySheet(
						spec: live,
						onConfirm: {
							// `leaving` (finish brief 5e, I3; G1's twin): no order from a sheet that has begun to close.
							guard !filled, !placing, !leaving else { return }
							// Shared league (owner, 2026-11-16; design 11.2): a live account's order fills on the
							// server at the live price - Confirm dims while it is out; the answer is the receipt, or
							// the failed sheet (1:6036) for a refusal (a closed market, no live price, cash).
							if League.shared.isLive {
								placing = true
								League.shared.buy(symbol: spec.symbol, amount: amount, orderId: orderId) { outcome in
									placing = false
									switch outcome {
									case .filled(let result):
										fill = result
										// The order filled: whatever this ticket sends next is another order and takes a
										// new id, so one sheet can never replay this fill for a second order (finish
										// brief 2, I15; android OrderIds.next). A refusal keeps the id for Try again.
										orderId = UUID().uuidString
										onFilled()
										withAnimation(.easeOut(duration: 0.35)) { filled = true }
									case .refused(let code):
										// The market is closed (owner, 2026-11-16; decision O3): the sheet says when orders
										// open. Every other refusal keeps the authored line.
										marketClosed = code == "market_closed"
										withAnimation(.easeOut(duration: 0.35)) { failed = true }
									}
								}
								return
							}
							let placed: Bool
							if !PaperPortfolio.shared.canBuy(amount) {
								placed = false
							} else {
								PaperPortfolio.shared.buy(spec, amount: amount); onFilled(); placed = true
							}
							// Practice buy · Failed (1:6036): the ledger would not take the order - the cash is untouched.
							// I-06: the whole sheet eases into the next state's height.
							withAnimation(.easeOut(duration: 0.35)) {
								if placed { filled = true } else { failed = true }
							}
						},
						onDismiss: closing(onTicketSecondary ?? onClose), secondary: ticketSecondary, amount: amount, onAmount: { amount = $0 }, placing: placing
					)
						.transition(.opacity)
				} else {
					// Review (2026-09-04): "You now hold" is the FULL holding after the
					// buy - a top-up shows the position's shares, not the ticket's.
					let held = PaperPortfolio.shared.pickSpec(spec.symbol)?.shares ?? live.shares
					// A live account's receipt reads the server's fill: its price and the cash after (design 11.2).
					let filledPrice: String = fill.map { PaperPortfolio.money($0.trade.price) + " today" } ?? live.priceLine
					let filledCash: String = fill.map { PaperPortfolio.money($0.trade.cashAfter) } ?? live.cashAfter
					OrderFilledSheet(
						spec: BuySpec(
							title: live.title, badge: live.badge, name: live.name, priceLine: filledPrice, change: live.change,
							cashBefore: live.cashBefore, cashAfter: filledCash, shares: held, symbol: live.symbol
						),
						onDismiss: closing(onClose), primary: filledPrimary, secondary: filledSecondary,
						// The primary's own exit, or the close when a host gives none (as before, when nil fell back to
						// onDismiss) - and nothing once the sheet has begun to close (finish brief 5e, I3; G1's twin): a
						// second tap after Keep exploring / Done lands where the primary passes, and went to its page.
						onPrimary: { if !leaving { (onFilledPrimary ?? closing(onClose))() } },
						onSecondary: closing(onFilledSecondary ?? onClose)
					)
					.transition(.opacity)
				}
			}
			.animation(.easeOut(duration: 0.35), value: filled)
			.animation(.easeOut(duration: 0.35), value: failed)
			// A sheet on its way out takes no touch on its controls (finish brief 5e, I3; G1's twin), where SwiftUI
			// still gives a leaving view the change; the flag's own checks hold either way. The surface behind them
			// still takes the tap, so it does not fall through to the page.
			.allowsHitTesting(!leaving)
		}
		// The paper order filled: a success tap in the hand as the receipt comes up (owner, 2026-11-15;
		// round 2 spec stage 2) - every host's ticket fills here. A refused order plays nothing.
		.sensoryFeedback(.success, trigger: filled, condition: { _, isFilled in isFilled })
		// Shared league (2026-11-16; design 11.2): a live account's ticket prices off the live quote.
		.task {
			guard League.shared.isLive else { return }
			LeagueApi.quote(spec.symbol) { price, change in
				quotePrice = price
				quoteChange = change
			}
		}
	}

	/// One of the sheet's closes (M3): the host's `action` - which takes the sheet away - inside the slide down.
	/// The close begins here, so the host's flag is set first (`leaving`; finish brief 5e, I3; G1's twin).
	private func closing(_ action: @escaping () -> Void) -> () -> Void {
		return {
			leaving = true
			withAnimation(SheetMotion.exit) { action() }
		}
	}

	/// A pull let go past the line (M4): the sheet closes exactly as its Close/Back does for the state on show - the
	/// ticket's Not yet / Back, the failed sheet's Not now, the receipt's Keep exploring / Done - sliding on from where
	/// the finger left it, on the rest of the exit's curve.
	private func pullClose(_ fraction: CGFloat) {
		let action: () -> Void
		if failed {
			action = onClose
		} else if !filled {
			action = onTicketSecondary ?? onClose
		} else {
			action = onFilledSecondary ?? onClose
		}
		// A close begins here too: the host's flag first (`leaving`; finish brief 5e, I3; G1's twin).
		leaving = true
		withAnimation(SheetMotion.exitTail(from: fraction)) { action() }
	}

	/// The ticket at the chosen stake. A live account's prices off the live quote - "— today" and "You get —" until
	/// it arrives or when it cannot be read (the catalogue ticket's form); the server fills at its own price, so the
	/// receipt may differ by the move in between (design 11.2). Every other account: the authored or catalogue
	/// ticket, exactly as before.
	private func ticket() -> BuySpec {
		let atAmount = spec.withAmount(amount, cash: cashAtOpen)
		guard League.shared.isLive else { return atAmount }
		guard let price = quotePrice, price > 0 else {
			return BuySpec(
				title: spec.title, badge: spec.badge, name: spec.name, priceLine: "\u{2014} today", change: "\u{2014}",
				cashBefore: atAmount.cashBefore, cashAfter: atAmount.cashAfter, shares: "\u{2014}", symbol: spec.symbol
			)
		}
		let move = quoteChange ?? 0
		let change: String = (move < 0 ? "\u{25BC} " : "\u{25B2} ") + String(format: "%.1f%%", abs(move))
		return BuySpec(
			title: spec.title, badge: spec.badge, name: spec.name, priceLine: PaperPortfolio.money(price) + " today", change: change,
			cashBefore: atAmount.cashBefore, cashAfter: atAmount.cashAfter, shares: String(format: "%.4f", amount / price), symbol: spec.symbol
		)
	}
}
