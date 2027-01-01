# STAK Android (Kotlin / Jetpack Compose)

Native Kotlin/Compose sibling of the `ios/` SwiftUI app — same Figma
frames, same flow, equal design fidelity. Built from the CHINEDU Figma
file (`vB8TOvR1WyyXEKVZ8frstU`, section "01 · Onboarding & Auth", node
1:178). 1 Figma px = 1 dp/sp; screens are stateless composables +
callbacks wired in `StakNavHost`.

## Building

Standard Gradle: open `android/` in Android Studio, or

```sh
cd android
./gradlew assembleDebug
```

Gradle wrapper is pinned to 8.14.5 and the Android Gradle Plugin to
8.13.2 (the 8.x line is incompatible with Gradle 9.x — don't regenerate
the wrapper to a newer major).

`app/google-services.json` (the Firebase config) is git-ignored: copy
`app/google-services.json.example`, fill in your Firebase project, or
build without it — the Google Services plugin only applies when the
file is present, and the app runs without Firebase.

## Project layout

Mirrors the `ios/StakDemo/` group layout one-to-one so engineers can hop
between the two codebases:

| android/ …/com/stak/demo/ | ios/StakDemo/ | Contents |
|---|---|---|
| `StakApp.kt` / `MainActivity.kt` | `StakDemoApp.swift` | App entry |
| `navigation/StakNavHost.kt` + `StakRoutes.kt` | `RootFlowView.swift` | Flow routing |
| `MainTabsShell` (in `StakNavHost.kt`) | `MainTabsView.swift` | Tab shell placeholder |
| `ui/theme/` | `Theme/` | Color + font tokens |
| `ui/components/` | `Components/` | Shared chrome (tab bar) |
| `ui/onboarding/` | `Onboarding/` | The 12 flow screens + `AuthKit` |
| `res/drawable*` / `res/font` | `Assets.xcassets` / `Resources/Fonts` | Exports + fonts |
| `core/firebase/` | — | Firebase DI (wiring is a later phase) |

Asset naming convention: an Android res name is the snake_case of its
iOS asset (`brand_apple` ↔ `BrandApple`, `ic_google_g` ↔ `IcGoogleG`,
`splash_glass_ball` ↔ `SplashGlassBall`), so any export lives under the
same words on both platforms. Android res names are lowercase by
platform rule; iOS uses PascalCase.

## Screen inventory (CHINEDU node IDs)

| Screen | Composable | Node |
|---|---|---|
| 00 Splash | `SplashScreen` | 1:926 |
| 01 Welcome | `IntroScreen` | 1:179 |
| 02 Brand picks | `BrandPicksScreen` | 1:232 |
| 03 Swipe tutorial | `SwipeTutorialScreen` | 1:344 |
| 04 Goal matrix | `GoalScreen` (`MatrixQuizScreen`) | 1:498 |
| 05 Risk matrix | `RiskScreen` (`MatrixQuizScreen`) | 1:569 |
| 06 Preparing deck | `PreparingDeckScreen` | 1:634 |
| 07 Taste reveal | `TasteRevealScreen` | 1:687 |
| 08 Permissions | `PermissionsScreen` | 1:749 |
| 09 Profile setup | `ProfileSetupScreen` | 1:793 |
| Auth · Sign up | `CreateAccountScreen` | 1:830 |
| Auth · Sign in | `SignInScreen` | 1:879 |
| 02 · Home first run | `HomeScreen` (firstRun) | 1:958 |
| 02 · Home Main | `HomeScreen` | 1:1097 |
| 03 · News listing | `NewsScreen` | 1:1228 |
| 03 · News detail | `NewsDetailScreen` | 1:1495 |
| 03 · News save success | `NewsDetailScreen` (sheet) | 101:1005 |
| 03 · News detail saved | `NewsDetailScreen` (saved) | 1:1359 |
| 04 · Discover deck | `DiscoverScreen` | 1:1627 |
| 04 · Practice buy / filled | `PracticeBuySheet` / `OrderFilledSheet` | 1:1970, 85:1205 |
| 04 · Deck complete | `DiscoverScreen` (EndOfDeck) | 1:2330 |
| 04 · Stock Detail | `StockDetailScreen` | 1:2382, 1:2579 |
| 06 · My STAK overview | `MyStakScreen` | 1:3155 |
| 06 · Collection | `CollectionScreen` | 1:3333 |
| 06 · Saved detail | `StockDetailScreen` (fromMyStak) | 16:1012 |
| 05 · Profile hub | `ProfileScreen` | 171:995 |
| 07 · Simulate home | `SimulateScreen` | 1:3898 |
| 07 · Buy PLTR / filled | `PracticeBuySheet` (PLTR_BUY) | 1:4232, 85:895 |
| 07 · Portfolio | `SimPortfolioScreen` | 1:4496 |
| 07 · Pick detail | `PickDetailScreen` | 1:4631 |
| 07 · Sell confirm / closed | `SellConfirmSheet` / `PositionClosedSheet` | 1:4698, 73:855 |
| 07 · Leaderboard | `LeaderboardScreen` | 1:4124 |

Flow: splash → sign up (⇄ sign in) → 01 → … → 07 → 08 → 09 → Home
first run → (See Todays Pick) → Home Main; sign-in goes straight to
Home first run. The splash auto-advances to sign
up after 1200ms with a 350ms ease-out dissolve, per the file's
prototype wiring. `MainTabsShell` is the phase-3 placeholder with the
real Figma tab bar (`StakTabBar`).

## Beyond the prototype (intentional)

The Figma prototype authors every screen and transition; the build adds
a few interactions on top of it. Each is deliberate, with its source:

- Swipe between stories on the article screen — `NewsDetailScreen` is a
  `HorizontalPager` over the feed's canonical order, opened on the
  tapped story (user, 2026-08-31).
- Every news card, brief page and list row opens its own article — the
  feed is holdings-driven, so the authored Apple page is the template
  each story is served into (user, 2026-09-01).
- READ NEXT chains articles: each row opens its own article, which has
  its own READ NEXT.
- Native hero video players (ExoPlayer, in-app PiP, fullscreen) where
  the frame shows a poster + play glyph.
- The Discover save toast auto-dismisses after 2.2s.
- Collection, stock and pick detail pages serve the tapped item's data
  into the authored template — the same thing the Discover deck's
  "Learn more" already does (Codex parity audit, 2026-09-04).
- Portrait lock on phones (2026-09-04); a display 600 dp or wider
  follows the user's own rotation, auto-rotate or their lock (owner
  pick, 2026-11-16). Both are asked for in code (`StakOrientation` in
  `ui/components/StakWindow.kt`: portrait on a phone, fullUser on a
  large screen). The manifest declares `screenOrientation="nosensor"`,
  the display's natural orientation, not `portrait`: the manifest's
  value is applied before any code runs, and `portrait` turned a large
  landscape display to portrait at every cold start before the code
  could turn it back (StakTest walk, 2026-11-16). A phone's natural
  orientation is portrait, so nothing changes there, except in a car
  dock (or a desk dock before Android 14), where the platform may start
  it in the dock's rotation until the code asks for portrait (see the
  manifest comment). A large screen that is not in its natural
  rotation at launch still turns twice on Android 15 and older
  (accepted). Only the article's fullscreen video follows the sensor
  on a phone.
- The My STAK holdings store drives the collection chips' counts, the collection pages, Unsave and the stock page's saved state (Codex audit 2026-09-04); the Overview's summary copy ('Across 14 stocks', 'Six of your fourteen picks', the allocation donut and bars) stays the authored frame (user, 2026-09-04: the exact design wins). The seeded demo holds the three deck stocks, so the deck's Learn more pages open already saved; Unsave one from AI & Tech to demo the authored Save flow.

## Fonts & assets

`res/font/` carries the Sora and Geist variable TTFs (weights
instantiated per style in `ui/theme/Type.kt`) plus Squarish Sans CT.
`res/drawable-nodpi/` holds flattened Figma renders (glass ball, hero
box, tutorial cards, 12 brand circles, Google/Apple marks);
`res/drawable/` holds icon vector drawables converted from the Figma
SVGs. Tab-bar icons, chevrons and the spinner are drawn with Canvas
from the Figma vector geometry.

## Backend handoff

Everything the app shows today is local state or hand-written demo data.
The seams below are where a backend plugs in. iOS mirrors every store and
file name (see `ios/README.md`), so one API shape serves both apps.

**Local state a backend would own** (all under `app/src/main/java/com/stak/demo/`):

- `ui/Session.kt` — sign-in state, which account this is (`demoAccount`:
  Sign in = the authored demo persona, Create account = an empty account),
  the persisted profile.
- `ui/StakStore.kt` — the per-account key-value store (SharedPreferences,
  `demo.` / `new.` key prefixes) every store below persists through.
- `ui/simulate/PaperPortfolio.kt` — the paper ledger: cash, positions,
  realized sales, buy/sell (`canBuy` guards every order).
- `ui/MyStakHoldings.kt` — saved stocks and when each was saved.
- `ui/discover/DiscoverScreen.kt` (`DeckSession`) — the day's deck and
  what was swiped or saved.
- `ui/StakNotifications.kt` — inbox items and read state.
- `ui/news/NewsSaves.kt` — bookmarked stories.
- `ui/UserProfile.kt` — display name, photo, onboarding answers (brand
  picks, goal, risk), notification settings. `timeZoneId` is the device's
  IANA timezone the app sends with the session so deliveries can be
  scheduled in the user's local time (contract of 2026-08-22).

**Demo data a backend would replace:**

- `ui/news/NewsArticleFeed.kt` — stories (headline, body, media, related
  tickers) and the per-stock facts on the article card.
- `ui/mystak/Collections.kt` — the six collections and their stocks
  (price, weekly change).
- `ui/discover/StockDetailScreen.kt` — per-stock detail facts (stats,
  analyst view, news signal, next earnings date).
- `ui/simulate/PickDetailScreen.kt` — pick specs (price then / now,
  shares); `ui/simulate/LeaderboardScreen.kt` — the board rows.
- `ui/StakInsights.kt` — derives a NEW account's reads (My STAK read,
  allocation, insights) from the stores above; the demo persona keeps its
  authored copy.

**Copy limits (owner, 2026-11-15):** Go to Deck stays one hard sentence. The Home deck
banner and each deck card headline show only the first sentence of the copy they are given,
at most 48 (banner) and 80 (headline) characters; a card's tip is one line of at most 50
characters. Longer copy is cut at a word end with an ellipsis, never wrapped into a
paragraph (`ui/components/CopyLimits.kt`; iOS mirrors it in `Components/CopyLimits.swift`).
Send copy that fits: a deck that carried more text made the app cluttered and not fun to use.

**Price-move alerts (owner, 2026-11-15):** the alerts are real. While an account is signed in
with Price moves and notifications on, the app checks up to 25 of its stocks (paper positions
first, then saves in alphabetical order) when it comes back to the foreground or a sign-in opens
the tabs, at most once every five minutes, and every 30 minutes in the background (a
JobScheduler job, any network): `GET /api/daily-brief/market-status`, then
`GET /api/stock/{SYM}` per stock, where `quote.changePercent` is the move. A move at least as big
as the account's threshold (1, 3, 5 or 10 %, default 3) alerts once per stock per trading day, at
most three per check, largest first: `GET /api/stock/{SYM}/daily-move?pct=..&name=..&sentences=3`
(plus `&marketClosed=1&closeRef=..` while the market is closed) gives the one-sentence reason and
the gist, and `GET /api/news/company/{SYM}?name=..` the story (its first article that has a
headline). Each alert is a
live story (`ui/live/LiveStories.kt`, id `live-{SYM}-{yyyyMMdd}`) that joins the inbox; one found
in the background also posts to the "Price moves" channel, and its tap opens
`stak://news/live-{SYM}-{yyyyMMdd}`, the live story page. Failures stay silent and are retried at
the next check. `StakApi.BASE` (`ui/live/StakApi.kt`) is `http://10.0.2.2:3001`, the emulator's
view of a backend on the same laptop, reachable over plain http in debug builds only: replace it
with the deployed API URL. Later the backend should push instead, one data message per alert:
`{type: "price_move", symbol, changePercent, title, reason, storyId, sentAt}`, with `title` as the
app writes it ("NVDA is up 4.2% today", "NVDA closed up 4.2% Friday"), `reason` one sentence of at
most 120 characters, `storyId` the story the tap opens and `sentAt` an ISO-8601 time.

**Firebase:** `core/firebase/FirebaseModule.kt` provides `FirebaseAuth`
and `FirebaseFirestore` through Hilt, but nothing injects them yet.
`app/google-services.json` is git-ignored — use your own project's file
(template in `app/google-services.json.example`); the app builds and runs
without it.

**Live mode (shared league, owner 2026-11-16):** one account system and one leaderboard for the website and both
apps. The app reaches the website's Firebase project through Firebase Auth's REST API (no SDK, no new dependency) and
the STAK API's `/api/league/*` routes. It is off unless the git-ignored file `app/src/main/assets/stak_live.json`
exists:

```json
{ "firebaseApiKey": "...", "firebaseProjectId": "...", "firebaseAuthDomain": "...", "apiBaseUrl": "http://10.0.2.2:3001" }
```

Write it from `frontend/.env` (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_AUTH_DOMAIN`,
`VITE_API_BASE_URL`), with the repository's `scripts/gen-live-config.mjs` where it exists or by hand. Never commit it
(`android/.gitignore` lists it). `apiBaseUrl` is the API origin with no trailing slash: `http://10.0.2.2:3001` reaches
the laptop's own backend from the emulator in debug builds (the debug network config); a release build needs the
deployed https API. `StakApi` (the price-move alerts) reads the same `apiBaseUrl` when the file is there (decision
O12). Without the file the app behaves exactly as before on every path.

With the file: Create account makes a website account and sends Firebase's verification link (the verification page
asks whether the link was opened instead of taking a code, and asks again by itself when the app returns to the
front); Sign in signs in to a website account, except the reserved demo pair (`nedu@stak.app` / `demo1234`) and the
Google and Apple pills, which open the persona offline on its authored board; Forgot password sends Firebase's reset
email. The session and its tokens live in the private preferences file `stak_auth.xml`, which both backup rule files
exclude; the sign-up a verification page waits on is kept there too, so an onboarding closed on that page and reopened
still finishes as the live account. A live account's practice trades fill on the server at the real price (`POST /api/league/orders`; one order
id per ticket, sent again by Try again, never retried by itself on 409/429/503); Simulate, the portfolio, the pick
pages and Profile read the server's ledger (`GET /api/league/me`); the Leaderboard shows the server's This week
(trailing 7 days) and All time boards with names and photos (`GET /api/league/leaderboard`); a new account's name and
photo go to `PUT /api/league/me/profile` and `/photo`; Delete account deletes the server account first
(`DELETE /api/me`) and wipes the phone only once the server has deleted it - by its answer, or, when the answer was
lost, by the next token refresh finding the account gone; a failed delete leaves the account signed in and says so
under the button. Code: `ui/live/LiveConfig.kt`, `FirebaseAuthRest.kt`, `FirebaseAuthErrors.kt`, `AuthSession.kt`,
`LiveAuth.kt`, `LiveAuthRules.kt` (what the auth pages decide, as pure functions), `LeagueApi.kt`, `LeagueContract.kt`,
`League.kt`, `LiveJson.kt`, `LiveHttp.kt`;
`ui/simulate/LiveLeaderboardScreen.kt`, `ui/onboarding/LiveEmailVerificationScreen.kt`. JVM tests for the pure parts:
`app/src/test/java/com/stak/demo/ui/live/`.
