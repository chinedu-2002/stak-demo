import Foundation

/// The shared league's live switch (owner, 2026-11-16: "in live it should show user where they rank and they can
/// see other user where rank as well" and "it should same on website and on app"; design 10.1). The app is live
/// only when the git-ignored file Resources/StakLive.json is in the bundle with a Firebase web API key:
/// { "firebaseApiKey", "firebaseProjectId", "firebaseAuthDomain", "apiBaseUrl" }, written from frontend/.env
/// (ios/README.md, Live mode; run `xcodegen generate` after adding it). Without the file every live path stays
/// off and the app runs exactly as before. Nothing of it is in source. Mirrors android ui/live/LiveConfig.kt.
enum LiveConfig {
	struct Values {
		let firebaseApiKey: String
		let firebaseProjectId: String
		let firebaseAuthDomain: String
		/// The STAK API's origin with no trailing slash ("http://localhost:3001" for the Simulator).
		let apiBaseUrl: String
	}

	/// Read once per process; nil = no file, or one without an API key.
	static let values: Values? = LiveConfig.read()

	/// Every live path asks this first.
	static var available: Bool { values != nil }

	/// The website's Firebase web API key: it names the project, it is not a secret, and it still stays out of source.
	static var apiKey: String { values?.firebaseApiKey ?? "" }

	/// The STAK API's origin: the league calls (design 9.0) and, by decision O12 (owner, 2026-11-16), the round-2
	/// price moves (StakApi.base). "" without the file.
	static var apiBase: String { values?.apiBaseUrl ?? "" }

	private static func read() -> Values? {
		guard let url = Bundle.main.url(forResource: "StakLive", withExtension: "json"),
			let data = try? Data(contentsOf: url),
			let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
		else { return nil }
		let key = LiveConfig.field(json["firebaseApiKey"])
		guard !key.isEmpty else { return nil }
		var base = LiveConfig.field(json["apiBaseUrl"])
		while base.hasSuffix("/") { base.removeLast() }
		return Values(
			firebaseApiKey: key,
			firebaseProjectId: LiveConfig.field(json["firebaseProjectId"]),
			firebaseAuthDomain: LiveConfig.field(json["firebaseAuthDomain"]),
			apiBaseUrl: base
		)
	}

	/// A trimmed string field; "" for anything else.
	private static func field(_ value: Any?) -> String {
		((value as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
	}
}
