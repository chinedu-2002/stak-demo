package com.stak.demo.ui.onboarding

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberUpdatedState
import androidx.compose.runtime.setValue
import androidx.compose.runtime.snapshotFlow
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalWindowInfo
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.lifecycleScope
import com.stak.demo.navigation.StakRoutes
import com.stak.demo.ui.theme.Geist
import com.stak.demo.ui.theme.StakColors
import kotlinx.coroutines.launch

/**
 * A1 (lead ruling, finish brief 5e, 2026-11-22; review NAV-1): the account lock's one test of the phone and its pure
 * rules - when the gate goes up, when it asks, when an unlock acts - in one place, so the gate ([BiometricGate]) and the
 * re-lock (StakRoot's ON_STOP observer) cannot disagree and the JVM tests hold the rules (AccountLockTest).
 * What it repairs: the re-lock pushed the gate while the app was leaving, the gate asked in its first composition -
 * which Compose 1.7 runs while the activity is stopped - and androidx.biometric 1.1.0 returns without any callback when
 * the fragment state is saved (BiometricPrompt.authenticateInternal). So on a phone that has a screen lock the user came
 * back to the splash backdrop with no prompt and no retry line, until the app was killed. StakTest has no screen lock,
 * where the gate passes straight through, so no walk had seen it.
 * A-H1 (lead ruling W1, finish brief 5h, 2026-12-15): walk 7 then saw the gate with a PIN set. It asked, and on two
 * paths the system took the unlock screen away at once, because STAK's window was not on screen yet. So "when it asks"
 * is now a test of four states, the window's input focus among them ([asks] has the reason and the walk's logs).
 * The iOS twin of the ask is LockGateView's scenePhase rule (finish brief 5e, I1). A-H1 has no iOS twin: that rule
 * already asks on a state, and a relaunch after the system ended the app is a cold start there (finish brief 5h).
 */
internal object AccountLock {
	/** What the gate asks with: a fingerprint or a face (Class 2 or better), or the screen lock's PIN, pattern or password. */
	const val AUTHENTICATORS: Int = androidx.biometric.BiometricManager.Authenticators.BIOMETRIC_WEAK or
		androidx.biometric.BiometricManager.Authenticators.DEVICE_CREDENTIAL

	/**
	 * Can this phone ask - is a screen lock, or a biometric, set up for [AUTHENTICATORS]? The one check: the gate and the
	 * re-lock both read it, and neither keeps a copy of its own. A phone with nothing enrolled cannot enforce a lock.
	 */
	fun canAsk(context: android.content.Context): Boolean =
		androidx.biometric.BiometricManager.from(context).canAuthenticate(AUTHENTICATORS) == androidx.biometric.BiometricManager.BIOMETRIC_SUCCESS

	/**
	 * When to push: the app has left the foreground (ON_STOP) - does the gate go up over the page on top ([route])? For a
	 * signed-in account with Account security on, over any page but the gate itself and the splash - the conditions the
	 * re-lock always had - and only on a phone that can ask ([canAsk], read last and only then). A phone with nothing
	 * enrolled gets no gate on a return: what its user saw before (the gate passed straight through, out of sight), and
	 * never a flash of the splash.
	 */
	fun relocks(signedIn: Boolean, accountLock: Boolean, route: String?, canAsk: () -> Boolean): Boolean =
		signedIn && accountLock && route != null && route != StakRoutes.LOCK && route != StakRoutes.SPLASH && canAsk()

	/**
	 * When to ask: a test of STATE, not of an event - does the gate ask now? Only when all four hold: the gate is waiting
	 * to ask ([armed]: a new gate is, and after that one whose page's stop found no ask out - [armsOnStop]), no ask is
	 * out ([asking]: true from authenticate until the prompt's success or error), the gate's page is started ([started]:
	 * the app is in front) and STAK's own window has the input focus ([focused]). The gate makes the test each time
	 * [started] or [focused] turns true - its page's ON_START, the focus arriving - so neither can be missed: a gate
	 * composed already started and focused (the cold start's, after the splash) asks at once; one that is started
	 * without the focus asks when the focus arrives; one that has the focus but is not started asks at its start.
	 * The system's own credential screen (the one androidx.biometric opens on Android 9 and older) is another activity,
	 * so this one stops and starts again around it with the ask still out: that stop arms nothing, so neither that start
	 * nor the focus coming back asks anything - whichever of the prompt's answer, that start and the focus comes first
	 * (step 5e's review, 5E-A1-1, 2026-11-22; BiometricGate's note). A cancelled prompt has ended its ask and has armed
	 * nothing, so it is never asked again by itself - it rests on the retry line, and the focus coming back to STAK when
	 * a prompt has gone (cancelled, failed, or taken away by the system) asks nothing.
	 * A-H1 (lead ruling W1, finish brief 5h, 2026-12-15; walk 7 part A on StakTest with a PIN set): until then the rule
	 * was [armed] and no ask out, tested at the page's ON_START alone (asksOnStart; A1, finish brief 5e). But "started" -
	 * and "resumed", and "top resumed" - all come before STAK's window is on screen. A moment after every ask the system
	 * checks which task is on top (SystemUI's AuthController: "Task stack changed") and, when that is not STAK's yet,
	 * takes the unlock screen away with the code of the user's own cancel (error 10) - the app cannot tell the two
	 * apart - and the gate then rested on "Tap to unlock STAK" until a tap. Seen on the relaunch after process death
	 * with the gate up, 3 of 3 (the ask 1.9 s after "top resumed", the launcher found on top 0.25 s later, STAK's first
	 * frame shown 1.7 s after the ask and its window focused only after that), and on a return with the system photo
	 * picker on top, 1 of 1 (STAK started and never resumed, the ask taken away 0.17 s later, the focus back only when
	 * the picker had gone); never on a plain return or a cold start, where the same check follows every ask and passes
	 * because the live process shows its window in time. The window's input focus is the first signal that comes after
	 * the window is on screen. The walk's logs (round5/walk7/B): D1_logcat_relaunch.txt, F3d_logcat_whole.txt and
	 * B1_logcat_whole_block.txt.
	 */
	fun asks(armed: Boolean, asking: Boolean, started: Boolean, focused: Boolean): Boolean = armed && !asking && started && focused

	/**
	 * ... and which stop arms the ask that follows it: one that finds no ask out - the app has really left the gate,
	 * which sat on its retry line, so the return asks (at its start, or when the focus then arrives - [asks]). A stop
	 * with the ask still out is the credential screen over this activity, or the app left with the prompt up: what
	 * follows it is that prompt's own answer, never a second ask.
	 */
	fun armsOnStop(asking: Boolean): Boolean = !asking

	/** ... and a tap on the gate, or Back, asks again only from that retry line ([failed]: the last prompt ended in an error). */
	fun retries(failed: Boolean): Boolean = failed

	/**
	 * When an unlock acts: only while the gate is the page on top ([route]). A late or repeated callback then pops
	 * nothing: the page beneath the gate can only be reached by the one unlock that finds the gate up.
	 */
	fun unlocks(route: String?): Boolean = route == StakRoutes.LOCK
}

/**
 * J2 (= A1 g; owner, 2026-12-16, to "While Account security is on, should STAK hide its screen in the phone's recent-apps
 * view?": "Hide it (Recommended)" - "On Android 13 and newer, STAK's card in recent apps shows a blank screen. Screenshots
 * still work. The iPhone app covers its app-switcher picture the same way."; lead, finish brief 5j): the recent-apps
 * picture's rule. While an account is signed in with Account security on ([hides]), the activity asks the system to take
 * no screenshot of it for the recents screen (Activity.setRecentsScreenshotEnabled(false), API 33): STAK's card there
 * shows the system's placeholder instead of the last page - drawn from the theme, whose android:colorBackground STAK does
 * not set (Activity.java API 35, 5511-5514 and the method's javadoc; what it looks like is walk 8's to record). In every
 * other case - signed out, or the setting off - the screenshot is allowed (true), as before. Never FLAG_SECURE: the owner
 * was told "Screenshots still work", and this call touches only the recents picture (its javadoc: the system "may still
 * take screenshots ... when the user takes a screenshot of the entire screen"). Nothing below Android 13 ([applies]), as
 * the owner was told. MainActivity applies it ([follow]) when each activity instance is created - a recreated one included
 * - and again at each change of either value, read as the snapshot state they are (Session.signedIn and
 * UserProfile.accountLock, the two the re-lock reads, [AccountLock.relocks]). The rule is the setting, not the gate: a
 * phone that cannot ask (no screen lock) hides the picture as well. The iOS twin is finish brief 5j's (its gate already
 * rises at .inactive; a cover for a phone that cannot ask).
 */
internal object RecentsPrivacy {
	/** Android 13, where Activity.setRecentsScreenshotEnabled begins - the owner was told "On Android 13 and newer". */
	const val MIN_SDK = 33

	/** Is STAK's recents picture hidden: signed in with Account security on - and only then. */
	fun hides(signedIn: Boolean, accountLock: Boolean): Boolean = signedIn && accountLock

	/** Does the rule run on a phone of this API level ([sdk]: Build.VERSION.SDK_INT)? */
	fun applies(sdk: Int): Boolean = sdk >= MIN_SDK

	/**
	 * Applies the rule to [activity] at once (the snapshot flow hands over the values as they are, inside the call: the
	 * activity's lifecycleScope starts on Main.immediate) and again at every change of either value, for as long as this
	 * activity lives - its lifecycleScope ends with it, and a recreated activity calls this from its own onCreate.
	 */
	fun follow(activity: androidx.activity.ComponentActivity) {
		if (!applies(android.os.Build.VERSION.SDK_INT)) return
		activity.lifecycleScope.launch {
			snapshotFlow { hides(signedIn = com.stak.demo.ui.Session.signedIn, accountLock = com.stak.demo.ui.UserProfile.accountLock) }
				.collect { hide ->
					if (android.os.Build.VERSION.SDK_INT >= android.os.Build.VERSION_CODES.TIRAMISU) activity.setRecentsScreenshotEnabled(!hide)
				}
		}
	}
}

/**
 * The account lock the permissions step promises (Codex review, PR #167
 * mirror): a signed-in user who left "Account security" on unlocks with
 * biometrics or the device credential before Home. The 00 Splash stays as
 * the backdrop; a cancelled prompt offers a tap to retry. A device with
 * nothing enrolled cannot enforce a lock and passes through.
 * A1 (lead ruling, finish brief 5e, 2026-11-22): the gate asks when its page is STARTED - the app is in front - not in
 * its first composition, which for a re-lock runs while the activity is stopped ([AccountLock]). On a cold start the
 * page starts at once, so the timing there is unchanged. A phone with nothing enrolled no longer gets the gate on a
 * return at all (StakRoot's ON_STOP observer); the pass-through here stays as the fallback - a cold start, a screen
 * lock removed while the gate is up.
 * A-H1 (lead ruling W1, finish brief 5h, 2026-12-15; walk 7 part A): "started" is no longer the whole rule. The gate
 * asks when its page is started AND STAK's window has the input focus - a test of state, made when either turns true
 * ([AccountLock.asks] has the reason and the walk's logs; the note at the two triggers below). On a cold start the gate
 * is composed started and focused, so the timing there is still unchanged; a return asks when the window has the focus,
 * a moment after its start; the relaunch after process death and a return under the system photo picker ask when the
 * focus arrives, where they used to ask too early and lose the unlock screen. The pass-through waits for the same
 * moment, and still never shows the retry line.
 */
@Composable
fun BiometricGate(onUnlocked: () -> Unit) {
	val context = LocalContext.current
	val activity = context as? androidx.fragment.app.FragmentActivity
	// A-H1 (lead ruling W1, finish brief 5h, 2026-12-15): what the ask's test of state reads. This page's own lifecycle
	// owner - inside the NavHost the LOCK back-stack entry, the one the two LifecycleEventEffects below observe by
	// default; a gate that an unlock has popped is no longer started, so nothing asks through its fade-out. And the
	// window STAK's Compose tree sits in, the activity's: its ComposeView sets isWindowFocused from onWindowFocusChanged
	// (and from hasWindowFocus() when it is attached) - a snapshot state (read in compose ui 1.7.2: WindowInfo.kt,
	// AndroidComposeView.android.kt). A sheet or dialog of STAK's own is another window: while one is up, this one has
	// no focus.
	val lifecycleOwner = androidx.lifecycle.compose.LocalLifecycleOwner.current
	val windowInfo = LocalWindowInfo.current
	var failed by remember { mutableStateOf(false) }
	// A1 c: an ask is out - true from authenticate(info) until the prompt's success or error. Plain remembered state: a
	// new gate, or a new process, starts with none.
	var asking by remember { mutableStateOf(false) }
	// A1 c, after step 5e's review (5E-A1-1, 2026-11-22): this page's next start asks. A new gate's first start does; an
	// ask uses it up; only a stop that finds no ask out sets it again (AccountLock.armsOnStop, the note below).
	// A-H1 (2026-12-15): it is the one token of the next ask, whichever trigger uses it - this page's start, or the
	// window's focus arriving at a started page (AccountLock.asks) - so two triggers in one frame start one ask.
	var armed by remember { mutableStateOf(true) }
	fun prompt() {
		val act = activity
		if (act == null || !AccountLock.canAsk(context)) { armed = false; onUnlocked(); return }
		// BiometricPrompt starts nothing and calls nothing back once the fragment state is saved (biometric 1.1.0: "Unable
		// to start authentication. Called after onSaveInstanceState()."), so no ask would be out: [asking] must stay false,
		// or nothing would ever ask again. No caller reaches here in that state - a start, a tap and Back all come after
		// FragmentActivity.onStart has cleared it - and if one ever did, the page's next start asks ([armed] is left as it
		// is here, and with no ask out the stop before that start arms it).
		// A-H1 (2026-12-15): the new caller, the focus arriving, asks only at a started page, and a started page never has
		// its state saved (the review of step 5h corrected this note the same day; read in activity 1.8.2 and fragment
		// 1.5.7, not seen on a device): ComponentActivity.onSaveInstanceState moves the lifecycle down to CREATED - this
		// page with it - before the fragments' state is saved, on Android 8 as well, where the save comes before onStop.
		// If a caller ever did reach here in that state, the token is left here as well, and the next start or the next
		// arrival of the focus uses it.
		if (act.supportFragmentManager.isStateSaved) return
		val info = androidx.biometric.BiometricPrompt.PromptInfo.Builder()
			.setTitle("Unlock STAK")
			.setSubtitle("Your account is locked to you.")
			.setAllowedAuthenticators(AccountLock.AUTHENTICATORS)
			.build()
		armed = false
		asking = true
		// Never call prompt() from inside these two callbacks, or in the main-thread message that runs them (step 5e's
		// review, 2026-11-22; read in biometric 1.1.0, BiometricFragment.sendErrorAndDismiss): the library posts the
		// callback BEFORE it commits its own fragment's removal, so a prompt started there would attach to the fragment
		// about to be removed, its answer would be lost and [asking] would stay true for good. They only set state.
		androidx.biometric.BiometricPrompt(
			act,
			androidx.core.content.ContextCompat.getMainExecutor(context),
			object : androidx.biometric.BiometricPrompt.AuthenticationCallback() {
				override fun onAuthenticationSucceeded(result: androidx.biometric.BiometricPrompt.AuthenticationResult) { asking = false; onUnlocked() }
				override fun onAuthenticationError(errorCode: Int, errString: CharSequence) { asking = false; failed = true }
			},
		).authenticate(info)
	}
	// A1 c (lead ruling, finish brief 5e, 2026-11-22): asked at ON_START of this page's own lifecycle owner - inside the
	// NavHost that is the LOCK back-stack entry, which starts with the activity. A re-lock composes the gate while the
	// app is in the background; it asks when the user is back. ON_START, not ON_RESUME and not the first composition
	// (it was LaunchedEffect(Unit) { prompt() }). An observer added to a lifecycle that is already started is given
	// ON_START at once, so a cold start asks in the gate's first frame, as before.
	// Which start asks (the same ruling, as step 5e's review corrected it: 5E-A1-1, 2026-11-22; read in source, not seen
	// on a device). The ruling's test was `!asking` alone, reasoning that the result of the system's credential screen -
	// another activity on Android 9 and older, where androidx.biometric opens it, so this one stops and starts again
	// around it - arrives between onStart and onResume, with the ask still out at that start. Android promises that
	// order only from 13 on (ActivityResultItem's CALL_ACTIVITY_RESULT_BEFORE_RESUME, Android 15 sources); before it a
	// stopped activity is handed its result ahead of its restart. `!asking` still held wherever result and restart are
	// handled in one main-thread message, because the prompt answers through its executor - a post, which then runs
	// after that start. Android 8.0 and 8.1, as their sources are remembered (they are not on this machine), send the
	// two as separate messages: there the answer can run first, and a CANCELLED credential screen was then asked again
	// at the start that followed - by a race, on any cancel. So a start asks only when it is armed: a new gate's first
	// start is, and after that only a stop that found no ask out arms the next one. The stop under the credential
	// screen finds the ask out and arms nothing, whichever order its answer and the start come in; a real leave from
	// the retry line arms, and the return asks, as before. A cancelled prompt is never asked again by itself (and with
	// `!asking` alone, asking at ON_RESUME could loop the prompt: a cancel that reaches a paused activity is followed
	// by its resume).
	// A-H1 (lead ruling W1, finish brief 5h, 2026-12-15; walk 7 part A on StakTest with a PIN set): ON_START is no longer
	// the whole rule, because a started page is not yet a window on screen, and the system takes away an unlock screen
	// asked for before that (AccountLock.asks has the reason and the three logs). The ask is now a test of STATE - armed,
	// no ask out, this page started, STAK's window focused - made at each of the two moments one of the last two can turn
	// true, each reading the other as it is at that moment:
	//  - this page's ON_START, as before (an observer added to a started lifecycle is handed ON_START at once, so a gate
	//    composed already started and focused - the cold start's - still asks in its first frame);
	//  - the window's focus arriving: snapshotFlow hands the watcher the focus the window has when the gate is composed
	//    and then every change of it - a state, read where it lives, so no arrival can be missed and none waits for a
	//    recomposition (Compose's own WindowFocusObserver watches it the same way).
	// So a gate that is started without the focus - the relaunch after process death, a return under the system photo
	// picker - asks when the focus arrives, and one that has the focus but is not started asks at its start. Everything
	// else of A1 stands. [armed] is the one token: prompt() uses it up in the call that starts the ask, so the two
	// triggers in one frame start one ask. A start or a focus that nothing armed asks nothing: the focus coming back to
	// STAK when a prompt was cancelled, failed or was taken away rests on the retry line, and the start and the focus
	// after the credential screen find the token used, in any order. No timer, no delay, no retry by itself: a prompt
	// the system still takes away rests on the retry line, as before. The watcher only ever calls the test, and its flow
	// reads the window's focus alone - neither [asking] nor [failed] - so the prompt's two answers cannot set it off
	// (the note in prompt()).
	fun askIfDue() {
		val due = AccountLock.asks(
			armed = armed,
			asking = asking,
			started = lifecycleOwner.lifecycle.currentState.isAtLeast(androidx.lifecycle.Lifecycle.State.STARTED),
			focused = windowInfo.isWindowFocused,
		)
		if (due) { failed = false; prompt() }
	}
	androidx.lifecycle.compose.LifecycleEventEffect(androidx.lifecycle.Lifecycle.Event.ON_STOP) {
		if (AccountLock.armsOnStop(asking)) armed = true
	}
	androidx.lifecycle.compose.LifecycleEventEffect(androidx.lifecycle.Lifecycle.Event.ON_START) { askIfDue() }
	// Through rememberUpdatedState, as the two effects above reach their own blocks: the watcher outlives a
	// recomposition, and the test it calls must be the latest one (prompt() closes over onUnlocked).
	val askOnFocus by rememberUpdatedState<() -> Unit>({ askIfDue() })
	LaunchedEffect(windowInfo) {
		snapshotFlow { windowInfo.isWindowFocused }.collect { focused -> if (focused) askOnFocus() }
	}
	// Back never leaves the gate (Codex review, PR #166): pushed over a route by the re-lock,
	// an unhandled Back would pop LOCK and reveal the page beneath. A cancelled prompt re-arms.
	androidx.activity.compose.BackHandler { if (AccountLock.retries(failed)) { failed = false; prompt() } }
	// The tap asks the retry line itself too, as Back does above and as the ios gate's tap does (LockGateView's `if
	// failed`) (review of step 5h, 2026-12-15; read in foundation 1.7.2 and biometric 1.1.0, not seen on a device).
	// `enabled` below is the line as the last composition drew it, and since A-H1 an ask can begin between two
	// compositions: the focus arriving a moment after a return from the retry line. A tap that landed in that frame
	// called prompt() once more with that ask out - two triggers in one frame. Where the library shows a prompt of its
	// own it drops the second call; on Android 9 and older with no biometric enrolled it opens the system's credential
	// screen a second time (BiometricFragment.authenticate has no guard there). A tap from the line asks as before.
	Box(
		contentAlignment = Alignment.BottomCenter,
		modifier = Modifier
			.fillMaxSize()
			.background(StakColors.Bg)
			.clickable(enabled = AccountLock.retries(failed), interactionSource = remember { MutableInteractionSource() }, indication = null) { if (AccountLock.retries(failed)) { failed = false; prompt() } },
	) {
		SplashScreen(onContinue = {})
		if (failed) {
			Text(
				"Tap to unlock STAK",
				style = TextStyle(fontFamily = Geist, fontSize = 14.sp),
				color = StakColors.TextPrimary.copy(alpha = 0.7f),
				modifier = Modifier.padding(bottom = 80.dp),
			)
		}
	}
}
