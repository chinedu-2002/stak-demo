import Foundation

/// The shared league's API on the config file's apiBaseUrl (design section 9; backend/src/routes/league.ts): the
/// caller's standing and ledger, the boards, practice orders and the name and photo other players see. Every call
/// but the quote carries the account's Firebase ID token (refreshed when it has under five minutes left; a 401 -
/// or a 403 for a stale email_verified claim, `retriesOnce` - refreshes once and retries once, design 9.0, and only
/// while the session is still the account the call first went out as, `retryKeepsItsAccount`). Answers reach their
/// caller on the main queue. Mirrors android ui/live/LeagueApi.kt.
enum LeagueApi {
	/// A decoded answer and the bytes it came from: the store keeps the bytes as its offline copy.
	struct Answer<T> {
		let value: T
		let data: Data
	}

	/// A call that did not succeed: the HTTP status (0 = no answer) and the API's error `code` when it sent one
	/// (`{ "error", "code", ... }`, design 9.0).
	struct Failure: Error {
		let status: Int
		let code: String?
	}

	/// GET /api/league/me (9.2).
	static func me(_ done: @escaping (Result<Answer<LeagueMe>, Failure>) -> Void) {
		decoded("GET", "/api/league/me", nil, done)
	}

	/// GET /api/league/leaderboard (9.5): the top five and one row either side of the caller.
	static func leaderboard(period: String, _ done: @escaping (Result<Answer<LeagueBoard>, Failure>) -> Void) {
		decoded("GET", "/api/league/leaderboard?period=" + period + "&top=5&around=1", nil, done)
	}

	/// POST /api/league/orders (9.4): filled on the server at the live price - the app never sends one.
	static func order(_ body: [String: Any], _ done: @escaping (Result<Answer<LeagueOrderResult>, Failure>) -> Void) {
		decoded("POST", "/api/league/orders", body, done)
	}

	/// PUT /api/league/me/profile (9.6): the name other players see.
	static func putProfile(displayName: String, _ done: @escaping (Failure?) -> Void) {
		authorized("PUT", "/api/league/me/profile", ["displayName": displayName], retry: true) { _, failure in
			done(failure)
		}
	}

	/// PUT /api/league/me/photo (9.7): a JPEG of at most 300,000 bytes, base64.
	static func putPhoto(jpeg: Data, _ done: @escaping (Failure?) -> Void) {
		authorized("PUT", "/api/league/me/photo", ["contentType": "image/jpeg", "data": jpeg.base64EncodedString()], retry: true) { _, failure in
			done(failure)
		}
	}

	/// GET /api/me once after a live sign-in, best effort: it creates the website's users/{uid} profile doc, as the
	/// website's own first call does (design 10.3).
	static func touchProfileDoc() {
		authorized("GET", "/api/me", nil, retry: true) { _, _ in }
	}

	/// DELETE /api/me (9.10): the whole account on the server - its league data, the website's users/{uid} profile
	/// and the Firebase sign-in - before the phone forgets it (owner, 2026-11-16; decision O9). `done(nil)` = deleted
	/// (the route answers 204 with no body: any 2xx counts and no body is read); on a failure the phone wipes nothing
	/// and the account stays signed in (ProfileView says so).
	/// The call is noted before it leaves (lead ruling L3, 2026-11-16): when its answer never arrives and a later
	/// token refresh finds the account gone, the delete did go through and the phone finishes the wipe instead
	/// (AuthSession.deletedOnServer).
	static func deleteAccount(_ done: @escaping (Failure?) -> Void) {
		AuthSession.markDeleteSent()
		authorized("DELETE", "/api/me", nil, retry: true) { _, failure in
			done(failure)
		}
	}

	/// The ticket's live quote: GET /api/stock/{SYM} on the same API, no sign-in (design 11.2) - the price and the
	/// day's move in percent; (nil, nil) when it could not be read.
	static func quote(_ symbol: String, _ done: @escaping (Double?, Double?) -> Void) {
		guard let url = URL(string: LiveConfig.apiBase + "/api/stock/" + escaped(symbol)) else {
			DispatchQueue.main.async { done(nil, nil) }
			return
		}
		LeagueApi.session.dataTask(with: url) { data, response, _ in
			let status = (response as? HTTPURLResponse)?.statusCode ?? 0
			let read = LeagueApi.quoteFields(data, status: status)
			DispatchQueue.main.async { done(read.price, read.change) }
		}.resume()
	}

	/// League calls wait 20 s for the first byte and 30 s in all, and never answer from a cache.
	private static let session: URLSession = {
		let config = URLSessionConfiguration.default
		config.timeoutIntervalForRequest = 20
		config.timeoutIntervalForResource = 30
		config.waitsForConnectivity = false
		config.requestCachePolicy = .reloadIgnoringLocalCacheData
		return URLSession(configuration: config)
	}()

	/// An authorized call whose 2xx body decodes as `T`.
	private static func decoded<T: Decodable>(_ method: String, _ path: String, _ body: [String: Any]?, _ done: @escaping (Result<Answer<T>, Failure>) -> Void) {
		authorized(method, path, body, retry: true) { data, failure in
			if let failure {
				done(.failure(failure))
				return
			}
			guard let data, let value = try? JSONDecoder().decode(T.self, from: data) else {
				done(.failure(Failure(status: 200, code: "decode")))
				return
			}
			done(.success(Answer(value: value, data: data)))
		}
	}

	/// Whether a failed call is sent once more after a forced token refresh (design 9.0; finish brief 2, A8/I12): a
	/// 401, or a 403 with the server's `email_not_verified` code while the session knows the address is verified. An
	/// ID token keeps the email_verified claim it was minted with, so one whose refresh failed right after the link was
	/// opened still says false; a fresh token carries the true claim. Nothing else is sent again by itself (an order
	/// refused with 409, 429 or 503 shows its failed sheet, design 9.4), and the retry is the only one: a second 401 or
	/// 403 fails as before. Mirrors android LeagueErrors.retriesOnce.
	static func retriesOnce(status: Int, code: String?, sessionVerified: Bool) -> Bool {
		status == 401 || (status == 403 && code == "email_not_verified" && sessionVerified)
	}

	/// Is that single retry still the first send's account's to make (finish brief 3, I6 = A4)? The retry takes its
	/// token from whatever session the phone holds by then - and the phone may have logged out and signed in to another
	/// live account while the first answer was on its way. Sent regardless, the same request would run as that other
	/// account: DELETE /api/me would delete it, an order would trade on its ledger, and neither can be taken back. So
	/// `uidAtFirstSend`, the session noted before the first send, must still be the session - asked before the forced
	/// refresh and again after it. Otherwise nothing more is sent and the first answer stands as the failure it was. A
	/// call that left with no session has no retry to make. Mirrors android LeagueErrors.retryKeepsItsAccount.
	static func retryKeepsItsAccount(uidAtFirstSend: String?, uidNow: String?) -> Bool {
		uidAtFirstSend != nil && uidAtFirstSend == uidNow
	}

	/// Sends with the account's Bearer token; a 401 - or a stale email_verified claim's 403 (`retriesOnce`) - refreshes
	/// the token and retries once (`retry`). With no live session the call fails at once (status 0, "signed_out").
	/// The retry is the first send's account's alone (finish brief 3, I6 = A4): the session's uid is noted before the
	/// first send, and the retry goes out only while the session is still that uid - asked before the forced refresh
	/// and again when it is back (`retryKeepsItsAccount`), the two moments android's LeagueApi.call asks at. Otherwise
	/// nothing more is sent, and the first answer stands as the failure it was. `retryOf` is what a retry brings along
	/// for its second asking: the first send's session and the failure it got; nil for a first send.
	private static func authorized(_ method: String, _ path: String, _ body: [String: Any]?, retry: Bool, forceRefresh: Bool = false, retryOf first: (uid: String?, failure: Failure)? = nil, _ done: @escaping (Data?, Failure?) -> Void) {
		// The session this call goes out as. The token below is that account's, or none: AuthSession.idToken reads the
		// stored token before it returns, and drops a refresh's answer once the session has changed.
		let owner: String? = AuthSession.uid
		AuthSession.idToken(forceRefresh: forceRefresh) { token in
			// A retry, its forced refresh back: is the phone still the first send's account? If not, nothing more is sent.
			if let first, !LeagueApi.retryKeepsItsAccount(uidAtFirstSend: first.uid, uidNow: AuthSession.uid) {
				done(nil, first.failure)
				return
			}
			guard let token, let url = URL(string: LiveConfig.apiBase + path) else {
				done(nil, Failure(status: 0, code: "signed_out"))
				return
			}
			var request = URLRequest(url: url)
			request.httpMethod = method
			request.setValue("Bearer " + token, forHTTPHeaderField: "Authorization")
			if let body {
				request.setValue("application/json", forHTTPHeaderField: "Content-Type")
				request.httpBody = try? JSONSerialization.data(withJSONObject: body)
			}
			LeagueApi.session.dataTask(with: request) { data, response, error in
				let status = (response as? HTTPURLResponse)?.statusCode ?? 0
				let failed = error != nil || !(200..<300).contains(status)
				let code: String? = failed ? LeagueApi.errorCode(data) : nil
				DispatchQueue.main.async {
					if !failed {
						done(data, nil)
					} else if retry, LeagueApi.retriesOnce(status: status, code: code, sessionVerified: AuthSession.verified), LeagueApi.retryKeepsItsAccount(uidAtFirstSend: owner, uidNow: AuthSession.uid) {
						// Asked here, before the forced refresh; the retry asks again once that is back (above).
						let failure = Failure(status: error != nil ? 0 : status, code: code)
						LeagueApi.authorized(method, path, body, retry: false, forceRefresh: true, retryOf: (uid: owner, failure: failure), done)
					} else {
						done(nil, Failure(status: error != nil ? 0 : status, code: code))
					}
				}
			}.resume()
		}
	}

	/// The API's `code` from an error body.
	private static func errorCode(_ data: Data?) -> String? {
		guard let data, let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any] else { return nil }
		return json["code"] as? String
	}

	/// The stock route's `{ "quote": { "price", "changePercent" } }`.
	private static func quoteFields(_ data: Data?, status: Int) -> (price: Double?, change: Double?) {
		guard (200..<300).contains(status), let data,
			let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any],
			let quote = json["quote"] as? [String: Any]
		else { return (nil, nil) }
		return ((quote["price"] as? NSNumber)?.doubleValue, (quote["changePercent"] as? NSNumber)?.doubleValue)
	}

	/// RFC 3986's unreserved characters: a ticker's "." stays, anything else is percent-encoded.
	private static let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")

	private static func escaped(_ value: String) -> String {
		value.addingPercentEncoding(withAllowedCharacters: unreserved) ?? value
	}
}

/// A practice buy's size as the server takes it (design 9.4: "buy: amount required; finite; >= 1.00; ... at most 2
/// decimals"; backend services/league/constants.ts BUY_MIN_CENTS = 100, checked by ledger.ts parseOrder, which answers
/// 400 invalid_amount below it). Design 9.12 has a live account's Confirm stay gated under that minimum (finish brief
/// 2, A9/I13). The persona's and a local account's tickets have no such floor: nothing here is asked of them.
/// Mirrors android LeagueOrders (ui/live/LeagueContract.kt).
enum LeagueOrders {
	/// The server's least buy, in cents: $1.00 (BUY_MIN_CENTS).
	static let buyMinCents = 100.0

	/// A stake in the whole cents an order carries.
	static func cents(_ amount: Double) -> Double {
		(amount * 100).rounded()
	}

	/// A stake as League.buy sends it: dollars with at most two decimals.
	static func dollars(_ amount: Double) -> Double {
		LeagueOrders.cents(amount) / 100
	}

	/// The server takes a buy of this stake: what is sent is at least its minimum.
	static func meetsBuyMinimum(_ amount: Double) -> Bool {
		LeagueOrders.cents(amount) >= LeagueOrders.buyMinCents
	}

	/// The ticket's Confirm, as far as the server's minimum goes: a live account's waits for a stake the server
	/// takes; any other account's is not held back here (its own gate, the cash on hand, stands as it was).
	static func confirmable(live: Bool, amount: Double) -> Bool {
		!live || LeagueOrders.meetsBuyMinimum(amount)
	}
}

/// The leaderboard's strings that the two boards share (LeaderboardView, LiveLeaderboardView). Mirrors android
/// LeagueText (ui/live/LeagueContract.kt).
enum LeagueText {
	/// "1 pick" / "12 picks" (product audit, 2026-09-05: a first buy read "1 picks").
	static func picks(_ count: Int) -> String {
		count == 1 ? "1 pick" : "\(count) picks"
	}

	/// X4 (lead, finish brief 5, 2026-11-22): the You card's second line - "12 picks this week" on This week; on All time
	/// the count alone, as the demo board's All time reads (lead ruling C4).
	static func youPicks(_ count: Int, allTime: Bool) -> String {
		allTime ? LeagueText.picks(count) : LeagueText.picks(count) + " this week"
	}

	/// The board's explainer: All time keeps the first sentence and drops the one that names This week (C4, X4).
	static func explainer(allTime: Bool) -> String {
		allTime ? LeagueText.explainerLead : LeagueText.explainerLead + " This week ranks the trailing 7 days."
	}

	private static let explainerLead = "Percentage return, not dollar size, so everyone competes on the same scale."

	/// X5 (lead, finish brief 5, 2026-11-22, from walk 6; owner: "it should same on website and on app"): a return on the
	/// leaderboard as the website prints it (its N23h rule, stak-demo-web live/format.ts signedPctOrZero): "+4.2%" and
	/// "-3.0%" as before, and a return that prints as zero at one decimal reads "0.0%" with no sign - it was "+0.0%".
	static func boardPct(_ pct: Double) -> String {
		LeagueText.printsZero(pct) ? "0.0%" : PaperPortfolio.signedPct(pct)
	}

	/// The website's printsZero at one decimal (N23h): such a return is neutral and takes the label grey, #819ABB.
	static func printsZero(_ pct: Double) -> Bool {
		!pct.isFinite || String(format: "%.1f", abs(pct)) == "0.0"
	}
}

// MARK: - The API's objects (design 9.1). Optional where the contract allows null; the app ignores fields it does not read.

/// PlayerRow: one place on a board, as the server ranks it (the uid never leaves the server).
struct LeaguePlayerRow: Codable, Identifiable {
	let rank: Int
	/// The public player id.
	let id: String
	/// Already in public form ("Maya A."): shown as is.
	let displayName: String
	let initial: String
	/// A photo the app can load; nil = the initial.
	let photoURL: String?
	/// The period's return in percent units (9.4321 = +9.4321 %).
	let returnPct: Double
	/// Open positions.
	let picks: Int
	let isMe: Bool
}

/// MeRow: the caller on a board - unranked (rank nil, listed false) until the first trade.
struct LeagueMeRow: Codable {
	let rank: Int?
	let id: String?
	let displayName: String
	let initial: String
	let photoURL: String?
	let returnPct: Double
	let picks: Int
	let listed: Bool
	/// Places gained since the last close (+12 = up 12); nil = no rank at the last close.
	let rankChange: Int?
	let provisional: Bool
}

/// GET /api/league/leaderboard.
struct LeagueBoard: Codable {
	let period: String
	/// "Trailing 7 days" or "All time".
	let label: String
	let asOf: String?
	let stale: Bool
	let playerCount: Int
	let top: [LeaguePlayerRow]
	let around: [LeaguePlayerRow]
	let me: LeagueMeRow
}

/// AccountSummary: the account valued now.
struct LeagueSummary: Codable {
	struct Move: Codable {
		let change: Double
		let pct: Double
	}

	struct Ranks: Codable {
		let week: Int?
		let allTime: Int?
		let weekChange: Int?
		let allTimeChange: Int?
	}

	let startingCash: Double
	let cash: Double
	let positionsValue: Double
	let value: Double
	let allTime: Move
	/// The trailing 7 days.
	let week: Move
	let rank: Ranks
	let picks: Int
	let tradeCount: Int
}

/// Position: a holding valued at the latest real price.
struct LeaguePosition: Codable {
	let symbol: String
	let name: String
	let shares: Double
	let avgPrice: Double
	let costBasis: Double
	let price: Double
	let value: Double
	let gain: Double
	let gainPct: Double
	let dayChangePct: Double?
	let weekChange: Double?
	let vsMarketPct: Double?
	let firstBoughtAt: String?
	let lastTradeAt: String?
}

/// Realized: one of the 20 latest sells.
struct LeagueRealized: Codable {
	let tradeId: String
	let symbol: String
	let soldAt: String
	let shares: Double
	let price: Double
	let amount: Double
	let realizedPnl: Double
	let closedPosition: Bool
}

/// Trade: one fill.
struct LeagueTrade: Codable {
	/// The clientOrderId the app sent.
	let id: String
	let side: String
	let symbol: String
	let shares: Double
	/// The fill price.
	let price: Double
	let amount: Double
	let realizedPnl: Double?
	let cashAfter: Double
	let closedPosition: Bool
	let filledAt: String
}

/// GET /api/league/me.
struct LeagueMe: Codable {
	struct Player: Codable {
		let id: String?
		let displayName: String
		let initial: String
		let photoURL: String?
	}

	/// False until the first order.
	let joined: Bool
	let player: Player?
	let account: LeagueSummary
	/// Newest trade first.
	let positions: [LeaguePosition]
	let realized: [LeagueRealized]
}

/// POST /api/league/orders' answer.
struct LeagueOrderResult: Codable {
	/// True when the same clientOrderId had filled before: the first result, not a second fill.
	let replayed: Bool
	let trade: LeagueTrade
	/// The position after the fill; nil when a sell closed it.
	let position: LeaguePosition?
	let account: LeagueSummary
}
