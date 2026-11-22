package com.stak.demo.navigation

import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.ContentTransform
import androidx.compose.animation.EnterTransition
import androidx.compose.animation.ExitTransition
import androidx.compose.animation.core.EaseOut
import androidx.compose.animation.core.tween
import androidx.compose.animation.core.updateTransition
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInHorizontally
import androidx.compose.animation.slideOutHorizontally
import androidx.compose.animation.AnimatedContentScope
import androidx.compose.animation.AnimatedContentTransitionScope
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.saveable.listSaver
import androidx.compose.runtime.snapshots.SnapshotStateList
import androidx.compose.runtime.toMutableStateList
import androidx.compose.ui.Alignment
import androidx.compose.ui.draw.clipToBounds
import androidx.navigation.NamedNavArgument
import androidx.navigation.NavBackStackEntry
import androidx.navigation.NavDeepLink
import androidx.navigation.NavGraphBuilder
import androidx.navigation.navArgument
import androidx.navigation.navDeepLink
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
 *
 * Owner picks 2026-11-16 ("all", P6/P8/P11/P13/P14): splash → 01 Welcome → 02 Brand picks → 03 Practice → Quick
 * check → 04 Goal → 05 Risk → 06 Preparing deck → 07 Taste reveal → Your plan → Create account (→ Email
 * verification) → 08 Permissions → 09 Profile setup → You're all set → shell; a flow closed mid-way reopens at its
 * step (OnboardingDraft).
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
	// Notification taps and app links (owner, 2026-11-15, round 2): stak://news/{id}, stak://discover and
	// stak://stock/{symbol} open their place once the splash and the lock are out of the way, like the reset
	// link, and only for a signed-in account with the shell beneath (a signed-out phone keeps the link until
	// sign-in lands on Home). A page enters with its own authored edge (Instant: the article 1:1228, the stock
	// page 1:1785) over wherever the user is, so Back returns there; a tab is the Instant swap. An id the feed
	// does not serve opens the News tab, never the article pager's first story (Apple).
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
			pendingTabEndsFirstRun.value = true
			if (route == StakRoutes.MAIN) pendingShellTab.value = tab else popToShell(PopStyle.INSTANT, tab)
		}
		when (link) {
			DeepLinks.Link.Discover -> openTab(MainTab.Discover)
			is DeepLinks.Link.News -> when {
				// A price-move alert's live story (owner, 2026-11-15, round 2, Stage 4) opens its page, with the
				// article's Instant entry like an authored story; one already on top stays as it is. A live story
				// that has aged out of the account is an unknown id: the News tab, below.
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
		priceChecks.launch { com.stak.demo.ui.live.PriceMoves.check(appContext, background = false) }
		// Shared league (2026-11-16; design 9.13): a live account's standing again on each return to the foreground.
		com.stak.demo.ui.live.League.refreshMe()
	}
	// Shared league (2026-11-16; design 10.3): a live session whose refresh token stopped working for good (the account
	// deleted or disabled since) ends the way Log out does. The count at the first composition is not a new end.
	// Unless the server has deleted the account (decision O9; lead ruling L3, 2026-11-16) - DELETE /api/me said so, or
	// its answer was lost and a token refresh then found the account gone: the phone finishes Delete account's wipe
	// (Session.deleteAccount, then 01 Welcome with the dissolve, as the persona's and a local account's Delete goes)
	// instead of logging out with the account's state still on the phone. It runs here, not on the Profile hub, so a
	// hub closed while the call was out cannot leave a deleted account signed in.
	// Motion, recorded and NOT built (lead, 2026-11-16; finish brief 3, A9): this forced sign-out reaches Sign in with
	// the default forward push from every page but Profile - Sign in arrives from the left while the page it replaces
	// leaves by its own exit. From Profile it plays Log out's own edge (B21, the house back push). iOS always plays the
	// house back push here (RootFlowView onLogOut). Which is right can only be judged on a device with a live account:
	// it is owed at the first live test, and until then neither platform's motion changes.
	val authEnded = com.stak.demo.ui.live.AuthSession.ended
	val authEndedAtStart = remember { authEnded }
	LaunchedEffect(authEnded) {
		if (authEnded != authEndedAtStart && com.stak.demo.ui.Session.signedIn && !com.stak.demo.ui.Session.demoAccount) {
			if (com.stak.demo.ui.live.AuthSession.deletedOnServer) {
				com.stak.demo.ui.Session.deleteAccount()
				com.stak.demo.ui.SystemNotifier.signedOut(appContext)
				navController.navigate(StakRoutes.intro(via = "dissolve")) { popUpTo(0) { inclusive = true } }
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
	@Suppress("DEPRECATION")
	val lifecycleOwner = androidx.compose.ui.platform.LocalLifecycleOwner.current
	androidx.compose.runtime.DisposableEffect(lifecycleOwner) {
		val observer = androidx.lifecycle.LifecycleEventObserver { _, event ->
			if (event == androidx.lifecycle.Lifecycle.Event.ON_STOP &&
				com.stak.demo.ui.Session.signedIn && com.stak.demo.ui.UserProfile.accountLock
			) {
				val route = navController.currentBackStackEntry?.destination?.route
				if (route != null && route != StakRoutes.LOCK && route != StakRoutes.SPLASH) {
					navController.navigate(StakRoutes.LOCK) { launchSingleTop = true }
				}
			}
		}
		lifecycleOwner.lifecycle.addObserver(observer)
		onDispose { lifecycleOwner.lifecycle.removeObserver(observer) }
	}
	// The persisted session (sign-in state + profile) is restored in
	// StakApp.onCreate, before any composition - composition must not
	// mutate app state (RememberReturnType lint, audit 2026-09-04).
	NavHost(
		navController = navController,
		startDestination = StakRoutes.SPLASH,
		// Prototype house style (confirmed on the splash/sign-up/sign-in/
		// 01 Welcome frames): forward = Push Right (in from the left),
		// back = Push Left (in from the right), ease out 300ms. These are
		// the defaults; frames with their own wiring override per edge.
		// P14 (owner pick, 2026-11-16): a flow resumed from the splash rebuilds its stack in one go, and the page on
		// top completes the splash's authored 350 ms dissolve (as Splash -> Home does), not a push.
		enterTransition = {
			if (initialState.destination.route == StakRoutes.SPLASH) fadeIn(tween(350, easing = EaseOut))
			else slideInHorizontally(tween(300, easing = EaseOut)) { -it }
		},
		exitTransition = { slideOutHorizontally(tween(300, easing = EaseOut)) { it } },
		popEnterTransition = { slideInHorizontally(tween(300, easing = EaseOut)) { it } },
		popExitTransition = { slideOutHorizontally(tween(300, easing = EaseOut)) { -it } },
	) {
		phonePage(
			StakRoutes.SPLASH,
			// Prototype: dissolve, ease out, 350ms.
			exitTransition = { fadeOut(tween(350, easing = EaseOut)) },
			// Owner, 2026-11-21 ("Let it run past"): on a large screen the splash's column does not clip, so its glass
			// ball runs past it. A phone's clips as before ("phones unchanged"; parity check, 2026-11-21).
			bleed = true,
		) {
			SplashScreen(
				onContinue = {
					// Returning user (signed in before) goes straight to Home;
					// a first-time user is taken to create an account
					// (user, 2026-08-23).
					// P13 (owner pick, 2026-11-16) replaces that last rule: a first-time user starts at 01 Welcome - the
					// quiz, the practice and the plan come before the account - with the same 350 ms dissolve; and P14
					// reopens a flow closed mid-way at its step, the stack rebuilt beneath it (OnboardingDraft).
					// A signed-in user who left "Account security" on unlocks first (Codex review, PR #167 mirror).
					val locked = com.stak.demo.ui.Session.signedIn && com.stak.demo.ui.UserProfile.accountLock
					if (com.stak.demo.ui.Session.signedIn) {
						navController.navigate(if (locked) StakRoutes.LOCK else StakRoutes.MAIN) {
							popUpTo(StakRoutes.SPLASH) { inclusive = true }
						}
					} else {
						val resume = com.stak.demo.ui.onboarding.OnboardingDraft.resumeRoutes()
						if (resume.isEmpty()) {
							navController.navigate(StakRoutes.intro(via = "dissolve")) {
								popUpTo(StakRoutes.SPLASH) { inclusive = true }
							}
						} else {
							// The resumed page shows its step bar at its value, without filling.
							com.stak.demo.ui.onboarding.OnboardingProgress.shown = null
							resume.forEachIndexed { i, route ->
								navController.navigate(route) {
									if (i == 0) popUpTo(StakRoutes.SPLASH) { inclusive = true }
								}
							}
						}
					}
				},
			)
		}
		phonePage(
			StakRoutes.LOCK,
			enterTransition = { fadeIn(tween(350, easing = EaseOut)) },
			exitTransition = { fadeOut(tween(350, easing = EaseOut)) },
		) {
			com.stak.demo.ui.onboarding.BiometricGate(onUnlocked = {
				// From the splash the gate is the whole stack - Home follows; a re-lock
				// sits over the place the user left, so unlocking pops back to it.
				if (navController.previousBackStackEntry != null) navController.popBackStack()
				else navController.navigate(StakRoutes.MAIN) { popUpTo(StakRoutes.LOCK) { inclusive = true } }
			})
		}
		phonePage(
			StakRoutes.INTRO,
			arguments = listOf(navArgument("via") { defaultValue = "forward" }),
			// Prototype (sign-up frame): socials/CTA arrive as Push Right
			// (in from the left), the back circle as Push Left (in from
			// the right) — both ease out, 300ms.
			// P13 (owner pick, 2026-11-16): Welcome is the signed-out start now - the splash, Sign in's "Create account"
			// link and Delete account dissolve it in (via=dissolve, 350 ms ease out), as they dissolved in Create account.
			enterTransition = {
				when {
					targetState.arguments?.getString("via") == "back" -> slideInHorizontally(tween(300, easing = EaseOut)) { it }
					targetState.arguments?.getString("via") == "dissolve" || initialState.destination.route == StakRoutes.SPLASH ->
						fadeIn(tween(350, easing = EaseOut))
					else -> slideInHorizontally(tween(300, easing = EaseOut)) { -it }
				}
			},
			// Back from 02 Brand picks or from Sign in reveals Welcome with the house back (in from the right); without
			// this the enter lambda above would also play for a pop.
			popEnterTransition = { slideInHorizontally(tween(300, easing = EaseOut)) { it } },
			// P13: Welcome's "Sign in" dissolves over (350 ms ease out, as Create account's link); every other exit is the house's.
			exitTransition = {
				if (targetState.destination.route == StakRoutes.SIGN_IN) fadeOut(tween(350, easing = EaseOut)) else null
			},
		) {
			IntroScreen(
				onGetStarted = { navController.navigate(StakRoutes.BRAND_PICKS) },
				onSignIn = { navController.navigate(StakRoutes.SIGN_IN) { launchSingleTop = true } },
			)
		}
		phonePage(StakRoutes.BRAND_PICKS) {
			BrandPicksScreen(
				onBack = { navController.popBackStack() },
				onContinue = { navController.navigate(StakRoutes.SWIPE_TUTORIAL) },
			)
		}
		phonePage(StakRoutes.SWIPE_TUTORIAL) {
			SwipeTutorialScreen(
				onBack = { navController.popBackStack() },
				// P6 (owner pick, 2026-11-16): the practice leads to the Quick check; a Profile retake skips it.
				onContinue = { navController.navigate(if (com.stak.demo.ui.QuizRetake.active) StakRoutes.GOAL else StakRoutes.QUICK_CHECK) },
			)
		}
		// Quick check (P6, owner pick 2026-11-16; the clickable prototype): house push in, house back out.
		phonePage(StakRoutes.QUICK_CHECK) {
			com.stak.demo.ui.onboarding.QuickCheckScreen(
				onBack = { navController.popBackStack() },
				onContinue = { navController.navigate(StakRoutes.GOAL) },
			)
		}
		phonePage(StakRoutes.GOAL) {
			GoalScreen(
				onBack = { navController.popBackStack() },
				onContinue = { navController.navigate(StakRoutes.RISK) },
			)
		}
		phonePage(StakRoutes.RISK) {
			RiskScreen(
				onBack = { navController.popBackStack() },
				onContinue = { navController.navigate(StakRoutes.PREPARING_DECK) },
			)
		}
		phonePage(
			StakRoutes.PREPARING_DECK,
			// Prototype: the loader dissolves into the taste reveal (350ms
			// ease out) after its 1800ms hold.
			exitTransition = {
				if (targetState.destination.route == StakRoutes.TASTE_REVEAL) {
					fadeOut(tween(350, easing = EaseOut))
				} else {
					null
				}
			},
		) {
			PreparingDeckScreen(
				onDone = {
					navController.navigate(StakRoutes.TASTE_REVEAL) {
						popUpTo(StakRoutes.PREPARING_DECK) { inclusive = true }
					}
				},
			)
		}
		phonePage(
			StakRoutes.TASTE_REVEAL,
			enterTransition = {
				if (initialState.destination.route == StakRoutes.PREPARING_DECK) {
					fadeIn(tween(350, easing = EaseOut))
				} else {
					null
				}
			},
		) {
			TasteRevealScreen(
				onBack = { navController.popBackStack() },
				onLetsGo = {
					if (com.stak.demo.ui.QuizRetake.active) {
						// Profile · Taste & risk (1:5732): a retaken quiz lands back on the profile page with its new answers kept.
						com.stak.demo.ui.QuizRetake.active = false
						com.stak.demo.ui.Session.saveProfile()
						navController.popBackStack(StakRoutes.TASTE_RISK, false)
					} else {
						// P8 (owner pick, 2026-11-16): the reveal leads to Your plan (was 08 Permissions), house push.
						navController.navigate(StakRoutes.PLAN)
					}
				},
			)
		}
		// Your plan (P8 + P9, owner pick 2026-11-16; the clickable prototype): house push in, house back out. Main flow
		// -> Create account (P13); from Taste & risk's Daily goal "Change" it keeps the goal and returns there.
		phonePage(StakRoutes.PLAN) {
			com.stak.demo.ui.onboarding.PlanScreen(
				onBack = { navController.popBackStack() },
				onContinue = {
					if (com.stak.demo.ui.QuizRetake.active) {
						com.stak.demo.ui.QuizRetake.active = false
						com.stak.demo.ui.Session.saveProfile()
						navController.popBackStack(StakRoutes.TASTE_RISK, false)
					} else {
						navController.navigate(StakRoutes.createAccount(via = "forward"))
					}
				},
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
			enterTransition = {
				when {
					targetState.arguments?.getString("via") == "back" ->
						slideInHorizontally(tween(300, easing = EaseOut)) { it }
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
			popEnterTransition = {
				if (initialState.destination.route == StakRoutes.SIGN_IN) {
					slideInHorizontally(tween(300, easing = EaseOut)) { it }
				} else {
					null
				}
			},
			// Prototype (sign-up frame): leaving toward 01 Welcome pushes
			// with the arriving screen; toward Sign in it dissolves.
			exitTransition = {
				val target = targetState.destination.route.orEmpty()
				when {
					target.startsWith("onboarding/intro") ->
						if (targetState.arguments?.getString("via") == "back") {
							slideOutHorizontally(tween(300, easing = EaseOut)) { -it }
						} else {
							slideOutHorizontally(tween(300, easing = EaseOut)) { it }
						}
					target == StakRoutes.SIGN_IN -> fadeOut(tween(350, easing = EaseOut))
					else -> null
				}
			},
		) {
			CreateAccountScreen(
				// P13 (owner pick, 2026-11-16): the account comes after Your plan, so its back circle pops there with the
				// house back; only a Create account left alone on the stack re-opens Welcome (via=back) as before.
				onBack = {
					if (navController.previousBackStackEntry != null) {
						navController.popBackStack()
					} else {
						navController.navigate(StakRoutes.intro(via = "back")) { popUpTo(StakRoutes.CREATE_ACCOUNT) { inclusive = true } }
					}
				},
				// P13: Google / Apple go on to 08 Permissions (was 01 Welcome); the exit falls through to the house push.
				onCreateAccount = { navController.navigate(StakRoutes.PERMISSIONS) },
				onSignIn = { navController.navigate(StakRoutes.SIGN_IN) },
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
				// account - 08 Permissions, with the house push (the pills' edge above). Only while Create account is
				// still on top, as onVerifyEmail.
				onAccountVerified = {
					if (navController.currentBackStackEntry?.destination?.route == StakRoutes.CREATE_ACCOUNT) {
						navController.navigate(StakRoutes.PERMISSIONS) { launchSingleTop = true }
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
				onBack = { navController.popBackStack() },
				// "Yes" -> the investor quiz starts at 01 Welcome; the verification page
				// leaves the stack so Back from 01 lands on Create account as before.
				// P13 (owner pick, 2026-11-16): the quiz is done by now, so a verified address goes on to 08 Permissions;
				// the page still leaves the stack, so Back from Permissions lands on Create account.
				onVerified = {
					if (com.stak.demo.ui.Session.signedIn) {
						// Shared league (2026-11-16; design 10.3): a returning website account verified from Sign in is signed
						// in by now (LiveAuth) - Home Main, as Sign in goes; a new account carries on with onboarding below.
						navController.navigate(StakRoutes.MAIN) { popUpTo(0) { inclusive = true } }
					} else {
						navController.navigate(StakRoutes.PERMISSIONS) {
							popUpTo(StakRoutes.VERIFY_EMAIL) { inclusive = true }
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
				onAccountGone = {
					if (navController.currentBackStackEntry?.destination?.route == StakRoutes.VERIFY_EMAIL) navController.popBackStack()
				},
			)
		}
		phonePage(StakRoutes.PERMISSIONS) {
			PermissionsScreen(
				onBack = { navController.popBackStack() },
				onContinue = { navController.navigate(StakRoutes.PROFILE_SETUP) },
			)
		}
		phonePage(
			StakRoutes.PROFILE_SETUP,
			// P11 (owner pick, 2026-11-16): Proceed dissolves into You're all set (350 ms ease out).
			exitTransition = {
				if (targetState.destination.route == StakRoutes.ALL_SET) fadeOut(tween(350, easing = EaseOut)) else null
			},
		) {
			ProfileSetupScreen(
				onBack = { navController.popBackStack() },
				onProceed = {
					// Account created - a NEW account, empty until the user saves
					// and buys (product audit, 2026-09-05); remembered across launches.
					com.stak.demo.ui.Session.signIn(demo = false)
					// P11 (owner pick, 2026-11-16): the account exists now; You're all set marks it, then Home.
					navController.navigate(StakRoutes.ALL_SET) {
						popUpTo(0) { inclusive = true }
					}
				},
			)
		}
		// You're all set (P11, owner pick 2026-11-16; the clickable prototype): dissolves in over Profile setup's
		// dissolve, holds, then dissolves into Home (MAIN's enter below); nothing is left beneath it, and Back goes
		// straight to Home.
		phonePage(
			StakRoutes.ALL_SET,
			enterTransition = { fadeIn(tween(350, easing = EaseOut)) },
			exitTransition = { fadeOut(tween(350, easing = EaseOut)) },
		) {
			com.stak.demo.ui.onboarding.AllSetScreen(
				// The first word of the name just typed (already capitalised at Proceed).
				name = com.stak.demo.ui.UserProfile.displayName.trim().split(" ").firstOrNull { it.isNotEmpty() } ?: "there",
				onDone = {
					navController.navigate(StakRoutes.MAIN) {
						popUpTo(StakRoutes.ALL_SET) { inclusive = true }
					}
				},
			)
		}
		phonePage(
			StakRoutes.SIGN_IN,
			// Prototype: the "Sign in" link dissolves over (350ms ease out).
			enterTransition = {
				when (initialState.destination.route) {
					StakRoutes.CREATE_ACCOUNT -> fadeIn(tween(350, easing = EaseOut))
					// P13 (owner pick, 2026-11-16): Welcome's "Already have an account? Sign in" dissolves over too.
					StakRoutes.INTRO -> fadeIn(tween(350, easing = EaseOut))
					// B21 (171:995 Motion): arriving from Log out = the house
					// BACK push - sign in slides in from the right.
					StakRoutes.PROFILE -> slideInHorizontally(tween(300, easing = EaseOut)) { it }
					else -> null
				}
			},
			// Prototype (sign-in frame): socials/CTA leave toward Home as
			// Push Right (the authored target is 1:958 "Home first run"; by
			// the 2026-09-07 ruling an active user lands on Home Main - the
			// transition is the same); the "Create account" link dissolves
			// back over sign up; the post-logout back circle (via=back)
			// leaves as Push Left — the authored Back edge's other half.
			exitTransition = {
				when (targetState.destination.route) {
					StakRoutes.MAIN -> slideOutHorizontally(tween(300, easing = EaseOut)) { it }
					StakRoutes.CREATE_ACCOUNT ->
						if (targetState.arguments?.getString("via") == "back") {
							slideOutHorizontally(tween(300, easing = EaseOut)) { -it }
						} else {
							fadeOut(tween(350, easing = EaseOut))
						}
					// P13 (owner pick, 2026-11-16): the same two edges toward 01 Welcome, now the signed-out start.
					StakRoutes.INTRO ->
						if (targetState.arguments?.getString("via") == "back") {
							slideOutHorizontally(tween(300, easing = EaseOut)) { -it }
						} else {
							fadeOut(tween(350, easing = EaseOut))
						}
					else -> null
				}
			},
			// Prototype (sign-in frame): back circle exits as Push Left.
			popExitTransition = {
				slideOutHorizontally(tween(300, easing = EaseOut)) { -it }
			},
		) {
			SignInScreen(
				// Product audit (2026-09-05): the link opens the reset flow.
				onForgot = { navController.navigate(StakRoutes.FORGOT_PASSWORD) },
				onBack = {
					// B21 aftermath: after Log out, sign in is the whole
					// stack — a bare pop would blank the NavHost, so the
					// authored Back -> Sign up (1:879 Motion) plays as a
					// replacing navigate instead.
					// P13 (owner pick, 2026-11-16): alone, it backs onto 01 Welcome (the signed-out start) instead.
					if (navController.previousBackStackEntry != null) {
						navController.popBackStack()
					} else {
						navController.navigate(StakRoutes.intro(via = "back")) {
							popUpTo(StakRoutes.SIGN_IN) { inclusive = true }
						}
					}
				},
				onSignIn = {
					// Signed in = the demo account with its authored history
					// (product audit, 2026-09-05); remembered across launches.
					// A live sign-in (shared league, 2026-11-16) has signed in already: Home Main as it is.
					if (!com.stak.demo.ui.Session.signedIn) com.stak.demo.ui.Session.signIn(demo = true)
					navController.navigate(StakRoutes.MAIN) {
						popUpTo(0) { inclusive = true }
					}
				},
				// Shared league (2026-11-16; design 10.3): a website account whose email is not verified yet gets a fresh
				// link and the verification page, then Home Main (house push, as the Create account path).
				onVerifyEmail = { email -> navController.navigate(StakRoutes.verifyEmail(email)) { launchSingleTop = true } },
				onCreateAccount = {
					// P13 (owner pick, 2026-11-16): nobody reaches Create account without the quiz. With Create account
					// below (the quiz is done) the link returns there as before; otherwise it dissolves to 01 Welcome.
					if (runCatching { navController.getBackStackEntry(StakRoutes.CREATE_ACCOUNT) }.isSuccess) {
						navController.navigate(StakRoutes.createAccount(via = "dissolve")) {
							popUpTo(StakRoutes.CREATE_ACCOUNT) { inclusive = true }
						}
					} else {
						val introBelow = runCatching { navController.getBackStackEntry(StakRoutes.INTRO) }.isSuccess
						navController.navigate(StakRoutes.intro(via = "dissolve")) {
							popUpTo(if (introBelow) StakRoutes.INTRO else StakRoutes.SIGN_IN) { inclusive = true }
						}
					}
				},
			)
		}
		phonePage(StakRoutes.FORGOT_PASSWORD) {
			com.stak.demo.ui.onboarding.ForgotPasswordScreen(
				onBack = { navController.popBackStack() },
				// 1:5830 -> 1:5862: the sent link's confirmation page (house forward push).
				onSent = { email -> navController.navigate(StakRoutes.checkEmail(email)) { launchSingleTop = true } },
				// "Remembered it? Sign in" - back to the sign-in page beneath.
				onSignIn = { navController.popBackStack() },
			)
		}
		phonePage(
			StakRoutes.CHECK_EMAIL,
			arguments = listOf(navArgument("email") { defaultValue = "" }),
		) { entry ->
			com.stak.demo.ui.onboarding.CheckEmailScreen(
				email = entry.arguments?.getString("email").orEmpty(),
				onBack = { navController.popBackStack() },
			)
		}
		phonePage(
			StakRoutes.SET_PASSWORD,
			// The reset mail's link (DeepLinks also catches it for a running app).
			deepLinks = listOf(navDeepLink { uriPattern = "stak://reset" }, navDeepLink { uriPattern = "https://stak.app/reset" }),
		) {
			com.stak.demo.ui.onboarding.SetPasswordScreen(
				onBack = { navController.popBackStack() },
				// "You'll stay signed in on this phone": a signed-in account returns to where it was; a signed-out
				// one is the demo persona recovering its account - signed in, straight to Home (demo rule).
				onSaved = {
					if (com.stak.demo.ui.Session.signedIn) {
						navController.popBackStack()
					} else {
						com.stak.demo.ui.Session.signIn(demo = true)
						navController.navigate(StakRoutes.MAIN) { popUpTo(0) { inclusive = true } }
					}
				},
				// "Changed your mind? Sign in" - the sign-in page becomes the root (its Back re-opens Sign up).
				onSignIn = {
					if (com.stak.demo.ui.Session.signedIn) navController.popBackStack()
					else navController.navigate(StakRoutes.SIGN_IN) { popUpTo(0) { inclusive = true } }
				},
			)
		}
		composable(
			StakRoutes.MAIN,
			// Prototype (sign-in frame): Home arrives as Push Right — in
			// from the left, 300ms ease out. Authored against 1:958 "Home
			// first run"; an active user lands on Home Main (1:1097) by the
			// 2026-09-07 ruling, with the same push.
			enterTransition = {
				when (initialState.destination.route) {
					StakRoutes.SIGN_IN -> slideInHorizontally(tween(300, easing = EaseOut)) { -it }
					// Splash -> Home (returning user) has no authored edge; it completes the
					// splash's authored DISSOLVE 350 (1:926 -> 1:830) instead of pairing that
					// fade-out with the default slide-in - prototype audit 2026-09-04.
					StakRoutes.SPLASH -> fadeIn(tween(350, easing = EaseOut))
					// P11 (owner pick, 2026-11-16): You're all set dissolves into Home first run.
					StakRoutes.ALL_SET -> fadeIn(tween(350, easing = EaseOut))
					else -> null
				}
			},
			// A3: pushing an instant-edge page must not slide the shell away
			// — except a styled push (B20: the Simulate ticket's View
			// portfolio rides the house forward push, 85:895 Motion).
			exitTransition = {
				when {
					shellPop.value == PopStyle.FORWARD_PUSH ->
						slideOutHorizontally(tween(300, easing = EaseOut)) { it }
					targetState.destination.route in INSTANT_ROUTES -> ExitTransition.None
					else -> null
				}
			},
			// A2: the shell re-enters with whatever style the leaving page
			// chose (forward push in from the LEFT / dissolve / instant);
			// unstyled pops keep the house back for PROFILE and stay still
			// for the instant pages.
			popEnterTransition = {
				popEnterFor(shellPop.value, initialState.destination.route in INSTANT_ROUTES)
			},
		) {
			MainShell(
				pendingTab = pendingShellTab,
				pendingTabEndsFirstRun = pendingTabEndsFirstRun,
				onOpenArticle = { id -> navController.navigate(StakRoutes.newsDetail(id)) },
				onOpenStock = { symbol -> navController.navigate(StakRoutes.stockDetail(symbol)) },
				onOpenCollection = { id -> navController.navigate(StakRoutes.collection(id)) },
				onOpenProfile = { navController.navigate(StakRoutes.PROFILE) },
				// Product audit (2026-09-05): the bell opens the inbox.
				onOpenNotifications = { navController.navigate(StakRoutes.NOTIFICATIONS) },
				onOpenSimPortfolio = { navController.navigate(StakRoutes.SIM_PORTFOLIO) },
				onOpenSimPick = { symbol -> navController.navigate(StakRoutes.simPick(symbol)) },
				onOpenLeaderboard = { navController.navigate(StakRoutes.LEADERBOARD) },
				// B20 (85:895 Motion): the ticket's View portfolio pushes the
				// portfolio with the house forward push over the leaving shell.
				onViewSimPortfolio = {
					shellPop.value = PopStyle.FORWARD_PUSH
					// B20: a fast double-tap during the 300ms push must not
					// stack a second portfolio (its Back would then miss
					// Simulate home) — single-top swallows the repeat.
					navController.navigate(StakRoutes.SIM_PORTFOLIO) {
						launchSingleTop = true
					}
				},
				// A held stock opens the saved flavour of Stock Detail (review 2026-09-14).
				onOpenSavedStock = { symbol -> navController.navigate(StakRoutes.myStakStock(symbol)) },
				// The shell's first showing checks price moves (round 2 parity, 2026-11-16) in this root's
				// scope, so a page pushed over the shell does not cancel the check halfway.
				onCheckPriceMoves = { priceChecks.launch { com.stak.demo.ui.live.PriceMoves.check(appContext, background = false) } },
			)
		}
		phonePage(
			StakRoutes.STOCK_DETAIL,
			// Authored (1:1785 Motion): Learn more -> Stock Detail Unsaved
			// folded is INSTANT; the unauthored back mirrors it. The save-
			// success CTAs style their pop through shellPop (A2).
			enterTransition = { EnterTransition.None },
			exitTransition = { ExitTransition.None },
			popEnterTransition = { EnterTransition.None },
			popExitTransition = { popExitFor(shellPop.value, instantRoute = true) },
		) { entry ->
			StockDetailWarmup { StockDetailScreen(
				onBack = { navController.popBackStack() },
				symbol = entry.arguments?.getString("symbol") ?: "AAPL",
				// B5 (1:2382 Motion): Practice buy leaves the detail and
				// lands on the Simulate tab, Instant.
				onPracticeBuy = { popToShell(PopStyle.INSTANT, MainTab.Simulate) },
				// B7/B8 (92:969 Motion): View in My STAK forward-pushes to
				// the My STAK tab; Keep exploring dissolves back to the deck.
				onViewInMyStak = { popToShell(PopStyle.FORWARD_PUSH, MainTab.MySTAK) },
				onKeepExploring = { popToShell(PopStyle.DISSOLVE, MainTab.Discover) },
				// B9 (1:2579): the open state's tab bar - each tab pops Instant.
				onTab = { popToShell(PopStyle.INSTANT, it) },
				// Owner (2026-11-15): a News signal tile that is a story opens it, pushed over the page
				// (the article page's own Instant entry); Back returns to the stock.
				onOpenArticle = { id -> navController.navigate(StakRoutes.newsDetail(id)) { launchSingleTop = true } },
			) }
		}
		phonePage(
			StakRoutes.COLLECTION,
			// Authored (1:3155/1:3333 Motion): every My STAK hop is Instant.
			enterTransition = { EnterTransition.None },
			exitTransition = { ExitTransition.None },
			popEnterTransition = { popEnterFor(shellPop.value, instantRoute = true) },
			popExitTransition = { popExitFor(shellPop.value, instantRoute = true) },
		) { entry ->
			CollectionScreen(
				// Codex parity audit (2026-09-04): the chip's id rides the
				// route so the page serves THAT collection (aitech = frame).
				collectionId = entry.arguments?.getString("id") ?: "aitech",
				onBack = { navController.popBackStack() },
				onOpenStock = { symbol -> navController.navigate(StakRoutes.myStakStock(symbol)) },
				// Codex audit (2026-09-04): adding stocks = the Discover deck,
				// the app's only add path - the dashed tile hops there, Instant.
				onAddStock = { popToShell(PopStyle.INSTANT, MainTab.Discover) },
			)
		}
		phonePage(
			StakRoutes.MYSTAK_STOCK,
			// Authored (1:3375/16:1012 Motion): stock card in and Back out
			// are Instant; the buy-success CTAs style the pop via shellPop.
			enterTransition = { EnterTransition.None },
			exitTransition = { ExitTransition.None },
			popEnterTransition = { EnterTransition.None },
			popExitTransition = { popExitFor(shellPop.value, instantRoute = true) },
		) { entry ->
			StockDetailWarmup { StockDetailScreen(
				onBack = { navController.popBackStack() },
				// Codex parity audit (2026-09-04): the tapped tile's ticker,
				// same as the Discover deck's Learn more (STOCK_DETAIL above).
				symbol = entry.arguments?.getString("symbol") ?: "AAPL",
				fromMyStak = true,
				// B13 (71:949/71:994 Motion): View in My STAK forward-pushes
				// the Overview - the detail (and Collection) pop to the shell.
				onViewInMyStak = { popToShell(PopStyle.FORWARD_PUSH, MainTab.MySTAK) },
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
			enterTransition = {
				when (shellPop.value) {
					PopStyle.FORWARD_PUSH -> slideInHorizontally(tween(300, easing = EaseOut)) { -it }
					PopStyle.DISSOLVE -> fadeIn(tween(300, easing = EaseOut))
					else -> EnterTransition.None
				}
			},
			exitTransition = { ExitTransition.None },
			popEnterTransition = { popEnterFor(shellPop.value, instantRoute = true) },
			popExitTransition = { popExitFor(shellPop.value, instantRoute = true) },
		) {
			SimPortfolioScreen(
				onBack = { navController.popBackStack() },
				onOpenPick = { symbol -> navController.navigate(StakRoutes.simPick(symbol)) },
			)
		}
		phonePage(
			StakRoutes.SIM_PICK,
			// Authored (1:3973/1:4010 Motion): pick rows open this Instant;
			// B19's View portfolio may replace it with a 300 dissolve.
			enterTransition = { EnterTransition.None },
			exitTransition = {
				if (shellPop.value == PopStyle.DISSOLVE) fadeOut(tween(300, easing = EaseOut))
				else ExitTransition.None
			},
			popEnterTransition = { EnterTransition.None },
			popExitTransition = { popExitFor(shellPop.value, instantRoute = true) },
		) { entry ->
			PickDetailScreen(
				// Codex parity audit (2026-09-04): the tapped pick's ticker,
				// same as the Discover deck's Learn more (STOCK_DETAIL above).
				symbol = entry.arguments?.getString("symbol") ?: "NVDA",
				// B17 (1:4631 Motion): both Back buttons land on the
				// Portfolio, Instant - even from Simulate home. If the
				// Portfolio is not below, replace the pick with it so its
				// own Back still returns to Simulate home.
				onBack = {
					shellPop.value = PopStyle.INSTANT
					if (navController.previousBackStackEntry?.destination?.route == StakRoutes.SIM_PORTFOLIO) {
						navController.popBackStack()
					} else {
						navController.navigate(StakRoutes.SIM_PORTFOLIO) {
							popUpTo(StakRoutes.SIM_PICK) { inclusive = true }
						}
					}
				},
				// B19 (73:855 Motion): Back to Simulate forward-pushes home.
				onBackToSimulate = { popToShell(PopStyle.FORWARD_PUSH, MainTab.Simulate) },
				// B19: View portfolio dissolves to the Portfolio - popping
				// when it is below on the stack, replacing otherwise.
				onViewPortfolio = {
					shellPop.value = PopStyle.DISSOLVE
					if (navController.previousBackStackEntry?.destination?.route == StakRoutes.SIM_PORTFOLIO) {
						navController.popBackStack()
					} else {
						navController.navigate(StakRoutes.SIM_PORTFOLIO) {
							popUpTo(StakRoutes.SIM_PICK) { inclusive = true }
						}
					}
				},
			)
		}
		phonePage(
			StakRoutes.LEADERBOARD,
			// Authored (1:4112/1:4124 Motion): open and Back are Instant.
			enterTransition = { EnterTransition.None },
			exitTransition = { ExitTransition.None },
			popEnterTransition = { EnterTransition.None },
			popExitTransition = { popExitFor(shellPop.value, instantRoute = true) },
		) {
			LeaderboardScreen(onBack = { navController.popBackStack() })
		}
		phonePage(
			StakRoutes.PROFILE,
			// B21 (171:995 Motion): Log out leaves with the house BACK push
			// - the hub slides out left while Sign in arrives from the right.
			exitTransition = {
				if (targetState.destination.route == StakRoutes.SIGN_IN) {
					slideOutHorizontally(tween(300, easing = EaseOut)) { -it }
				} else {
					null
				}
			},
		) {
			// The account's notifications leave with it (owner, 2026-11-15, round 2): Log out and Delete account
			// clear the shade, stop the morning reminder and drop a waiting link (SystemNotifier.signedOut).
			val context = androidx.compose.ui.platform.LocalContext.current
			ProfileScreen(
				// launchSingleTop: two fingers on the block must not stack two edit pages (review 2026-09-07).
				onEditProfile = { navController.navigate(StakRoutes.EDIT_PROFILE) { launchSingleTop = true } },
				onBack = { navController.popBackStack() },
				// 08 · Profile (1:5665): YOUR STAK rows open the Taste & risk page, the paper portfolio and the leaderboard.
				onOpenTasteRisk = { navController.navigate(StakRoutes.TASTE_RISK) { launchSingleTop = true } },
				onOpenPortfolio = { navController.navigate(StakRoutes.SIM_PORTFOLIO) { launchSingleTop = true } },
				onOpenLeaderboard = { navController.navigate(StakRoutes.LEADERBOARD) { launchSingleTop = true } },
				// ACCOUNT rows: Notifications -> its settings page, Contact support -> Help & support (product audit, 2026-09-05).
				onOpenSetting = { kind -> navController.navigate(StakRoutes.settings(kind)) },
				// Delete account (1:5710): the session is gone, the stack clears to Create account.
				// P13 (owner pick, 2026-11-16): to 01 Welcome (the quiz start) instead, with the same dissolve.
				// The persona and a local account end here; a live account's Delete ends in StakRoot's AuthSession.ended
				// effect above, with the same wipe and the same edge (decision O9; lead ruling L3, 2026-11-16).
				onAccountDeleted = { com.stak.demo.ui.SystemNotifier.signedOut(context); navController.navigate(StakRoutes.intro(via = "dissolve")) { popUpTo(0) { inclusive = true } } },
				onLogOut = {
					com.stak.demo.ui.Session.signOut()
					com.stak.demo.ui.SystemNotifier.signedOut(context)
					// B21: the session ends and the whole stack clears.
					navController.navigate(StakRoutes.SIGN_IN) {
						popUpTo(0) { inclusive = true }
					}
				},
			)
		}
		phonePage(StakRoutes.EDIT_PROFILE) {
			// 09 Profile setup (1:793) doubles as the hub's edit page - its own copy
			// promises "You can change this anytime in Profile." (user, 2026-09-07:
			// a photo of their choice, and editable after sign-up). House push in,
			// house back out; Save pops back to the hub, which re-reads the profile.
			// Pops only while this page is still on top: a second tap on Save during
			// the 300 ms pop must not take the hub with it (review 2026-09-07).
			val popEdit: () -> Unit = {
				if (navController.currentBackStackEntry?.destination?.route == StakRoutes.EDIT_PROFILE) navController.popBackStack()
			}
			// Profile · Edit (1:5782) replaced the reused 09 frame on 2026-10-07; Reset password -> Check your email with the account's address.
			com.stak.demo.ui.profile.EditProfileScreen(
				onBack = popEdit,
				onSaved = popEdit,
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
		phonePage(StakRoutes.NOTIFICATIONS) {
			com.stak.demo.ui.inbox.NotificationsScreen(
				onBack = { navController.popBackStack() },
				// User (2026-10-07): a row opens where its information comes from - the stock, the
				// paper pick, or the tab (the News brief, the Simulate recap, the Discover deck). A page
				// pushes over the inbox so Back returns here; a tab leaves the inbox with the forward push.
				onOpen = { item ->
					when (val t = item.target) {
						is com.stak.demo.ui.StakNotifications.Target.Stock ->
							navController.navigate(if (t.symbol in com.stak.demo.ui.MyStakHoldings.tickers) StakRoutes.myStakStock(t.symbol) else StakRoutes.stockDetail(t.symbol))
						// Owner (2026-11-15): "Tap to see why" opens the story behind the move, pushed over the
						// inbox so Back returns here (the article page keeps its own Instant entry, 1:1228). An id
						// the feed does not serve would open the pager's first story, Apple: it keeps the stock route.
						is com.stak.demo.ui.StakNotifications.Target.Story ->
							if (com.stak.demo.ui.news.NewsArticleFeed.hasStory(t.articleId)) {
								navController.navigate(StakRoutes.newsDetail(t.articleId)) { launchSingleTop = true }
							} else if (com.stak.demo.ui.live.LiveStories.has(t.articleId)) {
								// A real price move's row (round 2, Stage 4) opens its live story the same way.
								navController.navigate(StakRoutes.newsLive(t.articleId)) { launchSingleTop = true }
							} else {
								navController.navigate(if (t.symbol in com.stak.demo.ui.MyStakHoldings.tickers) StakRoutes.myStakStock(t.symbol) else StakRoutes.stockDetail(t.symbol))
							}
						is com.stak.demo.ui.StakNotifications.Target.Pick ->
							navController.navigate(if (com.stak.demo.ui.simulate.PaperPortfolio.pickSpec(t.symbol) != null) StakRoutes.simPick(t.symbol) else StakRoutes.SIM_PORTFOLIO)
						com.stak.demo.ui.StakNotifications.Target.News -> popToShell(PopStyle.FORWARD_PUSH, MainTab.News)
						com.stak.demo.ui.StakNotifications.Target.Simulate -> popToShell(PopStyle.FORWARD_PUSH, MainTab.Simulate)
						com.stak.demo.ui.StakNotifications.Target.Discover -> popToShell(PopStyle.FORWARD_PUSH, MainTab.Discover)
					}
				},
			)
		}
		phonePage(StakRoutes.TASTE_RISK) {
			com.stak.demo.ui.profile.TasteRiskScreen(
				onBack = { navController.popBackStack() },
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
				onBack = { navController.popBackStack() },
			)
		}
		phonePage(
			StakRoutes.NEWS_DETAIL,
			// Authored (1:1228 Motion): Story tile -> News detail unsaved is
			// INSTANT; the article's Back -> listing is also Instant (1:1495).
			// The ONE animated exit: View in My STAK pops with the house
			// forward push 300 EaseOut (101:1005 Motion) - via shellPop, so
			// MAIN also enters from the LEFT (the push's other half).
			enterTransition = { EnterTransition.None },
			exitTransition = { ExitTransition.None },
			popEnterTransition = { popEnterFor(shellPop.value, instantRoute = true) },
			popExitTransition = { popExitFor(shellPop.value, instantRoute = true) },
		) { backStackEntry ->
			NewsDetailScreen(
				articleId = backStackEntry.arguments?.getString("articleId") ?: com.stak.demo.ui.news.NewsArticleFeed.APPLE,
				onBack = { navController.popBackStack() },
				// Pops the whole article chain to the shell - after READ
				// NEXT hops the stack can hold several articles, and a
				// single pop would strand the user on the previous story
				// (audit 2026-08-25).
				onViewInMyStak = { popToShell(PopStyle.FORWARD_PUSH, MainTab.MySTAK) },
				// READ NEXT rows push the next story's article (user, 2026-08-25).
				onOpenArticle = { id -> navController.navigate(StakRoutes.newsDetail(id)) },
			)
		}
		phonePage(
			StakRoutes.NEWS_LIVE,
			// The live story behind a real price move (owner, 2026-11-15, round 2, Stage 4): no frame or wiring
			// of its own, so it keeps the article page's authored edges - Instant in (1:1228) and Instant back
			// (1:1495) - over the inbox or wherever a notification tap finds the user.
			enterTransition = { EnterTransition.None },
			exitTransition = { ExitTransition.None },
			popEnterTransition = { popEnterFor(shellPop.value, instantRoute = true) },
			popExitTransition = { popExitFor(shellPop.value, instantRoute = true) },
		) { entry ->
			com.stak.demo.ui.news.LiveStoryScreen(
				storyId = entry.arguments?.getString("id").orEmpty(),
				onBack = { navController.popBackStack() },
			)
		}
	}
	// Undo after Unsave (owner pick, 2026-11-15: mock-up idea 5): the pill is drawn over the NavHost, not in
	// MainShell, because on Android MainShell is one destination that every pushed page covers - here it shows
	// on the page the Unsave lands on, as pictured: the collection, a tab, the inbox or the stock page itself.
	// Hidden while the account lock is up, so Undo never acts from behind the gate.
	com.stak.demo.ui.SaveUndoPill(visible = backEntry?.destination?.route != StakRoutes.LOCK)
}

/**
 * A2 · How the top pushed page leaves back over the shell (and how the
 * page underneath re-enters). One-shot: an edge sets it, the transition
 * reads it, and StakRoot resets it once the NavHost settles.
 */
internal enum class PopStyle { HOUSE_BACK, FORWARD_PUSH, DISSOLVE, INSTANT }

// A3 · Routes whose authored entry edge is Instant - pushing or popping
// them must not move the shell (MAIN exit/popEnter = None). PROFILE is
// deliberately absent: it keeps the house push both ways (171:995).
private val INSTANT_ROUTES = setOf(
	StakRoutes.STOCK_DETAIL, StakRoutes.MYSTAK_STOCK, StakRoutes.COLLECTION,
	StakRoutes.SIM_PORTFOLIO, StakRoutes.SIM_PICK, StakRoutes.LEADERBOARD,
	StakRoutes.NEWS_DETAIL, StakRoutes.NEWS_LIVE,
)

/** The pushed page's exit for a pop of the given style. */
private fun popExitFor(style: PopStyle, instantRoute: Boolean): ExitTransition = when (style) {
	// The house forward push: the page leaves to the RIGHT.
	PopStyle.FORWARD_PUSH -> slideOutHorizontally(tween(300, easing = EaseOut)) { it }
	PopStyle.DISSOLVE -> fadeOut(tween(300, easing = EaseOut))
	PopStyle.INSTANT -> ExitTransition.None
	PopStyle.HOUSE_BACK ->
		if (instantRoute) ExitTransition.None
		else slideOutHorizontally(tween(300, easing = EaseOut)) { -it }
}

/** The revealed page's enter for a pop of the given style. */
private fun popEnterFor(style: PopStyle, instantRoute: Boolean): EnterTransition = when (style) {
	// The house forward push's other half: in from the LEFT.
	PopStyle.FORWARD_PUSH -> slideInHorizontally(tween(300, easing = EaseOut)) { -it }
	PopStyle.DISSOLVE -> fadeIn(tween(300, easing = EaseOut))
	PopStyle.INSTANT -> EnterTransition.None
	PopStyle.HOUSE_BACK ->
		if (instantRoute) EnterTransition.None
		else slideInHorizontally(tween(300, easing = EaseOut)) { it }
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
 * 350 ms dissolve. While the splash is up on a one-column frame narrower than the window, whose frame then does not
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

/** A1 · How a tab switch moves: the prototype's Instant SWAP, or the house forward push. */
private enum class TabPushStyle { INSTANT, FORWARD_PUSH }

/**
 * The bottom-tab shell — all five tabs are built; the bar hides while
 * Home is in its first-run state (the scrim + pill own the bottom).
 * Tab switches are the prototype's "Swap overlay · Instant", except the
 * authored forward-push hops (A1/B2: ADD SUCCESS "View in My STAK",
 * 85:1205) which slide the whole page - tab bar and hoisted ticket
 * included - out to the right while the target tab arrives from the left.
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
) {
	var tab by rememberSaveable { mutableStateOf(MainTab.Home) }
	// Owner pick C (2026-11-16): the window's fit - wide windows pair News and Discover with a second column.
	val fit = com.stak.demo.ui.components.LocalStakFit.current
	// A1: one-shot switch style - read by the AnimatedContent spec and
	// reset once the push settles, so plain SWAP taps stay instant.
	var tabPushStyle by remember { mutableStateOf(TabPushStyle.INSTANT) }
	// 1:2330 / 1:1796: tapping the Discover tab while on Discover is authored
	// back to the fresh deck (1:1627); the deck itself resets only from the
	// end-of-deck state (the mid-deck frame authors no self-tap).
	var discoverResetKey by remember { mutableStateOf(0) }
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
	var discoverBuyDissolve by remember { mutableStateOf(false) }
	var simulateBuyDissolve by remember { mutableStateOf(false) }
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
	tabTransition.AnimatedContent(
		modifier = Modifier.fillMaxSize(),
		transitionSpec = {
			if (tabPushStyle == TabPushStyle.FORWARD_PUSH) {
				// The house forward push: target in from the LEFT, the
				// leaving page out to the RIGHT - 300 ease out.
				ContentTransform(
					slideInHorizontally(tween(300, easing = EaseOut)) { -it },
					slideOutHorizontally(tween(300, easing = EaseOut)) { it },
				)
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
		// align, not a Row: in a Row the two AnimatedVisibility calls below would bind to RowScope's.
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
						) }
						MainTab.News -> tabPlaces.SaveableStateProvider(page.name) { NewsScreen(onOpenArticle = { id ->
							// Authored (1:1228): Story tile -> News detail, Instant. On a wide window the story opens in
							// the column beside the list instead (owner pick C, 2026-11-16).
							if (fit.wide) { paneStories.clear(); paneStories.add(id) } else onOpenArticle(id)
						}) }
						MainTab.Discover -> DiscoverScreen(
							resetKey = discoverResetKey,
							onLearnMore = onOpenStock,
							onPracticeBuy = { spec -> discoverBuyGen++; discoverBuyDissolve = false; discoverBuyShown = spec; discoverBuySpec = spec },
							// B4 (1:2330 Motion): the end-of-deck CTAs are
							// instant tab hops to Simulate / My STAK.
							onPracticeBuySaves = { switchTab(MainTab.Simulate) },
							onReviewSaves = { switchTab(MainTab.MySTAK) },
						)
						MainTab.Simulate -> tabPlaces.SaveableStateProvider(page.name) { SimulateScreen(
							onPracticeBuy = { spec -> simulateBuySpec = spec; simulateBuyGen++; simulateBuyDissolve = false; simulateBuy = true },
							onOpenPortfolio = onOpenSimPortfolio,
							onOpenPick = onOpenSimPick,
							onOpenLeaderboard = onOpenLeaderboard,
							// B14 (1:3964 Motion): All saved staks -> My STAK tab.
							onOpenMyStak = { switchTab(MainTab.MySTAK) },
							onOpenDiscover = { switchTab(MainTab.Discover) },
						) }
						MainTab.MySTAK -> tabPlaces.SaveableStateProvider(page.name) { MyStakScreen(
							onOpenCollection = onOpenCollection,
							onStartSwiping = { switchTab(MainTab.Discover) },
						) }
					}
				}
				if (!(page == MainTab.Home && homeFirstRun)) {
					// One stable bar on every tab (user, 2026-08-23: only the
					// tabs should change when switching) - the Discover frame's
					// compact 75 bar is a recorded standing deviation.
					MainTabBar(selected = page, onSelect = { if (it == MainTab.Discover && page == MainTab.Discover) discoverResetKey++ else switchTab(it) })
				}
			}
			// 11 · States - Home · Loading (1:6057) and Deck · Loading (1:6189) cover the page AND the tab
			// bar while the tab warms up on its first open this process (Skeletons.kt).
			if (page == MainTab.Home) com.stak.demo.ui.components.WarmupOverlay(com.stak.demo.ui.components.Warmup.HOME) { com.stak.demo.ui.components.HomeLoadingSkeleton() }
			if (page == MainTab.Discover) com.stak.demo.ui.components.WarmupOverlay(com.stak.demo.ui.components.Warmup.DECK) { com.stak.demo.ui.components.DeckLoadingSkeleton() }
			// Practice-buy flow overlays the whole shell — in frame 1:1970 the
			// ticket's scrim covers the tab bar and the sheet meets the screen
			// bottom, so it cannot live inside the tab content area. It rides
			// with its own page so a forward push carries it out too (B2).
			if (page == MainTab.Discover) {
				AnimatedVisibility(
					visible = discoverBuySpec != null || discoverBuyLeaving,
					enter = EnterTransition.None,
					exit = if (discoverBuyDissolve) fadeOut(tween(300, easing = EaseOut)) else ExitTransition.None,
				) {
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
						onFilledPrimary = {
							discoverBuySpec = null
							discoverBuyLeaving = true
							switchTab(MainTab.MySTAK, TabPushStyle.FORWARD_PUSH)
						},
						// B3: Keep exploring dissolves the overlay over the deck.
						onFilledSecondary = { discoverBuyDissolve = true; discoverBuySpec = null },
					)
					}
				}
			}
			// 1:4232 / 85:895: the Simulate ticket also covers the tab bar.
			if (page == MainTab.Simulate) {
				AnimatedVisibility(
					visible = simulateBuy || simulateBuyLeaving,
					enter = EnterTransition.None,
					exit = if (simulateBuyDissolve) fadeOut(tween(300, easing = EaseOut)) else ExitTransition.None,
				) {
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
						onFilledSecondary = { simulateBuyDissolve = true; simulateBuy = false },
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
