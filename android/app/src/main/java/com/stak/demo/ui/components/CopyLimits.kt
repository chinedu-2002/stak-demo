package com.stak.demo.ui.components

/**
 * Copy limits for the Go to Deck surfaces: the Home deck banner and every Discover deck card.
 *
 * Owner ruling (2026-11-15): Go to Deck "should have a hard one sentence". The backend build
 * of the deck carried so much text that the app felt cluttered and not fun to use. Each
 * surface therefore shows ONE sentence ([hardSentence]: the first sentence, within a
 * character budget), and the card's TIP well keeps its one authored line ([capped]).
 *
 * The authored copy already fits (checked 2026-11-15: banner 40 characters, headlines 61-74,
 * tips 49-50), so nothing changes on screen today; the limits exist so that live data can
 * never grow these cards. Character budgets, not line caps: every size here is (N * u).sp,
 * which follows the phone's text size, so a line cap would cut today's copy for anyone on
 * larger text. The budgets are the hand-off contract in android/README.md "Backend handoff".
 *
 * Mirrors ios/StakDemo/Components/CopyLimits.swift: both count characters as Unicode code
 * points, so the two apps cut exactly the same string.
 */
internal object CopyLimits {
	/** Home deck banner sentence (1:1184: a 156-wide box, two lines of Geist Light 12). */
	const val BANNER_MAX_CHARS = 48

	/** Deck card headline (1:1740 template: two lines of Geist 16). */
	const val HEADLINE_MAX_CHARS = 80

	/** Deck card tip (1:2061: ONE line, 265 wide, of Geist 11). */
	const val TIP_MAX_CHARS = 50

	/** Words whose period does not end a sentence ("Apple Inc. ships"). */
	private val ABBREVIATIONS = setOf(
		"inc", "corp", "co", "ltd", "llc", "plc", "u.s", "u.k", "vs", "e.g", "i.e",
		"etc", "mr", "mrs", "ms", "dr", "st", "jr", "no",
	)

	/** The first sentence of [text], cut to [maxChars] with an ellipsis if it is still longer. */
	fun hardSentence(text: String, maxChars: Int): String = capped(oneSentence(text), maxChars)

	/**
	 * Everything up to and including the first '.', '!' or '?' that ends a sentence: one
	 * followed by a space or the end of the text, not inside a number ("2.4%") and not after
	 * an abbreviation above. Text with no sentence end comes back trimmed and whole.
	 */
	fun oneSentence(text: String): String {
		val s = text.trim()
		for (i in s.indices) {
			val c = s[i]
			if (c != '.' && c != '!' && c != '?') continue
			if (i < s.lastIndex && !s[i + 1].isWhitespace()) continue
			if (c == '.') {
				val word = s.substring(0, i).takeLastWhile { !it.isWhitespace() }.lowercase().trimStart('(', '"', '\'')
				if (word in ABBREVIATIONS) continue
			}
			return s.substring(0, i + 1)
		}
		return s
	}

	/** [text] when it has at most [maxChars] characters, else cut at a word end plus an ellipsis. */
	fun capped(text: String, maxChars: Int): String {
		if (maxChars < 2 || text.codePointCount(0, text.length) <= maxChars) return text
		val head = text.substring(0, text.offsetByCodePoints(0, maxChars - 1))
		val space = head.lastIndexOf(' ')
		val cut = (if (space > 0) head.substring(0, space) else head).trimEnd(' ', ',', ';', ':', '-')
		return cut + "…"
	}
}
