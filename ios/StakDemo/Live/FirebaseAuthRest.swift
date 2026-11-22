import Foundation

/// Firebase Auth by its REST API (design 9.14): the website's accounts, with no SDK and no package (owner,
/// 2026-11-16: the website and the apps share one account system). The key is the config file's (LiveConfig).
/// Every answer reaches its caller on the main queue. `transport` is the one seam a test swaps for recorded
/// JSON, so no real account is created and no email is sent while this is built or checked (house rule,
/// 2026-11-16). Mirrors android ui/live/FirebaseAuthRest.kt.
enum FirebaseAuthRest {
	/// A signed-in account's tokens; `expiresIn` in seconds.
	struct Tokens {
		let idToken: String
		let refreshToken: String
		let expiresIn: Double
		let uid: String
		let email: String
	}

	/// What accounts:lookup says about the account.
	struct Account {
		let email: String
		let emailVerified: Bool
		let displayName: String
		let photoUrl: String
		/// Milliseconds since 1970 (Firebase's createdAt); 0 when it is not given.
		let createdAtMs: Double
	}

	/// Firebase's error message, mapped to what the pages do with it (design 9.14). The message may carry a
	/// suffix after " : " ("WEAK_PASSWORD : Password should be at least 6 characters"): only the part before it counts.
	enum Failure: Error, Equatable {
		case emailExists
		case badCredentials
		case disabled
		case tooManyAttempts
		case weakPassword
		case invalidEmail
		/// The refresh token stopped working (TOKEN_EXPIRED, USER_DISABLED, INVALID_REFRESH_TOKEN): the session is over.
		case sessionOver
		/// USER_NOT_FOUND: the account no longer exists. The session is over as with `sessionOver`, and AuthSession
		/// reads it as the proof that a Delete account call whose answer never arrived went through (lead ruling L3,
		/// 2026-11-16).
		case accountGone
		/// No answer at all: offline, a timeout, the service out of reach.
		case network
		case other(String)

		/// The line under the form field (design 9.14; the field rules keep the AuthRules wording).
		var message: String {
			switch self {
			case .emailExists: return "An account with this email already exists"
			case .badCredentials: return "Email or password is incorrect"
			case .disabled: return "This account is disabled"
			case .tooManyAttempts: return "Too many attempts. Try again later."
			case .weakPassword: return "Use at least \(AuthRules.passwordMin) characters"
			case .invalidEmail: return "That doesn’t look like an email address"
			case .sessionOver, .accountGone: return "Sign in again to continue."
			case .network: return "Couldn’t reach STAK. Check your connection."
			case .other: return "Something went wrong. Try again."
			}
		}
	}

	/// One request out; its body, HTTP status (0 = no answer) and transport error back, on any queue.
	typealias Transport = (URLRequest, @escaping (Data?, Int, Error?) -> Void) -> Void

	/// URLSession; a test puts recorded answers here instead.
	static var transport: Transport = { request, finish in
		FirebaseAuthRest.session.dataTask(with: request) { data, response, error in
			finish(data, (response as? HTTPURLResponse)?.statusCode ?? 0, error)
		}.resume()
	}

	/// Auth calls wait 20 s for the first byte and 30 s in all, and never answer from a cache.
	private static let session: URLSession = {
		let config = URLSessionConfiguration.default
		config.timeoutIntervalForRequest = 20
		config.timeoutIntervalForResource = 30
		config.waitsForConnectivity = false
		config.requestCachePolicy = .reloadIgnoringLocalCacheData
		return URLSession(configuration: config)
	}()

	/// Create account: accounts:signUp.
	static func signUp(email: String, password: String, _ done: @escaping (Result<Tokens, Failure>) -> Void) {
		identity("signUp", ["email": email, "password": password, "returnSecureToken": true]) { json, failure in
			done(FirebaseAuthRest.tokens(json, failure, fallbackEmail: email))
		}
	}

	/// Sign in: accounts:signInWithPassword.
	static func signIn(email: String, password: String, _ done: @escaping (Result<Tokens, Failure>) -> Void) {
		identity("signInWithPassword", ["email": email, "password": password, "returnSecureToken": true]) { json, failure in
			done(FirebaseAuthRest.tokens(json, failure, fallbackEmail: email))
		}
	}

	/// The verification email (accounts:sendOobCode VERIFY_EMAIL). Its link opens the website's /verify-email page.
	static func sendVerification(idToken: String, _ done: @escaping (Failure?) -> Void) {
		identity("sendOobCode", ["requestType": "VERIFY_EMAIL", "idToken": idToken]) { _, failure in
			done(failure)
		}
	}

	/// The password-reset email (accounts:sendOobCode PASSWORD_RESET). Its link opens the website's reset page.
	static func sendPasswordReset(email: String, _ done: @escaping (Failure?) -> Void) {
		identity("sendOobCode", ["requestType": "PASSWORD_RESET", "email": email]) { _, failure in
			done(failure)
		}
	}

	/// The account's state (accounts:lookup): verified yet, its name and photo.
	static func lookup(idToken: String, _ done: @escaping (Result<Account, Failure>) -> Void) {
		identity("lookup", ["idToken": idToken]) { json, failure in
			if let failure {
				done(.failure(failure))
				return
			}
			guard let user = (json?["users"] as? [[String: Any]])?.first else {
				done(.failure(.other("lookup")))
				return
			}
			let account = Account(
				email: FirebaseAuthRest.text(user["email"]),
				emailVerified: (user["emailVerified"] as? Bool) ?? false,
				displayName: FirebaseAuthRest.text(user["displayName"]),
				photoUrl: FirebaseAuthRest.text(user["photoUrl"]),
				createdAtMs: Double(FirebaseAuthRest.text(user["createdAt"])) ?? 0
			)
			done(.success(account))
		}
	}

	/// A fresh ID token: securetoken's token endpoint, form-encoded, its answer in snake_case. A dead refresh
	/// token, or an account disabled since, is `.sessionOver`; an account deleted since (USER_NOT_FOUND) is
	/// `.accountGone`.
	static func refresh(refreshToken: String, _ done: @escaping (Result<Tokens, Failure>) -> Void) {
		guard let url = URL(string: "https://securetoken.googleapis.com/v1/token?key=" + escaped(LiveConfig.apiKey)) else {
			DispatchQueue.main.async { done(.failure(.other("url"))) }
			return
		}
		var request = URLRequest(url: url)
		request.httpMethod = "POST"
		request.setValue("application/x-www-form-urlencoded", forHTTPHeaderField: "Content-Type")
		request.setValue(bundleId, forHTTPHeaderField: "X-Ios-Bundle-Identifier")
		request.httpBody = ("grant_type=refresh_token&refresh_token=" + escaped(refreshToken)).data(using: .utf8)
		send(request) { json, failure in
			if let failure {
				done(.failure(failure == .disabled ? .sessionOver : failure))
				return
			}
			let idToken = FirebaseAuthRest.text(json?["id_token"])
			let next = FirebaseAuthRest.text(json?["refresh_token"])
			guard !idToken.isEmpty, !next.isEmpty else {
				done(.failure(.other("refresh")))
				return
			}
			let tokens = Tokens(
				idToken: idToken,
				refreshToken: next,
				expiresIn: Double(FirebaseAuthRest.text(json?["expires_in"])) ?? 3600,
				uid: FirebaseAuthRest.text(json?["user_id"]),
				email: ""
			)
			done(.success(tokens))
		}
	}

	/// Firebase's `{ "error": { "message": "EMAIL_EXISTS" } }` as a Failure (design 9.14).
	static func mapped(_ json: [String: Any]?, status: Int) -> Failure {
		let raw = ((json?["error"] as? [String: Any])?["message"] as? String) ?? ""
		let code = (raw.components(separatedBy: " : ").first ?? raw).trimmingCharacters(in: .whitespaces)
		switch code {
		case "EMAIL_EXISTS": return .emailExists
		case "INVALID_LOGIN_CREDENTIALS", "INVALID_PASSWORD", "EMAIL_NOT_FOUND": return .badCredentials
		case "USER_DISABLED": return .disabled
		case "TOO_MANY_ATTEMPTS_TRY_LATER": return .tooManyAttempts
		case "WEAK_PASSWORD": return .weakPassword
		case "INVALID_EMAIL": return .invalidEmail
		case "TOKEN_EXPIRED", "INVALID_REFRESH_TOKEN", "INVALID_ID_TOKEN": return .sessionOver
		// The account no longer exists (lead ruling L3, 2026-11-16): the session is over, for this reason.
		case "USER_NOT_FOUND": return .accountGone
		default: return .other(code.isEmpty ? "HTTP \(status)" : code)
		}
	}

	/// POSTs `body` as JSON to identitytoolkit's accounts:`method`.
	private static func identity(_ method: String, _ body: [String: Any], _ done: @escaping ([String: Any]?, Failure?) -> Void) {
		guard let url = URL(string: "https://identitytoolkit.googleapis.com/v1/accounts:" + method + "?key=" + escaped(LiveConfig.apiKey)),
			let payload = try? JSONSerialization.data(withJSONObject: body)
		else {
			DispatchQueue.main.async { done(nil, .other("request")) }
			return
		}
		var request = URLRequest(url: url)
		request.httpMethod = "POST"
		request.setValue("application/json", forHTTPHeaderField: "Content-Type")
		request.setValue(bundleId, forHTTPHeaderField: "X-Ios-Bundle-Identifier")
		request.httpBody = payload
		send(request, done)
	}

	/// Sends `request`; `done` gets (the JSON object, nil) or (nil, the failure), on the main queue.
	private static func send(_ request: URLRequest, _ done: @escaping ([String: Any]?, Failure?) -> Void) {
		transport(request) { data, status, error in
			let json: [String: Any]? = data.flatMap { (try? JSONSerialization.jsonObject(with: $0)) as? [String: Any] }
			let failure: Failure?
			if error != nil || status == 0 {
				failure = .network
			} else if (200..<300).contains(status) {
				failure = json == nil ? .other("body") : nil
			} else {
				failure = FirebaseAuthRest.mapped(json, status: status)
			}
			DispatchQueue.main.async { done(failure == nil ? json : nil, failure) }
		}
	}

	/// signUp's and signInWithPassword's answer as Tokens.
	private static func tokens(_ json: [String: Any]?, _ failure: Failure?, fallbackEmail: String) -> Result<Tokens, Failure> {
		if let failure { return .failure(failure) }
		let idToken = text(json?["idToken"])
		let refreshToken = text(json?["refreshToken"])
		let uid = text(json?["localId"])
		guard !idToken.isEmpty, !refreshToken.isEmpty, !uid.isEmpty else { return .failure(.other("tokens")) }
		let email = text(json?["email"])
		let tokens = Tokens(
			idToken: idToken,
			refreshToken: refreshToken,
			expiresIn: Double(text(json?["expiresIn"])) ?? 3600,
			uid: uid,
			email: email.isEmpty ? fallbackEmail : email
		)
		return .success(tokens)
	}

	/// A trimmed string field; "" for anything else.
	private static func text(_ value: Any?) -> String {
		((value as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
	}

	/// An iOS-restricted key checks the caller's bundle id (Google's own clients send it the same way).
	private static var bundleId: String { Bundle.main.bundleIdentifier ?? "com.stak.demo" }

	/// RFC 3986's unreserved characters; everything else in a query value is percent-encoded.
	private static let unreserved = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~")

	private static func escaped(_ value: String) -> String {
		value.addingPercentEncoding(withAllowedCharacters: unreserved) ?? value
	}
}
