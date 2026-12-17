import SwiftUI

/// Onboarding · 07 Taste reveal — Figma node 1554:9051 (CHINEDU file, "STEP 6 OF 6").
///
/// The quiz result: teal eyebrow, "Here's what you're into." headline,
/// the #181f30 taste card with four strength bars that fill in on arrival
/// and come to rest at their exact Figma widths (owner, 2026-11-16: "this
/// should be animated"; supersedes the 2026-09-04 no-entry-animation note),
/// the Risk style chip ("Growth-Oriented" ›) and the "Let's go!" / Back CTAs.
struct TasteRevealView: View {
	let onBack: () -> Void
	let onLetsGo: () -> Void
	/// False when Back from 08 Permissions brings the reveal back (RootFlowView re-creates the page; Your plan, the
	/// page above it until C2 of 2026-11-21, left the onboarding): the bars are full, the words shown and the row in
	/// place at once - no replay, no tick (onboarding plan 3.8). The retake keeps the default. Declared last -
	/// memberwise order.
	var entrance: Bool = true
	@ObservedObject private var profile = UserProfile.shared
	// Product audit (2026-09-05): the Risk style row opens a picker sheet.
	@State private var showRisk = false
	// Owner, 2026-11-16 ("this should be animated. i dont like how it is static"): the bars fill in one after
	// another, each strength word fades in as its bar lands, and a light tick marks the end; at rest the card is
	// the frame exactly. Reduce Motion shows the filled card at once. Mirrors android TasteRevealScreen
	// (REVEAL_START_MS 250, REVEAL_STAGGER_MS 120, REVEAL_FILL_MS 700, FastOutSlowIn).
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	@State private var revealed = false
	@State private var settled = false

	private static let revealStart = 0.25
	private static let revealStagger = 0.12
	private static let revealFill = 0.7

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit
	/// The account lock's gate is up over the tab shell (RootFlowView's lockGateUp; H1 of finish brief 5h - lead's ruling
	/// U1 a, 2026-12-15). Only a retake's reveal, inside the shell, can see it turn true: in the onboarding no gate is
	/// ever raised and the value is its default, false. Private wrapped state - not a memberwise argument.
	@Environment(\.lockGateUp) private var lockGateUp

	var body: some View {
		let u = figmaUnit
		// Settled from the start: Reduce Motion, or a return from 08 Permissions (P1, owner pick 2026-11-16; C2).
		let still: Bool = reduceMotion || !entrance
		Artboard {
			// P2 (owner pick, 2026-11-16): the step bar completes, 5/6 -> 6/6 with the first taste bar (250 ms in), and
			// glows once when it lands - the quiz is done.
			HStack(spacing: 0) {
				AuthBackCircle(action: onBack)
				StepProgressBar(value: 1, glowOnFill: true)
					.padding(.horizontal, 12 * u)
				StepLabel(text: "STEP 6 OF 6")
			}
			.padding(.horizontal, 20 * u)
			.padding(.top, 10 * u)
			.padding(.bottom, 4 * u)

			ScrollView {
				VStack(alignment: .leading, spacing: 16 * u) {
					Text("YOUR STARTING STAK TASTE")
						.font(StakFont.geist(10 * u, .medium))
						.tracking(0.9 * u)
						.foregroundStyle(Auth.linkTeal)
					VStack(alignment: .leading, spacing: 12 * u) {
						Text("Here’s what you’re into.")
							.font(StakFont.sora(26 * u, .semiBold))
							.stakLineHeight(33 * u, size: 26 * u, face: .sora)
							.foregroundStyle(StakColors.textPrimary)
						Text("Built from your picks. It gets smarter with every swipe.")
							.font(StakFont.geist(12 * u))
							.foregroundStyle(Auth.subtitleGray)
					}

					// Taste card — four strength bars.
					VStack(spacing: 14 * u) {
						// Product audit (2026-09-05): the bars come from the user's picks and answers.
						ForEach(Array(TasteModel.bars(profile.brandPicks, goal: profile.goal, risk: profile.risk).enumerated()), id: \.element.id) { i, bar in
							let start = Self.revealStart + Self.revealStagger * Double(i)
							let shown = revealed || still
							VStack(spacing: 6 * u) {
								HStack {
									Text(bar.label)
										.font(StakFont.geist(12 * u))
										.frame(height: 16 * u)
										.foregroundStyle(StakColors.textPrimary)
									Spacer()
									// The word fades in linearly over 220 ms, ending as its bar lands - the prototype's
									// curve (onboarding plan 3.8: was .easeIn here, FastOutSlowIn on android).
									Text(bar.strength)
										.font(StakFont.geist(10 * u, .medium))
										.frame(height: 16 * u)
										.foregroundStyle(bar.strengthColor)
										.opacity(shown ? 1 : 0)
										.animation(reduceMotion ? nil : .linear(duration: 0.22).delay(start + Self.revealFill - 0.22), value: revealed)
								}
								GeometryReader { proxy in
									ZStack(alignment: .leading) {
										RoundedRectangle(cornerRadius: 2.5 * u).fill(Auth.dividerLine)
										RoundedRectangle(cornerRadius: 2.5 * u)
											.fill(Auth.linkTeal)
											.frame(width: proxy.size.width * (shown ? bar.fraction : 0))
											.animation(reduceMotion ? nil : .timingCurve(0.4, 0, 0.2, 1, duration: Self.revealFill).delay(start), value: revealed)
											// A Risk style change after the reveal moves the bar without the entrance's delay.
											.animation(reduceMotion ? nil : .easeOut(duration: 0.4), value: bar.fraction)
									}
								}
								.frame(height: 5 * u)
							}
						}
					}
					.padding(16 * u)
					.background(Auth.inputBg, in: RoundedRectangle(cornerRadius: 16 * u))

					// Risk style chip.
					HStack(spacing: 10 * u) {
						VStack(alignment: .leading, spacing: 2 * u) {
							Text("Risk style")
								.font(StakFont.geist(11 * u))
								.foregroundStyle(StakColors.muted)
							Text(profile.riskStyle)
								.font(StakFont.geist(14 * u, .medium))
								.foregroundStyle(StakColors.textPrimary)
						}
						.frame(maxWidth: .infinity, alignment: .leading)
						Text("›")
							.font(StakFont.geist(15 * u, .medium))
							.foregroundStyle(Auth.linkTeal)
					}
					.padding(.leading, 16 * u)
					.padding(.trailing, 14 * u)
					.padding(.vertical, 13 * u)
					.background(Auth.inputBg, in: RoundedRectangle(cornerRadius: 14 * u))
					// P1 (owner pick, 2026-11-16; the prototype): the row rises in as the last bar starts (610 ms; 6u,
					// 220 ms EaseOut) - only with the entrance.
					.opacity(revealed || still ? 1 : 0)
					.offset(y: revealed || still ? 0 : 6 * u)
					.animation(still ? nil : .easeOut(duration: 0.22).delay(0.61), value: revealed)
					.contentShape(Rectangle())
					.onTapGesture { showRisk = true }
					// The system sheet gets the window's unit explicitly (owner pick C, 2026-11-16).
					// Platform difference (system-owned, 2026-11-16): full width on an iPhone, a form sheet on an iPad;
					// android caps its Material sheet at the column's 390u (ui/onboarding/TasteRevealScreen.kt).
					.sheet(isPresented: $showRisk) { RiskStyleSheet(onDismiss: { showRisk = false }).environment(\.figmaUnit, figmaUnit) }
					// H1 (lead's ruling U1 a, 2026-12-15; finish brief 5h - the review of step 5g's finding 5G-R1; older
					// than round 5): the sheet CLOSES when the account lock's gate rises. The system draws a sheet above
					// the app's whole view tree, the gate included: left open as the app left, it stood over the lock on
					// the return, showing the account's risk style, and a row's tap wrote and saved a new one with no
					// unlock. Closed inside a transaction with animations disabled, so no slide is left to play over the
					// gate. The closure's new value is read, not the stored property. After the unlock the sheet stays
					// closed (U1 d): the row opens it again. Never in the onboarding's own 07, where the value stays
					// false; and with no sheet open the write changes nothing. Android: its picker is gone while LOCK is
					// up and comes back after the unlock - its flag is saved state (ui/onboarding/TasteRevealScreen.kt;
					// A-H2 of the same brief) - and the difference is accepted (U1 d).
					.onChange(of: lockGateUp) { _, up in
						guard up else { return }
						var atOnce = Transaction()
						atOnce.disablesAnimations = true
						withTransaction(atOnce) { showRisk = false }
					}

					Text("Your deck adjusts as you swipe.")
						.font(StakFont.geist(11 * u))
						.foregroundStyle(Auth.faintText)
						.frame(maxWidth: .infinity)
						// P1: and this line 40 ms after it (650 ms), the same rise.
						.opacity(revealed || still ? 1 : 0)
						.offset(y: revealed || still ? 0 : 6 * u)
						.animation(still ? nil : .easeOut(duration: 0.22).delay(0.65), value: revealed)
				}
				.frame(maxWidth: .infinity, alignment: .leading)
				.padding(.horizontal, 24 * u)
				.padding(.top, 14 * u)
			}

			VStack(spacing: 10 * u) {
				// Copy fix: 1:746 authors "Lets go!" -> "Let's go!" (exact-design audit 2026-09-04).
				AuthCta(text: "Let's go!", action: onLetsGo)
				AuthSecondaryButton(text: "Back", action: onBack)
			}
			.padding(.top, 8 * u)
			.padding(.bottom, 26 * u)
		}
		.background(StakColors.bg.ignoresSafeArea())
		// The entrance (owner, 2026-11-16): starts on the first appearance; the light tick lands with the last bar.
		.onAppear {
			guard !revealed else { return }
			revealed = true
			if reduceMotion { settled = true }
		}
		.task {
			// A return from 08 Permissions (entrance false) shows the card settled: no wait, no tick.
			guard !reduceMotion, !settled, entrance else { return }
			let bars = TasteModel.bars(profile.brandPicks, goal: profile.goal, risk: profile.risk).count
			let total = Self.revealStart + Self.revealStagger * Double(max(bars - 1, 0)) + Self.revealFill
			try? await Task.sleep(nanoseconds: UInt64(total * 1_000_000_000))
			settled = true
		}
		// Like Android: no tick when Reduce Motion skips the entrance (there is no landing to mark).
		.sensoryFeedback(.impact(weight: .light), trigger: settled) { _, done in done && !reduceMotion }
	}
}
