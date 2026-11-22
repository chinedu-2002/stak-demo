import SwiftUI
import UIKit

/// How the 390x844 phone design fits THIS window (owner pick C, 2026-11-16, "c"): u = min(window width / 390,
/// window height / 844); the app is drawn in a frame as tall as the window and centred on the app's navy - the whole
/// window when its width sets u (every iPhone 375-440 pt wide that is taller than 844u: today's layout exactly), else
/// one 390u phone column, or two side by side on a wide landscape window (840 pt or wider, and wider than tall).
/// Mirrors android ui/components/StakWindow.kt.
struct StakFit: Equatable {
	/// The whole window, safe areas included (on an iPhone, the screen).
	let window: CGSize

	/// One Figma px in points.
	var u: CGFloat { min(window.width / 390, window.height / 844) }
	/// 840 pt or wider, and wider than tall: News and Discover pair two columns.
	var wide: Bool { window.width >= 840 && window.width > window.height }
	/// Where the app is drawn: the whole window when its width sets u, else two columns (780u) when wide, else one (390u).
	var frameWidth: CGFloat {
		let designWidth: CGFloat = wide ? 780 : 390
		return window.width / 390 <= window.height / 844 ? window.width : designWidth * u
	}
	/// One phone column, 390u.
	var columnWidth: CGFloat { 390 * u }

	/// The last fit StakWindow measured - the design frame until it has. The global `figmaUnit` and the environment
	/// defaults read it; nothing reads the screen's bounds any more.
	static var current = StakFit(window: CGSize(width: 390, height: 844))
}

private struct FigmaUnitKey: EnvironmentKey {
	static var defaultValue: CGFloat { StakFit.current.u }
}

private struct StakFitKey: EnvironmentKey {
	static var defaultValue: StakFit { StakFit.current }
}

extension EnvironmentValues {
	/// One Figma px in points for this window. A view reads it as `@Environment(\.figmaUnit) private var figmaUnit`.
	var figmaUnit: CGFloat {
		get { self[FigmaUnitKey.self] }
		set { self[FigmaUnitKey.self] = newValue }
	}

	/// The window's fit: its size, u, `wide`, the frame and column widths.
	var stakFit: StakFit {
		get { self[StakFitKey.self] }
		set { self[StakFitKey.self] = newValue }
	}
}

/// While the article's fullscreen video is up, the window may turn: the app keeps the fit it had, so nothing behind
/// the video is laid out again at another u (scroll places would move). Set by NewsDetailView's player coordinator.
/// Mirrors android StakOrientation.fullscreen.
final class StakWindowState: ObservableObject {
	static let shared = StakWindowState()
	@Published var frozen = false
	/// The splash's glass ball runs past the phone column on an iPad (owner, 2026-11-21, "Let it run past"; finish brief
	/// 4, I2 = android's A2): from launch until the splash has faded into the next page, the splash's column and a
	/// one-column frame are not clipped at the sides (a two-column frame never reaches the ball), so the ball is drawn
	/// whole into the navy beside the column and only the window's edge cuts it. RootFlowView sets it false once that
	/// fade is over; the tab shell keeps the frame's own clip meanwhile (SplashBleedGuard). Never true on an iPhone: its
	/// splash, like everything else there, is unchanged.
	@Published var splashBleed: Bool = StakWindowState.splashBleeds
	/// An iPad, the device whose splash bleeds (`splashBleed`). The owner's pick names tablets and leaves phones as
	/// they are - also a phone shorter than 19.5:9, whose shrunk column has thin navy sides. Read once: the idiom does
	/// not change while the app runs. Android follows the same rule with its large-screen test of the display
	/// (StakFit.splashRunsPast, ui/components/StakWindow.kt; parity check, 2026-11-21): no phone's splash bleeds there.
	static let splashBleeds: Bool = UIDevice.current.userInterfaceIdiom == .pad
	private init() {}
}

/// The phone column's clip: its own width, unbounded up and down, so what runs under the status bar and the home
/// indicator (the tab bar, the sheets, the backgrounds) still does, while nothing shows in the navy beside it.
struct VerticalBleed: Shape {
	/// Unbounded at the sides too: StakWindow's frame and the splash's own column while the iPad splash's glass ball
	/// runs past the column (StakWindowState.splashBleed; owner, 2026-11-21). Declared last - memberwise order.
	var sideways: Bool = false

	func path(in rect: CGRect) -> Path {
		Path(rect.insetBy(dx: sideways ? -100_000 : 0, dy: -100_000))
	}
}

/// The app's root (StakDemoApp): measures the window, carries u and the fit down the tree, and draws the app in its
/// centred frame on navy. Mirrors android StakWindow (ui/components/StakWindow.kt).
struct StakWindow<Content: View>: View {
	@ViewBuilder let content: () -> Content
	/// Private wrapped state - not a memberwise argument.
	@ObservedObject private var state = StakWindowState.shared

	var body: some View {
		GeometryReader { proxy in
			// The reader respects the safe area, so its size plus its insets is the whole window; the keyboard moves
			// height between the two and leaves the sum alone.
			let measured = StakFit(window: CGSize(
				width: proxy.size.width + proxy.safeAreaInsets.leading + proxy.safeAreaInsets.trailing,
				height: proxy.size.height + proxy.safeAreaInsets.top + proxy.safeAreaInsets.bottom
			))
			let fit: StakFit = state.frozen ? StakFit.current : measured
			ZStack {
				content()
					.frame(width: fit.frameWidth)
					// Not at the sides while the iPad splash's glass ball runs past the column (owner, 2026-11-21) on a
					// one-column frame; a two-column frame leaves 195u beside the column and the ball stays inside it, so
					// that frame keeps its clip (as android's StakWindow does).
					.clipShape(VerticalBleed(sideways: state.splashBleed && !fit.wide))
					.environment(\.figmaUnit, fit.u)
					.environment(\.stakFit, fit)
			}
			.frame(maxWidth: .infinity, maxHeight: .infinity)
			.onAppear { StakFit.current = fit }
			.onChange(of: fit) { _, now in StakFit.current = now }
		}
		.background(StakColors.bg.ignoresSafeArea())
	}
}

/// One phone column, 390u wide and as tall as the window, centred in the frame with navy beside it: RootFlowView's
/// splash, lock gate and auth and onboarding pages on a wide window, where the frame is two columns wide (owner pick
/// C, 2026-11-16: everything but the shell's paired tabs is one column; the splash then scales at u, as the launch
/// screen does). In a one-column frame (every iPhone) the column is the frame and nothing moves. The chain
/// MainTabsView puts on a pushed page. Mirrors android PhoneColumn / phonePage (navigation/StakNavHost.kt).
private struct PhoneColumn: ViewModifier {
	/// The window's fit (StakWindow). Private wrapped state - not a memberwise argument.
	@Environment(\.stakFit) private var fit
	/// The column is not clipped at its sides: RootFlowView's splash on an iPad, whose glass ball runs past the column
	/// into the navy beside it (owner, 2026-11-21; StakWindowState.splashBleed). Declared last - memberwise order.
	var sideways: Bool = false

	func body(content: Content) -> some View {
		content
			.frame(width: fit.wide ? fit.columnWidth : nil)
			.clipShape(VerticalBleed(sideways: sideways))
			.frame(maxWidth: .infinity, maxHeight: .infinity)
			.background(StakColors.bg.ignoresSafeArea())
	}
}

/// The frame's own clip on the tab shell while StakWindow's is lifted for the iPad splash's glass ball
/// (StakWindowState.splashBleed; owner, 2026-11-21): a link opened at launch pushes a page at once, and the shell then
/// parks its covered copy beside the frame (MainTabsView's parkedShift), which StakWindow's clip hides - the navy
/// there must stay empty while the splash fades out. Once the splash is over this clip opens and the shell is drawn
/// exactly as before; on an iPhone it adds nothing. The clip is on the shell's own bounds, inside its transition.
private struct SplashBleedGuard: ViewModifier {
	/// Private wrapped state - not a memberwise argument.
	@ObservedObject private var state = StakWindowState.shared

	@ViewBuilder
	func body(content: Content) -> some View {
		if StakWindowState.splashBleeds {
			content.clipShape(VerticalBleed(sideways: !state.splashBleed))
		} else {
			content
		}
	}
}

extension View {
	/// A RootFlowView page as one phone column on a wide window (PhoneColumn; owner pick C, 2026-11-16). `sideways`:
	/// the iPad splash's column, not clipped at its sides (owner, 2026-11-21).
	func phoneColumn(sideways: Bool = false) -> some View {
		modifier(PhoneColumn(sideways: sideways))
	}

	/// RootFlowView's tab shell keeps the frame's clip while the iPad splash bleeds (SplashBleedGuard; owner, 2026-11-21).
	func splashBleedGuard() -> some View {
		modifier(SplashBleedGuard())
	}
}
