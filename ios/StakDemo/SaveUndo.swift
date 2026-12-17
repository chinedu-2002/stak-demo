import SwiftUI
import UIKit

/// Undo after Unsave (owner's pick, idea 5, 2026-11-15: "3, 4, 5,7 on any"; picks spec). An Unsave on a stock
/// page, or Remove from a collection's long press, takes a stock out of three places: this deck run's saves, My
/// STAK (with the day it was saved) and its saved stories. SaveUndo notes what each of them held, makes the same
/// three removals as before, and puts up the shell's "Removed from My STAK" pill with its Undo (MainTabsView);
/// Undo puts back exactly what was there - the original saved day included ("Since you saved" reads on), or no
/// day for the persona's seeded saves. The pill stays 4 s, 10 s while VoiceOver runs; then the removal stands.
/// A new Unsave replaces it. The Discover deck's Saved chip keeps its own pill without Undo: the card stays on
/// the deck to save again. Mirrors android ui/SaveUndo.kt.
final class SaveUndo: ObservableObject {
	static let shared = SaveUndo()

	/// What one Unsave took away.
	struct Snapshot {
		/// Each Unsave's own: the pill and its timer follow the newest one.
		let id: UUID
		let symbol: String
		/// The stock was among this deck run's saves (DeckSession.saved).
		let inDeckRun: Bool
		/// The stock was in My STAK (MyStakHoldings.tickers).
		let held: Bool
		/// The day this account saved it (days since 1970); nil for a save with no day - the persona's seed.
		let savedDay: Int?
		/// The saved stories (NewsSaves ids) whose stock it is.
		let storyIds: [String]
		/// The page that ran the Unsave, when it stays up: Stock detail's Discover entry turns its CTAs back to the
		/// saved block (Practice buy + Unsave), as android's does.
		let onUndo: (() -> Void)?
	}

	/// The Unsave the pill offers to undo; nil = no pill.
	@Published private(set) var pending: Snapshot? = nil

	/// Stock detail's two Unsave buttons and a collection's Remove: the three removals they made before, once
	/// SaveUndo has noted what each store held. `onUndo`: the page that stays up after the Unsave, told when Undo
	/// puts the stock back.
	func unsave(_ symbol: String, onUndo: (() -> Void)? = nil) {
		let snapshot = Snapshot(
			id: UUID(),
			symbol: symbol,
			inDeckRun: DeckSession.shared.saved.contains(symbol),
			held: MyStakHoldings.shared.tickers.contains(symbol),
			savedDay: MyStakHoldings.shared.savedDay(symbol),
			storyIds: NewsSaves.shared.ids.filter { NewsArticleFeed.ticker(of: $0) == symbol }.sorted(),
			onUndo: onUndo
		)
		DeckSession.shared.saved.remove(symbol)
		MyStakHoldings.shared.remove(symbol)
		NewsSaves.shared.removeStories(ticker: symbol)
		pending = snapshot
		// Screen readers hear it as the pill comes up (android's polite live region on its pill); one run-loop
		// turn later, once a page the Unsave closed has gone.
		DispatchQueue.main.async {
			UIAccessibility.post(notification: .announcement, argument: "Removed from My STAK")
		}
		// 4 s, or 10 s while VoiceOver runs (picks spec); then the removal stands. A newer Unsave owns the pill by
		// then, and its own timer ends it.
		let seconds: Double = UIAccessibility.isVoiceOverRunning ? 10 : 4
		DispatchQueue.main.asyncAfter(deadline: .now() + seconds) {
			if self.pending?.id == snapshot.id { self.pending = nil }
		}
	}

	/// The pill's Undo: everything the Unsave took, back as it was - each store only what it held - then the pill
	/// goes, with no second message.
	func undo() {
		guard let snapshot = pending else { return }
		if snapshot.inDeckRun { DeckSession.shared.saved.insert(snapshot.symbol) }
		if snapshot.held { MyStakHoldings.shared.restore(snapshot.symbol, savedDay: snapshot.savedDay) }
		NewsSaves.shared.restore(snapshot.storyIds)
		pending = nil
		if let onUndo = snapshot.onUndo { onUndo() }
	}

	/// Every account change starts with no pill (Session.applyAccount): an Unsave made on one account is never
	/// undone into another.
	func clear() {
		pending = nil
	}

	private init() {}
}

/// M7's fades for the Undo pill (MainTabsView) and the Discover deck's toast (owner ruling 2026-11-21, "All of them" to
/// the lead's option 15, "Soft fades instead of hard cuts inside pages: loading screens, the toast and the Undo pill";
/// finish brief 5): in over 150 ms and out over 200 ms, ease-out; their times on screen and their places are unchanged.
/// A pill already up stays up for a new message or a new unsave - it fades only as it comes and as it goes. Mirrors
/// android UndoPillFade (ui/SaveUndo.kt).
enum UndoPillFade {
	static let inSeconds: Double = 0.15
	static let outSeconds: Double = 0.2

	/// The fade for a pill that is now `showing` (coming) or not (going).
	static func animation(showing: Bool) -> Animation {
		.easeOut(duration: showing ? UndoPillFade.inSeconds : UndoPillFade.outSeconds)
	}
}
