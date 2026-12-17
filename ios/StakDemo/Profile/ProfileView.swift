import SwiftUI
import UIKit

/// 08 · Profile — "Profile · hub" (Chinedu_Mobile 1:5665, 2026-10-07; replaces the CHINEDU
/// 171:995 hub). Fixed top bar (back circle, "Profile", the Edit link), the 72 avatar with its
/// teal ring and the name, YOUR STAK (Taste & risk profile / Paper portfolio / Leaderboard rank),
/// ACCOUNT (Notifications / Contact support / Terms of service / Privacy policy), the Log out
/// hairline and the red Delete account line. Mirrors android ui/profile/ProfileScreen.kt.
struct ProfileView: View {
	/// Observed so a photo picked / name typed on the edit page re-renders the avatar block.
	@ObservedObject private var profile = UserProfile.shared
	@ObservedObject private var portfolio = PaperPortfolio.shared
	let onBack: () -> Void
	var onLogOut: () -> Void = {}
	/// ACCOUNT rows: Notifications -> .notifications, Contact support -> .help (product audit, 2026-09-05).
	var onOpenSetting: (SettingsKind) -> Void = { _ in }
	var onEditProfile: () -> Void = {}
	var onOpenTasteRisk: () -> Void = {}
	var onOpenPortfolio: () -> Void = {}
	var onOpenLeaderboard: () -> Void = {}
	/// Delete account confirmed: the session is gone (Session.deleteAccount ran).
	var onAccountDeleted: () -> Void = {}
	@State private var confirmDelete = false
	/// A live account's server delete is out (decision O9): "Delete my account" rests at half strength, no taps.
	@State private var deleting = false
	/// Why the last server delete did not go through; the account was left as it was (decision O9).
	@State private var deleteError: String? = nil
	/// The account this page opened for is a live one: its Delete account sentence says "everywhere" (lead ruling,
	/// 2026-11-16). Read once, so the sentence does not change under the fade once the delete has signed the account
	/// out. Private wrapped state - not a memberwise argument.
	@State private var liveAccount = League.shared.isLive

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit
	/// J1 (owner, 2026-12-16: "Fix the log-out bug in both apps"; finish brief 5j): a pop of the shell is playing - the one
	/// that has just uncovered this hub (MainTabsView's popPlaying, R1). Each control here that acts at once waits for it to
	/// play out, as Back does: Terms of service, Privacy policy, Delete account and Delete my account ask it before their
	/// work; Log out waits in the shell (MainTabsView's onLogOut). Private wrapped state - not a memberwise argument.
	@Environment(\.popPlaying) private var popPlaying

	var body: some View {
		let u = figmaUnit
		// J1: read here, so every action below carries the flag as it now stands; the page renders again when it changes.
		let atRest: Bool = !popPlaying
		// Delete account's confirmation (lead ruling, 2026-11-16; decision O9): a live account is deleted on the STAK
		// server too, so its sentence says everywhere; the persona and a local account keep the phone-only sentence.
		let deleteWarning: String = liveAccount ? "This deletes your STAK account everywhere: this phone, the website and the leaderboard. It can\u{2019}t be undone." : "This removes your saves, paper portfolio and settings from this phone and signs you out. It can\u{2019}t be undone."
		ProfilePageScaffold(title: "Profile", onBack: onBack, trailing: {
			Button(action: onEditProfile) {
				Text("Edit")
					.font(StakFont.geist(13 * u, .medium))
					.foregroundStyle(Prof.accent)
			}
			.buttonStyle(.pressDim)
		}) {
			ProfileContent(alignment: .center) {
				// Avatar block (1:5667): the 72 circle with its 2 teal ring, 16 under it the name.
				VStack(spacing: 16 * u) {
					ZStack {
						Circle().fill(Prof.avatarBg)
						// I-14 (M11 of finish brief 5): decoded once per photo (UserProfile.photo), not in every render. The same image.
						if let photo = profile.photo {
							Image(uiImage: photo)
								.resizable()
								.scaledToFill()
								.frame(width: 72 * u, height: 72 * u)
								.clipShape(Circle())
						} else {
							Text(profile.greetingName.prefix(1).uppercased())
								.font(StakFont.sora(24.75 * u, .semiBold))
								.foregroundStyle(Prof.avatarInk)
						}
						Circle().strokeBorder(Prof.accent, lineWidth: 2 * u)
					}
					.frame(width: 72 * u, height: 72 * u)
					Text(profile.greetingName)
						.font(StakFont.sora(20 * u, .semiBold))
						.foregroundStyle(StakColors.textPrimary)
				}
				SectionLabel(text: "YOUR STAK")
				ProfileCard {
					// "Taste & risk", the page it opens (owner, 2026-11-21: "is best to shorten the words"; was "Taste & risk profile").
					ProfileRow(label: "Taste & risk", value: ProfileTaste.summary(), action: onOpenTasteRisk)
					// Live from the shared paper portfolio (product audit, 2026-09-05).
					ProfileRow(label: "Paper portfolio", value: PaperPortfolio.wholeDollars(portfolio.portfolioValue), action: onOpenPortfolio)
					ProfileRow(label: "Leaderboard rank", value: portfolio.rank.map { "#\($0) this week" } ?? "Unranked", action: onOpenLeaderboard)
				}
				SectionLabel(text: "ACCOUNT")
				ProfileCard {
					ProfileRow(label: "Notifications", icon: "IcProfBell") { onOpenSetting(.notifications) }
					ProfileRow(label: "Contact support", icon: "IcProfSupport") { onOpenSetting(.help) }
					// J1: the two links open the browser at once (no page is pushed), so they wait for the rest (atRest).
					ProfileRow(label: "Terms of service", icon: "IcProfTerms") { if atRest, let url = URL(string: termsURL) { UIApplication.shared.open(url) } }
					ProfileRow(label: "Privacy policy", icon: "IcProfPrivacy") { if atRest, let url = URL(string: privacyURL) { UIApplication.shared.open(url) } }
				}
				// Log out (1:5708): the hairline button. Its authored teal drop-shadow stack casts from a
				// fill-less shape, so Figma renders nothing under it - no glow (verified 2026-09-05).
				Button(action: onLogOut) {
					Text("Log out")
						.font(StakFont.sora(14 * u))
						.foregroundStyle(Prof.muted)
						.frame(maxWidth: .infinity)
						.frame(height: 52 * u)
						.overlay(RoundedRectangle(cornerRadius: 6 * u).strokeBorder(Prof.hairline, lineWidth: 0.36 * u))
						.contentShape(Rectangle())
				}
				.buttonStyle(.pressDim)
				// Delete account (1:5710): Geist Medium 13 red at 85%; a tap unfolds the confirmation the
				// FigJam App settings page carried (2026-09-14) - the wipe itself is unchanged.
				// J1: the confirmation unfolds in place, at once, so the tap waits for the rest (atRest).
				Button { if atRest { withAnimation(.easeOut(duration: 0.2)) { confirmDelete.toggle() } } } label: {
					Text("Delete account")
						.font(StakFont.geist(13 * u, .medium))
						.foregroundStyle(Prof.red)
						.opacity(0.85)
						.frame(maxWidth: .infinity)
						.contentShape(Rectangle())
				}
				.buttonStyle(.pressDim)
				if confirmDelete {
					VStack(alignment: .leading, spacing: 10 * u) {
						Text(deleteWarning)
							.font(StakFont.geist(12 * u))
							.stakLineHeight(17 * u, size: 12 * u, face: .geist)
							.foregroundStyle(Prof.body)
						// J1: the wipe starts at once, so the tap waits for the rest (atRest) and a refused tap deletes nothing.
						Button(action: { if atRest { deleteAccount() } }) {
							Text("Delete my account")
								.font(StakFont.geist(13 * u, .medium))
								.foregroundStyle(Prof.red)
								.frame(maxWidth: .infinity)
								.frame(height: 44 * u)
								.background(Color(argb: 0x33E5484D), in: RoundedRectangle(cornerRadius: 6 * u))
						}
						.buttonStyle(.pressDim)
						// The gated look of the app's other CTAs while the server delete is out (decision O9).
						.disabled(deleting)
						.opacity(deleting ? 0.5 : 1)
						if let deleteError {
							// The auth kit's inline error caption (AuthInput): Geist 11 in the negative red (#E5484D).
							Text(deleteError)
								.font(StakFont.geist(11 * u))
								.foregroundStyle(Prof.red)
								.frame(maxWidth: .infinity, alignment: .leading)
						}
					}
					.padding(14 * u)
					.frame(maxWidth: .infinity, alignment: .leading)
					.background(Prof.cardBg, in: RoundedRectangle(cornerRadius: 16 * u))
					.transition(.opacity)
				}
			}
		}
	}

	/// "Delete my account". A live account is deleted on the STAK server first (owner, 2026-11-16; decision O9:
	/// DELETE /api/me removes its league data, its website profile and its sign-in), and only then wiped from the
	/// phone; when that call fails nothing is wiped, the account stays signed in and the line under the button says
	/// so. The persona and local accounts are wiped at once, as before.
	/// When an earlier call's answer was lost and the account turns out to be gone (lead ruling L3, 2026-11-16), no
	/// failure is shown: the shell finishes the wipe (MainTabsView, on AuthSession.ended).
	/// The answer can also land after a Log out tapped on this page, or after another sign-in (finish brief 2, I1):
	/// then the session it finds is not the deleted account's, and neither that session nor this page is touched -
	/// a success only forgets the state Log out kept for the deleted account (Session.forgetDeletedLiveAccount).
	private func deleteAccount() {
		guard !deleting else { return }
		guard League.shared.isLive else {
			Session.shared.deleteAccount()
			onAccountDeleted()
			return
		}
		deleting = true
		deleteError = nil
		// The account this call deletes: its answer acts on the phone only while the session is still this one's.
		let owner: String? = AuthSession.uid
		LeagueApi.deleteAccount { failure in
			// Still that account's live session (android's StakRoot asks the same before it wipes)?
			let stillOwner: Bool = owner != nil && AuthSession.uid == owner && Session.shared.signedIn && !Session.shared.demoAccount
			guard stillOwner else {
				// I1: a Log out or another sign-in came first. Wiping now would wipe whoever is signed in (the
				// persona's bucket after a Log out) and navigate from under them. As android
				// LiveAuth.deleteServerAccount: only the state Log out kept for the deleted account goes. A failure
				// changes nothing: this page's state belongs to a session that is over.
				if failure == nil, let owner { Session.shared.forgetDeletedLiveAccount(uid: owner) }
				return
			}
			// This call's token refresh found the account gone already: the earlier call went through and only its
			// answer was lost (lead ruling L3, 2026-11-16). No failure to report - the shell finishes the wipe, and the
			// button stays gated until this page leaves.
			if failure != nil, AuthSession.deletedOnServer { return }
			guard let failure else {
				// Deleted: the button stays gated until the wipe takes this page away, as android leaves it (finish
				// brief 3, I2) - only a failure un-gates it, below.
				Session.shared.deleteAccount()
				onAccountDeleted()
				return
			}
			deleting = false
			// No answer at all reads as the auth pages' network line; any other failure as their generic one.
			let reason: String = failure.status == 0 ? "Couldn’t reach STAK." : "Something went wrong."
			deleteError = reason + " Your account wasn’t deleted."
		}
	}
}
