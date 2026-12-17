import SwiftUI
import UserNotifications

/// Onboarding · 08 Permissions — Figma node 1:749 (CHINEDU file,
/// "STEP · ALMOST THERE").
///
/// Post-signup permissions ask: notifications + account security rows as
/// #181f30 cards with the teal 42x24 toggles (both on by default), the
/// settings footnote, and the gradient "Allow and continue" CTA over the
/// hairline "Not now".
///
/// Owner picks of 2026-11-16 ("all"): P10 - between the subtitle and the cards, a preview of the real 8:00 reminder
/// (its own title and body, SystemNotifier.deckReminderTitle / Body) with "One nudge around 8:00, only on days you
/// haven't opened your deck." under it; arriving forward, 300 ms in, it drops in like a notification (16u from above,
/// spring response 0.36 / damping 0.8, fading in over 200 ms EaseOut) and the caption fades in at 420 ms; Reduce
/// Motion fades the card only; Back shows them in place. P1 - each toggle flip plays the selection tick (here, not in
/// StakToggle, which Settings shares). P14 - the answers are kept on the phone once continued, and a return or a
/// relaunch starts the toggles from them. The OS question keeps its moment, after Allow. Mirrors android
/// PermissionsScreen.kt.
struct PermissionsView: View {
	let onBack: () -> Void
	let onContinue: () -> Void
	/// False when Back from Profile setup brings the page back: the preview is in place at once (RootFlowView passes
	/// `arrival != .pushLeft`; it read `anim` until the moves of 2026-11-21, M1). Declared last - memberwise order.
	var entrance: Bool = true

	/// On/on as today, or the answers already given (P14). Defaults read statics only.
	@State private var notifications: Bool = OnboardingDraft.shared.notif ?? true
	@State private var accountSecurity: Bool = OnboardingDraft.shared.lock ?? true
	@State private var previewShown = false
	@State private var previewDropped = false
	@State private var captionShown = false
	/// One selection tick per toggle flip (P1).
	@State private var feelSelect = 0
	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		let settled: Bool = !entrance
		Artboard {
			HStack {
				AuthBackCircle(action: onBack)
				Spacer()
			}
			.padding(.horizontal, 20 * u)
			.padding(.top, 10 * u)
			.padding(.bottom, 4 * u)
			OnboardingKicker(text: "STEP · ALMOST THERE")

			VStack(alignment: .leading, spacing: 18 * u) {
				VStack(alignment: .leading, spacing: 12 * u) {
					Text("Stay in the loop")
						.font(StakFont.sora(26 * u, .semiBold))
						.foregroundStyle(StakColors.textPrimary)
					Text("Two quick permissions so STAK can alert you and keep your account secure.")
						.font(StakFont.geist(12 * u))
						.foregroundStyle(Auth.subtitleGray)
						.frame(width: 276 * u, alignment: .leading)
				}

				// P10 (owner pick, 2026-11-16): the reminder preview and its stated limit, 8u apart.
				VStack(alignment: .leading, spacing: 8 * u) {
					ReminderPreview()
						.opacity(settled || previewShown ? 1 : 0)
						.offset(y: settled || previewDropped || reduceMotion ? 0 : -16 * u)
					Text("One nudge around 8:00, only on days you haven’t opened your deck.")
						.font(StakFont.geist(11 * u))
						.stakLineHeight(14 * u, size: 11 * u, face: .geist)
						.foregroundStyle(Auth.faintText)
						.opacity(settled || captionShown ? 1 : 0)
				}

				// P1: each flip plays the selection tick (the bindings count it).
				PermissionCard(
					title: "Notifications",
					description: "Price moves on your picks and your daily deck.",
					isOn: Binding(get: { notifications }, set: { notifications = $0; feelSelect += 1 })
				)
				PermissionCard(
					title: "Account security",
					description: "Face ID keeps your account locked to you.",
					isOn: Binding(get: { accountSecurity }, set: { accountSecurity = $0; feelSelect += 1 })
				)

				Text("You can change these anytime in Settings.")
					.font(StakFont.geist(11 * u))
					.foregroundStyle(Auth.faintText)

				Spacer(minLength: 0)
			}
			.frame(maxWidth: .infinity, alignment: .leading)
			.padding(.horizontal, 24 * u)
			.padding(.top, 14 * u)

			VStack(spacing: 10 * u) {
				// Product audit (2026-09-05): "Allow and continue" really asks the OS; the
				// grant is what the toggle meant. Mirrors Android's POST_NOTIFICATIONS ask.
				AuthCta(text: "Allow and continue", action: {
					UserProfile.shared.notificationsOn = notifications
					// The lock the toggle promises is real: enforced at the next launch (Codex review, PR #167).
					UserProfile.shared.accountLock = accountSecurity
					// P14 (owner pick, 2026-11-16): the answers are kept on the phone until the account exists.
					OnboardingDraft.shared.lock = accountSecurity
					guard notifications else {
						OnboardingDraft.shared.notif = false
						onContinue()
						return
					}
					UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge]) { granted, _ in
						DispatchQueue.main.async {
							notifications = granted
							UserProfile.shared.notificationsOn = granted
							OnboardingDraft.shared.notif = granted
							onContinue()
						}
					}
				})
				AuthSecondaryButton(text: "Not now", action: {
					UserProfile.shared.notificationsOn = false
					UserProfile.shared.accountLock = false
					// P14: "Not now" is an answer too.
					OnboardingDraft.shared.notif = false
					OnboardingDraft.shared.lock = false
					onContinue()
				})
			}
			.padding(.top, 8 * u)
			.padding(.bottom, 26 * u)
		}
		.background(StakColors.bg.ignoresSafeArea())
		.sensoryFeedback(.selection, trigger: feelSelect)
		.onAppear { dropPreview() }
	}

	/// P10, arriving forward: 300 ms in the preview fades in over 200 ms EaseOut while it drops from 16u above (spring
	/// response 0.36 / damping 0.8); the caption fades in over 200 ms at 420 ms. Reduce Motion: the card fades in over
	/// 150 ms at 300 ms, no drop; the caption's fade stays.
	private func dropPreview() {
		guard entrance, !previewShown else { return }
		if reduceMotion {
			withAnimation(.linear(duration: 0.15).delay(0.3)) { previewShown = true }
		} else {
			withAnimation(.easeOut(duration: 0.2).delay(0.3)) { previewShown = true }
			withAnimation(.spring(response: 0.36, dampingFraction: 0.8).delay(0.3)) { previewDropped = true }
		}
		withAnimation(.linear(duration: 0.2).delay(0.42)) { captionShown = true }
	}
}

/// The reminder as the phone shows it (P10): a #181F30 r16 card, 12u padding, with a soft shadow (y 8u, blur 24u,
/// black 25% - a blurred black card behind it, the house shadow form at half the CSS blur, as AuthCta's glow); the
/// STAK mark 16u, "STAK" Geist Medium 11 and " · 8:00" in #5C6B85 (6u gaps), then 8u, the title Geist Medium 13 on
/// 17, 2u, the body Geist 12 on 16 #ACAFB1. One element for VoiceOver.
private struct ReminderPreview: View {
	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		VStack(alignment: .leading, spacing: 0) {
			HStack(spacing: 6 * u) {
				Image("StakLogoMark")
					.resizable()
					.frame(width: 16 * u, height: 16 * u)
				Text("STAK\(Text(" · 8:00").font(StakFont.geist(11 * u)).foregroundColor(Auth.faintText))")
					.font(StakFont.geist(11 * u, .medium))
					.stakLineHeight(14 * u, size: 11 * u, face: .geist)
					.foregroundStyle(StakColors.textPrimary)
			}
			Text(SystemNotifier.deckReminderTitle)
				.font(StakFont.geist(13 * u, .medium))
				.stakLineHeight(17 * u, size: 13 * u, face: .geist)
				.foregroundStyle(StakColors.textPrimary)
				.padding(.top, 8 * u)
			Text(SystemNotifier.deckReminderBody)
				.font(StakFont.geist(12 * u))
				.stakLineHeight(16 * u, size: 12 * u, face: .geist)
				.foregroundStyle(Auth.subtitleGray)
				.padding(.top, 2 * u)
		}
		.padding(12 * u)
		.frame(maxWidth: .infinity, alignment: .leading)
		.background(Auth.inputBg, in: RoundedRectangle(cornerRadius: 16 * u))
		.background {
			RoundedRectangle(cornerRadius: 16 * u)
				.fill(Color(argb: 0x40000000))
				.blur(radius: 12 * u)
				.offset(y: 8 * u)
		}
		.accessibilityElement(children: .ignore)
		.accessibilityLabel("Preview of the reminder at 8:00. Today's deck is ready. Twelve fresh cards, picked from your taste.")
	}
}

/// One permission row — #181f30 r14 card, copy column + the 42x24 toggle.
struct PermissionCard: View {
	let title: String
	let description: String
	@Binding var isOn: Bool

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		HStack(spacing: 12 * u) {
			VStack(alignment: .leading, spacing: 4 * u) {
				Text(title)
					.font(StakFont.geist(14 * u, .medium))
					.foregroundStyle(StakColors.textPrimary)
				Text(description)
					.font(StakFont.geist(11 * u))
					.foregroundStyle(Auth.subtitleGray)
			}
			.frame(maxWidth: .infinity, alignment: .leading)
			StakToggle(isOn: $isOn)
				// VoiceOver reads the row it switches (Copilot review, PR #167).
				.accessibilityLabel(title)
				.accessibilityValue(isOn ? "On" : "Off")
				.accessibilityAddTraits(.isButton)
		}
		.padding(16 * u)
		.background(Auth.inputBg, in: RoundedRectangle(cornerRadius: 14 * u))
	}
}

/// 42x24 Figma toggle — #2c9dbc track when on, white 18pt thumb 3pt from
/// the edge. The design's metrics deviate from the 51x31 system Toggle,
/// so this is deliberately custom (same as the Android build).
struct StakToggle: View {
	@Binding var isOn: Bool

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		Button {
			withAnimation(.easeInOut(duration: 0.15)) { isOn.toggle() }
		} label: {
			ZStack(alignment: isOn ? .trailing : .leading) {
				RoundedRectangle(cornerRadius: 12 * u)
					.fill(isOn ? StakColors.accentBlue : Color(argb: 0xFF242B3D))
				Circle()
					.fill(Color.white)
					.frame(width: 18 * u, height: 18 * u)
					.padding(3 * u)
			}
			.frame(width: 42 * u, height: 24 * u)
		}
		.buttonStyle(.pressDim)
		.accessibilityAddTraits(.isToggle)
		.accessibilityValue(isOn ? "On" : "Off")
	}
}
