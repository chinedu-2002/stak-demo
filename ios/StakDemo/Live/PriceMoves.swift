import Foundation
import BackgroundTasks

/// One price-move alert, kept per account so its inbox row and its live story page outlive the check that found
/// it (owner, 2026-11-15; round 2 spec stage 4). StakNotifications holds the list (StakStore "live.stories": the
/// newest 20, none older than three days). A field added later must be Optional: a stored list that no longer
/// decodes is dropped. Mirrors android ui/live LiveStory.
struct LiveStory: Codable, Identifiable {
	/// "live-NVDA-20261113": the symbol and the New York trading day the move belongs to.
	let id: String
	let symbol: String
	/// The price card's company line ("NVIDIA Corp."); the symbol for a stock the app has no facts for.
	let company: String
	let changePercent: Double
	let price: Double
	/// "NVDA is up 4.2% today", or after the close "NVDA closed down 3.1% Friday".
	let title: String
	/// Why it moved, in one sentence.
	let reason: String
	/// The backend's bullets - the page's "The gist".
	let gist: [String]
	/// The day's first company-news story; all nil when the backend had none.
	let headline: String?
	let summary: String?
	let source: String?
	let url: String?
	let image: String?
	/// The story's publish time, unix seconds.
	let datetime: Double?
	/// When the alert was made, unix seconds.
	let createdAt: Double
	/// The story's plain-English read and why it matters - the page's body.
	let explanation: String?
	let whyItMatters: String?
	/// The session the move belongs to, as the title words it: "today", "yesterday", "Friday".
	let moveDay: String?
}

/// REAL price-move alerts (owner, 2026-11-15: "if they buy stock ... and the price of stock drops down or go up
/// there should be a notification reason why ... it directly take them to the news sections"; "it should be real
/// based event happening"; round 2 spec stage 4). A check reads the STAK backend (StakApi) for the stocks the user
/// holds on paper and has saved; every move of at least the user's threshold (Settings, 3% by default) becomes an
/// alert - at most once per stock per trading day, at most three a check, the largest first - carrying the
/// backend's reason in one sentence and the day's first company story. The alert joins the inbox
/// (StakNotifications) and opens its live story page (News/NewsDetailView.swift LiveStoryView); a check in the
/// background also posts it on the phone (SystemNotifier.postPriceMove, a tap opens stak://news/{id}).
/// Checks run while the user is signed in with Price moves and notifications on and the phone allowing them;
/// every failure is silent and the next check tries again. When: the app coming to the foreground (inbox rows
/// only) and a background app refresh ("com.stak.demo.pricemoves"), asked for again on every run and whenever
/// the app goes to the background - iOS decides when it runs. Mirrors android ui/live (its JobScheduler job).
enum PriceMoves {
	/// The background app refresh task (Info.plist BGTaskSchedulerPermittedIdentifiers).
	static let backgroundTaskId = "com.stak.demo.pricemoves"
	/// The alert's line when the backend's reason only restates the move: the persona's authored row (1:5927).
	static let fallbackReason = "One of your picks is moving. Tap to see why."

	/// The trading session a move belongs to.
	private struct MarketDay {
		/// "20261113" on New York's calendar.
		let key: String
		/// nil while the market is open; after the close the daily-move route's closeRef ("close", "yesterday", "Friday").
		let closeRef: String?
		/// The title's word for that session: "today", "yesterday", "Friday".
		let word: String
	}

	/// One check at a time.
	private static var running = false
	/// The check in progress, so a background run's expiry can stop it.
	private static var current: PriceMoveRun? = nil
	/// When the last check reached the backend: foreground checks stay five minutes apart.
	private static var lastStarted: Date? = nil
	/// The background run in progress, completed exactly once.
	private static var backgroundTask: BGTask? = nil

	/// The app came to the foreground with the tab shell up: a check that adds inbox rows only. Foreground checks
	/// run at most every five minutes: app switches come in bursts, a check makes up to 32 calls (the market, 25
	/// quotes, and a reason and a story for each of three moves), and the backend takes 120 a minute from one
	/// address (round 2 follow-up I17; android's FOREGROUND_GAP_MS is the same five minutes).
	static func checkInForeground() {
		if let last = lastStarted, Date().timeIntervalSince(last) < 5 * 60 { return }
		check(background: false) {}
	}

	/// One check. `background`: each alert is also posted on the phone. `done` runs on the main queue.
	static func check(background: Bool, done: @escaping () -> Void) {
		let profile = UserProfile.shared
		guard !running, Session.shared.signedIn, profile.priceAlerts, profile.notificationsOn else {
			done()
			return
		}
		let symbols = watched()
		guard !symbols.isEmpty else {
			done()
			return
		}
		running = true
		let run = PriceMoveRun(background: background, demo: StakStore.demoAccount, threshold: Double(profile.priceThreshold), symbols: symbols, done: done)
		current = run
		SystemNotifier.permission { answer in
			guard answer == .allowed else {
				PriceMoves.end(run)
				return
			}
			// Only a foreground check starts the five-minute gap, as android PriceMoves.check (round 2 parity, 2026-11-16).
			if !background { PriceMoves.lastStarted = Date() }
			PriceMoves.readQuotes(run)
		}
	}

	/// The market's state and every watched stock's quote, asked side by side.
	private static func readQuotes(_ run: PriceMoveRun) {
		run.pending = run.symbols.count + 1
		StakApi.marketStatus { status in
			run.market = status
			PriceMoves.quoteArrived(run)
		}
		for symbol in run.symbols {
			StakApi.quote(symbol) { quote in
				if let quote { run.quotes[symbol] = quote }
				PriceMoves.quoteArrived(run)
			}
		}
	}

	private static func quoteArrived(_ run: PriceMoveRun) {
		run.pending -= 1
		if run.pending == 0 { pickMoves(run) }
	}

	/// The moves worth an alert: at least the threshold, not alerted yet this trading day, the three largest.
	private static func pickMoves(_ run: PriceMoveRun) {
		let day = marketDay(open: run.market?.open, holiday: run.market?.holiday ?? false, now: Date())
		let alerted: Set<String> = StakStore.stringSet("live.alerted") ?? []
		let big = run.quotes.filter { abs($0.value.changePercent) >= run.threshold && !alerted.contains(storyId($0.key, day)) }
		let ranked = big.sorted { abs($0.value.changePercent) > abs($1.value.changePercent) }
		let moves = Array(ranked.prefix(3))
		guard !run.cancelled, sameAccount(run), !moves.isEmpty else {
			end(run)
			return
		}
		run.pending = moves.count
		// One batch time for the check, the largest move newest: each alert is stamped with that time minus its
		// rank in milliseconds, so the inbox (newest first) shows this check's alerts largest first, whichever
		// answer lands first (round 2 follow-up I18; mirrors android PriceMoves.check).
		let batch = Date().timeIntervalSince1970
		for (rank, move) in moves.enumerated() {
			let made: Double = batch - Double(rank) / 1000
			explain(move.key, move.value, day, made: made, patient: !run.background) { story in
				if let story { run.stories.append(story) }
				run.pending -= 1
				if run.pending == 0 { PriceMoves.deliver(run) }
			}
		}
	}

	/// One move's reason (daily-move) and story (company news), asked side by side. A failed call means no alert
	/// for this stock this time - nothing is marked alerted, so the next check asks again and the story can still
	/// join it (android's PriceMoves.build, round 2 follow-up I5); a day with no story still makes the alert.
	/// `made` is the alert's createdAt; `patient`: a foreground check waits 40 s for these two calls, a background
	/// run keeps StakApi's short budget (iOS gives it about 30 s in all; round 2 follow-up I19).
	private static func explain(_ symbol: String, _ quote: StakApi.Quote, _ day: MarketDay, made: Double, patient: Bool, _ done: @escaping (LiveStory?) -> Void) {
		let names = companyNames(symbol)
		let answers = PriceMoveAnswers()
		let arrived: () -> Void = {
			answers.pending -= 1
			guard answers.pending == 0 else { return }
			guard let move = answers.move, answers.newsOK else {
				done(nil)
				return
			}
			done(PriceMoves.story(symbol, company: names.full, quote: quote, day: day, move: move, news: answers.news, made: made))
		}
		StakApi.dailyMove(symbol, pct: quote.changePercent, name: names.short, closeRef: day.closeRef, patient: patient) { move in
			answers.move = move
			arrived()
		}
		StakApi.companyNews(symbol, name: names.short, patient: patient) { ok, news in
			answers.newsOK = ok
			answers.news = news
			arrived()
		}
	}

	private static func story(_ symbol: String, company: String, quote: StakApi.Quote, day: MarketDay, move: StakApi.DailyMove, news: StakApi.NewsItem?, made: Double) -> LiveStory {
		LiveStory(
			id: storyId(symbol, day),
			symbol: symbol,
			company: company,
			changePercent: quote.changePercent,
			price: quote.price,
			title: title(symbol, pct: quote.changePercent, day: day),
			reason: reason(move, symbol: symbol),
			gist: Array(move.bullets.prefix(3)),
			headline: news?.headline,
			summary: news?.summary,
			source: news?.source,
			url: webLink(news?.url),
			image: secureLink(news?.image),
			datetime: news?.datetime,
			createdAt: made,
			explanation: news?.explanation,
			whyItMatters: news?.whyItMatters,
			moveDay: day.word
		)
	}

	/// Only a web page leaves the app through the Source row: an http or https address, else none (android's
	/// isWeb; round 2 follow-up I4).
	private static func webLink(_ link: String?) -> String? {
		guard let link, link.hasPrefix("https://") || link.hasPrefix("http://") else { return nil }
		return link
	}

	/// The hero takes https alone: App Transport Security lets plain http reach a local host only
	/// (NSAllowsLocalNetworking), so an http image would never load and the page would keep the hero's grey box
	/// instead of "no image, no hero" (android's review fix; round 2 follow-up I4).
	private static func secureLink(_ link: String?) -> String? {
		guard let link, link.hasPrefix("https://") else { return nil }
		return link
	}

	/// The alerts land: remembered for their trading day, into the inbox, and - from the background - on the phone.
	private static func deliver(_ run: PriceMoveRun) {
		guard !run.cancelled, sameAccount(run), !run.stories.isEmpty else {
			end(run)
			return
		}
		let stories = run.stories.sorted { abs($0.changePercent) > abs($1.changePercent) }
		// Trading days older than five days are forgotten; their ids can never come back.
		let cutoff = dayFormatter.string(from: Date(timeIntervalSinceNow: -5 * 86400))
		var alerted: Set<String> = (StakStore.stringSet("live.alerted") ?? []).filter { String($0.suffix(8)) >= cutoff }
		for story in stories { alerted.insert(story.id) }
		StakStore.set(alerted, for: "live.alerted")
		StakNotifications.shared.addLive(stories)
		if run.background {
			for story in stories { SystemNotifier.postPriceMove(story) }
		}
		end(run)
	}

	private static func end(_ run: PriceMoveRun) {
		running = false
		current = nil
		run.done()
	}

	/// Still signed in to the account the check started for: answers that land after a log out or an account
	/// switch are dropped.
	private static func sameAccount(_ run: PriceMoveRun) -> Bool {
		Session.shared.signedIn && StakStore.demoAccount == run.demo
	}

	/// The stocks a check reads: held paper picks first, then saved stocks, each once - at most 25.
	private static func watched() -> [String] {
		var seen = Set<String>()
		let held = PaperPortfolio.shared.positions.map { $0.spec.symbol }
		let saved = MyStakHoldings.shared.tickers.sorted()
		return Array((held + saved).filter { seen.insert($0).inserted }.prefix(25))
	}

	/// The price card's company ("NVIDIA Corp.") and the name the backend searches with ("NVIDIA": its news route
	/// matches the name in headlines, like the website's brand names); the bare symbol for a stock with no facts.
	private static func companyNames(_ symbol: String) -> (full: String, short: String) {
		guard NewsArticleFeed.hasStockFacts(symbol) else { return (symbol, symbol) }
		let facts = NewsArticleFeed.stockFacts(symbol)
		return (facts.name, facts.shortName)
	}

	/// "NVDA is up 4.2% today" while the market is open - the persona's authored row (1:5927) - and
	/// "NVDA closed down 3.1% Friday" once it has closed.
	private static func title(_ symbol: String, pct: Double, day: MarketDay) -> String {
		let size = String(format: "%.1f", abs(pct))
		let way = pct < 0 ? "down" : "up"
		if day.closeRef == nil { return "\(symbol) is \(way) \(size)% today" }
		return "\(symbol) closed \(way) \(size)% \(day.word)"
	}

	/// The backend's first bullet, else the first sentence of its explanation - one sentence of at most 120
	/// characters (CopyLimits.hardSentence). A line that only restates the move, as the backend's fallbacks do
	/// ("NVDA is up +4.20% today.", "NVIDIA (NVDA) was up +4.20% at Friday's close."), gives way to the
	/// persona's authored line.
	private static func reason(_ move: StakApi.DailyMove, symbol: String) -> String {
		let source = move.bullets.first ?? move.explanation
		let sentence = CopyLimits.hardSentence(source, maxChars: 120)
		if sentence.isEmpty || restatesMove(sentence, symbol: symbol) { return fallbackReason }
		return sentence
	}

	private static func restatesMove(_ sentence: String, symbol: String) -> Bool {
		let ticker = NSRegularExpression.escapedPattern(for: symbol)
		let pattern: String = #"(^|\()"# + ticker + #"\)? (is|was) (up|down|roughly flat)( [+-]?[0-9.]+%)?( today| at [^ ]+ close| recently)?\.?$"#
		return sentence.range(of: pattern, options: [.regularExpression, .caseInsensitive]) != nil
	}

	/// "live-NVDA-20261113". A symbol's other characters become "-" ("BRK.B" -> "BRK-B"), so the id always
	/// passes the stak://news story-id shape (DeepLinks.appLink). Mirrors android PriceMoves.storyId.
	private static func storyId(_ symbol: String, _ day: MarketDay) -> String {
		let safe: [Character] = symbol.unicodeScalars.map { scalar -> Character in idSafe.contains(scalar) ? Character(scalar) : "-" }
		return "live-\(String(safe))-\(day.key)"
	}

	private static let idSafe = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-")

	/// "20261113" on New York's calendar - the market's own day.
	private static let dayFormatter: DateFormatter = {
		let f = DateFormatter()
		f.calendar = Calendar(identifier: .gregorian)
		f.locale = Locale(identifier: "en_US_POSIX")
		f.timeZone = TimeZone(identifier: "America/New_York")
		f.dateFormat = "yyyyMMdd"
		return f
	}()

	/// The session a quote's move belongs to, on New York's clock - the website's session buckets
	/// (shared/src/marketSession.ts) and its getLastCloseRef: open, today; after the close, today's close; before
	/// the open or on a holiday, the last weekday's ("yesterday", or "Friday" on a Monday); a weekend, Friday's.
	/// `open` is the backend's market status, the clock's guess when that call failed.
	private static func marketDay(open: Bool?, holiday: Bool, now: Date) -> MarketDay {
		var calendar = Calendar(identifier: .gregorian)
		calendar.timeZone = TimeZone(identifier: "America/New_York") ?? TimeZone.current
		let weekday = calendar.component(.weekday, from: now)
		let minutes = calendar.component(.hour, from: now) * 60 + calendar.component(.minute, from: now)
		if weekday == 1 || weekday == 7 {
			let friday = calendar.date(byAdding: .day, value: weekday == 1 ? -2 : -1, to: now) ?? now
			return MarketDay(key: dayFormatter.string(from: friday), closeRef: "Friday", word: "Friday")
		}
		let isOpen = open ?? (minutes >= 570 && minutes < 960)
		if isOpen {
			return MarketDay(key: dayFormatter.string(from: now), closeRef: nil, word: "today")
		}
		if !holiday && minutes >= 570 {
			return MarketDay(key: dayFormatter.string(from: now), closeRef: "close", word: "today")
		}
		let last = calendar.date(byAdding: .day, value: weekday == 2 ? -3 : -1, to: now) ?? now
		let word = weekday == 2 ? "Friday" : "yesterday"
		return MarketDay(key: dayFormatter.string(from: last), closeRef: word, word: word)
	}

	/// Registers the background run - once, while the app is still launching (AppDelegate), as iOS requires.
	static func registerBackground() {
		_ = BGTaskScheduler.shared.register(forTaskWithIdentifier: backgroundTaskId, using: DispatchQueue.main) { task in
			// The identifier is only ever asked for as an app refresh (scheduleBackground).
			guard let refresh = task as? BGAppRefreshTask else {
				task.setTaskCompleted(success: false)
				return
			}
			PriceMoves.runInBackground(refresh)
		}
	}

	/// Asks iOS for the next background run, no sooner than 30 minutes from now (Android's job period), while the
	/// user is signed in with Price moves and notifications on; otherwise takes any waiting request back.
	static func scheduleBackground() {
		let profile = UserProfile.shared
		guard Session.shared.signedIn, profile.priceAlerts, profile.notificationsOn else {
			cancelBackground()
			return
		}
		let request = BGAppRefreshTaskRequest(identifier: backgroundTaskId)
		request.earliestBeginDate = Date(timeIntervalSinceNow: 30 * 60)
		try? BGTaskScheduler.shared.submit(request)
	}

	/// Log out: no background run is left waiting.
	static func cancelBackground() {
		BGTaskScheduler.shared.cancel(taskRequestWithIdentifier: backgroundTaskId)
	}

	/// A background run: the next one is asked for first, then a check that also posts on the phone. When iOS's
	/// time is up, the check stops where it is (no further call, nothing delivered), the calls still out are
	/// cancelled and the run ends.
	private static func runInBackground(_ task: BGAppRefreshTask) {
		scheduleBackground()
		backgroundTask = task
		task.expirationHandler = {
			DispatchQueue.main.async {
				PriceMoves.current?.cancelled = true
				StakApi.cancelAll()
				PriceMoves.finishBackground(false)
			}
		}
		check(background: true) { PriceMoves.finishBackground(true) }
	}

	private static func finishBackground(_ success: Bool) {
		guard let task = backgroundTask else { return }
		backgroundTask = nil
		task.setTaskCompleted(success: success)
	}
}

/// One check's state, gathered on the main queue as the backend answers.
private final class PriceMoveRun {
	let background: Bool
	/// The account the check is for (StakStore.demoAccount when it started).
	let demo: Bool
	let threshold: Double
	let symbols: [String]
	let done: () -> Void
	var market: StakApi.MarketStatus? = nil
	var quotes: [String: StakApi.Quote] = [:]
	var stories: [LiveStory] = []
	/// Answers still out.
	var pending = 0
	/// A background run's time ran out: the check ends at its next step.
	var cancelled = false

	init(background: Bool, demo: Bool, threshold: Double, symbols: [String], done: @escaping () -> Void) {
		self.background = background
		self.demo = demo
		self.threshold = threshold
		self.symbols = symbols
		self.done = done
	}
}

/// One move's two answers, joined on the main queue.
private final class PriceMoveAnswers {
	var move: StakApi.DailyMove? = nil
	var news: StakApi.NewsItem? = nil
	var newsOK = false
	var pending = 2
}
