import Foundation

/// Copy limits for the Go to Deck surfaces: the Home deck banner and every Discover deck card.
///
/// Owner ruling (2026-11-15): Go to Deck "should have a hard one sentence". The backend build
/// of the deck carried so much text that the app felt cluttered and not fun to use. Each
/// surface therefore shows ONE sentence (`hardSentence`: the first sentence, within a
/// character budget), and the card's TIP well keeps its one authored line (`capped`).
///
/// The authored copy already fits (checked 2026-11-15: banner 40 characters, headlines 61-74,
/// tips 49-50), so nothing changes on screen today; the limits exist so that live data can
/// never grow these cards. Character budgets, not line limits: text here follows the phone's
/// text size, so a line limit would cut today's copy for anyone on larger text. The budgets
/// are the hand-off contract in ios/README.md "Backend handoff".
///
/// Mirrors android ui/components/CopyLimits.kt: both count characters as Unicode code points
/// (Unicode scalars here), so the two apps cut exactly the same string.
enum CopyLimits {
	/// Home deck banner sentence (1:1184: a 156-wide box, two lines of Geist Light 12).
	static let bannerMaxChars = 48

	/// Deck card headline (1:1740 template: two lines of Geist 16).
	static let headlineMaxChars = 80

	/// Deck card tip (1:2061: ONE line, 265 wide, of Geist 11).
	static let tipMaxChars = 50

	/// Words whose period does not end a sentence ("Apple Inc. ships").
	private static let abbreviations: Set<String> = [
		"inc", "corp", "co", "ltd", "llc", "plc", "u.s", "u.k", "vs", "e.g", "i.e",
		"etc", "mr", "mrs", "ms", "dr", "st", "jr", "no",
	]

	/// The first sentence of `text`, cut to `maxChars` with an ellipsis if it is still longer.
	static func hardSentence(_ text: String, maxChars: Int) -> String {
		capped(oneSentence(text), maxChars: maxChars)
	}

	/// Everything up to and including the first ".", "!" or "?" that ends a sentence: one
	/// followed by a space or the end of the text, not inside a number ("2.4%") and not after
	/// an abbreviation above. Text with no sentence end comes back trimmed and whole.
	static func oneSentence(_ text: String) -> String {
		let chars = Array(text.trimmingCharacters(in: .whitespacesAndNewlines))
		for i in chars.indices {
			let c = chars[i]
			guard c == "." || c == "!" || c == "?" else { continue }
			if i < chars.count - 1 && !chars[i + 1].isWhitespace { continue }
			if c == "." {
				var start = i
				while start > 0 && !chars[start - 1].isWhitespace { start -= 1 }
				var word = String(chars[start..<i]).lowercased()
				while let first = word.first, first == "(" || first == "\"" || first == "'" {
					word.removeFirst()
				}
				if abbreviations.contains(word) { continue }
			}
			return String(chars[0...i])
		}
		return String(chars)
	}

	/// `text` when it has at most `maxChars` characters, else cut at a word end plus an ellipsis.
	static func capped(_ text: String, maxChars: Int) -> String {
		let scalars = text.unicodeScalars
		guard maxChars >= 2, scalars.count > maxChars else { return text }
		let head = String(String.UnicodeScalarView(scalars.prefix(maxChars - 1)))
		var cut = head
		if let space = head.lastIndex(of: " "), space > head.startIndex {
			cut = String(head[..<space])
		}
		while let last = cut.last, " ,;:-".contains(last) {
			cut.removeLast()
		}
		return cut + "\u{2026}"
	}
}
