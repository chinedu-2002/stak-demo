import SwiftUI

/// 07 · Simulate — "Final · Leaderboard · % return" (CHINEDU 1:4124).
/// This-week/All-time chips, RANKED BY RETURN, the highlighted You row
/// (#47, ▲ 12 spots) above the top five and the neighbors around you.
/// Both chips tap (owner, 2026-11-21; lead ruling C4): This week is the
/// authored board exactly as before, All time the same layout ranked by
/// all-time return, from the website's board (AllTimeBoard below).
/// Ported from android/ ui/simulate/LeaderboardScreen.kt. Every metric
/// is scaled by the 390pt artboard unit (`figmaUnit`), exactly like
/// the Android build's `u` scaling.
private struct Rank {
	let rank: String
	let initial: String
	let name: String
	let picks: String
	let pct: String
	/// X5 (lead, finish brief 5, 2026-11-22): a return that prints as zero - "0.0%" in the website's label grey (N23h).
	/// Declared last with a default - memberwise order; the authored rows leave it out.
	var flat: Bool = false
}

private let top: [Rank] = [
	Rank(rank: "1", initial: "M", name: "Maya A.", picks: "9 picks", pct: "+9.4%"),
	Rank(rank: "2", initial: "J", name: "Jide O.", picks: "14 picks", pct: "+8.8%"),
	Rank(rank: "3", initial: "T", name: "Tunde K.", picks: "7 picks", pct: "+8.1%"),
	Rank(rank: "4", initial: "Z", name: "Zara M.", picks: "22 picks", pct: "+7.6%"),
	Rank(rank: "5", initial: "K", name: "Kofi B.", picks: "11 picks", pct: "+7.0%")
]
private let near: [Rank] = [
	Rank(rank: "46", initial: "L", name: "Lena S.", picks: "8 picks", pct: "+4.3%"),
	Rank(rank: "48", initial: "D", name: "Dami F.", picks: "15 picks", pct: "+4.1%")
]

/// The Leaderboard's All time board for the demo persona and a local account (owner, 2026-11-21: "also on the
/// leaderboard why is that all time is not clickable? both this week and all time. should be clickable and displays
/// stuff based on the info" and "it should same on website and on app"; lead ruling C4, finish brief 4c). CHINEDU
/// 1:4124 draws This week only, and that stays the authored literals above. All time is the rebuilt website's showcase
/// board, number for number (stak-demo-web/frontend/src/app/live/rank.ts, read 2026-11-21): its five demo leaders with
/// their `allTime` returns (LEADERS), the deterministic field of the players at places 6 to 260 (the all-time KNOTS
/// joined by straight lines: boardReturns) and its rule (rankOf: 1 + the players with a strictly higher return;
/// boardFor: the five ranked by all-time return, the leaders below You one place down when You beats one of them).
/// These are the demo players' returns, as on the website: no market price is read or made up. A live account's
/// board is the server's (LiveLeaderboardView). Mirrors android ui/simulate/AllTimeBoard.kt.
private enum AllTimeBoard {
	/// One of rank.ts's five demo leaders: the name the board prints, its initial, its all-time return in percent.
	struct Leader {
		let name: String
		let initial: String
		let allTime: Double
	}

	/// rank.ts LEADERS in the website's order (its weekly one); the board reads only their all-time returns.
	static let leaders: [Leader] = [
		Leader(name: "Amara O.", initial: "A", allTime: 31.6),
		Leader(name: "Tunde A.", initial: "T", allTime: 22.4),
		Leader(name: "Zoe K.", initial: "Z", allTime: 41.2),
		Leader(name: "Malik R.", initial: "M", allTime: 18.9),
		Leader(name: "Ivy C.", initial: "I", allTime: 27.3)
	]

	/// Players on the board besides You: the five leaders and the field at places 6 to 260 (rank.ts FIELD_SIZE).
	static let fieldSize = 260

	/// rank.ts KNOTS.allTime: the field's return at each place as (place, %), best first, straight lines between.
	static let knots: [(place: Int, pct: Double)] = [
		(place: 6, pct: 17.5), (place: 25, pct: 11.0), (place: 60, pct: 6.0), (place: 100, pct: 3.4), (place: 140, pct: 1.6),
		(place: 170, pct: 0.0), (place: 210, pct: -2.5), (place: 240, pct: -7.0), (place: 260, pct: -18.0)
	]

	/// Every other player's all-time return, best first (rank.ts boardReturns): the leaders, then each place from 6 to
	/// 260 on the first knot segment that holds it (findIndex, none -> 0), in the website's own arithmetic.
	static let returns: [Double] = {
		let knots = AllTimeBoard.knots
		var all: [Double] = AllTimeBoard.leaders.map { $0.allTime }.sorted(by: >)
		for place in 6...AllTimeBoard.fieldSize {
			let i: Int = knots.indices.first { j in j + 1 < knots.count && place >= knots[j].place && place <= knots[j + 1].place } ?? 0
			let lo = knots[i]
			let hi = knots[min(i + 1, knots.count - 1)]
			let step: Double = Double(place - lo.place)
			let span: Double = Double(hi.place - lo.place)
			let pct: Double = hi.place == lo.place ? lo.pct : lo.pct + (hi.pct - lo.pct) * step / span
			all.append(pct)
		}
		return all
	}()

	/// The place a return takes on the All time board: 1 + the players with a strictly higher return (rank.ts rankOf);
	/// a return that is not a number takes the last place. The persona's +2.4% (+$240.00 on its $10,000 paper start,
	/// 1:3898) is #123: the five leaders and places 6 to 122 (+2.41% at 122) are above it.
	static func rankOf(_ returnPct: Double) -> Int {
		guard returnPct.isFinite else { return AllTimeBoard.fieldSize + 1 }
		return AllTimeBoard.returns.filter { $0 > returnPct }.count + 1
	}

	/// The five leaders ranked by all-time return as LeaderRow draws them (rank.ts boardFor): places 1 to 5 - #1 Zoe K.
	/// +41.2%, #2 Amara O. +31.6%, #3 Ivy C. +27.3%, #4 Tunde A. +22.4%, #5 Malik R. +18.9%; when You ranks among them
	/// (`youRank` 1 to 5) the leaders from You's place down take one place more, as on the website. You itself is not in
	/// the list: the You card above it draws You. rank.ts gives the leaders no pick counts, so their rows carry none.
	static func rows(youRank: Int?) -> [Rank] {
		let ranked: [Leader] = AllTimeBoard.leaders.sorted { $0.allTime > $1.allTime }
		var list: [Rank] = []
		for (i, leader) in ranked.enumerated() {
			let place: Int = i + 1
			let movedDown: Bool = youRank.map { place >= $0 } ?? false
			let shown: Int = movedDown ? place + 1 : place
			// X5 (2026-11-22): a zero return would read "0.0%" in the label grey (N23h); the five leaders' never do.
			list.append(Rank(rank: String(shown), initial: leader.initial, name: leader.name, picks: "", pct: LeagueText.boardPct(leader.allTime), flat: LeagueText.printsZero(leader.allTime)))
		}
		return list
	}
}

struct LeaderboardView: View {
	let onBack: () -> Void

	/// The chip on show (owner, 2026-11-21: "both this week and all time. should be clickable and displays stuff based
	/// on the info"; lead ruling C4): "week" (This week, the authored board) or "allTime" (All time, the website's board
	/// in AllTimeBoard), the live board's two values. Private wrapped state - not a memberwise argument.
	@State private var period = "week"

	/// Codex audit (2026-09-04): the You row quotes PaperPortfolio's week
	/// figures and pick count - the same numbers as the Simulate hero.
	@ObservedObject private var portfolio = PaperPortfolio.shared

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		// Shared league (owner, 2026-11-16: "the ranking you see on figma. was a place holder"): a live account's board
		// is the server's (LiveLeaderboardView); the persona and local accounts keep the authored board below.
		if League.shared.isLive {
			LiveLeaderboardView(onBack: onBack)
		} else {
			authoredBoard
		}
	}

	/// The authored board (1:4124): the persona's literals, a local account's own unranked row. All time (lead ruling
	/// C4, 2026-11-21): the same layout ranked by all-time return, the website's board (AllTimeBoard).
	@ViewBuilder
	private var authoredBoard: some View {
		let u = figmaUnit
		// The chip the board shows (owner, 2026-11-21; lead ruling C4): This week, as authored, until All time is tapped.
		let allTime: Bool = period == "allTime"
		// All time ranks the account's all-time return on the website's showcase board (stak-demo-web live/rank.ts): the
		// persona's own figure, its authored "+$240.00 all time" on $10,000 paper (1:3898) = +2.4%, takes #123 by the
		// website's rule, as the website's showcase does; a local account stays unranked on both chips, as on This week.
		let allTimePct: Double = portfolio.allTimeGain / portfolio.paperStart * 100
		let allTimeRank: Int? = portfolio.rank != nil ? AllTimeBoard.rankOf(allTimePct) : nil
		// All time drops the week's words: the account's own pick count, "12 picks" for the persona (lead ruling C4).
		let youPicks: String = allTime ? portfolio.pickCountText : "\(portfolio.pickCountText) this week"
		// Authored You row (user, 2026-09-04 (CHINEDU 07 · Simulate 423:1007): the authored look wins). All time: the
		// account's all-time return, "+2.4%" for the persona (its +$240.00 on $10,000; lead ruling C4).
		// X5 (lead, finish brief 5, 2026-11-22; owner: "it should same on website and on app"): a zero return - a new local
		// account's, on either chip - reads "0.0%" in the website's label grey (#819ABB, its N23h rule), not "+0.0%" in teal.
		// The week figure is PaperPortfolio.weekPctText's own number (its live week, else a local account's all-time
		// share); the persona's authored "+4.2%" stays as drawn. Mirrors android LeaderboardScreen.
		let youValue: Double = allTime ? allTimePct : (portfolio.live?.weekPct ?? allTimePct)
		let youFlat: Bool = (allTime || !portfolio.demo) && LeagueText.printsZero(youValue)
		let youPct: String = (!allTime && portfolio.demo) ? "+4.2%" : LeagueText.boardPct(youValue)
		// All time keeps the first sentence and drops the one that names This week (lead ruling C4, 2026-11-21).
		let explainer: String = allTime ? "Percentage return, not dollar size, so everyone competes on the same scale." : "Percentage return, not dollar size, so everyone competes on the same scale. This week ranks the trailing 7 days."
		VStack(spacing: 0) {
			HStack {
				AuthBackCircle(action: onBack)
				Spacer()
				Text("Leaderboard")
					.font(StakFont.sora(16 * u, .semiBold))
					.foregroundStyle(Color.white)
					// Page and section titles read as headings (owner, 2026-11-15; round 2 spec stage 2).
					.accessibilityAddTraits(.isHeader)
				Spacer()
				ZStack {
					Circle().fill(Sim.cardBg)
					Image("IcNewsShare")
						.resizable()
						.frame(width: 18 * u, height: 18 * u) // 1:4145 icon/share is 18 (exact-design audit 2026-09-04)
				}
				.frame(width: 40 * u, height: 40 * u)
				// Drawn but inert (an open owner question): VoiceOver skips it rather than offer a Share that
				// does nothing, like Collection's menu circle (round 2 spec stage 2).
				.accessibilityHidden(true)
			}
			.padding(.horizontal, 18 * u)
			.padding(.vertical, 8 * u)

			ScrollView(showsIndicators: false) {
				VStack(alignment: .leading, spacing: 16 * u) {
					HStack(spacing: 8 * u) {
						PeriodChip(label: "This week", selected: !allTime) { period = "week" }
						PeriodChip(label: "All time", selected: allTime) { period = "allTime" }
					}
					// 1:4152 season (exact-design audit 2026-09-04): the row is inset 2 on both sides.
					HStack {
						Text("RANKED BY RETURN")
							.font(StakFont.geist(10 * u, .medium))
							.tracking(0.9 * u)
							.foregroundStyle(Sim.faint)
							.accessibilityAddTraits(.isHeader)
						Spacer()
						// The period follows the chip in the website's words ("Ranked by return · All time"; lead ruling C4).
						Text(allTime ? "All time" : "Trailing 7 days")
							.font(StakFont.geist(10 * u))
							.foregroundStyle(Sim.faint)
					}
					.padding(.horizontal, 2 * u)

					// You — highlighted with the ▲ spots delta. Teal-tint bg
					// only, no border (1:4124).
					HStack(spacing: 11 * u) {
						if allTime {
							// All time: You's place on the website's board ("123" for the persona), "—" unranked. A place too wide
							// for the authored 28 box (123 at a large text size) shrinks to fit rather than wrap, as the live
							// board's LiveYouCard does (lead ruling C4, 2026-11-21; mirrors android FitRankText).
							Text(allTimeRank.map(String.init) ?? "—")
								.font(StakFont.sora(16 * u, .semiBold))
								.foregroundStyle(Sim.teal)
								.lineLimit(1)
								.minimumScaleFactor(0.5)
								.frame(width: 28 * u, alignment: .leading)
						} else {
							Text(portfolio.rank.map(String.init) ?? "—")
								.font(StakFont.sora(16 * u, .semiBold))
								.foregroundStyle(Sim.teal)
								.frame(width: 28 * u, alignment: .leading)
						}
						ZStack {
							Circle().fill(Sim.chipBg)
							// The authored "E" is the demo persona's; a new account shows its own initial (product audit, 2026-09-05).
							// A renamed persona reaches the board too (the edit page promises it; review 2026-09-07).
							Text(portfolio.demo && UserProfile.shared.displayName.trimmingCharacters(in: .whitespaces).isEmpty ? "E" : String(UserProfile.shared.greetingName.prefix(1)).uppercased())
								.font(StakFont.sora(14 * u, .semiBold)) // 1:4158 is 14 (exact-design audit 2026-09-04)
								.foregroundStyle(Sim.badgeInk)
						}
						.frame(width: 36 * u, height: 36 * u)
						VStack(alignment: .leading, spacing: 2 * u) {
							Text("You")
								.font(StakFont.sora(12 * u, .medium)) // 1:4160 Sora Medium (exact-design audit 2026-09-04)
								.foregroundStyle(Color.white)
							Text(youPicks)
								.font(StakFont.geist(10 * u))
								.foregroundStyle(Sim.muted)
						}
						.frame(maxWidth: .infinity, alignment: .leading)
						VStack(alignment: .trailing, spacing: 2 * u) {
							// Authored You row (user, 2026-09-04 (CHINEDU 07 · Simulate 423:1007): the authored look wins).
							Text(youPct)
								.font(StakFont.sora(13 * u, .semiBold))
								.foregroundStyle(youFlat ? Sim.muted : Sim.teal)
							// No spots line on All time: the board keeps no all-time rank history, as the website shows none
							// (lead ruling C4).
							if !allTime {
								Text(portfolio.demo ? "▲ 12 spots" : "new this week")
									.font(StakFont.geist(10 * u))
									.foregroundStyle(Sim.green)
							}
						}
					}
					.padding(.horizontal, 16 * u)
					.padding(.vertical, 14 * u)
					// Authored You card is 64 tall (1:4124) - pinned so the list lands on the
					// frame's row grid (mirrors the Android leaderboard fix, 2026-09-05).
					.frame(height: 64 * u)
					// 1:4155 (exact-design audit 2026-09-04): the You card is r14.
					.background(Sim.tealTint, in: RoundedRectangle(cornerRadius: 14 * u))

					if allTime {
						// All time: the website's five demo leaders ranked by all-time return, each row the authored one with no
						// picks line (the website keeps no pick counts for them). No "· · ·" and no neighbours: the website's
						// field below the five is nameless (lead ruling C4).
						ForEach(AllTimeBoard.rows(youRank: allTimeRank), id: \.rank) { LeaderRow(r: $0) }
					} else {
						ForEach(top, id: \.rank) { LeaderRow(r: $0) }
						// The authored #46/#48 neighbours cluster around the persona's #47; an unranked
						// first-time user sees the top five only (audit 2026-09-07).
						if PaperPortfolio.shared.rank != nil {
							Text("· · ·")
								// 1:4205 (exact-design audit 2026-09-04): Geist Medium 13 - was Regular 12.
								.font(StakFont.geist(13 * u, .medium))
								.foregroundStyle(Sim.faint)
								.frame(maxWidth: .infinity)
							ForEach(near, id: \.rank) { LeaderRow(r: $0) }
						}
					}
					Text(explainer)
						.font(StakFont.geist(11 * u))
						.stakLineHeight(16 * u, size: 11 * u, face: .geist)
						.foregroundStyle(Sim.faint)
						// 1:4124 centres the explainer across the full column width.
						.multilineTextAlignment(.center)
						.frame(maxWidth: .infinity)
				}
				.padding(.horizontal, 20 * u)
				.padding(.top, 6 * u)
				.padding(.bottom, 26 * u) // 1:4146 pb 26 (exact-design audit 2026-09-04)
			}
		}
		.background(StakColors.bg.ignoresSafeArea())
	}
}

/// The period chip, tappable (owner, 2026-11-21: "should be clickable"; lead ruling C4): a tab that swaps the board at
/// once, its press the house fade of its own pixels - the live board's LivePeriodChip, restated here; VoiceOver hears
/// which chip is on, as android's selectable(role = Role.Tab) tells TalkBack.
private struct PeriodChip: View {
	let label: String
	let selected: Bool
	/// The tap: the board shows this chip's period (lead ruling C4, 2026-11-21). Declared last - memberwise order.
	let action: () -> Void

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		Button(action: action) {
			Text(label)
				.font(StakFont.geist(12 * u, .medium))
				.foregroundStyle(selected ? Sim.teal : Sim.muted)
				.padding(.horizontal, 13 * u)
				.padding(.vertical, 7 * u)
				// 1:4148 (exact-design audit 2026-09-04): r15, fill only - the selected chip carries no hairline.
				.background(selected ? Sim.tealTint : Sim.cardBg, in: RoundedRectangle(cornerRadius: 15 * u))
		}
		.buttonStyle(.pressDim)
		.accessibilityAddTraits(selected ? [.isSelected] : [])
	}
}

private struct LeaderRow: View {
	let r: Rank

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		HStack(spacing: 11 * u) {
			Text(r.rank)
				.font(StakFont.sora(12 * u, .semiBold))
				.foregroundStyle(Sim.faint)
				.frame(width: 24 * u, alignment: .leading)
			ZStack {
				Circle().fill(Sim.chipBg)
				Text(r.initial)
					.font(StakFont.sora(13 * u, .semiBold))
					.foregroundStyle(Sim.badgeInk)
			}
			.frame(width: 32 * u, height: 32 * u)
			VStack(alignment: .leading, spacing: 2 * u) {
				Text(r.name)
					.font(StakFont.sora(12 * u, .medium)) // 1:4170 Sora Medium, not Geist (exact-design audit 2026-09-04)
					.foregroundStyle(Color.white)
				// An All time row has no pick count (AllTimeBoard; lead ruling C4): no line, rather than an empty one.
				if !r.picks.isEmpty {
					Text(r.picks)
						.font(StakFont.geist(10 * u))
						.foregroundStyle(Sim.faint) // 1:4171 #5c6b85 (exact-design audit 2026-09-04)
				}
			}
			.frame(maxWidth: .infinity, alignment: .leading)
			Text(r.pct)
				.font(StakFont.sora(12 * u, .semiBold))
				// X5 (2026-11-22): a zero return in the website's label grey (N23h); every other row as before.
				.foregroundStyle(r.flat ? Sim.muted : Sim.headerGray)
		}
		.padding(.horizontal, 14 * u)
		.padding(.vertical, 11 * u)
		// Authored rows are 54 tall with a 16 gap (1:4124) - pinned so nine rows land
		// on the frame's grid (mirrors the Android leaderboard fix, 2026-09-05).
		.frame(height: 54 * u)
		.background(Sim.cardBg, in: RoundedRectangle(cornerRadius: 12 * u))
	}
}
