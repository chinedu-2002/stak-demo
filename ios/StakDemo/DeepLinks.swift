import Foundation
import SwiftUI

/// Links the app is opened with (09 · Auth recovery, 2026-10-07): the password-reset mail's
/// stak://reset / https://stak.app/reset lands on Auth · Set a new password (1:5892). RootFlowView
/// records the link; the auth flow pushes the page at once, the tab shell when it is on screen.
/// The app links (owner, 2026-11-15; round 2 spec stage 3) - stak://news/{storyId}, stak://discover,
/// stak://stock/{symbol}, from onOpenURL or a notification tap (AppDelegate) - wait here for the tab
/// shell, which opens them once the splash and the account lock are behind, like the reset link.
/// Mirrors android navigation/DeepLinks.kt.
final class DeepLinks: ObservableObject {
	static let shared = DeepLinks()
	@Published var pendingReset = false
	/// An app link waiting for the tab shell (MainTabsView opens it, then clears it).
	@Published var pendingLink: AppLink? = nil

	/// The pages an app link opens (owner, 2026-11-15; round 2 spec stage 3). A story id the News feed
	/// does not carry opens the News tab, never the Apple fallback (MainTabsView).
	enum AppLink: Equatable {
		case news(id: String)
		case discover
		case stock(symbol: String)
	}

	/// True when the URL is the reset link.
	static func isReset(_ url: URL) -> Bool {
		if url.scheme == "stak" { return url.host == "reset" }
		return url.host == "stak.app" && url.path.trimmingCharacters(in: CharacterSet(charactersIn: "/")) == "reset"
	}

	/// The app link a URL names - stak://news/{storyId}, stak://discover, stak://stock/{symbol} - or nil
	/// (the reset link included). stak://news with no id is an unknown story: the News tab.
	/// Any app or web page can open a stak:// link, so only these shapes pass (mirrors android
	/// DeepLinks.parse): a story id of letters, digits and "-" (80 at most, else an unknown story), a
	/// symbol of capitals, digits, "." and "-" (10 at most, else no link) - never free text on a page.
	/// The host is matched exactly, as android's parse and its manifest filter match it: stak://NEWS/... is no
	/// link (round 2 follow-up I25).
	static func appLink(_ url: URL) -> AppLink? {
		guard url.scheme == "stak" else { return nil }
		let host = url.host ?? ""
		let first = url.pathComponents.filter { $0 != "/" }.first ?? ""
		switch host {
		case "news":
			return .news(id: fits(first, storyIdChars, maxLength: 80) ? first : "")
		case "discover":
			return .discover
		case "stock":
			let symbol = first.uppercased()
			guard fits(symbol, symbolChars, maxLength: 10) else { return nil }
			return .stock(symbol: symbol)
		default:
			return nil
		}
	}

	private static let storyIdChars = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-")
	private static let symbolChars = CharacterSet(charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.-")

	/// True when `text` is 1...maxLength characters, every one of them in `allowed`.
	private static func fits(_ text: String, _ allowed: CharacterSet, maxLength: Int) -> Bool {
		!text.isEmpty && text.unicodeScalars.count <= maxLength && text.unicodeScalars.allSatisfy { allowed.contains($0) }
	}

	/// Hands an app link to the tab shell, which opens it after the splash and the lock (MainTabsView). A
	/// link that arrives signed out waits for the shell the next sign-in brings up, as the reset link waits
	/// for the splash (mirrors android); Log out and Delete account drop a waiting link (SystemNotifier.signedOut).
	func open(_ link: AppLink) {
		pendingLink = link
	}

	private init() {}
}
