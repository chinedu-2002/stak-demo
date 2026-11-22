import SwiftUI
import UIKit

/// Resend re-arms the same 30 s countdown as the email verification step.
private let resendSeconds = 30

/// 09 · Auth recovery — "Auth · Check your email" (Chinedu_Mobile 1:5862, 2026-10-07): the
/// sent-link confirmation. "Open mail app" opens Mail; "Resend link" sends again and counts
/// down 30 s before it can be tapped once more (no mail backend in the demo, so the reset
/// link is stak://reset). Mirrors android CheckEmailScreen.kt.
struct CheckEmailView: View {
	let email: String
	let onBack: () -> Void
	@State private var countdown = 0

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		// Shared league (owner, 2026-11-16; decision O11, lead ruling the same day): with the live config file the link
		// is Firebase's own reset link - for the address typed on Forgot password (signed out) or a live account's own
		// (Edit profile). Firebase publishes no lifetime for it (checked 2026-11-16: its email-action-link,
		// custom-handler, limits, manage-users and REST pages; a Firebase engineer has said it is undocumented and may
		// change), so the live page states none: "We sent a reset link to {email}." and nothing after it (it said
		// "about an hour" until this ruling). The persona and a local account stay offline - no email ever goes to the
		// persona's authored address - and keep the frame's authored line (1:5862), as every account does without the
		// file. Mirrors android CheckEmailScreen.kt.
		let live: Bool = LiveConfig.available && (!Session.shared.signedIn || League.shared.isLive)
		let subtitle: String = live ? "We sent a reset link to \(email)." : "We sent a reset link to \(email). It expires in 15 minutes."
		ZStack {
			AuthWatermark()
			Artboard {
				HStack {
					AuthBackCircle(action: onBack)
					Spacer()
				}
				.padding(.leading, 20 * u)
				.padding(.top, 10 * u)
				.padding(.bottom, 4 * u)

				VStack(alignment: .leading, spacing: 0) {
					AuthRecoveryTitle(title: "Check your email", subtitle: subtitle)
				}
				.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
				.padding(.horizontal, 24 * u)
				.padding(.top, 14 * u)

				VStack(spacing: 12 * u) {
					AuthCta(text: "Open mail app", action: {
						// Mail's own scheme; a phone without Mail simply ignores it (canOpenURL would need an LSApplicationQueriesSchemes entry).
						if let url = URL(string: "message://") { UIApplication.shared.open(url) }
					})
					if countdown > 0 {
						HStack(spacing: 5 * u) {
							Text("Didn’t get it?")
								.font(StakFont.geist(12 * u))
								.foregroundStyle(StakColors.muted)
							Text("Resend link in \(countdown)s")
								.font(StakFont.geist(12 * u, .medium))
								.foregroundStyle(StakColors.muted)
						}
					} else {
						// Shared league (2026-11-16; design 10.3): a live reset (`live` above) sends the email again; like
						// Forgot password, the page never says whether the address has an account. The persona and a
						// local account send nothing, as android's page (2026-11-16: the same `live` as its line).
						AuthSwitchRow(prefix: "Didn’t get it?", link: "Resend link", action: {
							countdown = resendSeconds
							if live { LiveAuth.sendPasswordReset(email: email) { _ in } }
						})
					}
				}
				.padding(.top, 8 * u)
				.padding(.bottom, 26 * u)
			}
		}
		.background(StakColors.bg.ignoresSafeArea())
		.task(id: countdown) {
			guard countdown > 0 else { return }
			try? await Task.sleep(nanoseconds: 1_000_000_000)
			if !Task.isCancelled { countdown -= 1 }
		}
	}
}
