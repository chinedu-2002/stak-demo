package com.stak.demo.ui.live

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/** How the league's failures are handled (design 9.0, 9.4, 9.12; decision O3), Delete account's words (decision O9) and the order ids (9.4). */
class LeagueErrorsTest {
	@Test
	fun onlyA401IsSentAgainByItself() {
		assertTrue(LeagueErrors.retriesOnce(401))
		// An order refused with 409, 429 or 503 is never retried automatically: the failed sheet shows instead.
		for (status in listOf(0, 200, 400, 403, 404, 409, 413, 429, 500, 503)) {
			assertFalse("status $status", LeagueErrors.retriesOnce(status))
		}
	}

	@Test
	fun aStaleVerifiedClaimGetsTheSameSingleRetryA401Gets() {
		// Finish brief 2, A8 (2026-11-16): authMiddleware's 403 for a token that still says email_verified: false, while
		// the session knows the address is verified - the refresh after "Verify email" did not go through.
		val body = TestJson.obj("""{ "error": "Email not verified", "code": "email_not_verified" }""")
		val code = LeagueErrors.code(body)
		assertEquals("email_not_verified", code)
		assertEquals(LeagueErrors.EMAIL_NOT_VERIFIED, code)
		assertTrue(LeagueErrors.retriesOnce(403, code, sessionVerified = true))
		// An account that really is unverified is not asked again: its 403 fails as before.
		assertFalse(LeagueErrors.retriesOnce(403, code, sessionVerified = false))
		// Only that code: the internal routes' 403 forbidden, or a 403 with no code, is final.
		assertFalse(LeagueErrors.retriesOnce(403, "forbidden", sessionVerified = true))
		assertFalse(LeagueErrors.retriesOnce(403, null, sessionVerified = true))
		// Only on a 403: the code on another status starts nothing.
		assertFalse(LeagueErrors.retriesOnce(400, code, sessionVerified = true))
		assertFalse(LeagueErrors.retriesOnce(409, code, sessionVerified = true))
	}

	@Test
	fun a401StillRetriesWhateverTheSessionKnows() {
		assertTrue(LeagueErrors.retriesOnce(401, null, sessionVerified = false))
		assertTrue(LeagueErrors.retriesOnce(401, null, sessionVerified = true))
		// Every other answer is as final as it was: an order refused with 409, 429 or 503 is never sent again by itself.
		for (status in listOf(0, 200, 400, 404, 409, 413, 429, 500, 503)) {
			assertFalse("status $status", LeagueErrors.retriesOnce(status, "market_closed", sessionVerified = true))
			assertFalse("status $status", LeagueErrors.retriesOnce(status, null, sessionVerified = true))
		}
	}

	@Test
	fun theRetryIsSentOnlyWhileThePhoneStillHoldsTheAccountTheCallLeftWith() {
		// Finish brief 3, A4 (2026-11-16): the session's uid is noted before the first send.
		// The usual case - the same account all along: the retry goes out.
		assertTrue(LeagueErrors.retryKeepsItsAccount(uidAtFirstSend = "uid-a", uidNow = "uid-a"))
		// Logged out and signed in to another account while the first answer was out: its DELETE /api/me or its order
		// must not run as that account. Nothing more is sent.
		assertFalse(LeagueErrors.retryKeepsItsAccount(uidAtFirstSend = "uid-a", uidNow = "uid-b"))
		// Logged out since, and nobody signed in: no session, no retry.
		assertFalse(LeagueErrors.retryKeepsItsAccount(uidAtFirstSend = "uid-a", uidNow = null))
		// A call that left with no session failed at once and has no retry; a session taken since is not its own.
		assertFalse(LeagueErrors.retryKeepsItsAccount(uidAtFirstSend = null, uidNow = null))
		assertFalse(LeagueErrors.retryKeepsItsAccount(uidAtFirstSend = null, uidNow = "uid-b"))
		// The uid is compared as it is: no trimming, no case folding.
		assertFalse(LeagueErrors.retryKeepsItsAccount(uidAtFirstSend = "uid-a", uidNow = "UID-A"))
	}

	@Test
	fun aRetryNeedsBothARetriedAnswerAndTheSameAccount() {
		// The two questions LeagueApi.call asks, in its order: is this answer one that is retried at all, and is the
		// phone still the account it was? Either "no" leaves the first answer standing.
		fun retries(status: Int, code: String?, verified: Boolean, before: String?, now: String?) =
			LeagueErrors.retriesOnce(status, code, verified) && LeagueErrors.retryKeepsItsAccount(before, now)
		assertTrue(retries(401, null, verified = true, before = "uid-a", now = "uid-a"))
		assertTrue(retries(403, LeagueErrors.EMAIL_NOT_VERIFIED, verified = true, before = "uid-a", now = "uid-a"))
		// A 401 for account A is not account B's to answer.
		assertFalse(retries(401, null, verified = true, before = "uid-a", now = "uid-b"))
		assertFalse(retries(403, LeagueErrors.EMAIL_NOT_VERIFIED, verified = true, before = "uid-a", now = "uid-b"))
		// An order's own refusal was never retried, whoever holds the phone.
		assertFalse(retries(409, "market_closed", verified = true, before = "uid-a", now = "uid-a"))
	}

	@Test
	fun aLiveBuyWaitsForTheServersMinimum() {
		// Finish brief 2, A9 (2026-11-16): design 9.4 "buy: amount >= 1.00"; backend BUY_MIN_CENTS = 100.
		assertEquals(100L, LeagueOrders.BUY_MIN_CENTS)
		assertTrue(LeagueOrders.meetsBuyMinimum(1.0))
		assertTrue(LeagueOrders.meetsBuyMinimum(1.01))
		assertTrue(LeagueOrders.meetsBuyMinimum(25.0))
		assertFalse(LeagueOrders.meetsBuyMinimum(0.99))
		assertFalse(LeagueOrders.meetsBuyMinimum(0.5))
		assertFalse(LeagueOrders.meetsBuyMinimum(0.01))
		// Custom with nothing valid typed publishes no amount.
		assertFalse(LeagueOrders.meetsBuyMinimum(0.0))
	}

	@Test
	fun theMinimumIsJudgedOnTheCentsTheOrderSends() {
		// League.buy sends whole cents: 0.995 goes out as 1.00, which the server takes; 0.994 goes out as 0.99.
		assertEquals(1.0, LeagueOrders.dollars(0.995), 1e-9)
		assertTrue(LeagueOrders.meetsBuyMinimum(0.995))
		assertEquals(0.99, LeagueOrders.dollars(0.994), 1e-9)
		assertFalse(LeagueOrders.meetsBuyMinimum(0.994))
		// The dollars sent never carry more than two decimals (the contract's "at most 2 decimals").
		assertEquals(12.35, LeagueOrders.dollars(12.345678), 1e-9)
		assertEquals(1234L, LeagueOrders.cents(12.34))
		assertEquals(25.0, LeagueOrders.dollars(25.0), 0.0)
	}

	@Test
	fun onlyALiveAccountsConfirmIsHeldBackByTheMinimum() {
		assertFalse(LeagueOrders.confirmable(live = true, amount = 0.5))
		assertTrue(LeagueOrders.confirmable(live = true, amount = 1.0))
		assertTrue(LeagueOrders.confirmable(live = true, amount = 100.0))
		// The persona and a local account: no floor - their Confirm is as it was (the cash on hand decides it).
		assertTrue(LeagueOrders.confirmable(live = false, amount = 0.5))
		assertTrue(LeagueOrders.confirmable(live = false, amount = 0.01))
		assertTrue(LeagueOrders.confirmable(live = false, amount = 25.0))
	}

	@Test
	fun aRefusalIsMappedByStatusThenByCode() {
		assertEquals("market_closed", LeagueErrors.refusal(409, "market_closed").code)
		assertEquals("quote_unavailable", LeagueErrors.refusal(503, "quote_unavailable").code)
		assertEquals("order_limit", LeagueErrors.refusal(429, "order_limit").code)
		// express-rate-limit's plain 429 and an answer that never came carry no code.
		assertEquals("http_429", LeagueErrors.refusal(429, null).code)
		assertEquals("network", LeagueErrors.refusal(0, null).code)
		assertEquals(409, LeagueErrors.refusal(409, "insufficient_cash").status)
	}

	@Test
	fun aClosedMarketSaysWhenOrdersOpen() {
		assertEquals("The market is closed. Orders open at 9:30 ET.", LeagueErrors.failedLine(LeagueErrors.refusal(409, "market_closed")))
		// Every other refusal keeps the authored 1:6036 line.
		val authored = "Prices are refreshing. Your paper cash wasn’t touched."
		assertEquals(authored, LeagueErrors.failedLine(LeagueErrors.refusal(503, "quote_unavailable")))
		assertEquals(authored, LeagueErrors.failedLine(LeagueErrors.refusal(409, "insufficient_cash")))
		assertEquals(authored, LeagueErrors.failedLine(LeagueErrors.refusal(0, null)))
		assertEquals(authored, LeagueErrors.failedLine(null))
		// By status first: the code alone, on another status, is not a closed market.
		assertEquals(authored, LeagueErrors.failedLine(LeagueErrors.refusal(400, "market_closed")))
	}

	@Test
	fun theCodeComesFromTheErrorBody() {
		assertEquals("insufficient_cash", LeagueErrors.code(TestJson.obj("""{ "error": "Not enough paper cash", "code": "insufficient_cash", "cash": 8775 }""")))
		assertEquals("market_closed", LeagueErrors.code(TestJson.obj("""{ "error": "Market closed", "code": "market_closed", "session": "closed", "nextOpen": "2026-11-17T14:30:00.000Z" }""")))
		// authMiddleware's 401 and express-rate-limit's 429 send no code.
		assertNull(LeagueErrors.code(TestJson.obj("""{ "error": "Invalid or expired token" }""")))
		assertNull(LeagueErrors.code(TestJson.obj("""{ "error": "Too many requests, please try again later." }""")))
		assertNull(LeagueErrors.code(null))
	}

	@Test
	fun aMovedLedgerIsReadAgain() {
		assertTrue(LeagueErrors.ledgerMoved("not_held"))
		assertTrue(LeagueErrors.ledgerMoved("insufficient_cash"))
		assertTrue(LeagueErrors.ledgerMoved("insufficient_value"))
		assertFalse(LeagueErrors.ledgerMoved("market_closed"))
		assertFalse(LeagueErrors.ledgerMoved("network"))
	}

	@Test
	fun aTicketKeepsItsOrderIdUntilItFills() {
		val first = OrderIds.mint()
		assertTrue(OrderIds.valid(first))
		assertEquals(36, first.length)
		var id = first
		// Try again after a refusal, a lost answer or a 503: the same id, so the server replays instead of filling twice.
		repeat(3) { id = OrderIds.next(id, filled = false) }
		assertEquals(first, id)
		// The next order, after a fill, is a new one.
		assertEquals("fresh-order-0001", OrderIds.next(id, filled = true) { "fresh-order-0001" })
		assertNotEquals(first, OrderIds.next(first, filled = true))
		assertNotEquals(OrderIds.mint(), OrderIds.mint())
	}

	@Test
	fun deleteAccountSaysEverywhereOnlyForALiveAccount() {
		// The lead's ruling of 2026-11-16, to the letter, with the typographic apostrophe.
		assertEquals("This deletes your STAK account everywhere: this phone, the website and the leaderboard. It can’t be undone.", DeleteAccountText.warning(live = true))
		// The persona and a local account keep the sentence they always had.
		assertEquals("This removes your saves, paper portfolio and settings from this phone and signs you out. It can’t be undone.", DeleteAccountText.warning(live = false))
	}

	@Test
	fun aDeleteThatDidNotGoThroughSaysTheAccountIsStillThere() {
		// No answer at all: the auth pages' network words.
		assertEquals("Couldn’t reach STAK. Your account wasn’t deleted.", DeleteAccountText.failed(0))
		// The server's own failure (500 internal), a rate limit, anything else: the generic words.
		assertEquals("Something went wrong. Your account wasn’t deleted.", DeleteAccountText.failed(500))
		assertEquals("Something went wrong. Your account wasn’t deleted.", DeleteAccountText.failed(429))
	}

	@Test
	fun orderIdsFollowTheContractsAlphabet() {
		assertTrue(OrderIds.valid("c2b7a8e4-3f1d-4b6a-9e0c-5d1f2a3b4c5d"))
		assertTrue(OrderIds.valid("abc_DEF-12"))
		assertFalse(OrderIds.valid("short"))
		assertFalse(OrderIds.valid("x".repeat(65)))
		assertFalse(OrderIds.valid("has space in it"))
		assertFalse(OrderIds.valid("dots.are.out"))
	}
}
