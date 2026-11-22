import SwiftUI

/// Onboarding · 06 Preparing deck — Figma node 1554:8998 (CHINEDU file).
///
/// The closing loader: the box-and-coins hero (same flattened render as
/// the intro), "Building your first deck..." in Sora SemiBold 22, and a
/// live spinner with "Reading your brand picks". Auto-advances into the
/// account flow once the deck is "ready".
///
/// P7 (owner pick, 2026-11-16): inside the same 1.8 s the caption steps "Reading your brand picks" (authored, so the
/// screen at rest is the frame) -> "Matching your goal" at 600 ms -> "Setting your risk style" at 1200 ms - the
/// taste model's three real inputs. Each step fades the old line out over 120 ms while the new one rises 4u and fades
/// in over 180 ms EaseOut; Reduce Motion swaps them at once. The line's slot is as wide as the authored line, so the
/// spinner never moves. No haptics. Mirrors android PreparingDeckScreen.kt.
struct PreparingDeckView: View {
	let onDone: () -> Void

	/// Which caption shows: 0 the authored line, then 1 and 2 (P7).
	@State private var captionStep = 0
	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion

	private static let captions: [String] = ["Reading your brand picks", "Matching your goal", "Setting your risk style"]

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
				// P7: a hidden copy of the authored line holds the slot's width; the live line sits over it.
				ZStack(alignment: .leading) {
					captionText(Self.captions[0], u)
						.hidden()
					captionText(Self.captions[captionStep], u)
						.id(captionStep)
						.transition(captionSwap(u))
				}
			}
			.offset(y: 650 * u)
		}
		.padding(.horizontal, 24 * u)
		.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
		.background(StakColors.bg.ignoresSafeArea())
		.task {
			// Prototype: "After delay 1800ms" → 07 Taste reveal (dissolve).
			try? await Task.sleep(for: .seconds(1.8))
			onDone()
		}
		// P7: the caption steps at 600 and 1200 ms, inside the same hold.
		.task {
			try? await Task.sleep(for: .seconds(0.6))
			if Task.isCancelled { return }
			DispatchQueue.main.async { stepCaption(1) }
			try? await Task.sleep(for: .seconds(0.6))
			if Task.isCancelled { return }
			DispatchQueue.main.async { stepCaption(2) }
		}
	}

	private func captionText(_ s: String, _ u: CGFloat) -> some View {
		Text(s)
			.font(StakFont.geist(12 * u))
			.stakLineHeight(15 * u, size: 12 * u, face: .geist)
			.foregroundStyle(Auth.faintText)
			.lineLimit(1)
	}

	/// The old line fades out over 120 ms; the new one rises 4u and fades in over 180 ms EaseOut. Reduce Motion: none.
	private func captionSwap(_ u: CGFloat) -> AnyTransition {
		if reduceMotion { return .identity }
		return .asymmetric(
			insertion: AnyTransition.opacity.combined(with: .offset(y: 4 * u)).animation(.easeOut(duration: 0.18)),
			removal: AnyTransition.opacity.animation(.linear(duration: 0.12))
		)
	}

	private func stepCaption(_ step: Int) {
		if reduceMotion {
			captionStep = step
		} else {
			withAnimation(.easeOut(duration: 0.18)) { captionStep = step }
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
