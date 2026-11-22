import SwiftUI
import UIKit
import UserNotifications

/// An iPhone is portrait-locked (Info.plist), EXCEPT while the article
/// player's native fullscreen presentation is up: then the scene FOLLOWS
/// the phone - it opens the way the phone is held (upright = the clip
/// letterboxed on black with the same chrome, user's 2026-09-05
/// screenshot) and turns to landscape only when the phone is tilted
/// sideways, back to portrait when it is held upright again (mirrors
/// Android's fullscreen FULL_SENSOR; the phone is never turned for the
/// user). Leaving fullscreen pins the scene back to portrait before the
/// dismissal lands. The delegate's answer overrides Info.plist. An iPad
/// turns every way (Info.plist's ~ipad list; owner pick, 2026-11-16: "enable").
final class OrientationLock {
	static let shared = OrientationLock()
	private(set) var landscapeAllowed = false

	func allowLandscape(_ allow: Bool) {
		// An iPad already turns every way (owner pick, 2026-11-16: "enable"): nothing to widen or pin back.
		guard UIDevice.current.userInterfaceIdiom != .pad else { return }
		guard landscapeAllowed != allow else { return }
		landscapeAllowed = allow
		// Widening to every orientation does not turn the scene; it stays
		// where the phone is and rotates with it. Narrowing to portrait
		// turns it back upright.
		let mask: UIInterfaceOrientationMask = allow ? .allButUpsideDown : .portrait
		for scene in UIApplication.shared.connectedScenes.compactMap({ $0 as? UIWindowScene }) {
			if #available(iOS 16.0, *) {
				scene.keyWindow?.rootViewController?.setNeedsUpdateOfSupportedInterfaceOrientations()
				scene.requestGeometryUpdate(.iOS(interfaceOrientations: mask))
			} else {
				UIViewController.attemptRotationToDeviceOrientation()
			}
		}
	}
}

final class AppDelegate: NSObject, UIApplicationDelegate {
	/// The notification centre's delegate is set while launch is still running (owner, 2026-11-15; round 2
	/// spec stage 3), so a tap that cold-starts the app still reaches the delegate below.
	func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
		UNUserNotificationCenter.current().delegate = self
		// The background price-move check (owner, 2026-11-15; round 2 spec stage 4) is registered here, once,
		// before launch finishes - as BGTaskScheduler requires.
		PriceMoves.registerBackground()
		return true
	}

	func application(_ application: UIApplication, supportedInterfaceOrientationsFor window: UIWindow?) -> UIInterfaceOrientationMask {
		// iPad: every orientation, as Info.plist's ~ipad list says (owner pick, 2026-11-16). iPhone: portrait, landscape
		// only while the article's fullscreen video is up (unchanged).
		if UIDevice.current.userInterfaceIdiom == .pad { return .all }
		return OrientationLock.shared.landscapeAllowed ? .allButUpsideDown : .portrait
	}
}

/// STAK's notifications (owner, 2026-11-15; round 2 spec stage 3): one that arrives while the app is open
/// still shows its banner, and a tap opens the stak:// link it carries ("link" in userInfo) through
/// DeepLinks, after the splash and the lock (SystemNotifier.swift posts them). Android opens the same
/// links through MainActivity and navigation/DeepLinks.kt.
extension AppDelegate: UNUserNotificationCenterDelegate {
	func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification, withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
		completionHandler([.banner, .list, .sound])
	}

	func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse, withCompletionHandler completionHandler: @escaping () -> Void) {
		let link = response.notification.request.content.userInfo["link"] as? String
		DispatchQueue.main.async {
			if let link, let url = URL(string: link), let target = DeepLinks.appLink(url) {
				DeepLinks.shared.open(target)
			}
		}
		completionHandler()
	}
}
