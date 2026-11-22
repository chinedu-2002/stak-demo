import SwiftUI

/// Screens of the auth + onboarding flow — mirrors the Android
/// StakNavHost. Since P13 (owner pick, 2026-11-16: the account after the
/// quiz, the practice and the plan): splash → 01 welcome (⇄ sign in) →
/// 02 brand picks → 03 swipe tutorial → quick check → 04 goal → 05 risk →
/// 06 preparing deck → 07 taste reveal → your plan → create account →
/// (email verification) → 08 permissions → 09 profile setup → you're all
/// set → tab shell. Was: splash → sign up (⇄ sign in) → 01 welcome → ... →
/// 07 taste reveal → 08 permissions → 09 profile setup → tab shell.
enum FlowScreen: Hashable {
	case createAccount
	case signIn
	case forgotPassword
	/// 09 · Auth recovery (2026-10-07): the sent-link page and the reset link's landing.
	case checkEmail(email: String)
	case setPassword
	/// Email verification between an email sign-up and 01 Welcome (FigJam entry flow, 2026-09-14).
	case verifyEmail(email: String)
	case welcome
	case brandPicks
	case swipeTutorial
	case goal
	case risk
	case preparingDeck
	case tasteReveal
	case permissions
	case profileSetup
	/// One question about the practice card, between 03 Practice and 04 Goal (P6, owner pick 2026-11-16).
	case quickCheck
	/// Your plan: the daily goal, the streak week and the practice money, after 07 Taste reveal (P8 + P9).
	case plan
	/// You're all set: the finish after 09 Profile setup's Proceed, before Home (P11).
	case allSet
}

/// Figma prototype animations, mapped onto SwiftUI transitions.
/// Push Left = everything moves left (new screen in from the right);
/// Push Right = everything moves right (new screen in from the left).
enum FlowAnim {
	case pushLeft
	case pushRight
	case dissolve

	var transition: AnyTransition {
		switch self {
		case .pushLeft: .asymmetric(insertion: .move(edge: .trailing), removal: .move(edge: .leading))
		case .pushRight: .asymmetric(insertion: .move(edge: .leading), removal: .move(edge: .trailing))
		case .dissolve: .opacity
		}
	}

	var animation: Animation {
		switch self {
		case .dissolve: .easeOut(duration: 0.35)
		case .pushLeft, .pushRight: .easeOut(duration: 0.3)
		}
	}
}

/// Root of the app: splash → auth → onboarding → the bottom-tab shell.
///
/// The flow runs in a custom stack container (not NavigationStack) so
/// each edge can play its exact Figma prototype animation. House style
/// confirmed across the splash/sign-up/sign-in/01 Welcome proto panels:
/// forward = Push Right (in from the left), back = Push Left (in from
/// the right), dissolves for auth switches — all ease out, 300ms pushes
/// / 350ms dissolves. Unconfirmed edges follow the house style until
/// their frames say otherwise.
struct RootFlowView: View {
	private enum Phase {
		case splash
		/// The account lock between the splash and Home (Codex review, PR #167).
		case locked
		case flow
		case main
	}

	@State private var phase = Phase.splash
	/// P13 (owner pick, 2026-11-16): a signed-out phone starts at 01 Welcome (was Create account).
	@State private var stack: [FlowScreen] = [.welcome]
	@State private var anim = FlowAnim.dissolve
	/// A protected account re-locks when the app leaves the foreground (Codex
	/// review, PR #167): the gate sits OVER the tab shell, so the app-switcher
	/// snapshot shows the splash backdrop and unlocking returns to the same
	/// place. Mirrors android (LOCK pushed on ON_STOP, popped on unlock).
	@State private var relocked = false
	@Environment(\.scenePhase) private var scenePhase

	var body: some View {
		ZStack {
			switch phase {
			case .splash:
				SplashView {
					// Prototype: dissolve, ease out, 350ms. A returning user
					// (signed in before) goes straight to Home; a first-time
					// user is taken to create an account (user, 2026-08-23).
					// P13 + P14 (owner picks, 2026-11-16): a signed-out phone starts the quiz at 01 Welcome instead -
					// or, closed mid-flow, comes back to the step it stopped at with the stack beneath rebuilt
					// (OnboardingDraft), its bar shown without filling. The stack is set before the phase changes.
					if !Session.shared.signedIn {
						OnboardingProgress.shown = nil
						stack = OnboardingDraft.shared.resumeStack()
					}
					withAnimation(.easeOut(duration: 0.35)) {
						let locked = Session.shared.signedIn && UserProfile.shared.accountLock
						phase = Session.shared.signedIn ? (locked ? .locked : .main) : .flow
					}
					// The iPad splash (owner, 2026-11-21, "Let it run past"): its glass ball ran past the phone column with
					// StakWindow's side clip lifted. The 350 ms fade above takes the whole ball, overflow and all; the
					// frame's clip comes back only after it - a second on, room for a slow first frame of the next page.
					if StakWindowState.splashBleeds {
						DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { StakWindowState.shared.splashBleed = false }
					}
					// A cold start from the reset link: the signed-out app opens Set a new password over Sign up.
					if DeepLinks.shared.pendingReset, !Session.shared.signedIn {
						DeepLinks.shared.pendingReset = false
						stack.append(.setPassword)
					}
				}
				// Owner pick C (2026-11-16): every page but the shell's paired tabs is one phone column on a wide
				// window (StakWindow's PhoneColumn; mirrors android phonePage). On an iPhone the column is the frame.
				// On an iPad the splash's column is not clipped at its sides: the glass ball runs past it into the
				// navy, whole, and the fade below takes it along (owner, 2026-11-21; StakWindowState.splashBleed).
				.phoneColumn(sideways: StakWindowState.splashBleeds)
				.transition(.opacity)
			case .locked:
				LockGateView { withAnimation(.easeOut(duration: 0.35)) { phase = .main } }
					.phoneColumn()
					.transition(.opacity)
			case .main:
				ZStack {
					// `locked`: the gate below covers the shell, so Home's gauge rests and the deck is not opened
					// beneath it (round 2 follow-up I20, I21). Passed last - memberwise order.
					// Motion, recorded and NOT built (lead, 2026-11-16; finish brief 3, I8 = android's A9): a forced sign-out -
					// a live session that stopped working (MainTabsView, on AuthSession.ended) - takes this same onLogOut, so
					// iOS always plays the house back push to Sign in, from every page. Android's reaches Sign in with its
					// default forward push from every page but Profile, and plays Log out's own edge only from Profile
					// (navigation/StakNavHost.kt, the AuthSession.ended effect). Which is right can only be judged on a device
					// with a live account: it is owed at the first live test, and until then neither platform's motion changes.
					MainTabsView(onLogOut: {
						// Authored (171:995): Log out -> Sign in, the authored
						// PUSH RIGHT 300 = the house back push (FlowAnim.pushLeft),
						// with the session stack cleared. Sign up sits beneath so
						// Sign in's authored Back edge (-> Sign up) still works.
						// P13 (owner pick, 2026-11-16): 01 Welcome sits beneath instead - nobody opens an account
						// without the quiz, so Sign in's Back lands on the quiz's start.
						Session.shared.signOut()
						anim = .pushLeft
						stack = [.welcome, .signIn]
						withAnimation(FlowAnim.pushLeft.animation) { phase = .flow }
					}, onAccountDeleted: {
						// The account is gone (Session.deleteAccount ran): Create account, dissolved in.
						// P13 (owner pick, 2026-11-16): 01 Welcome, dissolved in - the quiz comes before any new account.
						anim = .dissolve
						stack = [.welcome]
						withAnimation(FlowAnim.dissolve.animation) { phase = .flow }
					}, locked: relocked)
					if relocked {
						// One column with navy across the whole frame, so the paired panes stay hidden (owner pick C).
						LockGateView { withAnimation(.easeOut(duration: 0.35)) { relocked = false } }
							.phoneColumn()
							.transition(.opacity)
					}
				}
				// While the iPad splash fades out, StakWindow's side clip is lifted for its glass ball: the shell keeps
				// the frame's own clip meanwhile (owner, 2026-11-21; SplashBleedGuard). Nothing on an iPhone.
				.splashBleedGuard()
				.transition(anim.transition)
			case .flow:
				ZStack {
					screen(for: stack.last ?? .welcome)
						.transition(anim.transition)
				}
				// The auth and onboarding pages slide inside one phone column (owner pick C, 2026-11-16).
				.phoneColumn()
				.transition(anim.transition)
			}
		}
		.onChange(of: scenePhase) { _, next in
			// Leaving the active state locks a protected account at once - .inactive too
			// (Control Center, the app switcher, a system interruption), so the promise
			// "authenticate whenever you come back" holds (Codex review, PR #167). The
			// gate's own Face ID prompt also makes the scene inactive: relocked is
			// already true then, so this is a no-op until the unlock clears it.
			if next != .active, phase == .main, Session.shared.signedIn, UserProfile.shared.accountLock { relocked = true }
			// The morning deck reminder re-arms each time the app goes to the background (owner, 2026-11-15;
			// round 2 spec stage 3): the next 08:00, or tomorrow's once today's deck was opened.
			// The background price-move check is asked for again at the same moment (round 2 spec stage 4).
			if next == .background {
				SystemNotifier.rescheduleDeckReminder()
				PriceMoves.scheduleBackground()
			}
			// Back in the foreground with the tab shell up: a price-move check that adds inbox rows only (round 2
			// spec stage 4; PriceMoves keeps such checks five minutes apart).
			if next == .active, phase == .main { PriceMoves.checkInForeground() }
		}
		// P14 (owner pick, 2026-11-16): the onboarding step on screen is kept on the phone, so an app closed mid-flow
		// resumes there (OnboardingDraft). Signed out only; a retake runs in its own flow (QuizRetakeFlow) and records
		// nothing, and a stack holding Sign in records nothing either (OnboardingDraft.record).
		.onChange(of: stack) { _, next in
			guard !Session.shared.signedIn, !QuizRetake.active else { return }
			OnboardingDraft.shared.record(next)
		}
		// The password-reset mail's link (stak://reset, 09 · Auth recovery 1:5892): the auth flow pushes the
		// page at once; the splash and the tab shell hand it on through DeepLinks.
		// The app links (owner, 2026-11-15; round 2 spec stage 3) - stak://news/{storyId}, stak://discover,
		// stak://stock/{symbol} - wait in DeepLinks for the tab shell (signed in only), which opens them after
		// the splash and the lock.
		.onOpenURL { url in
			if DeepLinks.isReset(url) {
				if phase == .flow { push(.setPassword, .pushRight) } else { DeepLinks.shared.pendingReset = true }
			} else if let link = DeepLinks.appLink(url) {
				DeepLinks.shared.open(link)
			}
		}
		.background(StakColors.bg.ignoresSafeArea())
	}

	private func push(_ screen: FlowScreen, _ a: FlowAnim) {
		anim = a
		withAnimation(a.animation) { stack.append(screen) }
	}

	private func pop(_ a: FlowAnim = .pushLeft) {
		anim = a
		withAnimation(a.animation) {
			if stack.count > 1 { stack.removeLast() }
		}
	}

	@ViewBuilder
	private func screen(for screen: FlowScreen) -> some View {
		switch screen {
		case .createAccount:
			CreateAccountView(
				// P13 (owner pick, 2026-11-16): the account comes after Your plan, so the back circle pops to it (house
				// back); only a Create account with nothing beneath opens 01 Welcome, as the authored edge did.
				onBack: { if stack.count > 1 { pop() } else { push(.welcome, .pushLeft) } },
				// P13: Google and Apple go on to 08 Permissions (was 01 Welcome).
				onCreateAccount: { push(.permissions, .pushRight) },
				onSignIn: { push(.signIn, .dissolve) },
				// FigJam entry flow (2026-09-14): an email sign-up verifies the address first. The address is kept with
				// the onboarding draft too, so a relaunch on the verification page reopens it (P14).
				onVerifyEmail: { email in
					// Shared league (finish brief 2, A4/I8): a live sign-up's answer can land after this page was left
					// (Back, the Sign in link, a pill). The account keeps its session and its pending marker on the phone
					// (LiveAuth.signUp); only this push is skipped, as onVerified below guards its own - the page opens
					// only while Create account is still on top. Without the live config the tap itself calls this, and
					// nothing is asked: as before.
					// Finish brief 3, I3: a page that was left no longer calls this at all (its LiveAuth.PageWatch) - a
					// Create account opened again is on top too, and the first page's late answer used to open its own
					// address's verification page over it. This guard still covers a page on its way out.
					guard !LiveConfig.available || stack.last == .createAccount else { return }
					UserProfile.shared.email = email
					OnboardingDraft.shared.email = email
					push(.verifyEmail(email: email), .pushRight)
				},
				// Shared league (finish brief 2, A5/I9; live config only): this phone's own pending sign-up, picked up
				// again with its address already verified, goes on as the verification page continues a verified new
				// account - 08 Permissions, with the house forward push (the pills' edge above). Only while Create
				// account is still on top, as onVerifyEmail.
				onAccountVerified: {
					guard stack.last == .createAccount else { return }
					push(.permissions, .pushRight)
				}
			)
			.id(FlowScreen.createAccount)
		case .verifyEmail(let email):
			EmailVerificationView(
				email: email,
				onBack: { pop() },
				// "Yes" -> the investor quiz starts at 01 Welcome; the verification page
				// leaves the stack so Back from 01 lands on Create account as before.
				// P13 (owner pick, 2026-11-16; onboarding plan L1): the quiz is done by now, so a verified new account goes
				// on to 08 Permissions (was 01 Welcome); the page still leaves the stack, so Back lands on Create account.
				onVerified: {
					// P1 (onboarding review, 2026-11-16): a verified page holds 300 ms before this runs. A new account that
					// left it with Back meanwhile stays where Back took it, instead of a second removal taking Create account out
					// from under 08 Permissions (android, whose page scope lives through its own 300 ms exit, opens 08 Permissions
					// over Create account there: the exit-window class finish brief 3 accepts).
					if !Session.shared.signedIn, stack.last != screen { return }
					anim = .pushRight
					// Shared league (2026-11-16; design 10.3): a returning account verified from Sign in is signed in
					// by now (LiveAuth) - Home Main, as Sign in goes; a new account carries on with onboarding.
					if Session.shared.signedIn {
						withAnimation(FlowAnim.pushRight.animation) { phase = .main }
						return
					}
					withAnimation(FlowAnim.pushRight.animation) {
						stack.removeLast()
						stack.append(.permissions)
					}
				},
				// Shared league (finish brief 2, A6/I10): the account this page waits on no longer exists (a pending
				// sign-up older than 24 hours is deleted by the backend's cleanup). Its pending sign-up and session are
				// forgotten by now (LiveAuth), and the page goes back the way its Back does - the house back push - to
				// the page beneath it: Create account, where creating again works (Sign in for a returning account).
				// Only while this page is still on top: a page left meanwhile stays where Back took it.
				onAccountGone: {
					guard stack.last == screen else { return }
					// A platform difference, recorded and NOT built (lead, 2026-11-16; finish brief 3, I8 = android's A9): this
					// pop returns to an empty Create account form - or an empty Sign in, for a returning account - since this
					// hand-written stack mounts only the top page and builds the page beneath anew (the page's own back circle does
					// the same), while android returns to that page with the typed fields still in it, the page having been kept
					// beneath on its back stack (navigation/StakNavHost.kt, onAccountGone). Creating or signing in again works on both.
					pop()
				}
			)
			.id(screen)
		case .signIn:
			SignInView(
				// Prototype (sign-in frame): back circle returns to sign up
				// as Push Left; socials/CTA leave to Home first run as Push
				// Right; the "Create account" link dissolves back.
				onBack: { pop(.pushLeft) },
				onSignIn: {
					// Signed in = the demo account with its authored history
					// (product audit, 2026-09-05); remembered across launches.
					// A live sign-in (shared league, 2026-11-16) has signed in already: Home Main as it is.
					if !Session.shared.signedIn { Session.shared.signIn(demo: true) }
					anim = .pushRight
					withAnimation(FlowAnim.pushRight.animation) { phase = .main }
				},
				onCreateAccount: { pop(.dissolve) },
				// Product audit (2026-09-05): the link opens the reset flow.
				onForgot: { push(.forgotPassword, .pushRight) },
				// Shared league (2026-11-16; design 10.3): a website account whose email is not verified yet gets a
				// fresh link and the verification page, then Home Main.
				onVerifyEmail: { email in push(.verifyEmail(email: email), .pushRight) }
			)
			.id(FlowScreen.signIn)
		case .forgotPassword:
			ForgotPasswordView(
				onBack: { pop() },
				// 1:5830 -> 1:5862: the sent link's confirmation page (house forward push).
				onSent: { email in push(.checkEmail(email: email), .pushRight) },
				// "Remembered it? Sign in" - back to the sign-in page beneath.
				onSignIn: { pop() }
			)
			.id(FlowScreen.forgotPassword)
		case .checkEmail(let email):
			CheckEmailView(email: email, onBack: { pop() })
				.id(screen)
		case .setPassword:
			SetPasswordView(
				onBack: { pop() },
				// "You'll stay signed in on this phone": the signed-out account is the demo persona
				// recovering its account - signed in, straight to Home (demo rule; mirrors android).
				onSaved: {
					Session.shared.signIn(demo: true)
					anim = .pushRight
					withAnimation(FlowAnim.pushRight.animation) { phase = .main }
				},
				// "Changed your mind? Sign in" - the sign-in page becomes the root (its Back re-opens Sign up).
				// P13 (owner pick, 2026-11-16): 01 Welcome sits beneath Sign in instead of Create account.
				onSignIn: {
					anim = .dissolve
					withAnimation(FlowAnim.dissolve.animation) { stack = [.welcome, .signIn] }
				}
			)
			.id(FlowScreen.setPassword)
		case .welcome:
			// P13 (owner pick, 2026-11-16): "Already have an account? Sign in" dissolves to Sign in (350 ms); Sign in's
			// back circle and its "Create account" link come back here.
			IntroView(onGetStarted: { push(.brandPicks, .pushRight) }, onSignIn: { push(.signIn, .dissolve) })
				.id(FlowScreen.welcome)
		case .brandPicks:
			BrandPicksView(
				onBack: { pop() },
				onContinue: { push(.swipeTutorial, .pushRight) }
			)
			.id(FlowScreen.brandPicks)
		case .swipeTutorial:
			SwipeTutorialView(
				onBack: { pop() },
				// P6 (owner pick, 2026-11-16): the practice goes on to the Quick check (a retake still goes to 04 Goal).
				onContinue: { push(.quickCheck, .pushRight) }
			)
			.id(FlowScreen.swipeTutorial)
		case .quickCheck:
			QuickCheckView(
				onBack: { pop() },
				onContinue: { push(.goal, .pushRight) }
			)
			.id(FlowScreen.quickCheck)
		case .goal:
			GoalView(
				onBack: { pop() },
				onContinue: { push(.risk, .pushRight) }
			)
			.id(FlowScreen.goal)
		case .risk:
			RiskView(
				onBack: { pop() },
				onContinue: { push(.preparingDeck, .pushRight) }
			)
			.id(FlowScreen.risk)
		case .preparingDeck:
			PreparingDeckView {
				// Replace the loader so Back from the reveal skips it.
				anim = .dissolve
				withAnimation(FlowAnim.dissolve.animation) {
					stack.removeLast()
					stack.append(.tasteReveal)
				}
			}
			.id(FlowScreen.preparingDeck)
		case .tasteReveal:
			TasteRevealView(
				onBack: { pop() },
				// P8 (owner pick, 2026-11-16): "Let's go!" opens Your plan (was 08 Permissions).
				onLetsGo: { push(.plan, .pushRight) },
				// The entrance plays when the loader dissolved the reveal in (or a relaunch resumed it); Back from Your
				// plan (pop, .pushLeft) shows it settled - the stack re-creates the page.
				entrance: anim == .dissolve
			)
			.id(FlowScreen.tasteReveal)
		case .plan:
			PlanView(
				onBack: { pop() },
				// P13 (owner pick, 2026-11-16): the account comes after the plan.
				onContinue: { push(.createAccount, .pushRight) },
				// Back from Create account shows today's ring drawn.
				entrance: anim != .pushLeft
			)
			.id(FlowScreen.plan)
		case .permissions:
			PermissionsView(
				onBack: { pop() },
				onContinue: { push(.profileSetup, .pushRight) },
				// The reminder preview drops in when Permissions arrives forward; Back from Profile setup shows it in place.
				entrance: anim != .pushLeft
			)
			.id(FlowScreen.permissions)
		case .profileSetup:
			ProfileSetupView(
				onBack: { pop() },
				// Prototype: "Proceed to home" → Home first run, Push Right.
				onProceed: {
					// Account created = a NEW account, empty until the user saves
					// and buys (product audit, 2026-09-05); remembered across launches.
					// The account call stays as it is and runs first (a live sign-up becomes its live account in
					// Session.signIn); P11 (owner pick, 2026-11-16): then You're all set, dissolved in (350 ms),
					// instead of Home.
					Session.shared.signIn(demo: false)
					push(.allSet, .dissolve)
				}
			)
			.id(FlowScreen.profileSetup)
		case .allSet:
			// P11 (owner pick, 2026-11-16): the finish holds about two seconds, then Home first run dissolves in. iOS
			// has no Back here; the page is never resumed (the account exists by now).
			AllSetView(
				name: Self.firstName(),
				onDone: {
					anim = .dissolve
					withAnimation(FlowAnim.dissolve.animation) { phase = .main }
				}
			)
			.id(FlowScreen.allSet)
		}
	}

	/// You're all set's {Name}: the first word of the display name Profile setup just saved (already capitalised).
	private static func firstName() -> String {
		UserProfile.shared.displayName.split(separator: " ").first.map(String.init) ?? ""
	}
}
