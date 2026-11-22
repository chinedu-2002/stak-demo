import Foundation

/// The STAK backend's public routes behind the price-move alerts (owner, 2026-11-15: "it should be real based
/// event happening"; round 2 spec stage 4). Every call is a plain GET with no sign-in, and every answer reaches
/// its caller on the main queue - nil when the call failed for any reason (no network, the backend down, a
/// status outside 2xx, a body that is not the expected JSON). A failure is silent: the next check asks again.
/// The app only reads; it never writes to the backend. Mirrors android ui/live/StakApi.kt.
enum StakApi {
	/// The STAK API's origin: the live config file's apiBaseUrl when the app has one (owner, 2026-11-16; decision
	/// O12 - the price moves and the league read one backend; LiveConfig), else "http://localhost:3001", the Mac's
	/// own backend as the iOS Simulator sees it (Info.plist NSAllowsLocalNetworking lets plain http reach a local
	/// host; a phone has no backend on its own localhost, so it needs the file's deployed https URL). Android's
	/// fallback is "http://10.0.2.2:3001", the emulator's view of the same one.
	static var base: String {
		let configured: String = LiveConfig.apiBase
		return configured.isEmpty ? "http://localhost:3001" : configured
	}

	/// The short budget: 20 s to the first byte, 25 s for the whole call, no waiting for a network to appear, and
	/// never an answer from the phone's cache - a quote is only worth its freshness. The market and quote calls
	/// always use it, and a background run (BGAppRefreshTask) uses it for every call: iOS gives such a run about
	/// 30 s in all, so it cannot wait the foreground's 40 s (round 2 follow-up I19).
	private static let session: URLSession = {
		let config = URLSessionConfiguration.default
		config.timeoutIntervalForRequest = 20
		config.timeoutIntervalForResource = 25
		config.waitsForConnectivity = false
		config.requestCachePolicy = .reloadIgnoringLocalCacheData
		return URLSession(configuration: config)
	}()

	/// A foreground check's two slow calls - why it moved (daily-move: Gemini with search, up to three 8 s keys on
	/// the backend) and the company's news - wait like android's (round 2 follow-up I19): 40 s to the first byte,
	/// its read timeout, and 48 s for the whole call, its 8 s connect plus that read. Otherwise as `session`.
	private static let patientSession: URLSession = {
		let config = URLSessionConfiguration.default
		config.timeoutIntervalForRequest = 40
		config.timeoutIntervalForResource = 48
		config.waitsForConnectivity = false
		config.requestCachePolicy = .reloadIgnoringLocalCacheData
		return URLSession(configuration: config)
	}()

	/// A stock's day - GET /api/stock/{SYM} -> {"quote": {"price", "changePercent", ...} | null}.
	struct Quote {
		/// The day's move in percent: 4.2 is up 4.2%.
		let changePercent: Double
		let price: Double
	}

	/// Why it moved - GET /api/stock/{SYM}/daily-move -> {"explanation", "bullets"?: [{"text", "tone"}], "direction"}.
	struct DailyMove {
		let explanation: String
		/// The bullets' texts in order; none when the backend fell back to one plain sentence.
		let bullets: [String]
	}

	/// One company-news story - GET /api/news/company/{SYM} -> {"articles": [{...}]}.
	struct NewsItem {
		let headline: String
		let summary: String?
		let source: String?
		let url: String?
		let image: String?
		/// Unix seconds.
		let datetime: Double?
		/// The backend's plain-English read of the story, and why it could move the stock.
		let explanation: String?
		let whyItMatters: String?

		init?(json: [String: Any]) {
			guard let headline = StakApi.text(json["headline"]) else { return nil }
			self.headline = headline
			summary = StakApi.text(json["summary"])
			source = StakApi.text(json["source"])
			url = StakApi.text(json["url"])
			image = StakApi.text(json["image"])
			datetime = (json["datetime"] as? NSNumber)?.doubleValue
			explanation = StakApi.text(json["explanation"])
			whyItMatters = StakApi.text(json["whyItMatters"])
		}
	}

	/// The US market right now - GET /api/daily-brief/market-status -> {"isOpen", "holiday"}.
	struct MarketStatus {
		let open: Bool
		/// Today is a market holiday.
		let holiday: Bool
	}

	static func quote(_ symbol: String, _ done: @escaping (Quote?) -> Void) {
		fetch("/api/stock/" + escaped(symbol)) { json in
			guard let quote = json?["quote"] as? [String: Any],
				let pct = (quote["changePercent"] as? NSNumber)?.doubleValue,
				let price = (quote["price"] as? NSNumber)?.doubleValue
			else {
				done(nil)
				return
			}
			done(Quote(changePercent: pct, price: price))
		}
	}

	/// `closeRef` is nil while the market is open. After the close it names the session the move belongs to
	/// ("close" = today's, "yesterday", "Friday"), the way the website asks (frontend getLastCloseRef).
	/// `patient`: a foreground check's 40 s wait (`patientSession`); a background run passes false.
	/// An answer that says nothing - no explanation and no bullets - is a failure: no alert, nothing marked, the
	/// next check asks again. A missing explanation reads "" while bullets exist (android's rule; round 2
	/// follow-up I3).
	static func dailyMove(_ symbol: String, pct: Double, name: String, closeRef: String?, patient: Bool, _ done: @escaping (DailyMove?) -> Void) {
		var query: [(String, String)] = [("pct", String(pct)), ("name", name), ("sentences", "3")]
		if let closeRef {
			query.append(("marketClosed", "1"))
			query.append(("closeRef", closeRef))
		}
		fetch("/api/stock/" + escaped(symbol) + "/daily-move", query, patient: patient) { json in
			guard let json else {
				done(nil)
				return
			}
			let explanation: String = StakApi.text(json["explanation"]) ?? ""
			let rows: [[String: Any]] = (json["bullets"] as? [[String: Any]]) ?? []
			let bullets: [String] = rows.compactMap { StakApi.text($0["text"]) }
			guard !explanation.isEmpty || !bullets.isEmpty else {
				done(nil)
				return
			}
			done(DailyMove(explanation: explanation, bullets: bullets))
		}
	}

	/// `done(ok, story)`: `ok` is false when the call failed; a day with no story is ok with no story. The story
	/// is the first article that has a headline, as on android (round 2 follow-up I16). `patient` as in dailyMove.
	static func companyNews(_ symbol: String, name: String, patient: Bool, _ done: @escaping (Bool, NewsItem?) -> Void) {
		fetch("/api/news/company/" + escaped(symbol), [("name", name)], patient: patient) { json in
			guard let json else {
				done(false, nil)
				return
			}
			let rows: [[String: Any]] = (json["articles"] as? [[String: Any]]) ?? []
			done(true, StakApi.firstStory(rows))
		}
	}

	/// The first row that makes a NewsItem (one with a headline); nil when none does.
	private static func firstStory(_ rows: [[String: Any]]) -> NewsItem? {
		for row in rows {
			if let item = NewsItem(json: row) { return item }
		}
		return nil
	}

	static func marketStatus(_ done: @escaping (MarketStatus?) -> Void) {
		fetch("/api/daily-brief/market-status") { json in
			guard let open = json?["isOpen"] as? Bool else {
				done(nil)
				return
			}
			done(MarketStatus(open: open, holiday: StakApi.text(json?["holiday"]) != nil))
		}
	}

	/// The background run's time is up: every call still out gives up, and its caller sees a failure.
	static func cancelAll() {
		session.getAllTasks { tasks in tasks.forEach { $0.cancel() } }
		patientSession.getAllTasks { tasks in tasks.forEach { $0.cancel() } }
	}

	/// GETs `path` with `query` and hands the JSON object to `done` on the main queue - nil on any failure.
	/// `patient` sends it through `patientSession`, else through `session`.
	private static func fetch(_ path: String, _ query: [(String, String)] = [], patient: Bool = false, _ done: @escaping ([String: Any]?) -> Void) {
		let pairs: [String] = query.map { escaped($0.0) + "=" + escaped($0.1) }
		let tail: String = pairs.isEmpty ? "" : "?" + pairs.joined(separator: "&")
		guard let url = URL(string: base + path + tail) else {
			DispatchQueue.main.async { done(nil) }
			return
		}
		let client: URLSession = patient ? patientSession : session
		client.dataTask(with: url) { data, response, _ in
			let status = (response as? HTTPURLResponse)?.statusCode ?? 0
			let json = StakApi.object(data, status: status)
			DispatchQueue.main.async { done(json) }
		}.resume()
	}

	/// A 2xx body that is a JSON object; nil for anything else.
	private static func object(_ data: Data?, status: Int) -> [String: Any]? {
		guard (200..<300).contains(status), let data else { return nil }
		return (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
	}

	/// RFC 3986's unreserved characters: everything else in a path segment or a query value is percent-encoded,
	/// so "J&J", "Tesla, Inc." and "-4.2" arrive as they were sent.
	private static let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")

	private static func escaped(_ text: String) -> String {
		text.addingPercentEncoding(withAllowedCharacters: unreserved) ?? text
	}

	/// A non-empty string field, trimmed; nil for anything else (a missing key, null, "").
	private static func text(_ value: Any?) -> String? {
		guard let raw = value as? String else { return nil }
		let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
		return trimmed.isEmpty ? nil : trimmed
	}
}
