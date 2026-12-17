import SwiftUI

/// The app's press feedback (product audit, 2026-09-05: every button was
/// `.plain`, so nothing acknowledged a touch). While pressed the whole target
/// draws at 70% - a quiet dim like Instagram's and Spotify's. Mirrors android
/// PressDim.
///
/// M5 (owner ruling 2026-11-21, "All of them" to the lead's option 6, "Every tap shows. Quick taps on scrolling pages
/// currently get no visible press"; finish brief 5): a release keeps the dim until 100 ms after the press, then it eases
/// back over 150 ms (PressDimTiming), so a tap quicker than that still shows - wherever SwiftUI reports the press at
/// all. The press itself is the house 0.08 s fade in, as before. Still a fade of the target's own pixels: no ripple,
/// no scale. (Not grouped into one layer as android's saveLayer is: a compositing group on every label would also
/// change how a dimmed-out control - Confirm at half strength - looks at rest.)
/// Recorded and NOT built - owed a look on the Mac first (review of round 5, 2026-11-22, IP-1): the dim starts only when
/// `isPressed` is seen to change (PressDimEffect's onChange), and for a Button inside a ScrollView a quick tap can be
/// handed over without `isPressed` ever turning true (Apple developer forums thread 774542, FB16508762) - then nothing
/// dims on the scrolling pages the owner named, where android's PressDim gets the press and its release as two
/// events. If the Mac shows that, the tap needs a pulse of its own, hooked to the button's ACTION (a
/// PrimitiveButtonStyle that wraps this one and counts its triggers) - not a tap gesture on the label, which as a
/// child's gesture can take the tap away from the Button itself.
struct PressDimStyle: ButtonStyle {
	func makeBody(configuration: Configuration) -> some View {
		configuration.label
			.modifier(PressDimEffect(pressed: configuration.isPressed))
	}
}

extension ButtonStyle where Self == PressDimStyle {
	static var pressDim: PressDimStyle { PressDimStyle() }
}

extension View {
	/// A whole-card tap that shows the house press (owner ruling 2026-11-21, "All of them" to the lead's option 6, "large
	/// cards on iPhone don't dim when pressed"; M5 / I-07 of finish brief 5): the card becomes a Button with .pressDim, so
	/// it dims while pressed and lets go when the page's scroll takes the touch, as android's PressDim on the same cards
	/// does. What follows it in the chain does not dim - put a card's own fill before or after it to match the layers
	/// android's clickable dims. Replaces `.onTapGesture`, which had no pressed state.
	func pressDimButton(action: @escaping () -> Void) -> some View {
		Button(action: action) { self }
			.buttonStyle(.pressDim)
	}
}

/// M5's timing (lead, finish brief 5). Mirrors android PressDimTiming (ui/theme/PressDim.kt).
enum PressDimTiming {
	/// The house dim: the target at 70% while pressed (2026-09-05).
	static let dim: Double = 0.7
	/// The dim comes in over 0.08 s ease-out, as it always has on iOS (android's is instant).
	static let pressSeconds: Double = 0.08
	/// A quick tap shows the dim for at least this long, from its press.
	static let quickTapSeconds: Double = 0.1
	/// Then it eases back to full over this long.
	static let releaseSeconds: Double = 0.15

	/// How long a release keeps the dim before it eases back: what is left of the 100 ms since the press (0 once it is
	/// up). Android's holdMillis.
	static func hold(pressedFor seconds: Double) -> Double {
		min(max(PressDimTiming.quickTapSeconds - seconds, 0), PressDimTiming.quickTapSeconds)
	}
}

/// The dim itself, for a Button's label (PressDimStyle) and for a target that is not a Button (the Discover deck's
/// front card): `pressed` while the finger is down on it; `cancelled` when the finger has moved off into a drag, which
/// clears the dim at once, as android's PressInteraction.Cancel does.
struct PressDimEffect: ViewModifier {
	let pressed: Bool
	/// The touch became a drag: the dim goes at once instead of easing back. Declared last - memberwise order.
	var cancelled: Bool = false

	/// The dim on show. Private wrapped state - not a memberwise argument.
	@State private var dimmed = false
	/// When the current press began. Private wrapped state - not a memberwise argument.
	@State private var pressedAt = Date.distantPast
	/// Each press's own number: a hold that ends after a newer press has begun leaves that press's dim alone. Private
	/// wrapped state - not a memberwise argument.
	@State private var pressGen = 0

	func body(content: Content) -> some View {
		content
			.opacity(dimmed ? PressDimTiming.dim : 1)
			.onChange(of: pressed) { _, now in
				if now { press() } else { release() }
			}
	}

	private func press() {
		pressGen += 1
		pressedAt = Date()
		withAnimation(.easeOut(duration: PressDimTiming.pressSeconds)) { dimmed = true }
	}

	private func release() {
		if cancelled {
			var still = Transaction()
			still.disablesAnimations = true
			withTransaction(still) { dimmed = false }
			return
		}
		let gen: Int = pressGen
		let wait: Double = PressDimTiming.hold(pressedFor: Date().timeIntervalSince(pressedAt))
		guard wait > 0 else {
			withAnimation(.easeOut(duration: PressDimTiming.releaseSeconds)) { dimmed = false }
			return
		}
		DispatchQueue.main.asyncAfter(deadline: .now() + wait) {
			guard gen == pressGen else { return }
			withAnimation(.easeOut(duration: PressDimTiming.releaseSeconds)) { dimmed = false }
		}
	}
}
