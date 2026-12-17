import SwiftUI

/// How the hand-built bottom sheets move (owner ruling 2026-11-21, "All of them" to the lead's options 14, "Sheets rise
/// from the bottom and slide down when closed, instead of appearing all at once.", and 9, "Drag a sheet down to close
/// it."; M3 and M4 of finish brief 5, the only values used). Every one of them - the practice-buy ticket (Discover,
/// Simulate, Stock detail), the sell sheet, Stock detail's Saved to My STAK and News's save success - rises from below by
/// its own height while its scrim fades in, on M1's critically damped spring (response 0.35 s, damping fraction 1.0),
/// and slides down over 250 ms easeIn while its scrim fades out - Keep exploring, Done and the News sheet's Back
/// included, as android's SheetHost plays them (parity, 2026-11-22). A sheet that rides out with its page (View in My
/// STAK, View portfolio, Back to Simulate) still leaves with the page. Its surface follows a pull of the handle or the
/// body 1:1 down and 0.3x up; let go past 30% of its height, or flicked down faster than 1200 pt/s, it closes the way its
/// own Close/Back does and slides on from where the finger left it, on the rest of the exit's curve; anything less
/// returns on the spring with the finger's speed toward rest, never past it. The scrim follows the sheet. Under Reduce
/// Motion the sheet fades where it would rise or fall (I-09); a pull still moves it. The ticket -> receipt morph keeps its
/// authored SMART_ANIMATE 350 (I-06). A host shows and hides a sheet with `transition` inside withAnimation(`enter`) and
/// withAnimation(`exit`); the sheet's parts read the transition's progress (sheetPresence). Mirrors android
/// ui/components/SheetMotion.kt (SheetMotionRules, SheetHost).
enum SheetMotion {
	/// M3's rise: M1's spring (FlowAnim.spring), for the sheet and its scrim alike.
	static var enter: Animation { FlowAnim.spring() }
	/// M3's fall: 250 ms.
	static let exitSeconds: Double = 0.25
	/// M3's fall: easeIn over 250 ms, written as its cubic (0.42, 0, 1, 1) so a pull's close can run the rest of it
	/// (exitTail).
	static let exit: Animation = .timingCurve(0.42, 0, 1, 1, duration: SheetMotion.exitSeconds)
	/// M4: a release past 30% of the sheet's height closes it...
	static let closeFraction: CGFloat = 0.3
	/// ...as does a flick down faster than 1200 pt/s.
	static let closeSpeed: CGFloat = 1200
	/// M4: a pull up past rest moves the sheet 0.3x the finger.
	static let upResistance: CGFloat = 0.3

	/// A sheet comes and goes with this: the progress between gone (0) and at rest (1), which the sheet's scrim and
	/// surface read. The animation is the host's transaction's: `enter` to show, `exit` to hide.
	static let transition: AnyTransition = .modifier(active: SheetPresenceEffect(presence: 0), identity: SheetPresenceEffect(presence: 1))

	/// Where the surface sits for a finger `pull` points from where it took the sheet (down positive): 1:1 down, 0.3x up.
	static func follow(_ pull: CGFloat) -> CGFloat {
		pull >= 0 ? pull : pull * SheetMotion.upResistance
	}

	/// The release closes the sheet: let go past 30% of its `height`, or moving down faster than 1200 pt/s (M4).
	static func closes(offset: CGFloat, speed: CGFloat, height: CGFloat) -> Bool {
		(height > 0 && offset > SheetMotion.closeFraction * height) || speed > SheetMotion.closeSpeed
	}

	/// How far down its own height a surface `offset` points down is: 0 at rest or above, 1 a whole height down.
	static func fraction(offset: CGFloat, height: CGFloat) -> CGFloat {
		height > 0 ? min(1, max(0, offset / height)) : 0
	}

	/// The fall from a sheet already `fraction` of its height down (a pull let go past the line): what is left of the
	/// 250 ms easeIn from the point where it has moved the sheet that far, on that same curve, so the sheet carries on
	/// instead of starting again from still - android's exitTail / exitMillisFrom. The curve's tail is itself a cubic: the
	/// exit's bezier split there (de Casteljau) and scaled back to run from (0, 0) to (1, 1).
	static func exitTail(from fraction: CGFloat) -> Animation {
		let f = Double(min(max(fraction, 0), 1))
		if f <= 0 { return SheetMotion.exit }
		if f >= 1 { return .linear(duration: 0.01) }
		// The bezier's parameter at which the sheet is f of its height down, by halving (y rises with it).
		var low = 0.0
		var high = 1.0
		for _ in 0..<40 {
			let mid = (low + high) / 2
			if exitY(mid) < f { low = mid } else { high = mid }
		}
		let s = (low + high) / 2
		// The exit's control points: (0, 0), (0.42, 0), (1, 1), (1, 1). Split at s, the tail runs from B(s) through
		// P123 and P23 (= (1, 1), as P2 = P3) to (1, 1).
		let p12x = 0.42 + (1 - 0.42) * s
		let p12y = s
		let p123x = p12x + (1 - p12x) * s
		let p123y = p12y + (1 - p12y) * s
		let startX = exitX(s)
		let startY = exitY(s)
		let c0x = (p123x - startX) / max(1e-9, 1 - startX)
		let c0y = (p123y - startY) / max(1e-9, 1 - startY)
		let seconds: Double = max(0.01, (1 - startX) * SheetMotion.exitSeconds)
		return .timingCurve(min(1, max(0, c0x)), min(1, max(0, c0y)), 1, 1, duration: seconds)
	}

	/// The exit bezier's time (x) at parameter s: control points x 0.42 and 1.
	private static func exitX(_ s: Double) -> Double {
		let first: Double = 3 * (1 - s) * (1 - s) * s
		let second: Double = 3 * (1 - s) * s * s
		let third: Double = s * s * s
		return first * 0.42 + second + third
	}

	/// The exit bezier's progress (y) at parameter s: control points y 0 and 1.
	private static func exitY(_ s: Double) -> Double {
		let second: Double = 3 * (1 - s) * s * s
		let third: Double = s * s * s
		return second + third
	}

	/// Runs `body` with no animation, inside a sheet's close: what the close also changes (a store, the page's own
	/// controls, Stock detail's Analyst fold) changes as it did, at once.
	static func still(_ body: () -> Void) {
		var transaction = Transaction()
		transaction.disablesAnimations = true
		withTransaction(transaction, body)
	}
}

/// The critically damped return of M4 and M6: M1's spring (FlowAnim.spring - response 0.35 s, damping fraction 1.0, so
/// stiffness (2 pi / 0.35)^2 = 322.27), which never passes rest; a release keeps the finger's speed toward rest only,
/// at most the spring's own rate (owner, 2026-09-05: no overshoot, no scale on the cards). Mirrors android StakSpring
/// (ui/components/SheetMotion.kt).
enum StakSpring {
	/// The M1 spring's stiffness (response 0.35 s).
	static let stiffness: Double = 322.27
	/// Its natural frequency, rad/s.
	static let omega: Double = StakSpring.stiffness.squareRoot()

	/// The release speed a return to rest keeps, from `offset` (points from rest) at `velocity` (points per second):
	/// speed toward rest carries on, at most omega x |offset| - the most a critically damped spring takes without passing
	/// rest; speed away from rest is dropped. Android's returnVelocity, to the letter.
	static func returnVelocity(offset: CGFloat, velocity: CGFloat) -> CGFloat {
		if offset == 0 || velocity == 0 { return 0 }
		let towardRest: Bool = (offset > 0) != (velocity > 0)
		if !towardRest { return 0 }
		let cap: CGFloat = CGFloat(omega) * abs(offset)
		return min(max(velocity, -cap), cap)
	}

	/// The return to rest on M1's spring with that speed - as SwiftUI's spring takes it, a share of the distance to go
	/// per second.
	static func settle(offset: CGFloat, velocity: CGFloat) -> Animation {
		let kept: CGFloat = abs(returnVelocity(offset: offset, velocity: velocity))
		let share: Double = offset == 0 ? 0 : Double(kept / abs(offset))
		return FlowAnim.spring(initialVelocity: share)
	}
}

/// A sheet's progress while SheetMotion.transition plays: 1 at rest, 0 gone; 1 anywhere else.
private struct SheetPresenceKey: EnvironmentKey {
	static let defaultValue: CGFloat = 1
}

extension EnvironmentValues {
	/// How far a sheet has come in (SheetMotion.transition): its scrim and its surface read it.
	var sheetPresence: CGFloat {
		get { self[SheetPresenceKey.self] }
		set { self[SheetPresenceKey.self] = newValue }
	}
}

/// SheetMotion.transition's two ends; SwiftUI animates the presence between them and the sheet's parts follow it.
private struct SheetPresenceEffect: ViewModifier, Animatable {
	var presence: CGFloat

	var animatableData: CGFloat {
		get { presence }
		set { presence = newValue }
	}

	func body(content: Content) -> some View {
		content.environment(\.sheetPresence, presence)
	}
}

/// A sheet's pull (M4): how far the finger has moved its surface from rest - points, down positive, the upward part
/// already resisted - and the surface's own height, which the 30% line and the scrim read. The sheet keeps it in @State.
struct SheetPull: Equatable {
	var offset: CGFloat = 0
	var height: CGFloat = 0

	/// How far down its own height the surface is pulled: 0 at rest or above, 1 a whole height down.
	var fraction: CGFloat { SheetMotion.fraction(offset: offset, height: height) }
}

extension View {
	/// The scrim follows its sheet (M3, M4): clear while the sheet is below the screen, its authored alpha at rest,
	/// lighter as a pull takes the sheet down. Mirrors android Modifier.sheetScrim.
	func sheetScrim(_ pull: SheetPull) -> some View {
		modifier(SheetScrimMotion(pull: pull))
	}

	/// The sheet surface's motion (M3, M4): the rise and fall by its own height, the pull on its handle and body (which
	/// sends a pull past the line to `onPullClose` with how far down it was let go), the return to rest, and - while a
	/// resisted upward pull lifts it - its own `fill` carried down to the screen's edge, so no gap opens beneath it. Goes
	/// after the surface's background and safe-area bleed. Taps inside the sheet still reach its controls. Mirrors android
	/// Modifier.sheetSurface.
	func sheetSurface(_ pull: Binding<SheetPull>, fill: Color, onPullClose: @escaping (CGFloat) -> Void) -> some View {
		modifier(SheetSurfaceMotion(pull: pull, fill: fill, onPullClose: onPullClose))
	}
}

/// The scrim's part (sheetScrim).
private struct SheetScrimMotion: ViewModifier {
	let pull: SheetPull

	/// The transition's progress. Private wrapped state - not a memberwise argument.
	@Environment(\.sheetPresence) private var presence

	func body(content: Content) -> some View {
		content.opacity(Double(presence * (1 - pull.fraction)))
	}
}

/// The surface's part (sheetSurface).
private struct SheetSurfaceMotion: ViewModifier {
	@Binding var pull: SheetPull
	let fill: Color
	let onPullClose: (CGFloat) -> Void

	/// The transition's progress. Private wrapped state - not a memberwise argument.
	@Environment(\.sheetPresence) private var presence
	/// Reduce Motion: the sheet fades in place instead of rising and falling (I-09). Private wrapped state - not a
	/// memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	/// A finger holds the pull (M4; review of round 5, 2026-11-22). SwiftUI resets it when the drag ends AND when the
	/// system cancels it - a second finger landing, Control Center, the home-indicator swipe, an interruption - and a
	/// cancelled drag never reaches onEnded, so this is the only word of a cancel (pullLetGo). Private wrapped state -
	/// not a memberwise argument.
	@GestureState private var held = false
	/// The current pull was let go through onEnded (release ran); false from its first move until then. Private wrapped
	/// state - not a memberwise argument.
	@State private var released = true

	/// How far a resisted upward pull has lifted the surface off the screen's bottom edge.
	private var lift: CGFloat { max(0, -pull.offset) }

	func body(content: Content) -> some View {
		content
			// The surface's own fill under a lifted sheet, down to the screen's edge (android's drawBehind).
			.background(alignment: .bottom) {
				fill
					.frame(height: lift)
					.offset(y: lift)
			}
			// The height the 30% line is measured against; it follows the receipt morph and the keyboard.
			.background {
				GeometryReader { proxy in
					Color.clear
						.onAppear { pull.height = proxy.size.height }
						.onChange(of: proxy.size.height) { _, height in pull.height = height }
				}
			}
			// The pull: before the sheet's controls, so a pull that starts on a button moves the sheet and the button lets
			// go; a tap still reaches it. Measured on the screen, so the moving sheet never moves the measurement.
			.highPriorityGesture(
				DragGesture(minimumDistance: 10, coordinateSpace: CoordinateSpace.global)
					.updating($held) { _, on, _ in on = true }
					.onChanged { value in
						if released { released = false }
						pull.offset = SheetMotion.follow(value.translation.height)
					}
					.onEnded { value in
						released = true
						release(speed: value.velocity.height)
					}
			)
			// A pull the system cancels returns to rest (M4; android's onDragCancel settles the sheet the same way): it
			// used to stay where the finger had it, its scrim lighter, until the next pull or a close.
			.onChange(of: held) { _, on in
				if !on { pullLetGo() }
			}
			// Reduce Motion's fade takes the surface as one layer (I-05).
			.compositingGroup()
			.opacity(reduceMotion ? Double(presence) : 1)
			// By its own height: from one sheet height down (gone) to the pull's place (at rest). Under Reduce Motion the
			// sheet stays where the pull put it.
			.visualEffect { [shown = presence, pulled = pull.offset, slides = !reduceMotion] effect, proxy in
				effect.offset(CGSize(width: 0, height: slides ? proxy.size.height * (1 - shown) + pulled * shown : pulled))
			}
	}

	/// The finger lifts: past the line the sheet's own close runs, from where the sheet is; short of it the sheet returns
	/// on M1's spring with the finger's speed toward rest (0.3x of it above rest, as the surface moved).
	private func release(speed: CGFloat) {
		if SheetMotion.closes(offset: pull.offset, speed: speed, height: pull.height) {
			onPullClose(pull.fraction)
			return
		}
		let surfaceSpeed: CGFloat = pull.offset >= 0 ? speed : speed * SheetMotion.upResistance
		withAnimation(StakSpring.settle(offset: pull.offset, velocity: surfaceSpeed)) {
			pull.offset = 0
		}
	}

	/// The pull's touch has gone (`held` fell back). Let go, onEnded has run `release` by now; cancelled by the system,
	/// nothing has, and the sheet returns to rest on M1's spring from where it stands, with no speed - as android's
	/// onDragCancel settles it (ui/components/SheetMotion.kt). Looked at one main-queue turn later, so a release that
	/// SwiftUI reports just after resetting `held` is never taken for a cancel.
	private func pullLetGo() {
		DispatchQueue.main.async {
			guard !released else { return }
			released = true
			guard pull.offset != 0 else { return }
			withAnimation(StakSpring.settle(offset: pull.offset, velocity: 0)) {
				pull.offset = 0
			}
		}
	}
}
