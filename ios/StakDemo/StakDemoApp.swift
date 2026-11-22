import SwiftUI

@main
struct StakDemoApp: App {
	// Answers the per-moment orientation mask (iPhone: portrait, landscape only in the article player's fullscreen;
	// iPad: every way - owner pick, 2026-11-16).
	@UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

	var body: some Scene {
		WindowGroup {
			// Owner pick C (2026-11-16): the app is drawn at the window's unit in a centred frame on navy.
			StakWindow {
				RootFlowView()
			}
			// The STAK app is dark-only by design; ignore the system light theme.
			.preferredColorScheme(.dark)
		}
	}
}
