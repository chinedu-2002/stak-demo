import SwiftUI
import UIKit

/// You're all set (new screen, owner pick P11, 2026-11-16: "all"; the clickable prototype's BUILD.allset): a short,
/// calm finish after Profile setup's Proceed, shown once and only for an account created on this device - a 112u
/// ring (4u stroke, #2A3346 track, #69B3CA arc from 12 o'clock, round caps) around the 56u STAK mark, then "You're all
/// set, {Name}." and "Your first deck is ready.", centred in the column above a 40u pad. Motion: the mark lands at once
/// (alpha 200 ms EaseOut; scale 0.86 -> 1, spring response 0.32 / damping 0.55 - one soft overshoot), the ring draws
/// closed from 150 ms over 900 ms FastOutSlowIn, the title rises at 350 ms and the line at 450 ms (6u, 220 ms EaseOut),
/// and at 1050 ms the ring glows once (#69B3CA -> #A6E4F7 in 150 ms EaseOut, back in 450 ms EaseInOut) as success
/// plays; at 1900 ms it hands over to Home first run (RootFlowView dissolves). Reduce Motion: ring full, mark still,
/// text in place, success at once, a 1200 ms hold. VoiceOver hears the title and the line, and the hold becomes 4 s.
/// Never: confetti, coins, dollar signs, count-ups, gold or sound. Mirrors android ui/onboarding/AllSetScreen.kt.
struct AllSetView: View {
	/// The first word of the display name just typed (already capitalised).
	let name: String
	let onDone: () -> Void

	@State private var started = false
	/// onDone runs once, whichever comes first.
	@State private var finished = false
	@State private var markShown = false
	@State private var markSettled = false
	@State private var ringDrawn = false
	@State private var glowing = false
	@State private var feelSuccess = 0
	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		let still = reduceMotion
		let arc: Color = glowing ? Color(argb: 0xFFA6E4F7) : Auth.linkTeal
		Artboard {
			VStack(spacing: 0) {
				ZStack {
					FillRing(progress: still || ringDrawn ? 1 : 0, lineWidth: 4 * u, track: Auth.dividerLine, arc: arc)
					Image("StakLogoMark")
						.resizable()
						.frame(width: 56 * u, height: 56 * u)
						.opacity(still || markShown ? 1 : 0)
						.scaleEffect(still || markSettled ? 1 : 0.86)
						.accessibilityHidden(true)
				}
				.frame(width: 112 * u, height: 112 * u)
				Spacer().frame(height: 28 * u)
				RiseIn(animate: !still, delay: 0.35) {
					Text("You’re all set, \(name).")
						.font(StakFont.sora(24 * u, .semiBold))
						.stakLineHeight(31 * u, size: 24 * u, face: .sora)
						.multilineTextAlignment(.center)
						.foregroundStyle(StakColors.textPrimary)
				}
				Spacer().frame(height: 8 * u)
				RiseIn(animate: !still, delay: 0.45) {
					Text("Your first deck is ready.")
						.font(StakFont.geist(12 * u))
						.stakLineHeight(16 * u, size: 12 * u, face: .geist)
						.multilineTextAlignment(.center)
						.foregroundStyle(Auth.subtitleGray)
				}
			}
			.frame(maxWidth: .infinity, maxHeight: .infinity)
			.padding(.horizontal, 24 * u)
			.padding(.bottom, 40 * u)
		}
		.background(StakColors.bg.ignoresSafeArea())
		.sensoryFeedback(.success, trigger: feelSuccess)
		.onAppear { start() }
	}

	private func start() {
		guard !started else { return }
		started = true
		UIAccessibility.post(notification: .announcement, argument: "You’re all set, \(name). Your first deck is ready.")
		if reduceMotion {
			feelSuccess += 1
		} else {
			withAnimation(.easeOut(duration: 0.2)) { markShown = true }
			withAnimation(.spring(response: 0.32, dampingFraction: 0.55)) { markSettled = true }
			withAnimation(.timingCurve(0.4, 0, 0.2, 1, duration: 0.9).delay(0.15)) { ringDrawn = true }
			DispatchQueue.main.asyncAfter(deadline: .now() + 1.05) {
				withAnimation(.easeOut(duration: 0.15)) { glowing = true }
				feelSuccess += 1
				DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
					withAnimation(.easeInOut(duration: 0.45)) { glowing = false }
				}
			}
		}
		let hold: Double = UIAccessibility.isVoiceOverRunning ? 4 : (reduceMotion ? 1.2 : 1.9)
		DispatchQueue.main.asyncAfter(deadline: .now() + hold) { finish() }
	}

	private func finish() {
		guard !finished else { return }
		finished = true
		onDone()
	}
}
