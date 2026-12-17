package com.stak.demo.ui.live

import java.util.Locale
import java.util.UUID
import kotlin.math.abs

/**
 * The shared league's API objects (design 9.1, normative) and the rules the app applies to them, kept free of Android
 * classes so the JVM unit tests check them: parsing the answers, folding an order into GET /me, the order ids, which
 * failures are retried, and the strings the board and the failed sheet show. Fields the contract allows to be null
 * are nullable; fields the app does not read are ignored. Mirrors the Codable models of ios Live/LeagueApi.swift.
 */

/** PlayerRow: one place on a board, as the server ranks it (the uid never leaves the server). */
internal class LeaguePlayerRow(
	val rank: Int,
	/** The public player id. */
	val id: String,
	/** Already in public form ("Maya A."): shown as is. */
	val displayName: String,
	val initial: String,
	/** A photo the app can load; null = the initial. */
	val photoURL: String?,
	/** The period's return in percent units (9.4321 = +9.4321 %). */
	val returnPct: Double,
	/** Open positions. */
	val picks: Int,
	val isMe: Boolean,
)

/** MeRow: the caller on a board - unranked (rank null, listed false) until the first trade. */
internal class LeagueMeRow(
	val rank: Int?,
	val id: String?,
	val displayName: String,
	val initial: String,
	val photoURL: String?,
	val returnPct: Double,
	val picks: Int,
	val listed: Boolean,
	/** Places gained since the last close (+12 = up 12, -3 = down 3); null = no rank at the last close. */
	val rankChange: Int?,
	val provisional: Boolean,
)

/** GET /api/league/leaderboard (9.5). */
internal class LeagueBoard(
	val period: String,
	/** "Trailing 7 days" or "All time". */
	val label: String,
	val asOf: String?,
	val stale: Boolean,
	val playerCount: Int,
	val top: List<LeaguePlayerRow>,
	val around: List<LeaguePlayerRow>,
	val me: LeagueMeRow,
) {
	/** "· · ·" goes before the rows around the caller only where ranks are skipped (9.5). */
	val gapBeforeAround: Boolean get() = around.isNotEmpty() && around.first().rank > top.size + 1
}

/** AccountSummary: the account valued now (9.1). */
internal class LeagueSummary(
	val startingCash: Double,
	val cash: Double,
	val positionsValue: Double,
	val value: Double,
	val allTimeChange: Double,
	val allTimePct: Double,
	/** The trailing 7 days. */
	val weekChange: Double,
	val weekPct: Double,
	val rankWeek: Int?,
	val rankAllTime: Int?,
	val picks: Int,
	val tradeCount: Int,
)

/** Position: a holding valued at the latest real price. */
internal class LeaguePosition(
	val symbol: String,
	val name: String,
	val shares: Double,
	val avgPrice: Double,
	val costBasis: Double,
	val price: Double,
	val value: Double,
	val gain: Double,
	val gainPct: Double,
	val dayChangePct: Double?,
	val weekChange: Double?,
	val vsMarketPct: Double?,
	val firstBoughtAt: String?,
	val lastTradeAt: String?,
)

/** Realized: one of the 20 latest sells. */
internal class LeagueRealized(
	val tradeId: String,
	val symbol: String,
	val soldAt: String,
	val shares: Double,
	val price: Double,
	val amount: Double,
	val realizedPnl: Double,
	val closedPosition: Boolean,
)

/** Trade: one fill; `id` is the clientOrderId the app sent. */
internal class LeagueTrade(
	val id: String,
	val side: String,
	val symbol: String,
	val shares: Double,
	/** The fill price. */
	val price: Double,
	val amount: Double,
	val realizedPnl: Double?,
	val cashAfter: Double,
	val closedPosition: Boolean,
	val filledAt: String,
)

/** GET /api/league/me (9.2). */
internal class LeagueMe(
	/** False until the first order. */
	val joined: Boolean,
	val playerInitial: String?,
	val playerPhotoURL: String?,
	val account: LeagueSummary,
	/** Newest trade first. */
	val positions: List<LeaguePosition>,
	val realized: List<LeagueRealized>,
)

/** POST /api/league/orders' answer (9.4). */
internal class LeagueOrderResult(
	/** True when the same clientOrderId had filled before: the first result, not a second fill. */
	val replayed: Boolean,
	val trade: LeagueTrade,
	/** The position after the fill; null when a sell closed it. */
	val position: LeaguePosition?,
	val account: LeagueSummary,
)

internal object LeagueContract {
	fun board(o: JsonObj): LeagueBoard? {
		val me = o.obj("me")?.let(::meRow) ?: return null
		return LeagueBoard(
			period = o.text("period").ifEmpty { "week" },
			label = o.text("label"),
			asOf = o.str("asOf"),
			stale = o.bool("stale") ?: false,
			playerCount = o.int("playerCount") ?: 0,
			top = o.objects("top").mapNotNull(::row),
			around = o.objects("around").mapNotNull(::row),
			me = me,
		)
	}

	/** A row without its rank or public id is skipped. */
	fun row(o: JsonObj): LeaguePlayerRow? {
		val rank = o.int("rank") ?: return null
		val id = o.str("id")?.takeIf { it.isNotEmpty() } ?: return null
		val name = o.text("displayName")
		return LeaguePlayerRow(
			rank = rank,
			id = id,
			displayName = name,
			initial = o.text("initial").ifEmpty { name.take(1).uppercase(Locale.US) },
			photoURL = o.str("photoURL")?.takeIf { it.isNotEmpty() },
			returnPct = o.num("returnPct") ?: 0.0,
			picks = o.int("picks") ?: 0,
			isMe = o.bool("isMe") ?: false,
		)
	}

	fun meRow(o: JsonObj): LeagueMeRow {
		val name = o.text("displayName")
		val rank = o.int("rank")
		return LeagueMeRow(
			rank = rank,
			id = o.str("id")?.takeIf { it.isNotEmpty() },
			displayName = name,
			initial = o.text("initial").ifEmpty { name.take(1).uppercase(Locale.US) },
			photoURL = o.str("photoURL")?.takeIf { it.isNotEmpty() },
			returnPct = o.num("returnPct") ?: 0.0,
			picks = o.int("picks") ?: 0,
			// rank null <=> listed false (9.5).
			listed = o.bool("listed") ?: (rank != null),
			rankChange = o.int("rankChange"),
			provisional = o.bool("provisional") ?: false,
		)
	}

	fun summary(o: JsonObj): LeagueSummary {
		val allTime = o.obj("allTime")
		val week = o.obj("week")
		val rank = o.obj("rank")
		val start = o.num("startingCash") ?: 10_000.0
		return LeagueSummary(
			startingCash = start,
			cash = o.num("cash") ?: start,
			positionsValue = o.num("positionsValue") ?: 0.0,
			value = o.num("value") ?: start,
			allTimeChange = allTime?.num("change") ?: 0.0,
			allTimePct = allTime?.num("pct") ?: 0.0,
			weekChange = week?.num("change") ?: 0.0,
			weekPct = week?.num("pct") ?: 0.0,
			rankWeek = rank?.int("week"),
			rankAllTime = rank?.int("allTime"),
			picks = o.int("picks") ?: 0,
			tradeCount = o.int("tradeCount") ?: 0,
		)
	}

	/** A position without its symbol is skipped. */
	fun position(o: JsonObj): LeaguePosition? {
		val symbol = o.text("symbol").ifEmpty { return null }
		return LeaguePosition(
			symbol = symbol,
			name = o.text("name").ifEmpty { symbol },
			shares = o.num("shares") ?: 0.0,
			avgPrice = o.num("avgPrice") ?: 0.0,
			costBasis = o.num("costBasis") ?: 0.0,
			price = o.num("price") ?: 0.0,
			value = o.num("value") ?: 0.0,
			gain = o.num("gain") ?: 0.0,
			gainPct = o.num("gainPct") ?: 0.0,
			dayChangePct = o.num("dayChangePct"),
			weekChange = o.num("weekChange"),
			vsMarketPct = o.num("vsMarketPct"),
			firstBoughtAt = o.str("firstBoughtAt"),
			lastTradeAt = o.str("lastTradeAt"),
		)
	}

	fun realized(o: JsonObj): LeagueRealized? {
		val symbol = o.text("symbol").ifEmpty { return null }
		return LeagueRealized(
			tradeId = o.text("tradeId"),
			symbol = symbol,
			soldAt = o.text("soldAt"),
			shares = o.num("shares") ?: 0.0,
			price = o.num("price") ?: 0.0,
			amount = o.num("amount") ?: 0.0,
			realizedPnl = o.num("realizedPnl") ?: 0.0,
			closedPosition = o.bool("closedPosition") ?: false,
		)
	}

	fun trade(o: JsonObj): LeagueTrade? {
		val id = o.text("id").ifEmpty { return null }
		val symbol = o.text("symbol").ifEmpty { return null }
		return LeagueTrade(
			id = id,
			side = o.text("side"),
			symbol = symbol,
			shares = o.num("shares") ?: 0.0,
			price = o.num("price") ?: 0.0,
			amount = o.num("amount") ?: 0.0,
			realizedPnl = o.num("realizedPnl"),
			cashAfter = o.num("cashAfter") ?: 0.0,
			closedPosition = o.bool("closedPosition") ?: false,
			filledAt = o.text("filledAt"),
		)
	}

	/** Null without an account summary. */
	fun me(o: JsonObj): LeagueMe? {
		val account = o.obj("account")?.let(::summary) ?: return null
		val player = o.obj("player")
		return LeagueMe(
			joined = o.bool("joined") ?: false,
			playerInitial = player?.str("initial")?.takeIf { it.isNotEmpty() },
			playerPhotoURL = player?.str("photoURL")?.takeIf { it.isNotEmpty() },
			account = account,
			positions = o.objects("positions").mapNotNull(::position),
			realized = o.objects("realized").mapNotNull(::realized),
		)
	}

	/** Null without the trade or the account summary. */
	fun orderResult(o: JsonObj): LeagueOrderResult? {
		val trade = o.obj("trade")?.let(::trade) ?: return null
		val account = o.obj("account")?.let(::summary) ?: return null
		return LeagueOrderResult(
			replayed = o.bool("replayed") ?: false,
			trade = trade,
			position = o.obj("position")?.let(::position),
			account = account,
		)
	}

	/**
	 * GET /me's tree with an order's answer folded in, so the ledger moves at once with no extra GET (design 9.13):
	 * the account summary, the position (gone when a sell closed it, at the top otherwise) and, for a sell, a realized
	 * row (the 20 latest, newest first). A replayed answer folds in to the same result. Without the trade, `me` stands.
	 */
	fun mergeOrder(me: JsonObj?, order: JsonObj): JsonObj? {
		val trade = order.obj("trade") ?: return me
		val symbol = trade.text("symbol")
		val fields = LinkedHashMap(me?.fields ?: emptyMap())
		fields["joined"] = true
		order.obj("account")?.let { fields["account"] = it }
		val kept = (me?.objects("positions") ?: emptyList()).filter { it.text("symbol") != symbol }
		fields["positions"] = listOfNotNull(order.obj("position")) + kept
		var realized = me?.objects("realized") ?: emptyList()
		val id = trade.text("id")
		if (trade.text("side") == "sell" && realized.none { it.text("tradeId") == id }) {
			val row = JsonObj(
				linkedMapOf(
					"tradeId" to id,
					"symbol" to symbol,
					"soldAt" to trade.text("filledAt"),
					"shares" to (trade.num("shares") ?: 0.0),
					"price" to (trade.num("price") ?: 0.0),
					"amount" to (trade.num("amount") ?: 0.0),
					"realizedPnl" to (trade.num("realizedPnl") ?: 0.0),
					"closedPosition" to (trade.bool("closedPosition") ?: false),
				),
			)
			realized = listOf(row) + realized
		}
		fields["realized"] = realized.take(20)
		return JsonObj(fields)
	}
}

/** The board's strings (design 9.13), shared by the Leaderboard's You card and its tests. */
internal object LeagueText {
	/**
	 * The You card's rank move: "▲ 12 spots" in the up green (today's string), "▼ 3 spots" in the down red (decision O4,
	 * owner 2026-11-16), "new this week" with no rank at the last close (today's string); no move has no line.
	 */
	fun rankChange(change: Int?): String = when {
		change == null -> "new this week"
		change > 0 -> "▲ " + spots(change)
		change < 0 -> "▼ " + spots(-change)
		else -> ""
	}

	/** A drop reads in the down red (O4); every other line keeps the authored green. */
	fun isDrop(change: Int?): Boolean = change != null && change < 0

	/** "1 pick" / "12 picks" (product audit, 2026-09-05: a first buy read "1 picks"). */
	fun picks(count: Int): String = if (count == 1) "1 pick" else "$count picks"

	private fun spots(n: Int): String = if (n == 1) "1 spot" else "$n spots"

	/**
	 * X5 (lead, finish brief 5, 2026-11-22, from walk 6; owner: "it should same on website and on app"): a return on the
	 * leaderboard as the website prints it (its N23h rule, stak-demo-web live/format.ts signedPctOrZero): "+4.2%" and
	 * "-3.0%" as before, and a return that prints as zero at one decimal reads "0.0%" with no sign - it was "+0.0%".
	 */
	fun boardPct(pct: Double): String = if (printsZero(pct)) "0.0%" else String.format(java.util.Locale.US, "%+.1f%%", pct)

	/** The website's printsZero at one decimal (N23h): such a return is neutral and takes the label grey, #819ABB. */
	fun printsZero(pct: Double): Boolean = !pct.isFinite() || String.format(java.util.Locale.US, "%.1f", kotlin.math.abs(pct)).toDouble() == 0.0

	/**
	 * X4 (lead, finish brief 5, 2026-11-22): the You card's second line - "12 picks this week" on This week; on All time
	 * the count alone, as the demo board's All time reads (lead ruling C4).
	 */
	fun youPicks(count: Int, allTime: Boolean): String = if (allTime) picks(count) else picks(count) + " this week"

	/** The board's explainer: All time keeps the first sentence and drops the one that names This week (C4, X4). */
	fun explainer(allTime: Boolean): String =
		if (allTime) EXPLAINER_LEAD else "$EXPLAINER_LEAD This week ranks the trailing 7 days."

	private const val EXPLAINER_LEAD = "Percentage return, not dollar size, so everyone competes on the same scale."
}

/** An order's refusal: the HTTP status (0 = no answer) and the code the sheets read. */
internal class LeagueRefusal(val status: Int, val code: String)

/** How the league's failures are handled (design 9.0, 9.4, 9.12). */
internal object LeagueErrors {
	/** The failed sheet's authored reassurance (Chinedu_Mobile 1:6036). */
	const val AUTHORED_FAILED_LINE = "Prices are refreshing. Your paper cash wasn’t touched."

	/** Orders are blocked while the US market is closed (decision O3, owner 2026-11-16): the failed sheet says when they open. */
	const val MARKET_CLOSED_LINE = "The market is closed. Orders open at 9:30 ET."

	/**
	 * Whether a failed call is sent again by itself: only a 401, once, after the token is refreshed (design 9.0). An
	 * order refused with 409, 429 or 503 - or any other answer - is never sent again automatically (9.4): the sheet
	 * shows its failed state, and its Try again sends the same order id.
	 */
	fun retriesOnce(status: Int): Boolean = status == 401

	/** authMiddleware's code for a password account whose token says its email is not verified (backend src/authMiddleware.ts, 403). */
	const val EMAIL_NOT_VERIFIED = "email_not_verified"

	/**
	 * A whole failed answer (finish brief 2, lead ruling A8, 2026-11-16): a 401, as above - and a 403
	 * `email_not_verified` while the session knows the address IS verified. Such a token's email_verified claim is
	 * stale (the refresh that follows "Verify email" did not go through): the call gets the same single retry a 401
	 * gets, after ONE forced refresh. The second answer stands whatever it is - a second 403 fails as before - and an
	 * account that really is unverified is not asked again at all.
	 */
	fun retriesOnce(status: Int, code: String?, sessionVerified: Boolean): Boolean =
		retriesOnce(status) || (status == 403 && code == EMAIL_NOT_VERIFIED && sessionVerified)

	/**
	 * Is that single retry still the first send's account's to make (finish brief 3, lead ruling A4, 2026-11-16)?
	 * The retry takes its token from whatever session the phone holds by then - and the phone may have logged out
	 * and signed in to another account while the first answer was on its way. Sent regardless, the same request
	 * would run as that other account: DELETE /api/me would delete it, an order would trade on its ledger, and
	 * neither can be taken back. So `uidAtFirstSend`, the session noted before the first send, must still be the
	 * session - asked before the forced refresh and again after it. Otherwise nothing more is sent and the first
	 * answer stands as the failure it was. A call that left with no session has no retry to make.
	 */
	fun retryKeepsItsAccount(uidAtFirstSend: String?, uidNow: String?): Boolean = uidAtFirstSend != null && uidAtFirstSend == uidNow

	/** The API's `code` from an error body (`{ "error", "code", ... }`); null without one (authMiddleware's 401, the plain 429). */
	fun code(body: JsonObj?): String? = body?.str("code")?.takeIf { it.isNotEmpty() }

	/** An order's refusal, mapped by HTTP status first, then by code (9.0): the API's code, else "network" or "http_<status>". */
	fun refusal(status: Int, code: String?): LeagueRefusal =
		LeagueRefusal(status, code ?: if (status == 0) "network" else "http_$status")

	/** The failed sheet's line for a refusal: a closed market (409 market_closed) says when orders open (O3); everything else keeps the authored line. */
	fun failedLine(refusal: LeagueRefusal?): String =
		if (refusal != null && refusal.status == 409 && refusal.code == "market_closed") MARKET_CLOSED_LINE else AUTHORED_FAILED_LINE

	/** Refusals that mean the ledger moved elsewhere (the website, another phone): the standing is read again. */
	fun ledgerMoved(code: String): Boolean = code == "not_held" || code == "insufficient_cash" || code == "insufficient_value"
}

/**
 * Delete account's words on the Profile hub (decision O9, owner 2026-11-16; the confirmation is the lead's ruling of
 * the same day, verbatim), kept here so the JVM tests hold them to the letter. Mirrors ios Profile/ProfileView.swift
 * (deleteWarning, deleteError).
 */
internal object DeleteAccountText {
	/** A local or demo account: the sentence as it always read - the delete stays on this phone. */
	const val LOCAL_WARNING = "This removes your saves, paper portfolio and settings from this phone and signs you out. It can’t be undone."

	/** A live account is deleted on the STAK server too, so its sentence says everywhere. */
	const val LIVE_WARNING = "This deletes your STAK account everywhere: this phone, the website and the leaderboard. It can’t be undone."

	fun warning(live: Boolean): String = if (live) LIVE_WARNING else LOCAL_WARNING

	/**
	 * The line under "Delete my account" when the server delete did not go through (`status` 0 = no answer): no answer
	 * at all reads as the auth pages' network line, any other failure as their generic one; the account was left as it was.
	 */
	fun failed(status: Int): String = (if (status == 0) "Couldn’t reach STAK." else "Something went wrong.") + " Your account wasn’t deleted."
}

/**
 * Order ids (design 9.4): a ticket mints one when it opens and sends it with every confirm until the order fills, so
 * Try again after a failure - one that may have filled on a lost answer - replays on the server instead of filling
 * twice. The next order, after a fill, gets a fresh id.
 */
internal object OrderIds {
	private val FORMAT = Regex("[A-Za-z0-9_-]{8,64}")

	/** A fresh UUID v4 (36 characters of the contract's alphabet). */
	fun mint(): String = UUID.randomUUID().toString()

	/** The contract's clientOrderId: 8-64 characters of [A-Za-z0-9_-]. */
	fun valid(id: String): Boolean = FORMAT.matches(id)

	/** The id the ticket's next confirm sends: the same one after anything but a fill. */
	fun next(current: String, filled: Boolean, mint: () -> String = ::mint): String = if (filled) mint() else current
}

/**
 * A practice buy's size as the server takes it (design 9.4: "buy: amount required; finite; >= 1.00; ... at most 2
 * decimals"; backend services/league/constants.ts BUY_MIN_CENTS = 100, checked by ledger.ts parseOrder, which answers
 * 400 invalid_amount below it). Design 9.12 has a live account's Confirm stay gated under that minimum (finish brief
 * 2, lead ruling A9, 2026-11-16). The persona's and a local account's tickets have no such floor: nothing here is
 * asked of them.
 */
internal object LeagueOrders {
	/** The server's least buy, in cents: $1.00 (BUY_MIN_CENTS). */
	const val BUY_MIN_CENTS = 100L

	/** A stake in the whole cents an order carries. */
	fun cents(amount: Double): Long = Math.round(amount * 100)

	/** A stake as League.buy sends it: dollars with at most two decimals. */
	fun dollars(amount: Double): Double = cents(amount) / 100.0

	/** The server takes a buy of this stake: what is sent is at least its minimum. */
	fun meetsBuyMinimum(amount: Double): Boolean = cents(amount) >= BUY_MIN_CENTS

	/**
	 * The ticket's Confirm, as far as the server's minimum goes: a live account's waits for a stake the server takes;
	 * any other account's is not held back here (its own gate, the cash on hand, stands as it was).
	 */
	fun confirmable(live: Boolean, amount: Double): Boolean = !live || meetsBuyMinimum(amount)
}

/** The league's rows in the app's own string shapes (the local ledger's), so the Simulate parsers read them unchanged. */
internal object LeagueFormat {
	/** "▲ 2.4%" / "▼ 7.0%" for a day's move; "—" when it is unknown. */
	fun dayChange(pct: Double?): String {
		if (pct == null) return "—"
		return (if (pct < 0) "▼ " else "▲ ") + String.format(Locale.US, "%.1f%%", abs(pct))
	}

	/** "+20.8% ahead" / "-1.2% behind" against SPY since the first buy; the fresh buy's "Even with the market" when unknown. */
	fun vsMarket(pct: Double?): String {
		if (pct == null) return "Even with the market"
		return String.format(Locale.US, "%+.1f%% ", pct) + (if (pct >= 0) "ahead" else "behind")
	}

	/** "just bought" / "up 24% since" / "down 3% since": the portfolio row's move. */
	fun move(gainPct: Double): String = when {
		abs(gainPct) < 0.05 -> "just bought"
		else -> (if (gainPct >= 0) "up " else "down ") + Math.round(abs(gainPct)) + "% since"
	}
}

/**
 * Which way up a picked photo is (review, 2026-11-16). A camera often stores a portrait shot as sideways pixels with
 * an EXIF note saying how to turn it. The upload drops EXIF (design 7), the server strips what is left without turning
 * anything (backend services/league/photos.ts), and the platform's own decoder never reads the note - so the photo
 * other players and the website see would lie on its side while the phone's own avatar (the image loader does read
 * the note) stood upright. League.uploadable turns the pixels by this before it encodes them. Read here from the
 * file's first bytes, with no Android class, so the JVM tests check it against hand-built files.
 */
internal object PhotoOrientation {
	/** EXIF orientation 1: the pixels are upright as stored. */
	const val NORMAL = 1

	/** The head of a file that is read for it: the markers before the EXIF block and one whole block (at most 65,535 bytes). */
	const val HEAD_BYTES = 128 * 1024

	/** How a stored picture is turned upright: rotated clockwise by `degrees`, then mirrored left to right when `mirrored`. */
	class Turn(val degrees: Int, val mirrored: Boolean)

	/**
	 * A JPEG's EXIF orientation, 1 to 8 (TIFF tag 0x0112 in the APP1 "Exif" block), from the file's first bytes;
	 * [NORMAL] when they are no JPEG, carry no EXIF block or orientation, or the block is cut short or malformed.
	 */
	fun of(head: ByteArray): Int {
		if (head.size < 4 || u8(head, 0) != 0xFF || u8(head, 1) != 0xD8) return NORMAL
		var i = 2
		while (i + 4 <= head.size) {
			if (u8(head, i) != 0xFF) return NORMAL
			val marker = u8(head, i + 1)
			// A fill byte before the marker itself.
			if (marker == 0xFF) {
				i += 1
				continue
			}
			// Markers that stand alone, with no length after them.
			if (marker == 0x01 || marker in 0xD0..0xD8) {
				i += 2
				continue
			}
			// The picture's own data starts (SOS) or the file ends (EOI): no EXIF block came before it.
			if (marker == 0xDA || marker == 0xD9) return NORMAL
			val length = (u8(head, i + 2) shl 8) or u8(head, i + 3)
			if (length < 2) return NORMAL
			val start = i + 4
			val end = i + 2 + length
			if (marker == 0xE1 && end <= head.size && isExif(head, start, end)) return tiffOrientation(head, start + 6, end)
			i = end
		}
		return NORMAL
	}

	/** The turn that stands a picture of this EXIF orientation upright; null when it already is (1, or a value EXIF does not define). */
	fun turn(orientation: Int): Turn? = when (orientation) {
		2 -> Turn(0, mirrored = true)
		3 -> Turn(180, mirrored = false)
		4 -> Turn(180, mirrored = true)
		5 -> Turn(90, mirrored = true)
		6 -> Turn(90, mirrored = false)
		7 -> Turn(270, mirrored = true)
		8 -> Turn(270, mirrored = false)
		else -> null
	}

	/** An APP1 block is EXIF when it opens with "Exif" and two zero bytes (XMP shares the marker). */
	private fun isExif(b: ByteArray, start: Int, end: Int): Boolean =
		end - start >= 6 && u8(b, start) == 0x45 && u8(b, start + 1) == 0x78 && u8(b, start + 2) == 0x69 && u8(b, start + 3) == 0x66 &&
			u8(b, start + 4) == 0 && u8(b, start + 5) == 0

	/** The orientation entry of the TIFF block's first directory; `tiff` is where its byte-order mark sits. */
	private fun tiffOrientation(b: ByteArray, tiff: Int, end: Int): Int {
		if (tiff + 8 > end) return NORMAL
		val little = when {
			u8(b, tiff) == 0x49 && u8(b, tiff + 1) == 0x49 -> true
			u8(b, tiff) == 0x4D && u8(b, tiff + 1) == 0x4D -> false
			else -> return NORMAL
		}
		if (u16(b, tiff + 2, little) != 42) return NORMAL
		val directory = tiff + u32(b, tiff + 4, little)
		if (directory + 2 > end) return NORMAL
		val count = u16(b, directory.toInt(), little)
		for (k in 0 until count) {
			val entry = directory + 2 + 12L * k
			if (entry + 12 > end) return NORMAL
			val at = entry.toInt()
			if (u16(b, at, little) != 0x0112) continue
			// A SHORT by the standard; a few writers store it as a LONG.
			val value = when (u16(b, at + 2, little)) {
				3 -> u16(b, at + 8, little).toLong()
				4 -> u32(b, at + 8, little)
				else -> return NORMAL
			}
			return if (u32(b, at + 4, little) == 1L && value in 1L..8L) value.toInt() else NORMAL
		}
		return NORMAL
	}

	private fun u8(b: ByteArray, i: Int): Int = b[i].toInt() and 0xFF

	private fun u16(b: ByteArray, i: Int, little: Boolean): Int =
		if (little) u8(b, i) or (u8(b, i + 1) shl 8) else (u8(b, i) shl 8) or u8(b, i + 1)

	private fun u32(b: ByteArray, i: Int, little: Boolean): Long =
		if (little) u16(b, i, true).toLong() or (u16(b, i + 2, true).toLong() shl 16)
		else (u16(b, i, false).toLong() shl 16) or u16(b, i + 2, false).toLong()
}
