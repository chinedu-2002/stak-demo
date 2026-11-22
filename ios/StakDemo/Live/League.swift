import SwiftUI
import UIKit
import CryptoKit

/// The shared league for a live account (owner, 2026-11-16: "in live it should show user where they rank and they
/// can see other user where rank as well" and "it should same on website and on app"; design section 11): the
/// caller's standing and ledger (GET /api/league/me), the two boards - This week, the trailing 7 days, and All
/// time - and practice orders filled on the server at the real price. The persona and local accounts never reach
/// it: `isLive` is false for them, nothing here runs and they keep their authored or local figures. The last good
/// answers are kept per account ("new." bucket) so an offline launch shows the last real figures. Mirrors android
/// ui/live/League.kt.
final class League: ObservableObject {
	static let shared = League()

	/// The public name the website shows an account that has none (design 7). A returning account with no name of
	/// its own reads it in the app too (LiveAuth.adopt) instead of the persona's "Hamza", and it is never pushed
	/// back as a chosen name (syncProfile). Review 2026-11-16; mirrors android League.UNNAMED.
	static let unnamed = "STAK User"

	/// A board's last load.
	enum Status {
		case idle
		case loading
		case ready
		case failed
	}

	/// An order's end: filled (the server's answer), or refused with the API's code - "market_closed",
	/// "quote_unavailable", "insufficient_cash", "not_held", ... - or "network".
	enum Outcome {
		case filled(LeagueOrderResult)
		case refused(String)
	}

	/// GET /api/league/me's last answer, or an order's update of it.
	@Published private(set) var me: LeagueMe? = nil
	@Published private(set) var weekBoard: LeagueBoard? = nil
	@Published private(set) var allTimeBoard: LeagueBoard? = nil
	@Published private(set) var weekStatus = Status.idle
	@Published private(set) var allTimeStatus = Status.idle

	/// One profile push of each kind in flight.
	private var pushingName = false
	private var pushingPhoto = false

	/// How many orders' answers have been folded into the ledger (finish brief 2, I2; android League.ordersApplied).
	/// A GET /me that left before one of them and comes back after it holds the books from before that fill:
	/// `refreshMe` drops such an answer rather than take the position back out of the portfolio until the next read.
	/// Main queue only, as every write here.
	private var ordersApplied = 0

	/// A live account is signed in: the config file is in the bundle, the account is not the persona, and its
	/// session holds a uid. Reads no Session.shared, so it is safe while the stores load.
	var isLive: Bool { LiveConfig.available && !StakStore.demoAccount && AuthSession.uid != nil }

	private init() {
		// A Keychain item outlives the app; one with no uid beside it is a reinstall's leftover (design 10.2).
		AuthSession.purgeOrphan()
		// Back in the foreground: the standing again (design 9.13).
		_ = NotificationCenter.default.addObserver(forName: UIApplication.willEnterForegroundNotification, object: nil, queue: .main) { [weak self] _ in
			self?.refreshMe()
		}
	}

	func board(_ period: String) -> LeagueBoard? { period == "allTime" ? allTimeBoard : weekBoard }
	func status(_ period: String) -> Status { period == "allTime" ? allTimeStatus : weekStatus }

	/// Session.applyAccount() - launch, every sign-in and sign-out: a live account's last answers from its cache,
	/// over the reset ledger; any other account empties the store. Reads no Session.shared (it runs inside its init).
	func load() {
		guard isLive else {
			me = nil
			weekBoard = nil
			allTimeBoard = nil
			weekStatus = .idle
			allTimeStatus = .idle
			return
		}
		me = League.cached(LeagueMe.self, "league.me")
		weekBoard = League.cached(LeagueBoard.self, "league.board.week")
		allTimeBoard = League.cached(LeagueBoard.self, "league.board.allTime")
		weekStatus = .idle
		allTimeStatus = .idle
		if let me { apply(me) }
		// A profile push that failed goes again here, at the next launch (design 10.3).
		syncProfile()
	}

	/// Session.signInLive: the website's profile doc (its first call), the standing, this week's board, and the
	/// name and photo a new account just chose (design 10.3).
	func didSignIn() {
		guard isLive else { return }
		LeagueApi.touchProfileDoc()
		refreshMe()
		refreshBoard("week")
		syncProfile()
	}

	/// GET /api/league/me: on Simulate's open, back in the foreground, after a sign-in (design 9.13).
	func refreshMe() {
		guard isLive else { return }
		let uid = AuthSession.uid
		let orders = ordersApplied
		LeagueApi.me { [weak self] result in
			guard let self, self.isLive, AuthSession.uid == uid, case .success(let answer) = result else { return }
			// An order filled while this read was out: its own answer is the newer ledger (ordersApplied; I2). The
			// re-read after a fill this build could not decode still passes - no order was folded in for it.
			guard orders == self.ordersApplied else { return }
			self.me = answer.value
			StakStore.set(answer.data, for: "league.me")
			self.apply(answer.value)
		}
	}

	/// GET /api/league/leaderboard for "week" or "allTime": the Leaderboard's open, its chips, every 60 s while it
	/// is up and each return to the foreground; Simulate's open for the week (design 9.13). A failure keeps the last
	/// board; one call per board at a time (finish brief 2, I5; android League.refreshBoard).
	func refreshBoard(_ period: String) {
		guard isLive, status(period) != .loading else { return }
		let uid = AuthSession.uid
		setStatus(period, .loading)
		LeagueApi.leaderboard(period: period) { [weak self] result in
			guard let self else { return }
			guard self.isLive, AuthSession.uid == uid else {
				// The account changed while the board was out: its answer is dropped, and the board is free to be asked
				// for again (I5) - left at .loading, the guard above would refuse every later call.
				self.setStatus(period, .idle)
				return
			}
			switch result {
			case .success(let answer):
				if period == "allTime" { self.allTimeBoard = answer.value } else { self.weekBoard = answer.value }
				StakStore.set(answer.data, for: "league.board." + period)
				self.setStatus(period, .ready)
			case .failure:
				self.setStatus(period, .failed)
			}
		}
	}

	/// A practice buy of `amount` paper dollars, filled on the server at the live price (design 11.2). `orderId` is
	/// the ticket's own: a retry of the same confirm replays on the server and never fills twice (9.4).
	func buy(symbol: String, amount: Double, orderId: String, _ done: @escaping (Outcome) -> Void) {
		// The same cents the ticket's Confirm was gated on (LeagueOrders; finish brief 2, A9/I13).
		let dollars = LeagueOrders.dollars(amount)
		order(["clientOrderId": orderId, "side": "buy", "symbol": symbol, "amount": dollars], buying: symbol, done)
	}

	/// A practice sell of `portion` of the position: 1 = All, 0.5 = Half, Custom's dollars as their share of it.
	func sell(symbol: String, portion: Double, orderId: String, _ done: @escaping (Outcome) -> Void) {
		order(["clientOrderId": orderId, "side": "sell", "symbol": symbol, "portion": min(max(portion, 0.0001), 1)], buying: nil, done)
	}

	/// The name and photo other players see (owner, 2026-11-16: "NAME AND PHOTO"; design 10.3): pushed after
	/// Profile setup's Proceed and every profile save, only when they changed since the last push that went
	/// through - fire and forget; a failure is tried again at the next save or launch. The website's fallback name
	/// (`unnamed`) is nobody's choice: it is never sent (review 2026-11-16; android League.syncProfile).
	func syncProfile() {
		guard isLive else { return }
		let uid = AuthSession.uid
		let name = UserProfile.shared.displayName.trimmingCharacters(in: .whitespaces)
		if !name.isEmpty, name != League.unnamed, name != StakStore.string("league.sync.name"), !pushingName {
			pushingName = true
			LeagueApi.putProfile(displayName: name) { [weak self] failure in
				self?.pushingName = false
				guard AuthSession.uid == uid else { return }
				// A name the server refuses (400 invalid_name) is not sent again until it changes.
				if failure == nil || failure?.status == 400 { StakStore.set(name, for: "league.sync.name") }
			}
		}
		guard let photo = UserProfile.shared.photoData, !pushingPhoto else { return }
		let mark = League.mark(photo)
		guard mark != StakStore.string("league.sync.photo"), let jpeg = League.uploadable(photo) else { return }
		pushingPhoto = true
		LeagueApi.putPhoto(jpeg: jpeg) { [weak self] failure in
			self?.pushingPhoto = false
			guard AuthSession.uid == uid else { return }
			// A photo the server refuses (400 / 413) is not sent again until it changes.
			if failure == nil || failure?.status == 400 || failure?.status == 413 { StakStore.set(mark, for: "league.sync.photo") }
		}
	}

	private func setStatus(_ period: String, _ status: Status) {
		if period == "allTime" { allTimeStatus = status } else { weekStatus = status }
	}

	private func order(_ body: [String: Any], buying: String?, _ done: @escaping (Outcome) -> Void) {
		guard isLive else {
			done(.refused("signed_out"))
			return
		}
		let uid = AuthSession.uid
		LeagueApi.order(body) { [weak self] result in
			guard let self, AuthSession.uid == uid else {
				done(.refused("signed_out"))
				return
			}
			switch result {
			case .success(let answer):
				self.applyOrder(answer.value)
				// A bought stock is in your STAK, as on the local ledger (Codex review, PR #167).
				if let symbol = buying { MyStakHoldings.shared.add(symbol) }
				done(.filled(answer.value))
			case .failure(let failure):
				// The ledger moved elsewhere (the website, another phone): the standing again.
				if failure.code == "not_held" || failure.code == "insufficient_cash" || failure.code == "insufficient_value" { self.refreshMe() }
				// A 2xx answer this build could not read (LeagueApi.decoded: status 200, "decode") is an order that did
				// fill: the standing again, as android League.order reads it (review 2026-11-16).
				if failure.status == 200 { self.refreshMe() }
				done(.refused(failure.code ?? (failure.status == 0 ? "network" : "http_\(failure.status)")))
			}
		}
	}

	/// An order's answer moves the ledger at once (design 9.13: no extra GET after an order): its account summary,
	/// its position (gone when a sell closed it) and, for a sell, a realized row.
	private func applyOrder(_ result: LeagueOrderResult) {
		// Counted first: a read that left before this fill is older than it (refreshMe; finish brief 2, I2).
		ordersApplied += 1
		let trade = result.trade
		var positions: [LeaguePosition] = (me?.positions ?? []).filter { $0.symbol != trade.symbol }
		if let position = result.position { positions.insert(position, at: 0) }
		var realized: [LeagueRealized] = me?.realized ?? []
		if trade.side == "sell", !realized.contains(where: { $0.tradeId == trade.id }) {
			let row = LeagueRealized(
				tradeId: trade.id, symbol: trade.symbol, soldAt: trade.filledAt, shares: trade.shares, price: trade.price,
				amount: trade.amount, realizedPnl: trade.realizedPnl ?? 0, closedPosition: trade.closedPosition
			)
			realized.insert(row, at: 0)
		}
		let next = LeagueMe(joined: true, player: me?.player, account: result.account, positions: positions, realized: Array(realized.prefix(20)))
		me = next
		if let data = try? JSONEncoder().encode(next) { StakStore.set(data, for: "league.me") }
		apply(next)
	}

	/// The server's ledger into the one store every Simulate screen reads (design 11.1): PaperPortfolio's live
	/// figures, cash, positions and realized rows. Its getters keep the persona's and local accounts' paths as they were.
	private func apply(_ me: LeagueMe) {
		let account = me.account
		let figures = PaperPortfolio.LiveFigures(
			value: account.value,
			allTimeGain: account.allTime.change,
			weekGain: account.week.change,
			weekPct: account.week.pct,
			weekRank: account.rank.week,
			picks: account.picks
		)
		PaperPortfolio.shared.applyLive(figures, cash: account.cash, positions: me.positions.map(League.pickPosition), realized: me.realized.map(League.soldRow))
	}

	private static func cached<T: Decodable>(_ type: T.Type, _ key: String) -> T? {
		guard let data = StakStore.data(key) else { return nil }
		return try? JSONDecoder().decode(type, from: data)
	}

	/// A photo's fingerprint, so one photo is uploaded once.
	private static func mark(_ photo: Data) -> String {
		SHA256.hash(data: photo).map { String(format: "%02x", $0) }.joined()
	}

	/// The photo as the server takes it, a JPEG of at most 300,000 bytes (design 7): the picker keeps a 512 px, 85 %
	/// JPEG already; a larger one is re-encoded once at 60 %.
	private static func uploadable(_ photo: Data) -> Data? {
		if photo.count <= 300_000 { return photo }
		guard let smaller = UIImage(data: photo)?.jpegData(compressionQuality: 0.6), smaller.count <= 300_000 else { return nil }
		return smaller
	}

	// MARK: - The server's ledger in the app's row shapes (design 11.1)

	/// A position as the Simulate screens' PickSpec and portfolio row, in the strings the local ledger writes, so
	/// their parsers read them back unchanged (stak-codebase section 9).
	static func pickPosition(_ p: LeaguePosition) -> PaperPortfolio.Position {
		let up = p.gain >= 0
		let signed = PaperPortfolio.signedMoney(p.gain)
		let parts = signed.split(separator: ".", maxSplits: 1)
		let day = League.shortDay(p.firstBoughtAt)
		let avg = PaperPortfolio.money(p.avgPrice)
		let spec = PickSpec(
			symbol: p.symbol, badge: String(p.symbol.prefix(1)), company: p.name,
			priceNow: PaperPortfolio.money(p.price), priceThen: avg, pickedLine: "Picked \(day) at \(avg)",
			gainWhole: String(parts[0]), gainCents: parts.count > 1 ? "." + parts[1] : ".00", gainSigned: signed,
			gainPct: String(format: "%.1f%%", abs(p.gainPct)), up: up,
			shares: PaperPortfolio.shares(p.shares), vsMarket: League.vsMarketText(p.vsMarketPct), ahead: (p.vsMarketPct ?? 0) >= 0,
			dayChange: League.dayChangeText(p.dayChangePct), dayUp: (p.dayChangePct ?? 0) >= 0,
			stakeValue: PaperPortfolio.money(p.value),
			stakeBasis: PaperPortfolio.stakeLabel(p.costBasis), weekGain: PaperPortfolio.signedMoney(p.weekChange ?? 0)
		)
		let move: String = abs(p.gainPct) < 0.05 ? "just bought" : "\(up ? "up" : "down") \(Int(abs(p.gainPct).rounded()))% since"
		let row = SimPick(badge: spec.badge, ticker: p.symbol, sub: "Picked \(day) \u{00B7} \(move)", amount: signed, pct: PaperPortfolio.signedPct(p.gainPct), up: up)
		return PaperPortfolio.Position(spec: spec, row: row)
	}

	/// A sell as the portfolio's SOLD · REALIZED row.
	static func soldRow(_ r: LeagueRealized) -> PaperPortfolio.Realized {
		let up = r.realizedPnl >= 0
		let sub = "Sold \(League.shortDay(r.soldAt)) \u{00B7} \(up ? "profit banked" : "loss realized")"
		return PaperPortfolio.Realized(badge: String(r.symbol.prefix(1)), ticker: r.symbol, sub: sub, amount: PaperPortfolio.signedMoney(r.realizedPnl), up: up)
	}

	/// The Position closed / reduced receipt (73:855) for a live sell: the server's shares, proceeds and gain.
	static func soldSpec(_ pick: PickSpec, _ trade: LeagueTrade) -> PickSpec {
		let gain = trade.realizedPnl ?? 0
		let signed = PaperPortfolio.signedMoney(gain)
		let parts = signed.split(separator: ".", maxSplits: 1)
		return PickSpec(
			symbol: pick.symbol, badge: pick.badge, company: pick.company,
			priceNow: PaperPortfolio.money(trade.price), priceThen: pick.priceThen, pickedLine: pick.pickedLine,
			gainWhole: String(parts[0]), gainCents: parts.count > 1 ? "." + parts[1] : ".00", gainSigned: signed,
			gainPct: pick.gainPct, up: gain >= 0, shares: PaperPortfolio.shares(trade.shares),
			vsMarket: pick.vsMarket, ahead: pick.ahead, dayChange: pick.dayChange, dayUp: pick.dayUp,
			stakeValue: PaperPortfolio.money(trade.amount),
			stakeBasis: PaperPortfolio.stakeLabel(trade.amount - gain), weekGain: pick.weekGain
		)
	}

	/// "Nov 16" for an API time (ISO-8601, milliseconds) on this phone's calendar; today when it is missing.
	static func shortDay(_ iso: String?) -> String {
		guard let iso, let date = League.isoMillis.date(from: iso) ?? League.isoSeconds.date(from: iso) else { return PaperPortfolio.today() }
		return League.dayFormatter.string(from: date)
	}

	/// "▲ 2.4%" / "▼ 7.0%", the shape the change parsers read (stak-codebase section 9); "—" when unknown.
	static func dayChangeText(_ pct: Double?) -> String {
		guard let pct else { return "\u{2014}" }
		return (pct < 0 ? "\u{25BC} " : "\u{25B2} ") + String(format: "%.1f%%", abs(pct))
	}

	/// "+20.8% ahead" / "-1.2% behind" against SPY since the first buy; the fresh buy's "Even with the market" when unknown.
	static func vsMarketText(_ pct: Double?) -> String {
		guard let pct else { return "Even with the market" }
		return String(format: "%+.1f%% ", pct) + (pct >= 0 ? "ahead" : "behind")
	}

	private static let isoMillis: ISO8601DateFormatter = {
		let f = ISO8601DateFormatter()
		f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
		return f
	}()

	private static let isoSeconds: ISO8601DateFormatter = {
		let f = ISO8601DateFormatter()
		f.formatOptions = [.withInternetDateTime]
		return f
	}()

	private static let dayFormatter: DateFormatter = {
		let f = DateFormatter()
		f.locale = Locale(identifier: "en_US_POSIX")
		f.dateFormat = "MMM d"
		return f
	}()
}
