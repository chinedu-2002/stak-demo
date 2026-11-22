# STAK iOS (SwiftUI)

Native SwiftUI sibling of the `android/` Kotlin/Compose app — same Figma
frames, same flow, equal design fidelity. Written from the CHINEDU Figma
file (`vB8TOvR1WyyXEKVZ8frstU`, section "01 · Onboarding & Auth", node
1:178) with the Android build as the reference implementation
(1 Figma px = 1 pt; screens are stateless views + callbacks wired in
`RootFlowView`).

## Opening the project (on the Mac)

The Swift sources, asset catalog, fonts and Info.plist are all committed;
only the `.xcodeproj` needs generating. Two options:

**Option A — XcodeGen (recommended):**

```sh
brew install xcodegen
cd ios
xcodegen generate
open StakDemo.xcodeproj
```

**Option B — manual:** create a new iOS App project in Xcode named
`StakDemo` inside `ios/` (SwiftUI, iOS 17), delete its template
`ContentView.swift`/`Assets.xcassets`, then drag the `StakDemo/` folder in
(create groups), and point the target's Info.plist setting at
`StakDemo/Info.plist`.

Then build & run — no third-party dependencies.

## Project layout

Mirrors the `android/` package layout one-to-one so engineers can hop
between the two codebases:

| ios/StakDemo/ | android/ …/com/stak/demo/ | Contents |
|---|---|---|
| `StakDemoApp.swift` | `StakApp.kt` / `MainActivity.kt` | App entry |
| `RootFlowView.swift` | `navigation/StakNavHost.kt` + `StakRoutes.kt` | Flow routing |
| `MainTabsView.swift` | `MainTabsShell` (in `StakNavHost.kt`) | Tab shell placeholder |
| `Theme/` | `ui/theme/` | Color + font tokens |
| `Components/` | `ui/components/` | Shared chrome (tab bar) |
| `Onboarding/` | `ui/onboarding/` | The 12 flow screens + `AuthKit` |
| `Assets.xcassets` / `Resources/Fonts` | `res/drawable*` / `res/font` | Exports + fonts |

Asset naming convention: an iOS asset is the PascalCase of its Android
res name (`brand_apple` ↔ `BrandApple`, `ic_google_g` ↔ `IcGoogleG`,
`splash_glass_ball` ↔ `SplashGlassBall`), so any export lives under the
same words on both platforms.

## Screen inventory (CHINEDU node IDs)

| Screen | View | Node |
|---|---|---|
| 00 Splash | `SplashView` | 1:926 |
| 01 Welcome | `IntroView` | 1:179 |
| 02 Brand picks | `BrandPicksView` | 1:232 |
| 03 Swipe tutorial | `SwipeTutorialView` | 1:344 |
| 04 Goal matrix | `GoalView` (`MatrixQuizView`) | 1:498 |
| 05 Risk matrix | `RiskView` (`MatrixQuizView`) | 1:569 |
| 06 Preparing deck | `PreparingDeckView` | 1:634 |
| 07 Taste reveal | `TasteRevealView` | 1:687 |
| 08 Permissions | `PermissionsView` | 1:749 |
| 09 Profile setup | `ProfileSetupView` | 1:793 |
| Auth · Sign up | `CreateAccountView` | 1:830 |
| Auth · Sign in | `SignInView` | 1:879 |

Flow: splash → sign up (⇄ sign in) → 01 → … → 07 → 08 → 09 → tab shell
(sign-in goes straight to the shell). The splash auto-advances to sign
up after 1200ms with a 350ms ease-out dissolve, per the file's
prototype wiring. `MainTabsView` is the phase-3 placeholder with the
real Figma tab bar (`StakTabBar`).

## Fonts

`Resources/Fonts/` carries static instances (Light/Regular/Medium/
SemiBold/Bold) cut from the same Sora and Geist variable TTFs the Android
app bundles — Sora's variable file has no per-instance PostScript names,
which iOS needs, hence the static cuts. PostScript names are
`Sora-SemiBold`, `Geist-Medium`, etc. (see `Theme/StakFonts.swift`), all
registered in Info.plist `UIAppFonts`. Squarish Sans CT ships as-is —
`SquarishSansCT.ttf` / `SquarishSansCT-SC.ttf` (PostScript names
`SquarishSansCTRegular` / `SquarishSansCTRegularSC`).

## Assets

`Assets.xcassets` mirrors the Android `res/` exports: flattened Figma
renders (glass ball, hero box, tutorial cards, 12 brand circles,
Google/Apple marks) plus the icon SVGs (back chevron, goal/risk glyphs,
STAK logo mark) with vector data preserved. Tab-bar icons, chevrons,
spinner and the 42x24 toggle are drawn in code from the Figma geometry,
same as the Android Canvas ports.

## Beyond the prototype (intentional)

Behavior that is not wired in the CHINEDU prototype but is deliberate
in both apps (the authored frames themselves are untouched):

- Swipe between stories on the article screen — the fixed top bar stays
  put while the article pages ride a horizontal pager (user, 2026-08-31).
- Every news card, brief page and list row opens its article; the feed is
  holdings-driven (user, 2026-09-01).
- READ NEXT chains articles — each row pushes the next story's article.
- Native hero video players (AVKit) on the article hero.
- The Discover save toast auto-dismisses after 2.2s.
- Collection, stock and pick detail pages serve the tapped item's data
  into the authored template, the way the Discover deck's "Learn more"
  already serves the tapped stock (Codex parity audit 2026-09-04).
- Portrait lock: the design is a fixed 390x844 portrait artboard (2026-09-04).
- The My STAK holdings store drives the collection chips' counts, the collection pages, Unsave and the stock page's saved state (Codex audit 2026-09-04); the Overview's summary copy ('Across 14 stocks', 'Six of your fourteen picks', the allocation donut and bars) stays the authored frame (user, 2026-09-04: the exact design wins). The seeded demo holds the three deck stocks, so the deck's Learn more pages open already saved; Unsave one from AI & Tech to demo the authored Save flow.

## Backend handoff

Everything the app shows today is local state or hand-written demo data.
The seams below are where a backend plugs in. Android mirrors every store
and file name (see `android/README.md`), so one API shape serves both apps.

**Local state a backend would own** (all under `StakDemo/`):

- `Session.swift` — sign-in state, which account this is (`demoAccount`:
  Sign in = the authored demo persona, Create account = an empty account),
  the persisted profile.
- `StakStore.swift` — the per-account key-value store (UserDefaults,
  `demo.` / `new.` key prefixes) every store below persists through.
- `Simulate/PaperPortfolio.swift` — the paper ledger: cash, positions,
  realized sales, buy/sell (`canBuy` guards every order).
- `MyStakHoldings.swift` — saved stocks and when each was saved.
- `Discover/DiscoverView.swift` (`DeckSession`) — the day's deck and what
  was swiped or saved.
- `StakNotifications.swift` — inbox items and read state.
- `News/NewsSaves.swift` — bookmarked stories.
- `UserProfile.swift` — display name, photo, onboarding answers (brand
  picks, goal, risk), notification settings. The device's IANA timezone is
  sent with the session so deliveries can be scheduled in the user's local
  time (contract of 2026-08-22).

**Demo data a backend would replace:**

- `News/NewsArticleFeed.swift` — stories (headline, body, media, related
  tickers) and the per-stock facts on the article card.
- `MyStak/Collections.swift` — the six collections and their stocks
  (price, weekly change).
- `Discover/StockDetailView.swift` — per-stock detail facts (stats,
  analyst view, news signal, next earnings date).
- `Simulate/PickDetailView.swift` — pick specs (price then / now,
  shares); `Simulate/LeaderboardView.swift` — the board rows.
- `StakInsights.swift` — derives a NEW account's reads (My STAK read,
  allocation, insights) from the stores above; the demo persona keeps its
  authored copy.

**Copy limits (owner, 2026-11-15):** Go to Deck stays one hard sentence. The Home deck
banner and each deck card headline show only the first sentence of the copy they are given,
at most 48 (banner) and 80 (headline) characters; a card's tip is one line of at most 50
characters. Longer copy is cut at a word end with an ellipsis, never wrapped into a
paragraph (`Components/CopyLimits.swift`; Android mirrors it in `ui/components/CopyLimits.kt`).
Send copy that fits: a deck that carried more text made the app cluttered and not fun to use.

**Price-move alerts (owner, 2026-11-15):** the alerts are real market events, read from the STAK backend.
Until the backend pushes them, the app polls it itself (`Live/PriceMoves.swift`, `Live/StakApi.swift`;
`StakApi.base` is the live config file's `apiBaseUrl` (Live mode, below), else `http://localhost:3001` - the Mac's
backend as the Simulator sees it, let through by `NSAllowsLocalNetworking`). A check reads `GET /api/daily-brief/market-status` and
`GET /api/stock/{SYM}` for the stocks the user holds on paper and has saved (at most 25: paper positions first, then saves in
alphabetical order). Every move of at least
the user's threshold (`priceThreshold`, 3% by default) that has not been alerted that trading day becomes an
alert, at most three a check, the largest first: `GET /api/stock/{SYM}/daily-move?pct=&name=&sentences=3` (plus
`marketClosed=1&closeRef=` after the close) gives the reason (the first bullet, else the explanation's first
sentence: one sentence of at most 120 characters; a line that only restates the move becomes "One of your picks
is moving. Tap to see why.") and the gist, and the first article of `GET /api/news/company/{SYM}?name=` that has
a headline is the story; when either call fails there is no alert, and the next check asks again. In the
foreground those two calls wait up to 40 s for an answer, as on Android; a background refresh keeps every call
within 25 s, since iOS gives it about 30 s in all. Each alert is kept per account
as a live story (id `live-{SYM}-{yyyyMMdd}`, the newest 20 for three days), joins the inbox and opens its own
story page. Checks run when the app comes to the foreground or a sign-in opens the tabs (inbox only; at most once
every five minutes) and as a background app refresh
(`com.stak.demo.pricemoves`; Info.plist `UIBackgroundModes` `fetch` and `BGTaskSchedulerPermittedIdentifiers`),
which also posts the phone notification; network failures are silent. Later the backend should push instead:
an APNs alert whose title and body are the alert's title and reason, carrying
`{type:"price_move", symbol, changePercent, title, reason, storyId, sentAt}` (`storyId` a live story or News
story id, opened through `stak://news/{storyId}`; `sentAt` ISO-8601), once per stock per trading day and only
for moves of at least the user's threshold. Push needs the Push Notifications capability (an entitlements file
with `aps-environment`, through `project.yml`) and `registerForRemoteNotifications`: the owner's call. One
contract serves both apps: Android polls the same routes and takes the same payload.

**Firebase:** the app carries no Firebase SDK and no Swift package, and needs none for what it does today. In Live
mode (below) it reaches the website's Firebase project through Firebase Auth's REST API
(`Live/FirebaseAuthRest.swift`: sign-up, sign-in, the verification and reset emails, token refresh) and everything
else through the STAK API; without the live config file nothing of Firebase runs. Android does the same (its Hilt
module for `FirebaseAuth` and `FirebaseFirestore` is still injected nowhere). Adding the Firebase iOS SDK - a Swift
package in `project.yml`, for push or for Google and Apple sign-in, say - would be a new decision for the owner; it
is not a pending step.

**Live mode (shared league, owner 2026-11-16):** one account system and one leaderboard for the website and both
apps. The app reaches the website's Firebase project through Firebase Auth's REST API (no SDK, no package) and the
STAK API's `/api/league/*` routes. It is off unless the git-ignored file `StakDemo/Resources/StakLive.json` exists:

```json
{ "firebaseApiKey": "...", "firebaseProjectId": "...", "firebaseAuthDomain": "...", "apiBaseUrl": "http://localhost:3001" }
```

Write it from `frontend/.env` (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_AUTH_DOMAIN`,
`VITE_API_BASE_URL`), with the repository's `scripts/gen-live-config.mjs` where it exists or by hand, then run
`xcodegen generate` so the file is bundled. Never commit it (`ios/.gitignore` lists it). `apiBaseUrl` is the API
origin with no trailing slash: `http://localhost:3001` reaches the Mac's own backend from the Simulator
(`NSAllowsLocalNetworking`); a phone needs the deployed https API. Without the file the app behaves exactly as
before on every path.

With the file: Create account makes a website account and sends Firebase's verification link (the verification page
asks whether the link was opened instead of taking a code); Sign in signs in to a website account, except the
reserved demo pair (`nedu@stak.app` / `demo1234`) and the Google and Apple pills, which open the persona offline on
its authored board; Forgot password sends Firebase's reset email. Tokens live in the Keychain (service
`com.stak.demo.auth`), the uid and expiry in UserDefaults (`stak.auth.*`), and beside them the account a verification
page waits on, so an onboarding closed on that page or after it still finishes as the live account. A uid whose
Keychain item is gone (a phone set up from another phone's backup: UserDefaults move, a this-device-only item does
not) ends the session at its first call, on the Sign in page. A returning account the website knows by no name reads
"STAK User", the website's own fallback, never the persona's name, and that name is never sent back as a chosen one.
A live account's
practice trades fill on
the server at the real price (`POST /api/league/orders`); Simulate, the portfolio, the pick pages and Profile read
the server's ledger (`GET /api/league/me`); the Leaderboard shows the server's This week (trailing 7 days) and All
time boards with names and photos (`GET /api/league/leaderboard`), and a new account's name and photo go to
`PUT /api/league/me/profile` and `/photo`. The owner's rulings of 2026-11-16: orders fill only while the US market
is open (no extended hours), and a closed market's refusal reads "The market is closed. Orders open at 9:30 ET." on
the failed sheet, which a refused sell shows too; a rank drop reads "▼ N spots" in the down red; the verification
page checks again whenever the app returns to the foreground; Delete account calls `DELETE /api/me` first and wipes
the phone only when it succeeds (a failure says so and keeps the account; when the call's answer was lost and a
later token refresh says `USER_NOT_FOUND`, the account is gone and the phone finishes the wipe), and its confirmation
for a live account reads "This deletes your STAK account everywhere: this phone, the website and the leaderboard.
It can’t be undone."; Check your email states no lifetime for a live reset link ("We sent a reset link to
{email}." - Firebase publishes none), while the persona and a local account keep the authored 15-minute line and
send nothing; the price-move checks read the same `apiBaseUrl`. `PrivacyInfo.xcprivacy` declares what live mode
sends about the user (email address, name, photo, user id, and - as gameplay content - the practice trades and
league standing kept against the account: linked, app functionality, no tracking); the App Store privacy labels in
App Store Connect must say the same and are the owner's to update.
Code: `Live/LiveConfig.swift`, `Live/FirebaseAuthRest.swift`,
`Live/AuthSession.swift`, `Live/LiveAuth.swift`, `Live/LeagueApi.swift`, `Live/League.swift`,
`Simulate/LiveLeaderboardView.swift`, `Onboarding/LiveEmailVerificationView.swift`.
