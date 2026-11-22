import Foundation
import UserNotifications

/// The phone's own notifications (owner, 2026-11-15; round 2 spec stage 3). STAK asks the phone at the
/// named moments - a signed-in user turning Price moves or Daily deck on, and the first launch after
/// sign-in while the account's notifications are on and the phone was never asked (once per account) -
/// and reads the phone's answer live, so Settings' "off" card tells the truth. It keeps the morning deck
/// reminder, and posts the price-move alerts a background check finds (stage 4, Live/PriceMoves.swift).
/// A tap comes back through AppDelegate (OrientationLock.swift) as a stak:// link that
/// DeepLinks hands to the tab shell. Android builds the same moments, copy and link from the same spec
/// (its "price_moves" / "daily_deck" channels, POST_NOTIFICATIONS and an inexact 08:00 alarm).
enum SystemNotifier {
	/// What the phone says about STAK's notifications.
	enum Permission {
		case allowed, refused, unasked
	}

	/// The morning deck reminder's thread, and the start of each morning's request id ("daily_deck-20261116") -
	/// Android's "daily_deck" channel.
	static let dailyDeck = "daily_deck"
	/// How many mornings wait in line (round 2 follow-up I2). Android's 08:00 alarm re-arms itself each time it
	/// fires, so a user who stops opening the app is still reminded every morning; iOS runs no app code when a
	/// one-shot reminder fires, so the next seven mornings are queued as separate requests and queued again
	/// whenever the app goes to the background - iOS's nearest twin of Android's daily alarm.
	private static let queuedMornings = 7
	/// The price-move alerts' thread - Android's "price_moves" channel (round 2 spec stage 4).
	static let priceMoves = "price_moves"
	/// The morning reminder's own words (owner, 2026-11-15). 08 Permissions' reminder preview repeats them (P10, owner
	/// pick 2026-11-16), so the preview cannot drift from the real reminder. Mirrors android DeckReminder.TITLE / BODY.
	static let deckReminderTitle = "Today's deck is ready"
	static let deckReminderBody = "Twelve fresh cards, picked from your taste."

	/// True when the phone allowed STAK at the last read; seeds the Settings page until its own read lands.
	private(set) static var phoneAllows = false

	/// Reads the phone's answer; `done` runs on the main queue.
	static func permission(_ done: @escaping (Permission) -> Void) {
		UNUserNotificationCenter.current().getNotificationSettings { settings in
			let answer = SystemNotifier.classify(settings.authorizationStatus)
			DispatchQueue.main.async {
				SystemNotifier.phoneAllows = (answer == .allowed)
				done(answer)
			}
		}
	}

	private static func classify(_ status: UNAuthorizationStatus) -> Permission {
		if status == .authorized || status == .provisional { return .allowed }
		return status == .notDetermined ? .unasked : .refused
	}

	/// The system's own question. A grant turns the account's notifications switch on; a refusal leaves the
	/// switch as it was, so allowing STAK later in the phone's settings brings the alerts and the reminder back
	/// (android's rule: only a grant turns it on; round 2 follow-up I6). 08 Permissions asks on its own and keeps
	/// writing its answer either way. `done` runs on the main queue with the answer.
	static func ask(_ done: @escaping (Bool) -> Void = { _ in }) {
		UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
			DispatchQueue.main.async {
				SystemNotifier.phoneAllows = granted
				if granted { SystemNotifier.setOn(true) }
				done(granted)
			}
		}
	}

	/// The account's notifications switch (UserProfile.notificationsOn), saved; the deck reminder follows it.
	static func setOn(_ on: Bool) {
		UserProfile.shared.notificationsOn = on
		Session.shared.saveProfile()
		rescheduleDeckReminder()
	}

	/// A signed-in user turning Price moves or Daily deck on: a phone never asked shows the system's
	/// question (a grant turns the account's notifications on, a refusal changes nothing); a phone that
	/// already allows STAK turns the account's notifications on; a phone that refused stays refused - only
	/// its own settings change that (the off card links there). `done` gets whether the phone now allows STAK.
	static func turnOn(_ done: @escaping (Bool) -> Void) {
		permission { answer in
			switch answer {
			case .unasked:
				SystemNotifier.ask(done)
			case .allowed:
				SystemNotifier.setOn(true)
				done(true)
			case .refused:
				done(false)
			}
		}
	}

	/// The tab shell's first appearance after a launch or a sign-in: while the account's notifications
	/// are on and the phone was never asked, STAK asks - once per account (StakStore "notif.asked").
	/// Every call also refreshes the phone's last answer.
	static func askOnFirstLaunch() {
		let wanted = UserProfile.shared.notificationsOn && !StakStore.bool("notif.asked", default: false)
		permission { answer in
			guard wanted, answer == .unasked else { return }
			StakStore.set(true, for: "notif.asked")
			SystemNotifier.ask()
		}
	}

	/// The morning deck reminder (owner, 2026-11-15; round 2 spec stage 3): a notification at 08:00 local on
	/// each of the next seven mornings (round 2 follow-up I2) while the user is signed in, Daily deck and the
	/// account's notifications are on and the phone allows them - from tomorrow once today's 08:00 has passed
	/// or today's deck has been opened. Tap -> stak://discover. Queued again when the scene backgrounds, when
	/// the deck opens and when a setting changes; removed when Daily deck or notifications are off, and on
	/// sign-out.
	static func rescheduleDeckReminder() {
		let center = UNUserNotificationCenter.current()
		// Every morning that may be waiting goes first, so a changed setting, account or day never leaves a
		// stale one behind.
		center.removePendingNotificationRequests(withIdentifiers: deckReminderIds(around: Date()))
		guard deckReminderWanted() else { return }
		center.getNotificationSettings { settings in
			let allowed = SystemNotifier.classify(settings.authorizationStatus) == .allowed
			DispatchQueue.main.async {
				// Read again as the mornings are queued: a sign-out, a switch turned off or today's deck opened
				// since the call wins.
				guard allowed, SystemNotifier.deckReminderWanted() else { return }
				let now = Date()
				let openedToday = StakStore.string("deck.opened") == SystemNotifier.dayKey(now)
				for request in SystemNotifier.deckReminders(from: now, skippingToday: openedToday) {
					center.add(request, withCompletionHandler: nil)
				}
			}
		}
	}

	/// Signed in, with Daily deck and the account's notifications on.
	private static func deckReminderWanted() -> Bool {
		let profile = UserProfile.shared
		return Session.shared.signedIn && profile.dailyDeck && profile.notificationsOn
	}

	/// The queued mornings: today's 08:00 local and the six after it, or the seven from tomorrow once today's
	/// has passed or today's deck is already open. The trigger carries no time zone, so 08:00 follows the
	/// phone's clock.
	private static func deckReminders(from now: Date, skippingToday: Bool) -> [UNNotificationRequest] {
		let calendar = Calendar.current
		let eight = calendar.date(bySettingHour: 8, minute: 0, second: 0, of: now) ?? now
		let first: Int = (eight <= now || skippingToday) ? 1 : 0
		return (first..<(first + queuedMornings)).compactMap { offset -> UNNotificationRequest? in
			guard let fire = calendar.date(byAdding: .day, value: offset, to: eight) else { return nil }
			return SystemNotifier.deckReminder(at: fire, calendar: calendar)
		}
	}

	/// One morning's reminder, under that morning's id.
	private static func deckReminder(at fire: Date, calendar: Calendar) -> UNNotificationRequest {
		let content = UNMutableNotificationContent()
		content.title = deckReminderTitle
		content.body = deckReminderBody
		content.sound = .default
		content.threadIdentifier = dailyDeck
		content.userInfo = ["link": "stak://discover"]
		let when = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: fire)
		let trigger = UNCalendarNotificationTrigger(dateMatching: when, repeats: false)
		return UNNotificationRequest(identifier: deckReminderId(fire), content: content, trigger: trigger)
	}

	/// "daily_deck-20261116": a morning's request id, by its calendar day on the phone's clock.
	private static func deckReminderId(_ date: Date) -> String {
		let f = DateFormatter()
		f.calendar = Calendar(identifier: .gregorian)
		f.locale = Locale(identifier: "en_US_POSIX")
		f.dateFormat = "yyyyMMdd"
		return dailyDeck + "-" + f.string(from: date)
	}

	/// Every id a queued morning can carry: yesterday's through a day past the queue (a clock or time-zone
	/// change can move the calendar day by one), and the single "daily_deck" request of the first build.
	private static func deckReminderIds(around now: Date) -> [String] {
		let calendar = Calendar.current
		let days: [String] = stride(from: -1, through: queuedMornings + 1, by: 1).compactMap { offset -> String? in
			guard let day = calendar.date(byAdding: .day, value: offset, to: now) else { return nil }
			return SystemNotifier.deckReminderId(day)
		}
		return [dailyDeck] + days
	}

	/// Today's deck is on screen (Discover appeared, or the app came back to it): the day is marked opened
	/// for this account, the reminders already delivered leave the notification list, and today's queued
	/// morning leaves the queue - the next one is tomorrow's.
	static func deckOpened() {
		let today = dayKey(Date())
		guard StakStore.string("deck.opened") != today else { return }
		StakStore.set(today, for: "deck.opened")
		clearDeliveredDeckReminders()
		rescheduleDeckReminder()
	}

	/// Every morning reminder still in the notification list leaves it, as Android's one reminder leaves the shade.
	private static func clearDeliveredDeckReminders() {
		let center = UNUserNotificationCenter.current()
		center.getDeliveredNotifications { delivered in
			let ids: [String] = delivered.map { $0.request.identifier }.filter { $0.hasPrefix(SystemNotifier.dailyDeck) }
			center.removeDeliveredNotifications(withIdentifiers: ids)
		}
	}

	/// A price-move alert on the phone (owner, 2026-11-15; round 2 spec stage 4), posted only by a background check
	/// (Live/PriceMoves.swift): the alert's title and its one-sentence reason. A tap opens its live story page
	/// through stak://news/{id}, after the splash and the lock.
	static func postPriceMove(_ story: LiveStory) {
		let content = UNMutableNotificationContent()
		content.title = story.title
		content.body = story.reason
		content.sound = .default
		content.threadIdentifier = priceMoves
		let link: String = "stak://news/" + story.id
		content.userInfo = ["link": link]
		let request = UNNotificationRequest(identifier: story.id, content: content, trigger: nil)
		UNUserNotificationCenter.current().add(request, withCompletionHandler: nil)
	}

	/// Log out and Delete account: nothing STAK scheduled or posted may open a page for a signed-out
	/// phone, and a link still waiting for the shell is dropped.
	static func signedOut() {
		let center = UNUserNotificationCenter.current()
		center.removeAllPendingNotificationRequests()
		center.removeAllDeliveredNotifications()
		DeepLinks.shared.pendingLink = nil
		// No background price-move check is left waiting for a signed-out phone (round 2 spec stage 4).
		PriceMoves.cancelBackground()
	}

	/// "2026-11-15" - the calendar day, as DeckSession keys its run.
	private static func dayKey(_ date: Date) -> String {
		let f = DateFormatter()
		f.calendar = Calendar(identifier: .gregorian)
		f.locale = Locale(identifier: "en_US_POSIX")
		f.dateFormat = "yyyy-MM-dd"
		return f.string(from: date)
	}
}
