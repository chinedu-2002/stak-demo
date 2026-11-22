import SwiftUI
import UIKit

/// The one-line lessons after Check (prototype BUILD.quick).
private let quickRightLesson = "It’s how far the price moved since yesterday’s close."
private let quickWrongLesson = "It’s how far the price moved since yesterday’s close. It doesn’t say what you made or what comes next."

/// How an answer row reads: unchosen, chosen before Check, or marked by Check (right / wrong).
private enum QuickRowLook {
	case plain
	case chosen
	case right
	case wrong
}

/// Quick check (new screen, owner pick P6, 2026-11-16: "all"; the clickable prototype's BUILD.quick): one question
/// about the card the practice just showed, after 03 Practice and before 04 Goal - still "STEP 3 OF 6", the bar at
/// 3.5/6. The context card restates the practice deck's first card (SwipeTutorialView's deck[0]: NVDA · NVIDIA Corp,
/// $122.10, ▲ 2.4% today - the iOS deck is file-private there, so the literals are restated), three answers and one
/// try: Check locks the rows and marks the choice (a teal ✓ on the right answer, a #819ABB × on a wrong one, the
/// right row lighting 200 ms later), a result card rises with the one-line lesson and the STAK mark nods beside its
/// title (P4), and the CTA turns to Continue. Right and wrong never borrow the price green or red. Haptics: select on
/// a row, success on a right answer, a light tick on a wrong one. A quiz retake skips this screen; it saves nothing
/// to the account (the draft keeps the choice and the check, so a return or a relaunch shows it checked, P14).
/// Built on MatrixQuizView's skeleton, so the screen-size build's treatment of it applies here too. The marks are the
/// text glyphs ✓ and × (the Risk style sheet's precedent), not the prototype's drawn strokes (flag F-E), and VoiceOver
/// skips them: the result text says Right. / Not quite. (F-E, owner's yes 2026-11-16).
/// Mirrors android ui/onboarding/QuickCheckScreen.kt.
struct QuickCheckView: View {
	let onBack: () -> Void
	let onContinue: () -> Void

	/// The chosen row, -1 until one is tapped (kept in the draft).
	@State private var choice: Int = OnboardingDraft.shared.quickChoice
	/// One try (kept in the draft): the rows lock, the marks and the result show.
	@State private var checked: Bool = OnboardingDraft.shared.quickChecked
	/// Check was tapped on this visit - its marks pop in and the result rises; a return shows them at once.
	@State private var checkedHere = false
	/// A wrong answer lights the right row 200 ms after Check (at once on a return).
	@State private var rightLit: Bool = OnboardingDraft.shared.quickChecked
	@State private var feelSelect = 0
	@State private var feelRight = 0
	@State private var feelWrong = 0

	private static let answers: [String] = [
		"You made 2.4% on it",
		"The price is up 2.4% since yesterday’s close",
		"It will rise 2.4% tomorrow"
	]
	/// The price is up 2.4% since yesterday's close.
	private static let rightAnswer = 1

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit
	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion

	var body: some View {
		let u = figmaUnit
		Artboard {
			HStack(spacing: 0) {
				AuthBackCircle(action: onBack)
				StepProgressBar(value: 3.5 / 6.0)
					.padding(.horizontal, 12 * u)
				StepLabel(text: "STEP 3 OF 6")
			}
			.padding(.horizontal, 20 * u)
			.padding(.top, 10 * u)
			.padding(.bottom, 4 * u)

			ScrollViewReader { proxy in
				ScrollView {
					VStack(alignment: .leading, spacing: 16 * u) {
						QuickContextCard()
						VStack(alignment: .leading, spacing: 12 * u) {
							// A no-break space keeps "▲ 2.4%" together (prototype: ▲&nbsp;2.4%).
							Text("What does ▲\u{00A0}2.4% today mean?")
								.font(StakFont.sora(24 * u, .semiBold))
								.stakLineHeight(31 * u, size: 24 * u, face: .sora)
								.foregroundStyle(StakColors.textPrimary)
							Text("From the NVDA card you just saw.")
								.font(StakFont.geist(12 * u))
								.stakLineHeight(16 * u, size: 12 * u, face: .geist)
								.foregroundStyle(Auth.subtitleGray)
						}
						VStack(spacing: 8 * u) {
							ForEach(0..<3, id: \.self) { i in
								QuickRow(text: Self.answers[i], look: look(i), selected: i == choice, marksPop: checkedHere) {
									choose(i)
								}
								.disabled(checked)
							}
						}
						if checked {
							// 12u under the rows: the prototype's -4u margin on the 16u gap.
							QuickResult(right: choice == Self.rightAnswer, rises: checkedHere)
								.padding(.top, -4 * u)
						}
					}
					.frame(maxWidth: .infinity, alignment: .leading)
					.padding(.horizontal, 24 * u)
					.padding(.top, 14 * u)
				}
				// Check on a short window (or at a large text size) brings the result into view 120 ms later with 14u to
				// spare - 250 ms EaseOut, at once under Reduce Motion: the prototype's revealInScroll(res), android's
				// RevealScroll (review fix, 2026-11-16). The scroll is the least that shows it; none when it already shows.
				.onChange(of: checkedHere) { _, now in
					guard now else { return }
					let move: Animation? = reduceMotion ? nil : .easeOut(duration: 0.25)
					DispatchQueue.main.asyncAfter(deadline: .now() + 0.12) {
						withAnimation(move) { proxy.scrollTo(QuickResult.scrollAnchor, anchor: nil) }
					}
				}
			}

			VStack(spacing: 10 * u) {
				AuthCta(text: checked ? "Continue" : "Check", enabled: choice >= 0) {
					if checked {
						onContinue()
					} else if choice >= 0 {
						check()
					}
				}
				AuthSecondaryButton(text: "Back", action: onBack)
			}
			.padding(.top, 8 * u)
			.padding(.bottom, 26 * u)
		}
		.background(StakColors.bg.ignoresSafeArea())
		.sensoryFeedback(.selection, trigger: feelSelect)
		.sensoryFeedback(.success, trigger: feelRight)
		.sensoryFeedback(.impact(weight: .light), trigger: feelWrong)
	}

	private func look(_ i: Int) -> QuickRowLook {
		if checked {
			if i == choice { return i == Self.rightAnswer ? .right : .wrong }
			return i == Self.rightAnswer && rightLit ? .right : .plain
		}
		return i == choice ? .chosen : .plain
	}

	private func choose(_ i: Int) {
		guard !checked else { return }
		choice = i
		OnboardingDraft.shared.quickChoice = i
		feelSelect += 1
	}

	/// One try: the rows lock, the choice is marked, the right row lights 200 ms after a wrong one, the result rises.
	private func check() {
		guard !checked, choice >= 0 else { return }
		let isRight = choice == Self.rightAnswer
		checkedHere = true
		checked = true
		OnboardingDraft.shared.quickChecked = true
		if isRight {
			rightLit = true
			feelRight += 1
		} else {
			feelWrong += 1
			DispatchQueue.main.asyncAfter(deadline: .now() + 0.2) { rightLit = true }
		}
		// The result is read out, as the prototype's polite live region does.
		let said: String = isRight ? "Right. " + quickRightLesson : "Not quite. " + quickWrongLesson
		UIAccessibility.post(notification: .announcement, argument: said)
	}
}

/// The practice card's line, restated (SwipeTutorialView's deck[0]): #181F30 r14, 16u padding, the ticker line on
/// the left, the price over the day's change on the right. VoiceOver reads it as one element.
private struct QuickContextCard: View {
	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		HStack(alignment: .center, spacing: 12 * u) {
			Text("NVDA · NVIDIA Corp")
				.font(StakFont.geist(12 * u, .medium))
				.stakLineHeight(16 * u, size: 12 * u, face: .geist)
				.foregroundStyle(StakColors.textPrimary)
			Spacer(minLength: 0)
			VStack(alignment: .trailing, spacing: 0) {
				Text("$122.10")
					.font(StakFont.sora(14 * u, .semiBold))
					.stakLineHeight(18 * u, size: 14 * u, face: .sora)
					.foregroundStyle(StakColors.textPrimary)
				// The deck card's colour for up (Disc.green), as on the card.
				Text("▲ 2.4% today")
					.font(StakFont.geist(11 * u))
					.stakLineHeight(14 * u, size: 11 * u, face: .geist)
					.foregroundStyle(Disc.green)
			}
		}
		.padding(16 * u)
		.frame(maxWidth: .infinity)
		.background(Auth.inputBg, in: RoundedRectangle(cornerRadius: 14 * u))
		.accessibilityElement(children: .ignore)
		.accessibilityLabel("NVDA, NVIDIA Corp, $122.10, up 2.4% today")
	}
}

/// One answer: full width, at least 56u tall, 8u x 14u padding, #181F30 r14, Geist Medium 13 on 17 white, an 18u
/// mark box at the end (10u gap). Borders, inside: unchosen 1u white 10%; chosen 1u teal 50%; after Check 1.5u teal
/// (right) or #819ABB (wrong); each change crossfades over 150 ms EaseOut. A radio for VoiceOver.
private struct QuickRow: View {
	let text: String
	let look: QuickRowLook
	let selected: Bool
	let marksPop: Bool
	let action: () -> Void

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		Button(action: action) {
			HStack(spacing: 10 * u) {
				Text(text)
					.font(StakFont.geist(13 * u, .medium))
					.stakLineHeight(17 * u, size: 13 * u, face: .geist)
					.foregroundStyle(StakColors.textPrimary)
					.multilineTextAlignment(.leading)
					.frame(maxWidth: .infinity, alignment: .leading)
				ZStack {
					if look == .right || look == .wrong {
						PopIn(animate: marksPop) {
							Text(look == .right ? "✓" : "×")
								.font(StakFont.geist(14 * u, .medium))
								.foregroundStyle(look == .right ? Auth.linkTeal : StakColors.muted)
						}
					}
				}
				.frame(width: 18 * u, height: 18 * u)
				// F-E (owner's yes, 2026-11-16): the mark is for the eye only - VoiceOver does not read "check mark" or
				// "multiplication sign"; the result card's "Right." / "Not quite." (announced at Check) says it.
				.accessibilityHidden(true)
			}
			.padding(.horizontal, 14 * u)
			.padding(.vertical, 8 * u)
			.frame(maxWidth: .infinity, minHeight: 56 * u)
			.background(Auth.inputBg, in: RoundedRectangle(cornerRadius: 14 * u))
			.overlay(
				RoundedRectangle(cornerRadius: 14 * u)
					.strokeBorder(borderColor, lineWidth: borderWidth * u)
					.animation(.easeOut(duration: 0.15), value: look)
			)
			.contentShape(Rectangle())
		}
		.buttonStyle(.pressDim)
		.accessibilityAddTraits(selected ? [.isSelected] : [])
	}

	private var borderColor: Color {
		switch look {
		case .plain: return Color(argb: 0x1AFFFFFF)
		case .chosen: return Color(argb: 0x8069B3CA)
		case .right: return Auth.linkTeal
		case .wrong: return StakColors.muted
		}
	}

	private var borderWidth: CGFloat {
		switch look {
		case .plain, .chosen: return 1
		case .right, .wrong: return 1.5
		}
	}
}

/// The lesson after Check: 14u x 16u padding, r14, 6u between title and body; right is #181F30 under a teal 12%
/// layer with a teal "Right.", wrong plain #181F30 with a white "Not quite."; the 24u STAK mark 8u before the title
/// nods 200 ms after Check (P4). It rises 12u over 260 ms EaseOut when Check was tapped on this visit.
private struct QuickResult: View {
	let right: Bool
	let rises: Bool

	@State private var tilt: Double = 0
	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	/// The scroll target hanging 14u under the card (QuickCheckView brings it into view after Check).
	static let scrollAnchor = "stak.quickCheck.result"

	var body: some View {
		let u = figmaUnit
		RiseIn(animate: rises, distance: 12, duration: 0.26) {
			VStack(alignment: .leading, spacing: 6 * u) {
				HStack(spacing: 8 * u) {
					GuideMark(size: 24, mark: 14)
						.rotationEffect(.degrees(tilt))
					Text(right ? "Right." : "Not quite.")
						.font(StakFont.sora(16 * u, .semiBold))
						.stakLineHeight(20 * u, size: 16 * u, face: .sora)
						.foregroundStyle(right ? Auth.linkTeal : StakColors.textPrimary)
				}
				Text(right ? quickRightLesson : quickWrongLesson)
					.font(StakFont.geist(12 * u))
					.stakLineHeight(17 * u, size: 12 * u, face: .geist)
					.foregroundStyle(Auth.subtitleGray)
					.fixedSize(horizontal: false, vertical: true)
			}
			.padding(.vertical, 14 * u)
			.padding(.horizontal, 16 * u)
			.frame(maxWidth: .infinity, alignment: .leading)
			.background(right ? Color(argb: 0x1F69B3CA) : Color.clear, in: RoundedRectangle(cornerRadius: 14 * u))
			.background(Auth.inputBg, in: RoundedRectangle(cornerRadius: 14 * u))
		}
		.overlay(alignment: .bottom) {
			// The scroll target: a strip hanging 14u under the card, so the whole card and 14u show (as GuideVoice's).
			Color.clear
				.frame(height: 14 * u)
				.alignmentGuide(.bottom) { d in d[.top] }
				.id(QuickResult.scrollAnchor)
				.allowsHitTesting(false)
				.accessibilityHidden(true)
		}
		.accessibilityElement(children: .combine)
		.onAppear {
			guard rises, !reduceMotion else { return }
			OnboardingFeel.nod($tilt, delay: 0.2)
		}
	}
}
