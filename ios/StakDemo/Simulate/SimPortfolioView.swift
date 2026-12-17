import SwiftUI

/// 07 · Simulate — "Final · Portfolio · paper" (CHINEDU 1:4496) with
/// the Sell NVDA? confirm (1:4698) and Position closed (73:855)
/// sheets. Ported from android/ ui/simulate/SimPortfolioScreen.kt.
/// Every metric is scaled by the 390pt artboard unit (`figmaUnit`),
/// exactly like the Android build's `u` scaling.
/// Codex audit (2026-09-04): the rows (SimPick) and the SOLD · REALIZED
/// list come from PaperPortfolio - a buy prepends a row, a sell moves it
/// down here.
struct SimPortfolioView: View {
	let onBack: () -> Void
	/// Codex parity audit (2026-09-04): every row opens ITS pick (1:5003) -
	/// the tapped ticker rides to PickDetailView(symbol:).
	let onOpenPick: (String) -> Void

	// The authored chips now sort the rows (FigJam Simulate board, 2026-09-14):
	// Top gainers = biggest dollar gain first, Newest = the ledger's order (a
	// fresh buy sits at the top), Worst = smallest gain first.
	@State private var sortChip = 0
	@ObservedObject private var portfolio = PaperPortfolio.shared

	private var sortedPositions: [PaperPortfolio.Position] {
		switch sortChip {
		case 0: return portfolio.positions.sorted { PaperPortfolio.amount($0.row.amount) > PaperPortfolio.amount($1.row.amount) }
		case 2: return portfolio.positions.sorted { PaperPortfolio.amount($0.row.amount) < PaperPortfolio.amount($1.row.amount) }
		default: return portfolio.positions
		}
	}

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		ZStack {
			VStack(spacing: 0) {
				HStack {
					AuthBackCircle(action: onBack)
					Spacer()
					Text("Your portfolio")
						.font(StakFont.sora(16 * u, .semiBold))
						.foregroundStyle(Color.white)
						// Page, section and sheet titles read as headings (owner, 2026-11-15; round 2 spec stage 2).
						.accessibilityAddTraits(.isHeader)
					Spacer()
					ZStack {
						Circle().fill(Sim.cardBg)
						Image("IcNewsShare")
							.resizable()
							.frame(width: 18 * u, height: 18 * u) // 1:4517 icon/share is 18 (exact-design audit 2026-09-04)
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
						// 1:4496 hides the Portfolio-value/$10,240/cash layers — the visible
						// summary is this one centred 158x32 box.
						// 1:4519 (exact-design audit 2026-09-04): a r13 OUTLINE in #181f30 (1px, no
						// fill) with the line inset 16 - was a filled r16 pill.
						// Authored copy (user, 2026-09-04 (CHINEDU 07 · Simulate 423:1007): the authored look wins).
						Text(PaperPortfolio.shared.demo ? "12 picks · +$240.00 all time" : "\(PaperPortfolio.shared.pickCountText) · \(PaperPortfolio.signedMoney(PaperPortfolio.shared.allTimeGain)) all time")
							.font(StakFont.geist(10 * u))
							.foregroundStyle(Sim.muted)
							.padding(.horizontal, 16 * u)
							.frame(width: 158 * u, height: 32 * u, alignment: .leading)
							.overlay(RoundedRectangle(cornerRadius: 13 * u).strokeBorder(Sim.cardBg, lineWidth: 1 * u))
							.frame(maxWidth: .infinity)
						if !portfolio.demo && portfolio.positions.isEmpty && portfolio.realized.isEmpty {
							// A first-time user's history before the first practice buy (audit 2026-09-07):
							// the Simulate home's empty card instead of empty chrome.
							EmptyStateCard(title: "No picks yet", text: "Your first practice buy lands here with its live gain.")
						} else {
							HStack(spacing: 8 * u) {
								FilterChip(label: "Top gainers", selected: sortChip == 0) { sortChip = 0 }
								FilterChip(label: "Newest", selected: sortChip == 1) { sortChip = 1 }
								FilterChip(label: "Worst", selected: sortChip == 2) { sortChip = 2 }
							}
							ForEach(sortedPositions) { position in
								let p = position.row
								PortfolioRow(
									badge: p.badge, ticker: p.ticker, sub: p.sub,
									amount: p.amount, pct: p.pct, up: p.up,
									action: { onOpenPick(p.ticker) },
									// Prototype (read 2026-10-07): every Sell pill opens the Pick detail of ITS
									// ticker (1:4876 -> 1:5003, six edges) and the pick page's Sell opens the
									// sheet (1:5070). The sheet frames are drawn over this list - a drawing only;
									// user ruling 2026-10-07: follow the wiring.
									trailing: { SellPill(action: { onOpenPick(p.ticker) }) },
									// 1:4539 (exact-design audit 2026-09-04): this page's picked line is Geist Light.
									subLight: true
								)
							}
							Text("SOLD · REALIZED")
								.font(StakFont.geist(10 * u, .medium))
								.tracking(0.9 * u)
								.foregroundStyle(Sim.faint)
								// 1:4605 gk (exact-design audit 2026-09-04): the kicker sits 4 below the box top (13 in a 17), not centred.
								.frame(height: 17 * u, alignment: .bottom)
								.frame(maxWidth: .infinity, alignment: .leading)
								.padding(.leading, 2 * u)
								.accessibilityAddTraits(.isHeader)
							ForEach(portfolio.realized) { r in
								RealizedRow(badge: r.badge, ticker: r.ticker, sub: r.sub, amount: r.amount, up: r.up)
							}
							Text("Sell a pick and the cash returns to your balance, gain or loss.")
								.font(StakFont.geist(11 * u))
								.stakLineHeight(14 * u, size: 11 * u, face: .geist)
								.foregroundStyle(Sim.faint)
								// 1:4621 (exact-design audit 2026-09-04): centre-aligned, so a wrap stays centred.
								.multilineTextAlignment(.center)
								.frame(maxWidth: .infinity)
						}
					}
					.padding(.horizontal, 20 * u)
					.padding(.top, 6 * u)
					.padding(.bottom, 26 * u) // 1:4518 pb 26 (exact-design audit 2026-09-04)
				}
			}
		}
		.background(StakColors.bg.ignoresSafeArea())
	}
}

private struct FilterChip: View {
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
				.padding(.horizontal, 12 * u)
				.padding(.vertical, 6 * u)
				// Selected chip is fill-only (1:4519) — no teal hairline.
				.background(selected ? Sim.tealTint : Sim.cardBg, in: RoundedRectangle(cornerRadius: 14 * u))
		}
		.buttonStyle(.pressDim)
	}
}

/// 60x30 outlined Sell pill (1:4543) — transparent bg under a 1px white-14%
/// hairline, Sora 12 muted (exact-design audit 2026-09-04: was Sora Medium
/// #DCE7F7 under the sheets' 0.36 #343B4F).
private struct SellPill: View {
	let action: () -> Void

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		Button(action: action) {
			Text("Sell")
				.font(StakFont.sora(12 * u))
				.foregroundStyle(Sim.muted)
				.frame(width: 60 * u, height: 30 * u)
				.overlay(
					RoundedRectangle(cornerRadius: 6 * u)
						.strokeBorder(Color(argb: 0x24FFFFFF), lineWidth: 1 * u)
				)
		}
		.buttonStyle(.pressDim)
	}
}

private struct RealizedRow: View {
	let badge: String
	let ticker: String
	let sub: String
	let amount: String
	let up: Bool

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		// 1:4607 Banked (exact-design audit 2026-09-04): the whole row renders at 72%,
		// its badge at 55% inside that; ticker Sora SemiBold 12 #d3d3dd, sold line
		// Geist Light 10 #5c6b85, the banked figure Geist Regular 14 - the row used
		// to be drawn at full strength in the live rows' type.
		HStack(spacing: 12 * u) {
			ZStack {
				Circle().fill(Sim.chipBg)
				Text(badge)
					.font(StakFont.sora(14 * u, .semiBold))
					.foregroundStyle(Sim.badgeInk)
			}
			.frame(width: 36 * u, height: 36 * u)
			.opacity(0.55)
			VStack(alignment: .leading, spacing: 2 * u) {
				Text(ticker)
					.font(StakFont.sora(12 * u, .semiBold))
					.foregroundStyle(Sim.headerGray)
				Text(sub)
					.font(StakFont.geist(10 * u, .light))
					.foregroundStyle(Sim.faint)
			}
			.frame(maxWidth: .infinity, alignment: .leading)
			Text(amount)
				.font(StakFont.geist(14 * u))
				.foregroundStyle(up ? Sim.green : Sim.red)
		}
		.padding(.horizontal, 14 * u)
		.padding(.vertical, 12 * u)
		.background(Sim.cardBg, in: RoundedRectangle(cornerRadius: 12 * u))
		.opacity(0.72)
	}
}

/// Shared sheet scaffold for the sell flow — scrim + r24 #181f30 sheet.
/// M3 + M4 (owner ruling 2026-11-21, "All of them": items 14 and 9; finish brief 5): it rises and falls with its host's
/// SheetMotion.transition, the scrim following it, and a pull on its handle or body moves it; let go past the line, it
/// runs `onPullClose` (Components/SheetMotion.swift). Mirrors android SimSheet (sheetScrim, sheetSurface).
private struct SimSheet<Content: View>: View {
	let onDismiss: () -> Void
	/// M4: what a pull let go past the line runs, with how far down the sheet was (0-1) - SellFlowHost, the one caller,
	/// closes the state on show the way its scrim does. Declared before the content: the caller passes it - memberwise
	/// order.
	let onPullClose: (CGFloat) -> Void
	@ViewBuilder let content: Content

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit
	/// M4: the finger's hold on the surface. Private wrapped state - not a memberwise argument.
	@State private var pull = SheetPull()

	var body: some View {
		let u = figmaUnit
		ZStack(alignment: .bottom) {
			// Authored scrim: near-black at ~62%.
			Color(argb: 0x9E02050E)
				.ignoresSafeArea()
				// M3: it fades in and out with the sheet and lightens as a pull takes the sheet down.
				.sheetScrim(pull)
				.onTapGesture(perform: onDismiss)
			VStack(spacing: 0) {
				// Handle at y10–14, content at y32 → 18 below the rect.
				RoundedRectangle(cornerRadius: 2 * u)
					.fill(Sim.track)
					.frame(width: 40 * u, height: 4 * u)
					.padding(.bottom, 18 * u)
				content
			}
			.padding(.horizontal, 20 * u)
			.padding(.top, 10 * u)
			// Authored 30 to the screen edge — no extra home-indicator inset.
			.padding(.bottom, 30 * u)
			.frame(maxWidth: .infinity)
			.background(Sim.cardBg, in: UnevenRoundedRectangle(topLeadingRadius: 24 * u, topTrailingRadius: 24 * u))
			// Keyboard-safe (owner, 2026-11-15; round 2 spec 1e): still under the home indicator, but the
			// Custom field's keyboard lifts the sheet so the field and Confirm sell stay above the keys.
			// Nothing moves while the keyboard is down. Mirrors android SimSheet (imePadding).
			.ignoresSafeArea(.container, edges: .bottom)
			// M3 + M4: the rise and fall by its own height, the pull, the return.
			.sheetSurface($pull, fill: Sim.cardBg, onPullClose: onPullClose)
		}
	}
}

/// The pick's row on the sell sheets — teal-tinted, badge + price + change.
/// Authored as the NVDA row (1:4698); Codex parity audit (2026-09-04):
/// serves the tapped pick (PickSpec) into the same row.
private struct PickSellRow: View {
	let pick: PickSpec

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		HStack(spacing: 11 * u) {
			ZStack {
				Circle().fill(Sim.chipBg)
				Text(pick.badge)
					.font(StakFont.sora(15 * u, .semiBold))
					.foregroundStyle(Sim.badgeInk)
			}
			.frame(width: 38 * u, height: 38 * u)
			VStack(alignment: .leading, spacing: 2 * u) {
				Text(pick.company)
					.font(StakFont.geist(13 * u, .medium))
					.foregroundStyle(Color.white)
				Text("\(pick.priceNow) today")
					.font(StakFont.geist(10 * u))
					.foregroundStyle(Sim.muted)
			}
			.frame(maxWidth: .infinity, alignment: .leading)
			Text(pick.dayChange)
				.font(StakFont.geist(12 * u, .medium))
				.foregroundStyle(pick.dayUp ? Sim.green : Sim.red)
		}
		.padding(.horizontal, 14 * u)
		.padding(.vertical, 12 * u)
		.background(Sim.tealTint, in: RoundedRectangle(cornerRadius: 6 * u))
	}
}

/// "Sell NVDA?" confirm ticket (1:4698) — content only; its host (the
/// SellFlowHost morph or a bare SimSheet) provides scrim + sheet.
struct SellConfirmSheet: View {
	/// The pick being sold - NVDA renders the frame's literals verbatim.
	let pick: PickSpec
	let onConfirm: (Double) -> Void
	let onDismiss: () -> Void
	/// Shared league (2026-11-16; design 11.2): a live account's sell is out to the server - Confirm sell rests in
	/// its gated half-strength look and takes no taps. Declared last - memberwise order.
	var placing: Bool = false
	/// The chosen slice (0 All, 1 Half, 2 Custom) and Custom's dollars, held by the host (SellFlowHost) so a refused
	/// sell's Try again brings the confirm back as the player left it (owner, 2026-11-16; decision O5). Declared after
	/// `placing`, where the one caller passes them - memberwise order.
	@Binding var mode: Int
	@Binding var customText: String
	/// The Custom field's keyboard (owner, 2026-11-15; round 2 spec 1e): picking Custom focuses the
	/// field; the keyboard's Done and Confirm sell clear it. Mirrors android SimPortfolioScreen.kt.
	@FocusState private var customFocused: Bool

	private var positionValue: Double { PaperPortfolio.amount(pick.stakeValue) }

	/// Half / Custom sell a slice of the position (Codex review, PR #167): the chips
	/// pick the portion; Custom takes a dollar amount up to the position value.
	private var portion: Double {
		switch mode {
		case 0: return 1
		case 1: return 0.5
		default:
			let raw = customText.replacingOccurrences(of: "$", with: "").replacingOccurrences(of: ",", with: "")
			guard let value = Double(raw), value > 0, positionValue > 0, value <= positionValue else { return 0 }
			return value / positionValue
		}
	}

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		Group {
			VStack(alignment: .leading, spacing: 14 * u) {
				Text("Sell \(pick.symbol)?")
					.font(StakFont.sora(18 * u, .semiBold))
					.foregroundStyle(Color.white)
					.accessibilityAddTraits(.isHeader)
				PickSellRow(pick: pick)
				// Review (2026-09-04): the pick's own cost basis ("$100" authored).
				Text("You hold \(pick.shares) shares from your \(pick.stakeBasis) stake.")
					.font(StakFont.geist(12 * u))
					.stakLineHeight(18 * u, size: 12 * u, face: .geist)
					.foregroundStyle(Sim.body)
				// 1:4846 Practice ticket (exact-design audit 2026-09-04): the value line, the
				// quick amounts and the Returning line sit 12 apart inside the sheet's 14 rhythm.
				VStack(alignment: .leading, spacing: 12 * u) {
					HStack(spacing: 6 * u) {
						Text("Position value")
							.font(StakFont.geist(12 * u))
							.foregroundStyle(Sim.muted)
						Text(pick.stakeValue)
							.font(StakFont.geist(12 * u, .medium))
							.foregroundStyle(Sim.bright)
					}
					HStack(spacing: 8 * u) {
						ForEach(Array(["All", "Half", "Custom"].enumerated()), id: \.offset) { i, label in
							let sel = i == mode
							Button {
								mode = i
								// Custom brings its field up focused, once it is in the hierarchy (spec 1e).
								if i == 2 { DispatchQueue.main.async { customFocused = true } }
							} label: {
								Text(label)
									.font(StakFont.geist(12 * u, .medium))
									.foregroundStyle(sel ? Color(argb: 0xFFA6E4F7) : Color(argb: 0xFFDCE7F7))
									.frame(maxWidth: .infinity)
									.padding(.vertical, 8 * u)
									// 1:4853 (exact-design audit 2026-09-04): the sell chips are r6 - the buy ticket's r10 had been carried over.
									.background(
										sel ? Color(argb: 0xFF0F2A38) : Color(argb: 0xFF0B1430),
										in: RoundedRectangle(cornerRadius: 6 * u)
									)
									.overlay(
										RoundedRectangle(cornerRadius: 6 * u)
											.strokeBorder(
												sel ? Color(argb: 0xFF5DA8BF) : Color(argb: 0x1FFFFFFF),
												lineWidth: (sel ? 0.5 : 1) * u
											)
									)
							}
							.buttonStyle(.pressDim)
						}
					}
					if mode == 2 {
						// Custom borrows the chip chrome; a value > 0 and within the position value drives the sell.
						HStack(spacing: 4 * u) {
							Text("$")
								.font(StakFont.geist(12 * u, .medium))
								.foregroundStyle(Color(argb: 0xFFDCE7F7))
							TextField("0.00", text: $customText)
								.keyboardType(.decimalPad)
								.focused($customFocused)
								.onChange(of: customText) { _, new in
									let clean = String(new.filter { $0.isNumber || $0 == "." }.prefix(9))
									if clean != new { customText = clean }
								}
								.textFieldStyle(.plain)
								.font(StakFont.geist(12 * u, .medium))
								.foregroundStyle(Color(argb: 0xFFDCE7F7))
								// The decimal pad has no return key: a Done above the keys clears the focus (owner,
								// 2026-11-15; round 2 spec 1e). System keyboard chrome keeps the system button.
								.toolbar {
									ToolbarItemGroup(placement: .keyboard) {
										Spacer()
										Button("Done") { customFocused = false }
									}
								}
						}
						.padding(.horizontal, 12 * u)
						.padding(.vertical, 8 * u)
						.background(Color(argb: 0xFF0B1430), in: RoundedRectangle(cornerRadius: 6 * u))
						.overlay(RoundedRectangle(cornerRadius: 6 * u).strokeBorder(Color(argb: 0xFF5DA8BF), lineWidth: 0.5 * u))
					}
					// 1:4861 (exact-design audit 2026-09-04): the three runs share one baseline.
					HStack(alignment: .firstTextBaseline, spacing: 6 * u) {
						Spacer()
						Text("Returning")
							.font(StakFont.geist(12 * u))
							.foregroundStyle(Sim.muted)
						Text(PaperPortfolio.money(positionValue * portion))
							.font(StakFont.sora(15 * u, .semiBold))
							.foregroundStyle(Sim.bright)
						Text("to your cash")
							.font(StakFont.geist(12 * u))
							.foregroundStyle(Sim.muted)
						Spacer()
					}
				}
				VStack(spacing: 16 * u) {
					// 1:4866 (exact-design audit 2026-09-04): #12203e, 51 tall, under the 0.361 CTA
					// hairline and the 4% teal wash; the label is Sora Regular 14 (was Geist Medium, 52, no hairline).
					Button(action: { customFocused = false; if portion > 0 { onConfirm(portion) } }) {
						Text("Confirm sell")
							.font(StakFont.sora(14 * u))
							.foregroundStyle(Color.white)
							.frame(maxWidth: .infinity)
							.frame(height: 51 * u)
							.background(Sim.darkCta, in: RoundedRectangle(cornerRadius: 6 * u))
							.overlay(RoundedRectangle(cornerRadius: 6 * u).strokeBorder(Sim.ctaBorder, lineWidth: 0.361 * u))
							.tealShadow(dy: 12.285, blur: 12.285, alpha: 0.04)
					}
					.buttonStyle(.pressDim)
					// Gated like the buy ticket's Confirm (owner, 2026-11-15; round 2 spec 1e): drawn at 50%
					// and inert while the amount is 0 or over the position (portion is 0 then). All and
					// Half always carry a portion, so the authored ticket is unchanged at rest.
					.disabled(portion <= 0 || placing)
					.opacity(portion > 0 && !placing ? 1 : 0.5)
					SimSheetSecondary(text: "Back", action: onDismiss)
				}
			}
		}
	}
}

/// h52 secondary button used inside the sell sheets — the app's 0.36
/// hairline only (1:4868 / 73:1025, exact-design audit 2026-09-04: the 4%
/// white fill was never authored).
private struct SimSheetSecondary: View {
	let text: String
	let action: () -> Void

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		Button(action: action) {
			Text(text)
				.font(StakFont.sora(14 * u))
				.foregroundStyle(Sim.muted)
				.frame(maxWidth: .infinity)
				.frame(height: 52 * u)
				.overlay(
					RoundedRectangle(cornerRadius: 6 * u)
						.strokeBorder(Color(argb: 0x54343B4F), lineWidth: 0.36 * u)
				)
		}
		.buttonStyle(.pressDim)
	}
}

/// "Position closed" receipt (73:855) — content only; its host (the
/// SellFlowHost morph or a bare SimSheet) provides scrim + sheet.
struct PositionClosedSheet: View {
	/// The pick just sold - NVDA renders the frame's literals verbatim.
	let pick: PickSpec
	/// False after a partial sell - the receipt reads "Position reduced" (PR #167). Declared before the closures with a default - memberwise order.
	var full: Bool = true
	let onBackToSimulate: () -> Void
	let onViewPortfolio: () -> Void

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		Group {
			VStack(spacing: 14 * u) {
				Image("IcSheetCheck")
					.resizable()
					.frame(width: 47 * u, height: 47 * u)
				Text(full ? "Position closed" : "Position reduced")
					.font(StakFont.sora(18 * u, .semiBold))
					.foregroundStyle(Color.white)
					.accessibilityAddTraits(.isHeader)
				PickSellRow(pick: pick)
				Text("Sold \(pick.shares) shares from your \(pick.stakeBasis) stake.")
					.font(StakFont.geist(12 * u))
					.stakLineHeight(18 * u, size: 12 * u, face: .geist)
					.foregroundStyle(Sim.body)
					.frame(maxWidth: .infinity, alignment: .leading)
				// 73:1003 Practice ticket (exact-design audit 2026-09-04): Proceeds and the Returned line sit 12 apart.
				VStack(alignment: .leading, spacing: 12 * u) {
					HStack(spacing: 6 * u) {
						Text("Proceeds")
							.font(StakFont.geist(12 * u))
							.foregroundStyle(Sim.muted)
						Text(pick.stakeValue)
							// 73:1006 (exact-design audit 2026-09-04): the proceeds figure is Sora SemiBold 12 - was Geist Medium.
							.font(StakFont.sora(12 * u, .semiBold))
							.foregroundStyle(Sim.bright)
						Spacer()
					}
					// 73:1018 centres the Returned line on one baseline (Proceeds above stays left-aligned).
					HStack(alignment: .firstTextBaseline, spacing: 6 * u) {
						Spacer()
						Text("Returned")
							.font(StakFont.geist(12 * u))
							.foregroundStyle(Sim.muted)
						Text(pick.stakeValue)
							.font(StakFont.sora(15 * u, .semiBold))
							.foregroundStyle(Sim.bright)
						Text("to your cash (\(pick.gainSigned))")
							.font(StakFont.geist(12 * u))
							.foregroundStyle(Sim.muted)
						Spacer()
					}
				}
				VStack(spacing: 16 * u) {
					Button(action: onBackToSimulate) {
						Text("Back to Simulate")
							.font(StakFont.geist(14 * u, .medium))
							.foregroundStyle(Color.white)
							.frame(maxWidth: .infinity)
							.frame(height: 52 * u)
							.background(discCtaGradient, in: RoundedRectangle(cornerRadius: 6 * u))
							.overlay(
								RoundedRectangle(cornerRadius: 6 * u)
									.strokeBorder(Sim.ctaBorder, lineWidth: 0.361 * u)
							)
							// 73:1023 (exact-design audit 2026-09-04): the authored shadow stack is the 1% (dy
							// 49.86, blur 19.51) and 3% (dy 28.18, blur 16.62) teal layers - not the deck CTA's 9% at 12.28.
							.tealShadow(dy: 28.183, blur: 16.62, alpha: 0.03)
							.tealShadow(dy: 49.862, blur: 19.512, alpha: 0.01)
					}
					.buttonStyle(.pressDim)
					SimSheetSecondary(text: "View portfolio", action: onViewPortfolio)
				}
			}
		}
	}
}

/// Sell → Position-closed flow, reused by the pick detail. Authored
/// SMART_ANIMATE 350 (1:4698 -> 73:855): ONE sheet stays put while the
/// confirm cross-fades into the receipt and the height eases along - the whole sheet now, as each change of state runs
/// in the 350 ms ease-out (I-06 of finish brief 5; android's SizeTransform(tween(350, EaseOut))).
/// M3 + M4 (owner ruling 2026-11-21, "All of them": items 14 and 9; finish brief 5): every close the sheet makes - the
/// scrim, the confirm's Back, Not now, a pull past the line - slides it down (SheetMotion.exit, the rest of that curve
/// after a pull); the receipt's exits ride out with the pick page, as before (its scrim and a pull run View portfolio).
struct SellFlowHost: View {
	/// The pick this flow sells (PickDetailView's tapped symbol).
	let pick: PickSpec
	let onClose: () -> Void
	/// Authored exits for the receipt CTAs (73:855); nil falls back to onClose.
	var onBackToSimulate: (() -> Void)? = nil
	var onViewPortfolio: (() -> Void)? = nil
	/// View portfolio's edge for a PULL of the receipt let go past the line (G4 b of finish brief 5g; lead, 2026-12-15 -
	/// the twin of android's T5, SellFlowHost's onReceiptGestureClose): the host's closure that asks the entry test
	/// alone (pullClose has the reason). nil = the pull runs onViewPortfolio, as the scrim's tap does. Declared before
	/// `leaving`, where the one caller passes it - memberwise order.
	var onPullViewPortfolio: (() -> Void)? = nil
	/// The sheet has begun to close (lead, 2026-11-22; finish brief 5e, I3 - the twin of android's review fix G1,
	/// ui/components/SheetMotion.kt SheetHost: "A sheet on its way out takes no touch"). The slide down (M3) carries
	/// Confirm sell under the spot of Back, so a second tap could sell the position - "All" is the slice at rest - from
	/// a sheet that is leaving; whether a view inside a removal transition still takes a tap is the Mac's to show, so
	/// the flag closes it in logic. The HOST owns it - the page that shows and hides this flow, which outlives the
	/// sheet: this flow sets it where one of its closes begins (closing, pullClose), the host clears it where it opens
	/// the sheet again, and while it is set Confirm sell sells nothing and the sheet's controls take no touch. The
	/// receipt's exits ride out with the page: they set nothing and keep their controls. Declared last, with no
	/// default, so no host can leave it out - memberwise order.
	@Binding var leaving: Bool

	@State private var closed = false
	/// The slice that was sold - the receipt shows it (PR #167).
	@State private var soldPortion = 1.0
	/// Shared league (2026-11-16; design 11.2): a live account's sell is out to the server.
	@State private var selling = false
	/// The server's fill for a live sell - the receipt's shares, proceeds and gain.
	@State private var sold: LeagueOrderResult? = nil
	/// One id per sheet: a retry of the same confirm replays on the server and never sells twice (design 9.4).
	@State private var orderId = UUID().uuidString
	/// The confirm's chosen slice (0 All, 1 Half, 2 Custom) and Custom's dollars, kept here so they survive a refusal.
	@State private var sellMode = 0
	@State private var sellCustom = ""
	/// A live sell the server refused (owner, 2026-11-16; decision O5): the buy's failed sheet (1:6036) in the confirm's place.
	@State private var failed = false
	/// The refusal was a closed market (decision O3): the failed sheet says when orders open.
	@State private var marketClosed = false

	var body: some View {
		SimSheet(onDismiss: { scrimClose() }, onPullClose: { fraction in pullClose(fraction) }) {
			ZStack(alignment: .top) {
				if failed {
					// Try again goes back to the confirm (the slice kept); Not now closes, as on the buy ticket.
					OrderFailedSheet(spec: failedSpec, onTryAgain: { withAnimation(.easeOut(duration: 0.35)) { failed = false } }, onNotNow: closing(onClose), marketClosed: marketClosed)
						.transition(.opacity)
				} else if !closed {
					// Codex audit (2026-09-04): the confirm closes the position in
					// PaperPortfolio exactly once - here, where the receipt appears.
					// Review (2026-09-04): the receipt only follows a real sell.
					SellConfirmSheet(pick: pick, onConfirm: { portion in sell(portion) }, onDismiss: closing(onClose), placing: selling, mode: $sellMode, customText: $sellCustom)
						.transition(.opacity)
				} else {
					PositionClosedSheet(
						// A live sell's receipt reads the server's fill (design 11.2).
						pick: sold.map { League.soldSpec(pick, $0.trade) } ?? pick.scaled(soldPortion),
						full: sold.map { $0.trade.closedPosition } ?? (soldPortion >= 0.999),
						onBackToSimulate: onBackToSimulate ?? closing(onClose),
						onViewPortfolio: onViewPortfolio ?? closing(onClose)
					)
					.transition(.opacity)
				}
			}
			.animation(.easeOut(duration: 0.35), value: closed)
			// The failed sheet cross-fades in and out like the buy ticket's (DiscoverBuyFlow, 350 ms).
			.animation(.easeOut(duration: 0.35), value: failed)
			// A sheet on its way out takes no touch on its controls (finish brief 5e, I3; G1's twin), where SwiftUI
			// still gives a leaving view the change; the flag's own check in `sell` holds either way. The surface behind
			// them still takes the tap, so it does not fall through to the page.
			.allowsHitTesting(!leaving)
		}
		// The sell went through: a success tap in the hand as the receipt comes up (owner, 2026-11-15;
		// round 2 spec stage 2). A sell the ledger refused leaves `closed` false and plays nothing.
		.sensoryFeedback(.success, trigger: closed, condition: { _, isClosed in isClosed })
	}

	/// One of the sheet's closes (M3): the host's `action` - which takes the sheet away - inside the slide down.
	/// The close begins here, so the host's flag is set first (`leaving`; finish brief 5e, I3; G1's twin).
	private func closing(_ action: @escaping () -> Void) -> () -> Void {
		return {
			leaving = true
			withAnimation(SheetMotion.exit) { action() }
		}
	}

	/// The scrim: the receipt's View portfolio (it rides out with the page) once the pick is sold, else the close.
	private func scrimClose() {
		if closed, let onViewPortfolio {
			onViewPortfolio()
		} else {
			closing(onClose)()
		}
	}

	/// A pull let go past the line (M4): what the scrim does - the receipt's View portfolio, or the close, sliding on
	/// from where the finger left the sheet, on the rest of the exit's curve.
	/// G4 b (lead, 2026-12-15; finish brief 5g - the twin of android's T5; review:android-5f's 5F-R2): on the receipt
	/// the pull runs the host's own closure for it when there is one (onPullViewPortfolio), which asks whether the pick
	/// page is still the top entry and nothing more. Run through the taps' closure it also waited for a playing pop
	/// (R1), and the receipt has no close of its own to fall back to - it rides out with its page: the finger had
	/// already moved the sheet (SheetSurfaceMotion hands a release past the line to this function and leaves the sheet
	/// where it was let go), so a refused pull left the receipt there, lower on the page and its scrim lighter - gone
	/// from sight when pulled to the bottom - over a page that had not moved, until the next touch. R1: gestures keep
	/// their own rules. The scrim's tap (scrimClose) and View portfolio's own keep both tests: refused, a tap has
	/// moved nothing.
	private func pullClose(_ fraction: CGFloat) {
		if closed, let edge = onPullViewPortfolio ?? onViewPortfolio {
			edge()
			return
		}
		// A close begins here too: the host's flag first (`leaving`; finish brief 5e, I3; G1's twin).
		leaving = true
		withAnimation(SheetMotion.exitTail(from: fraction)) { onClose() }
	}

	/// The failed sheet's stock row (1:6036) for this pick: its badge, company, price and day's move, as the sell
	/// rows show them. The sheet reads nothing else of a BuySpec.
	private var failedSpec: BuySpec {
		BuySpec(
			title: "Sell \(pick.symbol)?", badge: pick.badge, name: pick.company, priceLine: "\(pick.priceNow) today",
			change: pick.dayChange, cashBefore: "", cashAfter: "", shares: pick.shares, symbol: pick.symbol
		)
	}

	/// Confirm sell. Shared league (owner, 2026-11-16; design 11.2): a live account's sell fills on the server at
	/// the live price, by portion (All 1, Half 0.5, Custom's dollars as their share); a refusal shows the buy's failed
	/// sheet (owner, 2026-11-16; decision O5), whose line says when orders open for a closed market (O3). Every other
	/// account sells on the local ledger as before.
	private func sell(_ portion: Double) {
		// `leaving` (finish brief 5e, I3; G1's twin): nothing is sold from a sheet that has begun to close.
		guard !closed, !selling, !leaving else { return }
		guard League.shared.isLive else {
			if PaperPortfolio.shared.sell(pick.symbol, portion: portion) {
				soldPortion = portion
				// I-06: the whole sheet eases into the receipt's height.
				withAnimation(.easeOut(duration: 0.35)) { closed = true }
			}
			return
		}
		selling = true
		League.shared.sell(symbol: pick.symbol, portion: portion, orderId: orderId) { outcome in
			selling = false
			switch outcome {
			case .filled(let result):
				sold = result
				// The sell filled: whatever this sheet sends next is another order and takes a new id, so one sheet
				// can never replay this fill for a second order (finish brief 2, I15; android OrderIds.next). A
				// refusal keeps the id for Try again.
				orderId = UUID().uuidString
				soldPortion = portion
				withAnimation(.easeOut(duration: 0.35)) { closed = true }
			case .refused(let code):
				marketClosed = code == "market_closed"
				withAnimation(.easeOut(duration: 0.35)) { failed = true }
			}
		}
	}
}
