package com.stak.demo.ui.live

import android.content.ContentResolver
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import androidx.compose.runtime.getValue
import androidx.core.graphics.scale
import androidx.core.net.toUri
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.stak.demo.ui.MyStakHoldings
import com.stak.demo.ui.Session
import com.stak.demo.ui.StakStore
import com.stak.demo.ui.UserProfile
import com.stak.demo.ui.simulate.LiveFigures
import com.stak.demo.ui.simulate.PaperPortfolio
import com.stak.demo.ui.simulate.PickSpec
import com.stak.demo.ui.simulate.Position
import com.stak.demo.ui.simulate.Realized
import com.stak.demo.ui.simulate.SimPick
import java.io.ByteArrayOutputStream
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale
import kotlin.math.abs
import kotlinx.coroutines.CoroutineExceptionHandler
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.async
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

/**
 * The shared league for a live account (owner, 2026-11-16: "in live it should show user where they rank and they can
 * see other user where rank as well" and "it should same on website and on app"; design section 11): the caller's
 * standing and ledger (GET /api/league/me), the two boards - This week, the trailing 7 days, and All time - and
 * practice orders filled on the server at the real price. The persona and local accounts never reach it: [isLive] is
 * false for them, nothing here runs and they keep their authored or local figures. The last good answers are kept
 * per account (StakStore "new." bucket: league.me, league.board.week, league.board.allTime) so an offline launch
 * shows the last real figures. Calls run in the store's own scope, so a page that closes mid-call never cuts an order
 * or an upload in half (the house's other background scope is PriceMoves'). Mirrors ios Live/League.swift.
 */
internal object League {
	enum class Status { IDLE, LOADING, READY, FAILED }

	/** An order's end: filled (the server's answer), or refused - market_closed, quote_unavailable, insufficient_cash, not_held, network... */
	sealed class Outcome {
		class Filled(val result: LeagueOrderResult) : Outcome()
		class Refused(val refusal: LeagueRefusal) : Outcome()
	}

	const val WEEK = "week"
	const val ALL_TIME = "allTime"

	private const val KEY_ME = "league.me"
	private const val KEY_BOARD = "league.board."
	private const val KEY_SYNC_NAME = "league.sync.name"
	private const val KEY_SYNC_PHOTO = "league.sync.photo"

	/** The public name the website shows an account that has none (design 7): never pushed back as a chosen name. */
	const val UNNAMED = "STAK User"

	private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main + CoroutineExceptionHandler { _, _ -> })
	/** The application's resolver: the photo upload reads the picked file through it. */
	private var resolver: ContentResolver? = null

	/** GET /api/league/me's last answer, or an order's update of it. */
	var me by mutableStateOf<LeagueMe?>(null)
		private set
	/** The same answer as a tree: an order's answer is folded into it (LeagueContract.mergeOrder). */
	private var meTree: JsonObj? = null
	var weekBoard by mutableStateOf<LeagueBoard?>(null)
		private set
	var allTimeBoard by mutableStateOf<LeagueBoard?>(null)
		private set
	var weekStatus by mutableStateOf(Status.IDLE)
		private set
	var allTimeStatus by mutableStateOf(Status.IDLE)
		private set

	/** One profile push of each kind in flight. */
	private var pushingName = false
	private var pushingPhoto = false

	/**
	 * How many orders' answers have been folded into the ledger. A GET /me that left before one of them and comes back
	 * after it holds the books from before that fill: [refreshMe] drops such an answer rather than take the position
	 * back out of the portfolio until the next read (review, 2026-11-16). Main thread only, as every write here.
	 */
	private var ordersApplied = 0

	/** A live account is signed in: the config file is in the APK, the account is not the persona, and its session holds a uid. */
	val isLive: Boolean get() = LiveConfig.available && !Session.demoAccount && AuthSession.uid != null

	/** Session.init: the resolver the photo upload decodes with. */
	fun init(context: Context) {
		resolver = context.applicationContext.contentResolver
	}

	fun board(period: String): LeagueBoard? = if (period == ALL_TIME) allTimeBoard else weekBoard

	fun status(period: String): Status = if (period == ALL_TIME) allTimeStatus else weekStatus

	/**
	 * Session.applyAccount() - launch, every sign-in and sign-out: a live account's last answers from its cache, over
	 * the ledger PaperPortfolio.reset just cleared; any other account empties the store.
	 */
	fun load() {
		if (!isLive) {
			me = null
			meTree = null
			weekBoard = null
			allTimeBoard = null
			weekStatus = Status.IDLE
			allTimeStatus = Status.IDLE
			return
		}
		meTree = JsonTree.obj(StakStore.getString(KEY_ME))
		me = meTree?.let { LeagueContract.me(it) }
		weekBoard = JsonTree.obj(StakStore.getString(KEY_BOARD + WEEK))?.let { LeagueContract.board(it) }
		allTimeBoard = JsonTree.obj(StakStore.getString(KEY_BOARD + ALL_TIME))?.let { LeagueContract.board(it) }
		weekStatus = Status.IDLE
		allTimeStatus = Status.IDLE
		me?.let { apply(it) }
		// A profile push that failed goes again here, at the next launch (design 10.3).
		syncProfile()
	}

	/** Session.signInLive: the website's profile doc (its own first call), the standing, this week's board, and the name and photo a new account just chose. */
	fun didSignIn() {
		if (!isLive) return
		scope.launch { LeagueApi.touchProfileDoc() }
		refreshMe()
		refreshBoard(WEEK)
		syncProfile()
	}

	/** GET /api/league/me: on Simulate's open, back in the foreground, after a sign-in (design 9.13). A failure keeps the last answer. */
	fun refreshMe() {
		if (!isLive) return
		val uid = AuthSession.uid
		val orders = ordersApplied
		scope.launch {
			val reply = LeagueApi.me()
			if (reply !is LeagueApi.Reply.Ok || !isLive || AuthSession.uid != uid) return@launch
			// An order filled while this read was out: its own answer is the newer ledger (ordersApplied).
			if (orders != ordersApplied) return@launch
			val next = LeagueContract.me(reply.answer.tree) ?: return@launch
			meTree = reply.answer.tree
			me = next
			StakStore.putString(KEY_ME, reply.answer.text)
			apply(next)
		}
	}

	/**
	 * GET /api/league/leaderboard for WEEK or ALL_TIME: the Leaderboard's open, its chips and every 60 s while it is up;
	 * Simulate's open for the week (design 9.13). A failure keeps the last board; one call per board at a time.
	 */
	fun refreshBoard(period: String) {
		if (!isLive || status(period) == Status.LOADING) return
		val uid = AuthSession.uid
		setStatus(period, Status.LOADING)
		scope.launch {
			val reply = LeagueApi.leaderboard(period)
			if (!isLive || AuthSession.uid != uid) {
				setStatus(period, Status.IDLE)
				return@launch
			}
			val board = (reply as? LeagueApi.Reply.Ok)?.answer?.tree?.let { LeagueContract.board(it) }
			if (reply is LeagueApi.Reply.Ok && board != null) {
				if (period == ALL_TIME) allTimeBoard = board else weekBoard = board
				StakStore.putString(KEY_BOARD + period, reply.answer.text)
				setStatus(period, Status.READY)
			} else {
				setStatus(period, Status.FAILED)
			}
		}
	}

	/**
	 * A practice buy of `amount` paper dollars, filled on the server at the live price (design 11.2). `orderId` is the
	 * ticket's own (OrderIds): a retry of the same confirm replays on the server and never fills twice (9.4).
	 */
	suspend fun buy(symbol: String, amount: Double, orderId: String): Outcome {
		// The same cents the ticket's Confirm was gated on (LeagueOrders; finish brief 2, A9, 2026-11-16).
		val dollars = LeagueOrders.dollars(amount)
		return order(mapOf("clientOrderId" to orderId, "side" to "buy", "symbol" to symbol, "amount" to dollars), bought = symbol)
	}

	/** A practice sell of `portion` of the position: 1 = All, 0.5 = Half, Custom's dollars as their share of it. */
	suspend fun sell(symbol: String, portion: Double, orderId: String): Outcome =
		order(mapOf("clientOrderId" to orderId, "side" to "sell", "symbol" to symbol, "portion" to portion.coerceIn(0.0001, 1.0)), bought = null)

	/**
	 * The name and photo other players see (owner, 2026-11-16: "Name and photo"; design 10.3): pushed after Profile
	 * setup's Proceed and every profile save, only when they changed since the last push that went through - fire and
	 * forget; a failure is tried again at the next save or launch. A name or photo the server refuses as such (400,
	 * 413) is not sent again until it changes.
	 */
	fun syncProfile() {
		if (!isLive) return
		val uid = AuthSession.uid
		val name = UserProfile.displayName.trim()
		if (name.isNotEmpty() && name != UNNAMED && name != StakStore.getString(KEY_SYNC_NAME) && !pushingName) {
			pushingName = true
			scope.launch {
				val reply = LeagueApi.putProfile(name)
				pushingName = false
				if (AuthSession.uid != uid) return@launch
				if (reply is LeagueApi.Reply.Ok || (reply as? LeagueApi.Reply.Failed)?.status == 400) StakStore.putString(KEY_SYNC_NAME, name)
			}
		}
		// A new pick is a new file (avatar_<millis>.jpg), so its URI marks the photo that was sent.
		val photo = UserProfile.photoUri ?: return
		val files = resolver ?: return
		if (pushingPhoto || photo == StakStore.getString(KEY_SYNC_PHOTO)) return
		pushingPhoto = true
		scope.launch {
			val jpeg = withContext(Dispatchers.IO) { uploadable(files, photo) }
			val reply = jpeg?.let { LeagueApi.putPhoto(android.util.Base64.encodeToString(it, android.util.Base64.NO_WRAP)) }
			pushingPhoto = false
			if (AuthSession.uid != uid) return@launch
			val status = (reply as? LeagueApi.Reply.Failed)?.status
			// A file that cannot be read as an image is not tried again either: only a new pick is.
			if (jpeg == null || reply is LeagueApi.Reply.Ok || status == 400 || status == 413) StakStore.putString(KEY_SYNC_PHOTO, photo)
		}
	}

	/** Runs `block` in the store's own scope and waits for it: a caller that stops waiting does not cut the call short. */
	suspend fun <T> background(block: suspend () -> T): T = scope.async { block() }.await()

	private fun setStatus(period: String, status: Status) {
		if (period == ALL_TIME) allTimeStatus = status else weekStatus = status
	}

	/**
	 * Sends an order in the store's own scope: a sheet closed mid-order stops waiting, and the fill still lands in the
	 * ledger. The refusal codes that mean the ledger moved elsewhere read the standing again.
	 */
	private suspend fun order(body: Map<String, Any>, bought: String?): Outcome {
		if (!isLive) return Outcome.Refused(LeagueErrors.refusal(0, "signed_out"))
		val uid = AuthSession.uid
		return scope.async {
			when (val reply = LeagueApi.order(body)) {
				is LeagueApi.Reply.Ok -> {
					val result = LeagueContract.orderResult(reply.answer.tree)
					if (AuthSession.uid != uid) return@async Outcome.Refused(LeagueErrors.refusal(0, "signed_out"))
					if (result == null) {
						// Filled, by its status, in a shape this build cannot read: the standing is read again.
						refreshMe()
						return@async Outcome.Refused(LeagueErrors.refusal(200, "decode"))
					}
					applyOrder(reply.answer.tree)
					// A bought stock is in your STAK, as on the local ledger (Codex review, PR #167).
					bought?.let { MyStakHoldings.add(it) }
					Outcome.Filled(result)
				}
				is LeagueApi.Reply.Failed -> {
					val refusal = LeagueErrors.refusal(reply.status, reply.code)
					if (LeagueErrors.ledgerMoved(refusal.code)) refreshMe()
					Outcome.Refused(refusal)
				}
			}
		}.await()
	}

	/** An order's answer moves the ledger at once (design 9.13: no extra GET after an order). */
	private fun applyOrder(order: JsonObj) {
		// Counted first: whatever becomes of the merge, a read that left before this fill is older than it.
		ordersApplied += 1
		val merged = LeagueContract.mergeOrder(meTree, order) ?: return
		val next = LeagueContract.me(merged) ?: return
		meTree = merged
		me = next
		StakStore.putString(KEY_ME, JsonWriter.write(merged))
		apply(next)
	}

	/**
	 * The server's ledger into the one store every Simulate screen reads (design 11.1): PaperPortfolio's live figures,
	 * cash, positions and realized rows. Its getters keep the persona's and local accounts' paths as they were.
	 */
	private fun apply(me: LeagueMe) {
		val account = me.account
		PaperPortfolio.applyLive(
			LiveFigures(
				value = account.value,
				allTimeGain = account.allTimeChange,
				weekGain = account.weekChange,
				weekPct = account.weekPct,
				weekRank = account.rankWeek,
				picks = account.picks,
			),
			cash = account.cash,
			positions = me.positions.map(::pickPosition),
			realized = me.realized.map(::soldRow),
		)
	}

	// ---- the server's ledger in the app's row shapes (design 11.1) ----------------------------------------------

	/** A position as the Simulate screens' PickSpec and portfolio row, in the strings the local ledger writes. */
	fun pickPosition(p: LeaguePosition): Position {
		val up = p.gain >= 0
		val day = shortDay(p.firstBoughtAt)
		val avg = PaperPortfolio.usd(p.avgPrice)
		val signed = PaperPortfolio.signedUsd(p.gain)
		val spec = PickSpec(
			symbol = p.symbol,
			badge = p.symbol.take(1),
			company = p.name,
			priceNow = PaperPortfolio.usd(p.price),
			pickedLine = "Picked $day at $avg",
			priceThen = avg,
			gain = signed,
			gainPct = String.format(Locale.US, "%.1f%%", abs(p.gainPct)),
			up = up,
			shares = String.format(Locale.US, "%.4f", p.shares),
			stakeValue = PaperPortfolio.usd(p.value),
			vsMarket = LeagueFormat.vsMarket(p.vsMarketPct),
			ahead = (p.vsMarketPct ?: 0.0) >= 0,
			dayChange = LeagueFormat.dayChange(p.dayChangePct),
			stakeBasis = PaperPortfolio.stakeLabel(p.costBasis),
			weekGain = PaperPortfolio.signedUsd(p.weekChange ?: 0.0),
		)
		val row = SimPick(spec.badge, p.symbol, "Picked $day · ${LeagueFormat.move(p.gainPct)}", signed, PaperPortfolio.signedPct(p.gainPct), up)
		return Position(spec, row)
	}

	/** A sell as the portfolio's SOLD · REALIZED row. */
	fun soldRow(r: LeagueRealized): Realized {
		val up = r.realizedPnl >= 0
		return Realized(
			badge = r.symbol.take(1),
			ticker = r.symbol,
			sub = "Sold ${shortDay(r.soldAt)} · ${if (up) "profit banked" else "loss realized"}",
			amount = PaperPortfolio.signedUsd(r.realizedPnl),
			up = up,
		)
	}

	/** The Position closed / reduced receipt (73:855) for a live sell: the server's shares, proceeds and gain. */
	fun soldSpec(pick: PickSpec, trade: LeagueTrade): PickSpec {
		val gain = trade.realizedPnl ?: 0.0
		return pick.copy(
			priceNow = PaperPortfolio.usd(trade.price),
			gain = PaperPortfolio.signedUsd(gain),
			up = gain >= 0,
			shares = String.format(Locale.US, "%.4f", trade.shares),
			stakeValue = PaperPortfolio.usd(trade.amount),
			stakeBasis = PaperPortfolio.stakeLabel(trade.amount - gain),
		)
	}

	/** "Nov 16" for an API time (ISO-8601) on this phone's calendar; today when it is missing or unreadable. */
	private fun shortDay(iso: String?): String {
		val date = iso?.let { runCatching { Instant.parse(it).atZone(ZoneId.systemDefault()).toLocalDate() }.getOrNull() } ?: LocalDate.now()
		return date.format(DAY)
	}

	private val DAY = DateTimeFormatter.ofPattern("MMM d", Locale.US)

	/**
	 * The photo as the server takes it (design 7): a JPEG at most 512 px a side, quality 85 - which also drops the
	 * picked file's EXIF - and re-encoded once at 60 when it is still over 300,000 bytes; null when it cannot be read.
	 * The EXIF orientation is turned into the pixels first (review, 2026-11-16): the decoder does not read it and the
	 * server only strips it, so a portrait shot stored sideways would reach the board and the website on its side.
	 */
	private fun uploadable(files: ContentResolver, stored: String): ByteArray? = runCatching {
		val uri = stored.toUri()
		val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
		files.openInputStream(uri)?.use { BitmapFactory.decodeStream(it, null, bounds) }
		if (bounds.outWidth <= 0 || bounds.outHeight <= 0) return@runCatching null
		var sample = 1
		while (maxOf(bounds.outWidth, bounds.outHeight) / (sample * 2) >= 512) sample *= 2
		val decoded = files.openInputStream(uri)?.use {
			BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample })
		} ?: return@runCatching null
		val longest = maxOf(decoded.width, decoded.height)
		val sized = if (longest > 512) {
			val ratio = 512f / longest
			decoded.scale(maxOf(1, Math.round(decoded.width * ratio)), maxOf(1, Math.round(decoded.height * ratio)))
		} else {
			decoded
		}
		val orientation = files.openInputStream(uri)?.use { PhotoOrientation.of(head(it)) } ?: PhotoOrientation.NORMAL
		val bitmap = upright(sized, orientation)
		var bytes = jpeg(bitmap, 85)
		if (bytes.size > 300_000) bytes = jpeg(bitmap, 60)
		bytes.takeIf { it.size <= 300_000 }
	}.getOrNull()

	/** A file's first bytes, as many as its EXIF block can sit in (PhotoOrientation.HEAD_BYTES). */
	private fun head(input: java.io.InputStream): ByteArray {
		val buffer = ByteArray(PhotoOrientation.HEAD_BYTES)
		var filled = 0
		while (filled < buffer.size) {
			val read = input.read(buffer, filled, buffer.size - filled)
			if (read < 0) break
			filled += read
		}
		return buffer.copyOf(filled)
	}

	/**
	 * A picked photo's decoded pixels stood upright by the file's own EXIF orientation: the upload's turn ([uploadable]),
	 * for a caller that decoded the file itself - 09 Profile setup's preview (finish brief 2, A11, 2026-11-16), which
	 * showed a camera photo stored sideways on its side while Home and the Profile hub, whose image loader reads the
	 * note, showed it upright. The pixels as they are when the file carries no note. Not a live path: every account's
	 * preview is turned.
	 */
	fun upright(files: ContentResolver, uri: android.net.Uri, bitmap: Bitmap): Bitmap {
		val orientation = files.openInputStream(uri)?.use { PhotoOrientation.of(head(it)) } ?: PhotoOrientation.NORMAL
		return upright(bitmap, orientation)
	}

	/** The picture stood upright by its EXIF orientation (PhotoOrientation.turn); as it is when it already stands. */
	private fun upright(bitmap: Bitmap, orientation: Int): Bitmap {
		val turn = PhotoOrientation.turn(orientation) ?: return bitmap
		val matrix = android.graphics.Matrix()
		matrix.setRotate(turn.degrees.toFloat())
		if (turn.mirrored) matrix.postScale(-1f, 1f)
		return Bitmap.createBitmap(bitmap, 0, 0, bitmap.width, bitmap.height, matrix, true)
	}

	private fun jpeg(bitmap: Bitmap, quality: Int): ByteArray =
		ByteArrayOutputStream().use { out ->
			bitmap.compress(Bitmap.CompressFormat.JPEG, quality, out)
			out.toByteArray()
		}

	/** "November 2026": the Profile hub's joined month for an account created on the website (StakClock's format). */
	fun joinedMonth(createdAtMs: Double): String? {
		if (createdAtMs <= 0) return null
		return Instant.ofEpochMilli(createdAtMs.toLong()).atZone(ZoneId.systemDefault()).format(DateTimeFormatter.ofPattern("MMMM yyyy", Locale.US))
	}
}
