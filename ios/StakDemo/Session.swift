import SwiftUI
import UIKit

/// Persisted sign-in state (user, 2026-08-23): a user who already signed
/// in is not asked to sign in again - the splash goes straight to Home;
/// a first-time user is taken to create an account. Backed by
/// UserDefaults until the real auth backend lands (then this is the
/// seam that holds the token + the profile it returns). Mirrors android
/// ui/Session.kt.
final class Session: ObservableObject {
	static let shared = Session()

	private static let keySignedIn = "stak.signedIn"
	private static let keyName = "stak.displayName"
	private static let keyRisk = "stak.riskStyle"
	/// Legacy: earlier builds kept the photo bytes here; read once and moved
	/// to the photo file (see loadPhoto).
	private static let keyPhoto = "stak.photoData"
	private static let keyDemo = "stak.demoAccount"
	private static let keyPicks = "stak.brandPicks"
	private static let keyGoal = "stak.goalAnswer"
	private static let keyRiskAnswer = "stak.riskAnswer"
	private static let keyNotif = "stak.notificationsOn"
	private static let keyLock = "stak.accountLock"
	private static let keyPrefs = "stak.prefs"
	private static let keyJoined = "stak.joined"
	private static let keyFirstRun = "stak.firstRunPending"
	private static let keyHandle = "stak.handle"
	private static let keyEmail = "stak.email"
	/// Your plan's daily goal (P9, owner pick 2026-11-16). Mirrors android Session KEY_DAILY_GOAL.
	private static let keyDailyGoal = "stak.dailyGoal"
	/// The uid of the last live account on this phone (shared league, 2026-11-16; design 10.3): signing back in to it
	/// keeps the "new." state, another account clears it. Kept through Log out. Mirrors android StakStore live.uid.
	private static let keyLiveUid = "stak.live.uid"

	@Published private(set) var signedIn: Bool

	/// True when this launch started already signed in - the returning-user path.
	private(set) var resumedSignedIn: Bool
	/// Which account this is (product audit, 2026-09-05; mirrors Android): Sign in = the
	/// DEMO account with the authored history, Create account = a NEW account that starts
	/// empty and earns its numbers. Persisted with the sign-in.
	@Published private(set) var demoAccount: Bool
	/// True for a FIRST-TIME user: the account was created here (Create account ->
	/// onboarding) and Home's first run (1:958) has not been completed yet. An
	/// active/returning user - Sign in (the demo persona) or any relaunch after the
	/// first run - lands on Home Main (user, 2026-09-07: "there should be a first
	/// time user and active/returning user"). Persisted, so a relaunch in the
	/// middle of the first run keeps it. Mirrors Android's Session.firstRunPending.
	@Published private(set) var firstRunPending: Bool

	private init() {
		let d = UserDefaults.standard
		// A @Published property can be assigned but not READ through self
		// until every stored property is initialized - both flags come
		// from the local instead.
		let wasSignedIn = d.bool(forKey: Self.keySignedIn)
		signedIn = wasSignedIn
		resumedSignedIn = wasSignedIn
		demoAccount = d.object(forKey: Self.keyDemo) as? Bool ?? true
		firstRunPending = d.bool(forKey: Self.keyFirstRun)
		StakStore.demoAccount = d.object(forKey: Self.keyDemo) as? Bool ?? true
		UserProfile.shared.displayName = d.string(forKey: Self.keyName) ?? ""
		if let risk = d.string(forKey: Self.keyRisk) { UserProfile.shared.riskStyle = risk }
		UserProfile.shared.brandPicks = Set(d.stringArray(forKey: Self.keyPicks) ?? [])
		UserProfile.shared.goal = d.object(forKey: Self.keyGoal) as? Int ?? -1
		UserProfile.shared.risk = d.object(forKey: Self.keyRiskAnswer) as? Int ?? -1
		UserProfile.shared.notificationsOn = d.object(forKey: Self.keyNotif) as? Bool ?? true
		UserProfile.shared.accountLock = d.bool(forKey: Self.keyLock)
		UserProfile.shared.joined = d.string(forKey: Self.keyJoined) ?? "July 2026"
		UserProfile.shared.handle = d.string(forKey: Self.keyHandle) ?? ""
		UserProfile.shared.email = d.string(forKey: Self.keyEmail) ?? ""
		UserProfile.shared.dailyGoal = d.object(forKey: Self.keyDailyGoal) as? Int ?? 0
		if let prefs = d.dictionary(forKey: Self.keyPrefs) {
			let p = UserProfile.shared
			p.priceAlerts = prefs["priceAlerts"] as? Bool ?? true
			p.dailyDeck = prefs["dailyDeck"] as? Bool ?? true
			p.marketNews = prefs["marketNews"] as? Bool ?? false
			p.priceThreshold = prefs["priceThreshold"] as? Int ?? 3
		}
		UserProfile.shared.photoData = Self.loadPhoto()
		// P14 (owner pick, 2026-11-16): a signed-out phone gets back the onboarding answers it kept mid-flow. Reads no
		// Session.shared (the static-init re-entry rule) - the local tells it whether this launch is signed in.
		OnboardingDraft.shared.restore(signedIn: wasSignedIn)
		applyAccount()
	}

	/// Seeds (demo) or clears (new account) every user-data singleton for the current account.
	func applyAccount() {
		MyStakHoldings.shared.reset(demo: demoAccount)
		PaperPortfolio.shared.reset(demo: demoAccount)
		DeckSession.shared.load()
		StakNotifications.shared.load()
		NewsSaves.shared.load()
		// Each session's tabs start at the top (owner, 2026-11-15; round 2 spec stage 2): the kept places - the
		// scroll, the News search and brief page, the range pills - live as long as the session, like the saved
		// state Android's MainShell keeps per tab (its rememberSaveableStateHolder, navigation/StakNavHost.kt).
		TabScrollPlaces.shared.reset()
		// No Undo pill crosses accounts (owner's pick, idea 5, 2026-11-15): an Unsave on one account is never
		// undone into another.
		SaveUndo.shared.clear()
		// Shared league (2026-11-16; design 11.1): a live account's last server figures (its cache) over the ledger
		// reset above; the persona and local accounts empty it. Reads no Session.shared.
		League.shared.load()
	}

	/// Sign-in CTA or account creation (09 Proceed) - remembered across launches.
	/// `demo` = the authored demo account (Sign in); false = a fresh account (Create account).
	func signIn(demo: Bool) {
		// Shared league (2026-11-16; design 10.3): an email sign-up whose address is verified becomes the live
		// account here - Profile setup's Proceed, the last step of every new account's onboarding.
		if !demo, let uid = LiveAuth.takeVerifiedSignUp() {
			signInLive(uid: uid, created: true)
			return
		}
		// Any other sign-in - the persona, or a local account - is not a live one: an abandoned live sign-up's
		// tokens go, and the "new." state now belongs to a local account, not to the last live one.
		AuthSession.clear()
		LiveAuth.forget()
		if !demo { UserDefaults.standard.removeObject(forKey: Self.keyLiveUid) }
		signedIn = true
		demoAccount = demo
		StakStore.demoAccount = demo
		// Only a brand-new account is a first-time user; Sign in is an active user.
		firstRunPending = !demo
		if demo {
			// The persona's own profile: an onboarding started and abandoned before
			// "Already have an account? Sign in" must not leak its brand picks or
			// risk answer into the active user's account (audit 2026-09-07).
			UserProfile.shared.riskStyle = "Growth-Oriented"
			UserProfile.shared.brandPicks = []
			UserProfile.shared.goal = -1
			UserProfile.shared.risk = -1
			// ...nor its plan's daily goal (P9, owner pick 2026-11-16): the persona has none.
			UserProfile.shared.dailyGoal = 0
			// ...nor its 08 Permissions answers or notification preferences (Codex review,
			// PR #166 mirror): "Not now" on a sign-up that was backed out of must not
			// silently switch the persona's notifications and account lock off.
			UserProfile.shared.notificationsOn = true
			UserProfile.shared.accountLock = false
			UserProfile.shared.priceAlerts = true
			UserProfile.shared.dailyDeck = true
			UserProfile.shared.marketNews = false
			UserProfile.shared.priceThreshold = 3
			// The persona's authored handle and email (1:5782) are the derived defaults.
			UserProfile.shared.handle = ""
			UserProfile.shared.email = ""
		}
		// The demo persona joined in July; a new account joins now (product audit, 2026-09-05).
		UserProfile.shared.joined = demo ? "July 2026" : StakClock.monthYear()
		persist()
		// Signed in: the onboarding kept on the phone is done with (P14, owner pick 2026-11-16).
		OnboardingDraft.shared.clear()
		// A brand-new account starts from nothing; the demo account keeps whatever
		// it did last time it was signed in.
		if !demo {
			StakStore.clearAccount(demo: false)
			// The day the account was created: the inbox ages its welcome from it.
			StakStore.set(String(Int(Date().timeIntervalSince1970 / 86400)), for: "created_day")
		}
		applyAccount()
	}

	/// Shared league (owner, 2026-11-16; design 10.3): signed in to a live account - the website's account, whose
	/// paper ledger and rank live on the STAK server. Like signIn(demo: false), except that `created` decides the
	/// first run (Create account = a first-time user; Sign in = a returning one, who lands on Home Main), and the
	/// phone's "new." state is cleared only when this is not the last live account here, so signing back in keeps
	/// its saves. Mirrors android Session.signInLive.
	func signInLive(uid: String, created: Bool) {
		let d = UserDefaults.standard
		let sameAccount = d.string(forKey: Self.keyLiveUid) == uid
		signedIn = true
		demoAccount = false
		StakStore.demoAccount = false
		firstRunPending = created
		if created {
			UserProfile.shared.joined = StakClock.monthYear()
		} else {
			// A returning account starts from the signed-out profile, as the persona does: an onboarding started and
			// abandoned before "Sign in" must not leak its answers into it (audit 2026-09-07). Its name, email and
			// month joined came from the website account (LiveAuth).
			let p = UserProfile.shared
			p.riskStyle = "Growth-Oriented"
			p.brandPicks = []
			p.goal = -1
			p.risk = -1
			// ...and its half-made plan's daily goal, as the persona's sign-in drops it (P9; plan L5 / owner question Q3).
			p.dailyGoal = 0
			p.notificationsOn = true
			p.accountLock = false
			p.priceAlerts = true
			p.dailyDeck = true
			p.marketNews = false
			p.priceThreshold = 3
			p.handle = ""
		}
		persist()
		// Signed in: the onboarding kept on the phone is done with (P14, owner pick 2026-11-16). This entry point does
		// not run signIn(demo:), so it clears the draft itself (onboarding plan L5).
		OnboardingDraft.shared.clear()
		// ...and no account waits on a verification page any more (lead ruling L2, 2026-11-16): the pending sign-up is
		// kept on the phone now, so it goes wherever the draft goes - here, in signIn(demo:) and in signOut().
		LiveAuth.forget()
		if !sameAccount {
			StakStore.clearAccount(demo: false)
			// The day the account came to this phone: the inbox ages its welcome from it.
			StakStore.set(String(Int(Date().timeIntervalSince1970 / 86400)), for: "created_day")
		}
		d.set(uid, forKey: Self.keyLiveUid)
		applyAccount()
		League.shared.didSignIn()
	}

	/// Profile edits after sign-in stay with the session; a live account's name and photo also go to the league
	/// when they changed (shared league, 2026-11-16).
	func saveProfile() {
		persist()
		League.shared.syncProfile()
	}

	/// Home's first run is over (the pill or any tab hop, 1:958 -> 1:1097): the user is a returning user from here on.
	func completeFirstRun() {
		guard firstRunPending else { return }
		firstRunPending = false
		persist()
	}

	/// Delete account (FigJam Profile board, 2026-09-14: App settings -> Delete / log
	/// out): everything this account kept on the phone - saves, paper ledger, deck
	/// progress, inbox, live-account state - is wiped, then the session ends. The
	/// demo persona's authored history reseeds on its next sign-in. Mirrors Android.
	func deleteAccount() {
		StakStore.clearAccount(demo: demoAccount)
		// The note of the last live account on this phone goes with the deleted account's state (finish brief 2,
		// A10/I14): on the normal path too, not only in the late-answer race (forgetDeletedLiveAccount) - a live
		// account that is deleted cannot sign back in, so nothing is left for the note to speak for. The persona's
		// delete leaves it: a live account logged out earlier still keeps its "new." state
		// (LiveAuth.deleteForgetsLiveUid).
		if LiveAuth.deleteForgetsLiveUid(demoAccount: demoAccount) { UserDefaults.standard.removeObject(forKey: Self.keyLiveUid) }
		signOut()
	}

	/// A live account the server deleted after this phone had already left it (finish brief 2, I1; mirrors android
	/// Session.forgetDeletedLiveAccount): Delete account's answer can come in behind a Log out tapped on the same
	/// page, or behind another sign-in, and then no session of that account is left to wipe. Log out keeps a live
	/// account's "new." state for the day it signs back in (design 10.3) - a day that will not come now - so that
	/// state goes here, with the note of whose it was. Nothing happens when the state is no longer that account's:
	/// another live account or a local one has taken it over by then (stak.live.uid). The persona's "demo." bucket is
	/// never touched, and nobody is signed out.
	func forgetDeletedLiveAccount(uid: String) {
		let d = UserDefaults.standard
		guard d.string(forKey: Self.keyLiveUid) == uid else { return }
		StakStore.clearAccount(demo: false)
		d.removeObject(forKey: Self.keyLiveUid)
	}

	/// Log out: forget the session and the profile; next launch asks to sign in.
	func signOut() {
		signedIn = false
		resumedSignedIn = false
		demoAccount = true
		firstRunPending = false
		StakStore.demoAccount = true
		UserProfile.shared.displayName = ""
		UserProfile.shared.photoData = nil
		UserProfile.shared.riskStyle = "Growth-Oriented"
		UserProfile.shared.brandPicks = []
		UserProfile.shared.goal = -1
		UserProfile.shared.risk = -1
		UserProfile.shared.dailyGoal = 0
		UserProfile.shared.notificationsOn = true
		UserProfile.shared.accountLock = false
		UserProfile.shared.priceAlerts = true
		UserProfile.shared.dailyDeck = true
		UserProfile.shared.marketNews = false
		UserProfile.shared.priceThreshold = 3
		UserProfile.shared.joined = "July 2026"
		UserProfile.shared.handle = ""
		UserProfile.shared.email = ""
		QuizRetake.active = false
		// Log out and Delete account start the next onboarding from nothing (P14, owner pick 2026-11-16).
		OnboardingDraft.shared.clear()
		// A live session goes with it (shared league, 2026-11-16): its tokens and uid; no server call (design 10.3).
		AuthSession.clear()
		LiveAuth.forget()
		let d = UserDefaults.standard
		d.removeObject(forKey: Self.keySignedIn)
		d.removeObject(forKey: Self.keyName)
		d.removeObject(forKey: Self.keyRisk)
		d.removeObject(forKey: Self.keyPhoto)
		d.removeObject(forKey: Self.keyDemo)
		d.removeObject(forKey: Self.keyPicks)
		d.removeObject(forKey: Self.keyGoal)
		d.removeObject(forKey: Self.keyRiskAnswer)
		d.removeObject(forKey: Self.keyNotif)
		d.removeObject(forKey: Self.keyLock)
		d.removeObject(forKey: Self.keyPrefs)
		d.removeObject(forKey: Self.keyJoined)
		d.removeObject(forKey: Self.keyFirstRun)
		d.removeObject(forKey: Self.keyHandle)
		d.removeObject(forKey: Self.keyEmail)
		d.removeObject(forKey: Self.keyDailyGoal)
		Self.savePhoto(nil)
		applyAccount()
		// A signed-out phone keeps no STAK reminder and no notification a tap could open a page from
		// (owner, 2026-11-15; round 2 spec stage 3).
		SystemNotifier.signedOut()
	}

	private func persist() {
		let d = UserDefaults.standard
		d.set(signedIn, forKey: Self.keySignedIn)
		d.set(demoAccount, forKey: Self.keyDemo)
		d.set(UserProfile.shared.displayName, forKey: Self.keyName)
		d.set(UserProfile.shared.riskStyle, forKey: Self.keyRisk)
		d.set(Array(UserProfile.shared.brandPicks).sorted(), forKey: Self.keyPicks)
		d.set(UserProfile.shared.goal, forKey: Self.keyGoal)
		d.set(UserProfile.shared.risk, forKey: Self.keyRiskAnswer)
		d.set(UserProfile.shared.notificationsOn, forKey: Self.keyNotif)
		d.set(UserProfile.shared.accountLock, forKey: Self.keyLock)
		d.set(UserProfile.shared.joined, forKey: Self.keyJoined)
		d.set(firstRunPending, forKey: Self.keyFirstRun)
		d.set(UserProfile.shared.handle, forKey: Self.keyHandle)
		d.set(UserProfile.shared.email, forKey: Self.keyEmail)
		d.set(UserProfile.shared.dailyGoal, forKey: Self.keyDailyGoal)
		let p = UserProfile.shared
		d.set(["priceAlerts": p.priceAlerts, "dailyDeck": p.dailyDeck, "marketNews": p.marketNews, "priceThreshold": p.priceThreshold] as [String: Any], forKey: Self.keyPrefs)
		Self.savePhoto(UserProfile.shared.photoData)
	}

	// MARK: - Profile photo file

	/// The (downsampled, tens-of-KB) profile photo lives as a FILE in
	/// Application Support, not as a UserDefaults blob (audit 2026-09-04):
	/// defaults are for small values - a multi-MB blob there is flagged at
	/// 4 MB and re-read on every launch. Mirrors android's URI-backed
	/// UserProfile.photoUri.
	private static let photoFileName = "stak_profile_photo.jpg"

	private static var photoFileURL: URL? {
		guard let dir = try? FileManager.default.url(
			for: .applicationSupportDirectory, in: .userDomainMask, appropriateFor: nil, create: true
		) else { return nil }
		return dir.appendingPathComponent(photoFileName)
	}

	private static func loadPhoto() -> Data? {
		if let url = photoFileURL, let data = try? Data(contentsOf: url) { return data }
		// A blob an earlier build kept in defaults moves to the file once -
		// shrunk the way the picker now shrinks a pick, since that blob may
		// be a full-size original.
		let d = UserDefaults.standard
		guard let legacy = d.data(forKey: keyPhoto) else { return nil }
		d.removeObject(forKey: keyPhoto)
		let data = UIImage(data: legacy)?
			.preparingThumbnail(of: CGSize(width: 512, height: 512))?
			.jpegData(compressionQuality: 0.85) ?? legacy
		savePhoto(data)
		return data
	}

	private static func savePhoto(_ data: Data?) {
		guard let url = photoFileURL else { return }
		if let data {
			try? data.write(to: url, options: .atomic)
		} else {
			try? FileManager.default.removeItem(at: url)
		}
	}
}
