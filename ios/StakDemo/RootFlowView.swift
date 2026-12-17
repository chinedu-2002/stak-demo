import SwiftUI
// UIApplication and UIResponder: editing ends where the lock gate is raised (H1 of finish brief 5h; the scene's onChange).
import UIKit

/// Screens of the auth + onboarding flow — mirrors the Android
/// StakNavHost: splash → sign up (⇄ sign in) → (email verification) →
/// 01 welcome → 02 brand picks → 03 swipe tutorial → 04 goal → 05 risk →
/// 07 taste reveal → 08 permissions → 09 profile setup → 06 preparing deck →
/// tab shell. The account step is back BEFORE the onboarding,
/// where the Figma prototype has it (owner, 2026-11-21, brief 4c C5: "why is it
/// after the onboarding i get to here. i feel this a bug fix this"), undoing
/// P13 (2026-11-16: the account after the quiz, the practice and the plan);
/// the Quick check (P6) and Your plan (P8) left the onboarding the same night
/// ("remove this page i dont want it in the onboarding process"; C1, C2).
/// Y1 (owner, 2026-11-22, on 05 Risk and 07 Taste reveal: "both should be next
/// to each other then loading state to the home section", then "i saw another
/// load section it was not in the figma design remove that and replace it with
/// the loading section that on figma design."; finish brief 5d): 05 opens 07
/// directly, the page with no frame - You're all set (P11) - is gone, and
/// Figma's own loader, 06 Preparing deck, is the timed hand-over from 09
/// Profile setup's Proceed to Home.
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
	/// 06 Preparing deck (Figma 1554:8998 / 1:634): since Y1 (owner, 2026-11-22) the timed loader between 09 Profile
	/// setup's Proceed and Home. Until then it sat between 05 Risk and 07 Taste reveal.
	case preparingDeck
	case tasteReveal
	case permissions
	case profileSetup
	/// Your plan: the daily goal, the streak week and the practice money (P8 + P9). Out of the onboarding since
	/// 2026-11-21 (C2); the case stays for Profile · Taste & risk's Daily goal "Change" (QuizRetakeFlow).
	case plan
}

/// The flow's moves, by meaning: pushRight is the FORWARD move and pushLeft the BACK move, as every call site has
/// always used them. The names come from the prototype, whose forward PUSH RIGHT brought the new screen in from the
/// left; since the owner's motion ruling (2026-11-21, "All of them": item 13; M1 of finish brief 5) both play the
/// platform's direction instead. Forward: the arriving page slides in from the trailing edge over the leaving one,
/// which moves 30% toward the leading edge (parallax; no dim, no scale). Back: the leaving page slides out to the
/// trailing edge, over the page beneath, which returns from -30%. Each router draws the arriving page on top going
/// forward and under the leaving one going back (its zIndex). Both ride M1's spring; under Reduce Motion a push is a
/// 200 ms crossfade instead (M1; I-09). Dissolve is the authored 350 ms cross-fade, unchanged. Mirrors android
/// navigation/StakNavHost.kt (Push: the M1 enter, exit, popEnter and popExit).
enum FlowAnim {
	case pushLeft
	case pushRight
	case dissolve

	/// A page `width` wide arriving or leaving in this move. Under Reduce Motion (`reduce`) a push is a crossfade.
	func transition(width: CGFloat, reduce: Bool) -> AnyTransition {
		if reduce, self != .dissolve { return .opacity }
		switch self {
		case .pushLeft: return .asymmetric(insertion: .offset(x: -0.3 * width), removal: .move(edge: .trailing))
		case .pushRight: return .asymmetric(insertion: .move(edge: .trailing), removal: .offset(x: -0.3 * width))
		case .dissolve: return .opacity
		}
	}

	var animation: Animation {
		switch self {
		case .dissolve: .easeOut(duration: 0.35)
		case .pushLeft, .pushRight: FlowAnim.spring()
		}
	}

	/// The move's animation under the Reduce Motion setting: a push becomes the crossfade (M1; I-09), a dissolve stays.
	func timing(reduce: Bool) -> Animation {
		reduce && self != .dissolve ? FlowAnim.reducedFade : animation
	}

	/// Reduce Motion's push (M1; I-09): a 200 ms crossfade, android's fadeIn / fadeOut(tween(200)) - whose default curve
	/// is FastOutSlowIn, written as its cubic (parity.md 4).
	static let reducedFade: Animation = .timingCurve(0.4, 0, 0.2, 1, duration: 0.2)

	/// How the arriving page's zIndex steps from the leaving page's: above it forward, under it back, level in a
	/// dissolve.
	var zStep: Double {
		switch self {
		case .pushRight: 1
		case .pushLeft: -1
		case .dissolve: 0
		}
	}

	/// M1's push (finish brief 5): a critically damped spring - response 0.35 s, damping fraction 1.0, no overshoot -
	/// written as the mass, stiffness ((2 pi / 0.35)^2 = 322.27) and damping (4 pi / 0.35 = 35.904) it stands for, so
	/// that a released interactive back (M2, MainTabsView) can hand it the finger's speed and carry on without a jump.
	/// `initialVelocity`: the speed at the start, as a fraction of the distance to go per second.
	static func spring(initialVelocity: Double = 0) -> Animation {
		.interpolatingSpring(mass: 1, stiffness: 322.27, damping: 35.904, initialVelocity: initialVelocity)
	}
}

/// Root of the app: splash → auth → onboarding → the bottom-tab shell.
///
/// The flow runs in a custom stack container (not NavigationStack) so
/// each edge can play its exact Figma prototype animation. House style
/// confirmed across the splash/sign-up/sign-in/01 Welcome proto panels:
/// forward = Push Right, back = Push Left, dissolves for auth switches -
/// 350ms dissolves. Since the owner's motion ruling (2026-11-21, M1) the
/// pushes play the platform's direction on M1's spring: forward in from
/// the right, back out to the right (FlowAnim). Unconfirmed edges follow
/// the house style until their frames say otherwise.
struct RootFlowView: View {
	private enum Phase {
		case splash
		/// The account lock between the splash and Home (Codex review, PR #167).
		case locked
		case flow
		case main
	}

	@State private var phase = Phase.splash
	/// A signed-out phone starts at Create account again (C5, owner 2026-11-21); P13 had it start at 01 Welcome.
	@State private var stack: [FlowScreen] = [.createAccount]
	/// The next move's transition, committed a run-loop turn before the change it plays (move(_:_:); I-01).
	@State private var anim = FlowAnim.dissolve
	/// How the page on top arrived - what the entrance flags of Taste reveal and Permissions read. Set with the change
	/// itself, so a leaving page's last frame never sees the next move (M1, I-01).
	@State private var arrival = FlowAnim.dissolve
	/// Which page draws on top while a move plays (M1): one up for each forward move, one down for each back move
	/// (FlowAnim.zStep); the phases and the flow's page all read it.
	@State private var depthZ: Double = 0
	/// A pop of the flow is playing (R1, lead 2026-12-12; finish brief 5f, amending F-I2 for this stack too: "a double
	/// tap on Back goes back ONE page, as a native navigation bar does"): from where its removal lands until it has
	/// played out (popPage's completion), the page it uncovered ignores its on-screen Back and every other on-screen
	/// control that pops (pop; Create account's Back). A page a move brings in answers at once (move). 5J-R3 (lead,
	/// 2026-12-16; finish brief 5k, K1): the TOKEN of the pop that set the wait, not one flag - popPage's completion
	/// clears it only while it still holds that pop's own token, so an earlier pop's completion never ends a later pop's
	/// wait. nil = no wait; popPlaying reads it. "Answers at once" above is this wait's only: since K1 a touch waits for
	/// any move of this stack to play out (movesPlaying). Private wrapped state - not a memberwise argument.
	@State private var popWait: UUID? = nil
	/// K1 (owner, 2026-12-16: "Taps wait until any slide has finished, including a cancelled back swipe, in both apps";
	/// finish brief 5k): how many of this stack's moves are playing - a push or any other move (move), a pop (popPage),
	/// the shell's arrival (enterShell). Each adds one where it starts and takes it back in its own withAnimation
	/// completion, which SwiftUI fires exactly once (Apple's withAnimation page, read 2026-12-16), so it is 0 at rest;
	/// while it is above 0 no page takes a touch (the layer over body). Private wrapped state - not a memberwise argument.
	@State private var movesPlaying = 0
	/// The window's fit (StakWindow): the widths the moves travel - a phone column for the flow's pages, the frame for
	/// the phases. Private wrapped state - not a memberwise argument.
	@Environment(\.stakFit) private var fit
	/// Reduce Motion: the pushes become the 200 ms crossfade (M1; I-09). Private wrapped state - not a memberwise
	/// argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	/// A protected account re-locks when the app leaves the foreground (Codex
	/// review, PR #167): the gate sits OVER the tab shell, so the app-switcher
	/// snapshot shows the splash backdrop and unlocking returns to the same
	/// place. Mirrors android (LOCK pushed on ON_STOP, popped on unlock).
	/// On a phone that cannot ask no gate rises (F-I1): the app-switcher cover shows the same backdrop there (J2 of finish
	/// brief 5j; switcherCover).
	@State private var relocked = false
	/// Which raise of the re-lock's gate this is: one up each time `relocked` turns true, and the gate's identity
	/// (review of step 5e, 2026-11-22; I1 of finish brief 5e). Each raise is then a gate of its own - `asked` and
	/// `failed` clear, its `.task` run again. A re-lock can land inside the 350 ms of an unlock's dissolve (Control
	/// Center straight after Face ID - and, until F-I1 of finish brief 5f, each round of a phone that cannot ask), and if
	/// SwiftUI hands back the gate that is still fading out - which only a device can show - that gate's `asked` is
	/// already true: no prompt, no "Tap to unlock STAK" and a dead tap until the app has been to the background again.
	/// Kept here, in the host, as the sheets' leaving flags are (I3, G1): the gate's own state leaves with the gate.
	/// Private wrapped state - not a memberwise argument.
	@State private var lockRound = 0
	@Environment(\.scenePhase) private var scenePhase

	/// J2 (owner, 2026-12-16: "Hide it (Recommended)" - "The iPhone app covers its app-switcher picture the same way.";
	/// finish brief 5j, = A1 g of brief 5f): the app-switcher cover is up. On a phone that can ask, the gate rises as the
	/// scene leaves (the scene's onChange below), before the system takes the app switcher's picture, so the picture is the
	/// gate's splash; this stays false there. On a phone that cannot ask - no passcode - F-I1 raises no gate and the picture
	/// was the page: there, and only there, the cover stands in - while signed in with Account security on, the scene not
	/// active and no gate up. The raise's own terms, read the same way (the scene's phase, the shell up, `relocked`, the
	/// session, the account lock), with `LockGateView.canAsk` turned round and LAST, so the phone is asked only when
	/// everything else holds. Read in each render, so it is false the moment the scene is active again. Computed - not a
	/// memberwise argument.
	private var switcherCover: Bool {
		scenePhase != .active && phase == .main && !relocked && Session.shared.signedIn && UserProfile.shared.accountLock && !LockGateView.canAsk
	}

	/// A pop of the flow is playing (R1; popWait, with 5J-R3's token): what pop and Create account's Back ask. Computed -
	/// not a memberwise argument.
	private var popPlaying: Bool { popWait != nil }

	var body: some View {
		ZStack {
			switch phase {
			case .splash:
				SplashView {
					// Prototype: dissolve, ease out, 350ms. A returning user
					// (signed in before) goes straight to Home; a first-time
					// user is taken to create an account (user, 2026-08-23; restored by C5, owner 2026-11-21 - P13 had sent
					// it to 01 Welcome). P14 (owner pick, 2026-11-16): closed mid-flow, a signed-out phone comes back to the
					// step it stopped at with the stack beneath rebuilt (OnboardingDraft; Create account when nothing is
					// kept), its bar shown without filling. The stack is set before the phase changes.
					// Y1 (owner, 2026-11-22; finish brief 5d): signed in, the launch opens Home - its lock gate first when
					// Account security is on - and never the onboarding. The account exists from 09's Proceed, so an app
					// closed during 06 Preparing deck, the loader after it, opens Home in its first run and not 09 again
					// (the same mapping as android OnboardingFlow.launchRoutes, which its JVM tests hold).
					if !Session.shared.signedIn {
						OnboardingProgress.shown = nil
						stack = OnboardingDraft.shared.resumeStack()
					}
					// Z11 (lead, 2026-11-22; the twin of android's R10 - the owner's option 3 of 2026-11-21: "A cleaner
					// Splash -> Home. Background jobs (notifications, price checks) wait until Home has appeared instead
					// of competing with it"): when this dissolve brings the shell in - signed in, no lock - the shell's
					// start-up checks start once it has played out (shellArrived), not in the shell's first frame.
					let locked: Bool = Session.shared.signedIn && UserProfile.shared.accountLock
					let toShell: Bool = Session.shared.signedIn && !locked
					withAnimation(.easeOut(duration: 0.35), completionCriteria: .logicallyComplete) {
						phase = Session.shared.signedIn ? (locked ? .locked : .main) : .flow
					} completion: {
						if toShell { shellArrived() }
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
				.zIndex(depthZ)
			case .locked:
				// The unlock's 350 ms dissolve into the shell, whose start-up checks start once it has played out (Z11).
				LockGateView { unlockToShell() }
					.phoneColumn()
					// Its 350 ms dissolve fades the gate as one layer (M7 / I-05 of finish brief 5), on an iPhone too.
					.compositingGroup()
					// D18 (lead, 2026-11-21; review of round 4b): the lock gate arriving from the iPad splash does as the shell
					// and the flow do (SplashSideGround). Its two navy grounds - the column's and the gate's own splash
					// backdrop - otherwise fade one by one, so the ball inside the column left sooner than beside it; android's
					// LOCK page fades as one layer with navy across the frame already. The gate's own ball keeps its cut at
					// the column (D10). Nothing on an iPhone.
					.splashSideGround()
					.transition(.opacity)
					.zIndex(depthZ)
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
						// C5 (owner, 2026-11-21): Sign up beneath again - P13 had put 01 Welcome there.
						// M1 (owner, 2026-11-21): the back move, so the shell leaves to the right over Sign in. The
						// sign-out runs with the change (move), so the leaving shell's last frame is the signed-in one.
						move(.pushLeft) {
							Session.shared.signOut()
							stack = [.createAccount, .signIn]
							phase = .flow
							// F-I4 (lead, 2026-11-22; finish brief 5f): the session is over, and its lock with it. Only the
							// gate's own unlock cleared `relocked`, and a session can end under the gate - a live session that
							// stopped working while the gate rested on its retry line reaches this closure through the shell
							// beneath (MainTabsView, on AuthSession.ended). The flag then stayed set, and the next sign-in opened
							// Home under a gate asking for Face ID although that session's lock was off. Cleared with the change,
							// not ahead of it: the shell and its gate leave as last drawn, so the page beneath a gate is never
							// shown on the way out. Log out and the forced sign-out both end here.
							relocked = false
						}
					}, onAccountDeleted: {
						// The account is gone (Session.deleteAccount ran): Create account, dissolved in.
						// C5 (owner, 2026-11-21): Create account again - P13 had landed it on 01 Welcome.
						move(.dissolve) {
							stack = [.createAccount]
							phase = .flow
							// F-I4 (lead, 2026-11-22; finish brief 5f): as Log out's above - Delete account and the forced
							// delete (MainTabsView, on AuthSession.ended with the account gone) both end here, and the lock ends
							// with the session.
							relocked = false
						}
					}, locked: relocked)
						// G2 (lead, 2026-12-15; finish brief 5g - R5 of brief 5f; older than round 5): while the lock gate is
						// up the shell beneath it is hidden from VoiceOver - its pages, its tab bar, the Undo pill - so
						// none of the shell's OWN pages is read, and none can be worked, through a gate that only covers
						// the pixels. The gate is the modal element meanwhile (LockGateView), and the shell's escape
						// asks `locked` too (MainTabsView). The flag is the gate's own, so wherever the gate goes the shell is
						// readable in the same change: the unlock below, and Log out, Delete account and a session that ends
						// (the two closures above clear it as the shell leaves, and the page that follows was never hidden).
						// A cold start's gate has no shell beneath it, and `relocked` is false when its unlock brings the
						// shell in. Nothing drawn changes, and nothing changes without VoiceOver. Android: its LOCK route is
						// the only page up while it is locked.
						// What this modifier does not reach (review of step 5g, 2026-12-15, its finding 5G-R1; older than round
						// 5; read, never seen on a device): what the SYSTEM presents from the shell is drawn above this whole
						// view tree, the gate included, so neither the gate nor this modifier reaches it - the retake's Risk
						// style sheet (TasteRevealView's `.sheet`: it shows the account's risk style, and a row's tap writes a
						// new one), Edit profile's photo picker, a story's share sheet and its fullscreen player, and the
						// keyboard of a field that keeps the focus. One left open as the app left was still up over the gate
						// on the return, with VoiceOver or without. H1 (lead's ruling U1, 2026-12-15; finish brief 5h) closes
						// the two the app holds a flag for - the Risk style sheet and the photo picker (lockGateUp, below) -
						// and ends the editing where the gate is raised (the scene's onChange). STILL not covered (U1 c): a
						// story's share sheet and its fullscreen player - they show nothing of the account, the app holds no
						// flag for them, and a forced close of the player cannot be judged without a device. Android's picker
						// is composed by its page, which leaves the composition under LOCK (ui/onboarding/TasteRevealScreen.kt,
						// read 2026-12-15).
						.accessibilityHidden(relocked)
						// H1 (lead's ruling U1 a, 2026-12-15; finish brief 5h - 5G-R1 above): the gate's state goes down the
						// shell as an environment value, the same flag as the gate's own and the line above. The two pages
						// that hold the flag of something the system presents read it, and each clears its own flag when the
						// value turns true, with animations disabled: the retake's Risk style sheet (TasteRevealView's
						// showRisk) and Edit profile's photo picker (EditProfileView's showPhotoPicker). It is false wherever
						// no gate is up - Account security off, a phone that cannot ask (no raise below), the cold start's
						// gate (no shell beneath it) and the whole auth and onboarding flow, whose pages are never under this
						// modifier - so nothing changes there. After the unlock nothing reopens (U1 d): the user opens the
						// sheet again. Android brings its picker back after the unlock - its flag is saved state - and the
						// difference is accepted (U1 d). No initializer takes it: MainTabsView's `locked` stays the shell's own.
						.environment(\.lockGateUp, relocked)
					if relocked {
						// One column with navy across the whole frame, so the paired panes stay hidden (owner pick C).
						LockGateView { withAnimation(.easeOut(duration: 0.35)) { relocked = false } }
							// A gate of its own for each raise (lockRound; review of step 5e, 2026-11-22): a new id is a new
							// view, so its `asked` and `failed` start clear whatever SwiftUI does with the gate still leaving.
							.id(lockRound)
							.phoneColumn()
							// Its 350 ms dissolve fades the gate as one layer, its backdrop and its controls together (M7 /
							// I-05 of finish brief 5): the shell no longer shows through the gate's ball and buttons first.
							.compositingGroup()
							.transition(.opacity)
							// Above the shell, so the unlock's dissolve is not drawn under it (M1 keeps the lock gate's
							// dissolve; review of round 5, 2026-11-22): a view leaving a ZStack at its sibling's own zIndex of 0
							// goes beneath it, and the gate would have cut out in one frame. Nothing changes at rest.
							.zIndex(1)
					}
					// J2 (owner, 2026-12-16; finish brief 5j): the app-switcher cover of a phone that cannot ask
					// (switcherCover) - the gate's own backdrop, the 00 Splash, with no prompt, no text of the gate's and no
					// touch, opaque across the frame like the gate (one column, navy beside it). It comes in the update in
					// which the scene leaves the active state and goes in the one in which the scene is active again - the
					// scene's own phase change, which nothing here animates (no withAnimation, no implicit animation above
					// it) - and its transition is none, so it never fades in. Above the shell, beneath the gate's 1: by its
					// condition it is never up with a gate, and while a gate fades out on its unlock that gate stays on top.
					// Screenshots are taken while the scene is active, so they never show it. What the system presents above
					// the app's view tree stays above it, and nothing is closed or ended for it (review of step 5j, 5J-R1): the
					// gate's raise ends the editing and closes the Risk style sheet and the photo picker (H1: lockGateUp above,
					// the scene's onChange below), but over this cover the Risk style sheet, the photo picker, a share sheet, a
					// fullscreen video or a focused field's keyboard left open as STAK leaves still shows in the app switcher's
					// picture - the lead's to rule (5J-R2).
					if switcherCover {
						SplashView(onContinue: {})
							.phoneColumn()
							.allowsHitTesting(false)
							.accessibilityHidden(true)
							.transition(.identity)
							.zIndex(0.5)
					}
				}
				// While the iPad splash fades out, StakWindow's side clip is lifted for its glass ball: the shell keeps
				// the frame's own clip meanwhile (owner, 2026-11-21; SplashBleedGuard). Nothing on an iPhone.
				.splashBleedGuard()
				// Its dissolves - in from the splash and from 06 Preparing deck (the loader before Home since Y1 of
				// 2026-11-22; You're all set until then), out to Create account, and Reduce Motion's
				// crossfades - fade the shell as one layer (M7 / I-05 of finish brief 5), on an iPhone too; on an iPad
				// SplashSideGround below groups it as well. Inside SplashSideGround, so its navy bands stay outside the group.
				.compositingGroup()
				// D18 (lead, 2026-11-21): Splash -> Home on an iPad - the shell covers the navy beside its column while the
				// splash bleeds and fades in as one layer, so the ball beside the column fades as it does inside it
				// (SplashSideGround; outside the guard's clip, inside the transition). Nothing on an iPhone.
				.splashSideGround()
				// The whole frame moves (M1): sign in brings it in from the right over the flow, log out takes it out to
				// the right over Sign in (depthZ).
				.transition(anim.transition(width: fit.frameWidth, reduce: reduceMotion))
				.zIndex(depthZ)
			case .flow:
				ZStack {
					screen(for: stack.last ?? .createAccount)
						// A dissolve (Sign up <-> Sign in, Profile setup into the loader - 06 Preparing deck, Y1 of
						// 2026-11-22 - and Reduce Motion's pushes) fades each page as one layer (M7 / I-05 of finish brief 5).
						.compositingGroup()
						// Each page is one phone column wide (M1: in from the right over the leaving page going forward,
						// out to the right over the page beneath going back).
						.transition(anim.transition(width: fit.columnWidth, reduce: reduceMotion))
						.zIndex(depthZ)
				}
				// The auth and onboarding pages slide inside one phone column (owner pick C, 2026-11-16).
				.phoneColumn()
				// The flow's own dissolves as a phase (in from the splash, out into the shell) as one layer too (I-05).
				.compositingGroup()
				// D18 (lead, 2026-11-21): Create account (01 Welcome until C5), a resumed step or Set a new password arriving from the iPad splash
				// does as the shell does (SplashSideGround): on a one-column iPad this page's navy also stops at the
				// column, so its fade showed the same band at the column's edge. Nothing on an iPhone.
				.splashSideGround()
				.transition(anim.transition(width: fit.frameWidth, reduce: reduceMotion))
				.zIndex(depthZ)
			}
		}
		// K1 (owner, 2026-12-16: "Taps wait until any slide has finished, including a cancelled back swipe, in both apps";
		// finish brief 5k): while one of this stack's moves plays (movesPlaying) - a push, a pop, a sign-in bringing the
		// shell in, Log out or Delete account taking it out - no page takes a touch: this clear layer over every phase
		// takes it, and it does nothing (refused, not queued). Over the phases, not inside them, so a page that is leaving
		// is covered too and the phases' zIndex (depthZ) never matters. Off at rest: touches work again the moment the
		// last move has played out. Never while the re-lock gate is up (`relocked`): the gate sits inside the shell's
		// phase, and its "Tap to unlock STAK" answers whatever plays beneath it. The cold start's gate has no move of
		// this stack (the splash's dissolve and unlockToShell are not counted), nor the switcher cover; the shell's own
		// moves have their own layer (MainTabsView). Nothing drawn: rest poses never change.
		.overlay {
			Color.clear
				.contentShape(Rectangle())
				.ignoresSafeArea()
				.allowsHitTesting(movesPlaying > 0 && !relocked)
				.accessibilityHidden(true)
		}
		.onChange(of: scenePhase) { _, next in
			// Leaving the active state locks a protected account at once - .inactive too
			// (Control Center, the app switcher, a system interruption), so the promise
			// "authenticate whenever you come back" holds (Codex review, PR #167). The
			// gate's own Face ID prompt also makes the scene inactive: relocked is
			// already true then, so nothing is raised until the unlock clears it.
			// Once per raise (review of step 5e, 2026-11-22; I1): `!relocked` keeps a gate that is up - asking, or
			// resting on its retry line - the gate it is, and lockRound gives each new raise a gate of its own.
			// F-I1 (lead, 2026-11-22; finish brief 5f - the twin of android's A1 b, whose AccountLock.relocks ends in
			// canAsk): only on a phone that can ask - a passcode, Face ID or Touch ID (LockGateView.canAsk, the gate's
			// own check). With nothing to ask with no gate is raised, so a return never flashes the splash: the gate
			// used to go up at every change away from active and pass straight through, fading out over the unlock's
			// 350 ms on every return (every Simulator until Face ID is enrolled). The LAST term, so the phone is asked
			// only when a gate would otherwise go up. J2 (finish brief 5j): on such a phone the app switcher's picture is
			// covered all the same, by the body's switcherCover - no gate, no prompt, gone the moment the scene is active.
			if next != .active, phase == .main, !relocked, Session.shared.signedIn, UserProfile.shared.accountLock, LockGateView.canAsk {
				lockRound += 1
				relocked = true
				// H1 (lead's ruling U1 b, 2026-12-15; finish brief 5h - the review of step 5g's 5G-R1; older than round 5):
				// editing ENDS at the raise. A field left focused kept its keyboard, which the system draws above the
				// gate as it does a sheet, so what was typed over the lock went into the page beneath it - the buy and
				// sell tickets' Custom amount, News's search, Edit profile's fields, Set a new password's. Whatever holds
				// the first-responder status gives it up here: UIKit hands an action sent to no target to the first
				// responder, and resignFirstResponder is every responder's own (Apple's UIApplication and UIResponder
				// pages, read 2026-12-15). The keyboard goes down as the gate goes up. The typed text stays where it is
				// and nothing is submitted: no field of the app has a submit action, and none acts on losing the focus
				// (a @FocusState reads false, no more). Here only with a raise, so never with Account security off or on
				// a phone that cannot ask; under a gate that is already up the arm below ends it again. After
				// the unlock the keyboard stays down until its field is tapped again. The answer - whether a responder
				// took it - is not needed. Android: the page under LOCK leaves the composition, its field with it (read
				// in navigation/StakNavHost.kt, not seen: its keyboard is the next PIN walk's to look at).
				_ = UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
			} else if relocked {
				// H1 again, under a gate that is ALREADY up (review of step 5h, 2026-12-15; the same ruling U1 b - "the
				// keyboard of a field left focused must not stay up over the lock"). The line above runs before the two
				// pages close what they hold: their onChange of lockGateUp lands an update later. And when a presentation
				// closes, UIKit can hand the keyboard back to the field that held it before the presentation came up - Edit
				// profile's name field with the photo picker opened over it (the avatar's tap does not end the editing).
				// That is UIKit's own habit, not seen on a device here. So every later change of the scene's phase that
				// finds the gate up ends the editing once more - on the way into the background, on the way back, around
				// the gate's own Face ID sheet - and a keyboard handed back under the gate does not stay there. Only while
				// a gate is up (`relocked`: the block above is skipped then); with nothing focused it does nothing. Not
				// reached: a field that takes the focus under a gate after the last such change (a link that lands on News
				// with a search left open - the lead's to rule).
				_ = UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
			}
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
		// Signed out only (Y1 with X1; review of round 5, 2026-11-22): since Y1 the flow holds one signed-in page, 06
		// Preparing deck, the loader after 09's Proceed (and, for a moment, a sign-in on its way into the shell). A
		// link that arrived then was pushed over the loader, whose hand-over to Home replaced it a moment later, so the
		// link was lost; android keeps it (StakNavHost.kt: the loader's onDone waits while Set a new password is on
		// top). It waits for the shell now, as a signed-in link does everywhere else, and opens over Home with the
		// signed-in page's own Saved and Sign in (MainTabsView). Not the flow's page over the loader: its Saved signs
		// the persona in, which would replace the account just made.
		// The app links (owner, 2026-11-15; round 2 spec stage 3) - stak://news/{storyId}, stak://discover,
		// stak://stock/{symbol} - wait in DeepLinks for the tab shell (signed in only), which opens them after
		// the splash and the lock.
		.onOpenURL { url in
			if DeepLinks.isReset(url) {
				if phase == .flow, !Session.shared.signedIn { push(.setPassword, .pushRight) } else { DeepLinks.shared.pendingReset = true }
			} else if let link = DeepLinks.appLink(url) {
				DeepLinks.shared.open(link)
			}
		}
		.background(StakColors.bg.ignoresSafeArea())
	}

	/// A page that is already on top is not pushed a second time (lead, 2026-11-22; finish brief 5e, I3 - the twin of
	/// android's launchSingleTop on the onboarding's own pushes, A5 b): since M1 a push takes its spring to cover the
	/// page beneath, and the change lands a run-loop turn after the tap (move), so a double tap on a Continue button
	/// appended the next page twice - one page on screen, and a Back that seemed to do nothing. Checked now, for a tap
	/// on a page that has already been left, and again when the change lands, for two taps inside one turn.
	private func push(_ screen: FlowScreen, _ a: FlowAnim) {
		guard stack.last != screen else { return }
		move(a) {
			guard stack.last != screen else { return }
			stack.append(screen)
		}
	}

	/// Every on-screen Back of the flow that pops, and its other on-screen controls that pop - Sign in's Create account
	/// link, Forgot password's "Remembered it? Sign in". R1 (lead, 2026-12-12; finish brief 5f): not while a pop is
	/// playing (popPlaying). The page that pop has just uncovered is drawn with its own Back circle in the same corner, so
	/// the second tap of a double tap on Back was that page's Back and took a second page off; it waits until the pop has
	/// played out now. Android's twin is F-A1 with R1 (its pages wait for the NavHost to settle).
	private func pop(_ a: FlowAnim = .pushLeft) {
		guard !popPlaying else { return }
		popPage(a)
	}

	/// One page off the flow's stack on the move `a`, moved as move moves (I-01, M1): committed now, the removal a
	/// run-loop turn later inside the move's animation, with `arrival` and the zIndex step. The removal takes the page
	/// that was on top when it was asked for, and only while that page is still on top with another beneath it, so two
	/// pops handed over in one turn take one page (R1). From that landing until the move has played out (its completion)
	/// popPlaying is set; a refused landing sets nothing and changes nothing, and the completion always runs once, so the
	/// wait cannot outlive the move. Called by pop, and directly by the verification page's answer that the account is
	/// gone (onAccountGone): a server's answer, not a control, so no wait holds it.
	/// 5J-R3 and K1 (lead, 2026-12-16; finish brief 5k): the landing sets the wait to a token of its own and the completion
	/// clears it only while it still holds that token; and the landing counts as a move until that completion
	/// (movesPlaying), so no page takes a touch meanwhile.
	private func popPage(_ a: FlowAnim) {
		let leaving: FlowScreen? = stack.last
		anim = a
		DispatchQueue.main.async {
			guard stack.count > 1, stack.last == leaving else { return }
			let token: UUID = UUID()
			popWait = token
			movesPlaying += 1
			withAnimation(a.timing(reduce: reduceMotion), completionCriteria: .logicallyComplete) {
				depthZ += a.zStep
				arrival = a
				stack.removeLast()
			} completion: {
				// Its own wait only (5J-R3): a move since the landing has ended it, or a later pop's landing holds another.
				if popWait == token { popWait = nil }
				movesPlaying -= 1
			}
		}
	}

	/// Every animated move of the flow and of the phases (I-01 and M1 of finish brief 5; owner ruling 2026-11-21): the
	/// move is committed now and the change runs one run-loop turn later, inside the move's animation. SwiftUI takes a
	/// leaving page's transition from its last render, so the leaving page has to have rendered this move first, or it
	/// would leave by the previous move's edge (MainTabsView.pop does the same). With the change go `arrival` (what the
	/// arriving page's entrance reads) and the zIndex step: the arriving page draws on top going forward and under the
	/// leaving page going back. R1 (lead, 2026-12-12; finish brief 5f): a pop is written out in popPage, which needs the
	/// move's completion; every move left here brings a page in or ends the session, so where it lands it ends a playing
	/// pop's wait (popPlaying) - "a push ends the rest".
	private func move(_ a: FlowAnim, _ change: @escaping () -> Void) {
		anim = a
		DispatchQueue.main.async {
			popWait = nil
			// K1 (finish brief 5k): no page takes a touch until this move has played out - its completion, which comes at
			// once when the change moves nothing.
			movesPlaying += 1
			withAnimation(a.timing(reduce: reduceMotion), completionCriteria: .logicallyComplete) {
				depthZ += a.zStep
				arrival = a
				change()
			} completion: {
				movesPlaying -= 1
			}
		}
	}

	/// The tab shell arrives from the flow, moved as move moves it (I-01, M1): a sign-in, a verified returning account
	/// and a saved new password push it in, and 06 Preparing deck dissolves into it (Y1, 2026-11-22). Z11 (lead,
	/// 2026-11-22; the twin of android's R10, the owner's option 3 of 2026-11-21): the shell's start-up checks start
	/// when this move has played out (shellArrived) - for the move that brought the shell in only, so a second tap
	/// during it starts no second round.
	private func enterShell(_ a: FlowAnim) {
		anim = a
		DispatchQueue.main.async {
			let brings: Bool = phase != .main
			// K1 (finish brief 5k): the shell's arrival is a move of this stack - no page takes a touch until it has played out.
			movesPlaying += 1
			withAnimation(a.timing(reduce: reduceMotion), completionCriteria: .logicallyComplete) {
				depthZ += a.zStep
				arrival = a
				phase = .main
			} completion: {
				movesPlaying -= 1
				if brings { shellArrived() }
			}
		}
	}

	/// The cold start's lock gate opens: its 350 ms dissolve into the shell, as before, and the shell's start-up
	/// checks once it has played out (Z11; shellArrived).
	private func unlockToShell() {
		let brings: Bool = phase != .main
		withAnimation(.easeOut(duration: 0.35), completionCriteria: .logicallyComplete) {
			phase = .main
		} completion: {
			if brings { shellArrived() }
		}
	}

	/// The move that showed the tab shell has played out: the Splash -> Home dissolve, the lock gate's, a sign-in's
	/// push or the loader's dissolve. Z11 (lead, 2026-11-22; the twin of android's R10 - the owner's option 3 of
	/// 2026-11-21, "All of them": "A cleaner Splash -> Home. Background jobs (notifications, price checks) wait until
	/// Home has appeared instead of competing with it"): the shell's start-up checks start here. MainTabsView's
	/// onAppear started them in the shell's first frame, inside that move; what each one does is unchanged, and the
	/// notification prompt now opens over Home. Nothing starts when the shell has gone again meanwhile. Android:
	/// MainShell waits for its NavHost to settle, and StakRoot's ON_START work for a frame (navigation/StakNavHost.kt).
	private func shellArrived() {
		guard phase == .main else { return }
		// The first launch after sign-in asks the phone once per account while notifications are on
		// (owner, 2026-11-15; round 2 spec stage 3).
		SystemNotifier.askOnFirstLaunch()
		// The shell is up after a launch, the lock or a sign-in: a price-move check that adds inbox rows only
		// (round 2 spec stage 4).
		PriceMoves.checkInForeground()
		// ...and a live account's standing (finish brief 2, I3): League reads it again on each return to the
		// foreground, which a cold launch is not - the app showed the last kept figures until Simulate opened.
		// Android's ON_START reads it at a cold start too (StakRoot). Nothing runs for the persona or a local account.
		League.shared.refreshMe()
	}

	@ViewBuilder
	private func screen(for screen: FlowScreen) -> some View {
		switch screen {
		case .createAccount:
			CreateAccountView(
				// The authored edge: the back circle opens 01 Welcome with the house back push. C5 (owner, 2026-11-21)
				// restores it with the account step's place before the onboarding (P13's pop to Your plan is gone).
				// R1 (lead, 2026-12-12; finish brief 5f): an on-screen Back, so not while a pop is playing - Sign in's Back
				// uncovers this page, and the second tap of a double tap went on to 01 Welcome.
				onBack: { if !popPlaying { push(.welcome, .pushLeft) } },
				// Google and Apple go on to 01 Welcome, as authored (C5; P13 had sent them to 08 Permissions).
				onCreateAccount: { push(.welcome, .pushRight) },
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
					// The guard again when the push lands, a run-loop turn later (move; I-01, M1): a tap that left
					// the page in between wins, as it did when the push was immediate.
					move(.pushRight) {
						guard !LiveConfig.available || stack.last == .createAccount else { return }
						// Not twice (lead, 2026-11-22; finish brief 5e, I3 - A5 b's twin, as push refuses a page already on
						// top): without the live config the tap itself calls this, so a double tap on Create account's
						// button landed two verification pages (android's push here is launchSingleTop).
						let page: FlowScreen = .verifyEmail(email: email)
						guard stack.last != page else { return }
						stack.append(page)
					}
				},
				// Shared league (finish brief 2, A5/I9; live config only): this phone's own pending sign-up, picked up
				// again with its address already verified, goes on as the verification page continues a verified new
				// account - 01 Welcome, with the house forward push (the pills' edge above; C5, owner 2026-11-21 - P13
				// had 08 Permissions). Only while Create account is still on top, as onVerifyEmail - checked again when
				// the push lands (move; I-01, M1).
				onAccountVerified: {
					guard stack.last == .createAccount else { return }
					move(.pushRight) {
						guard stack.last == .createAccount else { return }
						stack.append(.welcome)
					}
				}
			)
			.id(FlowScreen.createAccount)
		case .verifyEmail(let email):
			EmailVerificationView(
				email: email,
				onBack: { pop() },
				// "Yes" -> the investor quiz starts at 01 Welcome; the verification page
				// leaves the stack so Back from 01 lands on Create account as before.
				// C5 (owner, 2026-11-21): 01 Welcome again - P13 (2026-11-16; onboarding plan L1) had sent a verified new
				// account on to 08 Permissions, the quiz being done by then.
				onVerified: {
					// P1 (onboarding review, 2026-11-16): a verified page holds 300 ms before this runs. A new account that
					// left it with Back meanwhile stays where Back took it, instead of a second removal taking Create account out
					// from under 01 Welcome (android, whose page scope lives through its own 300 ms exit, opens 01 Welcome
					// over Create account there: the exit-window class finish brief 3 accepts).
					if !Session.shared.signedIn, stack.last != screen { return }
					// Shared league (2026-11-16; design 10.3): a returning account verified from Sign in is signed in
					// by now (LiveAuth) - Home Main, as Sign in goes; a new account carries on with onboarding. Both the
					// forward move (M1, through move; the shell's arrival through enterShell, Z11).
					if Session.shared.signedIn {
						enterShell(.pushRight)
						return
					}
					move(.pushRight) {
						// P1's guard again when the change lands, a run-loop turn later (move; I-01, M1): a Back that
						// landed in between wins, so no second removal takes Create account out from under 01 Welcome.
						guard stack.last == screen else { return }
						stack.removeLast()
						stack.append(.welcome)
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
					// Through popPage, not pop (R1, lead 2026-12-12; finish brief 5f): a server's answer, not a control, so a
					// playing pop's wait never holds it - held, this page would stay with its button gated.
					popPage(.pushLeft)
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
					// M1: the forward move - Home comes in from the right over Sign in.
					enterShell(.pushRight)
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
					enterShell(.pushRight)
				},
				// "Changed your mind? Sign in" - the sign-in page becomes the root (its Back re-opens Sign up).
				// C5 (owner, 2026-11-21): Create account beneath Sign in again - P13 had put 01 Welcome there.
				// I2 (lead, 2026-11-22; finish brief 5e): Sign in arrives by M1's forward push, in from the right over this
				// page - as on android, where this edge is the NavHost's default push (StakNavHost.kt, SET_PASSWORD's
				// onSignIn). It was a 350 ms dissolve here: it is a forward link, and no frame authors a dissolve for it.
				onSignIn: {
					move(.pushRight) { stack = [.createAccount, .signIn] }
				}
			)
			.id(FlowScreen.setPassword)
		case .welcome:
			// C5 (owner, 2026-11-21): "Get started" only, as authored - P13's "Already have an account? Sign in" row left
			// with it (Create account, before the onboarding again, carries the Sign in link).
			IntroView { push(.brandPicks, .pushRight) }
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
				// C1 (owner, 2026-11-21: "remove this page i dont want it in the onboarding process"): the practice goes
				// straight on to 04 Goal again - P6's Quick check page is gone.
				onContinue: { push(.goal, .pushRight) }
			)
			.id(FlowScreen.swipeTutorial)
		case .goal:
			GoalView(
				onBack: { pop() },
				onContinue: { push(.risk, .pushRight) }
			)
			.id(FlowScreen.goal)
		case .risk:
			RiskView(
				onBack: { pop() },
				// Y1 (owner, 2026-11-22, on 05 Risk and 07 Taste reveal: "both should be next to each other"): Continue
				// opens the reveal directly, with the forward push (M1). The loader that sat between them is the
				// hand-over to Home now (.preparingDeck, below 09 Profile setup).
				onContinue: { push(.tasteReveal, .pushRight) }
			)
			.id(FlowScreen.risk)
		case .tasteReveal:
			TasteRevealView(
				onBack: { pop() },
				// C2 (owner, 2026-11-21: "remove this page i dont want it in the onboarding process"): "Let's go!" opens
				// 08 Permissions again - P8's Your plan left the onboarding, and with C5 no account page follows the reveal.
				onLetsGo: { push(.permissions, .pushRight) },
				// The entrance - the reveal's own motion, kept (Y1) - plays when 05 Risk's Continue pushes the reveal in or
				// a relaunch resumes it (until Y1 of 2026-11-22 the loader dissolved it in); Back from 08
				// Permissions (pop, .pushLeft) shows it settled - the stack re-creates the page. Read from `arrival`,
				// which changes with the stack, so the page's last frame before it leaves is unchanged (M1, I-01).
				entrance: arrival != .pushLeft
			)
			.id(FlowScreen.tasteReveal)
		case .plan:
			// C2 (owner, 2026-11-21): Your plan is out of the onboarding - nothing here pushes it, and a draft kept at it
			// resumes at 08 Permissions (OnboardingDraft). The case stays for Profile · Taste & risk's Daily goal
			// "Change" (QuizRetakeFlow), and this switch has no default: shown here, it would go on where the reveal goes.
			PlanView(onBack: { pop() }, onContinue: { push(.permissions, .pushRight) })
				.id(FlowScreen.plan)
		case .permissions:
			PermissionsView(
				onBack: { pop() },
				onContinue: { push(.profileSetup, .pushRight) },
				// The reminder preview drops in when Permissions arrives forward; Back from Profile setup shows it in place.
				// Read from `arrival`, as Taste reveal's.
				entrance: arrival != .pushLeft
			)
			.id(FlowScreen.permissions)
		case .profileSetup:
			ProfileSetupView(
				onBack: { pop() },
				// Prototype: "Proceed to home" → Home first run, Push Right.
				onProceed: {
					// NAV-3's twin (lead, 2026-11-22; finish brief 5e, I3 - android's review fix of the same day): only
					// while 09 Profile setup is the page on top and its account has not been made yet. A second tap
					// during the 350 ms dissolve into 06 - or in the turn before the change lands (move) - ran Proceed
					// again: for a live sign-up the second Session.signIn(demo: false) found no pending sign-up left
					// (LiveAuth.takeVerifiedSignUp forgets it), went on as a local account and cleared the live session the
					// first call had just made. A single tap is unchanged: nobody is signed in on this page before Proceed.
					guard stack.last == .profileSetup, !Session.shared.signedIn else { return }
					// Account created = a NEW account, empty until the user saves
					// and buys (product audit, 2026-09-05); remembered across launches.
					// The account call stays as it is and runs first (a live sign-up becomes its live account in
					// Session.signIn): the onboarding completes here, at Proceed, with the same writes at the same moment
					// as when Proceed opened You're all set (P11, 2026-11-16). Y1 (owner, 2026-11-22: "then loading state
					// to the home section"; "replace it with the loading section that on figma design"): then 06
					// Preparing deck, dissolved in (350 ms), where that page was.
					Session.shared.signIn(demo: false)
					push(.preparingDeck, .dissolve)
				}
			)
			.id(FlowScreen.profileSetup)
		case .preparingDeck:
			// Y1 (owner, 2026-11-22): Figma's own loader (1554:8998 / 1:634) is the hand-over to Home. It holds its
			// authored 1800 ms, then Home first run dissolves in (350 ms), as the removed You're all set handed over.
			// It is only the timed loader: the account exists by now, so nothing is recorded for it and it is never
			// resumed - an app closed here opens Home, first run pending (Session), never 09 again. It shows no back
			// control, as authored, and nothing in this flow goes back from it; android swallows its system Back.
			PreparingDeckView {
				enterShell(.dissolve)
			}
			.id(FlowScreen.preparingDeck)
		}
	}
}

/// The account lock's gate is up over the tab shell - RootFlowView's `relocked`, handed down the shell (H1 of finish
/// brief 5h; lead's ruling U1 a, 2026-12-15, on the review of step 5g's finding 5G-R1). What the system presents from
/// the shell - a `.sheet`, the photo picker - is drawn above the app's whole view tree, the gate included, so a page
/// that holds the flag of such a presentation reads this and clears its flag when it turns true: TasteRevealView's
/// Risk style sheet and EditProfileView's photo picker. False by default, which is what every view outside the shell
/// reads - the auth and onboarding flow, the cold start's gate - and false in the shell whenever no gate is raised.
private struct LockGateUpKey: EnvironmentKey {
	static let defaultValue: Bool = false
}

extension EnvironmentValues {
	/// The lock gate is up over the shell this view sits in (LockGateUpKey). A view reads it as
	/// `@Environment(\.lockGateUp) private var lockGateUp`; RootFlowView alone sets it.
	var lockGateUp: Bool {
		get { self[LockGateUpKey.self] }
		set { self[LockGateUpKey.self] = newValue }
	}
}
