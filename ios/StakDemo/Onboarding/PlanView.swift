import SwiftUI

/// Your plan's three daily goals (owner picks P8 + P9, 2026-11-16: "all"; the prototype's PLAN_GOALS): the cards a
/// day, the row's title and detail, and what the STAK mark says when it is chosen. Internal: Profile · Taste & risk
/// reads the title and the detail for its Daily goal row. Mirrors android PlanGoals.
enum PlanGoals {
	struct Goal {
		let cards: Int
		let title: String
		let detail: String
		let reaction: String
	}

	static let all: [Goal] = [
		Goal(cards: 4, title: "A quick look", detail: "4 cards a day · about a minute", reaction: "Short and doable."),
		Goal(cards: 8, title: "Steady", detail: "8 cards a day · about 2 minutes", reaction: "A good daily rhythm."),
		Goal(cards: 12, title: "The full deck", detail: "All 12 cards · about 3 minutes", reaction: "The whole deck. Nice.")
	]

	/// The row for a goal; 0 (none: the persona, older accounts) and anything else read as the full deck.
	static func goal(_ cards: Int) -> Goal {
		all.first(where: { $0.cards == cards }) ?? all[2]
	}

	static func title(_ cards: Int) -> String { goal(cards).title }
	static func detail(_ cards: Int) -> String { goal(cards).detail }
}

/// Your plan (new screen, owner picks P8 + P9, 2026-11-16: "all"; the clickable prototype's BUILD.plan). Out of the
/// onboarding since 2026-11-21 (owner: "remove this page i dont want it in the onboarding process"; brief 4c C2): it
/// opens only from Profile · Taste & risk's Daily goal "Change" (QuizRetakeFlow), which the ruling keeps. It shows
/// the kicker "STEP · YOUR PLAN" (no bar: the numbered steps ended at 6 of 6), the
/// DAILY GOAL rows (4, 8 or 12 cards; nothing preselected, Continue at half strength until one is chosen; the STAK mark
/// says the row's line under them), YOUR STREAK - a week of seven 12u dots whose first is today's teal ring, drawn
/// closed 300 ms in over 500 ms FastOutSlowIn - and PRACTICE MONEY. Change mode (Profile · Taste & risk's Daily goal
/// row, QuizRetake.active): the current goal is preselected (none for an unset goal) and Continue writes it
/// (UserProfile.dailyGoal; no draft since C2) and returns there. Built from the skeletons the size build treats: Permissions'
/// header, MatrixQuizView's scrolling body, the usual CTA column. Mirrors android ui/onboarding/PlanScreen.kt.
struct PlanView: View {
	let onBack: () -> Void
	let onContinue: () -> Void
	/// False draws today's ring full at once. Since C2 (2026-11-21) every caller passes the default - the onboarding's
	/// Back from Create account, which passed `anim != .pushLeft`, is gone. Declared before `mayPop` - memberwise order.
	var entrance: Bool = true
	/// May Continue act now? Its stack's own test at the tap (G1 of finish brief 5g; lead, 2026-12-15 - R4 of brief
	/// 5f: "a control whose job ends in a pop ... does NOTHING while R1's wait is on"). In the Profile retake Continue
	/// writes the goal and ends the retake with a pop (QuizRetakeFlow.finish), so it asks before it writes
	/// (QuizRetakeFlow.mayEnd); the default serves a caller whose Continue pops nothing. Android's PlanScreen still
	/// writes the goal before its NavHost asks (ui/onboarding/PlanScreen.kt, read 2026-12-15): its mirror is owed.
	/// Declared last - memberwise order.
	var mayPop: () -> Bool = { true }

	/// The goal chosen (4, 8 or 12); 0 = none yet.
	@State private var chosen: Int = PlanView.startGoal()
	/// A row was chosen on this visit: its check pops in (a return shows the kept one at once).
	@State private var changed = false
	@State private var ringDrawn = false
	@State private var feelSelect = 0
	/// Private wrapped state - not a memberwise argument.
	@Environment(\.accessibilityReduceMotion) private var reduceMotion
	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	/// The account's goal when it is one of the three; nothing chosen while it is unset (0, read elsewhere as the full
	/// deck). The onboarding's draft branch went with Your plan's place in the flow (C2, 2026-11-21; as android's
	/// PlanScreen).
	private static func startGoal() -> Int {
		let current = UserProfile.shared.dailyGoal
		return [4, 8, 12].contains(current) ? current : 0
	}

	var body: some View {
		let u = figmaUnit
		let reaction: String = PlanGoals.all.first(where: { $0.cards == chosen })?.reaction ?? ""
		let ringFull: Bool = ringDrawn || !entrance || reduceMotion
		Artboard {
			HStack {
				AuthBackCircle(action: onBack)
				Spacer()
			}
			.padding(.horizontal, 20 * u)
			.padding(.top, 10 * u)
			.padding(.bottom, 4 * u)
			OnboardingKicker(text: "STEP · YOUR PLAN")

			ScrollViewReader { proxy in
				ScrollView {
					VStack(alignment: .leading, spacing: 18 * u) {
						VStack(alignment: .leading, spacing: 12 * u) {
							Text("Here’s your plan.")
								.font(StakFont.sora(26 * u, .semiBold))
								.stakLineHeight(33 * u, size: 26 * u, face: .sora)
								.foregroundStyle(StakColors.textPrimary)
							Text("A few cards a day is how this sticks.")
								.font(StakFont.geist(12 * u))
								.stakLineHeight(16 * u, size: 12 * u, face: .geist)
								.foregroundStyle(Auth.subtitleGray)
								.frame(width: 276 * u, alignment: .leading)
						}

						// DAILY GOAL (P9): 10u between its parts; the voice's slot (16u while empty) sits 10u under the rows,
						// at rest too, as the prototype's .plan-sec and android draw it.
						VStack(alignment: .leading, spacing: 0) {
							VStack(alignment: .leading, spacing: 10 * u) {
								PlanEyebrow(text: "DAILY GOAL")
								VStack(spacing: 8 * u) {
									ForEach(PlanGoals.all, id: \.cards) { goal in
										PlanGoalRow(goal: goal, selected: chosen == goal.cards, checkPops: changed) {
											choose(goal.cards)
										}
									}
								}
							}
							GuideVoice(text: reaction, gap: 10, scroll: proxy)
						}

						// YOUR STREAK (P8).
						VStack(alignment: .leading, spacing: 10 * u) {
							PlanEyebrow(text: "YOUR STREAK")
							PlanWeek(todayRing: ringFull ? 1 : 0)
							Text("Swipe one card a day to keep it going. Day 1 starts with your first swipe of today’s deck.")
								.font(StakFont.geist(12 * u))
								.stakLineHeight(16 * u, size: 12 * u, face: .geist)
								.foregroundStyle(Auth.subtitleGray)
						}

						// PRACTICE MONEY (P8): one text, "$10,000" in Geist Medium white (interpolated, not Text + Text, which
						// the iOS 26 SDK deprecates).
						VStack(alignment: .leading, spacing: 10 * u) {
							PlanEyebrow(text: "PRACTICE MONEY")
							Text("\(Text("$10,000").font(StakFont.geist(12 * u, .medium)).foregroundColor(Color.white)) for practice buys. It’s not real money.")
								.font(StakFont.geist(12 * u))
								.stakLineHeight(16 * u, size: 12 * u, face: .geist)
								.foregroundStyle(Auth.subtitleGray)
						}
					}
					.frame(maxWidth: .infinity, alignment: .leading)
					.padding(.horizontal, 24 * u)
					.padding(.top, 14 * u)
				}
			}

			VStack(spacing: 10 * u) {
				AuthCta(text: "Continue", enabled: chosen > 0) {
					// G1 (lead, 2026-12-15; finish brief 5g): the stack is asked before the goal is written (mayPop) - a
					// Continue its pop would refuse changes nothing.
					guard chosen > 0, mayPop() else { return }
					UserProfile.shared.dailyGoal = chosen
					onContinue()
				}
				AuthSecondaryButton(text: "Back", action: onBack)
			}
			.padding(.top, 8 * u)
			.padding(.bottom, 26 * u)
		}
		.background(StakColors.bg.ignoresSafeArea())
		.sensoryFeedback(.selection, trigger: feelSelect)
		.onAppear {
			// Today's ring draws closed 300 ms in over 500 ms FastOutSlowIn; on Back or Reduce Motion it is drawn full.
			guard !ringDrawn, entrance, !reduceMotion else { return }
			withAnimation(.timingCurve(0.4, 0, 0.2, 1, duration: 0.5).delay(0.3)) { ringDrawn = true }
		}
	}

	private func choose(_ cards: Int) {
		if chosen != cards { changed = true }
		chosen = cards
		feelSelect += 1
	}
}

/// "DAILY GOAL" / "YOUR STREAK" / "PRACTICE MONEY": Geist Medium 10 on 13 (Geist's natural pitch at 10, so no line
/// height to add), 1.2 tracking, #5C6B85 - written like Profile setup's "DISPLAY NAME".
private struct PlanEyebrow: View {
	let text: String

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		Text(text)
			.font(StakFont.geist(10 * u, .medium))
			.tracking(1.2 * u)
			.foregroundStyle(Auth.faintText)
	}
}

/// One goal row: full width, at least 62u tall, 10u x 16u padding, #181F30 r14; Geist Medium 14 on 18 white over (3u)
/// Geist 11 on 14 #ACAFB1. Chosen: a 1u teal 50% border (150 ms EaseOut) and a teal ✓ (Geist Medium 14, 16u box) at
/// the end that pops in. A radio for VoiceOver.
private struct PlanGoalRow: View {
	let goal: PlanGoals.Goal
	let selected: Bool
	let checkPops: Bool
	let action: () -> Void

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		Button(action: action) {
			HStack(spacing: 10 * u) {
				VStack(alignment: .leading, spacing: 3 * u) {
					Text(goal.title)
						.font(StakFont.geist(14 * u, .medium))
						.stakLineHeight(18 * u, size: 14 * u, face: .geist)
						.foregroundStyle(StakColors.textPrimary)
					Text(goal.detail)
						.font(StakFont.geist(11 * u))
						.stakLineHeight(14 * u, size: 11 * u, face: .geist)
						.foregroundStyle(Auth.subtitleGray)
				}
				.frame(maxWidth: .infinity, alignment: .leading)
				ZStack {
					if selected {
						PopIn(animate: checkPops) {
							Text("✓")
								.font(StakFont.geist(14 * u, .medium))
								.foregroundStyle(Auth.linkTeal)
						}
					}
				}
				.frame(width: 16 * u, height: 16 * u)
				// F-E (owner's yes, 2026-11-16): the ✓ is for the eye only - VoiceOver hears the row's Selected trait
				// instead of "check mark".
				.accessibilityHidden(true)
			}
			.padding(.vertical, 10 * u)
			.padding(.horizontal, 16 * u)
			.frame(maxWidth: .infinity, minHeight: 62 * u)
			.background(Auth.inputBg, in: RoundedRectangle(cornerRadius: 14 * u))
			.overlay(
				RoundedRectangle(cornerRadius: 14 * u)
					.strokeBorder(Color(argb: 0x8069B3CA), lineWidth: 1 * u)
					.opacity(selected ? 1 : 0)
					.animation(.easeOut(duration: 0.15), value: selected)
			)
			.contentShape(Rectangle())
		}
		.buttonStyle(.pressDim)
		.accessibilityAddTraits(selected ? [.isSelected] : [])
	}
}

/// The week: seven 12u dots spread across the full width, each with its label 6u under it (Geist 9 on 11). Today's is
/// a teal ring (radius 5.25u, stroke 1.5u, no fill) with "Today" in teal hanging from its left edge; the next six are
/// #2A3346 dots with the phone's one-letter day names in #5C6B85, centred. One element for VoiceOver.
private struct PlanWeek: View {
	/// Today's ring, 0 (not drawn) to 1 (closed).
	let todayRing: CGFloat

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		let labels: [String] = PlanWeek.dayLabels()
		HStack(alignment: .top, spacing: 0) {
			ForEach(0..<7, id: \.self) { i in
				if i > 0 { Spacer(minLength: 0) }
				PlanDay(label: labels[i], today: i == 0, ring: todayRing)
			}
		}
		.frame(maxWidth: .infinity)
		.padding(.bottom, 2 * u)
		.accessibilityElement(children: .ignore)
		.accessibilityLabel("This week. Today is ready to be day 1.")
	}

	/// "Today", then the next six days' one-letter names in the phone's language.
	private static func dayLabels() -> [String] {
		let calendar = Calendar.current
		let symbols = calendar.veryShortWeekdaySymbols
		let now = Date()
		var labels: [String] = ["Today"]
		for offset in 1...6 {
			let day = calendar.date(byAdding: .day, value: offset, to: now) ?? now
			let weekday = calendar.component(.weekday, from: day)
			labels.append(symbols.isEmpty ? "" : symbols[(weekday - 1) % symbols.count])
		}
		return labels
	}
}

/// One day of the week row: the 12u dot (today's ring) and its label; the column is 12u wide, so "Today" overflows to
/// the right from the dot's left edge.
private struct PlanDay: View {
	let label: String
	let today: Bool
	let ring: CGFloat

	/// The window's artboard unit (StakWindow; owner pick C, 2026-11-16). Private wrapped state - not a memberwise argument.
	@Environment(\.figmaUnit) private var figmaUnit

	var body: some View {
		let u = figmaUnit
		VStack(alignment: today ? .leading : .center, spacing: 6 * u) {
			if today {
				FillRing(progress: ring, lineWidth: 1.5 * u)
					.frame(width: 12 * u, height: 12 * u)
			} else {
				Circle()
					.fill(Auth.dividerLine)
					.frame(width: 12 * u, height: 12 * u)
			}
			Text(label)
				.font(StakFont.geist(9 * u))
				.stakLineHeight(11 * u, size: 9 * u, face: .geist)
				.foregroundStyle(today ? Auth.linkTeal : Auth.faintText)
				.lineLimit(1)
				.fixedSize()
		}
		.frame(width: 12 * u, alignment: today ? .leading : .center)
	}
}
