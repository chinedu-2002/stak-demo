import SwiftUI
import LocalAuthentication

/// The account lock the permissions step promises (Codex review, PR #167): a
/// signed-in user who left "Account security" on unlocks with Face ID, Touch ID
/// or the passcode before Home. The 00 Splash stays as the backdrop; a
/// cancelled prompt offers a tap to retry. A device with nothing enrolled cannot
/// enforce a lock and passes through. Mirrors android BiometricGate.
/// I1 (lead, 2026-11-22; finish brief 5e - the twin of android's A1, whose gate asks at ON_START): the gate asks when
/// the scene is ACTIVE, not when it appears. The re-lock raises it while the scene is leaving (RootFlowView sets
/// `relocked` as soon as the scene is not active), and there the system cancels the evaluation at once: the user came
/// back to "Tap to unlock STAK" and had to tap for the prompt. A gate that appears in an active scene - a cold start's -
/// asks at once, as before; one that appears while the scene is away asks when the scene is active again, once for
/// each return.
/// F-I1 (lead, 2026-11-22; finish brief 5f - the twin of android's A1 b): on a phone with nothing to ask with - no
/// passcode; every Simulator until Face ID is enrolled - the re-lock raises no gate at all (RootFlowView reads
/// `canAsk`, the one shared check), so a return never flashes the splash. Until then a gate went up at every change
/// away from active - leaving, into the background, and again on the way back in - and each passed straight through
/// here, the splash fading out over the unlock's 350 ms on every return (review of step 5e, 2026-11-22). The gate no
/// longer passes through as it appears, either: `.task` is the literal rule, and `prompt`'s own check is the
/// pass-through that is left - for a cold start's gate on such a phone, and for a passcode removed while a gate is
/// up. Each raise is a gate of its own (RootFlowView's lockRound), so `asked` never comes back set from a gate that
/// was still leaving.
struct LockGateView: View {
	let onUnlocked: () -> Void

	@State private var failed = false
	/// The prompt has been asked for since the scene last came to the front (I1). The background clears it, so a real
	/// return asks again. Face ID's own sheet makes the scene inactive, never background, so its end asks no second
	/// time, and a cancelled prompt rests on "Tap to unlock STAK" until a tap or a real return. Private wrapped state -
	/// not a memberwise argument.
	@State private var asked = false
	/// The scene's phase (I1), as RootFlowView reads it. Private wrapped state - not a memberwise argument.
	@Environment(\.scenePhase) private var scenePhase

	var body: some View {
		ZStack(alignment: .bottom) {
			SplashView(onContinue: {})
			if failed {
				Text("Tap to unlock STAK")
					.font(StakFont.geist(14))
					.foregroundStyle(StakColors.textPrimary.opacity(0.7))
					.padding(.bottom, 80)
			}
		}
		.contentShape(Rectangle())
		.onTapGesture { if failed { failed = false; prompt() } }
		// G2 (lead, 2026-12-15; finish brief 5g - R5 of brief 5f; older than round 5): the gate is modal for VoiceOver,
		// the re-lock's and the cold start's alike - one accessibility container, its own parts still read one by one
		// (the STAK mark, the two lines, "Tap to unlock STAK"), carrying the modal trait: while it is up, what lies
		// beside it in the tree - the shell beneath a re-lock, which RootFlowView hides as well, or the splash a cold
		// start is leaving - is not navigated. Nothing drawn changes, and nothing changes without VoiceOver.
		.accessibilityElement(children: .contain)
		.accessibilityAddTraits(.isModal)
		// I1: at once only in an active scene - a cold start's gate, as before. A gate raised while the scene is away
		// waits. F-I1 (lead, 2026-11-22; finish brief 5f): the literal rule - nothing passes through here any more.
		// The re-lock raises no gate on a phone that cannot ask (RootFlowView), and `prompt` lets such a phone
		// through by itself where a gate is up all the same (a cold start; a passcode removed meanwhile)...
		.task {
			if scenePhase == .active, !asked { asked = true; failed = false; prompt() }
		}
		// ...and otherwise when the scene is next active: the re-lock's gate, raised as the scene leaves, and any gate
		// left for the background and come back to. The closure's new value is read, not the stored property, which a
		// closure can hold from an earlier render.
		.onChange(of: scenePhase) { _, next in
			if next == .background { asked = false }
			if next == .active, !asked { asked = true; failed = false; prompt() }
		}
	}

	/// The phone has something to ask with - a passcode, Face ID or Touch ID: the check `prompt` itself opens with
	/// (I1). F-I1 (lead, 2026-11-22; finish brief 5f): a static member now, read by RootFlowView's re-lock, which
	/// raises no gate where this is false - the one shared check android's A1 has (AccountLock.canAsk, read by its
	/// gate and by its ON_STOP observer, ui/onboarding/BiometricGate.kt). Static and computed - not a memberwise
	/// argument.
	static var canAsk: Bool {
		LAContext().canEvaluatePolicy(.deviceOwnerAuthentication, error: nil)
	}

	private func prompt() {
		let context = LAContext()
		var error: NSError?
		guard context.canEvaluatePolicy(.deviceOwnerAuthentication, error: &error) else { onUnlocked(); return }
		context.evaluatePolicy(.deviceOwnerAuthentication, localizedReason: "Unlock STAK") { ok, _ in
			DispatchQueue.main.async { if ok { onUnlocked() } else { failed = true } }
		}
	}
}
