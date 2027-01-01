package com.stak.demo.ui.live

import com.stak.demo.ui.simulate.AllTimeBoard
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import java.util.Locale

/**
 * The Leaderboard's All time board for the persona and a local account (owner, 2026-11-21: "both this week and all
 * time. should be clickable and displays stuff based on the info", "it should same on website and on app"; lead
 * ruling C4). It sits beside the live tests because this is the app's one JVM test folder; its subject is
 * ui/simulate/AllTimeBoard.kt, a port of the rebuilt website's stak-demo-web/frontend/src/app/live/rank.ts. The
 * expected figures are the website's own tests' (live/__tests__/foundation.unit.test.ts "the board (D4)" and
 * simulate/__tests__/figures.unit.test.ts "ranks the All time view by all-time return": #123), so the two boards agree.
 */
class AllTimeBoardTest {
	/** rank.ts's week figures (LEADERS[].week and KNOTS.week), here only to check the port against the website's #47. */
	private val weekLeaders = listOf(9.4, 7.8, 6.5, 5.2, 4.1)
	private val weekKnots = listOf(6 to 4.0, 20 to 3.0, 46 to 1.95, 47 to 1.75, 90 to 0.8, 130 to 0.2, 170 to -0.5, 210 to -1.6, 240 to -3.0, 260 to -6.5)
	private val week by lazy { AllTimeBoard.boardReturns(weekLeaders, weekKnots) }

	/** PaperPortfolio.signedPct's format: what the board prints. */
	private fun pct(value: Double): String = String.format(Locale.US, "%+.1f%%", value)

	@Test
	fun thePortRanksTheWebsitesWeekAsTheWebsiteDoes() {
		// foundation.unit.test.ts: the frames' +1.9% and the computed +1.85% are #47; a better return ranks better.
		assertEquals(47, AllTimeBoard.rankIn(week, 186.25 / (10240 - 186.25) * 100))
		assertEquals(47, AllTimeBoard.rankIn(week, 186.0 / 10054 * 100))
		assertEquals(47, AllTimeBoard.rankIn(week, 1.9))
		assertEquals(1, AllTimeBoard.rankIn(week, 9.5))
		assertEquals(1, AllTimeBoard.rankIn(week, 9.4))
		assertEquals(5, AllTimeBoard.rankIn(week, 5.0))
		assertEquals(35, AllTimeBoard.rankIn(week, 2.4))
		assertEquals(AllTimeBoard.FIELD_SIZE + 1, AllTimeBoard.rankIn(week, -50.0))
		// rank.ts: "A flat account (0.0%) ranks about #142."
		assertEquals(142, AllTimeBoard.rankIn(week, 0.0))
		assertEquals(AllTimeBoard.FIELD_SIZE, week.size)
	}

	@Test
	fun thePersonasAllTimeReturnIsTheWebsitesNumber123() {
		// The persona's authored "+$240.00 all time" on its $10,000 paper (PaperPortfolio: $10,240 - $10,000), as the
		// website's showcase prints it (SHOWCASE_STANDING.allTime: 240 / PERSONA_BUDGET * 100).
		val persona = (10240.0 - 10000.0) / 10000.0 * 100
		assertEquals("+2.4%", pct(persona))
		assertEquals(123, AllTimeBoard.rankOf(persona))
		assertEquals(123, AllTimeBoard.rankOf(2.4))
		// The two players either side of it: place 122 at +2.41%, place 123 of the field at +2.365%.
		assertEquals(2.41, AllTimeBoard.returns[121], 1e-9)
		assertEquals(2.365, AllTimeBoard.returns[122], 1e-9)
	}

	@Test
	fun theFiveLeadersAreTheWebsitesRankedByAllTimeReturn() {
		val expected = listOf(
			"1 Z Zoe K. +41.2%",
			"2 A Amara O. +31.6%",
			"3 I Ivy C. +27.3%",
			"4 T Tunde A. +22.4%",
			"5 M Malik R. +18.9%",
		)
		// The persona at #123 and an unranked local account see the same five, places 1 to 5.
		for (you in listOf(123, null)) {
			assertEquals(expected, AllTimeBoard.rows(you).map { "${it.rank} ${it.initial} ${it.name} ${pct(it.returnPct)}" })
		}
		assertEquals(listOf(41.2, 31.6, 27.3, 22.4, 18.9), AllTimeBoard.returns.take(5))
	}

	@Test
	fun youInsideTheFiveMovesTheLeadersBelowItDownOnePlace() {
		// rank.ts boardFor: every place once; You's own card is drawn above the list, so the list skips You's place.
		assertEquals(listOf(2, 3, 4, 5, 6), AllTimeBoard.rows(1).map { it.rank })
		assertEquals(listOf(1, 2, 4, 5, 6), AllTimeBoard.rows(3).map { it.rank })
		assertEquals(listOf(1, 2, 3, 4, 6), AllTimeBoard.rows(5).map { it.rank })
		assertEquals(listOf(1, 2, 3, 4, 5), AllTimeBoard.rows(6).map { it.rank })
		assertEquals(1, AllTimeBoard.rankOf(41.2))
		assertEquals(5, AllTimeBoard.rankOf(20.0))
		assertEquals(5, AllTimeBoard.rankOf(18.9))
		// Place 6 of the field is +17.5%: an equal return shares nothing above it but the five.
		assertEquals(6, AllTimeBoard.rankOf(17.5))
	}

	@Test
	fun theFieldRunsFromPlace6To260BestFirst() {
		val all = AllTimeBoard.returns
		assertEquals(AllTimeBoard.FIELD_SIZE, all.size)
		assertEquals(17.5, all[5], 0.0)
		assertEquals(0.0, all[169], 0.0)
		assertEquals(-18.0, all[259], 0.0)
		for (i in 1 until all.size) assertTrue("place ${i + 1}", all[i] <= all[i - 1])
		// A better return never ranks worse: walking down from +45% the place only grows, from #1 to the last.
		var last = 0
		var r = 45.0
		while (r >= -20.0) {
			val rank = AllTimeBoard.rankOf(r)
			assertTrue("return $r", rank >= last)
			last = rank
			r -= 0.05
		}
		assertEquals(1, AllTimeBoard.rankOf(45.0))
		assertEquals(170, AllTimeBoard.rankOf(0.0))
		assertEquals(AllTimeBoard.FIELD_SIZE + 1, AllTimeBoard.rankOf(-50.0))
		assertEquals(AllTimeBoard.FIELD_SIZE + 1, AllTimeBoard.rankOf(Double.NaN))
	}
}
