import SwiftUI
import UIKit

// The onboarding feel pass (owner picks P1 to P4, 2026-11-16: "all"; onboarding spec sections 4 and 5, the clickable
// prototype's timings): the step bar beside "STEP n OF 6", the STAK mark saying one reaction line per answer, and the
// small motions the onboarding screens share - pop, pop-in, rise, nod and the ring that draws closed. STAK's own
// brand only: its teal on the dark track and its mark; no face, no name, no sound. Every screen at rest is its frame:
// these motions end on it, or start only after the person acts. Mirrors android ui/onboarding/OnboardingFeel.kt.

/// The value the step bar last showed (P2), in memory only: the next step's bar fills from it. 1/6 once 01 Welcome
/// is up; nil when a quiz retake starts and when the flow resumes after a relaunch (P14), so that screen's bar shows
/// its own value without filling. Mirrors android OnboardingProgress.
enum OnboardingProgress {
	static var shown: CGFloat? = nil
}

/// The shared moves of the feel pass (P1; prototype helpers pop, nod). Each takes the caller's own state.
enum OnboardingFeel {
	/// pop: the logo or glyph inside a chosen tile or card - 1.00 -> 1.15 in 100 ms EaseOut, back to 1.00 in 160 ms
	/// EaseInOut. Only the logo moves; the tile never does. Callers skip it under Reduce Motion.
	static func pop(_ scale: Binding<CGFloat>) {
		withAnimation(.easeOut(duration: 0.10)) { scale.wrappedValue = 1.15 }
		DispatchQueue.main.asyncAfter(deadline: .now() + 0.10) {
			withAnimation(.easeInOut(duration: 0.16)) { scale.wrappedValue = 1 }
		}
	}

	/// nod: the STAK mark tips once - 0 -> -8 degrees in 80 ms EaseOut, back to 0 in 180 ms EaseInOut. Callers skip it
	/// under Reduce Motion.
	static func nod(_ tilt: Binding<Double>, delay: Double = 0) {
		DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
			withAnimation(.easeOut(duration: 0.08)) { tilt.wrappedValue = -8 }
			DispatchQueue.main.asyncAfter(deadline: .now() + 0.08) {
				withAnimation(.easeInOut(duration: 0.18)) { tilt.wrappedValue = 0 }
			}
		}
	}
}

/// The thin bar beside "STEP n OF 6" (P2): 5u tall, radius 2.5u, track #2A3346, fill #69B3CA, drawn left to right,
/// placed 12u from the back circle and 12u from the label (the caller's padding). It fills from the value the
/// previous step showed: forward waits 250 ms (so it does not race the 300 ms push) and fills over 450 ms
/// FastOutSlowIn, then, when asked, glows once (#69B3CA -> #A6E4F7 in 150 ms EaseOut, back in 450 ms EaseInOut);
/// Back shrinks it over 300 ms EaseOut; Reduce Motion draws it at its value. Hidden from VoiceOver: the label already
/// reads the step. Mirrors android StepProgressBar.
struct StepProgressBar: View {
	/// This step's share of the quiz, 0...1 (Brand picks 2/6 ... Taste reveal 6/6).
	let value: CGFloat
	/// The reveal's 6/6 glows once when its fill lands: the quiz is done. Declared last - memberwise order.
	var glowOnFill: Bool = false

	/// What the bar draws; nil until it appears (then it starts from the previous step's value).
	@State private var displayed: CGFloat? = nil
	@State private var glowing = false
	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		// Before it appears the bar reads the previous step's value, so its first frame is where the fill starts.
		let fraction: CGFloat = min(1, max(0, displayed ?? (OnboardingProgress.shown ?? value)))
		GeometryReader { proxy in
			ZStack(alignment: .leading) {
				RoundedRectangle(cornerRadius: 2.5 * u).fill(Auth.dividerLine)
				RoundedRectangle(cornerRadius: 2.5 * u)
					.fill(glowing ? Color(argb: 0xFFA6E4F7) : Auth.linkTeal)
					.frame(width: proxy.size.width * fraction)
			}
		}
		.frame(height: 5 * u)
		.accessibilityHidden(true)
		.onAppear { start() }
	}

	private func start() {
		guard displayed == nil else { return }
		let from: CGFloat = OnboardingProgress.shown ?? value
		displayed = from
		OnboardingProgress.shown = value
		guard !reduceMotion, abs(from - value) > 0.0001 else {
			displayed = value
			return
		}
		if value < from {
			// Back: shrink at once, no glow.
			withAnimation(.easeOut(duration: 0.3)) { displayed = value }
			return
		}
		withAnimation(.timingCurve(0.4, 0, 0.2, 1, duration: 0.45).delay(0.25)) { displayed = value }
		guard glowOnFill else { return }
		DispatchQueue.main.asyncAfter(deadline: .now() + 0.7) {
			withAnimation(.easeOut(duration: 0.15)) { glowing = true }
			DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
				withAnimation(.easeInOut(duration: 0.45)) { glowing = false }
			}
		}
	}
}

/// The STAK mark in its circle - the guide voice's 32u circle (mark 18u; the Quick check result's 24u one left with
/// that page, C1 2026-11-21): #181F30 fill, a 1u #69B3CA 40% inside border, the white mark centred. Decorative for
/// VoiceOver. Sizes are Figma units. Mirrors android GuideMark.
struct GuideMark: View {
	let size: CGFloat
	let mark: CGFloat

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		ZStack {
			Circle().fill(Auth.inputBg)
			Circle().strokeBorder(Color(argb: 0x6669B3CA), lineWidth: 1 * u)
			Image("StakLogoMark")
				.resizable()
				.frame(width: mark * u, height: mark * u)
		}
		.frame(width: size * u, height: size * u)
		.accessibilityHidden(true)
	}
}

/// The STAK mark saying one reaction line (P3 + P4, owner picks 2026-11-16): the 32u mark circle, 8u, then a #181F30
/// bubble (12u corners, the bottom-leading one 4u; 10u x 12u padding; at most 280u wide) holding Geist 12 on 16 in
/// white, two lines at most; the two bottom-aligned, left-aligned with the content or centred. A voice, not a
/// character: no face, no eyes, no name, no idle motion, and nothing at rest - an empty line draws nothing, so the
/// screen at rest is its frame. Its slot keeps 16u under the caller's gap while empty, as the prototype's .react-slot
/// and android's GuideVoice do, so what sits under it rests where they draw it. Motion (the prototype's
/// Reaction.voice): the first line pops the mark in 120 ms later and lifts the bubble 180 ms later; a new line nods
/// the mark, crossfades the text and resizes the bubble; a cleared line fades the voice out over 120 ms. Reduce
/// Motion: fades only, no nod, no resize. VoiceOver hears each new line (an announcement, as SaveUndo posts its
/// pill). In a scroll view the screen passes its proxy,
/// and a line below the fold is scrolled into view 150 ms later (250 ms EaseOut, 14u to spare). Mirrors android
/// GuideVoice.
struct GuideVoice: View {
	let text: String
	/// The practice centres the voice in the hint's slot. Declared after `text` with a default - memberwise order.
	var centered: Bool = false
	/// The room above the voice's slot (Figma units): 16 under the Brand picks / Goal / Risk grids, 10 under the plan's
	/// rows - there at rest too, as the prototype's flex gap and android's spacedBy are (review fix, 2026-11-16: carried
	/// only while the voice showed, it left the plan's YOUR STREAK and PRACTICE MONEY 26u above android and the
	/// prototype at rest). Declared after `centered` - memberwise order.
	var gap: CGFloat = 0
	/// The screen's ScrollViewReader proxy when the voice sits in a scroll view. Declared last - memberwise order.
	var scroll: ScrollViewProxy? = nil

	/// The line on screen - the last one said while the voice fades out.
	@State private var line = ""
	@State private var up = false
	/// The first appearance took the screen's line at once (a return to an answered screen: no motion).
	@State private var seeded = false
	/// The next voice to appear pops in (an answer on this visit), rather than standing at rest.
	@State private var popsIn = false
	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	/// The scroll target hanging 14u under the voice (one voice per screen).
	static let scrollAnchor = "stak.guideVoice.anchor"

	var body: some View {
		let u = figmaUnit
		let shownLine: String = seeded ? line : text
		let isUp: Bool = seeded ? up : !text.isEmpty
		ZStack(alignment: centered ? .top : .topLeading) {
			if isUp {
				GuideVoiceRow(line: shownLine, centered: centered, popsIn: popsIn)
					.transition(.asymmetric(insertion: .identity, removal: .opacity))
			}
		}
		// The slot: 16u at least while empty (the prototype's .react-slot min-height, android's heightIn(min = 16u)),
		// with the caller's gap above it at rest and while it speaks.
		.frame(maxWidth: .infinity, minHeight: 16 * u, alignment: centered ? .top : .topLeading)
		.padding(.top, gap * u)
		.onAppear {
			guard !seeded else { return }
			line = text
			up = !text.isEmpty
			seeded = true
		}
		.onChange(of: text) { _, next in say(next) }
	}

	private func say(_ next: String) {
		if next.isEmpty {
			// Cleared: the whole voice fades out over 120 ms, then leaves.
			guard up else { return }
			withAnimation(.linear(duration: 0.12)) { up = false }
			return
		}
		UIAccessibility.post(notification: .announcement, argument: next)
		if !up {
			popsIn = true
			up = true
		}
		line = next
		guard let scroll else { return }
		let move: Animation? = reduceMotion ? nil : .easeOut(duration: 0.25)
		DispatchQueue.main.asyncAfter(deadline: .now() + 0.15) {
			withAnimation(move) { scroll.scrollTo(GuideVoice.scrollAnchor, anchor: nil) }
		}
	}
}

/// The voice on screen: the mark and the bubble, bottom-aligned. `popsIn` stays as it was when the row appeared.
private struct GuideVoiceRow: View {
	let line: String
	let centered: Bool
	let popsIn: Bool

	@State private var markAlpha: Double = 0
	@State private var markScale: CGFloat = 0.6
	@State private var bubbleAlpha: Double = 0
	@State private var bubbleLift: CGFloat = 6
	@State private var tilt: Double = 0
	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		let rest = !popsIn
		let side: Alignment = centered ? .center : .leading
		HStack(alignment: .bottom, spacing: 8 * u) {
			GuideMark(size: 32, mark: 18)
				.rotationEffect(.degrees(tilt))
				.opacity(rest ? 1 : markAlpha)
				.scaleEffect(rest || reduceMotion ? 1 : markScale)
			GuideBubble(line: line)
				.opacity(rest ? 1 : bubbleAlpha)
				.offset(y: rest || reduceMotion ? 0 : bubbleLift * u)
		}
		// 32 + 8 + 280: the bubble is offered at most 280u and hugs its line inside it.
		.frame(maxWidth: 320 * u, alignment: side)
		.frame(maxWidth: .infinity, alignment: side)
		.overlay(alignment: .bottom) {
			// The scroll target: a strip hanging 14u under the voice, so the whole voice and 14u show.
			Color.clear
				.frame(height: 14 * u)
				.alignmentGuide(.bottom) { d in d[.top] }
				.id(GuideVoice.scrollAnchor)
				.allowsHitTesting(false)
				.accessibilityHidden(true)
		}
		.onAppear { enter() }
		.onChange(of: line) { _, _ in
			guard !reduceMotion else { return }
			OnboardingFeel.nod($tilt)
		}
	}

	/// The first line: the mark pops in 120 ms later (alpha 120 ms; scale 0.6 -> 1, spring response 0.28 / damping
	/// 0.6) and the bubble rises 180 ms later (6u, 220 ms EaseOut). Reduce Motion: alpha only (120 ms, then 150 ms).
	private func enter() {
		guard popsIn, markAlpha == 0 else { return }
		withAnimation(.linear(duration: 0.12).delay(0.12)) { markAlpha = 1 }
		if reduceMotion {
			withAnimation(.linear(duration: 0.15).delay(0.18)) { bubbleAlpha = 1 }
			return
		}
		withAnimation(.spring(response: 0.28, dampingFraction: 0.6).delay(0.12)) { markScale = 1 }
		withAnimation(.easeOut(duration: 0.22).delay(0.18)) {
			bubbleAlpha = 1
			bubbleLift = 0
		}
	}
}

/// The bubble: a hidden copy of the line sizes it, so a new line resizes it over 200 ms EaseOut while the visible
/// lines crossfade above it (the old one out over 120 ms, the new one in over 160 ms EaseOut after 120 ms), as the
/// prototype lays the outgoing line over the bubble. Reduce Motion: no resize, the new line fades in over 160 ms.
private struct GuideBubble: View {
	let line: String

	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		let resize: Animation? = reduceMotion ? nil : .easeOut(duration: 0.2)
		let fade: Animation = reduceMotion ? .linear(duration: 0.16) : .easeOut(duration: 0.16)
		let swap: AnyTransition = reduceMotion
			? .asymmetric(insertion: .opacity, removal: .identity)
			: .asymmetric(
				insertion: AnyTransition.opacity.animation(.easeOut(duration: 0.16).delay(0.12)),
				removal: AnyTransition.opacity.animation(.linear(duration: 0.12))
			)
		lineText(line, u)
			.hidden()
			.padding(.vertical, 10 * u)
			.padding(.horizontal, 12 * u)
			.background(
				Auth.inputBg,
				in: UnevenRoundedRectangle(topLeadingRadius: 12 * u, bottomLeadingRadius: 4 * u, bottomTrailingRadius: 12 * u, topTrailingRadius: 12 * u)
			)
			.animation(resize, value: line)
			.overlay(alignment: .topLeading) {
				ZStack(alignment: .topLeading) {
					lineText(line, u)
						.id(line)
						.transition(swap)
				}
				.animation(fade, value: line)
				.padding(.vertical, 10 * u)
				.padding(.horizontal, 12 * u)
			}
	}

	/// Geist 12 on 16, white, two lines at most, hugging its width.
	private func lineText(_ s: String, _ u: CGFloat) -> some View {
		Text(s)
			.font(StakFont.geist(12 * u))
			.stakLineHeight(16 * u, size: 12 * u, face: .geist)
			.foregroundStyle(StakColors.textPrimary)
			.lineLimit(2)
			.fixedSize(horizontal: false, vertical: true)
	}
}

/// pop-in (P1): a mark or check that appears - alpha 0 -> 1 over 120 ms plus scale 0.6 -> 1 (spring response 0.28 /
/// damping 0.6), after `delay`; Reduce Motion: alpha only. `animate` false shows it at once (a return to a settled
/// screen). Mirrors android popIn.
struct PopIn<Content: View>: View {
	var animate: Bool = true
	var delay: Double = 0
	@ViewBuilder let content: () -> Content

	@State private var faded = false
	@State private var grown = false
	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion

	var body: some View {
		let still = !animate
		content()
			.opacity(still || faded ? 1 : 0)
			.scaleEffect(still || grown || reduceMotion ? 1 : 0.6)
			.onAppear {
				guard !faded else { return }
				// Shown at rest stays shown: a later `animate` flip on this same view (Profile setup's initialPops turning
				// true over a seeded initial) must not hide it, as android's rememberPopIn keeps a first composition at rest
				// (review fix, 2026-11-16).
				guard animate else {
					faded = true
					grown = true
					return
				}
				withAnimation(.linear(duration: 0.12).delay(delay)) { faded = true }
				if reduceMotion {
					grown = true
				} else {
					withAnimation(.spring(response: 0.28, dampingFraction: 0.6).delay(delay)) { grown = true }
				}
			}
	}
}

/// rise (P1): a line or card that appears - alpha 0 -> 1 and `distance` u up to rest over `duration` EaseOut, after
/// `delay`; Reduce Motion: alpha only, 150 ms. `animate` false shows it at once. Distances are Figma units. Mirrors
/// android rise.
struct RiseIn<Content: View>: View {
	var animate: Bool = true
	var delay: Double = 0
	var distance: CGFloat = 6
	var duration: Double = 0.22
	@ViewBuilder let content: () -> Content

	@State private var risen = false
	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		let still = !animate
		content()
			.opacity(still || risen ? 1 : 0)
			.offset(y: still || risen || reduceMotion ? 0 : distance * u)
			.onAppear {
				guard !risen else { return }
				// Shown at rest stays shown if `animate` turns true later on this same view (as PopIn).
				guard animate else {
					risen = true
					return
				}
				let move: Animation = reduceMotion ? .linear(duration: 0.15).delay(delay) : .easeOut(duration: duration).delay(delay)
				withAnimation(move) { risen = true }
			}
	}
}

/// The ring that draws closed (Your plan's today dot and Discover's Daily goal done pill; the Day 1 pill's ring went
/// with that pill on 2026-11-21, and You're all set's with that page - Y1, owner 2026-11-22): an optional track circle
/// under an arc from 12 o'clock with round caps, inset by half
/// the stroke so the stroke's outer edge is the box the caller frames (the ProgressRing pattern). `lineWidth` is
/// already scaled. Mirrors android FillRing.
struct FillRing: View {
	let progress: CGFloat
	let lineWidth: CGFloat
	var track: Color? = nil
	var arc: Color = Auth.linkTeal

	var body: some View {
		ZStack {
			if let track {
				Circle().stroke(track, lineWidth: lineWidth)
			}
			Circle()
				.trim(from: 0, to: progress)
				.stroke(arc, style: StrokeStyle(lineWidth: lineWidth, lineCap: .round))
				.rotationEffect(.degrees(-90))
		}
		.padding(lineWidth / 2)
	}
}
