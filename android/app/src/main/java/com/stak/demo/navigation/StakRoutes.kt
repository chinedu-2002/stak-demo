package com.stak.demo.navigation

/** Route names for the whole app. Onboarding runs once, then the tabs. */
object StakRoutes {
	const val SPLASH = "splash"

	/** 01 Welcome — `via` picks the prototype push direction (forward/back); "dissolve" when the splash, Sign in's "Create account" link or Delete account opens it (P13, owner pick 2026-11-16: the signed-out start). */
	const val INTRO = "onboarding/intro?via={via}"
	fun intro(via: String) = "onboarding/intro?via=$via"
	const val BRAND_PICKS = "onboarding/brand-picks"
	const val SWIPE_TUTORIAL = "onboarding/swipe-tutorial"
	/** Quick check (P6, owner pick 2026-11-16): one question on the practice's NVDA card, between 03 Practice and 04 Goal. No frame: the clickable prototype. */
	const val QUICK_CHECK = "onboarding/quick-check"
	const val GOAL = "onboarding/goal"
	const val RISK = "onboarding/risk"
	const val PREPARING_DECK = "onboarding/preparing-deck"
	const val TASTE_REVEAL = "onboarding/taste-reveal"
	/** Your plan (P8 + P9, owner pick 2026-11-16): the daily goal, the streak week and the practice money, after 07 Taste reveal; also Taste & risk's Daily goal "Change". No frame: the clickable prototype. */
	const val PLAN = "onboarding/plan"
	/** You're all set (P11, owner pick 2026-11-16): the finish between 09 Profile setup and Home. No frame: the clickable prototype. */
	const val ALL_SET = "onboarding/all-set"
	const val SIGN_IN = "auth/sign-in"
	/** Sign up — `via` = "back" when sign-in's post-logout back circle re-opens it (B21). P13 (owner pick 2026-11-16): it follows Your plan (`via` = "forward"); Sign in's back circle now opens 01 Welcome, and its "Create account" link returns here (`via` = "dissolve") only when Create account is below. */
	const val CREATE_ACCOUNT = "onboarding/create-account?via={via}"
	fun createAccount(via: String) = "onboarding/create-account?via=$via"
	/** Email verification between an email sign-up and 01 Welcome (FigJam entry flow, 2026-09-14) - `email` is the address the code went to. P13 (owner pick 2026-11-16): a verified address goes on to 08 Permissions now. */
	const val VERIFY_EMAIL = "auth/verify-email?email={email}"
	fun verifyEmail(email: String) = "auth/verify-email?email=" + android.net.Uri.encode(email)
	const val PERMISSIONS = "onboarding/permissions"
	const val PROFILE_SETUP = "onboarding/profile-setup"
	const val MAIN = "main" // bottom-tab shell (Home/News/Discover/My STAK/Simulate)
	const val NEWS_DETAIL = "news/detail/{articleId}"
	fun newsDetail(articleId: String) = "news/detail/$articleId"
	/** The live story behind a real price move (owner, 2026-11-15, round 2) - `id` is its LiveStories id, "live-NVDA-20261115". No frame: it renders into the article template. */
	const val NEWS_LIVE = "news/live/{id}"
	fun newsLive(id: String) = "news/live/" + android.net.Uri.encode(id)
	/** My STAK collection page - `id` is the tapped chip's catalogue id (Codex parity audit, 2026-09-04). */
	const val COLLECTION = "mystak/collection/{id}"
	fun collection(id: String) = "mystak/collection/$id"
	/** The saved-flavour Stock Detail - `symbol` is the tapped collection tile's ticker. */
	const val MYSTAK_STOCK = "mystak/stock/{symbol}"
	fun myStakStock(symbol: String) = "mystak/stock/$symbol"
	const val PROFILE = "profile"
	/** 09 Profile setup reused as the hub's edit page (user, 2026-09-07). */
	const val EDIT_PROFILE = "profile/edit"
	/** The Home bell's inbox (product audit, 2026-09-05). */
	const val NOTIFICATIONS = "notifications"
	/** The account lock between the splash and Home (PR #167 mirror). */
	const val LOCK = "lock"
	/** The Profile hub's settings pages - `kind` is a SettingsKind. */
	const val SETTINGS = "settings/{kind}"
	fun settings(kind: String) = "settings/$kind"
	/** Sign in's "Forgot password?" - Auth · Forgot password (09 · Auth recovery 1:5830). */
	const val FORGOT_PASSWORD = "auth/forgot-password"
	/** Auth · Check your email (1:5862) - `email` is the address the reset link went to. */
	const val CHECK_EMAIL = "auth/check-email?email={email}"
	fun checkEmail(email: String) = "auth/check-email?email=" + android.net.Uri.encode(email)
	/** Auth · Set a new password (1:5892) - opened by the reset link (stak://reset, https://stak.app/reset). */
	const val SET_PASSWORD = "auth/set-password"
	/** Profile · Taste & risk (08 · Profile 1:5732). */
	const val TASTE_RISK = "profile/taste-risk"
	const val SIM_PORTFOLIO = "simulate/portfolio"
	/** Pick detail - `symbol` is the tapped pick's ticker; NVDA is the authored frame (1:4631). Codex parity audit (2026-09-04). */
	const val SIM_PICK = "simulate/pick/{symbol}"
	fun simPick(symbol: String) = "simulate/pick/$symbol"
	const val LEADERBOARD = "simulate/leaderboard"

	const val STOCK_DETAIL = "stock/{symbol}"
	fun stockDetail(symbol: String) = "stock/$symbol"
	const val TRADE_TICKET = "trade/{symbol}"
	fun tradeTicket(symbol: String) = "trade/$symbol"
	const val ORDER_CONFIRMATION = "order-confirmation/{symbol}"
	fun orderConfirmation(symbol: String) = "order-confirmation/$symbol"
	const val ADD_CASH = "add-cash"
	const val SEARCH = "search"
}
