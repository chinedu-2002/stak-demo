import SwiftUI

/// Auth · Sign up — Figma node 1:830 (CHINEDU file).
///
/// The 10%-opacity glass ball watermark sits behind the lower half; white
/// social pills carry the real Google/Apple marks; three #181f30 inputs
/// (password with a Show/Hide toggle); sharp-cornered 51pt gradient CTA
/// (#a6e4f7 → #5da8bf → #3c98b4) with white Geist Medium label.
struct CreateAccountView: View {
	let onBack: () -> Void
	let onCreateAccount: () -> Void
	let onSignIn: () -> Void
	/// The email path goes through Email verification first (FigJam entry flow, 2026-09-14); Google / Apple skip it via `onCreateAccount`.
	var onVerifyEmail: (String) -> Void = { _ in }
	/// Shared league (finish brief 2, A5/I9; live config only): this phone's own pending sign-up, picked up again with
	/// its address already verified, goes on as the verification page continues a verified new account (01 Welcome
	/// since C5, 2026-11-21) - the pending sign-up kept, where the pills' `onCreateAccount` drops it. Android's
	/// `onAccountVerified`. Declared last - memberwise order.
	var onAccountVerified: () -> Void = {}

	@State private var email = ""
	@State private var password = ""
	@State private var confirm = ""
	@State private var showPassword = false
	// Product audit (2026-09-05): the form validates on the tap - the CTA waits for
	// all three fields, then the rules speak inline under the field.
	@State private var attempted = false
	/// Shared league (2026-11-16): the website account is being made - the CTA rests at its gated half strength.
	@State private var busy = false
	/// What the website's account system answered, under the field it belongs to (design 9.14).
	@State private var emailServerError: String? = nil
	@State private var passwordServerError: String? = nil
	/// Shared league (finish brief 3, I3): this page's word that it is still on screen, as Sign in keeps one. A live
	/// sign-up whose answer lands after the page was left still keeps its account on the phone (LiveAuth.signUp); only
	/// this page's own reaction is skipped - the push to the verification page or to 01 Welcome, the error lines -
	/// as android's page scope stops waiting for its answer. Private wrapped state - not a memberwise argument.
	@State private var watch = LiveAuth.PageWatch()
	private var emailError: String? { AuthRules.emailError(email) }
	private var passwordError: String? { AuthRules.passwordError(password) }
	private var confirmError: String? { AuthRules.confirmError(password, confirm) }
	private var filled: Bool { !email.trimmingCharacters(in: .whitespaces).isEmpty && !password.isEmpty && !confirm.isEmpty }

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

				ScrollView {
					VStack(alignment: .leading, spacing: 14 * u) {
						VStack(alignment: .leading, spacing: 12 * u) {
							Text("Create your account")
								.font(StakFont.sora(26 * u, .semiBold))
								.stakLineHeight(33 * u, size: 26 * u, face: .sora)
								.foregroundStyle(StakColors.textPrimary)
							// The authored subtitle again (C5, owner 2026-11-21: the account step is back before the onboarding);
							// P13 (2026-11-16) had "Save your taste and plan to your account.".
							Text("Enter your details below to continue")
								.font(StakFont.geist(12 * u))
								.stakLineHeight(16 * u, size: 12 * u, face: .geist)
								.foregroundStyle(Auth.subtitleGray)
						}
						Spacer().frame(height: 4 * u)

						// The pills keep making a local account (decision O10): an email sign-up still waiting here is dropped.
						SocialPill(text: "Continue with Google", icon: "IcGoogleG", action: { LiveAuth.forget(); onCreateAccount() })
						SocialPill(text: "Continue with Apple", icon: "IcAppleLogo", action: { LiveAuth.forget(); onCreateAccount() })

						AuthOrDivider()

						// P1 (owner pick, 2026-11-16): the inline errors fade in over 150 ms instead of popping.
						AuthInput("Email address", text: $email, keyboard: .emailAddress)
							.error(attempted ? (emailError ?? emailServerError) : nil)
							.fadingError()
						AuthInput("Password", text: $password, hidden: !showPassword) {
							ShowHideToggle(shown: $showPassword)
						}
						.error(attempted ? (passwordError ?? passwordServerError) : nil)
						.fadingError()
						AuthInput("Confirm Password", text: $confirm, hidden: !showPassword)
							.error(attempted ? confirmError : nil)
							.fadingError()
					}
					.frame(maxWidth: .infinity, alignment: .leading)
					.padding(.horizontal, 24 * u)
					.padding(.top, 14 * u)
				}

				// CTA block — sharp-cornered gradient button, switch link, fine print.
				VStack(spacing: 12 * u) {
					AuthCta(text: "Create account", enabled: filled && !busy, action: {
						attempted = true
						guard emailError == nil && passwordError == nil && confirmError == nil else { return }
						let typed = email.trimmingCharacters(in: .whitespaces)
						// Shared league (owner, 2026-11-16; design 10.3): with the live config file the account is made in
						// the website's account system and its verification link goes out; without it, as before.
						guard LiveConfig.available else {
							onVerifyEmail(typed)
							return
						}
						emailServerError = nil
						passwordServerError = nil
						busy = true
						// The answer may land after this page was left (finish brief 2, A4/I8): an account that was made
						// keeps its session and its pending marker on the phone either way (LiveAuth.signUp), and the
						// router skips the push when Create account is no longer on top (RootFlowView).
						// Finish brief 3, I3: a left page reacts to nothing of it. A Create account opened again is a new
						// page, and the first one's late answer used to push its own address's verification page from
						// under it. Sign-ups also run one at a time now (LiveAuth.signUp).
						let page = watch
						LiveAuth.signUp(email: typed, password: password) { outcome in
							guard !page.left else { return }
							busy = false
							switch outcome {
							case .verify:
								onVerifyEmail(typed)
							case .verified:
								// A5/I9: this phone's own pending sign-up, already verified - on, as the verification page goes on.
								onAccountVerified()
							case .failed(let failure):
								if failure == .emailExists || failure == .invalidEmail { emailServerError = failure.message } else { passwordServerError = failure.message }
							}
						}
					})
					AuthSwitchRow(prefix: "Already have an account?", link: "Sign in", action: onSignIn)
					Text("By continuing you agree to the Terms and Privacy Policy.")
						.font(StakFont.geist(10 * u))
						.multilineTextAlignment(.center)
						.foregroundStyle(Auth.faintText)
						.frame(maxWidth: .infinity)
						.padding(.horizontal, 24 * u)
				}
				.padding(.top, 8 * u)
				.padding(.bottom, 26 * u)
			}
		}
		.background(StakColors.bg.ignoresSafeArea())
		// I3: the page is on screen, or it was left (Back, the Sign in link, a pill, a reset link).
		.onAppear { watch.left = false }
		.onDisappear { watch.left = true }
	}
}
