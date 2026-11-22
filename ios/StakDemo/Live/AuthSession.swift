import Foundation
import Security

/// The live account's session on this phone (design 10.2): the uid, email, verified flag and token expiry in
/// UserDefaults (stak.auth.*); the ID and refresh tokens in the Keychain (service com.stak.demo.auth, account
/// session, after first unlock, this device only), never in UserDefaults. Session.signOut() clears both, and so
/// does every persona or local sign-in. A Keychain item with no uid beside it is an app reinstall's leftover and
/// goes at launch; a uid with no Keychain item beside it is a phone set up from another phone's backup (the item
/// does not move), and its session ends at the first call (idToken; review 2026-11-16). Android's whole session
/// file stays out of backups, so it needs neither. The account a verification page waits on, and a Delete account
/// call that left this phone, are kept beside the session too (lead rulings L2 and L3, 2026-11-16) and go with it.
/// Mirrors android ui/live/AuthSession.kt.
enum AuthSession {
	private static let keyUid = "stak.auth.uid"
	private static let keyEmail = "stak.auth.email"
	private static let keyVerified = "stak.auth.verified"
	private static let keyExp = "stak.auth.exp"
	/// The account the verification page waits on (lead ruling L2, 2026-11-16): its uid, whether it was created here
	/// (Create account: onboarding goes on and Profile setup's Proceed signs it in) or is returning (Sign in:
	/// verified, it is signed in at once), and whether its email is verified now. Kept beside the session, not in
	/// memory, so a verification page - or a later onboarding step - reopened after the app was closed
	/// (OnboardingDraft, P14) still finishes as the live account. Android keeps one key, auth_pending, in its
	/// session file.
	private static let keyPendingUid = "stak.auth.pending.uid"
	private static let keyPendingCreated = "stak.auth.pending.created"
	private static let keyPendingVerified = "stak.auth.pending.verified"
	/// The uid whose Delete account call left this phone (lead ruling L3, 2026-11-16). Until the session ends, a
	/// token refresh that finds that account gone means the delete went through although its answer never arrived.
	private static let keyDeleteSent = "stak.auth.deleteSent"
	private static let service = "com.stak.demo.auth"
	private static let account = "session"
	/// A token with less than five minutes left is refreshed before a call (design 9.0).
	private static let margin: TimeInterval = 300

	/// Posted on the main queue when the refresh token stops working for good, or when its Keychain item is gone
	/// (idToken): the shell takes the Log out path (design 10.3) - or, when `deletedOnServer` is true by then,
	/// finishes Delete account's wipe (lead ruling L3, 2026-11-16).
	static let ended = Notification.Name("stak.auth.ended")

	/// The signed-in live account's Firebase uid; nil = no live session on this phone.
	static var uid: String? { UserDefaults.standard.string(forKey: keyUid) }
	static var email: String { UserDefaults.standard.string(forKey: keyEmail) ?? "" }
	static var verified: Bool { UserDefaults.standard.bool(forKey: keyVerified) }

	/// Keeps a sign-up's or sign-in's tokens.
	static func save(_ tokens: FirebaseAuthRest.Tokens, verified: Bool) {
		let d = UserDefaults.standard
		d.set(tokens.uid, forKey: keyUid)
		d.set(tokens.email, forKey: keyEmail)
		d.set(verified, forKey: keyVerified)
		d.set(Date().timeIntervalSince1970 + tokens.expiresIn, forKey: keyExp)
		writeTokens(idToken: tokens.idToken, refreshToken: tokens.refreshToken)
	}

	/// The email link was opened.
	static func markVerified() {
		UserDefaults.standard.set(true, forKey: keyVerified)
	}

	/// The pending account's uid (keyPendingUid); nil = none waits.
	static var pendingUid: String? { UserDefaults.standard.string(forKey: keyPendingUid) }
	/// It was created here (Create account), not signed in to.
	static var pendingCreated: Bool { UserDefaults.standard.bool(forKey: keyPendingCreated) }
	/// Its email link was opened and its ID token refreshed since.
	static var pendingVerified: Bool { UserDefaults.standard.bool(forKey: keyPendingVerified) }

	/// A sign-up (`created`) or an unverified sign-in now waits on the verification page.
	static func markPending(uid: String, created: Bool) {
		let d = UserDefaults.standard
		d.set(uid, forKey: keyPendingUid)
		d.set(created, forKey: keyPendingCreated)
		d.set(false, forKey: keyPendingVerified)
	}

	/// The pending sign-up is verified: Profile setup's Proceed may sign it in.
	static func markPendingVerified() {
		UserDefaults.standard.set(true, forKey: keyPendingVerified)
	}

	/// No account is pending any more (LiveAuth.forget).
	static func clearPending() {
		let d = UserDefaults.standard
		d.removeObject(forKey: keyPendingUid)
		d.removeObject(forKey: keyPendingCreated)
		d.removeObject(forKey: keyPendingVerified)
	}

	/// Delete account is about to ask the server (LeagueApi.deleteAccount): this session's uid is noted until the
	/// session ends (lead ruling L3, 2026-11-16).
	static func markDeleteSent() {
		guard let current = uid else { return }
		UserDefaults.standard.set(current, forKey: keyDeleteSent)
	}

	/// A Delete account call left this phone for the account this session still holds.
	static var deleteSent: Bool {
		guard let current = uid else { return false }
		return UserDefaults.standard.string(forKey: keyDeleteSent) == current
	}

	/// The uid a token refresh found gone (USER_NOT_FOUND) after its Delete account call had left this phone. In
	/// memory only: until the phone is wiped every refresh finds it gone again (main queue only).
	private static var goneUid: String? = nil

	/// The server deleted this session's account: Delete account's call went through although its answer never
	/// arrived (lead ruling L3, 2026-11-16). True from the refresh that found it gone until the shell has finished
	/// the wipe (MainTabsView on `ended`; Session.deleteAccount ends in clear()).
	static var deletedOnServer: Bool { goneUid != nil && goneUid == uid }

	/// The uid a token refresh found gone (USER_NOT_FOUND), whether or not a Delete account call had left this phone
	/// (finish brief 2, A6/I10). In memory only, like `goneUid`: until the session is forgotten every refresh finds it
	/// gone again (main queue only).
	private static var missingUid: String? = nil

	/// This session's account no longer exists: its token refresh said so. The verification page reads it after
	/// `idToken` gave no token (LiveAuth.checkVerified, resendVerification): a pending sign-up the backend's cleanup
	/// deleted is not a connection problem, and its page must not say it is (finish brief 2, A6/I10). Not
	/// `deletedOnServer`, which is true only after this phone asked for the delete.
	static var accountMissing: Bool { missingUid != nil && missingUid == uid }

	/// Why a token refresh last failed, and for which uid (finish brief 3, I5 = A7/A8). Set before the callers waiting
	/// on that refresh hear nil; gone with the session and with the next refresh that goes through. In memory only,
	/// like `missingUid` (main queue only).
	private static var refreshFailed: (uid: String, failure: FirebaseAuthRest.Failure)? = nil

	/// Why this session's token refresh failed, for a caller `idToken` has just given nil: no answer, too many
	/// attempts, a dead refresh token, an account that is gone. The verification page reads it so that its line says
	/// what happened - only no answer is a connection to check (finish brief 3, I5; android's AuthSession.token()
	/// hands the same failure back). nil = no refresh of this session's has failed: there is no session, or its
	/// tokens could not be read.
	static var refreshFailure: FirebaseAuthRest.Failure? {
		guard let note = refreshFailed, note.uid == uid else { return nil }
		return note.failure
	}

	/// The account (uid) no verification link is known to have gone out for yet (finish brief 4, I3 = android's A3;
	/// owner, 2026-11-21): the first send - the one Create account or Sign in makes by itself - failed, and none has
	/// gone out since. LiveAuth writes it through its rules (noLinkAfterFirstSend; noLinkAfterSentOrVerified for a send
	/// that went out or an address found verified) and reads it through LiveAuth.noLinkYet(). In memory only, like
	/// `missingUid`, and gone with the session (clear()). Not one-shot, unlike LiveAuth's first-send note: every opening
	/// of the verification page reads it. Main queue only. Mirrors android AuthSession.noLinkUid.
	static var noLinkUid: String? = nil

	/// Forgets the session: Log out, Delete account, and every persona or local sign-in.
	static func clear() {
		let d = UserDefaults.standard
		d.removeObject(forKey: keyUid)
		d.removeObject(forKey: keyEmail)
		d.removeObject(forKey: keyVerified)
		d.removeObject(forKey: keyExp)
		// What was kept beside the session goes with it (lead rulings L2 and L3, 2026-11-16).
		d.removeObject(forKey: keyDeleteSent)
		goneUid = nil
		missingUid = nil
		refreshFailed = nil
		// Finish brief 4, I3: "no link yet" ends with the session too.
		noLinkUid = nil
		clearPending()
		deleteTokens()
	}

	/// Launch: a Keychain item survives deleting the app; with no uid in UserDefaults it is a reinstall's leftover.
	static func purgeOrphan() {
		if uid == nil { deleteTokens() }
	}

	/// An ID token good for five more minutes, refreshed through securetoken when needed (design 10.2); nil when
	/// signed out or when the refresh failed. When it failed for good, or the Keychain item is gone, the `ended`
	/// notification follows the nil. On the main queue. Callers are on the main queue too: one refresh serves every
	/// caller waiting for it. Why a refresh failed is in `refreshFailure` by the time its callers hear nil (finish
	/// brief 3, I5).
	static func idToken(forceRefresh: Bool = false, _ done: @escaping (String?) -> Void) {
		guard uid != nil, let stored = readTokens() else {
			DispatchQueue.main.async {
				done(nil)
				// A uid whose Keychain item is gone can never get a token again (review 2026-11-16): a phone set up from
				// another phone's backup brings UserDefaults over - signed in, this uid - but not a this-device-only
				// Keychain item, and every live call would fail without a word. The session is over, as with a dead
				// refresh token: the shell takes the Log out path. Asked again here, after the caller heard nil, so
				// calls made side by side end the session once.
				if AuthSession.uid != nil, AuthSession.tokensGone {
					NotificationCenter.default.post(name: AuthSession.ended, object: nil)
				}
			}
			return
		}
		let left = UserDefaults.standard.double(forKey: keyExp) - Date().timeIntervalSince1970
		if !forceRefresh, left > margin {
			DispatchQueue.main.async { done(stored.idToken) }
			return
		}
		waiting.append(done)
		guard waiting.count == 1 else { return }
		let refreshing = uid
		FirebaseAuthRest.refresh(refreshToken: stored.refreshToken) { result in
			let callers = AuthSession.waiting
			AuthSession.waiting = []
			// A sign-out (or another account) while the refresh was out wins: its answer is dropped.
			guard let current = AuthSession.uid, current == refreshing else {
				callers.forEach { $0(nil) }
				return
			}
			switch result {
			case .success(let fresh):
				// A refresh that went through: no failure is left to speak of (finish brief 3, I5).
				AuthSession.refreshFailed = nil
				UserDefaults.standard.set(Date().timeIntervalSince1970 + fresh.expiresIn, forKey: AuthSession.keyExp)
				AuthSession.writeTokens(idToken: fresh.idToken, refreshToken: fresh.refreshToken)
				callers.forEach { $0(fresh.idToken) }
			case .failure(let failure):
				// The account is gone (USER_NOT_FOUND) and Delete account's call had left this phone: the delete went
				// through although its answer never arrived (lead ruling L3, 2026-11-16). Noted before the callers hear
				// nil, so Delete account's own retry reports no failure (ProfileView); on `ended` the shell finishes
				// the wipe instead of taking the Log out path (MainTabsView).
				if failure == .accountGone, AuthSession.deleteSent { AuthSession.goneUid = current }
				// Gone, whoever deleted it (finish brief 2, A6/I10): noted before the callers hear nil, so the
				// verification page can tell a deleted pending sign-up from a failed connection (accountMissing).
				if failure == .accountGone { AuthSession.missingUid = current }
				// Why it failed, whatever the reason (finish brief 3, I5 = A7/A8): noted before the callers hear nil,
				// so the verification page's line can tell no answer from a refusal (refreshFailure).
				AuthSession.refreshFailed = (uid: current, failure: failure)
				callers.forEach { $0(nil) }
				if failure == .sessionOver || failure == .accountGone {
					NotificationCenter.default.post(name: AuthSession.ended, object: nil)
				}
			}
		}
	}

	/// Callers waiting on the one refresh in flight (main queue only).
	private static var waiting: [(String?) -> Void] = []

	// MARK: - Keychain (generic password; the item holds {"idToken", "refreshToken"} as JSON)

	private static func query() -> [String: Any] {
		[
			kSecClass as String: kSecClassGenericPassword,
			kSecAttrService as String: service,
			kSecAttrAccount as String: account
		]
	}

	private static func writeTokens(idToken: String, refreshToken: String) {
		guard let data = try? JSONSerialization.data(withJSONObject: ["idToken": idToken, "refreshToken": refreshToken]) else { return }
		let found = query()
		let update: [String: Any] = [kSecValueData as String: data]
		let status = SecItemUpdate(found as CFDictionary, update as CFDictionary)
		guard status == errSecItemNotFound else { return }
		var add = found
		add[kSecValueData as String] = data
		add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
		_ = SecItemAdd(add as CFDictionary, nil)
	}

	private static func readTokens() -> (idToken: String, refreshToken: String)? {
		var search = query()
		search[kSecReturnData as String] = true
		search[kSecMatchLimit as String] = kSecMatchLimitOne
		var item: CFTypeRef?
		guard SecItemCopyMatching(search as CFDictionary, &item) == errSecSuccess,
			let data = item as? Data,
			let json = (try? JSONSerialization.jsonObject(with: data)) as? [String: String],
			let idToken = json["idToken"],
			let refreshToken = json["refreshToken"]
		else { return nil }
		return (idToken, refreshToken)
	}

	/// The Keychain holds no session item at all. Not the same as a Keychain that cannot be read right now (a phone
	/// not unlocked since it started answers errSecInteractionNotAllowed): only a missing item ends the session
	/// (idToken).
	private static var tokensGone: Bool {
		var search = query()
		search[kSecReturnData as String] = true
		search[kSecMatchLimit as String] = kSecMatchLimitOne
		var item: CFTypeRef?
		return SecItemCopyMatching(search as CFDictionary, &item) == errSecItemNotFound
	}

	private static func deleteTokens() {
		_ = SecItemDelete(query() as CFDictionary)
	}
}
