import SwiftUI

/// 07 · Simulate - the Leaderboard (CHINEDU 1:4124) for a live account (owner, 2026-11-16: "the ranking you see on
/// figma. was a place holder. in live it should show user where they rank and they can see other user where rank as
/// well" and "it should same on website and on app"). The authored page with the server's board in it: This week
/// (the trailing 7 days) and All time on the two chips, real names, photos and returns, the caller's own card and the
/// rows around it (design 9.5, 11.3). Refreshed on open, on a chip, every 60 s while it is up (9.13) and whenever
/// the app comes back to the foreground (finish brief 2, I5: android's loop restarts with the app the same way).
/// Until a board arrives - and on a board with no players yet, or after a failed load with nothing kept - the You
/// card and the explainer stand alone: a live account never sees the persona's names (design 11.3, decision O7).
/// Every value is the authored one from LeaderboardView, restated here so the persona's board stays byte for byte
/// as it was; LeaderboardView shows this page for a live account only. Mirrors android
/// ui/simulate/LiveLeaderboardScreen.kt.
struct LiveLeaderboardView: View {
	let onBack: () -> Void

	@ObservedObject private var league = League.shared
	/// "week" (This week, the trailing 7 days) or "allTime".
	@State private var period = "week"

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit
	/// Foreground, background: back in the foreground the shown board is read again (finish brief 2, I5). Private
	/// wrapped state - not a memberwise argument.
	@Environment(\.scenePhase) private var scenePhase

	var body: some View {
		let u = figmaUnit
		let board: LeagueBoard? = league.board(period)
		VStack(spacing: 0) {
			HStack {
				AuthBackCircle(action: onBack)
				Spacer()
				Text("Leaderboard")
					.font(StakFont.sora(16 * u, .semiBold))
					.foregroundStyle(Color.white)
					.accessibilityAddTraits(.isHeader)
				Spacer()
				ZStack {
					Circle().fill(Sim.cardBg)
					Image("IcNewsShare")
						.resizable()
						.frame(width: 18 * u, height: 18 * u) // 1:4145 icon/share is 18
				}
				.frame(width: 40 * u, height: 40 * u)
				// Drawn but inert, as on the authored board (an open owner question).
				.accessibilityHidden(true)
			}
			.padding(.horizontal, 18 * u)
			.padding(.vertical, 8 * u)

			ScrollView(showsIndicators: false) {
				VStack(alignment: .leading, spacing: 16 * u) {
					HStack(spacing: 8 * u) {
						LivePeriodChip(label: "This week", selected: period == "week") { period = "week" }
						LivePeriodChip(label: "All time", selected: period == "allTime") { period = "allTime" }
					}
					// 1:4152 season: the row is inset 2 on both sides; the right label is the server's.
					HStack {
						Text("RANKED BY RETURN")
							.font(StakFont.geist(10 * u, .medium))
							.tracking(0.9 * u)
							.foregroundStyle(Sim.faint)
							.accessibilityAddTraits(.isHeader)
						Spacer()
						Text(board?.label ?? (period == "allTime" ? "All time" : "Trailing 7 days"))
							.font(StakFont.geist(10 * u))
							.foregroundStyle(Sim.faint)
					}
					.padding(.horizontal, 2 * u)
					youCard(board)
					if let board {
						ForEach(board.top) { LiveLeaderRow(row: $0) }
						// "· · ·" only where ranks are skipped between the top rows and the caller's (design 9.5).
						if let first = board.around.first, first.rank > board.top.count + 1 {
							Text("· · ·")
								.font(StakFont.geist(13 * u, .medium)) // 1:4205 Geist Medium 13
								.foregroundStyle(Sim.faint)
								.frame(maxWidth: .infinity)
						}
						ForEach(board.around) { LiveLeaderRow(row: $0) }
					}
					// X4 (lead, finish brief 5, 2026-11-22): All time drops the sentence that names This week, as the demo
					// board's All time does (lead ruling C4).
					Text(LeagueText.explainer(allTime: period == "allTime"))
						.font(StakFont.geist(11 * u))
						.stakLineHeight(16 * u, size: 11 * u, face: .geist)
						.foregroundStyle(Sim.faint)
						.multilineTextAlignment(.center)
						.frame(maxWidth: .infinity)
				}
				.padding(.horizontal, 20 * u)
				.padding(.top, 6 * u)
				.padding(.bottom, 26 * u) // 1:4146 pb 26
			}
		}
		.background(StakColors.bg.ignoresSafeArea())
		// On open, on a chip, and every 60 s while the page is up (design 9.13); leaving the page ends the loop.
		.task(id: period) {
			while !Task.isCancelled {
				league.refreshBoard(period)
				try? await Task.sleep(nanoseconds: 60_000_000_000)
			}
		}
		// Back in the foreground: the shown board again, at once (finish brief 2, I5) - the 60 s wait above may still
		// have time to run, and the board on screen is as old as the time away. Android's loop runs while the app is in
		// front (repeatOnLifecycle STARTED), so it restarts with the app. One call per board at a time
		// (League.refreshBoard), so this and the loop never double up.
		.onChange(of: scenePhase) { _, phase in
			if phase == .active { league.refreshBoard(period) }
		}
	}

	/// The caller's card: the board's own row once it is in, else the standing from GET /me (unranked "—").
	private func youCard(_ board: LeagueBoard?) -> LiveYouCard {
		let me: LeagueMeRow? = board?.me
		let player: LeagueMe.Player? = league.me?.player
		let account: LeagueSummary? = league.me?.account
		let standing: Double? = period == "allTime" ? account?.allTime.pct : account?.week.pct
		let pct: Double = me?.returnPct ?? standing ?? 0
		let picks: Int = me?.picks ?? account?.picks ?? 0
		let name = UserProfile.shared.displayName.trimmingCharacters(in: .whitespaces)
		// The server's public initial; the account's own name's first letter, else STAK User's "S".
		let ownInitial: String = name.isEmpty ? "S" : String(name.prefix(1)).uppercased()
		let initial: String = me?.initial ?? player?.initial ?? ownInitial
		let photo: String? = me?.photoURL ?? player?.photoURL
		let rank: String = (me?.rank).map { String($0) } ?? "\u{2014}"
		let allTime: Bool = period == "allTime"
		let change: String
		if allTime {
			// X4 (lead, finish brief 5, 2026-11-22): All time has no move line at all - never "new this week" - as the
			// demo board's All time (lead ruling C4).
			change = ""
		} else if let move = me?.rankChange, move > 0 {
			change = "\u{25B2} \(move) " + (move == 1 ? "spot" : "spots")
		} else if let move = me?.rankChange, move < 0 {
			// A drop (owner, 2026-11-16; decision O4): "▼ N spots", in the down red (LiveYouCard.changeDown).
			change = "\u{25BC} \(-move) " + (move == -1 ? "spot" : "spots")
		} else if me?.rankChange == nil {
			change = "new this week"
		} else {
			// No move since the last close has no authored line.
			change = ""
		}
		return LiveYouCard(
			rank: rank,
			initial: initial,
			photoURL: photo,
			// X4: All time drops "this week", as the demo board's All time (C4).
			picks: LeagueText.youPicks(picks, allTime: allTime),
			// X5 (lead, finish brief 5, 2026-11-22; owner: "it should same on website and on app"): a zero return reads
			// "0.0%" in the website's label grey (#819ABB, its N23h rule), not "+0.0%" in teal.
			pct: LeagueText.boardPct(pct),
			change: change,
			changeDown: (me?.rankChange ?? 0) < 0,
			pctFlat: LeagueText.printsZero(pct),
			changeShown: !allTime
		)
	}
}

/// The authored period chip (1:4148: r15, fill only - the selected chip carries no hairline), tappable on the live
/// board: All time is served now (owner, 2026-11-16; decision O2).
private struct LivePeriodChip: View {
	let label: String
	let selected: Bool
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
				.background(selected ? Sim.tealTint : Sim.cardBg, in: RoundedRectangle(cornerRadius: 15 * u))
		}
		.buttonStyle(.pressDim)
	}
}

/// The authored You card (1:4155: 64 tall, r14, the teal tint, no border) with the caller's photo in its 36 circle.
struct LiveYouCard: View {
	let rank: String
	let initial: String
	let photoURL: String?
	let picks: String
	let pct: String
	let change: String
	/// The rank fell since the last close: the change line reads in the down red, the app's market-move red (owner,
	/// 2026-11-16; decision O4); a climb and "new this week" stay green. Declared last - memberwise order.
	var changeDown: Bool = false
	/// X5 (lead, finish brief 5, 2026-11-22): the return prints as zero ("0.0%") and takes the website's label grey,
	/// #819ABB (Sim.muted), not the teal (N23h). Declared last - memberwise order.
	var pctFlat: Bool = false
	/// X4 (lead, finish brief 5, 2026-11-22): the move line shows - not on All time, which has none at all, as the demo
	/// board's All time and android's live board (the line is dropped, not left empty). Declared last - memberwise order.
	var changeShown: Bool = true

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		HStack(spacing: 11 * u) {
			Text(rank)
				.font(StakFont.sora(16 * u, .semiBold))
				.foregroundStyle(Sim.teal)
				// A four-digit place shrinks into the authored 28 box rather than wrap.
				.lineLimit(1)
				.minimumScaleFactor(0.5)
				.frame(width: 28 * u, alignment: .leading)
			LeagueAvatar(initial: initial, photoURL: photoURL, size: 36, fontSize: 14) // 1:4158 is 14
			VStack(alignment: .leading, spacing: 2 * u) {
				Text("You")
					.font(StakFont.sora(12 * u, .medium)) // 1:4160 Sora Medium
					.foregroundStyle(Color.white)
				Text(picks)
					.font(StakFont.geist(10 * u))
					.foregroundStyle(Sim.muted)
			}
			.frame(maxWidth: .infinity, alignment: .leading)
			VStack(alignment: .trailing, spacing: 2 * u) {
				Text(pct)
					.font(StakFont.sora(13 * u, .semiBold))
					.foregroundStyle(pctFlat ? Sim.muted : Sim.teal)
				if changeShown {
					Text(change)
						.font(StakFont.geist(10 * u))
						.foregroundStyle(changeDown ? Sim.red : Sim.green)
				}
			}
		}
		.padding(.horizontal, 16 * u)
		.padding(.vertical, 14 * u)
		.frame(height: 64 * u)
		.background(Sim.tealTint, in: RoundedRectangle(cornerRadius: 14 * u))
	}
}

/// A player's row (1:4124: 54 tall with a 16 gap, r12, the 32 badge circle) with their photo in the circle - other
/// players see each person's name and photo (owner, 2026-11-16; decision O1).
private struct LiveLeaderRow: View {
	let row: LeaguePlayerRow

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		HStack(spacing: 11 * u) {
			Text(String(row.rank))
				.font(StakFont.sora(12 * u, .semiBold))
				.foregroundStyle(Sim.faint)
				// A four-digit place shrinks into the authored 24 box rather than wrap.
				.lineLimit(1)
				.minimumScaleFactor(0.5)
				.frame(width: 24 * u, alignment: .leading)
			LeagueAvatar(initial: row.initial, photoURL: row.photoURL, size: 32, fontSize: 13)
			VStack(alignment: .leading, spacing: 2 * u) {
				Text(row.displayName)
					.font(StakFont.sora(12 * u, .medium)) // 1:4170 Sora Medium
					.foregroundStyle(Color.white)
					.lineLimit(1)
				Text(row.picks == 1 ? "1 pick" : "\(row.picks) picks")
					.font(StakFont.geist(10 * u))
					.foregroundStyle(Sim.faint) // 1:4171 #5c6b85
			}
			.frame(maxWidth: .infinity, alignment: .leading)
			// X5 (lead, finish brief 5, 2026-11-22): a zero return reads "0.0%" in the website's label grey (N23h), every
			// other one as before.
			Text(LeagueText.boardPct(row.returnPct))
				.font(StakFont.sora(12 * u, .semiBold))
				.foregroundStyle(LeagueText.printsZero(row.returnPct) ? Sim.muted : Sim.headerGray)
		}
		.padding(.horizontal, 14 * u)
		.padding(.vertical, 11 * u)
		.frame(height: 54 * u)
		.background(Sim.cardBg, in: RoundedRectangle(cornerRadius: 12 * u))
	}
}

/// The authored badge circle (#242B3D, the initial in #9EADC7) with the player's photo centre-cropped inside it when
/// they have one; the initial shows while it loads and when it fails (design 9.13).
struct LeagueAvatar: View {
	let initial: String
	let photoURL: String?
	/// The circle's and the initial's authored sizes, before the artboard unit.
	let size: CGFloat
	let fontSize: CGFloat

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		ZStack {
			Circle().fill(Sim.chipBg)
			Text(initial)
				.font(StakFont.sora(fontSize * u, .semiBold))
				.foregroundStyle(Sim.badgeInk)
			if let photoURL, let url = URL(string: photoURL) {
				// The house's AsyncImage form (News rows); the clear placeholder leaves the initial showing beneath.
				AsyncImage(url: url) { img in
					img.resizable().scaledToFill()
				} placeholder: {
					Color.clear
				}
				.frame(width: size * u, height: size * u)
				.clipShape(Circle())
			}
		}
		.frame(width: size * u, height: size * u)
	}
}
