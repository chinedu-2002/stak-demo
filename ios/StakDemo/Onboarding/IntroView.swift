import SwiftUI

/// Onboarding · 01 Welcome — Figma node 1554:8475 (CHINEDU file).
///
/// Value-prop intro after the splash: headline + subcopy, the blue box
/// spilling glass brand coins (the whole Figma group flattened into one
/// bundled render, glows included), and the sharp gradient "Get started"
/// CTA with the "Takes about a minute" caption.
///
/// Owner picks of 2026-11-16 ("all"): P15 - the caption reads "Takes a couple of minutes" (the path now holds the
/// Quick check, the plan and the account). P13 - "Already have an account? Sign in" sits 14u under it (the auth kit's
/// switch row), and the hero gives up that room: it fits the height left (about 469u instead of 488u on the 844
/// frame, top still at 34.95u), as the prototype draws it. P1 - on the first arrival the hero lands (200 ms in it
/// fades in over 260 ms EaseOut while it springs up from 14u low and 97% scale, response 0.42 / damping 0.7), then
/// floats 3u on a 3.2 s sine while the page is up; a return (Back, a relaunch) skips the land, and Reduce Motion
/// keeps the authored pose. Both are layer moves: no layout changes. Mirrors android IntroScreen.kt.
struct IntroView: View {
	let onGetStarted: () -> Void
	/// P13: the switch row's "Sign in" (RootFlowView dissolves to Sign in). Declared last - memberwise order.
	var onSignIn: () -> Void = {}

	/// The land plays on this arrival: the onboarding draft has not seen it yet (P14 keeps it across a relaunch).
	@State private var landPending: Bool = !OnboardingDraft.shared.heroLanded
	@State private var heroShown = false
	@State private var heroSettled = false
	/// When the float started; nil = the hero is still.
	@State private var floatStart: Date? = nil
	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		let landing: Bool = landPending && !reduceMotion
		Artboard {
			VStack(alignment: .leading, spacing: 16 * u) {
				// Authored gap 12 (title box 68+62 -> subtitle 142). Sora 26 at line
				// height 31 is below the face's natural 32.76 and stakLineHeight cannot
				// shrink a line under natural, so the two-line title runs
				// 2 x 32.76 - 62 = 3.52 tall; the gap absorbs it (derived from the
				// recorded face metric - re-measure on a Mac; mirrors the Android
				// fix of 2026-09-05 where Compose's excess measured 1.8).
				VStack(alignment: .leading, spacing: 8.48 * u) {
					Text("Find stocks you actually understand.")
						.font(StakFont.sora(26 * u, .semiBold))
						.stakLineHeight(31 * u, size: 26 * u, face: .sora)
						.foregroundStyle(StakColors.textPrimary)
					// The authored two-line shape breaks after "simple," (1:179); the
					// break is explicit so a face-width drift can never pull "clear" up
					// (mirrors Android, 2026-09-05).
					Text("STAK turns brands you already know into simple,\nclear stock ideas, so you can invest with confidence.")
						.font(StakFont.geist(14 * u))
						.stakLineHeight(21 * u, size: 14 * u, face: .geist)
						.frame(width: 342 * u, alignment: .leading)
						.foregroundStyle(Auth.subtitleGray)
				}
				.frame(maxWidth: .infinity, alignment: .leading)

				// Hero — flattened Figma group (render bounds 342x488 at 1x),
				// scaled to the artboard unit so proportions hold on wide devices.
				// The hero art render sits at authored y235 (Hero frame y200 + 34.95;
				// the flattened group's first vector tops out at 235.5 in 1:179).
				// The title's natural-height excess is absorbed by the gap above, so
				// this is the authored pad (mirrors Android, 2026-09-05).
				// P13: at most 342x488, fitted to the height left above the taller CTA block (it was a fixed
				// 342x488, which would push the CTA off the artboard). The land and the float are layer moves.
				TimelineView(.animation(minimumInterval: nil, paused: floatStart == nil || reduceMotion)) { context in
					Image("IntroHeroBox")
						.resizable()
						.scaledToFit()
						.frame(maxWidth: 342 * u, maxHeight: 488 * u)
						.opacity(landing && !heroShown ? 0 : 1)
						.scaleEffect(landing && !heroSettled ? 0.97 : 1)
						.offset(y: landing && !heroSettled ? 14 * u : 0)
						.offset(y: floatOffset(at: context.date, u: u))
				}
				.padding(.top, 34.95 * u)
				.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
			}
			.padding(.horizontal, 24 * u)
			.padding(.top, 24 * u)

			VStack(spacing: 10 * u) {
				AuthCta(text: "Get started", action: onGetStarted)
				// P15 (owner pick, 2026-11-16): was "Takes about a minute".
				Text("Takes a couple of minutes")
					.font(StakFont.geist(11 * u))
					.foregroundStyle(Auth.faintText)
				// P13 (owner pick, 2026-11-16): 14u under the caption (the 10u gap plus 4u).
				AuthSwitchRow(prefix: "Already have an account?", link: "Sign in", action: onSignIn)
					.padding(.top, 4 * u)
			}
			.padding(.top, 8 * u)
			.padding(.bottom, 26 * u)
		}
		.background(StakColors.bg.ignoresSafeArea())
		.onAppear { arrive() }
	}

	/// Welcome is up: the step bar counts it as 1 of 6 (P2), and the hero lands (first arrival) or floats.
	private func arrive() {
		OnboardingProgress.shown = 1.0 / 6.0
		// Reduce Motion shows the authored pose at once, and that counts as the land - android's markHeroLanded and the
		// prototype record it either way - so motion turned back on later never plays it on a return (review, 2026-11-16).
		if reduceMotion { OnboardingDraft.shared.heroLanded = true }
		guard floatStart == nil, !reduceMotion else { return }
		guard landPending, !heroShown else {
			floatStart = Date()
			return
		}
		OnboardingDraft.shared.heroLanded = true
		withAnimation(.easeOut(duration: 0.26).delay(0.2)) { heroShown = true }
		withAnimation(.spring(response: 0.42, dampingFraction: 0.7).delay(0.2)) { heroSettled = true }
		// The float takes over once the land has settled: 200 ms plus the spring's ~580 ms (the prototype's timing).
		DispatchQueue.main.asyncAfter(deadline: .now() + 0.78) { floatStart = Date() }
	}

	/// The float: y = 3u x sin(2 pi t / 3.2 s) from its start, so it begins at the authored pose; 0 while still.
	private func floatOffset(at date: Date, u: CGFloat) -> CGFloat {
		guard let start = floatStart, !reduceMotion else { return 0 }
		let t = date.timeIntervalSince(start)
		return 3 * u * CGFloat(sin(2 * Double.pi * t / 3.2))
	}
}
