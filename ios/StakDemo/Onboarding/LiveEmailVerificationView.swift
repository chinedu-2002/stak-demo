import SwiftUI

/// Auth · Email verification for a website account (shared league, owner 2026-11-16; design 10.3 and V3). The
/// website's account system verifies by LINK, not by code: Firebase's email opens the website's /verify-email page.
/// So this is EmailVerificationView's page (the FigJam entry flow's step, built from the auth kit; no frame) with
/// the code field gone: "Verify email" asks whether the link was opened (and when it was, a returning account is
/// signed in - LiveAuth), "Resend link" sends it again after the same 30 s, and "New link sent" confirms it. The
/// same check runs on its own whenever the app comes back to the foreground after it really left - back from the
/// mail app and the website's verify page (owner, 2026-11-16; decision O6; finish brief 2, I4) - with the same
/// inline answer as the button's.
/// Finish brief 2, A6/I10 - two untrue statements, no new words: an account that no longer exists (a sign-up left
/// unverified for 24 hours is deleted by the backend's cleanup) used to read "Couldn’t reach STAK. Check your
/// connection."; now its pending sign-up and session are forgotten and the page goes back (`onAccountGone`) to the
/// one beneath it, Create account, where creating again works. And "New link sent" showed the moment Resend link
/// was tapped, sent or not; now the card and the timer follow Firebase's 2xx, and a send that failed says so in the
/// page's inline line.
/// Finish brief 3, I4 and I5 (= android's A7 and A8) - logic and two more untrue statements, still no new words and
/// nothing restyled. An answer that lands after this page was left does nothing (`watch`): it used to sign a
/// returning account in, and put Home in the flow's place, after the user had gone back. (1) "We sent a verification
/// link to {email}" also showed when the first send, the one Create account or Sign in makes by itself, had failed.
/// The header stays (its words are the owner's); the page then ARRIVES as a failed "Resend link" leaves it - the
/// inline line in its slot, the link ready to tap instead of counting down (LiveAuth's one-shot note,
/// LiveAuth.opening). (2) "Verify email" and "Resend link" said "Couldn’t reach STAK. Check your connection." for
/// every failure but a deleted account, also when Firebase had answered; each failure now reads by one mapping
/// (LiveAuth.verificationLine).
/// Finish brief 4, I3 (= android's A3; the owner's answer 10, 2026-11-21: "pick something good that other companies
/// do") - the words when the first link did not go out, as other companies put them: the subtitle says what
/// happened, the inline line says why, Resend link fixes it. While no link has gone out for the account
/// (LiveAuth.noLinkYet: from a first send that failed until a send goes out, the address is verified or the session
/// ends - not one-shot), the subtitle reads "We couldn’t send a verification link to {email} yet. Tap Resend link to
/// try again.", Resend link is ready at 0 s on every opening, and a check that finds the address unverified says "Not
/// verified yet. Tap Resend link, then open the link in your email."; a Resend that goes out brings back "We sent ..."
/// and "New link sent". The arrival line above stays one-shot; the title stays "Check your email".
/// EmailVerificationView shows this page only when LiveConfig.available; without the config file the demo's code
/// page stays as it was. Mirrors android ui/onboarding/LiveEmailVerificationScreen.kt.
struct LiveEmailVerificationView: View {
	let email: String
	let onBack: () -> Void
	let onVerified: () -> Void
	/// The account this page waits on no longer exists (finish brief 2, A6/I10): its pending sign-up and session are
	/// forgotten by now; the router goes back to the page beneath this one. Declared last - memberwise order.
	var onAccountGone: () -> Void = {}

	private static let resendSeconds = 30

	/// How the page opens (finish brief 3, I5 = A7 (1); LiveAuth.opening): as it always did - no line, the full
	/// countdown - or, when this session's first send failed, with that said and the link ready. It only reads
	/// LiveAuth's note, so the state below takes its first values from it however often SwiftUI builds this struct;
	/// the note itself is dropped in onAppear, once the page is up (android reads it in a `remember` and drops it in a
	/// LaunchedEffect).
	private static func opening() -> LiveAuth.Opening {
		LiveAuth.opening(firstSendFailure: LiveAuth.firstSendFailure(), noLinkYet: LiveAuth.noLinkYet(), resendSeconds: resendSeconds)
	}

	@State private var resent = 0
	@State private var countdown = LiveEmailVerificationView.opening().resendWait
	/// "Verify email" is asking Firebase - the CTA rests at its gated half strength.
	@State private var checking = false
	/// "Resend link" is out to Firebase: a second tap waits for its answer (finish brief 2, A6/I10). Nothing on the
	/// page shows it.
	@State private var resending = false
	/// The inline answer under the resend row: not verified yet, or why a call of the page's failed
	/// (LiveAuth.verificationLine).
	@State private var notice: String? = LiveEmailVerificationView.opening().notice
	/// The line the page arrived with (A7 (1)); nil for none, and once another answer was asked for. It is already
	/// showing when the page comes in - not a new answer - so it does not fade in.
	@State private var arrivedWith: String? = LiveEmailVerificationView.opening().notice
	/// No link has gone out for this account yet (finish brief 4, I3; LiveAuth.noLinkYet): the subtitle and the
	/// not-verified line say so. Read as the page is made, so a page opened again reads it afresh; a Resend that goes
	/// out clears it (android's `noLink`). Private wrapped state - not a memberwise argument.
	@State private var noLink: Bool = LiveAuth.noLinkYet()
	/// The firm confirm a verified address plays (onboarding P1, owner pick 2026-11-16; StakHaptics.confirm on android).
	@State private var feelVerified = 0
	/// The app really left - it reached the background - since this page last checked (finish brief 2, I4; android's
	/// `away`, set on ON_STOP). Only then does a return to the foreground check by itself: Control Center, a banner or
	/// the app switcher pass through .inactive only and are no return.
	@State private var away = false
	/// Shared league (finish brief 3, I4): this page's word that it is still on screen, as Sign in keeps one. An answer
	/// to "Verify email", to the automatic re-check or to "Resend link" that lands after the page was left does
	/// nothing (LiveAuth.checkVerified, resendVerification) - android's page scope cancels its call the same way.
	/// Private wrapped state - not a memberwise argument.
	@State private var watch = LiveAuth.PageWatch()
	private let ticker = Timer.publish(every: 1, on: .main, in: .common).autoconnect()

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit
	/// Foreground, background: back in the foreground the check runs again (decision O6). Private wrapped state - not a
	/// memberwise argument.
	@Environment(\.scenePhase) private var scenePhase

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

				VStack(alignment: .leading, spacing: 14 * u) {
					VStack(alignment: .leading, spacing: 12 * u) {
						Text("Check your email")
							.font(StakFont.sora(26 * u, .semiBold))
							.stakLineHeight(33 * u, size: 26 * u, face: .sora)
							.foregroundStyle(StakColors.textPrimary)
						// Finish brief 4, I3: "We couldn’t send ... yet" while no link has gone out, else the line as it was.
						Text(LiveAuth.verificationSubtitle(email: email, noLinkYet: noLink))
							.font(StakFont.geist(12 * u))
							.stakLineHeight(16 * u, size: 12 * u, face: .geist)
							.foregroundStyle(Auth.subtitleGray)
					}
					Spacer().frame(height: 4 * u)
					HStack {
						if countdown > 0 {
							Text("Resend link in \(countdown)s")
								.font(StakFont.geist(12 * u))
								.foregroundStyle(StakColors.muted)
						} else {
							Button(action: resend) {
								Text("Resend link")
									.font(StakFont.geist(12 * u, .medium))
									.foregroundStyle(Auth.linkTeal)
							}
							.buttonStyle(.pressDim)
						}
					}
					.padding(.leading, 4 * u)
					if let notice {
						// The auth kit's inline error caption (AuthInput): Geist 11 in the negative red.
						// Onboarding P1 (owner pick, 2026-11-16): it fades in over 150 ms, each new answer again.
						// Finish brief 3, A7 (1): the line the page arrived with is already showing - not a new answer - so
						// it does not fade in (RiseIn's own `animate`; android starts that line at full alpha).
						RiseIn(animate: notice != arrivedWith, distance: 0, duration: 0.15) {
							Text(notice)
								.font(StakFont.geist(11 * u))
								.foregroundStyle(Auth.errorRed)
								.padding(.leading, 4 * u)
						}
						.id(notice)
					}
					if resent > 0 {
						// Onboarding P1: the card rises in (6u, 220 ms EaseOut; Reduce Motion: a 150 ms fade).
						RiseIn {
							VStack(alignment: .leading, spacing: 6 * u) {
								Text("New link sent")
									.font(StakFont.geist(14 * u, .medium))
									.foregroundStyle(StakColors.textPrimary)
								Text("Check your spam folder if it isn’t in your inbox in a minute.")
									.font(StakFont.geist(11 * u))
									.foregroundStyle(Auth.subtitleGray)
							}
							.frame(maxWidth: .infinity, alignment: .leading)
							.padding(16 * u)
							.background(Auth.inputBg, in: RoundedRectangle(cornerRadius: 14 * u))
						}
					}
				}
				.frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
				.padding(.horizontal, 24 * u)
				.padding(.top, 14 * u)

				VStack(spacing: 12 * u) {
					AuthCta(text: "Verify email", enabled: !checking, action: check)
				}
				.padding(.top, 8 * u)
				.padding(.bottom, 26 * u)
			}
		}
		.background(StakColors.bg.ignoresSafeArea())
		// The resend timer counts down a second at a time.
		.onReceive(ticker) { _ in
			if countdown > 0 { countdown -= 1 }
		}
		// Back in the foreground (from the mail app, the website's verify page or anywhere): the same check as
		// "Verify email", unless one is already out or the page is already moving on (owner, 2026-11-16; decision O6).
		// Only after the app really left (finish brief 2, I4): the background sets `away`, and the next .active runs
		// the check once and clears it.
		.onChange(of: scenePhase) { _, phase in
			if phase == .background { away = true }
			if phase == .active, away {
				away = false
				if !checking { check() }
			}
		}
		.sensoryFeedback(.impact(weight: .medium), trigger: feelVerified)
		// I4: the page is on screen, or it was left (Back, verified and on, an account that is gone).
		// I5 = A7 (1): the page is up with whatever `opening` gave it - LiveAuth's note of a first send that failed
		// has been read, and is dropped now so it is not shown twice.
		.onAppear {
			watch.left = false
			LiveAuth.firstSendTaken()
		}
		.onDisappear { watch.left = true }
	}

	/// "Verify email": verified -> on (a returning account is signed in by now); not yet -> the inline line; an
	/// account that no longer exists -> back to the page beneath (finish brief 2, A6/I10). A call that failed says
	/// which kind of failure it was (finish brief 3, I5 = A7 (2): LiveAuth.verificationLine); an answer that lands
	/// after the page was left never reaches this closure (I4).
	private func check() {
		checking = true
		notice = nil
		// A new answer is on its way: whatever line comes next fades in, the arrival line's text included.
		arrivedWith = nil
		LiveAuth.checkVerified(page: watch) { outcome in
			checking = false
			switch outcome {
			case .verified:
				// Onboarding P1 (owner pick, 2026-11-16): a firm tap confirms, and the next page follows 300 ms later;
				// the CTA stays gated meanwhile so a second tap cannot ask again.
				checking = true
				feelVerified += 1
				DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { onVerified() }
			case .notYet:
				// Finish brief 4, I3: with no link out yet, the step that comes first (LiveAuth.notVerifiedLine).
				notice = LiveAuth.notVerifiedLine(noLinkYet: noLink)
			case .failed(let failure):
				// A7 (2): why it failed, in words the pages already have - the connection line only when there was no
				// answer (it used to show for every failure).
				notice = LiveAuth.verificationLine(failure)
			case .gone:
				// A6: the account no longer exists - not a connection problem, so the line above would be untrue.
				// LiveAuth has forgotten its pending sign-up and session; back to the page that opened this one.
				// The CTA stays gated meanwhile, as on android.
				checking = true
				onAccountGone()
			}
		}
	}

	/// "Resend link": a fresh link, the timer re-armed, the "New link sent" card - once Firebase has taken the send
	/// (finish brief 2, A6/I10: the card used to show at the tap, sent or not). A send that failed leaves the link as
	/// it is, to tap again, with the reason in the page's inline line (LiveAuth.verificationLine: no new words; finish
	/// brief 3, I5 - the one mapping "Verify email" uses); an account that no longer exists goes back, as "Verify
	/// email" does. Mirrors android LiveEmailVerificationScreen.
	private func resend() {
		guard !resending else { return }
		resending = true
		notice = nil
		arrivedWith = nil
		LiveAuth.resendVerification(page: watch) { outcome in
			resending = false
			switch outcome {
			case .sent:
				countdown = Self.resendSeconds
				resent += 1
				// Finish brief 4, I3: a link went out - the subtitle says "We sent ..." again (LiveAuth has cleared
				// AuthSession.noLinkUid for it too).
				noLink = false
			case .gone:
				onAccountGone()
			case .failed(let failure):
				notice = LiveAuth.verificationLine(failure)
			}
		}
	}
}
