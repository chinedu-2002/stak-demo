package com.stak.demo.ui

import android.content.Context
import android.content.SharedPreferences
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue

/**
 * Persisted sign-in state (user, 2026-08-23): a user who already signed
 * in is not asked to sign in again - the splash goes straight to Home;
 * a first-time user is taken to create an account. Backed by
 * SharedPreferences until the real auth backend lands (then this is
 * the seam that holds the token + the profile it returns).
 * P14 (owner pick, 2026-11-16) keeps a half-done onboarding on the phone (OnboardingDraft, cleared by every sign-in
 * and by sign-out). P13's account after the quiz was undone by the owner on 2026-11-21 (lead ruling C5): a
 * first-time user creates the account first again, then goes through the onboarding.
 */
object Session {
	private const val PREFS = "stak_session"
	private const val KEY_SIGNED_IN = "signed_in"
	private const val KEY_NAME = "display_name"
	private const val KEY_PHOTO = "photo_uri"
	private const val KEY_RISK = "risk_style"
	private const val KEY_DEMO = "demo_account"
	private const val KEY_PICKS = "brand_picks"
	private const val KEY_GOAL = "goal_answer"
	private const val KEY_RISK_ANSWER = "risk_answer"
	private const val KEY_NOTIF = "notifications_on"
	private const val KEY_LOCK = "account_lock"
	private const val KEY_PRICE_ALERTS = "pref_price_alerts"
	private const val KEY_DAILY_DECK = "pref_daily_deck"
	private const val KEY_MARKET_NEWS = "pref_market_news"
	private const val KEY_PRICE_THRESHOLD = "pref_price_threshold"
	private const val KEY_JOINED = "joined"
	private const val KEY_HANDLE = "handle"
	private const val KEY_EMAIL = "email"
	private const val KEY_FIRST_RUN = "first_run_pending"
	/** Your plan's daily goal (P9, owner pick 2026-11-16). */
	private const val KEY_DAILY_GOAL = "daily_goal"
	/**
	 * The uid of the last live account on this phone (shared league, 2026-11-16; design 10.3): signing back in to it
	 * keeps the "new." state, another account clears it. A StakStore phone-wide key, so Log out (which clears this
	 * file) keeps it. Mirrors ios Session keyLiveUid.
	 */
	private const val KEY_LIVE_UID = "live.uid"

	private var prefs: SharedPreferences? = null
	/** Where 09 Profile setup copies the picked photo (avatar_*.jpg) - wiped with the session. */
	private var filesDir: java.io.File? = null

	var signedIn by mutableStateOf(false)
		private set

	/** True when this launch started already signed in - the returning-user path. */
	var resumedSignedIn = false
		private set

	/**
	 * Which account this is (product audit, 2026-09-05). Sign in = the DEMO
	 * account with the authored history (19 saved stocks, $10,240, #47);
	 * Create account = a NEW account that starts empty and earns its numbers.
	 * Persisted with the sign-in so a relaunch restores the same account.
	 */
	var demoAccount by mutableStateOf(true)
		private set

	/**
	 * True for a FIRST-TIME user: the account was created here (Create account ->
	 * onboarding) and Home's first run (1:958) has not been completed yet. An
	 * active/returning user - Sign in (the demo persona) or any relaunch after the
	 * first run - lands on Home Main (user, 2026-09-07: "there should be a first
	 * time user and active/returning user"). Persisted, so a relaunch in the middle
	 * of the first run keeps it.
	 */
	var firstRunPending by mutableStateOf(false)
		private set

	/** Load once per process; restores the profile the user set before. */
	fun init(context: Context) {
		if (prefs != null) return
		val p = context.applicationContext.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
		prefs = p
		filesDir = context.applicationContext.filesDir
		StakStore.init(context)
		// Shared league (owner, 2026-11-16): the live config file and the live session load before the stores do -
		// applyAccount's League.load reads both. Without the config file nothing live runs.
		com.stak.demo.ui.live.LiveConfig.init(context)
		com.stak.demo.ui.live.AuthSession.init(context)
		com.stak.demo.ui.live.League.init(context)
		signedIn = p.getBoolean(KEY_SIGNED_IN, false)
		resumedSignedIn = signedIn
		demoAccount = p.getBoolean(KEY_DEMO, true)
		firstRunPending = p.getBoolean(KEY_FIRST_RUN, false)
		UserProfile.displayName = p.getString(KEY_NAME, "") ?: ""
		UserProfile.photoUri = p.getString(KEY_PHOTO, null)
		UserProfile.riskStyle = p.getString(KEY_RISK, UserProfile.riskStyle) ?: UserProfile.riskStyle
		UserProfile.brandPicks = p.getString(KEY_PICKS, "")?.split(",")?.filter { it.isNotBlank() }?.toSet() ?: emptySet()
		UserProfile.goal = p.getInt(KEY_GOAL, -1)
		UserProfile.risk = p.getInt(KEY_RISK_ANSWER, -1)
		UserProfile.notificationsOn = p.getBoolean(KEY_NOTIF, true)
		UserProfile.accountLock = p.getBoolean(KEY_LOCK, false)
		UserProfile.priceAlerts = p.getBoolean(KEY_PRICE_ALERTS, true)
		UserProfile.dailyDeck = p.getBoolean(KEY_DAILY_DECK, true)
		UserProfile.marketNews = p.getBoolean(KEY_MARKET_NEWS, false)
		UserProfile.priceThreshold = p.getInt(KEY_PRICE_THRESHOLD, 3)
		UserProfile.joined = p.getString(KEY_JOINED, "July 2026") ?: "July 2026"
		UserProfile.handle = p.getString(KEY_HANDLE, "") ?: ""
		UserProfile.email = p.getString(KEY_EMAIL, "") ?: ""
		UserProfile.dailyGoal = p.getInt(KEY_DAILY_GOAL, 0)
		// P14 (owner pick, 2026-11-16): a flow closed mid-onboarding gets its answers back (OnboardingDraft).
		com.stak.demo.ui.onboarding.OnboardingDraft.init(p)
		if (!signedIn) com.stak.demo.ui.onboarding.OnboardingDraft.restore()
		applyAccount()
	}

	/** Sign-in CTA or account creation (09 Proceed) - remembered across launches. */
	/** `demo` = the authored demo account (Sign in); false = a fresh account (Create account). */
	fun signIn(demo: Boolean) {
		// Shared league (2026-11-16; design 10.3): an email sign-up whose address is verified becomes the live account
		// here - Profile setup's Proceed, the last step of every new account's onboarding.
		if (!demo) {
			val uid = com.stak.demo.ui.live.LiveAuth.takeVerifiedSignUp()
			if (uid != null) {
				signInLive(uid, created = true)
				return
			}
		}
		// Any other sign-in - the persona, or a local account - is not a live one: an abandoned live sign-up's tokens
		// go, and the "new." state now belongs to a local account, not to the last live one.
		com.stak.demo.ui.live.AuthSession.clear()
		com.stak.demo.ui.live.LiveAuth.forget()
		if (!demo) StakStore.putPhoneString(KEY_LIVE_UID, null)
		signedIn = true
		demoAccount = demo
		// Only a brand-new account is a first-time user; Sign in is an active user.
		firstRunPending = !demo
		if (demo) {
			// The persona's own profile: an onboarding started and abandoned before
			// "Already have an account? Sign in" must not leak its brand picks or
			// risk answer into the active user's account (audit 2026-09-07).
			UserProfile.riskStyle = "Growth-Oriented"
			UserProfile.brandPicks = emptySet()
			UserProfile.goal = -1
			UserProfile.risk = -1
			// ...nor its 08 Permissions answers or notification preferences (Codex review,
			// PR #166): "Not now" on a sign-up that was backed out of must not silently
			// switch the persona's notifications and account lock off.
			UserProfile.notificationsOn = true
			UserProfile.accountLock = false
			UserProfile.priceAlerts = true
			UserProfile.dailyDeck = true
			UserProfile.marketNews = false
			UserProfile.priceThreshold = 3
			// The persona's authored handle and email (1:5782) are the derived defaults.
			UserProfile.handle = ""
			UserProfile.email = ""
			// ...nor the half-done plan's daily goal (P9, owner pick 2026-11-16).
			UserProfile.dailyGoal = 0
		}
		// The onboarding draft ends with any sign-in: its answers are the account's now, or the persona's never (P14).
		com.stak.demo.ui.onboarding.OnboardingDraft.clear()
		// The demo persona joined in July; a new account joins now (product audit, 2026-09-05).
		UserProfile.joined = if (demo) "July 2026" else StakClock.monthYear()
		persist()
		// A brand-new account starts from nothing; the demo account keeps
		// whatever it did last time it was signed in.
		if (!demo) {
			StakStore.clearAccount(demo = false)
			// The day the account was created: the inbox ages its welcome from it.
			StakStore.putString("created_day", java.time.LocalDate.now().toEpochDay().toString())
		}
		applyAccount()
	}

	/**
	 * Shared league (owner, 2026-11-16; design 10.3): signed in to a live account - the website's account, whose paper
	 * ledger and rank live on the STAK server. Like signIn(demo = false), except that `created` decides the first run
	 * (Create account = a first-time user; Sign in = a returning one, who lands on Home Main), and the phone's "new."
	 * state is cleared only when this is not the last live account here, so signing back in keeps its saves.
	 * Mirrors ios Session.signInLive.
	 */
	fun signInLive(uid: String, created: Boolean) {
		val sameAccount = StakStore.getPhoneString(KEY_LIVE_UID) == uid
		signedIn = true
		demoAccount = false
		firstRunPending = created
		if (created) {
			UserProfile.joined = StakClock.monthYear()
		} else {
			// A returning account starts from the signed-out profile, as the persona does: an onboarding started and
			// abandoned before "Sign in" must not leak its answers into it (audit 2026-09-07). Its name, email and month
			// joined came from the website account (LiveAuth).
			UserProfile.riskStyle = "Growth-Oriented"
			UserProfile.brandPicks = emptySet()
			UserProfile.goal = -1
			UserProfile.risk = -1
			UserProfile.dailyGoal = 0
			UserProfile.notificationsOn = true
			UserProfile.accountLock = false
			UserProfile.priceAlerts = true
			UserProfile.dailyDeck = true
			UserProfile.marketNews = false
			UserProfile.priceThreshold = 3
			UserProfile.handle = ""
		}
		// Signed in: the onboarding kept on the phone is done with (P14, owner pick 2026-11-16). This entry point does not
		// run signIn(demo), so it clears the draft itself.
		com.stak.demo.ui.onboarding.OnboardingDraft.clear()
		// ...and no account waits on a verification page any more (lead ruling L2, 2026-11-16): the pending sign-up is
		// kept on the phone (AuthSession), so it goes wherever the draft goes - here, in signIn(demo) and in signOut().
		com.stak.demo.ui.live.LiveAuth.forget()
		persist()
		if (!sameAccount) {
			StakStore.clearAccount(demo = false)
			// The day the account came to this phone: the inbox ages its welcome from it.
			StakStore.putString("created_day", java.time.LocalDate.now().toEpochDay().toString())
		}
		StakStore.putPhoneString(KEY_LIVE_UID, uid)
		applyAccount()
		com.stak.demo.ui.live.League.didSignIn()
	}

	/** Seeds (demo) or clears (new account) every user-data singleton for the current account. */
	fun applyAccount() {
		MyStakHoldings.reset(demo = demoAccount)
		com.stak.demo.ui.simulate.PaperPortfolio.reset(demo = demoAccount)
		// Shared league (2026-11-16; design 11.1): a live account's last server figures (its cache) over the ledger reset
		// above; the persona and local accounts empty it.
		com.stak.demo.ui.live.League.load()
		com.stak.demo.ui.discover.DeckSession.load()
		// The account's real price-move alerts (round 2, Stage 4), before the inbox that lists them.
		com.stak.demo.ui.live.LiveStories.load()
		StakNotifications.load()
		com.stak.demo.ui.news.NewsSaves.load()
		// An Undo pill left by the last account never acts on this one (owner pick, 2026-11-15: mock-up idea 5).
		SaveUndo.reset()
	}

	/** Profile edits after sign-in (name/photo) stay with the session; a live account's name and photo also go to the league when they changed (shared league, 2026-11-16). */
	fun saveProfile() {
		persist()
		com.stak.demo.ui.live.League.syncProfile()
	}

	/** Home's first run is over (the pill or any tab hop, 1:958 -> 1:1097): the user is a returning user from here on. */
	fun completeFirstRun() {
		if (!firstRunPending) return
		firstRunPending = false
		persist()
	}

	/**
	 * Delete account (FigJam Profile board, 2026-09-14: App settings -> Delete / log
	 * out): everything this account kept on the phone - saves, paper ledger, deck
	 * progress, inbox, live-account state - is wiped, then the session ends. The
	 * demo persona's authored history reseeds on its next sign-in.
	 */
	fun deleteAccount() {
		StakStore.clearAccount(demo = demoAccount)
		// The note of the last live account on this phone goes with the deleted account's state (finish brief 2, A10,
		// 2026-11-16): on the normal path too, not only in the late-answer race (forgetDeletedLiveAccount) - a live
		// account that is deleted cannot sign back in, so nothing is left for the note to speak for. The persona's
		// delete leaves it: a live account logged out earlier still keeps its "new." state (LiveAuthRules).
		if (com.stak.demo.ui.live.LiveAuthRules.deleteForgetsLiveUid(demoAccount)) StakStore.putPhoneString(KEY_LIVE_UID, null)
		signOut()
	}

	/**
	 * A live account the server deleted after this phone had already logged out of it (review, 2026-11-16): Delete
	 * account's answer can come in behind a Log out tapped on the same page, and then no session is left for the shell
	 * to wipe. Log out keeps a live account's "new." state for the day it signs back in (design 10.3) - a day that
	 * will not come now - so that state goes here, with the note of whose it was. Nothing happens when the state is no
	 * longer that account's: another live account or a local one has taken it over by then (live.uid).
	 */
	fun forgetDeletedLiveAccount(uid: String) {
		if (StakStore.getPhoneString(KEY_LIVE_UID) != uid) return
		StakStore.clearAccount(demo = false)
		StakStore.putPhoneString(KEY_LIVE_UID, null)
	}

	/** Log out: forget the session and the profile; next launch asks to sign in. */
	fun signOut() {
		signedIn = false
		resumedSignedIn = false
		demoAccount = true
		firstRunPending = false
		UserProfile.displayName = ""
		UserProfile.photoUri = null
		UserProfile.riskStyle = "Growth-Oriented"
		UserProfile.brandPicks = emptySet()
		UserProfile.goal = -1
		UserProfile.risk = -1
		UserProfile.notificationsOn = true
		UserProfile.accountLock = false
		UserProfile.priceAlerts = true
		UserProfile.dailyDeck = true
		UserProfile.marketNews = false
		UserProfile.priceThreshold = 3
		UserProfile.joined = "July 2026"
		UserProfile.handle = ""
		UserProfile.email = ""
		UserProfile.dailyGoal = 0
		QuizRetake.active = false
		// The file's clear below takes the onboarding draft's keys too; this drops its memory (P14).
		com.stak.demo.ui.onboarding.OnboardingDraft.clear()
		// A live session goes with it (shared league, 2026-11-16): its tokens and uid; no server call (design 10.3).
		com.stak.demo.ui.live.AuthSession.clear()
		com.stak.demo.ui.live.LiveAuth.forget()
		prefs?.edit()?.clear()?.apply()
		// The copied avatar leaves with the session it belonged to (Codex review, PR #166):
		// Delete account promised the photo is gone, and a logged-out profile keeps no photo.
		filesDir?.listFiles()?.filter { it.name.startsWith("avatar_") && it.name.endsWith(".jpg") }?.forEach { it.delete() }
		applyAccount()
	}

	private fun persist() {
		prefs?.edit()
			?.putBoolean(KEY_SIGNED_IN, signedIn)
			?.putBoolean(KEY_DEMO, demoAccount)
			?.putString(KEY_NAME, UserProfile.displayName)
			?.putString(KEY_PHOTO, UserProfile.photoUri)
			?.putString(KEY_RISK, UserProfile.riskStyle)
			?.putString(KEY_PICKS, UserProfile.brandPicks.joinToString(","))
			?.putInt(KEY_GOAL, UserProfile.goal)
			?.putInt(KEY_RISK_ANSWER, UserProfile.risk)
			?.putBoolean(KEY_NOTIF, UserProfile.notificationsOn)
			?.putBoolean(KEY_LOCK, UserProfile.accountLock)
			?.putBoolean(KEY_PRICE_ALERTS, UserProfile.priceAlerts)
			?.putBoolean(KEY_DAILY_DECK, UserProfile.dailyDeck)
			?.putBoolean(KEY_MARKET_NEWS, UserProfile.marketNews)
			?.putInt(KEY_PRICE_THRESHOLD, UserProfile.priceThreshold)
			?.putString(KEY_JOINED, UserProfile.joined)
			?.putString(KEY_HANDLE, UserProfile.handle)
			?.putString(KEY_EMAIL, UserProfile.email)
			?.putBoolean(KEY_FIRST_RUN, firstRunPending)
			?.putInt(KEY_DAILY_GOAL, UserProfile.dailyGoal)
			?.apply()
	}
}
