import SwiftUI

/// Onboarding · 06 Preparing deck — Figma node 1554:8998 (CHINEDU file).
///
/// The closing loader: the box-and-coins hero (same flattened render as
/// the intro), "Building your first deck..." in Sora SemiBold 22, and a
/// live spinner with "Reading your brand picks". Auto-advances into Home
/// (first run) once the deck is "ready".
///
/// Y1 (owner, 2026-11-22: "i saw another load section it was not in the figma design remove that and replace it with
/// the loading section that on figma design."; finish brief 5d): this is that loading section, back to exactly what
/// its frame authors - the one caption, "Reading your brand picks". P7's cycling captions (owner pick, 2026-11-16:
/// "Matching your goal", "Setting your risk style") are gone. It is now the timed loader between 09 Profile setup's
/// Proceed and Home ("then loading state to the home section"; RootFlowView); it sat between 05 Risk and 07 Taste
/// reveal before. No back control and no step counter, as authored. Mirrors android PreparingDeckScreen.kt.
struct PreparingDeckView: View {
	let onDone: () -> Void

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		// Authored rhythm (1:634, frame y minus the 44 status bar): the frame is
		// TOP-anchored — illustration ink top 245, headline box 648 h28, caption
		// row 694. The flattened hero render carries 66u of baked background
		// above its ink inside the 488u box, so the box tops out at 135.
		// Mirrors android (PreparingDeckScreen).
		ZStack(alignment: .top) {
			Image("IntroHeroBox")
				.resizable()
				.scaledToFit()
				.frame(width: 342 * u, height: 488 * u)
				.offset(y: 135 * u)
			Text("Building your first deck...")
				.font(StakFont.sora(22 * u, .semiBold))
				.stakLineHeight(28 * u, size: 22 * u, face: .sora)
				.multilineTextAlignment(.center)
				.foregroundStyle(StakColors.textPrimary)
				.frame(maxWidth: .infinity)
				.offset(y: 604 * u)
			HStack(spacing: 5 * u) {
				Spinner()
				Text("Reading your brand picks")
					.font(StakFont.geist(12 * u))
					.stakLineHeight(15 * u, size: 12 * u, face: .geist)
					.foregroundStyle(Auth.faintText)
			}
			.offset(y: 650 * u)
		}
		.padding(.horizontal, 24 * u)
		.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
		.background(StakColors.bg.ignoresSafeArea())
		.task {
			// Prototype: "After delay 1800ms", then a dissolve - into Home first run since Y1 (RootFlowView); the frame's
			// own edge leads to 07 Taste reveal.
			try? await Task.sleep(for: .seconds(1.8))
			onDone()
		}
	}
}

/// 14pt rotating three-quarter arc in the caption gray.
private struct Spinner: View {
	@State private var spinning = false
	/// Reduce Motion holds the arc still in its authored pose (owner, 2026-11-15; round 2 spec stage 2:
	/// every repeatForever stops when Reduce Motion is on). Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		Circle()
			.trim(from: 0, to: 0.75)
			.stroke(Auth.faintText, style: StrokeStyle(lineWidth: 2.94 * u, lineCap: .butt))
			.frame(width: 14 * u, height: 14 * u)
			// The authored ring (1:683) opens at the top-left quadrant: the arc
			// runs from 12 o'clock clockwise to 9 (exact-design audit 2026-09-04).
			.rotationEffect(.degrees(-90))
			.rotationEffect(.degrees(spinning ? 360 : 0))
			.animation(.linear(duration: 0.9).repeatForever(autoreverses: false), value: spinning)
			// The screen lives 1.8 s and is removed when the flow moves on, so it never spins unseen.
			.onAppear { spinning = !reduceMotion }
	}
}
