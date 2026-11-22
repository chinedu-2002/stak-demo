import Foundation

/// The onboarding kept on the phone (owner pick P14, 2026-11-16: "all"): the answers given so far and the step on
/// screen, so an app closed mid-flow resumes where it stopped (RootFlowView rebuilds the stack under that step at the
/// splash). UserDefaults keys `stak.onb.*`, never StakStore: while signed out StakStore's prefix is the persona's
/// "demo.", and a draft written there would land in the persona's bucket. Written only while signed out and never
/// during a quiz retake; restored by Session's init while signed out (before applyAccount, reading no
/// Session.shared); cleared by every sign-in (signIn, signInLive) and by signOut, which Delete account runs. The
/// answers are also written to UserProfile where they always were, so the sign-in persists them as before. Not kept
/// (as in the prototype): the display name typed on Profile setup, passwords, the photo, the Create account form.
/// Not observed - views read it once. Mirrors android ui/onboarding/OnboardingDraft.kt.
final class OnboardingDraft {
	static let shared = OnboardingDraft()

	private enum Key {
		static let step = "stak.onb.step"
		static let picks = "stak.onb.picks"
		static let goal = "stak.onb.goal"
		static let risk = "stak.onb.risk"
		static let dailyGoal = "stak.onb.dailyGoal"
		static let practiceSwiped = "stak.onb.practiceSwiped"
		static let practiceSaved = "stak.onb.practiceSaved"
		static let practiceTouched = "stak.onb.practiceTouched"
		static let practiceGlowed = "stak.onb.practiceGlowed"
		static let practiceLine = "stak.onb.practiceLine"
		static let quickChoice = "stak.onb.quickChoice"
		static let quickChecked = "stak.onb.quickChecked"
		static let email = "stak.onb.email"
		static let notif = "stak.onb.notif"
		static let lock = "stak.onb.lock"
		static let heroLanded = "stak.onb.heroLanded"

		static let all: [String] = [
			step, picks, goal, risk, dailyGoal, practiceSwiped, practiceSaved, practiceTouched, practiceGlowed,
			practiceLine, quickChoice, quickChecked, email, notif, lock, heroLanded
		]
	}

	private var d: UserDefaults { .standard }

	/// The onboarding step on screen (FlowScreen.draftStep); nil = none recorded.
	var step: String? {
		get { d.string(forKey: Key.step) }
		set { d.set(newValue, forKey: Key.step) }
	}

	/// 02 Brand picks, on Continue.
	var picks: Set<String> {
		get { Set(d.stringArray(forKey: Key.picks) ?? []) }
		set { d.set(Array(newValue).sorted(), forKey: Key.picks) }
	}

	/// 04 Goal's card, on Continue; -1 = not answered.
	var goal: Int {
		get { d.object(forKey: Key.goal) as? Int ?? -1 }
		set { d.set(newValue, forKey: Key.goal) }
	}

	/// 05 Risk's card, on Continue and from the reveal's Risk style sheet; -1 = not answered. The risk style is derived
	/// from it on restore (TasteModel.riskStyle).
	var risk: Int {
		get { d.object(forKey: Key.risk) as? Int ?? -1 }
		set { d.set(newValue, forKey: Key.risk) }
	}

	/// Your plan's daily goal (4, 8 or 12), on Continue; 0 = not chosen.
	var dailyGoal: Int {
		get { d.object(forKey: Key.dailyGoal) as? Int ?? 0 }
		set { d.set(newValue, forKey: Key.dailyGoal) }
	}

	/// 03 Practice: committed swipes, saved symbols, the first touch, the one-time Continue glow and the line said.
	var practiceSwiped: Int {
		get { d.object(forKey: Key.practiceSwiped) as? Int ?? 0 }
		set { d.set(newValue, forKey: Key.practiceSwiped) }
	}

	var practiceSaved: Set<String> {
		get { Set(d.stringArray(forKey: Key.practiceSaved) ?? []) }
		set { d.set(Array(newValue).sorted(), forKey: Key.practiceSaved) }
	}

	var practiceTouched: Bool {
		get { d.bool(forKey: Key.practiceTouched) }
		set { d.set(newValue, forKey: Key.practiceTouched) }
	}

	var practiceGlowed: Bool {
		get { d.bool(forKey: Key.practiceGlowed) }
		set { d.set(newValue, forKey: Key.practiceGlowed) }
	}

	var practiceLine: String {
		get { d.string(forKey: Key.practiceLine) ?? "" }
		set { d.set(newValue, forKey: Key.practiceLine) }
	}

	/// The Quick check: the row chosen (-1 = none) and whether Check was tapped (one try).
	var quickChoice: Int {
		get { d.object(forKey: Key.quickChoice) as? Int ?? -1 }
		set { d.set(newValue, forKey: Key.quickChoice) }
	}

	var quickChecked: Bool {
		get { d.bool(forKey: Key.quickChecked) }
		set { d.set(newValue, forKey: Key.quickChecked) }
	}

	/// The address the email path's verification page was opened for; "" = none.
	var email: String {
		get { d.string(forKey: Key.email) ?? "" }
		set { d.set(newValue, forKey: Key.email) }
	}

	/// 08 Permissions' answers once continued; nil = not answered yet.
	var notif: Bool? {
		get { d.object(forKey: Key.notif) as? Bool }
		set { d.set(newValue, forKey: Key.notif) }
	}

	var lock: Bool? {
		get { d.object(forKey: Key.lock) as? Bool }
		set { d.set(newValue, forKey: Key.lock) }
	}

	/// 01 Welcome's hero has played its land: a return or a resume shows it at rest.
	var heroLanded: Bool {
		get { d.bool(forKey: Key.heroLanded) }
		set { d.set(newValue, forKey: Key.heroLanded) }
	}

	/// RootFlowView's stack changed while signed out: the step on top is kept. A stack that holds Sign in (its
	/// Forgot password, Check email, Set password, and a returning account's verification page above it) records
	/// nothing - those are not onboarding.
	func record(_ stack: [FlowScreen]) {
		guard !stack.contains(.signIn), let top = stack.last, let id = top.draftStep else { return }
		step = id
	}

	/// The splash, signed out: the stack to show - 01 Welcome when nothing is kept, else the flow in order up to the
	/// stored step (Welcome, Brand picks, Practice, Quick check, Goal, Risk, Taste reveal, Your plan, Create account,
	/// then the email path's verification page, or Permissions and Profile setup). A verification step with no
	/// stored address stops at Create account.
	func resumeStack() -> [FlowScreen] {
		guard let step else { return [.welcome] }
		let order: [(String, FlowScreen)] = [
			("welcome", .welcome), ("brand_picks", .brandPicks), ("swipe_tutorial", .swipeTutorial),
			("quick_check", .quickCheck), ("goal", .goal), ("risk", .risk), ("taste_reveal", .tasteReveal),
			("plan", .plan), ("create_account", .createAccount)
		]
		var stack: [FlowScreen] = []
		for (id, screen) in order {
			stack.append(screen)
			if id == step { return stack }
		}
		switch step {
		case "verify_email":
			let address = email
			if address.isEmpty { return stack }
			let verify: [FlowScreen] = [FlowScreen.verifyEmail(email: address)]
			return stack + verify
		case "permissions":
			let rest: [FlowScreen] = [FlowScreen.permissions]
			return stack + rest
		case "profile_setup":
			let rest: [FlowScreen] = [FlowScreen.permissions, FlowScreen.profileSetup]
			return stack + rest
		default:
			return [.welcome]
		}
	}

	/// Session's init while signed out (P14): the kept answers go back into UserProfile, as the flow left them. Reads
	/// no Session.shared (the static-init re-entry rule) - hence the parameter.
	func restore(signedIn: Bool) {
		guard !signedIn, step != nil else { return }
		let p = UserProfile.shared
		p.brandPicks = picks
		p.goal = goal
		p.risk = risk
		if risk >= 0 { p.riskStyle = TasteModel.riskStyle(risk) }
		p.dailyGoal = dailyGoal
		if !email.isEmpty { p.email = email }
		if let notif { p.notificationsOn = notif }
		if let lock { p.accountLock = lock }
	}

	/// Every sign-in and sign-out: the draft goes (keys and all).
	func clear() {
		for key in Key.all { d.removeObject(forKey: key) }
	}

	private init() {}
}

extension FlowScreen {
	/// The P14 step id this screen records (onboarding plan section 1); nil = records nothing. The loader records the
	/// reveal it hands over to.
	var draftStep: String? {
		switch self {
		case .welcome: return "welcome"
		case .brandPicks: return "brand_picks"
		case .swipeTutorial: return "swipe_tutorial"
		case .quickCheck: return "quick_check"
		case .goal: return "goal"
		case .risk: return "risk"
		case .preparingDeck: return "taste_reveal"
		case .tasteReveal: return "taste_reveal"
		case .plan: return "plan"
		case .createAccount: return "create_account"
		case .verifyEmail: return "verify_email"
		case .permissions: return "permissions"
		case .profileSetup: return "profile_setup"
		case .signIn, .forgotPassword, .checkEmail, .setPassword, .allSet: return nil
		}
	}
}
