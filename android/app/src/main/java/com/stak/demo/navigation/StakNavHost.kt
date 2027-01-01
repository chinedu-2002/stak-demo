package com.stak.demo.navigation

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.EnterExitState
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.LinearEasing
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.updateTransition
import androidx.compose.animation.expandHorizontally
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkHorizontally
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.AnimatedContentScope
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.graphicsLayer
import kotlinx.coroutines.flow.first
import kotlin.math.roundToInt
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.snapshotFlow
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.snapshots.SnapshotStateList
import androidx.compose.runtime.toMutableStateList
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.draw.drawBehind
import androidx.compose.ui.input.pointer.pointerInput
import androidx.navigation.NamedNavArgument
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavDeepLink
import androidx.navigation.NavGraphBuilder
import androidx.navigation.navArgument
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.lifecycle.compose.currentStateAsState
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.runtime.MutableState
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import com.stak.demo.ui.components.MainTab
import com.stak.demo.ui.components.MainTabBar
import com.stak.demo.ui.discover.BuySpec
import com.stak.demo.ui.discover.DiscoverBuySpecSaver
import com.stak.demo.ui.discover.DiscoverBuyFlow
import com.stak.demo.ui.discover.DiscoverScreen
import com.stak.demo.ui.discover.StockDetailScreen
import com.stak.demo.ui.home.HomeScreen
import com.stak.demo.ui.mystak.CollectionScreen
import com.stak.demo.ui.mystak.MyStakScreen
import com.stak.demo.ui.news.NewsDetailScreen
import com.stak.demo.ui.profile.ProfileScreen
import com.stak.demo.ui.simulate.LeaderboardScreen
import com.stak.demo.ui.simulate.PickDetailScreen
import com.stak.demo.ui.simulate.SimBuySpecSaver
import com.stak.demo.ui.simulate.SimPortfolioScreen
import com.stak.demo.ui.simulate.SimulateScreen
import com.stak.demo.ui.news.NewsScreen
import com.stak.demo.ui.onboarding.CreateAccountScreen
import com.stak.demo.ui.onboarding.SplashScreen
import com.stak.demo.ui.onboarding.SignInScreen
import com.stak.demo.ui.onboarding.IntroScreen
import com.stak.demo.ui.onboarding.BrandPicksScreen
import com.stak.demo.ui.onboarding.SwipeTutorialScreen
import com.stak.demo.ui.onboarding.GoalScreen
import com.stak.demo.ui.onboarding.RiskScreen
import com.stak.demo.ui.onboarding.PermissionsScreen
import com.stak.demo.ui.onboarding.PreparingDeckScreen
import com.stak.demo.ui.onboarding.ProfileSetupScreen
import com.stak.demo.ui.onboarding.TasteRevealScreen
import kotlinx.coroutines.launch

/**
 * Root of the app: splash → auth → onboarding → the bottom-tab shell.
 *
 * Prototype-confirmed edges (CHINEDU proto panel): splash auto-advances
 * to Auth · Sign up after 1200ms with a 350ms ease-out dissolve. The
 * post-auth ordering (create account → 01 Welcome → … → 07 Taste reveal
 * → 08 Permissions → 09 Profile setup → shell) follows the canvas order
 * pending per-frame prototype confirmation.
 * M9 (owner, 2026-11-21: "All of them" to the lead's option 17; finish brief 5): the splash holds 600 ms now, not the
 * 1200 above (SplashScreen's SPLASH_HOLD_MILLIS); the 350 ms dissolve stays.
 *
 * Owner picks 2026-11-16 ("all", P11/P14) with the owner's removals of 2026-11-21 (lead rulings C1, C2 and C5,
 * finish brief 4c: no Quick check and no Your plan in the onboarding, and the account step back before it, as the
 * prototype has it - P13 undone) and of 2026-11-22 (Y1, below): splash → Create account (→ Email verification) → 01
 * Welcome → 02 Brand picks → 03 Practice → 04 Goal → 05 Risk → 07 Taste reveal → 08 Permissions → 09 Profile setup → 06
 * Preparing deck → shell; a flow closed mid-way reopens at its step (OnboardingDraft).
 * Y1 (owner, 2026-11-22, with pictures of 05 Risk and 07 Taste reveal: "both should be next to each other then loading
 * state to the home section", then "i saw another load section it was not in the figma design remove that and replace
 * it with the loading section that on figma design."; lead, finish briefs 5 and 5d): 05 opens 07 directly, and 06
 * Preparing deck - Figma's loading section - is the loader between 09's Proceed and Home, where You're all set (P11,
 * the page with no frame) had stood; that page is gone.
 */
@Composable
fun StakRoot(navController: NavHostController = rememberNavController()) {
	// A2: the style the CURRENT shell pop (or styled push) plays with -
	// set by the edge that navigates, read by the route transitions
	// below, and reset to the house default once the NavHost settles.
	val shellPop = remember { mutableStateOf(PopStyle.HOUSE_BACK) }
	val pendingShellTab = remember { mutableStateOf<MainTab?>(null) }
	// Set with pendingShellTab when a link lands on a tab: MainShell then ends Home's first run before it
	// switches (round 2 parity, 2026-11-16). The other popToShell paths leave it false.
	val pendingTabEndsFirstRun = remember { mutableStateOf(false) }
	val visibleEntries by navController.visibleEntries.collectAsState()
	LaunchedEffect(visibleEntries) {
		// Settled = only the top entry stays visible; the one-shot style
		// falls back so system-back pops keep the house behaviour.
		if (visibleEntries.size <= 1) shellPop.value = PopStyle.HOUSE_BACK
	}
	// M1 (owner, 2026-11-21; finish brief 5): under Reduce Motion - Android's "Remove animations" - every push is the
	// 200 ms crossfade (I-09). Read through a State, so the graph built once below always sees the current setting.
	val reduceMotion = androidx.compose.runtime.rememberUpdatedState(com.stak.demo.ui.components.rememberReduceMotion())
	// X2 (lead, finish brief 5, 2026-11-22; found by round 4b): on a large screen's ONE-column frame narrower than the
	// window - a tablet held upright - the 00 Splash fades itself, so its fade leaves the glass ball's run-past part
	// whole (StakFit.splashFadesItself; the SPLASH page below). Phones and two-column frames keep the NavHost's fade.
	val splashFadesItself = androidx.compose.runtime.rememberUpdatedState(
		com.stak.demo.ui.components.LocalSplashBleed.current != null &&
			com.stak.demo.ui.components.LocalStakFit.current.splashFadesItself(large = true),
	)
	// Only the activity on screen opens a waiting link (StakTest walk, 2026-11-16). DeepLinks holds one link
	// for the whole process: a stak:// link sent from outside while STAK was in front started a second copy
	// of the activity, and the first copy - paused behind it, still composing - opened the link out of sight
	// while the new copy showed Home. A resumed activity is the one the user sees; any other leaves the link
	// waiting until it resumes. The manifest's singleTop now hands such a link to the running copy as well.
	val lifecycleState by androidx.lifecycle.compose.LocalLifecycleOwner.current.lifecycle.currentStateAsState()
	val resumed = lifecycleState.isAtLeast(androidx.lifecycle.Lifecycle.State.RESUMED)
	// The password-reset link (stak://reset / https://stak.app/reset, 09 · Auth recovery 1:5892): consumed
	// once the splash (and the account lock) are out of the way, on a cold start or a warm one alike.
	val backEntry by navController.currentBackStackEntryAsState()
	LaunchedEffect(DeepLinks.pending, backEntry?.destination?.route, resumed) {
		val route = backEntry?.destination?.route
		if (resumed && DeepLinks.pending == DeepLinks.RESET && route != null && route != StakRoutes.SPLASH && route != StakRoutes.LOCK) {
			DeepLinks.pending = null
			navController.navigate(StakRoutes.SET_PASSWORD) { launchSingleTop = true }
		}
	}
	// P14 (owner pick, 2026-11-16): each onboarding step that appears while signed out (and not in a Profile retake)
	// is kept, so an app closed mid-flow reopens there (OnboardingDraft; Sign in, recovery, Splash and Lock record nothing).
	LaunchedEffect(backEntry?.destination?.route) {
		com.stak.demo.ui.onboarding.OnboardingDraft.recordStep(backEntry?.destination?.route)
	}
	// A4: pop the whole pushed chain back to the shell with a chosen
	// style, optionally landing on a tab (via pendingShellTab).
	fun popToShell(style: PopStyle, tab: MainTab? = null) {
		shellPop.value = style
		tab?.let { pendingShellTab.value = it }
		navController.popBackStack(StakRoutes.MAIN, false)
	}
	// F-A1 with ruling R1 (lead, finish brief 5f, 2026-12-12: "a double tap on Back goes back ONE page, as a native
	// navigation bar does"): every on-screen control that pops - each page's Back circle and Back button, the pick
	// page's pop-or-replace, the sell receipt's exits, and every Continue, Save, Let's go, tab row or tile that pops -
	// acts only while its page is still the top entry, by entry id, and the page its pop leaves on top ignores its own
	// such controls until that pop has played out (BackRest). A page being pushed answers at once. System Back and
	// predictive back are the NavHost's and keep their own rules: they never wait for a rest and leave none. Page-level
	// gestures that run an on-screen control's own way out take the entry test alone and leave a rest, as the control
	// does (popped): the two photo pages' system Back, and - T5 (lead, finish brief 5f, 2026-12-15; review:android-5f's
	// 5F-R2) - the sell receipt's system Back and its drag down (View portfolio's edge, at SIM_PICK below), which used to
	// wait for a rest. The rest the last such pop left; plain remembered state, so a recreated activity or a restored
	// process starts with none.
	// K1 (owner, 2026-12-16: "Fix the freeze next (Recommended)" - "Taps wait until any slide has finished, including a
	// cancelled back swipe, in both apps."; lead, finish brief 5k): "A page being pushed answers at once" above no longer
	// holds - while the NavHost shows more than one page no page takes a touch, its arrival included (pagesShown below).
	val backRest = remember { mutableStateOf<BackRest.Rest?>(null) }
	// K1 (the same ruling): the pages the NavHost shows right now, by entry id. Every destination counts itself here for as
	// long as it is composed (CountsAsShown, in phonePage and the shell's composable), so two or more are listed exactly
	// while a push, a pop, a back gesture's preview, its release or its return after a swipe let go short, the account
	// lock's 350 ms hold or the splash's own fade plays, and one at rest (compose animation 1.7.2, AnimatedContent.kt 729-753
	// and 787-799). The NavController's visible entries are no measure of that, read in the navigation 2.8.9 sources: they
	// list ONE page while a back gesture's preview and its return show two (the gesture's start prepares both entries and
	// emits nothing: NavHost.kt 514-522 and 693-695, NavController.kt 377-384), and TWO at rest after a swipe let go short
	// (T4: the page beneath, prepared and never completed; NavHost.kt 710-725). While a slide plays (BackRest.slidePlays) no
	// page takes a touch (SlideTouchGuard, over the NavHost below), mayPop refuses, and a navigation the app makes on its
	// own that can leave one entry waits until it has finished (whenOnePageShows).
	val pagesShown = remember { mutableStateListOf<String>() }
	val slideWaits = androidx.compose.runtime.rememberCoroutineScope()
	/**
	 * K1: [go] - a navigation the app makes on its own, no touch starting it, that can leave ONE entry on the back stack -
	 * runs at once while the NavHost shows one page, and otherwise as soon as it does: never dropped (this root's scope
	 * outlives the page that asked), and [go] makes its own test of the stack then, as it did before. Why it waits
	 * (review-fix:android-5j's F-X1, read in navigation-compose 2.8.9): the NavHost turns its back-gesture state off only
	 * while more than one entry is on the stack (NavHost.kt 530-537), so a navigation that left one entry while a back
	 * swipe's preview or its return played left the page part-slid, the new top never arriving and later pushes unseen.
	 * Review-fix:android-5k (read in source, not seen on a device): "never dropped" holds while this activity lives. A
	 * recreated one (a change outside the manifest's configChanges, as a night-mode or font-size switch) is a new root,
	 * and a wait still out goes with the old scope: a forced sign-out comes again at the next failed refresh
	 * (AuthSession), the gate asks again, and the others - a live sign-in's or a verification's answer, a link to a tab -
	 * do not happen. Two residuals, for the lead: an answer landing in the frame or two between a back swipe's first
	 * progress and the page beneath composing still meets F-X1 (the count is one then); and should a stuck swipe ever
	 * hold two pages, every touch stays refused (SlideTouchGuard) until STAK is restarted.
	 */
	fun whenOnePageShows(go: () -> Unit) {
		if (!BackRest.slidePlays(pagesShown.size)) {
			go()
		} else {
			slideWaits.launch {
				snapshotFlow { BackRest.slidePlays(pagesShown.size) }.first { !it }
				go()
			}
		}
	}
	/**
	 * May the on-screen controls on [entry]'s page that pop act now (BackRest.answers, on the NavController's own word)?
	 * K1 (finish brief 5k): never while a slide plays - the pages the NavHost shows ([pagesShown]) are asked too.
	 */
	fun mayPop(entry: NavBackStackEntry): Boolean = BackRest.answers(
		page = entry.id,
		top = navController.currentBackStackEntry?.id,
		rest = backRest.value,
		visible = navController.visibleEntries.value.map { it.id },
		shown = pagesShown.size,
	)
	/**
	 * [pop] runs only while [entry]'s page is the top entry, and the page it leaves on top rests (BackRest.after). Asked
	 * alone - without [mayPop] - by the two photo pages (Profile setup, Edit profile): they ask [mayPop] themselves
	 * for their circle and Save, before they discard or save anything, while their system Back, which runs the same
	 * way out, keeps the system's rules. T5 (lead, finish brief 5f, 2026-12-15): and by the sell receipt's gesture closes
	 * (SIM_PICK below), which have started the sheet's slide before they ask.
	 * T4 (same ruling; review:android-5f's 5F-R1): a control that pushed a page over its own took nothing away - its page
	 * is still on the back stack, just beneath the new top - so it leaves no rest (BackRest.after's `beneath`), and the
	 * page it pushed answers at once.
	 * K1 (finish brief 5k; review-fix:android-5k): "at once" now means once that push has played out - no control answers
	 * while the NavHost shows more than one page (mayPop, BackRest.slidePlays). Still no rest.
	 */
	fun popped(entry: NavBackStackEntry, pop: () -> Unit) {
		if (navController.currentBackStackEntry?.id != entry.id) return
		pop()
		backRest.value = BackRest.after(
			page = entry.id,
			top = navController.currentBackStackEntry?.id,
			beneath = navController.previousBackStackEntry?.id,
		)
	}
	/** An on-screen control on [entry]'s page that pops ([pop]): only when it may ([mayPop]); its pop rests the page it uncovers. */
	fun popFrom(entry: NavBackStackEntry, pop: () -> Unit) {
		if (mayPop(entry)) popped(entry, pop)
	}
	/** The plain Back of [entry]'s page - its Back circle, its Back button: one page off, through [popFrom]. */
	fun popBack(entry: NavBackStackEntry) = popFrom(entry) { navController.popBackStack() }
	// J3 (= W10; owner, 2026-12-16: "Follow exactly (Recommended)" - "The page moves exactly with your finger, which matches
	// your 'back follows the finger' pick. Pages you leave with the Back button keep their current smooth slide."; lead,
	// finish brief 5j): the one decision every house pop asks - the NavHost's own pair below and each page's, through
	// popEnterFor / popExitFor and Push.popEnter / Push.popExit - so every page follows the finger, not only some. Is this
	// pop a back gesture's preview, on the NavController's own word (Push.followsFinger: its current entry is still the
	// leaving page)? Then both pages move linearly with the gesture's progress; a pop already made - a Back circle or button,
	// a control that pops, the 3-button or a keyboard's Back key - keeps M1's eased 300 ms. In a navigate's own lambdas it
	// answers no as well (the new page is current by then), so the Back edges played by a navigate keep M1's curve.
	fun AnimatedContentTransitionScope<NavBackStackEntry>.byFinger(): Boolean =
		Push.followsFinger(top = navController.currentBackStackEntry?.id, leaving = initialState.id)
	// Notification taps and app links (owner, 2026-11-15, round 2): stak://news/{id}, stak://discover and
	// stak://stock/{symbol} open their place once the splash and the lock are out of the way, like the reset
	// link, and only for a signed-in account with the shell beneath (a signed-out phone keeps the link until
	// sign-in lands on Home). A page enters with its own authored edge (Instant: the article 1:1228, the stock
	// page 1:1785) over wherever the user is, so Back returns there; a tab is the Instant swap. An id the feed
	// does not serve opens the News tab, never the article pager's first story (Apple).
	// M1 (owner, 2026-11-21; finish brief 5): the article and the stock page push in from the right now, as every pushed
	// page does; a tab is still the Instant swap, from whatever page the link finds on top (lead ruling Z2, 2026-11-22).
	LaunchedEffect(DeepLinks.link, backEntry?.destination?.route, resumed) {
		val link = DeepLinks.link ?: return@LaunchedEffect
		if (!resumed) return@LaunchedEffect
		val entry = backEntry ?: return@LaunchedEffect
		val route = entry.destination.route
		if (!com.stak.demo.ui.Session.signedIn || route == StakRoutes.SPLASH || route == StakRoutes.LOCK) return@LaunchedEffect
		if (runCatching { navController.getBackStackEntry(StakRoutes.MAIN) }.isFailure) return@LaunchedEffect
		DeepLinks.link = null
		fun openTab(tab: MainTab) {
			// Landing on a tab ends Home's first run, as every tab hop does (prototype walk, 2026-09-05) and as
			// iOS landOnTab does - the morning reminder's Discover, an unknown story's News tab (round 2 parity,
			// 2026-11-16). Without it a new account's Home showed the first-run scrim again.
			// K1 (lead, finish brief 5k): from a pushed page this pops every page above the shell - a navigation the app makes
			// on its own that leaves one entry - so it waits until the NavHost shows one page (whenOnePageShows) and then
			// reads the stack again: the shell's tab if the shell is on top by then; nothing if the shell has left the stack
			// meanwhile, as a sign-out drops a waiting link (SystemNotifier.signedOut). With one page shown it goes at once.
			if (route == StakRoutes.MAIN) {
				pendingTabEndsFirstRun.value = true
				pendingShellTab.value = tab
			} else {
				whenOnePageShows {
					if (runCatching { navController.getBackStackEntry(StakRoutes.MAIN) }.isSuccess) {
						pendingTabEndsFirstRun.value = true
						if (navController.currentBackStackEntry?.destination?.route == StakRoutes.MAIN) pendingShellTab.value = tab else popToShell(PopStyle.INSTANT, tab)
					}
				}
			}
		}
		when (link) {
			DeepLinks.Link.Discover -> openTab(MainTab.Discover)
			is DeepLinks.Link.News -> when {
				// A price-move alert's live story (owner, 2026-11-15, round 2, Stage 4) opens its page, with the
				// article's Instant entry like an authored story; one already on top stays as it is. A live story
				// that has aged out of the account is an unknown id: the News tab, below.
				// M1 (owner, 2026-11-21): the article's entry is the push from the right now, not Instant.
				com.stak.demo.ui.live.LiveStories.has(link.id) -> {
					if (!(route == StakRoutes.NEWS_LIVE && entry.arguments?.getString("id") == link.id)) navController.navigate(StakRoutes.newsLive(link.id))
				}
				!com.stak.demo.ui.news.NewsArticleFeed.hasStory(link.id) -> openTab(MainTab.News)
				// The story already on top stays as it is.
				route == StakRoutes.NEWS_DETAIL && entry.arguments?.getString("articleId") == link.id -> Unit
				else -> navController.navigate(StakRoutes.newsDetail(link.id))
			}
			is DeepLinks.Link.Stock -> {
				// As the inbox's stock rows: the saved flavour for a stock in My STAK.
				val saved = link.symbol in com.stak.demo.ui.MyStakHoldings.tickers
				val target = if (saved) StakRoutes.MYSTAK_STOCK else StakRoutes.STOCK_DETAIL
				if (!(route == target && entry.arguments?.getString("symbol") == link.symbol)) {
					navController.navigate(if (saved) StakRoutes.myStakStock(link.symbol) else StakRoutes.stockDetail(link.symbol))
				}
			}
		}
	}
	// Real price moves (owner, 2026-11-15, round 2, Stage 4): each return to the foreground checks the
	// account's held and saved stocks against the STAK backend; a move past the threshold joins the inbox
	// and lights the bell. Only the 30-minute background check posts to the shade (PriceMoves).
	val appContext = androidx.compose.ui.platform.LocalContext.current.applicationContext
	val priceChecks = androidx.compose.runtime.rememberCoroutineScope()
	androidx.lifecycle.compose.LifecycleEventEffect(androidx.lifecycle.Lifecycle.Event.ON_START) {
		// Z9 (lead ruling, finish brief 5d, 2026-11-22): back in the foreground, the pictures the cache let go when the
		// system asked a backgrounded app for memory (StakApp.onTrimMemory) are decoded again on its background thread.
		// Nothing happens when nothing was let go - a cold start, a plain trip to the background.
		com.stak.demo.ui.components.StakBitmaps.refill(appContext.resources)
		// R10 (owner, 2026-11-21: "All of them", option 3; lead, finish brief 5 M11): both start one frame later, so on a
		// cold start the first Compose frame - the splash's hand-over from PreSplashView - is drawn before them. What they
		// do is unchanged.
		priceChecks.launch {
			androidx.compose.runtime.withFrameNanos { }
			// Shared league (2026-11-16; design 9.13): a live account's standing again on each return to the foreground.
			com.stak.demo.ui.live.League.refreshMe()
			com.stak.demo.ui.live.PriceMoves.check(appContext, background = false)
		}
	}
	// Z8 (lead ruling, finish brief 5d, 2026-11-22: "when the app starts SIGNED OUT, also prepare (off the main thread,
	// after the splash, never delaying it) 01 Welcome's hero and the practice deck's slabs, and drop them from the cache
	// when the onboarding ends"): a start that is signed out queues the onboarding's big pictures on the picture cache's
	// background thread once the splash has gone - it has left the stack and its dissolve has finished (the NavHost has
	// settled, R10's test) - so neither its hold nor its dissolve waits for them or shares a frame with their decode.
	// Create account, where that start lands, draws none of them.
	// A3 a + b (lead ruling, finish brief 5e, 2026-11-22): the plan now also holds 03 Practice's three card arts
	// (StakBitmapPlan.afterSplash), and the same call is made again whenever the app returns to its signed-out pages -
	// Log out, Delete account, the forced delete and the forced sign-out all turn Session.signedIn off - once the edge
	// that brings the signed-out page has finished, exactly as after the splash: the effect is keyed on the session
	// where it ran once per process. The onboarding's pictures were let go when the last account's onboarding ended
	// (below), so they are first made wanted again (StakBitmaps.renew); until now a second onboarding in one process
	// decoded them on the main thread at each page's push.
	val signedInNow = com.stak.demo.ui.Session.signedIn
	LaunchedEffect(signedInNow) {
		val pictures = com.stak.demo.ui.components.StakBitmapPlan.afterSplash(signedIn = signedInNow)
		if (pictures.isEmpty()) return@LaunchedEffect
		snapshotFlow { backEntry?.destination?.route.let { it != null && it != StakRoutes.SPLASH } && visibleEntries.size <= 1 }.first { it }
		androidx.compose.runtime.withFrameNanos { }
		com.stak.demo.ui.components.StakBitmaps.renew(com.stak.demo.ui.components.StakBitmapPlan.ONBOARDING)
		com.stak.demo.ui.components.StakBitmaps.prefill(
			appContext.resources,
			com.stak.demo.ui.components.StakBitmapPlan.Launch(first = emptyList(), later = pictures),
		)
	}
	// Z8: ... and they leave the cache when the onboarding ends - an account is signed in (a new one from 09's Proceed,
	// or any Sign in) and 06 Preparing deck, which draws the hero once more after Proceed, is no longer the page on top.
	// A start that is signed in lets them go at once, so only a start that was signed out ever holds them.
	// A3, after step 5e's review (5E-A3-1, 2026-11-22): "no longer the page on top" above let them go too early. With
	// the lock gate over the loader (A1 made that gate work), or Set a new password from a reset link, the page on top
	// is not the loader, the pictures were let go, and the loader the unlock brought back decoded its 6 MB hero on the
	// main thread under the gate's fade-out. The loader is "up" while it is on the back stack - on top or beneath such
	// a page - so the pictures leave when the loader does: at its hand-over to Home. Read each time the page on top
	// changes (the loader joins and leaves the stack only then), on the NavController's own word, as the link effect
	// above reads the shell's.
	val loaderOnStack = remember(backEntry) { runCatching { navController.getBackStackEntry(StakRoutes.PREPARING_DECK) }.isSuccess }
	val onboardingOver = com.stak.demo.ui.components.StakBitmapPlan.onboardingOver(
		signedIn = com.stak.demo.ui.Session.signedIn,
		loaderUp = loaderOnStack,
	)
	LaunchedEffect(onboardingOver) {
		if (onboardingOver) com.stak.demo.ui.components.StakBitmaps.release(com.stak.demo.ui.components.StakBitmapPlan.ONBOARDING)
	}
	// Shared league (2026-11-16; design 10.3): a live session whose refresh token stopped working for good (the account
	// deleted or disabled since) ends the way Log out does. The count at the first composition is not a new end.
	// Unless the server has deleted the account (decision O9; lead ruling L3, 2026-11-16) - DELETE /api/me said so, or
	// its answer was lost and a token refresh then found the account gone: the phone finishes Delete account's wipe
	// (Session.deleteAccount, then Create account with the dissolve, as the persona's and a local account's Delete goes)
	// instead of logging out with the account's state still on the phone. It runs here, not on the Profile hub, so a
	// hub closed while the call was out cannot leave a deleted account signed in.
	// Motion, recorded and NOT built (lead, 2026-11-16; finish brief 3, A9): this forced sign-out reaches Sign in with
	// the default forward push from every page but Profile - Sign in arrives from the left while the page it replaces
	// leaves by its own exit (from the RIGHT since M1, owner 2026-11-21: the platform push). From Profile it plays Log
	// out's own edge (B21, the house back push). iOS always plays the
	// house back push here (RootFlowView onLogOut). Which is right can only be judged on a device with a live account:
	// it is owed at the first live test, and until then neither platform's motion changes.
	// Read with M1 (review, 2026-11-22): it is Sign in that arrives from the RIGHT now (the NavHost's default enter), over
	// the page it replaces, which moves left to -30% (the default exit) - the M1 note above sits on the wrong clause.
	val authEnded = com.stak.demo.ui.live.AuthSession.ended
	val authEndedAtStart = remember { authEnded }
	LaunchedEffect(authEnded) {
		// K1 (lead, finish brief 5k): the forced sign-out and the forced delete each leave one entry (Sign in, Create account),
		// so they wait until the NavHost shows one page - a back swipe or a slide may be playing when the session ends - and
		// the test below is made after that, on the session as it is then. With one page shown nothing waits.
		if (authEnded != authEndedAtStart) snapshotFlow { BackRest.slidePlays(pagesShown.size) }.first { !it }
		if (authEnded != authEndedAtStart && com.stak.demo.ui.Session.signedIn && !com.stak.demo.ui.Session.demoAccount) {
			if (com.stak.demo.ui.live.AuthSession.deletedOnServer) {
				com.stak.demo.ui.Session.deleteAccount()
				com.stak.demo.ui.SystemNotifier.signedOut(appContext)
				// Create account again, as Delete account goes (lead ruling C5, finish brief 4c, 2026-11-21; P13 had 01 Welcome).
				navController.navigate(StakRoutes.createAccount(via = "dissolve")) { popUpTo(0) { inclusive = true } }
			} else {
				com.stak.demo.ui.Session.signOut()
				com.stak.demo.ui.SystemNotifier.signedOut(appContext)
				navController.navigate(StakRoutes.SIGN_IN) { popUpTo(0) { inclusive = true } }
			}
		}
	}
	// A protected account re-locks when the app leaves the foreground (Codex
	// review, PR #167 mirror): ON_STOP pushes the gate over whatever was open
	// - the task-switcher snapshot shows the splash backdrop - and unlocking
	// pops back to it. Picture-in-picture never stops the activity, so a
	// floating clip keeps playing.
	// A1 g (lead ruling, finish brief 5e, 2026-11-22; review NAV-1): the clause about the snapshot above is wrong. The
	// task-switcher snapshot does NOT show the splash backdrop: Compose composes the gate while the activity is stopped
	// but draws nothing until it is started again, so the snapshot is the page that was open. Nothing is done about
	// that here (no FLAG_SECURE, no setRecentsScreenshotEnabled: a new behaviour nobody has asked for).
	// J2 (= A1 g; owner, 2026-12-16: "Hide it (Recommended)" - "On Android 13 and newer, STAK's card in recent apps shows a
	// blank screen. Screenshots still work."; finish brief 5j): the owner has asked for it now. While an account is signed in
	// with Account security on, MainActivity asks Android 13 and newer to keep no recents screenshot of STAK
	// (RecentsPrivacy, setRecentsScreenshotEnabled(false)), so the task-switcher picture is the system's placeholder, not the
	// page; still no FLAG_SECURE. Signed out, with the setting off, or below Android 13 it is the page that was open, as above.
	// Nothing changes in this observer: the gate still goes up only on a phone that can ask (A1 b below).
	// A1 b (same ruling): the gate goes up only on a phone that can ask (AccountLock.canAsk - the gate's own check). It
	// asks when the app is in front again (BiometricGate, at its page's ON_START); it used to ask in its first
	// composition, which Compose runs while the activity is stopped - there the prompt starts nothing and answers
	// nothing, and a phone with a screen lock came back to the splash backdrop for good. A phone with nothing enrolled
	// gets no gate on a return - what its user saw before, when the gate passed straight through out of sight - and
	// never a flash of the splash.
	// A-H1 (lead ruling W1, finish brief 5h, 2026-12-15; walk 7 part A on StakTest with a PIN set): "at its page's
	// ON_START" above is no longer the whole rule. The gate asks when its page is started AND STAK's window has the
	// input focus (AccountLock.asks). Asked for before the window was on screen - the relaunch after process death with
	// the gate up, a return under the system photo picker - the unlock screen was taken away by the system at once and
	// the gate rested on its retry line until a tap (the walk's logs are named at AccountLock.asks). A page left under
	// the gate with a window of its own open would hold that focus for as long as it stays composed: the Risk style
	// picker now leaves at the push (A-H2, at 07 Taste reveal below).
	// Picture-in-picture, read again (step 5e's review, 5E-A1-2, 2026-11-22; from the source and the platform's usual
	// behaviour, not seen on a device): "never stops the activity" above holds only while the screen is on. When a phone
	// with a keyguard sleeps, the activity in the PiP window is stopped like any other (MainActivity.onStop already
	// allows for a stop with a clip in PiP), and nothing here excepts a floating clip (AccountLock.relocks has no such
	// condition): the gate goes up over the article, and once the gate has faded in the article leaves the composition
	// and releases its player, so the clip ends; at the next start the gate asks from the small PiP window. Left as
	// built - whether a floating clip should hold the lock off is the lead's choice, not a comment's - and walk 7's PIN
	// step is asked to look at it (a story playing, Home, the power key twice, the keyguard unlocked).
	// A-H1 (2026-12-15): "at the next start the gate asks from the small PiP window" above now reads "when STAK's window
	// then has the input focus". Whether the system hands a window in picture-in-picture that focus was not read here
	// and not seen on a device; if it does not, the gate asks when the clip's window is opened full again. Walk 7c's
	// look at this note stands.
	@Suppress("DEPRECATION")
	val lifecycleOwner = androidx.compose.ui.platform.LocalLifecycleOwner.current
	androidx.compose.runtime.DisposableEffect(lifecycleOwner) {
		val observer = androidx.lifecycle.LifecycleEventObserver { _, event ->
			if (event == androidx.lifecycle.Lifecycle.Event.ON_STOP &&
				com.stak.demo.ui.onboarding.AccountLock.relocks(
					signedIn = com.stak.demo.ui.Session.signedIn,
					accountLock = com.stak.demo.ui.UserProfile.accountLock,
					route = navController.currentBackStackEntry?.destination?.route,
					canAsk = { com.stak.demo.ui.onboarding.AccountLock.canAsk(appContext) },
				)
			) {
				navController.navigate(StakRoutes.LOCK) { launchSingleTop = true }
			}
		}
		lifecycleOwner.lifecycle.addObserver(observer)
		onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
	}
	// The persisted session (sign-in state + profile) is restored in
	// StakApp.onCreate, before any composition - composition must not
	// mutate app state (RememberReturnType lint, audit 2026-09-04).
	// K1 (finish brief 5k): every page counts itself into pagesShown (CountsAsShown) through LocalPagesShown, provided here.
	// The NavHost's own lines keep their indentation inside the provider, as MainShell's two boxes below do.
	androidx.compose.runtime.CompositionLocalProvider(LocalPagesShown provides pagesShown) {
	NavHost(
		navController = navController,
		startDestination = StakRoutes.SPLASH,
		// Prototype house style (confirmed on the splash/sign-up/sign-in/
		// 01 Welcome frames): forward = Push Right (in from the left),
		// back = Push Left (in from the right), ease out 300ms. These are
		// the defaults; frames with their own wiring override per edge.
		// M1 (owner, 2026-11-21: "All of them" to the lead's option 13, "Pages come in from the right, the direction
		// phones normally use"; finish brief 5) replaces that direction: forward, the new page comes in from the right
		// edge over the page beneath, which moves left to -30%; back, the reverse - 300 ms, CubicBezierEasing(0.2, 0, 0,
		// 1), Push below. The edges with their own wiring keep their kind (a dissolve stays a dissolve, an Instant tab
		// hop stays Instant) and take the platform direction where they push.
		// P14 (owner pick, 2026-11-16): a flow resumed from the splash rebuilds its stack in one go, and the page on
		// top completes the splash's authored 350 ms dissolve (as Splash -> Home does), not a push.
		// The account lock is a dissolve (M1: authored dissolves stay dissolves): the page it is pushed over stays as it
		// is under the gate's fade-in, the page an unlock pops back to is there at once under its fade-out, and Home
		// after the gate of a cold start fades in - as ios RootFlowView's gate over the still shell and its 0.35 s
		// dissolve to Home (parity, 2026-11-22). Until M1 the house slide leaked in under the gate.
		// F-A4 (lead, finish brief 5f): a re-lock's gate has no fade-in any more - it is whole from its first frame (LOCK's
		// own enter below) - so the page it is pushed over is held under an opaque gate for those 350 ms, never seen in the
		// app's own frames; the system's own picture on the way back is A1 g (T6, lead, 2026-12-15; review:android-5f's
		// 5F-N1: the task snapshot can show the page until STAK's first frame - the owner's open question, untouched here).
		// J2 (owner, 2026-12-16: "Hide it (Recommended)"; finish brief 5j): that question is answered. While Account security
		// is on, Android 13 and newer keep no screenshot of the page for recents (RecentsPrivacy, MainActivity), so the picture
		// the system keeps is its placeholder; what it shows on the way back before STAK's first frame is walk 8's to record.
		// Below Android 13 the snapshot can still show the page.
		enterTransition = {
			when (initialState.destination.route) {
				StakRoutes.SPLASH, StakRoutes.LOCK -> fadeIn(tween(350, easing = EaseOut))
				else -> Push.enter(reduceMotion.value)
			}
		},
		// A5 d (lead ruling, finish brief 5e, 2026-11-22): Create account arriving by its 350 ms dissolve (via=dissolve) -
		// Delete account from the Profile hub, and the forced delete from whatever page is open - is paired like the
		// other dissolves: the page it replaces fades out where it stands, as Sign in does under the same arrival, where
		// it used to slide left to -30% (the push's exit) under a page that was fading in.
		exitTransition = {
			when {
				targetState.destination.route == StakRoutes.LOCK -> Push.HOLD_UNDER_GATE
				targetState.destination.route == StakRoutes.CREATE_ACCOUNT && targetState.arguments?.getString("via") == "dissolve" ->
					fadeOut(tween(350, easing = EaseOut))
				else -> Push.exit(reduceMotion.value)
			}
		},
		popEnterTransition = {
			if (initialState.destination.route == StakRoutes.LOCK) EnterTransition.None else Push.popEnter(reduceMotion.value, byFinger())
		},
		// A pop's leaving page follows the edge's style as well (review, 2026-11-22). M1 had left this default the plain
		// Back for every style, so on the inbox's tab rows - a forward push played by a pop (Push.exitBeneath's KDoc names
		// them) - the inbox left to the right while the shell came in from the right beneath it, the two crossing with
		// navy on the left; and a link that lands on a tab slid Profile, the inbox, Settings, Taste & risk or Edit
		// profile away for 300 ms, where a hop onto a tab is Instant (lead ruling Z2). An unstyled Back is HOUSE_BACK:
		// Push.popExit, exactly as before. The lock gate and Sign in keep their own pop exits.
		popExitTransition = { popExitFor(shellPop.value, reduceMotion.value, byFinger()) },
	) {
		phonePage(
			StakRoutes.SPLASH,
			// Prototype: dissolve, ease out, 350ms.
			// X2 (lead, finish brief 5, 2026-11-22; round 4b's reading, from the View.setAlpha and Compose 1.7.2 sources):
			// the NavHost's fade puts the page on a translucent layer as wide as the page, which cuts away what runs past
			// it. On a large screen's one-column frame narrower than the window (a tablet held upright) the glass ball's
			// run-past part then vanished at the dissolve's first frame and the old cut showed for its 350 ms. There the
			// NavHost's layer now stays opaque for the same 350 ms (a fade to 1, so the page is held as long) and the page
			// fades itself below, without a layer that clips. Everywhere else - every phone, a two-column frame - the
			// NavHost's own fade as before.
			exitTransition = {
				if (splashFadesItself.value) fadeOut(tween(350, easing = EaseOut), targetAlpha = 1f)
				else fadeOut(tween(350, easing = EaseOut))
			},
			// Owner, 2026-11-21 ("Let it run past"): on a large screen the splash's column does not clip, so its glass
			// ball runs past it. A phone's clips as before ("phones unchanged"; parity check, 2026-11-21).
			bleed = true,
		) {
			// M11 (owner, 2026-11-21: "All of them" to the lead's option 2, "No stutter when a screen first opens. Today every
			// first open decodes its pictures at the moment its animation should start. They'd be prepared once, in the
			// background, during the splash."; finish brief 5): while the splash holds, one background thread decodes the
			// pictures of the pages it leads to - Home's, the deck's, the tabs', the stock page's for a signed-in account;
			// Create account's for a signed-out one (StakBitmapPlan.launch) - into the app's decoded-bitmap cache
			// (StakBitmaps). Where it goes and when is unchanged.
			LaunchedEffect(Unit) {
				com.stak.demo.ui.components.StakBitmaps.prefill(
					appContext.resources,
					com.stak.demo.ui.components.StakBitmapPlan.launch(
						signedIn = com.stak.demo.ui.Session.signedIn,
						persona = com.stak.demo.ui.Session.demoAccount,
						firstRun = com.stak.demo.ui.Session.firstRunPending,
						pending = com.stak.demo.ui.components.Warmup::pending,
					),
				)
			}
			// X2: the splash's own fade, where it fades itself - the same 350 ms ease-out on the same clock as the page it
			// dissolves into, applied to each thing it draws (CompositingStrategy.ModulateAlpha: no offscreen layer, so
			// nothing is cut at the page's edge). Over the window's navy - the splash's own ground - each pixel comes out
			// as one translucent layer would draw it. The navy veil StakWindow paints beside the frame meanwhile, at the
			// arriving page's rate, fades the run-past part as the page fades the rest, as ios fades it (SplashSideGround).
			val ownFade = if (splashFadesItself.value) {
				transition.animateFloat(transitionSpec = { tween(350, easing = EaseOut) }, label = "splashOwnFade") { if (it == EnterExitState.PostExit) 0f else 1f }
			} else {
				null
			}
			val veil = com.stak.demo.ui.components.LocalSplashVeil.current
			if (ownFade != null && veil != null) {
				androidx.compose.runtime.DisposableEffect(veil, ownFade) {
					veil.value = ownFade
					onDispose { if (veil.value === ownFade) veil.value = null }
				}
			}
			SplashScreen(
				modifier = if (ownFade == null) Modifier else Modifier.graphicsLayer {
					alpha = ownFade.value
					compositingStrategy = CompositingStrategy.ModulateAlpha
				},
				onContinue = {
					// Returning user (signed in before) goes straight to Home;
					// a first-time user is taken to create an account
					// (user, 2026-08-23) - restored by the owner on 2026-11-21 ("why is it after the onboarding i get to
					// here. i feel this a bug fix this"; lead ruling C5, finish brief 4c), undoing P13's start at 01
					// Welcome. P14 (owner pick, 2026-11-16) reopens a flow closed mid-way at its step, the stack rebuilt
					// beneath it (OnboardingDraft).
					// A signed-in user who left "Account security" on unlocks first (Codex review, PR #167 mirror).
					val signedIn = com.stak.demo.ui.Session.signedIn
					val locked = signedIn && com.stak.demo.ui.UserProfile.accountLock
					// Y1 (lead, finish brief 5d, 2026-11-22): where the launch goes is OnboardingFlow.launchRoutes' to say, so the
					// JVM tests hold it - Home (or the lock gate before it) for a signed-in account, Create account or the kept
					// step's stack for a signed-out one, as before. The account exists from 09's Proceed, so an app closed during
					// 06 Preparing deck, the loader after it, opens Home in its first run here and never 09 again.
					val routes = com.stak.demo.ui.onboarding.OnboardingDraft.launchRoutes(signedIn = signedIn, locked = locked)
					// The resumed page shows its step bar at its value, without filling.
					if (!signedIn) com.stak.demo.ui.onboarding.OnboardingProgress.shown = null
					routes.forEachIndexed { i, route ->
						navController.navigate(route) {
							if (i == 0) popUpTo(StakRoutes.SPLASH) { inclusive = true }
						}
					}
				},
			)
		}
		phonePage(
			StakRoutes.LOCK,
			// F-A4 (lead, finish brief 5f; review:android-5e's note that the page beneath "can be SEEN, never USED"): a RE-LOCK's
			// gate is drawn at full strength from its first frame. The ON_STOP observer pushes it while the app is stopped, so
			// its 350 ms fade-in used to play on the return, over the page beneath fully drawn with the account's figures. Only
			// the cold start's gate, which the splash dissolves into, still fades in. The unlock still fades the gate away (the
			// exit below), and the page beneath is still held still under it (Push.HOLD_UNDER_GATE). The task-switcher
			// picture is the owner's call (A1 g) and is not touched here.
			// J2 (owner, 2026-12-16: "Hide it (Recommended)"; finish brief 5j): the owner's call is made - while Account
			// security is on, Android 13 and newer keep no recents screenshot (RecentsPrivacy, MainActivity). Still not here:
			// this page's motion is unchanged.
			enterTransition = {
				if (initialState.destination.route == StakRoutes.SPLASH) fadeIn(tween(350, easing = EaseOut)) else EnterTransition.None
			},
			exitTransition = { fadeOut(tween(350, easing = EaseOut)) },
		) {
			com.stak.demo.ui.onboarding.BiometricGate(onUnlocked = {
				// From the splash the gate is the whole stack - Home follows; a re-lock
				// sits over the place the user left, so unlocking pops back to it.
				// A1 e (lead ruling, finish brief 5e, 2026-11-22): only while the gate is the page on top, as Edit profile's Save
				// pops only then. The gate stays composed through its 350 ms fade-out and its prompt answers through the main
				// executor, so a late or repeated answer could otherwise find the page beneath on top and pop that as well.
				// K1 (lead, finish brief 5k): the unlock is a navigation the app makes on its own that can leave one entry (a gate
				// over the shell alone; the cold start's gate replaced by Home), so it waits until the NavHost shows one page -
				// an answer that comes during the gate's own 350 ms arrival or the splash's dissolve into it - and A1 e's test is
				// made then (whenOnePageShows). An unlock with one page shown goes at once, as before.
				whenOnePageShows {
					if (com.stak.demo.ui.onboarding.AccountLock.unlocks(navController.currentBackStackEntry?.destination?.route)) {
						if (navController.previousBackStackEntry != null) navController.popBackStack()
						else navController.navigate(StakRoutes.MAIN) { popUpTo(StakRoutes.LOCK) { inclusive = true } }
					}
				}
			})
		}
		phonePage(
			StakRoutes.INTRO,
			arguments = listOf(navArgument("via") { defaultValue = "forward" }),
			// Prototype (sign-up frame): socials/CTA arrive as Push Right
			// (in from the left), the back circle as Push Left (in from
			// the right) — both ease out, 300ms.
			// M1 (owner, 2026-11-21): the socials/CTA push forward from the right; the back circle's edge (via=back, a
			// navigate drawn on top) plays Back - Welcome returns from -30% as the page beneath does (Push.popEnterBeneath).
			// P14 (owner pick, 2026-11-16): a flow resumed on Welcome completes the splash's 350 ms dissolve. P13's
			// dissolve-in from the splash, Sign in and Delete account is gone with P13 (lead ruling C5, 2026-11-21):
			// they open Create account again.
			enterTransition = {
				when {
					targetState.arguments?.getString("via") == "back" -> Push.popEnterBeneath(reduceMotion.value)
					initialState.destination.route == StakRoutes.SPLASH -> fadeIn(tween(350, easing = EaseOut))
					else -> Push.enter(reduceMotion.value)
				}
			},
			// Back from 02 Brand picks reveals Welcome with the house back (from -30% since M1); without this the enter
			// lambda above would also play for a pop.
			popEnterTransition = { Push.popEnter(reduceMotion.value, byFinger()) },
		) {
			// C5 (owner, 2026-11-21; lead ruling, finish brief 4c): "Get started" only, as authored - P13's "Already have an
			// account? Sign in" row left with P13 (Create account, before the onboarding again, carries the Sign in link).
			// A5 b (lead ruling, finish brief 5e, 2026-11-22): the onboarding's own pushes are single-top - the house rule for a
			// push a double tap could stack. The page beneath stays composed and tappable for the 300 ms of the push, so a
			// second tap on Get started, Continue or Let's go could push a second copy of the next step, whose Back would
			// then show the same step again (read in source, not seen on a device). From here to 09 Profile setup, and
			// Create account's own edges; one tap is unchanged.
			IntroScreen(onGetStarted = { navController.navigate(StakRoutes.BRAND_PICKS) { launchSingleTop = true } })
		}
		phonePage(StakRoutes.BRAND_PICKS) { entry ->
			BrandPicksScreen(
				// F-A1 with R1 (lead, finish brief 5f, 2026-12-12): the back circle and the Back button act only while this
				// page is the top entry and not resting after a pop (popBack, above). The same on every page below.
				onBack = { popBack(entry) },
				// Single-top (A5 b, above).
				onContinue = { navController.navigate(StakRoutes.SWIPE_TUTORIAL) { launchSingleTop = true } },
			)
		}
		phonePage(StakRoutes.SWIPE_TUTORIAL) { entry ->
			SwipeTutorialScreen(
				// F-A1 with R1.
				onBack = { popBack(entry) },
				// C1 (owner, 2026-11-21: "remove this page i dont want it in the onboarding process"; lead ruling, finish
				// brief 4c): the practice goes straight on to 04 Goal again, a retake as well - the page between is gone.
				// Single-top (A5 b, above).
				onContinue = { navController.navigate(StakRoutes.GOAL) { launchSingleTop = true } },
			)
		}
		phonePage(StakRoutes.GOAL) { entry ->
			GoalScreen(
				// F-A1 with R1.
				onBack = { popBack(entry) },
				// Single-top (A5 b, above).
				onContinue = { navController.navigate(StakRoutes.RISK) { launchSingleTop = true } },
			)
		}
		phonePage(StakRoutes.RISK) { entry ->
			RiskScreen(
				// F-A1 with R1.
				onBack = { popBack(entry) },
				// Y1 (owner, 2026-11-22, with pictures of 05 Risk and 07 Taste reveal: "both should be next to each other then
				// loading state to the home section"; lead, finish briefs 5 and 5d): Continue pushes 07 Taste reveal itself, the
				// push of M1 - in the onboarding and in a Profile retake alike, which share this page. 06 Preparing deck, which
				// the prototype has between the two (CHINEDU 1:634, "After delay 1800ms"), is the loader before Home now:
				// below, after 09 Profile setup.
				// Single-top (A5 b, above).
				onContinue = { navController.navigate(StakRoutes.TASTE_REVEAL) { launchSingleTop = true } },
			)
		}
		// 07 Taste reveal: pushed in by 05's Continue (the NavHost's default, M1) since Y1 (2026-11-22) - the 350 ms dissolve
		// it had arrived by went with the loader that led to it. Its own reveal motion is the page's and is unchanged.
		phonePage(StakRoutes.TASTE_REVEAL) { entry ->
			// A-H2 (lead ruling W8, finish brief 5h, 2026-12-15; the twin of ios U1 a): is this page the entry on top? The
			// page's Risk style picker is a window of its own above the activity (a Material3 ModalBottomSheet), and a page
			// the re-lock covers stays composed for the gate's 350 ms hold (Push.HOLD_UNDER_GATE), which plays on the return:
			// the picker stood above the gate there, live - a row's tap writes the account's risk style and saves it, with
			// no unlock - and, since A-H1, it would hold the window focus the gate's ask waits for. So the page shows the
			// picker only while it is the entry on top. The NavController's own word (currentBackStackEntry), read again
			// each time its current entry changes - backEntry, that entry as Compose state, composes this page again then -
			// as loaderOnStack above reads the loader's place; never a flag kept beside the stack. The story player's sheet
			// and the fullscreen player are not touched (lead ruling U2: a device look first).
			val isTop = remember(backEntry) { navController.currentBackStackEntry?.id == entry.id }
			TasteRevealScreen(
				// F-A1 with R1.
				onBack = { popBack(entry) },
				isTop = isTop,
				onLetsGo = {
					if (com.stak.demo.ui.QuizRetake.active) {
						// Profile · Taste & risk (1:5732): a retaken quiz lands back on the profile page with its new answers kept.
						// F-A1 with R1 (2026-12-12): in a retake Let's go pops, so it acts only through popFrom - its writes too.
						popFrom(entry) {
							com.stak.demo.ui.QuizRetake.active = false
							com.stak.demo.ui.Session.saveProfile()
							navController.popBackStack(StakRoutes.TASTE_RISK, false)
						}
					} else if (navController.currentBackStackEntry?.id == entry.id) {
						// C2 (owner, 2026-11-21: "remove this page i dont want it in the onboarding process"; lead ruling,
						// finish brief 4c): the reveal leads to 08 Permissions again, house push - Your plan is out of the
						// onboarding, and with C5 no account page follows the reveal.
						// Single-top (A5 b, above).
						// F-A1 (2026-12-12): only while this page is the top entry. In a retake, a second tap that still reached this
						// page as its pop played found QuizRetake.active already off and came here, pushing 08 Permissions over Taste &
						// risk (read in source, not seen on a device).
						navController.navigate(StakRoutes.PERMISSIONS) { launchSingleTop = true }
					}
				},
			)
		}
		// Your plan (P8 + P9, owner pick 2026-11-16; the clickable prototype): house push in, house back out. Out of the
		// onboarding since 2026-11-21 (lead ruling C2): only Taste & risk's Daily goal "Change" opens it, and Continue
		// keeps the goal and returns there.
		phonePage(StakRoutes.PLAN) { entry ->
			com.stak.demo.ui.onboarding.PlanScreen(
				// F-A1 with R1.
				onBack = { popBack(entry) },
				// F-A1 with R1: Continue pops back to Taste & risk, so it acts only through popFrom - its writes too.
				onContinue = {
					popFrom(entry) {
						com.stak.demo.ui.QuizRetake.active = false
						com.stak.demo.ui.Session.saveProfile()
						navController.popBackStack(StakRoutes.TASTE_RISK, false)
					}
				},
				// A-H3 (lead ruling U5, finish brief 5h, 2026-12-15; the mirror of ios G1): ... and the one write the page made
				// itself before it called onContinue, the chosen goal. Continue asks mayPop first now, so a tap that popFrom
				// would refuse writes nothing.
				mayPop = { mayPop(entry) },
			)
		}
		phonePage(
			StakRoutes.CREATE_ACCOUNT,
			arguments = listOf(navArgument("via") { defaultValue = "dissolve" }),
			// Prototype: splash and the sign-in "Create account" link both
			// dissolve into sign up (350ms ease out). Once Log out (B21) has
			// left sign in alone on the stack, its back circle re-opens sign
			// up as a navigate — `via=back` plays the authored Push Left
			// (in from the right, 300ms; 1:879 Motion).
			// M1 (owner, 2026-11-21): that edge plays Back - sign up returns from -30% as the page beneath does.
			enterTransition = {
				when {
					targetState.arguments?.getString("via") == "back" -> Push.popEnterBeneath(reduceMotion.value)
					// Splash, the sign-in "Create account" link and Delete account (FigJam
					// Profile board, 2026-09-14; via=dissolve) all arrive as the 350 dissolve.
					targetState.arguments?.getString("via") == "dissolve" ||
						initialState.destination.route == StakRoutes.SPLASH ||
						initialState.destination.route == StakRoutes.SIGN_IN ->
						fadeIn(tween(350, easing = EaseOut))
					else -> null
				}
			},
			// Prototype (sign-in frame): its back circle returns here as
			// Push Left — sign up slides in from the right (300ms).
			// M1: from -30%, as every Back reveals its page.
			popEnterTransition = {
				if (initialState.destination.route == StakRoutes.SIGN_IN) {
					Push.popEnter(reduceMotion.value, byFinger())
				} else {
					null
				}
			},
			// Prototype (sign-up frame): leaving toward 01 Welcome pushes
			// with the arriving screen; toward Sign in it dissolves.
			// M1: forward, sign up moves left to -30% under Welcome; on the back circle's edge (via=back) it leaves to the
			// right as a page Back takes away.
			exitTransition = {
				val target = targetState.destination.route.orEmpty()
				when {
					target.startsWith("onboarding/intro") ->
						if (targetState.arguments?.getString("via") == "back") {
							Push.popExit(reduceMotion.value, byFinger())
						} else {
							Push.exit(reduceMotion.value)
						}
					target == StakRoutes.SIGN_IN -> fadeOut(tween(350, easing = EaseOut))
					else -> null
				}
			},
		) { entry ->
			CreateAccountScreen(
				// The authored edges, restored with the account step's place before the onboarding (owner, 2026-11-21; lead
				// ruling C5, finish brief 4c - P13's pop back to Your plan and its Google / Apple edge to 08 Permissions are
				// gone): the back circle opens 01 Welcome with Push Left (via=back), Google / Apple with Push Right.
				// Single-top, each of the three (A5 b, at 01 Welcome above): a second tap during the 300 ms of the edge, or the
				// 350 ms of the Sign in dissolve, stacks no second 01 Welcome and no second Sign in.
				// F-A1 with R1 (2026-12-12): the back circle is a Back played by a navigate - through popFrom, so it acts only
				// while this page is the top entry, and 01 Welcome rests until this page has played out.
				// T4 (lead, finish brief 5f, 2026-12-15; review:android-5f's 5F-R1): 01 Welcome does not rest - the navigate pushes
				// it over this page, which stays on the back stack beneath it (covered, not taken away), so it leaves no rest
				// (popped). Welcome has no control that pops, so nothing a user sees changes here.
				onBack = { popFrom(entry) { navController.navigate(StakRoutes.intro(via = "back")) { launchSingleTop = true } } },
				onCreateAccount = { navController.navigate(StakRoutes.intro(via = "forward")) { launchSingleTop = true } },
				onSignIn = { navController.navigate(StakRoutes.SIGN_IN) { launchSingleTop = true } },
				// FigJam entry flow (2026-09-14): an email sign-up verifies the address first.
				// launchSingleTop: a fast double-tap during the 300 ms push must not stack two verification pages.
				// Finish brief 2, A4 (lead ruling, 2026-11-16): a live sign-up's answer can land after the user has left
				// this page - within the 300 ms of its own exit too, while it is still composed. The account keeps its
				// session either way (LiveAuth.signUp); the page opens only while Create account is still on top.
				// Without the live config the tap itself calls this, and nothing is asked: as before.
				onVerifyEmail = { email ->
					if (!com.stak.demo.ui.live.LiveConfig.available || navController.currentBackStackEntry?.destination?.route == StakRoutes.CREATE_ACCOUNT) {
						com.stak.demo.ui.UserProfile.email = email
						// P14: the address the verification page reopens with.
						com.stak.demo.ui.onboarding.OnboardingDraft.saveEmail(email)
						navController.navigate(StakRoutes.verifyEmail(email)) { launchSingleTop = true }
					}
				},
				// Finish brief 2, A5 (lead ruling, 2026-11-16; live config only): this phone's own pending sign-up, picked
				// up again with its address already verified, goes on as the verification page continues a verified new
				// account - 01 Welcome, with the house push (the pills' edge above; C5, 2026-11-21 - P13 had 08
				// Permissions). Only while Create account is still on top, as onVerifyEmail.
				onAccountVerified = {
					if (navController.currentBackStackEntry?.destination?.route == StakRoutes.CREATE_ACCOUNT) {
						navController.navigate(StakRoutes.intro(via = "forward")) { launchSingleTop = true }
					}
				},
			)
		}
		phonePage(
			StakRoutes.VERIFY_EMAIL,
			arguments = listOf(navArgument("email") { defaultValue = "" }),
		) { entry ->
			com.stak.demo.ui.onboarding.EmailVerificationScreen(
				email = entry.arguments?.getString("email").orEmpty(),
				// F-A1 with R1.
				onBack = { popBack(entry) },
				// "Yes" -> the investor quiz starts at 01 Welcome; the verification page
				// leaves the stack so Back from 01 lands on Create account as before.
				// C5 (owner, 2026-11-21; lead ruling, finish brief 4c): 01 Welcome again - P13 had sent a verified new
				// account on to 08 Permissions, the quiz being done by then.
				// K1 (lead, finish brief 5k): both pages call this 300 ms after the tap (P1's firm tap), the live one after its
				// network check, so no touch is under it then; Home Main leaves one entry. It waits until the NavHost shows one
				// page, then goes (whenOnePageShows) - at once with one page shown, as before.
				onVerified = {
					whenOnePageShows {
						if (com.stak.demo.ui.Session.signedIn) {
							// Shared league (2026-11-16; design 10.3): a returning website account verified from Sign in is signed
							// in by now (LiveAuth) - Home Main, as Sign in goes; a new account carries on with onboarding below.
							navController.navigate(StakRoutes.MAIN) { popUpTo(0) { inclusive = true } }
						} else {
							navController.navigate(StakRoutes.intro(via = "forward")) {
								popUpTo(StakRoutes.VERIFY_EMAIL) { inclusive = true }
							}
						}
					}
				},
				// Finish brief 2, A6 (lead ruling, 2026-11-16; the live link page only): the account this page waited on
				// no longer exists - LiveAuth has forgotten its pending sign-up and session - so it goes back, as its back
				// circle does, to the page that opened it: Create account with its fields as they are, where creating
				// again works. Only while this page is still on top, so an answer that lands during its own exit never
				// pops the page beneath as well.
				// A platform difference, recorded and NOT built (lead, 2026-11-16; finish brief 3, A9): this pop returns to
				// Create account - or Sign in, for a returning account - with the typed fields still in it (the page was
				// kept beneath on the back stack), while iOS returns to an empty form, because its hand-written stack
				// rebuilds the page beneath (RootFlowView onAccountGone).
				// K1 (lead, finish brief 5k): a network answer, so no touch is under it; with Sign in or Create account alone
				// beneath it leaves one entry. It waits until the NavHost shows one page (whenOnePageShows); the on-top test is
				// made then.
				onAccountGone = {
					whenOnePageShows {
						if (navController.currentBackStackEntry?.destination?.route == StakRoutes.VERIFY_EMAIL) navController.popBackStack()
					}
				},
			)
		}
		phonePage(StakRoutes.PERMISSIONS) { entry ->
			PermissionsScreen(
				// F-A1 with R1.
				onBack = { popBack(entry) },
				// Single-top (A5 b, at 01 Welcome above).
				onContinue = { navController.navigate(StakRoutes.PROFILE_SETUP) { launchSingleTop = true } },
			)
		}
		phonePage(
			StakRoutes.PROFILE_SETUP,
			// Y1 (2026-11-22): Proceed dissolves into 06 Preparing deck (350 ms ease out), the edge it had to You're all
			// set (P11), which is gone.
			exitTransition = {
				if (targetState.destination.route == StakRoutes.PREPARING_DECK) fadeOut(tween(350, easing = EaseOut)) else null
			},
		) { entry ->
			ProfileSetupScreen(
				// F-A1 with R1 (2026-12-12): the page's back circle asks mayPop itself, before it discards a picked photo, then
				// takes this way out; its system Back takes it too (its own BackHandler, the system's rules). Either way the
				// pop runs only while the page is the top entry, and the page it uncovers rests (popped).
				onBack = { popped(entry) { navController.popBackStack() } },
				mayPop = { mayPop(entry) },
				// F-A3 (lead, finish brief 5f): a picked photo is copied in this root's scope, so a page that leaves the
				// composition for a while - covered by Set a new password from a reset link - no longer cancels the copy.
				copyScope = priceChecks,
				onProceed = {
					// Only while Profile setup is still the page on top (review, 2026-11-22), as Edit profile's Save pops only
					// then: 06 Preparing deck takes no touch, so a second tap during its 350 ms dissolve reached this button
					// again beneath it and ran Proceed twice. For a live sign-up the second Session.signIn found no pending
					// account left and went on as a local one, wiping the live session the first had just made; and a second
					// loader replaced the first, which slid away under it. A single tap is unchanged.
					if (navController.currentBackStackEntry?.destination?.route == StakRoutes.PROFILE_SETUP) {
						// Account created - a NEW account, empty until the user saves
						// and buys (product audit, 2026-09-05); remembered across launches.
						com.stak.demo.ui.Session.signIn(demo = false)
						// Y1 (2026-11-22): the onboarding is complete here, as it was when Proceed opened You're all set - the
						// same writes at the same moment. The account exists now; 06 Preparing deck is only the timed loader
						// before Home, with nothing left beneath it.
						navController.navigate(StakRoutes.PREPARING_DECK) {
							popUpTo(0) { inclusive = true }
						}
					}
				},
			)
		}
		// 06 Preparing deck (CHINEDU 1:634; 1554:8998 in the earlier onboarding file) - the loader between 09 Profile setup
		// and Home. Y1 (owner, 2026-11-22, with pictures of 05 Risk and 07 Taste reveal: "both should be next to each other
		// then loading state to the home section", then "i saw another load section it was not in the figma design remove
		// that and replace it with the loading section that on figma design."; lead, finish briefs 5 and 5d): the page with
		// no frame that read as a loader was You're all set (P11, owner pick 2026-11-16) - it is removed, and Figma's
		// loading section stands here with its edges: it dissolves in over Profile setup's dissolve (350 ms ease out),
		// holds its authored 1800 ms, then dissolves into Home's first run (MAIN's enter below).
		phonePage(
			StakRoutes.PREPARING_DECK,
			enterTransition = { fadeIn(tween(350, easing = EaseOut)) },
			exitTransition = {
				if (targetState.destination.route == StakRoutes.MAIN) fadeOut(tween(350, easing = EaseOut)) else null
			},
			// Only the account lock can sit over the loader (leaving the app with Account security on): the NavHost's
			// defaults hold the loader still under the gate's fade-in (the null exit above) and show it at once under its
			// fade-out here, as for every page the gate covers.
			// F-A4 (finish brief 5f): the re-lock's gate no longer fades in; the hold is the same 350 ms, under the whole gate.
			popEnterTransition = { null },
		) {
			// A system Back during the loader is swallowed: nothing is beneath it (the account exists, so 09 is not a page
			// to return to) and it runs on to Home. Always on, on purpose - with predictive back (M2) the gesture then
			// previews nothing.
			androidx.activity.compose.BackHandler { }
			// The hand-over to Home, only while the loader is the page on top. With Account security on, leaving the app
			// during the 1800 ms pushes the lock gate over it (the ON_STOP observer above), and the timer must not replace
			// the gate with Home.
			// A state the page keeps, not the timer's one call (review, 2026-11-22): as one call it was skipped while a
			// page was over the loader - the gate, or Set a new password from a reset link - and never made again when the
			// loader had stayed composed beneath that page (a gate that passes straight through on a phone with no screen
			// lock, an unlock inside the gate's fade-in, a Back before the page over it had settled): the timer was spent,
			// Back is swallowed, and the loader stayed up until the app was killed. Now the hand-over waits, on the
			// NavController's own word, until the loader is on top again. A loader that did leave the composition under
			// the gate still runs its 1800 ms again when the unlock brings it back (the flag is remembered, not saved).
			var ranOut by remember { mutableStateOf(false) }
			LaunchedEffect(ranOut) {
				if (ranOut) {
					// K1 (lead, finish brief 5k): ... and until the NavHost shows the loader alone. The hand-over leaves one entry, so
					// it also waits for any slide to finish - the gate's 350 ms fade-out after an unlock, say - then goes. Both are
					// read together, so neither can turn false again unseen between the two waits.
					kotlinx.coroutines.flow.combine(
						navController.currentBackStackEntryFlow,
						snapshotFlow { BackRest.slidePlays(pagesShown.size) },
					) { entry, sliding ->
						!sliding &&
							entry.destination.route == StakRoutes.PREPARING_DECK &&
							navController.currentBackStackEntry?.destination?.route == StakRoutes.PREPARING_DECK
					}.first { it }
					navController.navigate(StakRoutes.MAIN) {
						popUpTo(StakRoutes.PREPARING_DECK) { inclusive = true }
					}
				}
			}
			// A3 c (lead ruling, finish brief 5e, 2026-11-22: "06 Preparing deck queues what a signed-in start prepares after
			// its splash (Home's and the deck's pictures), so the new account's first Home and first Discover open decode
			// nothing on the main thread"): the splash's own call with the splash's own plan, for the account 09's Proceed has
			// just made - Home's art first (also handed to the GPU ahead), then the deck's loading frame, its two slabs and
			// three arts, the stock page's frame and chart line - on the picture cache's background thread, while the loader
			// holds its 1800 ms. A start that was signed out had prepared none of them but the three arts (A3 a). What the
			// cache already has is not queued again, so a loader that runs a second time after an unlock decodes nothing.
			LaunchedEffect(Unit) {
				com.stak.demo.ui.components.StakBitmaps.prefill(
					appContext.resources,
					com.stak.demo.ui.components.StakBitmapPlan.launch(
						signedIn = com.stak.demo.ui.Session.signedIn,
						persona = com.stak.demo.ui.Session.demoAccount,
						firstRun = com.stak.demo.ui.Session.firstRunPending,
						pending = com.stak.demo.ui.components.Warmup::pending,
					),
				)
			}
			// A5 e (lead ruling, finish brief 5e, 2026-11-22): `leaving` - the 1800 ms have run out and the hand-over to Home is
			// under way - keeps the spinner turning through the loader's 350 ms fade-out; a page on its way out drops below
			// STARTED, where the arc had snapped to its rest pose.
			PreparingDeckScreen(onDone = { ranOut = true }, leaving = ranOut)
		}
		phonePage(
			StakRoutes.SIGN_IN,
			// Prototype: the "Sign in" link dissolves over (350ms ease out).
			enterTransition = {
				when (initialState.destination.route) {
					StakRoutes.CREATE_ACCOUNT -> fadeIn(tween(350, easing = EaseOut))
					// B21 (171:995 Motion): arriving from Log out = the house
					// BACK push - sign in slides in from the right.
					// M1 (owner, 2026-11-21): Back - sign in returns from -30% as the page beneath does, while the hub
					// leaves to the right (PROFILE's exit).
					StakRoutes.PROFILE -> Push.popEnterBeneath(reduceMotion.value)
					else -> null
				}
			},
			// Prototype (sign-in frame): socials/CTA leave toward Home as
			// Push Right (the authored target is 1:958 "Home first run"; by
			// the 2026-09-07 ruling an active user lands on Home Main - the
			// transition is the same); the "Create account" link dissolves
			// back over sign up; the post-logout back circle (via=back)
			// leaves as Push Left — the authored Back edge's other half.
			// M1 (owner, 2026-11-21): toward Home sign in moves left to -30% under it (the default exit); on the back
			// circle's edge it leaves to the right.
			exitTransition = {
				when (targetState.destination.route) {
					StakRoutes.CREATE_ACCOUNT ->
						if (targetState.arguments?.getString("via") == "back") {
							Push.popExit(reduceMotion.value, byFinger())
						} else {
							fadeOut(tween(350, easing = EaseOut))
						}
					else -> null
				}
			},
			// Prototype (sign-in frame): back circle exits as Push Left.
			// M1: to the right, as every Back takes its page.
			popExitTransition = { Push.popExit(reduceMotion.value, byFinger()) },
		) { entry ->
			SignInScreen(
				// Product audit (2026-09-05): the link opens the reset flow.
				// F-A2 (lead, finish brief 5f; step 5e's A5 b limit): single-top, the house rule for a push a double tap could
				// stack - a second tap on the link during the 300 ms push opens no second Forgot password.
				onForgot = { navController.navigate(StakRoutes.FORGOT_PASSWORD) { launchSingleTop = true } },
				// F-A1 with R1 (2026-12-12): the pop or the replace, through popFrom.
				onBack = {
					popFrom(entry) {
						// B21 aftermath: after Log out, sign in is the whole
						// stack — a bare pop would blank the NavHost, so the
						// authored Back -> Sign up (1:879 Motion) plays as a
						// replacing navigate instead (restored by lead ruling C5, 2026-11-21; P13 had 01 Welcome here).
						if (navController.previousBackStackEntry != null) {
							navController.popBackStack()
						} else {
							navController.navigate(StakRoutes.createAccount(via = "back")) {
								popUpTo(StakRoutes.SIGN_IN) { inclusive = true }
							}
						}
					}
				},
				onSignIn = {
					// K1 (lead, finish brief 5k): a live sign-in's answer comes from the network, with no touch under it, and Home Main
					// leaves one entry: it waits until the NavHost shows one page - a back swipe on this page may be playing - then
					// goes (whenOnePageShows). The demo pair's tap, with one page shown, goes at once as before.
					whenOnePageShows {
						// Signed in = the demo account with its authored history
						// (product audit, 2026-09-05); remembered across launches.
						// A live sign-in (shared league, 2026-11-16) has signed in already: Home Main as it is.
						if (!com.stak.demo.ui.Session.signedIn) com.stak.demo.ui.Session.signIn(demo = true)
						navController.navigate(StakRoutes.MAIN) {
							popUpTo(0) { inclusive = true }
						}
					}
				},
				// Shared league (2026-11-16; design 10.3): a website account whose email is not verified yet gets a fresh
				// link and the verification page, then Home Main (house push, as the Create account path).
				onVerifyEmail = { email -> navController.navigate(StakRoutes.verifyEmail(email)) { launchSingleTop = true } },
				// The link dissolves back to Create account (restored by lead ruling C5, 2026-11-21: P13 had sent it to 01
				// Welcome when no Create account was below).
				// F-A1 with R1 (2026-12-12): a link that pops this page (and the Create account beneath), through popFrom like
				// every control that pops: the fresh Create account, drawn over this page as it fades, rests until it has
				// played out, so its back circle ignores a tap meanwhile.
				// T4 (lead, finish brief 5f, 2026-12-15; review:android-5f's 5F-R1, read in the navigation 2.8.9 sources): with no
				// Create account beneath - Sign in alone on the stack after Log out, the forced sign-out, or Set a new password's
				// "Changed your mind? Sign in" on a signed-out phone - popUpTo finds nothing to take and the navigate pushes
				// Create account over this page. Nothing was taken away, so no rest (popped): the rest it used to leave woke again
				// after a back swipe let go on Create account (its page beneath stays listed then) and held its circle dead.
				onCreateAccount = {
					popFrom(entry) {
						navController.navigate(StakRoutes.createAccount(via = "dissolve")) {
							popUpTo(StakRoutes.CREATE_ACCOUNT) { inclusive = true }
						}
					}
				},
			)
		}
		phonePage(StakRoutes.FORGOT_PASSWORD) { entry ->
			com.stak.demo.ui.onboarding.ForgotPasswordScreen(
				// F-A1 with R1.
				onBack = { popBack(entry) },
				// 1:5830 -> 1:5862: the sent link's confirmation page (house forward push).
				onSent = { email -> navController.navigate(StakRoutes.checkEmail(email)) { launchSingleTop = true } },
				// "Remembered it? Sign in" - back to the sign-in page beneath.
				// F-A1 with R1: a link that pops, through popBack.
				onSignIn = { popBack(entry) },
			)
		}
		phonePage(
			StakRoutes.CHECK_EMAIL,
			arguments = listOf(navArgument("email") { defaultValue = "" }),
		) { entry ->
			com.stak.demo.ui.onboarding.CheckEmailScreen(
				email = entry.arguments?.getString("email").orEmpty(),
				// F-A1 with R1.
				onBack = { popBack(entry) },
			)
		}
		phonePage(
			StakRoutes.SET_PASSWORD,
			// The reset mail's link reaches this page through DeepLinks.pending only, cold start and warm alike: StakRoot
			// opens it once the splash and the account lock are out of the way (the effect at the top). X1 (lead, finish
			// brief 5, 2026-11-22; walk 5's W5-4): the navDeepLink pair this page had let Navigation take a cold start's
			// link itself - it restarted the task (the pre-splash and a blank flashed twice) and built [SPLASH,
			// SET_PASSWORD], so Set a new password opened before the splash and past the lock. The manifest's two filters
			// stay (stak-codebase.md 13).
		) { entry ->
			com.stak.demo.ui.onboarding.SetPasswordScreen(
				// F-A1 with R1.
				onBack = { popBack(entry) },
				// "You'll stay signed in on this phone": a signed-in account returns to where it was; a signed-out
				// one is the demo persona recovering its account - signed in, straight to Home (demo rule).
				// F-A1 with R1 (2026-12-12): Save and the Sign in link pop for a signed-in account, so both act only through
				// popFrom, each as a whole. On a signed-out phone a second tap on Save that still reached this page as it left
				// found the account signed in by the first and took the pop branch: it popped Home, the only page left, and
				// blanked the NavHost (read in source, not seen on a device).
				onSaved = {
					popFrom(entry) {
						if (com.stak.demo.ui.Session.signedIn) {
							navController.popBackStack()
						} else {
							com.stak.demo.ui.Session.signIn(demo = true)
							navController.navigate(StakRoutes.MAIN) { popUpTo(0) { inclusive = true } }
						}
					}
				},
				// "Changed your mind? Sign in" - the sign-in page becomes the root (its Back re-opens Sign up).
				onSignIn = {
					popFrom(entry) {
						if (com.stak.demo.ui.Session.signedIn) navController.popBackStack()
						else navController.navigate(StakRoutes.SIGN_IN) { popUpTo(0) { inclusive = true } }
					}
				},
			)
		}
		composable(
			StakRoutes.MAIN,
			// Prototype (sign-in frame): Home arrives as Push Right — in
			// from the left, 300ms ease out. Authored against 1:958 "Home
			// first run"; an active user lands on Home Main (1:1097) by the
			// 2026-09-07 ruling, with the same push.
			// M1 (owner, 2026-11-21): from the right - the default push (null below), as from every other page.
			// After the cold start's lock gate Home fades in (the default's LOCK case: the gate's dissolve).
			enterTransition = {
				when (initialState.destination.route) {
					// Splash -> Home (returning user) has no authored edge; it completes the
					// splash's authored DISSOLVE 350 (1:926 -> 1:830) instead of pairing that
					// fade-out with the default slide-in - prototype audit 2026-09-04.
					// On a tablet's two-column frame MainShell paints a navy ground beside its column
					// meanwhile, so the ball there fades at the column's rate (lead ruling D18, 2026-11-21).
					StakRoutes.SPLASH -> fadeIn(tween(350, easing = EaseOut))
					// Y1 (owner, 2026-11-22: "then loading state to the home section"; lead, finish brief 5d): 06 Preparing deck
					// dissolves into Home first run after its 1800 ms, as You're all set (P11, gone) did.
					StakRoutes.PREPARING_DECK -> fadeIn(tween(350, easing = EaseOut))
					else -> null
				}
			},
			// A3: pushing an instant-edge page must not slide the shell away
			// — except a styled push (B20: the Simulate ticket's View
			// portfolio rides the house forward push, 85:895 Motion).
			// M1 (owner, 2026-11-21: "Many detail pages also appear with a hard cut; they'd get a short slide instead"):
			// every page pushed over the shell slides in, so the shell moves left to -30% under each one - B20's portfolio
			// included - which is the default exit; A3's still shell and its INSTANT_ROUTES are gone.
			// A2: the shell re-enters with whatever style the leaving page
			// chose (forward push in from the LEFT / dissolve / instant);
			// unstyled pops keep the house back for PROFILE and stay still
			// for the instant pages.
			// M1: the forward push now arrives from the RIGHT, and an unstyled pop returns the shell from -30% from every
			// page (popEnterFor).
			popEnterTransition = { popEnterFor(shellPop.value, reduceMotion.value, byFinger()) },
		) {
			// K1 (finish brief 5k): the shell is no phonePage, so it counts itself among the pages shown here.
			CountsAsShown(it)
			MainShell(
				pendingTab = pendingShellTab,
				pendingTabEndsFirstRun = pendingTabEndsFirstRun,
				// Single-top on every push from the shell (review, 2026-11-22; the house rule for a push a double tap could
				// stack): since M1 these pages slide in for 300 ms where most of them cut in, and from the right, so until
				// the arriving page has covered the finger a second tap - or a second finger - still reached the shell
				// beneath and pushed a second copy, whose Back then showed the same page again. One tap is unchanged.
				onOpenArticle = { id -> navController.navigate(StakRoutes.newsDetail(id)) { launchSingleTop = true } },
				onOpenStock = { symbol -> navController.navigate(StakRoutes.stockDetail(symbol)) { launchSingleTop = true } },
				onOpenCollection = { id -> navController.navigate(StakRoutes.collection(id)) { launchSingleTop = true } },
				onOpenProfile = { navController.navigate(StakRoutes.PROFILE) { launchSingleTop = true } },
				// Product audit (2026-09-05): the bell opens the inbox.
				onOpenNotifications = { navController.navigate(StakRoutes.NOTIFICATIONS) { launchSingleTop = true } },
				onOpenSimPortfolio = { navController.navigate(StakRoutes.SIM_PORTFOLIO) { launchSingleTop = true } },
				onOpenSimPick = { symbol -> navController.navigate(StakRoutes.simPick(symbol)) { launchSingleTop = true } },
				onOpenLeaderboard = { navController.navigate(StakRoutes.LEADERBOARD) { launchSingleTop = true } },
				// B20 (85:895 Motion): the ticket's View portfolio pushes the
				// portfolio with the house forward push over the leaving shell.
				// M1 (owner, 2026-11-21): that push is the NavHost's default now, so no style is set for it (review,
				// 2026-11-22: the FORWARD_PUSH this edge still set was read by no enter or exit any more - only by a Back
				// inside the push's 300 ms, which then played the forward push again instead of Back).
				onViewSimPortfolio = {
					// B20: a fast double-tap during the 300ms push must not
					// stack a second portfolio (its Back would then miss
					// Simulate home) — single-top swallows the repeat.
					navController.navigate(StakRoutes.SIM_PORTFOLIO) {
						launchSingleTop = true
					}
				},
				// A held stock opens the saved flavour of Stock Detail (review 2026-09-14).
				onOpenSavedStock = { symbol -> navController.navigate(StakRoutes.myStakStock(symbol)) { launchSingleTop = true } },
				// The shell's first showing checks price moves (round 2 parity, 2026-11-16) in this root's
				// scope, so a page pushed over the shell does not cancel the check halfway.
				onCheckPriceMoves = { priceChecks.launch { com.stak.demo.ui.live.PriceMoves.check(appContext, background = false) } },
				// R10: the NavHost has settled - one page visible, no transition running (the shellPop reset's test above).
				// A4 (lead ruling, finish brief 5e, 2026-11-22; the review's note on R10): ... and the shell's own transition has
				// settled, as Z7's pushSettled reads the story page's. A predictive back that only PEEKS at the shell composes it
				// under the thumb while the NavController reports no second visible entry (it emits none for a prepared
				// entry), so the count alone read "settled" and the start-up syncs ran on every peek. A peeked shell is still
				// entering (PreEnter) until the pop is committed and has finished; a gesture let go disposes it before that.
				navSettled = {
					visibleEntries.size <= 1 && transition.currentState == EnterExitState.Visible && transition.targetState == EnterExitState.Visible
				},
			)
		}
		phonePage(
			StakRoutes.STOCK_DETAIL,
			// Authored (1:1785 Motion): Learn more -> Stock Detail Unsaved
			// folded is INSTANT; the unauthored back mirrors it. The save-
			// success CTAs style their pop through shellPop (A2).
			// M1 (owner, 2026-11-21: "Many detail pages also appear with a hard cut; they'd get a short slide instead";
			// finish brief 5): the page pushes in from the right and Back takes it to the right (the NavHost's defaults),
			// a page pushed over it moves it to -30%; the styled pops keep their style (popExitFor). The same holds for
			// every page that was Instant here: My STAK's stock and collection, the portfolio, the pick, the leaderboard,
			// the story and the live story.
			popEnterTransition = { popEnterFor(shellPop.value, reduceMotion.value, byFinger()) },
			popExitTransition = { popExitFor(shellPop.value, reduceMotion.value, byFinger()) },
		) { entry ->
			StockDetailWarmup { StockDetailScreen(
				// F-A1 with R1 (2026-12-12): the back circle, and every control below that pops to the shell, through popFrom.
				onBack = { popBack(entry) },
				// A-H4 (lead ruling U5, finish brief 5h, 2026-12-15; the mirror of ios G1): the save sheet's View in My STAK and
				// Keep exploring save once more before they leave through popFrom below, so each asks mayPop first - a tap
				// popFrom would refuse saves nothing and leaves the sheet as it is. The scrim, the drag and system Back, which
				// pop nothing, do not ask.
				mayPop = { mayPop(entry) },
				symbol = entry.arguments?.getString("symbol") ?: "AAPL",
				// B5 (1:2382 Motion): Practice buy leaves the detail and
				// lands on the Simulate tab, Instant.
				// A tab hop - and tab switches stay Instant (M1; owner, 2026-08-23) - as B9's below and the collection's.
				onPracticeBuy = { popFrom(entry) { popToShell(PopStyle.INSTANT, MainTab.Simulate) } },
				// B7/B8 (92:969 Motion): View in My STAK forward-pushes to
				// the My STAK tab; Keep exploring dissolves back to the deck.
				onViewInMyStak = { popFrom(entry) { popToShell(PopStyle.FORWARD_PUSH, MainTab.MySTAK) } },
				onKeepExploring = { popFrom(entry) { popToShell(PopStyle.DISSOLVE, MainTab.Discover) } },
				// B9 (1:2579): the open state's tab bar - each tab pops Instant.
				onTab = { tab -> popFrom(entry) { popToShell(PopStyle.INSTANT, tab) } },
				// Owner (2026-11-15): a News signal tile that is a story opens it, pushed over the page
				// (the article page's own Instant entry); Back returns to the stock.
				// M1 (owner, 2026-11-21): the article's entry is the push from the right now, not Instant.
				onOpenArticle = { id -> navController.navigate(StakRoutes.newsDetail(id)) { launchSingleTop = true } },
			) }
		}
		phonePage(
			StakRoutes.COLLECTION,
			// Authored (1:3155/1:3333 Motion): every My STAK hop is Instant.
			// M1 (owner, 2026-11-21): the push and Back of the stock page above.
			popEnterTransition = { popEnterFor(shellPop.value, reduceMotion.value, byFinger()) },
			popExitTransition = { popExitFor(shellPop.value, reduceMotion.value, byFinger()) },
		) { entry ->
			CollectionScreen(
				// Codex parity audit (2026-09-04): the chip's id rides the
				// route so the page serves THAT collection (aitech = frame).
				collectionId = entry.arguments?.getString("id") ?: "aitech",
				// F-A1 with R1.
				onBack = { popBack(entry) },
				// Single-top, as the shell's pushes (review, 2026-11-22): a second tap on a tile during the 300 ms push stacks
				// no second stock page.
				onOpenStock = { symbol -> navController.navigate(StakRoutes.myStakStock(symbol)) { launchSingleTop = true } },
				// Codex audit (2026-09-04): adding stocks = the Discover deck,
				// the app's only add path - the dashed tile hops there, Instant.
				// F-A1 with R1: a tile that pops, through popFrom.
				onAddStock = { popFrom(entry) { popToShell(PopStyle.INSTANT, MainTab.Discover) } },
			)
		}
		phonePage(
			StakRoutes.MYSTAK_STOCK,
			// Authored (1:3375/16:1012 Motion): stock card in and Back out
			// are Instant; the buy-success CTAs style the pop via shellPop.
			// M1 (owner, 2026-11-21): the push and Back of the stock page above.
			popEnterTransition = { popEnterFor(shellPop.value, reduceMotion.value, byFinger()) },
			popExitTransition = { popExitFor(shellPop.value, reduceMotion.value, byFinger()) },
		) { entry ->
			StockDetailWarmup { StockDetailScreen(
				// F-A1 with R1 (2026-12-12): the back circle and Unsave (which unsaves, then goes back) pop through popFrom;
				// Unsave asks mayPop itself before it unsaves anything.
				onBack = { popBack(entry) },
				mayPop = { mayPop(entry) },
				// Codex parity audit (2026-09-04): the tapped tile's ticker,
				// same as the Discover deck's Learn more (STOCK_DETAIL above).
				symbol = entry.arguments?.getString("symbol") ?: "AAPL",
				fromMyStak = true,
				// B13 (71:949/71:994 Motion): View in My STAK forward-pushes
				// the Overview - the detail (and Collection) pop to the shell.
				onViewInMyStak = { popFrom(entry) { popToShell(PopStyle.FORWARD_PUSH, MainTab.MySTAK) } },
				// Owner (2026-11-15): a News signal tile that is a story opens it (as STOCK_DETAIL above).
				onOpenArticle = { id -> navController.navigate(StakRoutes.newsDetail(id)) { launchSingleTop = true } },
			) }
		}
		phonePage(
			StakRoutes.SIM_PORTFOLIO,
			// Authored: the Simulate home links open the portfolio Instant
			// (1:4037 Motion); the add-success View portfolio arrives on the
			// house forward push (85:895) and the sell success dissolves in
			// (73:855) - both styled through shellPop.
			// M1 (owner, 2026-11-21): the Simulate home links push it in from the right like B20's forward push (both the
			// default), the sell success still dissolves, and a pick's Back that replaces the pick with this page (B17,
			// when the portfolio is not beneath) plays Back: this page returns from -30% as the page beneath does.
			enterTransition = {
				when {
					shellPop.value == PopStyle.DISSOLVE -> fadeIn(tween(300, easing = EaseOut))
					initialState.destination.route == StakRoutes.SIM_PICK -> Push.popEnterBeneath(reduceMotion.value)
					else -> null
				}
			},
			popEnterTransition = { popEnterFor(shellPop.value, reduceMotion.value, byFinger()) },
			popExitTransition = { popExitFor(shellPop.value, reduceMotion.value, byFinger()) },
		) { entry ->
			SimPortfolioScreen(
				// F-A1 with R1.
				onBack = { popBack(entry) },
				// Single-top, as the shell's pushes (review, 2026-11-22): a second tap on a row during the 300 ms push stacks
				// no second pick page.
				onOpenPick = { symbol -> navController.navigate(StakRoutes.simPick(symbol)) { launchSingleTop = true } },
			)
		}
		phonePage(
			StakRoutes.SIM_PICK,
			// Authored (1:3973/1:4010 Motion): pick rows open this Instant;
			// B19's View portfolio may replace it with a 300 dissolve.
			// M1 (owner, 2026-11-21): the rows push it in from the right (the default); B17's replace takes it away to the
			// right as Back does, under the portfolio returning from -30% (SIM_PORTFOLIO's enter).
			exitTransition = {
				when {
					shellPop.value == PopStyle.DISSOLVE -> fadeOut(tween(300, easing = EaseOut))
					targetState.destination.route == StakRoutes.SIM_PORTFOLIO -> Push.popExit(reduceMotion.value, byFinger())
					else -> null
				}
			},
			popEnterTransition = { popEnterFor(shellPop.value, reduceMotion.value, byFinger()) },
			popExitTransition = { popExitFor(shellPop.value, reduceMotion.value, byFinger()) },
		) { entry ->
			// B19's View portfolio edge (onViewPortfolio below): one body for its two ways in (T5, lead, finish brief 5f,
			// 2026-12-15) - the receipt's taps through popFrom, its gesture closes through popped.
			val viewPortfolio: () -> Unit = {
				shellPop.value = PopStyle.DISSOLVE
				if (navController.previousBackStackEntry?.destination?.route == StakRoutes.SIM_PORTFOLIO) {
					navController.popBackStack()
				} else {
					navController.navigate(StakRoutes.SIM_PORTFOLIO) {
						popUpTo(StakRoutes.SIM_PICK) { inclusive = true }
					}
				}
			}
			PickDetailScreen(
				// Codex parity audit (2026-09-04): the tapped pick's ticker,
				// same as the Discover deck's Learn more (STOCK_DETAIL above).
				symbol = entry.arguments?.getString("symbol") ?: "NVDA",
				// B17 (1:4631 Motion): both Back buttons land on the
				// Portfolio, Instant - even from Simulate home. If the
				// Portfolio is not below, replace the pick with it so its
				// own Back still returns to Simulate home.
				// M1 (owner, 2026-11-21): the detail pages' Back is the platform Back now, not a cut - this one too, both ways.
				// F-A1 with R1 (lead, finish brief 5f, 2026-12-12; step 5e's A5 c neighbour): the pop or the replace, through
				// popFrom - only while this pick is the top entry, so a second tap within the circle's first moments pushes no
				// second Portfolio (popUpTo found no pick to take, and the navigate is not single-top); and the Portfolio it
				// brings rests until the pick has played out, so that tap is not the Portfolio's own Back either.
				onBack = {
					popFrom(entry) {
						shellPop.value = PopStyle.HOUSE_BACK
						if (navController.previousBackStackEntry?.destination?.route == StakRoutes.SIM_PORTFOLIO) {
							navController.popBackStack()
						} else {
							navController.navigate(StakRoutes.SIM_PORTFOLIO) {
								popUpTo(StakRoutes.SIM_PICK) { inclusive = true }
							}
						}
					}
				},
				// B19 (73:855 Motion): Back to Simulate forward-pushes home.
				// F-A1 with R1: the sell receipt's Back, through popFrom.
				onBackToSimulate = { popFrom(entry) { popToShell(PopStyle.FORWARD_PUSH, MainTab.Simulate) } },
				// B19: View portfolio dissolves to the Portfolio - popping
				// when it is below on the stack, replacing otherwise.
				// A5 c (lead ruling, finish brief 5e, 2026-11-22): only while the pick page is still the page on top, as Edit
				// profile's Save pops only then. The pick fades where it stands for the 300 ms of the dissolve, its receipt
				// still under the finger: a second tap on View portfolio (or on the receipt's scrim, a Back or a drag down,
				// which run the same edge) would find the Portfolio on top with no pick to pop, and push a second Portfolio
				// over it (the review's note, read in source).
				// F-A1 with R1 (2026-12-12): the same test by entry id now, through popFrom, and the Portfolio rests while the
				// pick plays out - for the receipt's taps, View portfolio and the scrim: a tap refused there closes nothing, so
				// the sheet stays usable.
				// T5 (lead, finish brief 5f, 2026-12-15; review:android-5f's 5F-R2, read in source): the receipt's gesture closes -
				// its system Back or predictive back, a drag or flick down - ran this edge through popFrom as well and waited for
				// a rest (a link pushed a page over the pick while its receipt was up, that page's Back circle was tapped, and
				// the gesture came within the 300 ms that pop plays). But a gesture starts the sheet's slide before it asks, so
				// the refused one left the sheet gone yet still hosted: its page took no touch and no Back. They take the entry
				// test alone now (popped), as the photo pages' system Back does (R1: gestures keep their own rules).
				onViewPortfolio = { popFrom(entry, viewPortfolio) },
				onReceiptGestureClose = { popped(entry, viewPortfolio) },
			)
		}
		phonePage(
			StakRoutes.LEADERBOARD,
			// Authored (1:4112/1:4124 Motion): open and Back are Instant.
			// M1 (owner, 2026-11-21): the push and Back of the stock page above.
			popEnterTransition = { popEnterFor(shellPop.value, reduceMotion.value, byFinger()) },
			popExitTransition = { popExitFor(shellPop.value, reduceMotion.value, byFinger()) },
		) { entry ->
			// F-A1 with R1.
			LeaderboardScreen(onBack = { popBack(entry) })
		}
		phonePage(
			StakRoutes.PROFILE,
			// B21 (171:995 Motion): Log out leaves with the house BACK push
			// - the hub slides out left while Sign in arrives from the right.
			// M1 (owner, 2026-11-21): Back's own direction - the hub leaves to the right over Sign in returning from -30%.
			exitTransition = {
				if (targetState.destination.route == StakRoutes.SIGN_IN) {
					Push.popExit(reduceMotion.value, byFinger())
				} else {
					null
				}
			},
		) { entry ->
			// The account's notifications leave with it (owner, 2026-11-15, round 2): Log out and Delete account
			// clear the shade, stop the morning reminder and drop a waiting link (SystemNotifier.signedOut).
			val context = androidx.compose.ui.platform.LocalContext.current
			ProfileScreen(
				// launchSingleTop: two fingers on the block must not stack two edit pages (review 2026-09-07).
				onEditProfile = { navController.navigate(StakRoutes.EDIT_PROFILE) { launchSingleTop = true } },
				// F-A1 with R1.
				onBack = { popBack(entry) },
				// 08 · Profile (1:5665): YOUR STAK rows open the Taste & risk page, the paper portfolio and the leaderboard.
				onOpenTasteRisk = { navController.navigate(StakRoutes.TASTE_RISK) { launchSingleTop = true } },
				onOpenPortfolio = { navController.navigate(StakRoutes.SIM_PORTFOLIO) { launchSingleTop = true } },
				onOpenLeaderboard = { navController.navigate(StakRoutes.LEADERBOARD) { launchSingleTop = true } },
				// ACCOUNT rows: Notifications -> its settings page, Contact support -> Help & support (product audit, 2026-09-05).
				// F-A2 (lead, finish brief 5f; step 5e's A5 b limit): single-top, as the YOUR STAK rows above - a second tap during
				// the 300 ms push stacks no second settings page (a second row's tap shows that row's page in the one pushed).
				onOpenSetting = { kind -> navController.navigate(StakRoutes.settings(kind)) { launchSingleTop = true } },
				// Delete account (1:5710): the session is gone, the stack clears to Create account (restored by lead ruling
				// C5, 2026-11-21; P13 had 01 Welcome here), with the dissolve.
				// The persona and a local account end here; a live account's Delete ends in StakRoot's AuthSession.ended
				// effect above, with the same wipe and the same edge (decision O9; lead ruling L3, 2026-11-16).
				onAccountDeleted = { com.stak.demo.ui.SystemNotifier.signedOut(context); navController.navigate(StakRoutes.createAccount(via = "dissolve")) { popUpTo(0) { inclusive = true } } },
				// J1 (= W13; owner, 2026-12-16: "Fix first, then commit" - "Fix the log-out bug in both apps, rebuild and re-check
				// it on my emulator, then commit everything together."; lead, finish brief 5j): walk 7c (G/w3; 5h debug, no PIN)
				// saw two taps 222 ms apart at the TOP edge of Edit profile's Save changes sign the account out - the first saved
				// and popped to this hub, the second landed on Log out, whose box reaches 4 px into Save's, and Log out acts on one
				// tap. Log out is no pop, so R1's rest did not hold it. The rule: on the page a pop has just uncovered, a control
				// that acts at once - it does its work in place instead of pushing a page - waits for the same rest as Back
				// (mayPop: this page is the top entry and not resting after the pop that uncovered it). A deliberate tap after the
				// pop has played out logs out as before, and a hub reached by a push answers at once. It leaves no rest of its own:
				// a refused tap changes nothing, and an accepted one clears the stack to Sign in.
				// K1 (finish brief 5k; review-fix:android-5k): "at once" now means once the push has played out, and Log out is also
				// refused while a back swipe on the hub, or its return after the swipe is let go short, plays (mayPop) - F-X1.
				onLogOut = {
					if (mayPop(entry)) {
						com.stak.demo.ui.Session.signOut()
						com.stak.demo.ui.SystemNotifier.signedOut(context)
						// B21: the session ends and the whole stack clears.
						navController.navigate(StakRoutes.SIGN_IN) {
							popUpTo(0) { inclusive = true }
						}
					}
				},
				// J1: the hub's other controls that act at once - Delete account's line and its Delete my account, Terms of service,
				// Privacy policy - ask the same rest (ProfileScreen's mayAct names them); its rows and Edit link push and do not ask.
				mayAct = { mayPop(entry) },
			)
		}
		phonePage(StakRoutes.EDIT_PROFILE) { entry ->
			// 09 Profile setup (1:793) doubles as the hub's edit page - its own copy
			// promises "You can change this anytime in Profile." (user, 2026-09-07:
			// a photo of their choice, and editable after sign-up). House push in,
			// house back out; Save pops back to the hub, which re-reads the profile.
			// Pops only while this page is still on top: a second tap on Save during
			// the 300 ms pop must not take the hub with it (review 2026-09-07).
			// F-A1 with R1 (lead, finish brief 5f, 2026-12-12): on top by entry id now, and the hub it uncovers rests until this
			// page has played out (popped). The page's back circle and Save ask mayPop themselves first, so a tap they ignore
			// discards and saves nothing; its system Back, which takes the same way out, keeps the system's rules.
			val popEdit: () -> Unit = { popped(entry) { navController.popBackStack() } }
			// Profile · Edit (1:5782) replaced the reused 09 frame on 2026-10-07; Reset password -> Check your email with the account's address.
			com.stak.demo.ui.profile.EditProfileScreen(
				onBack = popEdit,
				onSaved = popEdit,
				mayPop = { mayPop(entry) },
				// F-A3 (lead, finish brief 5f; step 5e's review): a picked photo is copied in this root's scope, so the page leaving
				// the composition under the lock gate - or under Check your email - no longer cancels the copy (EditProfileScreen).
				copyScope = priceChecks,
				onResetPassword = {
					// Shared league (2026-11-16; design 10.3): a live account's reset is Firebase's email to its own address,
					// so Check your email's "We sent a reset link" is true. The persona and local accounts stay offline.
					// Sent only while Edit profile is still on top, as the iOS twin sends it: a second tap during the
					// 300 ms push opens no second page (launchSingleTop) and must send no second email either.
					// Finish brief 2, A7 (lead ruling, 2026-11-16): a live account's reset goes to its SIGN-IN address
					// (AuthSession.email), and Check your email names that address. It used to take the profile's EMAIL
					// field, which the user can retype on this phone alone: the page then said a link was sent where
					// none arrives, or a stranger's account got it. The persona and a local account are as they were:
					// nothing is sent, and the field's address is shown.
					val live = com.stak.demo.ui.live.League.isLive
					val address = com.stak.demo.ui.live.LiveAuthRules.resetAddress(live, com.stak.demo.ui.live.AuthSession.email, com.stak.demo.ui.UserProfile.emailText)
					if (live && address.isNotEmpty() && navController.currentBackStackEntry?.destination?.route == StakRoutes.EDIT_PROFILE) {
						priceChecks.launch { com.stak.demo.ui.live.LiveAuth.sendPasswordReset(address) }
					}
					navController.navigate(StakRoutes.checkEmail(address)) { launchSingleTop = true }
				},
			)
		}
		phonePage(StakRoutes.NOTIFICATIONS) { entry ->
			com.stak.demo.ui.inbox.NotificationsScreen(
				// F-A1 with R1 (2026-12-12): the back circle and the tab rows, which pop to the shell, through popFrom.
				onBack = { popBack(entry) },
				// User (2026-10-07): a row opens where its information comes from - the stock, the
				// paper pick, or the tab (the News brief, the Simulate recap, the Discover deck). A page
				// pushes over the inbox so Back returns here; a tab leaves the inbox with the forward push.
				// The rows' pushes are single-top, as the shell's (review, 2026-11-22): a second tap on a row during the 300 ms
				// push stacks no second page. The tab rows play the forward push by a pop: the inbox is cut back as the shell
				// comes in over it (the NavHost's default pop exit follows the style; Push.exitBeneath).
				onOpen = { item ->
					when (val t = item.target) {
						is com.stak.demo.ui.StakNotifications.Target.Stock ->
							navController.navigate(if (t.symbol in com.stak.demo.ui.MyStakHoldings.tickers) StakRoutes.myStakStock(t.symbol) else StakRoutes.stockDetail(t.symbol)) { launchSingleTop = true }
						// Owner (2026-11-15): "Tap to see why" opens the story behind the move, pushed over the
						// inbox so Back returns here (the article page keeps its own Instant entry, 1:1228). An id
						// the feed does not serve would open the pager's first story, Apple: it keeps the stock route.
						// M1 (owner, 2026-11-21): the article's entry is the push from the right now, not Instant.
						is com.stak.demo.ui.StakNotifications.Target.Story ->
							if (com.stak.demo.ui.news.NewsArticleFeed.hasStory(t.articleId)) {
								navController.navigate(StakRoutes.newsDetail(t.articleId)) { launchSingleTop = true }
							} else if (com.stak.demo.ui.live.LiveStories.has(t.articleId)) {
								// A real price move's row (round 2, Stage 4) opens its live story the same way.
								navController.navigate(StakRoutes.newsLive(t.articleId)) { launchSingleTop = true }
							} else {
								navController.navigate(if (t.symbol in com.stak.demo.ui.MyStakHoldings.tickers) StakRoutes.myStakStock(t.symbol) else StakRoutes.stockDetail(t.symbol)) { launchSingleTop = true }
							}
						is com.stak.demo.ui.StakNotifications.Target.Pick ->
							navController.navigate(if (com.stak.demo.ui.simulate.PaperPortfolio.pickSpec(t.symbol) != null) StakRoutes.simPick(t.symbol) else StakRoutes.SIM_PORTFOLIO) { launchSingleTop = true }
						com.stak.demo.ui.StakNotifications.Target.News -> popFrom(entry) { popToShell(PopStyle.FORWARD_PUSH, MainTab.News) }
						com.stak.demo.ui.StakNotifications.Target.Simulate -> popFrom(entry) { popToShell(PopStyle.FORWARD_PUSH, MainTab.Simulate) }
						com.stak.demo.ui.StakNotifications.Target.Discover -> popFrom(entry) { popToShell(PopStyle.FORWARD_PUSH, MainTab.Discover) }
					}
				},
			)
		}
		phonePage(StakRoutes.TASTE_RISK) { entry ->
			com.stak.demo.ui.profile.TasteRiskScreen(
				// F-A1 with R1.
				onBack = { popBack(entry) },
				// The quiz steps are the onboarding frames; QuizRetake brings 07's Lets go back here.
				// P2 (owner pick, 2026-11-16): a retake's first step bar shows its value without filling.
				onRetakeQuiz = { com.stak.demo.ui.QuizRetake.active = true; com.stak.demo.ui.onboarding.OnboardingProgress.shown = null; navController.navigate(StakRoutes.BRAND_PICKS) { launchSingleTop = true } },
				onChangeRisk = { com.stak.demo.ui.QuizRetake.active = true; com.stak.demo.ui.onboarding.OnboardingProgress.shown = null; navController.navigate(StakRoutes.RISK) { launchSingleTop = true } },
				onChangeGoal = { com.stak.demo.ui.QuizRetake.active = true; com.stak.demo.ui.onboarding.OnboardingProgress.shown = null; navController.navigate(StakRoutes.GOAL) { launchSingleTop = true } },
				// P9 (owner pick, 2026-11-16): the Daily goal row's "Change" opens Your plan alone, in change mode.
				onChangeDailyGoal = { com.stak.demo.ui.QuizRetake.active = true; com.stak.demo.ui.onboarding.OnboardingProgress.shown = null; navController.navigate(StakRoutes.PLAN) { launchSingleTop = true } },
			)
		}
		phonePage(StakRoutes.SETTINGS) { entry ->
			com.stak.demo.ui.profile.SettingsScreen(
				kind = entry.arguments?.getString("kind") ?: com.stak.demo.ui.profile.SettingsKind.HELP,
				// F-A1 with R1 (2026-12-12): two quick Backs on Settings over Profile land on Profile - the second tap is the
				// hub's own circle, which rests until Settings has played out (lead ruling R3's check).
				onBack = { popBack(entry) },
			)
		}
		phonePage(
			StakRoutes.NEWS_DETAIL,
			// Authored (1:1228 Motion): Story tile -> News detail unsaved is
			// INSTANT; the article's Back -> listing is also Instant (1:1495).
			// The ONE animated exit: View in My STAK pops with the house
			// forward push 300 EaseOut (101:1005 Motion) - via shellPop, so
			// MAIN also enters from the LEFT (the push's other half).
			// M1 (owner, 2026-11-21): the story pushes in from the right and Back takes it to the right; View in My STAK's
			// forward push brings My STAK in from the right over it.
			popEnterTransition = { popEnterFor(shellPop.value, reduceMotion.value, byFinger()) },
			popExitTransition = { popExitFor(shellPop.value, reduceMotion.value, byFinger()) },
		) { backStackEntry ->
			NewsDetailScreen(
				articleId = backStackEntry.arguments?.getString("articleId") ?: com.stak.demo.ui.news.NewsArticleFeed.APPLE,
				// F-A1 with R1 (2026-12-12): by entry id, so READ NEXT's equal story pages are told apart - a second tap lands on
				// the uncovered story's own circle, which rests until the first has played out.
				onBack = { popBack(backStackEntry) },
				// Pops the whole article chain to the shell - after READ
				// NEXT hops the stack can hold several articles, and a
				// single pop would strand the user on the previous story
				// (audit 2026-08-25).
				// F-A1 with R1: through popFrom.
				onViewInMyStak = { popFrom(backStackEntry) { popToShell(PopStyle.FORWARD_PUSH, MainTab.MySTAK) } },
				// A-H4 (lead ruling U5, finish brief 5h, 2026-12-15; the mirror of ios G1): the save sheet's View in My STAK
				// saves once more before it leaves through popFrom above, so it asks mayPop first - a tap popFrom would
				// refuse saves nothing. The sheet's Back, its drag and system Back, which pop nothing, do not ask.
				mayPop = { mayPop(backStackEntry) },
				// READ NEXT rows push the next story's article (user, 2026-08-25).
				onOpenArticle = { id -> navController.navigate(StakRoutes.newsDetail(id)) },
				// Z7 (lead ruling, finish brief 5d, 2026-11-22; R11 before it): the story's player is built when this page's
				// own enter - M1's push, or the Back that reveals it - has settled, not during it: the page's transition
				// has reached Visible and is not leaving again (a page left mid-push reads Visible for a moment on its way
				// out). An earlier Play tap builds it at once (rememberHeroPlayer).
				pushSettled = { transition.currentState == EnterExitState.Visible && transition.targetState == EnterExitState.Visible },
			)
		}
		phonePage(
			StakRoutes.NEWS_LIVE,
			// The live story behind a real price move (owner, 2026-11-15, round 2, Stage 4): no frame or wiring
			// of its own, so it keeps the article page's authored edges - Instant in (1:1228) and Instant back
			// (1:1495) - over the inbox or wherever a notification tap finds the user.
			// M1 (owner, 2026-11-21): the article page's edges are the push and Back now, so this page's are too.
			popEnterTransition = { popEnterFor(shellPop.value, reduceMotion.value, byFinger()) },
			popExitTransition = { popExitFor(shellPop.value, reduceMotion.value, byFinger()) },
		) { entry ->
			com.stak.demo.ui.news.LiveStoryScreen(
				storyId = entry.arguments?.getString("id").orEmpty(),
				// F-A1 with R1.
				onBack = { popBack(entry) },
			)
		}
	}
	}
	// Undo after Unsave (owner pick, 2026-11-15: mock-up idea 5): the pill is drawn over the NavHost, not in
	// MainShell, because on Android MainShell is one destination that every pushed page covers - here it shows
	// on the page the Unsave lands on, as pictured: the collection, a tab, the inbox or the stock page itself.
	// Hidden while the account lock is up, so Undo never acts from behind the gate.
	com.stak.demo.ui.SaveUndoPill(visible = backEntry?.destination?.route != StakRoutes.LOCK)
	// K1 (owner, 2026-12-16: "Taps wait until any slide has finished, including a cancelled back swipe"; finish brief 5k):
	// over everything above - every page and the Undo pill drawn on them - while a slide plays, so a tap then does nothing.
	SlideTouchGuard(pagesShown)
}

/**
 * A2 · How the top pushed page leaves back over the shell (and how the
 * page underneath re-enters). One-shot: an edge sets it, the transition
 * reads it, and StakRoot resets it once the NavHost settles.
 */
internal enum class PopStyle { HOUSE_BACK, FORWARD_PUSH, DISSOLVE, INSTANT }

/**
 * F-A1 with ruling R1 (lead, finish brief 5f, 2026-12-12: "a double tap on Back goes back ONE page, as a native
 * navigation bar does"; review:ios-5f's finding) - when an on-screen control that pops may act, as pure rules on entry
 * ids. StakRoot's popFrom asks them on the NavController's own word; BackRestTest holds them.
 * The entry test: only the top entry's controls act, by id - never the RESUMED test, so a page answers Back during its
 * own 300 ms arrival, and READ NEXT's equal story pages are told apart.
 * The rest: popBackStack makes the page beneath the current entry at once, and that page draws its own Back circle in
 * the same corner, so the second tap of a double tap was the uncovered page's own Back - its entry test passed and a
 * second page went. Now the page a control's pop leaves on top ([Rest.resting]) ignores its own controls that pop while
 * the page that pop took away ([Rest.leaving]) is still among the NavHost's visible entries. navigation-compose 2.8.9
 * keeps a leaving page there until its transition has played out (NavHost's onTransitionComplete when the transition
 * settles on the current entry; NavController.populateVisibleEntries), so the rest is the transition itself, never a
 * timer. It cannot stick: a page taken away has left the back stack, the NavHost completes every entry it lists when
 * it settles - after an interrupted pop, a committed predictive back, a link, a sign-out or the lock gate alike - and
 * such a page is never listed again; a refused pop leaves no rest, a page pushed meanwhile has its own id and answers
 * at once, and a new composition (a recreated activity, a restored process) starts with none.
 * T4 (lead, finish brief 5f, 2026-12-15; review:android-5f's 5F-R1, read in the navigation 2.8.9 sources): a predictive
 * back let go before its commit is the one settle that leaves a page listed - the page beneath the top, which the
 * NavHost prepared when the gesture began and never completes, stays among the visible entries until a later navigation
 * settles. A rest whose leaving page was still on the back stack then woke again and held its page's controls until
 * some later navigation settled: Sign in alone on the stack, its "Create account" link pushed Create account over it,
 * and after a back swipe let go there Create account's circle was dead meanwhile. So only a page taken away leaves a
 * rest: a control that pushed a page over its own (Create account's Back opening 01 Welcome; that link with no Create
 * account beneath) took nothing away, its page is still just beneath the new top, and it leaves none ([after]'s
 * beneath) - a push ends the wait (R1).
 * K1 (owner, 2026-12-16: "Fix the freeze next (Recommended)" - "Taps wait until any slide has finished, including a
 * cancelled back swipe, in both apps."; lead, finish brief 5k): "a page answers Back during its own 300 ms arrival" above
 * no longer holds, and "a push ends the wait" ends it once the push has played out - no control answers while the
 * NavHost shows more than one page ([slidePlays]). The entry test stays by id, the rest as it was.
 */
internal object BackRest {
	/** [resting] - the page a control's pop left on top - rests while [leaving], the control's own page, plays out. */
	data class Rest(val resting: String, val leaving: String)

	/**
	 * K1 (finish brief 5k): does a slide play - does the NavHost show more than one page ([shown], StakRoot's pagesShown)?
	 * A push, a pop, a back gesture's preview, its release or its return after a swipe let go short, the account lock's
	 * 350 ms hold, the splash's own fade. Then no page takes a touch (SlideTouchGuard), no control that pops or acts at
	 * once answers ([answers]), and a navigation the app makes on its own that can leave one entry waits (StakRoot's
	 * whenOnePageShows).
	 */
	fun slidePlays(shown: Int): Boolean = shown > 1

	/**
	 * May a control on [page] that pops act now? Only while [page] is the top entry ([top]) and is not resting after the
	 * pop that uncovered it ([rest], while its leaving page is still one of the NavHost's [visible] entries).
	 * K1 (finish brief 5k): and only while no slide plays ([shown], [slidePlays]). Every control that pops or acts at once
	 * asks this, so it waits even for a touch that was already down when the slide began, which the touch layer leaves to
	 * its page (a pointer keeps the target it found at its DOWN).
	 */
	fun answers(page: String, top: String?, rest: Rest?, visible: Collection<String>, shown: Int): Boolean =
		!slidePlays(shown) && page == top && !(rest != null && rest.resting == page && rest.leaving in visible)

	/**
	 * The rest a control on [page] leaves once it has acted: the page now on top ([top]) rests while [page] plays out -
	 * none when nothing moved (a pop that was refused), and none when [page] is the entry just beneath the new top
	 * ([beneath]): a push covered it and nothing took it away (T4). Every push here adds one entry, so a page a control's
	 * push covered is always the one just beneath.
	 */
	fun after(page: String, top: String?, beneath: String?): Rest? =
		if (top == null || top == page || beneath == page) null else Rest(resting = top, leaving = page)
}

// A3 · Routes whose authored entry edge is Instant - pushing or popping
// them must not move the shell (MAIN exit/popEnter = None). PROFILE is
// deliberately absent: it keeps the house push both ways (171:995).
// M1 (owner, 2026-11-21; finish brief 5): gone - those pages push and go back like every page, so the shell moves
// under them as under any push, and the set had nothing left to decide.

/**
 * The pushed page's exit for a pop of the given style. J3 (finish brief 5j): [finger] - this pop is a back gesture's
 * preview (StakRoot's byFinger, Push.followsFinger) - moves the house Back with the gesture (Push.popExit); the other
 * styles are unchanged.
 */
private fun popExitFor(style: PopStyle, reduce: Boolean, finger: Boolean): ExitTransition = when (style) {
	// The house forward push: the page leaves to the RIGHT.
	// M1 (owner, 2026-11-21): the forward push from the right - this page is the one beneath, moving to -30% while the
	// shell comes in over it (drawn beneath it by the NavHost, so the page is cut back as the shell arrives).
	PopStyle.FORWARD_PUSH -> Push.exitBeneath(reduce)
	PopStyle.DISSOLVE -> fadeOut(tween(300, easing = EaseOut))
	PopStyle.INSTANT -> ExitTransition.None
	// M1: Back - out to the right, from every page (the Instant pages' cut is gone).
	// J3: with the finger while a back gesture drives it.
	PopStyle.HOUSE_BACK -> Push.popExit(reduce, finger)
}

/**
 * The revealed page's enter for a pop of the given style. J3 (finish brief 5j): [finger] as in [popExitFor] - the house
 * Back's page beneath comes back in step with the gesture (Push.popEnter); the other styles are unchanged.
 */
private fun AnimatedContentTransitionScope<NavBackStackEntry>.popEnterFor(style: PopStyle, reduce: Boolean, finger: Boolean): EnterTransition = when {
	// An unlock pops the gate off the page it covered: the page is there at once under the gate's fade-out (M1: the lock
	// gate stays a dissolve; the NavHost's default popEnter).
	initialState.destination.route == StakRoutes.LOCK -> EnterTransition.None
	else -> when (style) {
		// The house forward push's other half: in from the LEFT.
		// M1 (owner, 2026-11-21): from the RIGHT, over the page that pops (popExitFor's FORWARD_PUSH).
		PopStyle.FORWARD_PUSH -> Push.enter(reduce)
		PopStyle.DISSOLVE -> fadeIn(tween(300, easing = EaseOut))
		PopStyle.INSTANT -> EnterTransition.None
		// M1: Back - the page returns from -30%.
		// J3: in step with the finger while a back gesture drives it.
		PopStyle.HOUSE_BACK -> Push.popEnter(reduce, finger)
	}
}

/**
 * M1 · The push (owner, 2026-11-21: "when i was using claude app on my phone i love how everything is smooth and easy
 * navigation thats what i want on stak mobile. everything motion, animation was on point", then "All of them" to the
 * lead's option 13: "Pages come in from the right, the direction phones normally use. Today they come in from the left,
 * which follows your Figma prototype. Many detail pages also appear with a hard cut; they'd get a short slide
 * instead."; the values are the lead's M1, finish brief 5). Forward: the new page slides in from the right edge (x 100%
 * -> 0) while the page beneath moves left to -30% - a parallax, no dim, no scale. Back: the reverse, the top page out to
 * x 100% and the page beneath back from -30%. 300 ms, CubicBezierEasing(0.2, 0, 0, 1) for both pages. Under Reduce
 * Motion (Android's "Remove animations", the animator scale 0) a push is a 200 ms crossfade instead (I-09), which
 * Compose then plays at that scale - at once. With predictive back on (M2) the NavHost seeks the Back pair with the
 * gesture's progress. Mirrors ios NavStyle and FlowAnim (MainTabsView.swift, RootFlowView.swift).
 * J3 (= W10; owner, 2026-12-16: "Follow exactly (Recommended)" - "The page moves exactly with your finger, which matches
 * your 'back follows the finger' pick. Pages you leave with the Back button keep their current smooth slide."; lead,
 * finish brief 5j): the pair a back GESTURE seeks is the Back pair's linear twin ([fingerSpec]), so while the gesture is
 * in progress both pages move linearly with its progress - the leaving page progress x its width, the page beneath from
 * -30% to 0 in step - where this curve ran ahead of the finger (walk 7 part B: finger 40% across, page 71% out). A pop
 * already made keeps this curve, 300 ms, exactly as before ([followsFinger] decides; [popSpec] picks).
 */
internal object Push {
	const val MILLIS = 300
	/** Reduce Motion's crossfade (M1; I-09). */
	const val REDUCED_MILLIS = 200
	/** The page beneath rests at -30% of its width while the page over it fills the screen (M1). */
	const val BENEATH = 0.3f
	/** Both pages, both ways (M1). */
	val Easing = CubicBezierEasing(0.2f, 0f, 0f, 1f)

	/** The page beneath's offset in px at the end of a push: -30% of [width], rounded as the slide's IntOffset is. */
	fun beneathOffset(width: Int): Int = -(width * BENEATH).roundToInt()

	/** The one curve every slide and box of a push runs on (internal for the JVM test of the styled edges' seam). */
	internal fun <T> spec() = tween<T>(MILLIS, easing = Easing)

	/**
	 * J3: the linear twin of [spec] - the same 300 ms, no easing. While a back gesture seeks a pop, navigation-compose 2.8.9
	 * and Compose 1.7.2 map its progress to the transition's play time (progress x 300 ms; SeekableTransitionState's
	 * seekToFraction), so on this curve each page's offset is the progress itself.
	 */
	internal fun <T> fingerSpec() = tween<T>(MILLIS, easing = LinearEasing)

	/**
	 * J3: is the pop a transition plays a back gesture's preview? Read in the navigation-compose 2.8.9 sources (NavHost.kt):
	 * a gesture's pop is built BEFORE the NavController pops - the NavHost seeks the transition with the gesture's progress
	 * while the leaving page is still the current entry (514-539, 618-622) and pops only at the commit (530-533) - and a pop
	 * already made is built AFTER, once the page beneath is current (624-629). So the NavController's current entry ([top])
	 * still being the leaving page ([leaving]: the transition's initial state) means a gesture, and only a gesture: an
	 * on-screen Back circle or button, every control that pops, the 3-button navigation's Back key and a keyboard's Back key
	 * all pop first (a key's Back sends no progress: ViewRootImpl, API 35, 7286-7328). The release and a cancel cannot jump:
	 * the transform is built once, at the gesture's first seek, and Compose 1.7.2's AnimatedContent keeps each page's enter
	 * and exit while the target stands (AnimatedContent.kt 754-768) - the commit's animateTo carries the fraction on linearly
	 * from where the finger left it, and the cancel animates it back to 0 (Transition.kt 617-698; NavHost.kt 624-653) - on
	 * the curve the gesture started with. iOS: nothing to build - finish brief 5j has its builder confirm, by reading, that
	 * the interactive edge swipe's offset is the finger's translation 1:1.
	 */
	fun followsFinger(top: String?, leaving: String): Boolean = top == leaving

	/** J3: the curve a house pop's two pages run on - [fingerSpec] for a back gesture's preview ([followsFinger]), [spec] (M1) for a pop already made. */
	internal fun <T> popSpec(finger: Boolean) = if (finger) fingerSpec<T>() else spec<T>()

	/** Forward, the arriving page: in from the right edge. */
	fun enter(reduce: Boolean): EnterTransition =
		if (reduce) fadeIn(tween(REDUCED_MILLIS)) else slideInHorizontally(spec()) { it }

	/** Forward, the page beneath: left to -30%. */
	fun exit(reduce: Boolean): ExitTransition =
		if (reduce) fadeOut(tween(REDUCED_MILLIS)) else slideOutHorizontally(spec()) { beneathOffset(it) }

	/**
	 * Back, the page beneath: back from -30%. J3: on [popSpec] - in step with the finger while a back gesture drives the pop
	 * ([finger], which every caller has to decide), M1's curve for a pop already made. Reduce Motion's crossfade either way.
	 */
	fun popEnter(reduce: Boolean, finger: Boolean): EnterTransition =
		if (reduce) fadeIn(tween(REDUCED_MILLIS)) else slideInHorizontally(popSpec(finger)) { beneathOffset(it) }

	/** Back, the top page: out to the right edge. J3: on [popSpec], as [popEnter]. */
	fun popExit(reduce: Boolean, finger: Boolean): ExitTransition =
		if (reduce) fadeOut(tween(REDUCED_MILLIS)) else slideOutHorizontally(popSpec(finger)) { it }

	/**
	 * Back played by a navigate - an authored back edge that replaces the page instead of popping it (01 Welcome and
	 * Sign up via=back, Log out's Sign in, B17's portfolio). The NavHost draws a navigated page ON TOP, so this arriving
	 * page - the one Back reveals - is cut to the part the leaving page has uncovered: its box grows from the left edge
	 * to the leaving page's left edge (the same spec and the same rounding, so the two meet on one pixel column every
	 * frame), and the screen shows exactly what [popEnter] beneath [popExit] shows.
	 * J3 (finish brief 5j): a navigate is never a back gesture - it is made before its transition is built - so this edge
	 * keeps M1's curve (finger = false), the curve its box runs on, and its leaving page's Push.popExit gets the same answer.
	 */
	fun popEnterBeneath(reduce: Boolean): EnterTransition =
		if (reduce) fadeIn(tween(REDUCED_MILLIS)) else popEnter(reduce = false, finger = false) + expandHorizontally(spec(), expandFrom = Alignment.Start) { 0 }

	/**
	 * The forward push played by a pop - an authored forward edge that pops to the shell (View in My STAK, Back to
	 * Simulate, the inbox's tab rows). The NavHost draws a popping page ON TOP, so this leaving page is cut to the part
	 * the arriving page has not covered yet: its box shrinks towards the left edge with the arriving page's left edge,
	 * and the screen shows exactly what [enter] over [exit] shows.
	 */
	fun exitBeneath(reduce: Boolean): ExitTransition =
		if (reduce) fadeOut(tween(REDUCED_MILLIS)) else exit(false) + shrinkHorizontally(spec(), shrinkTowards = Alignment.Start) { 0 }

	/**
	 * The page the account lock is pushed over (a re-lock): it stays as it is - fully drawn, still - for the 350 ms of
	 * the gate's fade-in, and goes once the gate covers it (M1: the lock gate stays a dissolve). A fade to full alpha,
	 * which keeps the page composed exactly as long and changes no pixel.
	 * F-A4 (lead, finish brief 5f): kept as it is, while the re-lock's gate itself no longer fades in - it is whole from
	 * its first frame, so the page is held beneath it for the same 350 ms out of sight, then leaves the composition.
	 * T6 (lead, 2026-12-15; review:android-5f's 5F-N1): out of sight in the app's own frames; the system's own picture on
	 * the way back is A1 g (the task snapshot can show the page until STAK's first frame - the owner's open question).
	 * J2 (owner, 2026-12-16: "Hide it (Recommended)"; finish brief 5j): answered - while Account security is on, Android 13
	 * and newer keep no recents screenshot of the page (RecentsPrivacy, MainActivity); below Android 13 it stands as above.
	 */
	val HOLD_UNDER_GATE: ExitTransition = fadeOut(tween(350, easing = EaseOut), targetAlpha = 1f)
}

/**
 * Owner pick C (2026-11-16): every destination but the shell (MAIN) is ONE phone column. On a wide window the frame
 * StakWindow lays out is two columns wide - room for the shell's panes - so a page pushed over it sits in the
 * centre with navy beside it, covering the panes; in a one-column frame (every phone) the column is the frame and
 * nothing changes. The same parameters and defaults as navigation-compose 2.8.9's composable() (its older
 * overloads are hidden). Mirrors ios MainTabsView (the pushed pages' column frame).
 */
private fun NavGraphBuilder.phonePage(
	route: String,
	arguments: List<NamedNavArgument> = emptyList(),
	deepLinks: List<NavDeepLink> = emptyList(),
	enterTransition: (@JvmSuppressWildcards AnimatedContentTransitionScope<NavBackStackEntry>.() -> EnterTransition?)? = null,
	exitTransition: (@JvmSuppressWildcards AnimatedContentTransitionScope<NavBackStackEntry>.() -> ExitTransition?)? = null,
	popEnterTransition: (@JvmSuppressWildcards AnimatedContentTransitionScope<NavBackStackEntry>.() -> EnterTransition?)? = enterTransition,
	popExitTransition: (@JvmSuppressWildcards AnimatedContentTransitionScope<NavBackStackEntry>.() -> ExitTransition?)? = exitTransition,
	// The 00 Splash only: on a large screen its column does not clip, and while it is composed StakWindow's frame does
	// not either (owner, 2026-11-21: "Let it run past"; PhoneColumn). A phone's splash clips as before.
	bleed: Boolean = false,
	content: @Composable AnimatedContentScope.(NavBackStackEntry) -> Unit,
) {
	composable(
		route = route,
		arguments = arguments,
		deepLinks = deepLinks,
		enterTransition = enterTransition,
		exitTransition = exitTransition,
		popEnterTransition = popEnterTransition,
		popExitTransition = popExitTransition,
	) { entry ->
		val scope = this
		// K1 (finish brief 5k): the page counts itself among the pages the NavHost shows while it is composed.
		CountsAsShown(entry)
		PhoneColumn(bleed = bleed) { scope.content(entry) }
	}
}

/**
 * One phone column, 390u wide and as tall as the window, centred in the frame, navy beside it (owner pick C,
 * 2026-11-16). The modifiers change with the window, never the composition's shape, so a page keeps its state
 * when a tablet turns across the wide line. "As tall as the window" is the frame's height: on a large screen the
 * frame ends above a tappable taskbar (StakFit.frameHeight; StakTest size walk, 2026-11-16).
 * On a large screen the 00 Splash's column (`bleed`) never clips: its glass ball runs past the column's edge into the
 * navy beside it, whole, to the window's edge (owner, 2026-11-21: "Let it run past"), and fades with the splash's own
 * 350 ms dissolve - on a two-column frame; on a one-column frame that fade's own layer cuts it at the column's edge
 * (read in source, not yet seen on a device; StakFit.splashSideGround). While the splash is up on a one-column frame
 * narrower than the window, whose frame then does not
 * clip either (StakWindow, LocalSplashBleed), every other page clips itself as the frame did: only the ball runs past.
 * On a phone LocalSplashBleed is null, so the splash's column clips as every column does and the frame keeps its
 * clip: a phone under "shrink" keeps the cut at its column's edge ("phones unchanged"; parity check, 2026-11-21).
 * It is this column, the splash ROUTE's, that sets LocalSplashBleed - not SplashScreen, which the account lock
 * (BiometricGate) also draws as its backdrop: set from there, the gate lifted the frame's clip too, and the shell's
 * slide to and from the lock (it is no phonePage, so it does not clip itself) ran through the navy beside a
 * one-column frame (review, 2026-11-21, traced in source).
 */
@Composable
private fun PhoneColumn(bleed: Boolean = false, content: @Composable () -> Unit) {
	val fit = com.stak.demo.ui.components.LocalStakFit.current
	val splashBleed = com.stak.demo.ui.components.LocalSplashBleed.current
	// Only where StakWindow gives the splash its bleed, a large screen: on a phone it is null and the splash's column
	// clips as every column does (parity check, 2026-11-21).
	val bleeds = bleed && splashBleed != null
	if (bleeds) {
		// "Let it run past" (owner, 2026-11-21): the frame's clip is lifted for as long as the splash's page is composed -
		// set in its first composition's apply, before the frame is first placed, so the first Compose frame already
		// matches PreSplashView's.
		androidx.compose.runtime.DisposableEffect(splashBleed) {
			splashBleed?.value = true
			onDispose { splashBleed?.value = false }
		}
	}
	val clipsForSplash = !bleed && !fit.wide && fit.frameNarrowerThanWindow && splashBleed?.value == true
	Box(modifier = Modifier.fillMaxSize().then(if (fit.wide) Modifier.background(com.stak.demo.ui.theme.StakColors.Bg) else Modifier)) {
		Box(
			modifier = Modifier
				.align(Alignment.TopCenter)
				.then(
					if (fit.wide) Modifier.width(fit.columnWidth).fillMaxHeight().then(if (bleeds) Modifier else Modifier.clipToBounds())
					else Modifier.fillMaxSize().then(if (clipsForSplash) Modifier.clipToBounds() else Modifier),
				),
		) { content() }
	}
}

/** K1 (finish brief 5k): the pages the NavHost shows right now, by entry id - StakRoot's pagesShown; none outside StakRoot. */
private val LocalPagesShown = androidx.compose.runtime.staticCompositionLocalOf<SnapshotStateList<String>?> { null }

/**
 * K1 (owner, 2026-12-16: "Taps wait until any slide has finished, including a cancelled back swipe"; finish brief 5k):
 * [entry]'s page is one of the pages the NavHost shows for as long as it is composed. Compose animation 1.7.2's
 * AnimatedContent composes a page's slot from the moment it becomes the target - a push, a pop, a back gesture's first
 * seek - until its exit has played out (AnimatedContent.kt 745-753, 787-799), and at rest only the current page's
 * (729-736, which also drops the page beneath at once when a swipe let go short snaps back); the NavHost composes a
 * page only for a slot that has an entry (NavHost.kt 690-708).
 */
@Composable
private fun CountsAsShown(entry: NavBackStackEntry) {
	val shown = LocalPagesShown.current ?: return
	androidx.compose.runtime.DisposableEffect(shown, entry.id) {
		shown.add(entry.id)
		onDispose { shown.remove(entry.id) }
	}
}

/**
 * K1 (owner, 2026-12-16: "Fix the freeze next (Recommended)" - "Taps wait until any slide has finished, including a
 * cancelled back swipe, in both apps."; lead, finish brief 5k): while the NavHost shows more than one page
 * (BackRest.slidePlays) one transparent layer lies over the whole frame and takes every pointer event, so no page takes a
 * touch and a tap then does nothing - refused, not kept for later. It draws nothing. Compose gives a touch only to the
 * topmost of overlapping siblings that it hits (compose ui 1.7.2, InnerNodeCoordinator.kt 226-250: the first hit ends the
 * search, and a pointerInput shares with no sibling, PointerInputModifierNode.kt 84), so nothing beneath is reached. The
 * slide over, the layer goes at the next frame and touches reach the page as before. A pointer is hit-tested only at its
 * DOWN (PointerInputEventProcessor.kt 96-110), so a touch already down when a slide begins keeps its page: a scroll, a
 * deck card's drag or a sheet's drag in progress carries on to its lift, and a control that pops or acts at once still
 * asks BackRest.answers, which refuses while the slide plays. What is no pointer event is not held here: system Back and
 * the back gesture (the NavHost's and the pages' back handlers, R1), keys, and TalkBack's double tap (an accessibility
 * action, out of this rule). Windows of their own - the BiometricPrompt, the system's dialogs, the two Material3 sheets
 * (the risk picker, the player menu) - lie above the activity's window, outside this layer.
 */
@Composable
private fun SlideTouchGuard(pagesShown: SnapshotStateList<String>) {
	if (!BackRest.slidePlays(pagesShown.size)) return
	Box(
		modifier = Modifier
			.fillMaxSize()
			.pointerInput(Unit) {
				awaitPointerEventScope {
					while (true) awaitPointerEvent().changes.forEach { it.consume() }
				}
			},
	)
}

/** A1 · How a tab switch moves: the prototype's Instant SWAP, or the house forward push. */
private enum class TabPushStyle { INSTANT, FORWARD_PUSH }

/**
 * The bottom-tab shell — all five tabs are built; the bar hides while
 * Home is in its first-run state (the scrim + pill own the bottom).
 * Tab switches are the prototype's "Swap overlay · Instant", except the
 * authored forward-push hops (A1/B2: ADD SUCCESS "View in My STAK",
 * 85:1205) which slide the whole page - tab bar and hoisted ticket
 * included - out to the right while the target tab arrives from the left.
 * M1 (owner, 2026-11-21; finish brief 5): those hops take the platform push - the target tab arrives from the right over
 * the leaving page, which moves left to -30% with its bar and ticket. A tap on the tab already on show scrolls its page
 * to the top (M8).
 */
@Composable
private fun MainShell(
	pendingTab: MutableState<MainTab?>,
	/** True when [pendingTab] came from a link: Home's first run ends before the switch (round 2 parity, 2026-11-16). */
	pendingTabEndsFirstRun: MutableState<Boolean>,
	onOpenArticle: (String) -> Unit,
	onOpenStock: (String) -> Unit,
	onOpenCollection: (String) -> Unit,
	onOpenProfile: () -> Unit,
	onOpenNotifications: () -> Unit,
	onOpenSimPortfolio: () -> Unit,
	// Codex parity audit (2026-09-04): the tapped pick's ticker.
	onOpenSimPick: (String) -> Unit,
	onOpenLeaderboard: () -> Unit,
	onViewSimPortfolio: () -> Unit,
	/** A held stock's saved-flavour Stock Detail (review 2026-09-14). */
	onOpenSavedStock: (String) -> Unit = onOpenStock,
	/** Starts a foreground price-move check in a scope that outlives the shell (round 2 parity, 2026-11-16). */
	onCheckPriceMoves: () -> Unit = {},
	/** R10: the NavHost has settled - the dissolve or push that shows the shell has finished. */
	navSettled: () -> Boolean = { true },
) {
	var tab by rememberSaveable { mutableStateOf(MainTab.Home) }
	// Owner pick C (2026-11-16): the window's fit - wide windows pair News and Discover with a second column.
	val fit = com.stak.demo.ui.components.LocalStakFit.current
	// M1: a forward-push tab hop under Reduce Motion is the 200 ms crossfade (I-09).
	val reduceMotion = com.stak.demo.ui.components.rememberReduceMotion()
	// A1: one-shot switch style - read by the AnimatedContent spec and
	// reset once the push settles, so plain SWAP taps stay instant.
	var tabPushStyle by remember { mutableStateOf(TabPushStyle.INSTANT) }
	// 1:2330 / 1:1796: tapping the Discover tab while on Discover is authored
	// back to the fresh deck (1:1627); the deck itself resets only from the
	// end-of-deck state (the mid-deck frame authors no self-tap).
	var discoverResetKey by remember { mutableStateOf(0) }
	// M8 (owner, 2026-11-21: "All of them", option 16 "Tap the tab you're already on to jump back to the top"; finish
	// brief 5): each re-tap of the tab on show counts here, and that page scrolls back to its top (ScrollToTopOnRetap).
	// One count serves every tab: only the page on show is composed, and each page acts only on a count it saw change.
	var retapKey by remember { mutableIntStateOf(0) }
	fun switchTab(target: MainTab, style: TabPushStyle = TabPushStyle.INSTANT) {
		tabPushStyle = style
		tab = target
	}
	// Product audit (2026-09-05): system back on a non-Home tab goes Home first
	// (Instagram's convention); only Home's back leaves the app.
	androidx.activity.compose.BackHandler(enabled = tab != MainTab.Home) { switchTab(MainTab.Home) }
	// Notifications (owner, 2026-11-15, round 2). Sign in never reached the OS - 08 Permissions belongs to
	// Create account - so the persona's price moves and morning deck could not show on Android 13+. The
	// shell asks once per account (SystemNotifier.takeSignInAsk: the account wants notifications and the
	// permission is not granted), and arms the morning deck reminder for the signed-in account.
	val context = androidx.compose.ui.platform.LocalContext.current
	val askNotifications = androidx.activity.compose.rememberLauncherForActivityResult(
		androidx.activity.result.contract.ActivityResultContracts.RequestPermission(),
	) { granted ->
		if (granted) {
			com.stak.demo.ui.SystemNotifier.turnOn(context)
			// The shell's first check below ran before this answer and stopped at "the phone does not allow it",
			// and the prompt only pauses the activity, so no ON_START follows a grant: check now, as iOS does when
			// its scene comes back from the prompt (review, 2026-11-16). The five-minute gap was not started.
			onCheckPriceMoves()
		}
	}
	// A foreground price-move check when the shell first shows (round 2 parity, 2026-11-16): a sign-in lands
	// here with no ON_START behind it, so StakRoot's check never ran and a fresh account waited for its next
	// return to the foreground or the 30-minute job (iOS checks when its shell appears). Once per shell, not
	// on every return from a pushed page; PriceMoves' five-minute gap keeps it from doubling StakRoot's.
	var priceMovesChecked by rememberSaveable { mutableStateOf(false) }
	LaunchedEffect(Unit) {
		// R10 (owner, 2026-11-21: "All of them" to option 3, "A cleaner Splash -> Home. Background jobs (notifications,
		// price checks) wait until Home has appeared instead of competing with it"; lead, finish brief 5 M11): this work
		// starts once the NavHost has settled on the shell - the Splash -> Home dissolve, or the push or pop that shows
		// it, has finished - and one frame more, so none of it lands in the transition's first frames: the alarm and job
		// syncs, the first price check and the notification ask, which now opens over Home rather than over the
		// dissolve. What each one does is unchanged.
		snapshotFlow { navSettled() }.first { it }
		androidx.compose.runtime.withFrameNanos { }
		com.stak.demo.ui.DeckReminder.sync(context)
		// The 30-minute price-move check follows the signed-in account (round 2, Stage 4).
		com.stak.demo.ui.live.PriceMoves.sync(context)
		if (!priceMovesChecked) {
			priceMovesChecked = true
			onCheckPriceMoves()
		}
		if (android.os.Build.VERSION.SDK_INT >= 33 && com.stak.demo.ui.SystemNotifier.takeSignInAsk(context)) {
			askNotifications.launch(android.Manifest.permission.POST_NOTIFICATIONS)
		}
	}
	// First run (1:958) is for a FIRST-TIME user only: the account was created
	// here and the run has not been completed yet. An active/returning user -
	// Sign in, or any relaunch after the first run - lands on Home Main
	// (user, 2026-09-07). Completion persists in Session.
	var homeFirstRun by rememberSaveable { mutableStateOf(com.stak.demo.ui.Session.firstRunPending) }
	fun endFirstRun() {
		homeFirstRun = false
		com.stak.demo.ui.Session.completeFirstRun()
	}
	// A tab asked for from outside the shell (popToShell, a link). One a link chose ends the first run before
	// the switch, as every tab hop does (round 2 parity, 2026-11-16); placed after endFirstRun, which it calls.
	LaunchedEffect(pendingTab.value) {
		pendingTab.value?.let {
			if (pendingTabEndsFirstRun.value) {
				pendingTabEndsFirstRun.value = false
				endFirstRun()
			}
			switchTab(it)
			pendingTab.value = null
		}
	}
	// Codex audit (2026-09-04): the Discover ticket serves the FRONT card's
	// stock (NVDA / AAPL / GOOGL into the 1:1970 template) - the raised spec
	// IS the open flag; null = no ticket.
	var discoverBuySpec by rememberSaveable(stateSaver = DiscoverBuySpecSaver) { mutableStateOf<BuySpec?>(null) }
	// The last served stock outlives the close so a sheet riding out with
	// the page (B2) keeps it instead of snapping back to the frame's NVDA.
	var discoverBuyShown by remember { mutableStateOf(com.stak.demo.ui.discover.NVDA_BUY) }
	var simulateBuy by rememberSaveable { mutableStateOf(false) }
	// Codex parity audit (2026-09-04): the Simulate ticket serves the TAPPED
	// saved stak (PLTR_BUY / COST_BUY into the 1:4232 template). Held past
	// the close so a sheet riding out with the page (B20) keeps its stock.
	var simulateBuySpec by rememberSaveable(stateSaver = SimBuySpecSaver) { mutableStateOf<BuySpec?>(null) }
	// Key each raise of a buy overlay: a `filled` state saved while a ticket rides
	// out with the leaving page must never be restored into a fresh ticket.
	var discoverBuyGen by rememberSaveable { mutableStateOf(0) }
	var simulateBuyGen by rememberSaveable { mutableStateOf(0) }
	// B3/B20: a ticket dismissed by "Keep exploring"/"Done" fades out 300
	// instead of vanishing - the flag picks the AnimatedVisibility exit.
	// M3 (owner, 2026-11-21: "All of them" to option 14, "Sheets rise from the bottom and slide down when closed, instead
	// of appearing all at once."; finish brief 5): every close of the ticket slides it down now, Keep exploring and Done
	// included (SheetHost), so the two dissolve flags are gone.
	// B2/B20: a ticket that rides OUT with its leaving page - kept
	// composed through the push, dropped once the page is gone.
	var discoverBuyLeaving by remember { mutableStateOf(false) }
	var simulateBuyLeaving by remember { mutableStateOf(false) }
	// Keep the user's place (owner, 2026-11-15, round 2): tab content leaves composition on every
	// hop, so Home, News, My STAK and Simulate came back at the top. Each of those tabs now keeps
	// its own saved UI state while another tab shows - its scroll position, the Trending strip,
	// the brief page, the open News search, the range pills - exactly as a pushed page's state
	// already survives under it (this holder rides MAIN's saved state through pushes and process
	// death). Discover's deck keeps its own store (DeckSession), so it needs no slot here.
	val tabPlaces = androidx.compose.runtime.saveable.rememberSaveableStateHolder()
	// The wide window's story pane (owner pick C, 2026-11-16): the story opened from the News list, then any READ
	// NEXT stories on top of it; Back steps back through them. Ids only, so it rides MAIN's saved state.
	val paneStories = rememberSaveable(
		saver = listSaver<SnapshotStateList<String>, String>(save = { it.toList() }, restore = { it.toMutableStateList() }),
	) { mutableStateListOf<String>() }
	val tabTransition = updateTransition(targetState = tab, label = "tabSwitch")
	LaunchedEffect(tabTransition.currentState, tabTransition.targetState) {
		if (tabTransition.currentState == tabTransition.targetState) {
			tabPushStyle = TabPushStyle.INSTANT
			discoverBuyLeaving = false
			simulateBuyLeaving = false
		}
	}
	// D18 (lead ruling, finish brief 4b, 2026-11-21; walk 4's D1): on a tablet's two-column frame the splash's glass ball
	// runs past its column into navy inside the frame, which Home's centred column does not cover, so in the Splash ->
	// Home dissolve the ball faded more slowly beside the column than inside it - a seam at the column's edge. While the
	// splash is up the shell paints a navy ground across the frame behind its pages, the navy a wide flow page's
	// PhoneColumn already paints there, and nothing at rest (StakFit.splashSideGround). The flag is read in the draw block
	// only, so the splash's end redraws this node and recomposes nothing. LocalSplashBleed is provided on a large screen
	// only: on a phone no modifier is added and not a pixel moves.
	val splashBleed = com.stak.demo.ui.components.LocalSplashBleed.current
	tabTransition.AnimatedContent(
		modifier = Modifier.fillMaxSize().then(
			if (splashBleed == null) Modifier
			else Modifier.drawBehind { if (fit.splashSideGround(large = true, splashUp = splashBleed.value)) drawRect(com.stak.demo.ui.theme.StakColors.Bg) },
		),
		transitionSpec = {
			if (tabPushStyle == TabPushStyle.FORWARD_PUSH) {
				// The house forward push: target in from the LEFT, the
				// leaving page out to the RIGHT - 300 ease out.
				// M1 (owner, 2026-11-21; finish brief 5): the platform push - the target tab in from the RIGHT over the
				// leaving page, which moves left to -30% (the incoming content is drawn on top here).
				ContentTransform(Push.enter(reduceMotion), Push.exit(reduceMotion))
			} else {
				// The prototype's "Swap overlay · Instant".
				ContentTransform(EnterTransition.None, ExitTransition.None)
			}
		},
	) { page ->
		// Owner pick C (2026-11-16): on a wide landscape window (840 dp or wider, wider than tall) News and Discover
		// show two phone columns side by side - the tab with its bar on the left, the story the user opened or the
		// deck's front-card stock page on the right - and the other tabs one column, centred. The frame is exactly
		// two columns wide then; in a one-column frame (every phone) the page box fills it, as before. A Box with
		// align, not a Row: in a Row the two AnimatedVisibility calls below would bind to RowScope's. (They are SheetHost
		// calls since M3, 2026-11-21; the Box stays.)
		// Mirrors ios MainTabsView.tabShell.
		val paired = fit.wide && (page == MainTab.News || page == MainTab.Discover)
		Box(modifier = Modifier.fillMaxSize()) {
		Box(
			modifier = Modifier
				.align(if (paired) Alignment.TopStart else Alignment.TopCenter)
				.then(if (fit.wide) Modifier.width(fit.columnWidth).fillMaxHeight().clipToBounds() else Modifier.fillMaxSize()),
		) {
			Column(modifier = Modifier.fillMaxSize()) {
				Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
					when (page) {
						MainTab.Home -> tabPlaces.SaveableStateProvider(page.name) { HomeScreen(
							firstRun = homeFirstRun,
							// Authored (1:958/1:1097 Motion): the pill and the deck
							// banner jump to the Discover deck ("first run" frame),
							// the mood card to News, the why-card to My STAK - all
							// Instant. First run ends on ANY tab hop, not only the
							// pick: every tab bar's Home tab is authored to Home
							// Main (1:1354 -> 1:1097), so 1:958 Market Mood -> News
							// -> Home must land on Main, never back on the scrim
							// (prototype walk, 2026-09-05). Only the avatar's
							// Profile push (1:1003, BACK) returns to first run.
							onSeeTodaysPick = { endFirstRun(); switchTab(MainTab.Discover) },
							onProfile = onOpenProfile,
							onBell = onOpenNotifications,
							onOpenNews = { endFirstRun(); switchTab(MainTab.News) },
							onOpenMyStak = { endFirstRun(); switchTab(MainTab.MySTAK) },
							onOpenDeck = { endFirstRun(); switchTab(MainTab.Discover) },
							// The board-only sections: a stock opens its detail.
							onOpenStock = onOpenStock,
							onOpenSavedStock = onOpenSavedStock,
							scrollToTop = retapKey,
						) }
						MainTab.News -> tabPlaces.SaveableStateProvider(page.name) { NewsScreen(onOpenArticle = { id ->
							// Authored (1:1228): Story tile -> News detail, Instant. On a wide window the story opens in
							// the column beside the list instead (owner pick C, 2026-11-16).
							if (fit.wide) { paneStories.clear(); paneStories.add(id) } else onOpenArticle(id)
						}, scrollToTop = retapKey) }
						MainTab.Discover -> DiscoverScreen(
							resetKey = discoverResetKey,
							onLearnMore = onOpenStock,
							onPracticeBuy = { spec -> discoverBuyGen++; discoverBuyShown = spec; discoverBuySpec = spec },
							// B4 (1:2330 Motion): the end-of-deck CTAs are
							// instant tab hops to Simulate / My STAK.
							onPracticeBuySaves = { switchTab(MainTab.Simulate) },
							onReviewSaves = { switchTab(MainTab.MySTAK) },
						)
						MainTab.Simulate -> tabPlaces.SaveableStateProvider(page.name) { SimulateScreen(
							onPracticeBuy = { spec -> simulateBuySpec = spec; simulateBuyGen++; simulateBuy = true },
							onOpenPortfolio = onOpenSimPortfolio,
							onOpenPick = onOpenSimPick,
							onOpenLeaderboard = onOpenLeaderboard,
							// B14 (1:3964 Motion): All saved staks -> My STAK tab.
							onOpenMyStak = { switchTab(MainTab.MySTAK) },
							onOpenDiscover = { switchTab(MainTab.Discover) },
							scrollToTop = retapKey,
						) }
						MainTab.MySTAK -> tabPlaces.SaveableStateProvider(page.name) { MyStakScreen(
							onOpenCollection = onOpenCollection,
							onStartSwiping = { switchTab(MainTab.Discover) },
							scrollToTop = retapKey,
						) }
					}
				}
				if (!(page == MainTab.Home && homeFirstRun)) {
					// One stable bar on every tab (user, 2026-08-23: only the
					// tabs should change when switching) - the Discover frame's
					// compact 75 bar is a recorded standing deviation.
					// M8 (owner, 2026-11-21; finish brief 5): a tap on the tab already on show scrolls its page to the top;
					// Discover keeps its authored re-tap (a finished deck starts again) - TabTap.
					MainTabBar(selected = page, onSelect = {
						when (com.stak.demo.ui.components.TabTap.of(selected = page, tapped = it)) {
							com.stak.demo.ui.components.TabTap.SWITCH -> switchTab(it)
							com.stak.demo.ui.components.TabTap.RESET_DECK -> discoverResetKey++
							com.stak.demo.ui.components.TabTap.SCROLL_TO_TOP -> retapKey++
						}
					})
				}
			}
			// 11 · States - Home · Loading (1:6057) and Deck · Loading (1:6189) cover the page AND the tab
			// bar while the tab warms up on its first open this process (Skeletons.kt).
			// X7 (lead, finish brief 5, 2026-11-22; walk 6): the first-run Home has no tab bar, so it gets no Home · Loading
			// either - that frame's tab-bar placeholder flashed between "You're all set" and the first run. Its warm-up is
			// spent instead (Warmup.finish), so Home Main after the first run does not show it late. It holds on the new
			// arrival too (Y1, finish brief 5d): after 06 Preparing deck, which stands where You're all set did, the
			// first-run Home shows no warm-up frame.
			if (page == MainTab.Home) {
				if (homeFirstRun) LaunchedEffect(Unit) { com.stak.demo.ui.components.Warmup.finish(com.stak.demo.ui.components.Warmup.HOME) }
				else com.stak.demo.ui.components.WarmupOverlay(com.stak.demo.ui.components.Warmup.HOME) { com.stak.demo.ui.components.HomeLoadingSkeleton() }
			}
			if (page == MainTab.Discover) com.stak.demo.ui.components.WarmupOverlay(com.stak.demo.ui.components.Warmup.DECK) { com.stak.demo.ui.components.DeckLoadingSkeleton() }
			// Practice-buy flow overlays the whole shell — in frame 1:1970 the
			// ticket's scrim covers the tab bar and the sheet meets the screen
			// bottom, so it cannot live inside the tab content area. It rides
			// with its own page so a forward push carries it out too (B2).
			// M3 + M4 (owner, 2026-11-21; finish brief 5): it rises from below as it opens and slides down as it closes,
			// and drags down to close (SheetHost; it used to appear and go in one frame, or fade for Keep exploring).
			if (page == MainTab.Discover) {
				com.stak.demo.ui.components.SheetHost(visible = discoverBuySpec != null || discoverBuyLeaving) {
					androidx.compose.runtime.key(discoverBuyGen) {
					DiscoverBuyFlow(
						onClose = { discoverBuySpec = null },
						// System Back closes it only while it is raised, not while it rides out (owner, 2026-11-15).
						open = discoverBuySpec != null,
						// A closed ticket (null) still riding out with the page
						// (B2) keeps the stock it served.
						spec = discoverBuySpec ?: discoverBuyShown,
						// Codex audit (2026-09-04): only the DECK's fills count
						// into the end-of-deck "Bought" (1:2330).
						onFilled = { com.stak.demo.ui.discover.DeckSession.bought += 1 },
						// B2 (85:1205 Motion): View in My STAK = forward-push tab
						// switch; the deck + sheet slide out right together.
						// M1 (owner, 2026-11-21): they move left to -30% together, under My STAK arriving from the right.
						onFilledPrimary = {
							discoverBuySpec = null
							discoverBuyLeaving = true
							switchTab(MainTab.MySTAK, TabPushStyle.FORWARD_PUSH)
						},
						// B3: Keep exploring dissolves the overlay over the deck.
						// M3 (2026-11-21): it slides the receipt down over the deck, as every close of the sheet does.
						onFilledSecondary = { discoverBuySpec = null },
					)
					}
				}
			}
			// 1:4232 / 85:895: the Simulate ticket also covers the tab bar.
			// M3 + M4 (2026-11-21): rises, slides down, drags down to close (SheetHost), as the Discover ticket.
			if (page == MainTab.Simulate) {
				com.stak.demo.ui.components.SheetHost(visible = simulateBuy || simulateBuyLeaving) {
					androidx.compose.runtime.key(simulateBuyGen) {
					DiscoverBuyFlow(
						onClose = { simulateBuy = false },
						// System Back closes it only while it is raised (owner, 2026-11-15).
						open = simulateBuy,
						spec = simulateBuySpec ?: com.stak.demo.ui.simulate.PLTR_BUY,
						filledPrimary = "View portfolio",
						filledSecondary = "Done",
						ticketSecondary = "Back",
						// B20 (85:895 Motion): View portfolio = the house forward
						// push; the ticket rides out with the leaving Simulate
						// page (cleared for good once MAIN is disposed).
						onFilledPrimary = {
							simulateBuy = false
							simulateBuyLeaving = true
							onViewSimPortfolio()
						},
						// B20: Done fades the overlay out over 300ms.
						// M3 (2026-11-21): Done slides the receipt down, as every close of the sheet does.
						onFilledSecondary = { simulateBuy = false },
					)
					}
				}
			}
		}
		if (paired) {
			Box(modifier = Modifier.align(Alignment.TopEnd).width(fit.columnWidth).fillMaxHeight().clipToBounds()) {
				if (page == MainTab.News) {
					NewsStoryPane(
						stories = paneStories,
						// B-edge 101:1005: View in My STAK leaves with the house forward push; the pane empties.
						onViewInMyStak = { paneStories.clear(); switchTab(MainTab.MySTAK, TabPushStyle.FORWARD_PUSH) },
					)
				} else {
					DiscoverStockPane(
						ticketUp = discoverBuySpec != null,
						// B5 (1:2382): Practice buy lands on the Simulate tab, Instant.
						onPracticeBuy = { switchTab(MainTab.Simulate) },
						// B7 (92:969): View in My STAK forward-pushes the My STAK tab.
						onViewInMyStak = { switchTab(MainTab.MySTAK, TabPushStyle.FORWARD_PUSH) },
						onOpenArticle = onOpenArticle,
					)
				}
			}
		}
		}
	}
}

/**
 * Owner pick C (2026-11-16): on a wide window the story the user opens from the News list fills the column beside
 * it - the article page as built. READ NEXT stacks the next story there; Back (the circle, or system Back) steps
 * back one story and the last Back empties the pane. Mirrors ios MainTabsView.sidePane.
 */
@Composable
private fun NewsStoryPane(stories: SnapshotStateList<String>, onViewInMyStak: () -> Unit) {
	// Composed whenever the pane is, switched by enabled; the article's own overlays (its sheet, its fullscreen
	// video) register after it and answer first. removeAt(lastIndex), never removeLast() (compileSdk 35+ binds it
	// to an API 35 method). The body checks again: `enabled` reaches the callback only at the next composition, so a
	// second Back landing before that frame would find an empty list and removeAt(-1) would throw (code review,
	// 2026-11-16).
	androidx.activity.compose.BackHandler(enabled = stories.isNotEmpty()) { if (stories.isNotEmpty()) stories.removeAt(stories.lastIndex) }
	val id = stories.lastOrNull() ?: return
	androidx.compose.runtime.key(stories.size, id) {
		NewsDetailScreen(
			articleId = id,
			onBack = { if (stories.isNotEmpty()) stories.removeAt(stories.lastIndex) },
			onViewInMyStak = onViewInMyStak,
			onOpenArticle = { next -> stories.add(next) },
		)
	}
}

/**
 * Owner pick C (2026-11-16): on a wide window the Discover deck's front-card stock page sits beside the deck and
 * follows it - each swipe brings the next card's page, the end of the deck empties the pane. Its Back (the circle,
 * or system Back) closes the page until the next swipe. Stock Detail as built from Learn more, with no second tab
 * bar (the deck's column keeps the shell's) and Keep exploring only closing its sheet. Mirrors ios
 * DiscoverStockPane (MainTabsView.swift).
 */
@Composable
private fun DiscoverStockPane(ticketUp: Boolean, onPracticeBuy: () -> Unit, onViewInMyStak: () -> Unit, onOpenArticle: (String) -> Unit) {
	val seen = com.stak.demo.ui.discover.DeckSession.seen
	val atEnd = seen >= com.stak.demo.ui.discover.DECK_SIZE || com.stak.demo.ui.discover.deckCards().isEmpty()
	// The run position whose page the user closed; -1 = none.
	var closedAt by rememberSaveable { mutableIntStateOf(-1) }
	val open = !atEnd && closedAt != seen
	// The Discover ticket over the deck answers Back first while it is raised.
	androidx.activity.compose.BackHandler(enabled = open && !ticketUp) { closedAt = seen }
	if (!open) return
	val symbol = com.stak.demo.ui.discover.deckCardAt(com.stak.demo.ui.discover.DeckSession.cursor).symbol
	androidx.compose.runtime.key(seen) {
		StockDetailWarmup {
			StockDetailScreen(
				onBack = { closedAt = seen },
				symbol = symbol,
				onPracticeBuy = onPracticeBuy,
				onViewInMyStak = onViewInMyStak,
				onOpenArticle = onOpenArticle,
			)
		}
	}
}

/**
 * 11 · States - Stock detail · Loading (Chinedu_Mobile 1:6360, 2026-10-07): the content frame
 * under the page's real top bar (56 below the status bar) on the first stock open this process.
 */
@Composable
private fun StockDetailWarmup(content: @Composable () -> Unit) {
	val u = com.stak.demo.ui.onboarding.figmaUnit()
	Box(modifier = Modifier.fillMaxSize()) {
		content()
		Box(modifier = Modifier.fillMaxSize().statusBarsPadding().padding(top = (56 * u).dp)) {
			com.stak.demo.ui.components.WarmupOverlay(com.stak.demo.ui.components.Warmup.STOCK) { com.stak.demo.ui.components.StockDetailLoadingSkeleton() }
		}
	}
}
