package com.stak.demo.ui.live

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

/**
 * The league contract as the app reads it (design 9, normative): the answers are the design's own examples, with the
 * fields the app does not read left in to prove they are ignored.
 */
class LeagueContractTest {
	private val weekBoard = """
		{ "period": "week", "label": "Trailing 7 days",
		  "asOf": "2026-11-16T19:45:00.000Z", "computedAt": "2026-11-16T19:46:12.345Z",
		  "nextUpdateAt": "2026-11-16T20:00:00.000Z", "stale": false,
		  "playerCount": 1284,
		  "benchmark": { "symbol": "SPY", "returnPct": 1.2104 },
		  "top": [ { "rank": 1, "id": "p_7Hq2Zr0LmX4a", "displayName": "Maya A.", "initial": "M",
		             "photoURL": null, "returnPct": 9.4321, "picks": 9, "isMe": false },
		           { "rank": 2, "id": "p_9Jk1Lm2Nb3Vc", "displayName": "Jide O.", "initial": "J",
		             "photoURL": "https://api.example.com/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD", "returnPct": 8.8, "picks": 14, "isMe": false } ],
		  "around": [ { "rank": 46, "id": "p_Lm3Vt8Qe2B9k", "displayName": "Lena S.", "initial": "L",
		                "photoURL": null, "returnPct": 4.3012, "picks": 8, "isMe": false },
		              { "rank": 48, "id": "p_D4rF9Wq1Kp7s", "displayName": "Dami F.", "initial": "D",
		                "photoURL": null, "returnPct": 4.1007, "picks": 15, "isMe": false } ],
		  "me": { "rank": 47, "id": "p_3fK9xQ2LmA7c", "displayName": "Emeka O.", "initial": "E",
		          "photoURL": "https://api.example.com/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD",
		          "returnPct": 4.2001, "picks": 12, "isMe": true, "listed": true, "rankChange": 12, "provisional": false } }
	""".trimIndent()

	private val emptyBoard = """
		{ "period": "allTime", "label": "All time", "asOf": null, "computedAt": null, "nextUpdateAt": null,
		  "stale": false, "playerCount": 0, "benchmark": { "symbol": "SPY", "returnPct": null }, "top": [], "around": [],
		  "me": { "rank": null, "id": null, "displayName": "Emeka O.", "initial": "E", "photoURL": null,
		          "returnPct": 0, "picks": 0, "isMe": true, "listed": false, "rankChange": null, "provisional": false } }
	""".trimIndent()

	private val summary = """
		{ "startingCash": 10000, "cash": 8775, "positionsValue": 1465.32, "value": 10240.32,
		  "allTime": { "change": 240.32, "pct": 2.4032 },
		  "week": { "change": 186.25, "pct": 1.8525, "baseValue": 10054.07, "baseDay": "2026-11-09" },
		  "rank": { "week": 47, "allTime": 52, "weekChange": 12, "allTimeChange": -1, "provisional": false },
		  "picks": 6, "tradeCount": 14, "firstTradeAt": "2026-11-02T15:04:11.000Z" }
	""".trimIndent()

	private val nvda = """
		{ "symbol": "NVDA", "name": "NVIDIA", "shares": 1.0152, "avgPrice": 98.5, "costBasis": 100,
		  "price": 122.1, "priceAt": "2026-11-16T19:44:31.000Z", "priceSource": "finnhub",
		  "value": 123.96, "gain": 23.96, "gainPct": 23.96, "dayChangePct": 2.41, "weekChange": 3.8,
		  "vsMarketPct": 20.8, "firstBoughtAt": "2026-11-03T14:31:02.000Z", "lastTradeAt": "2026-11-10T15:02:44.000Z" }
	""".trimIndent()

	private val aapl = """
		{ "symbol": "AAPL", "name": "Apple", "shares": 0.4622, "avgPrice": 216.37, "costBasis": 100,
		  "price": 229.35, "priceAt": "2026-11-16T19:44:31.000Z", "priceSource": "last_fill",
		  "value": 106, "gain": 6, "gainPct": 6, "dayChangePct": null, "weekChange": null,
		  "vsMarketPct": null, "firstBoughtAt": "2026-11-04T14:31:02.000Z", "lastTradeAt": "2026-11-04T14:31:02.000Z" }
	""".trimIndent()

	private val shop = """
		{ "tradeId": "8c1f2a5e-6d1b-4f0e-9a51-2b7f1d0c9e33", "symbol": "SHOP", "soldAt": "2026-11-12T16:40:03.000Z",
		  "shares": 1.4, "price": 80, "amount": 112, "realizedPnl": 12, "closedPosition": true }
	""".trimIndent()

	private val me = """
		{ "joined": true,
		  "player": { "id": "p_3fK9xQ2LmA7c", "displayName": "Emeka O.", "initial": "E",
		              "photoURL": "https://api.example.com/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD" },
		  "account": $summary,
		  "positions": [ $nvda, $aapl ],
		  "realized": [ $shop ],
		  "asOf": "2026-11-16T19:45:00.000Z",
		  "market": { "session": "regular", "tradable": true, "nextOpen": null } }
	""".trimIndent()

	private fun buyOrder(symbol: String, id: String) = """
		{ "replayed": false,
		  "trade": { "id": "$id", "side": "buy", "symbol": "$symbol", "shares": 0.2047502,
		             "price": 122.1, "amount": 25, "realizedPnl": null, "cashAfter": 8750, "closedPosition": false,
		             "filledAt": "2026-11-16T19:44:32.118Z",
		             "quote": { "source": "finnhub", "session": "regular", "at": "2026-11-16T19:44:31.000Z" } },
		  "position": ${nvda.replace("\"NVDA\"", "\"$symbol\"")},
		  "account": ${summary.replace("8775", "8750")},
		  "market": { "session": "regular", "tradable": true, "nextOpen": null } }
	""".trimIndent()

	private fun closingSell(id: String) = """
		{ "replayed": false,
		  "trade": { "id": "$id", "side": "sell", "symbol": "NVDA", "shares": 1.0152,
		             "price": 122.1, "amount": 123.96, "realizedPnl": 23.96, "cashAfter": 8898.96, "closedPosition": true,
		             "filledAt": "2026-11-16T19:50:00.000Z",
		             "quote": { "source": "finnhub", "session": "regular", "at": "2026-11-16T19:49:59.000Z" } },
		  "position": null,
		  "account": ${summary.replace("8775", "8898.96")},
		  "market": { "session": "regular", "tradable": true, "nextOpen": null } }
	""".trimIndent()

	@Test
	fun boardReadsTheDesignsWeekExample() {
		val parsed = LeagueContract.board(TestJson.obj(weekBoard))
		assertNotNull(parsed)
		val board = parsed!!
		assertEquals("week", board.period)
		assertEquals("Trailing 7 days", board.label)
		assertEquals(1284, board.playerCount)
		assertFalse(board.stale)
		assertEquals(2, board.top.size)
		val maya = board.top[0]
		assertEquals(1, maya.rank)
		assertEquals("p_7Hq2Zr0LmX4a", maya.id)
		assertEquals("Maya A.", maya.displayName)
		assertEquals("M", maya.initial)
		assertNull(maya.photoURL)
		assertEquals(9.4321, maya.returnPct, 1e-9)
		assertEquals(9, maya.picks)
		assertFalse(maya.isMe)
		assertEquals("https://api.example.com/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD", board.top[1].photoURL)
		assertEquals(listOf(46, 48), board.around.map { it.rank })
		assertEquals(47, board.me.rank)
		assertEquals(12, board.me.rankChange)
		assertTrue(board.me.listed)
		assertFalse(board.me.provisional)
		assertEquals(4.2001, board.me.returnPct, 1e-9)
		// Ranks 3..45 are skipped between the top rows and #46: "· · ·" goes before them.
		assertTrue(board.gapBeforeAround)
	}

	@Test
	fun boardBeforeAnyBoardExistsHasOnlyTheUnrankedCaller() {
		val board = LeagueContract.board(TestJson.obj(emptyBoard))!!
		assertEquals("All time", board.label)
		assertEquals(0, board.playerCount)
		assertTrue(board.top.isEmpty())
		assertTrue(board.around.isEmpty())
		assertNull(board.me.rank)
		assertNull(board.me.id)
		assertNull(board.me.rankChange)
		assertFalse(board.me.listed)
		assertFalse(board.gapBeforeAround)
	}

	@Test
	fun noDotsWhenTheRowsAroundFollowTheTopRows() {
		val rows = (1..5).joinToString(",") { """{ "rank": $it, "id": "p_$it", "displayName": "P$it.", "initial": "P", "photoURL": null, "returnPct": 1, "picks": 1, "isMe": false }""" }
		val text = """{ "period": "week", "label": "Trailing 7 days", "playerCount": 9, "top": [ $rows ],
			"around": [ { "rank": 6, "id": "p_6", "displayName": "Six", "initial": "S", "photoURL": null, "returnPct": 0.5, "picks": 2, "isMe": false } ],
			"me": { "rank": 7, "id": "p_7", "displayName": "Me", "initial": "M", "photoURL": null, "returnPct": 0.4, "picks": 1, "isMe": true, "listed": true, "rankChange": -3, "provisional": true } }"""
		val board = LeagueContract.board(TestJson.obj(text))!!
		assertFalse(board.gapBeforeAround)
		assertEquals(-3, board.me.rankChange)
		assertTrue(board.me.provisional)
	}

	@Test
	fun aRowWithoutItsRankOrIdIsSkipped() {
		val text = """{ "period": "week", "label": "Trailing 7 days", "playerCount": 2,
			"top": [ { "id": "p_1", "displayName": "No Rank", "initial": "N", "returnPct": 1, "picks": 1, "isMe": false },
			         { "rank": 2, "id": null, "displayName": "No Id", "initial": "N", "returnPct": 1, "picks": 1, "isMe": false },
			         { "rank": 3, "id": "p_3", "displayName": "Kept", "initial": "", "returnPct": 1, "picks": 1, "isMe": false } ],
			"around": [], "me": { "rank": null, "id": null, "displayName": "", "initial": "", "returnPct": 0, "picks": 0, "isMe": true, "listed": false, "rankChange": null, "provisional": false } }"""
		val board = LeagueContract.board(TestJson.obj(text))!!
		assertEquals(listOf("Kept"), board.top.map { it.displayName })
		// An empty initial falls back to the name's first letter.
		assertEquals("K", board.top[0].initial)
	}

	@Test
	fun aBoardWithoutTheCallerIsNotABoard() {
		assertNull(LeagueContract.board(TestJson.obj("""{ "period": "week", "top": [], "around": [] }""")))
	}

	@Test
	fun meReadsTheAccountPositionsAndSells() {
		val parsed = LeagueContract.me(TestJson.obj(me))!!
		assertTrue(parsed.joined)
		assertEquals("E", parsed.playerInitial)
		assertEquals("https://api.example.com/api/league/photos/ph_q7Rk2V9sXbA1mN4cT8yD", parsed.playerPhotoURL)
		val account = parsed.account
		assertEquals(10000.0, account.startingCash, 1e-9)
		assertEquals(8775.0, account.cash, 1e-9)
		assertEquals(10240.32, account.value, 1e-9)
		assertEquals(240.32, account.allTimeChange, 1e-9)
		assertEquals(1.8525, account.weekPct, 1e-9)
		assertEquals(47, account.rankWeek)
		assertEquals(52, account.rankAllTime)
		assertEquals(6, account.picks)
		assertEquals(listOf("NVDA", "AAPL"), parsed.positions.map { it.symbol })
		val n = parsed.positions[0]
		assertEquals(1.0152, n.shares, 1e-9)
		assertEquals(98.5, n.avgPrice, 1e-9)
		assertEquals(2.41, n.dayChangePct!!, 1e-9)
		assertEquals(20.8, n.vsMarketPct!!, 1e-9)
		// Null where the contract allows it (no fresher quote).
		val a = parsed.positions[1]
		assertNull(a.dayChangePct)
		assertNull(a.weekChange)
		assertNull(a.vsMarketPct)
		assertEquals(1, parsed.realized.size)
		assertEquals(12.0, parsed.realized[0].realizedPnl, 1e-9)
		assertTrue(parsed.realized[0].closedPosition)
	}

	@Test
	fun meBeforeTheFirstOrderIsTheUntouchedStart() {
		val text = """{ "joined": false, "player": { "id": null, "displayName": "STAK User", "initial": "S", "photoURL": null },
			"account": { "startingCash": 10000, "cash": 10000, "positionsValue": 0, "value": 10000,
			  "allTime": { "change": 0, "pct": 0 }, "week": { "change": 0, "pct": 0, "baseValue": 10000, "baseDay": null },
			  "rank": { "week": null, "allTime": null, "weekChange": null, "allTimeChange": null, "provisional": false },
			  "picks": 0, "tradeCount": 0, "firstTradeAt": null },
			"positions": [], "realized": [], "asOf": "2026-11-16T19:45:00.000Z", "market": { "session": "closed", "tradable": false, "nextOpen": "2026-11-17T14:30:00.000Z" } }"""
		val parsed = LeagueContract.me(TestJson.obj(text))!!
		assertFalse(parsed.joined)
		assertEquals(10000.0, parsed.account.cash, 1e-9)
		assertNull(parsed.account.rankWeek)
		assertTrue(parsed.positions.isEmpty())
		assertNull(parsed.playerPhotoURL)
	}

	@Test
	fun anOrderAnswerReadsItsTradePositionAndAccount() {
		val result = LeagueContract.orderResult(TestJson.obj(buyOrder("NVDA", "c2b7a8e4-3f1d-4b6a-9e0c-5d1f2a3b4c5d")))!!
		assertFalse(result.replayed)
		assertEquals("c2b7a8e4-3f1d-4b6a-9e0c-5d1f2a3b4c5d", result.trade.id)
		assertEquals("buy", result.trade.side)
		assertEquals(122.1, result.trade.price, 1e-9)
		assertEquals(8750.0, result.trade.cashAfter, 1e-9)
		assertNull(result.trade.realizedPnl)
		assertEquals("NVDA", result.position!!.symbol)
		assertEquals(8750.0, result.account.cash, 1e-9)
		// A sell that closed the position answers with no position.
		val sell = LeagueContract.orderResult(TestJson.obj(closingSell("0f3c9a51-7d2e-4b8f-a1c6-9e5d2b7f4a10")))!!
		assertNull(sell.position)
		assertTrue(sell.trade.closedPosition)
		assertEquals(23.96, sell.trade.realizedPnl!!, 1e-9)
	}

	@Test
	fun aBuyFoldsIntoMeAtTheTop() {
		val merged = LeagueContract.mergeOrder(TestJson.obj(me), TestJson.obj(buyOrder("TSLA", "9d2b6f14-8c3a-4e7b-b5d0-1f6a3e8c2d97")))!!
		val parsed = LeagueContract.me(merged)!!
		assertEquals(listOf("TSLA", "NVDA", "AAPL"), parsed.positions.map { it.symbol })
		assertEquals(8750.0, parsed.account.cash, 1e-9)
		assertEquals(1, parsed.realized.size)
		// A buy of a held symbol replaces its row instead of adding a second one.
		val again = LeagueContract.me(LeagueContract.mergeOrder(merged, TestJson.obj(buyOrder("NVDA", "4a7e1c93-2b5d-4f60-8e1a-3c9d7b2f5e84")))!!)!!
		assertEquals(listOf("NVDA", "TSLA", "AAPL"), again.positions.map { it.symbol })
	}

	@Test
	fun aClosingSellDropsThePositionAndAddsOneSoldRow() {
		val id = "0f3c9a51-7d2e-4b8f-a1c6-9e5d2b7f4a10"
		val merged = LeagueContract.mergeOrder(TestJson.obj(me), TestJson.obj(closingSell(id)))!!
		val parsed = LeagueContract.me(merged)!!
		assertEquals(listOf("AAPL"), parsed.positions.map { it.symbol })
		assertEquals(listOf(id, "8c1f2a5e-6d1b-4f0e-9a51-2b7f1d0c9e33"), parsed.realized.map { it.tradeId })
		assertEquals(23.96, parsed.realized[0].realizedPnl, 1e-9)
		assertEquals(8898.96, parsed.account.cash, 1e-9)
		// A replayed answer (the same clientOrderId) folds in to the same ledger: no second sold row.
		val replayed = LeagueContract.me(LeagueContract.mergeOrder(merged, TestJson.obj(closingSell(id)))!!)!!
		assertEquals(2, replayed.realized.size)
	}

	@Test
	fun soldRowsKeepTheTwentyNewest() {
		var tree: JsonObj? = TestJson.obj(me)
		repeat(25) { i -> tree = LeagueContract.mergeOrder(tree, TestJson.obj(closingSell("sell-order-" + i.toString().padStart(2, '0')))) }
		val parsed = LeagueContract.me(tree!!)!!
		assertEquals(20, parsed.realized.size)
		assertEquals("sell-order-24", parsed.realized.first().tradeId)
	}

	@Test
	fun theOfflineCopyReadsBackTheSame() {
		val merged = LeagueContract.mergeOrder(TestJson.obj(me), TestJson.obj(closingSell("0f3c9a51-7d2e-4b8f-a1c6-9e5d2b7f4a10")))!!
		val text = JsonWriter.write(merged)
		val back = TestJson.obj(text)
		assertEquals(text, JsonWriter.write(back))
		val parsed = LeagueContract.me(back)!!
		assertEquals(listOf("AAPL"), parsed.positions.map { it.symbol })
		assertEquals(8898.96, parsed.account.cash, 1e-9)
	}

	@Test
	fun theWriterEscapesWhatJsonNeedsEscaped() {
		val text = JsonWriter.write(JsonObj(linkedMapOf("name" to "Ada \"A.\" \\ O.\n\u0001", "n" to 1.5, "whole" to 10000L, "nan" to Double.NaN, "ok" to true, "none" to null, "list" to listOf(1L, "x"))))
		assertEquals("{\"name\":\"Ada \\\"A.\\\" \\\\ O.\\n\\u0001\",\"n\":1.5,\"whole\":10000,\"nan\":null,\"ok\":true,\"none\":null,\"list\":[1,\"x\"]}", text)
		assertEquals("Ada \"A.\" \\ O.\n\u0001", TestJson.obj(text).str("name"))
	}

	@Test
	fun theYouCardsRankMoveReadsAsDecided() {
		assertEquals("▲ 12 spots", LeagueText.rankChange(12))
		assertEquals("▲ 1 spot", LeagueText.rankChange(1))
		// A drop (decision O4, 2026-11-16) in the down red.
		assertEquals("▼ 3 spots", LeagueText.rankChange(-3))
		assertEquals("▼ 1 spot", LeagueText.rankChange(-1))
		assertTrue(LeagueText.isDrop(-3))
		assertFalse(LeagueText.isDrop(12))
		assertFalse(LeagueText.isDrop(null))
		assertEquals("new this week", LeagueText.rankChange(null))
		assertEquals("", LeagueText.rankChange(0))
		assertEquals("1 pick", LeagueText.picks(1))
		assertEquals("12 picks", LeagueText.picks(12))
	}

	@Test
	fun positionsReadInTheLocalLedgersShapes() {
		assertEquals("▲ 2.4%", LeagueFormat.dayChange(2.41))
		assertEquals("▼ 7.0%", LeagueFormat.dayChange(-7.04))
		assertEquals("—", LeagueFormat.dayChange(null))
		assertEquals("+20.8% ahead", LeagueFormat.vsMarket(20.8))
		assertEquals("-1.2% behind", LeagueFormat.vsMarket(-1.2))
		assertEquals("Even with the market", LeagueFormat.vsMarket(null))
		assertEquals("just bought", LeagueFormat.move(0.01))
		assertEquals("up 24% since", LeagueFormat.move(23.96))
		assertEquals("down 3% since", LeagueFormat.move(-3.0))
	}
}
