import SwiftUI

/// 09 · Auth recovery — "Auth · Forgot password" (Chinedu_Mobile 1:5830, 2026-10-07; replaces
/// the frameless 2026-09-05 page). The sign-in artboard: watermark, back circle, the title block,
/// the email input, the gradient "Send reset link" CTA and the "Remembered it? Sign in" row.
/// A valid address hands off to Check your email (1:5862). Mirrors android ForgotPasswordScreen.kt.
struct ForgotPasswordView: View {
	let onBack: () -> Void
	var onSent: (String) -> Void = { _ in }
	var onSignIn: () -> Void = {}
	@State private var email = ""
	@State private var attempted = false
	/// Shared league (2026-11-16): the reset email is being sent - the CTA rests at its gated half strength.
	@State private var busy = false
	/// The one answer the page shows from the account system: no connection (design 10.3).
	@State private var serverError: String? = nil
	/// Shared league (finish brief 2, A4/I8): this page's word that it is still on screen. A reset whose answer lands
	/// after the page was left is discarded - no push, nothing shown - as android's page scope cancels its call.
	/// Private wrapped state - not a memberwise argument.
	@State private var watch = LiveAuth.PageWatch()
	private var emailError: String? { AuthRules.emailError(email) }

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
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

				// Main (1:5850): 14 under the nav row, 24 gutters, 14 between the title block and the input.
				VStack(alignment: .leading, spacing: 14 * u) {
					AuthRecoveryTitle(title: "Forgot your password?", subtitle: "Enter the email you signed up with and we’ll send a reset link.")
					AuthInput("Email address", text: $email, keyboard: .emailAddress)
						.error(attempted ? (emailError ?? serverError) : nil)
				}
				.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
				.padding(.horizontal, 24 * u)
				.padding(.top, 14 * u)

				// CTA (1:5856): 8 above, 12 to the switch row, 26 below.
				VStack(spacing: 12 * u) {
					AuthCta(text: "Send reset link", enabled: !email.trimmingCharacters(in: .whitespaces).isEmpty && !busy, action: {
						attempted = true
						guard emailError == nil else { return }
						let typed = email.trimmingCharacters(in: .whitespaces)
						// Shared league (owner, 2026-11-16; design 10.3): with the live config file, the website account's
						// reset email. Check your email follows whatever the address, so the page never says whether it
						// has an account; only a network failure stays here.
						guard LiveConfig.available else {
							onSent(typed)
							return
						}
						serverError = nil
						busy = true
						let page = watch
						LiveAuth.sendPasswordReset(email: typed) { failure in
							// A4/I8: the page was left while the email was being sent - its answer is discarded.
							guard !page.left else { return }
							busy = false
							if let failure { serverError = failure.message } else { onSent(typed) }
						}
					})
					AuthSwitchRow(prefix: "Remembered it?", link: "Sign in", action: onSignIn)
				}
				.padding(.top, 8 * u)
				.padding(.bottom, 26 * u)
			}
		}
		.background(StakColors.bg.ignoresSafeArea())
		// A4/I8: the page is on screen, or it was left (Back, the Sign in link, a reset link).
		.onAppear { watch.left = false }
		.onDisappear { watch.left = true }
	}
}

/// The recovery pages' title block (1:5851): Sora SemiBold 26 on 33, 12 gap, Geist 12 on 16 in the auth subtitle grey.
struct AuthRecoveryTitle: View {
	let title: String
	let subtitle: String

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		VStack(alignment: .leading, spacing: 12 * u) {
			Text(title)
				.font(StakFont.sora(26 * u, .semiBold))
				.stakLineHeight(33 * u, size: 26 * u, face: .sora)
				.foregroundStyle(StakColors.textPrimary)
			Text(subtitle)
				.font(StakFont.geist(12 * u))
				.stakLineHeight(16 * u, size: 12 * u, face: .geist)
				.foregroundStyle(Auth.subtitleGray)
		}
		.frame(maxWidth: .infinity, alignment: .leading)
	}
}
