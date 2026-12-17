package com.stak.demo.ui.simulate

/**
 * 07 · Simulate - the Leaderboard's All time board for the demo persona and a local account (owner, 2026-11-21: "also
 * on the leaderboard why is that all time is not clickable? both this week and all time. should be clickable and
 * displays stuff based on the info" and "it should same on website and on app"; lead ruling C4, finish brief 4c).
 * CHINEDU 1:4124 draws This week only, and that stays LeaderboardScreen's authored literals. All time is the rebuilt
 * website's showcase board, number for number (stak-demo-web/frontend/src/app/live/rank.ts, read 2026-11-21): its five
 * demo leaders with their `allTime` returns (LEADERS), the deterministic field of the players at places 6 to 260 (the
 * all-time KNOTS joined by straight lines: boardReturns) and its rule (rankOf: 1 + the players with a strictly higher
 * return; boardFor: the five ranked by all-time return, the leaders below You one place down when You beats one of
 * them). These are the demo players' returns, as on the website: no market price is read or made up. Plain Kotlin (no
 * Android, no Compose), so the JVM tests read it (AllTimeBoardTest). A live account's board is the server's
 * (LiveLeaderboardScreen). Mirrors ios Simulate/LeaderboardView.swift (its private AllTimeBoard).
 */
internal object AllTimeBoard {
	/** One of rank.ts's five demo leaders: the name the board prints, its initial, its all-time return in percent. */
	data class Leader(val name: String, val initial: String, val allTime: Double)

	/** A leader's row on the board: its place, name, initial and all-time return in percent. */
	data class Row(val rank: Int, val name: String, val initial: String, val returnPct: Double)

	/** rank.ts LEADERS in the website's order (its weekly one); the board reads only their all-time returns. */
	val LEADERS: List<Leader> = listOf(
		Leader("Amara O.", "A", 31.6),
		Leader("Tunde A.", "T", 22.4),
		Leader("Zoe K.", "Z", 41.2),
		Leader("Malik R.", "M", 18.9),
		Leader("Ivy C.", "I", 27.3),
	)

	/** Players on the board besides You: the five leaders and the field at places 6 to 260 (rank.ts FIELD_SIZE). */
	const val FIELD_SIZE = 260

	/** rank.ts KNOTS.allTime: the field's return at each place as (place, %), best first, straight lines between. */
	val KNOTS: List<Pair<Int, Double>> = listOf(
		6 to 17.5, 25 to 11.0, 60 to 6.0, 100 to 3.4, 140 to 1.6, 170 to 0.0, 210 to -2.5, 240 to -7.0, 260 to -18.0,
	)

	/** Every other player's all-time return, best first: the leaders, then places 6..FIELD_SIZE (rank.ts boardReturns). */
	val returns: List<Double> by lazy { boardReturns(LEADERS.map { it.allTime }, KNOTS) }

	/** The place a return takes on the All time board: 1 + the players with a strictly higher return (rank.ts rankOf). */
	fun rankOf(returnPct: Double): Int = rankIn(returns, returnPct)

	/**
	 * The five leaders ranked by all-time return (rank.ts boardFor): places 1 to 5; when You ranks among them (`youRank`
	 * 1 to 5) the leaders from You's place down take one place more, as on the website. You itself is not in the list:
	 * LeaderboardScreen draws You's own card above it. `youRank` null (unranked): the five alone.
	 */
	fun rows(youRank: Int?): List<Row> = LEADERS.sortedByDescending { it.allTime }.mapIndexed { i, l ->
		val place = i + 1
		Row(if (youRank == null || place < youRank) place else place + 1, l.name, l.initial, l.allTime)
	}

	/**
	 * rank.ts boardReturns for any leaders and knots: the leaders best first, then each place from 6 to FIELD_SIZE on the
	 * first knot segment that holds it (findIndex, none -> 0), in the website's own arithmetic. The JVM tests also feed
	 * it the website's week knots to check the port against the website's #47.
	 */
	internal fun boardReturns(leaders: List<Double>, knots: List<Pair<Int, Double>>): List<Double> {
		val field = (6..FIELD_SIZE).map { place ->
			val i = knots.indices.firstOrNull { j -> j + 1 < knots.size && place >= knots[j].first && place <= knots[j + 1].first } ?: 0
			val (p0, r0) = knots[i]
			val (p1, r1) = knots[minOf(i + 1, knots.size - 1)]
			if (p1 == p0) r0 else r0 + ((r1 - r0) * (place - p0)) / (p1 - p0)
		}
		return leaders.sortedDescending() + field
	}

	/** rank.ts rankOf on a list of returns: a return that is not a number takes the last place, FIELD_SIZE + 1. */
	internal fun rankIn(returns: List<Double>, returnPct: Double): Int {
		if (!returnPct.isFinite()) return FIELD_SIZE + 1
		return returns.count { it > returnPct } + 1
	}
}
