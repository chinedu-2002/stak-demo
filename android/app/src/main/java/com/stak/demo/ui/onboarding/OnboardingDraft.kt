package com.stak.demo.ui.onboarding

import android.content.SharedPreferences
import androidx.core.content.edit
import com.stak.demo.navigation.StakRoutes
import com.stak.demo.ui.QuizRetake
import com.stak.demo.ui.Session
import com.stak.demo.ui.UserProfile

/**
 * P14 (owner pick, 2026-11-16, "all"): the onboarding answers and the current step, kept on the phone so an app
 * closed mid-flow resumes where it stopped. Stored as `onb_*` keys in the `stak_session` file Session already owns
 * (no new file, so the backup rules that exclude stak_session.xml cover it); never in StakStore, whose signed-out
 * prefix is the persona's. Written only while signed out and not in a Profile retake; restored by Session.init when
 * signed out; cleared by every sign-in and by sign-out (Delete account included). Not kept, as in the prototype: the
 * display name, passwords, the photo, the Create account form. The answers also go to UserProfile where they always
 * did, so Session.signIn persists them as before. The order the steps are kept and reopened in is OnboardingFlow's.
 * Mirrors ios Onboarding/OnboardingDraft.swift (UserDefaults stak.onb.*).
 */
internal object OnboardingDraft {
	private const val KEY_STEP = "onb_step"
	private const val KEY_PICKS = "onb_picks"
	private const val KEY_GOAL = "onb_goal"
	private const val KEY_RISK = "onb_risk"
	/** Your plan's goal: written by no onboarding page since it left the flow (lead ruling C2, 2026-11-21); one kept by an earlier build is still restored. */
	private const val KEY_DAILY_GOAL = "onb_daily_goal"
	private const val KEY_PRACTICE_SWIPED = "onb_practice_swiped"
	private const val KEY_PRACTICE_SAVED = "onb_practice_saved"
	private const val KEY_PRACTICE_TOUCHED = "onb_practice_touched"
	private const val KEY_PRACTICE_GLOWED = "onb_practice_glowed"
	private const val KEY_PRACTICE_LINE = "onb_practice_line"
	private const val KEY_EMAIL = "onb_email"
	private const val KEY_NOTIF = "onb_notif"
	private const val KEY_LOCK = "onb_lock"
	private const val KEY_HERO_LANDED = "onb_hero_landed"
	// The removed Quick check's two keys (owner, 2026-11-21; lead ruling C1): read and written by nothing now, but a
	// draft a P13 build kept on this phone may still hold them, so clear() still takes them with the rest.
	private const val RETIRED_QUICK_CHOICE = "onb_quick_choice"
	private const val RETIRED_QUICK_CHECKED = "onb_quick_checked"
	private val KEYS = listOf(
		KEY_STEP, KEY_PICKS, KEY_GOAL, KEY_RISK, KEY_DAILY_GOAL,
		KEY_PRACTICE_SWIPED, KEY_PRACTICE_SAVED, KEY_PRACTICE_TOUCHED, KEY_PRACTICE_GLOWED, KEY_PRACTICE_LINE,
		KEY_EMAIL, KEY_NOTIF, KEY_LOCK, KEY_HERO_LANDED, RETIRED_QUICK_CHOICE, RETIRED_QUICK_CHECKED,
	)

	private var prefs: SharedPreferences? = null

	/** The step the flow was last on (an OnboardingFlow id), or null. */
	private var step: String? = null
	private var email = ""

	// Read once by the screens they belong to (03 Practice, 01 Welcome, 08 Permissions).
	var practiceSwiped = 0
		private set
	var practiceSaved: Set<String> = emptySet()
		private set
	var practiceTouched = false
		private set
	var practiceGlowed = false
		private set
	var practiceLine = ""
		private set
	var heroLanded = false
		private set
	/** 08 Permissions' answers; null = not answered yet (the toggles start on/on as drawn). */
	var notif: Boolean? = null
		private set
	var lock: Boolean? = null
		private set

	/** Kept only while signed out and outside a Profile retake. */
	private val active: Boolean
		get() = !Session.signedIn && !QuizRetake.active

	/** Session.init hands over its file. */
	fun init(p: SharedPreferences) {
		prefs = p
	}

	/** Session.init, signed out: the answers back into UserProfile, the screens' own values into memory. */
	fun restore() {
		val p = prefs ?: return
		step = p.getString(KEY_STEP, null)
		p.getString(KEY_PICKS, null)?.let { s -> UserProfile.brandPicks = s.split(",").filter { it.isNotBlank() }.toSet() }
		if (p.contains(KEY_GOAL)) UserProfile.goal = p.getInt(KEY_GOAL, -1)
		if (p.contains(KEY_RISK)) {
			val r = p.getInt(KEY_RISK, -1)
			UserProfile.risk = r
			if (r >= 0) UserProfile.riskStyle = TasteModel.riskStyle(r)
		}
		if (p.contains(KEY_DAILY_GOAL)) UserProfile.dailyGoal = p.getInt(KEY_DAILY_GOAL, 0)
		p.getString(KEY_EMAIL, null)?.let { UserProfile.email = it; email = it }
		if (p.contains(KEY_NOTIF)) p.getBoolean(KEY_NOTIF, true).let { notif = it; UserProfile.notificationsOn = it }
		if (p.contains(KEY_LOCK)) p.getBoolean(KEY_LOCK, false).let { lock = it; UserProfile.accountLock = it }
		practiceSwiped = p.getInt(KEY_PRACTICE_SWIPED, 0)
		practiceSaved = p.getString(KEY_PRACTICE_SAVED, null)?.split(",")?.filter { it.isNotBlank() }?.toSet() ?: emptySet()
		practiceTouched = p.getBoolean(KEY_PRACTICE_TOUCHED, false)
		practiceGlowed = p.getBoolean(KEY_PRACTICE_GLOWED, false)
		practiceLine = p.getString(KEY_PRACTICE_LINE, "") ?: ""
		heroLanded = p.getBoolean(KEY_HERO_LANDED, false)
	}

	/** Every sign-in (persona or new account) and sign-out: the keys and the memory both go. */
	fun clear() {
		step = null
		email = ""
		practiceSwiped = 0
		practiceSaved = emptySet()
		practiceTouched = false
		practiceGlowed = false
		practiceLine = ""
		heroLanded = false
		notif = null
		lock = null
		prefs?.edit { KEYS.forEach { remove(it) } }
	}

	/** StakRoot, on each destination: an onboarding step is kept; Sign in, recovery, Splash and Lock record nothing. */
	fun recordStep(route: String?) {
		if (!active) return
		// Shared league (2026-11-16): the page a live Sign in opens for an unverified website account is no onboarding
		// step - the flow resumes where it was before Sign in, as a closed Sign in page does.
		val id = OnboardingFlow.stepFor(route) { com.stak.demo.ui.live.AuthSession.pendingReturning } ?: return
		step = id
		prefs?.edit { putString(KEY_STEP, id) }
	}

	/**
	 * Where the splash goes, bottom first (OnboardingFlow.launchRoutes): Home - behind the lock gate when [locked] - for a
	 * signed-in account; signed out, the stack a closed flow reopens on, in order, cut at the stored step, or Create
	 * account alone when none is kept.
	 */
	fun launchRoutes(signedIn: Boolean, locked: Boolean): List<String> =
		OnboardingFlow.launchRoutes(signedIn, locked, step, verifyRoute = email.takeIf { it.isNotBlank() }?.let { StakRoutes.verifyEmail(it) })

	/** 02 Brand picks Continue. */
	fun savePicks(picks: Set<String>) {
		if (!active) return
		prefs?.edit { putString(KEY_PICKS, picks.joinToString(",")) }
	}

	/** 04 Goal Continue. */
	fun saveGoal(goal: Int) {
		if (!active) return
		prefs?.edit { putInt(KEY_GOAL, goal) }
	}

	/** 05 Risk Continue, and the reveal's Risk style sheet (the style is derived again on restore). */
	fun saveRisk(risk: Int) {
		if (!active) return
		prefs?.edit { putInt(KEY_RISK, risk) }
	}

	/** 03 Practice: each committed swipe, a Save or its unsave (C3, 2026-11-21), the first touch, the glow, and the line the voice said. */
	fun savePractice(swiped: Int, saved: Set<String>, touched: Boolean, glowed: Boolean, line: String) {
		if (!active) return
		practiceSwiped = swiped
		practiceSaved = saved
		practiceTouched = touched
		practiceGlowed = glowed
		practiceLine = line
		prefs?.edit {
			putInt(KEY_PRACTICE_SWIPED, swiped)
			putString(KEY_PRACTICE_SAVED, saved.joinToString(","))
			putBoolean(KEY_PRACTICE_TOUCHED, touched)
			putBoolean(KEY_PRACTICE_GLOWED, glowed)
			putString(KEY_PRACTICE_LINE, line)
		}
	}

	/** The email path opens the verification page (where UserProfile.email is set). */
	fun saveEmail(address: String) {
		if (!active) return
		email = address
		prefs?.edit { putString(KEY_EMAIL, address) }
	}

	/** 08 Permissions: Allow and continue (after the OS answer) or Not now. */
	fun savePermissions(notifications: Boolean, accountLock: Boolean) {
		if (!active) return
		notif = notifications
		lock = accountLock
		prefs?.edit {
			putBoolean(KEY_NOTIF, notifications)
			putBoolean(KEY_LOCK, accountLock)
		}
	}

	/** 01 Welcome: the hero's land has played (it lands once; Back and a resume only float). */
	fun markHeroLanded() {
		if (!active || heroLanded) return
		heroLanded = true
		prefs?.edit { putBoolean(KEY_HERO_LANDED, true) }
	}
}

/**
 * The order the onboarding keeps its step in and reopens it in (P14), as pure functions so the JVM tests can hold it
 * (OnboardingFlowTest). The owner's removals of 2026-11-21 (lead rulings C1, C2 and C5, finish brief 4c): no Quick
 * check and no Your plan in the flow, and the account step back BEFORE the onboarding, as the prototype has it and as
 * the app had it before P13 (3fde2a23). So a closed flow reopens on Create account, then either its verification page
 * or (the verified page having left the stack, as it does on the way) 01 Welcome, 02 Brand picks, 03 Practice, 04 Goal,
 * 05 Risk, 07 Taste reveal, 08 Permissions and 09 Profile setup.
 * Y1 (owner, 2026-11-22, with pictures of 05 Risk and 07 Taste reveal: "both should be next to each other then loading
 * state to the home section"; lead, finish brief 5d): 05 and 07 are next to each other, and 06 Preparing deck is the
 * loader between 09's Proceed and Home. The account exists from Proceed, so the loader keeps no step: an app closed
 * during it opens Home in its first run, never 09 again ([launchRoutes]) - as one closed at the removed You're all set
 * of an earlier build does, which kept none either. An earlier build, where 06 sat between 05 and 07, kept the loader
 * as the reveal's step, so that draft reopens at 07.
 * Two step ids only a P13 build wrote reopen at the page that now follows them: the Quick check's at 04 Goal (C1), Your
 * plan's at 08 Permissions (C2, with C5's order). Mirrors ios OnboardingDraft.resumeStack and FlowScreen.draftStep.
 */
internal object OnboardingFlow {
	const val CREATE_ACCOUNT = "create_account"
	const val VERIFY_EMAIL = "verify_email"
	const val WELCOME = "welcome"
	const val BRAND_PICKS = "brand_picks"
	const val SWIPE_TUTORIAL = "swipe_tutorial"
	const val GOAL = "goal"
	const val RISK = "risk"
	const val TASTE_REVEAL = "taste_reveal"
	const val PERMISSIONS = "permissions"
	const val PROFILE_SETUP = "profile_setup"
	/** Kept by a P13 build at the Quick check (C1): reopens at 04 Goal, the page after the practice. */
	const val OLD_QUICK_CHECK = "quick_check"
	/** Kept by a P13 build at Your plan (C2): reopens at 08 Permissions, the page after the reveal. */
	const val OLD_PLAN = "plan"

	/** The steps after the account step, in order, with the route each reopens on. */
	private val AFTER_ACCOUNT = listOf(
		WELCOME to StakRoutes.intro(via = "forward"),
		BRAND_PICKS to StakRoutes.BRAND_PICKS,
		SWIPE_TUTORIAL to StakRoutes.SWIPE_TUTORIAL,
		GOAL to StakRoutes.GOAL,
		RISK to StakRoutes.RISK,
		TASTE_REVEAL to StakRoutes.TASTE_REVEAL,
		PERMISSIONS to StakRoutes.PERMISSIONS,
		PROFILE_SETUP to StakRoutes.PROFILE_SETUP,
	)

	/**
	 * The step the destination [route] (a route pattern, as the back stack names it) records, or null for a page that
	 * records none: Sign in, recovery, Splash, Lock, 06 Preparing deck (the loader after 09's Proceed, where the account
	 * exists - Y1, 2026-11-22; until then it recorded the reveal it led to), Your plan (Taste & risk's alone now), and
	 * the verification page when [returningVerification] says a live Sign in opened it.
	 */
	fun stepFor(route: String?, returningVerification: () -> Boolean): String? = when (route) {
		StakRoutes.CREATE_ACCOUNT -> CREATE_ACCOUNT
		StakRoutes.VERIFY_EMAIL -> if (returningVerification()) null else VERIFY_EMAIL
		StakRoutes.INTRO -> WELCOME
		StakRoutes.BRAND_PICKS -> BRAND_PICKS
		StakRoutes.SWIPE_TUTORIAL -> SWIPE_TUTORIAL
		StakRoutes.GOAL -> GOAL
		StakRoutes.RISK -> RISK
		StakRoutes.TASTE_REVEAL -> TASTE_REVEAL
		StakRoutes.PERMISSIONS -> PERMISSIONS
		StakRoutes.PROFILE_SETUP -> PROFILE_SETUP
		else -> null
	}

	/**
	 * Where a launch goes once the splash has held, bottom first (P14; Y1, lead, finish brief 5d, 2026-11-22). A
	 * signed-in account opens Home - [StakRoutes.MAIN], or the lock gate before it when Account security is on
	 * ([locked]) - and never the onboarding, whatever step [at] still names: the account exists from 09 Profile setup's
	 * Proceed, so an app closed during 06 Preparing deck, the loader that follows it, opens Home in its first run and not
	 * 09 again. Signed out, the stack the kept step reopens on ([resumeRoutes]), or Create account alone when nothing
	 * (or nothing known) is kept.
	 */
	fun launchRoutes(signedIn: Boolean, locked: Boolean, at: String?, verifyRoute: String?): List<String> = when {
		signedIn -> listOf(if (locked) StakRoutes.LOCK else StakRoutes.MAIN)
		else -> resumeRoutes(at, verifyRoute).ifEmpty { listOf(StakRoutes.createAccount(via = "dissolve")) }
	}

	/**
	 * The stack a flow kept at [at] reopens on, bottom first; empty when nothing (or nothing known) is kept, and the
	 * splash then opens Create account as for a first launch. [verifyRoute] is the verification page's route with the
	 * address it went to, or null when none is kept (that step then reopens on Create account).
	 */
	fun resumeRoutes(at: String?, verifyRoute: String?): List<String> {
		val account = StakRoutes.createAccount(via = "dissolve")
		val target = when (at) {
			OLD_QUICK_CHECK -> GOAL
			OLD_PLAN -> PERMISSIONS
			else -> at
		}
		when (target) {
			null -> return emptyList()
			CREATE_ACCOUNT -> return listOf(account)
			VERIFY_EMAIL -> return if (verifyRoute != null) listOf(account, verifyRoute) else listOf(account)
		}
		val routes = mutableListOf(account)
		for ((id, route) in AFTER_ACCOUNT) {
			routes += route
			if (id == target) return routes
		}
		return emptyList()
	}
}
