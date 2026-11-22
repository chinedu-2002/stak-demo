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
 * did, so Session.signIn persists them as before. Mirrors ios Onboarding/OnboardingDraft.swift (UserDefaults stak.onb.*).
 */
internal object OnboardingDraft {
	private const val KEY_STEP = "onb_step"
	private const val KEY_PICKS = "onb_picks"
	private const val KEY_GOAL = "onb_goal"
	private const val KEY_RISK = "onb_risk"
	private const val KEY_DAILY_GOAL = "onb_daily_goal"
	private const val KEY_PRACTICE_SWIPED = "onb_practice_swiped"
	private const val KEY_PRACTICE_SAVED = "onb_practice_saved"
	private const val KEY_PRACTICE_TOUCHED = "onb_practice_touched"
	private const val KEY_PRACTICE_GLOWED = "onb_practice_glowed"
	private const val KEY_PRACTICE_LINE = "onb_practice_line"
	private const val KEY_QUICK_CHOICE = "onb_quick_choice"
	private const val KEY_QUICK_CHECKED = "onb_quick_checked"
	private const val KEY_EMAIL = "onb_email"
	private const val KEY_NOTIF = "onb_notif"
	private const val KEY_LOCK = "onb_lock"
	private const val KEY_HERO_LANDED = "onb_hero_landed"
	private val KEYS = listOf(
		KEY_STEP, KEY_PICKS, KEY_GOAL, KEY_RISK, KEY_DAILY_GOAL,
		KEY_PRACTICE_SWIPED, KEY_PRACTICE_SAVED, KEY_PRACTICE_TOUCHED, KEY_PRACTICE_GLOWED, KEY_PRACTICE_LINE,
		KEY_QUICK_CHOICE, KEY_QUICK_CHECKED, KEY_EMAIL, KEY_NOTIF, KEY_LOCK, KEY_HERO_LANDED,
	)

	// The step ids (the build plan's flow table); Preparing deck records the reveal it leads to.
	private const val STEP_WELCOME = "welcome"
	private const val STEP_BRAND_PICKS = "brand_picks"
	private const val STEP_SWIPE_TUTORIAL = "swipe_tutorial"
	private const val STEP_QUICK_CHECK = "quick_check"
	private const val STEP_GOAL = "goal"
	private const val STEP_RISK = "risk"
	private const val STEP_TASTE_REVEAL = "taste_reveal"
	private const val STEP_PLAN = "plan"
	private const val STEP_CREATE_ACCOUNT = "create_account"
	private const val STEP_VERIFY_EMAIL = "verify_email"
	private const val STEP_PERMISSIONS = "permissions"
	private const val STEP_PROFILE_SETUP = "profile_setup"

	private var prefs: SharedPreferences? = null

	/** The step the flow was last on, or null. */
	private var step: String? = null
	private var email = ""

	// Read once by the screens they belong to (03 Practice, Quick check, 01 Welcome, 08 Permissions).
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
	var quickChoice = -1
		private set
	var quickChecked = false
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
		quickChoice = p.getInt(KEY_QUICK_CHOICE, -1)
		quickChecked = p.getBoolean(KEY_QUICK_CHECKED, false)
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
		quickChoice = -1
		quickChecked = false
		heroLanded = false
		notif = null
		lock = null
		prefs?.edit { KEYS.forEach { remove(it) } }
	}

	/** StakRoot, on each destination: an onboarding step is kept; Sign in, recovery, Splash and Lock record nothing. */
	fun recordStep(route: String?) {
		if (!active) return
		val id = when (route) {
			StakRoutes.INTRO -> STEP_WELCOME
			StakRoutes.BRAND_PICKS -> STEP_BRAND_PICKS
			StakRoutes.SWIPE_TUTORIAL -> STEP_SWIPE_TUTORIAL
			StakRoutes.QUICK_CHECK -> STEP_QUICK_CHECK
			StakRoutes.GOAL -> STEP_GOAL
			StakRoutes.RISK -> STEP_RISK
			StakRoutes.PREPARING_DECK, StakRoutes.TASTE_REVEAL -> STEP_TASTE_REVEAL
			StakRoutes.PLAN -> STEP_PLAN
			StakRoutes.CREATE_ACCOUNT -> STEP_CREATE_ACCOUNT
			// Shared league (2026-11-16): the page a live Sign in opens for an unverified website account is no onboarding
			// step - the flow resumes where it was before Sign in, as a closed Sign in page does.
			StakRoutes.VERIFY_EMAIL -> if (com.stak.demo.ui.live.AuthSession.pendingReturning) return else STEP_VERIFY_EMAIL
			StakRoutes.PERMISSIONS -> STEP_PERMISSIONS
			StakRoutes.PROFILE_SETUP -> STEP_PROFILE_SETUP
			else -> return
		}
		step = id
		prefs?.edit { putString(KEY_STEP, id) }
	}

	/**
	 * The stack a closed flow reopens on, in order, cut at the stored step (empty = start at 01 Welcome): Welcome,
	 * Brand picks, Practice, Quick check, Goal, Risk, Taste reveal, Your plan, Create account, then the verification
	 * page (with its email; none -> Create account) or Permissions and Profile setup.
	 */
	fun resumeRoutes(): List<String> {
		val at = step ?: return emptyList()
		val routes = mutableListOf<String>()
		for ((id, route) in listOf(
			STEP_WELCOME to StakRoutes.intro(via = "dissolve"),
			STEP_BRAND_PICKS to StakRoutes.BRAND_PICKS,
			STEP_SWIPE_TUTORIAL to StakRoutes.SWIPE_TUTORIAL,
			STEP_QUICK_CHECK to StakRoutes.QUICK_CHECK,
			STEP_GOAL to StakRoutes.GOAL,
			STEP_RISK to StakRoutes.RISK,
			STEP_TASTE_REVEAL to StakRoutes.TASTE_REVEAL,
			STEP_PLAN to StakRoutes.PLAN,
			STEP_CREATE_ACCOUNT to StakRoutes.createAccount(via = "forward"),
		)) {
			routes += route
			if (id == at) return routes
		}
		return when (at) {
			STEP_VERIFY_EMAIL -> if (email.isNotBlank()) routes + StakRoutes.verifyEmail(email) else routes
			STEP_PERMISSIONS -> routes + StakRoutes.PERMISSIONS
			STEP_PROFILE_SETUP -> routes + StakRoutes.PERMISSIONS + StakRoutes.PROFILE_SETUP
			else -> emptyList()
		}
	}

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

	/** Your plan Continue (P9). */
	fun saveDailyGoal(goal: Int) {
		if (!active) return
		prefs?.edit { putInt(KEY_DAILY_GOAL, goal) }
	}

	/** 03 Practice: each committed swipe, Save, the first touch, the glow, and the line the voice said. */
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

	/** Quick check: the row chosen, and Check. */
	fun saveQuick(choice: Int, checked: Boolean) {
		if (!active) return
		quickChoice = choice
		quickChecked = checked
		prefs?.edit {
			putInt(KEY_QUICK_CHOICE, choice)
			putBoolean(KEY_QUICK_CHECKED, checked)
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
