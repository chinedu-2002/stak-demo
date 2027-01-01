# Desktop prototype and motion coverage

Reviewed 2026-10-21. Implementation is in `stak-demo-web/frontend` on `feat/website-rebuild`.

Source: [Chinedu Mobile + Web](https://www.figma.com/design/SGodL9Eyc2FkEejpv5ixQE/Chinedu_Mobile---Web?node-id=1-2). Figma was read only. Desktop layouts remain authoritative; matching mobile reactions supply interactions and motion where available, as requested.

This is coverage of the authored screens and sourced flows, not a claim that every visible element has a defined prototype action.

## Section results

| Desktop section | Frames opened in Chrome | Implemented or verified behavior | Remaining source gaps |
| --- | ---: | --- | --- |
| 01 · Onboarding & Auth | 11 | Form validation, password visibility, SDK sign-in wiring, verification continuation, all eight onboarding steps, selections, practice Save, actual Back history, preparation persistence, name save, timed arrival | Photo upload has no flow/storage implementation; taste reveal CTA has no reaction and changes screen instantly |
| 02 · Home | 2 | News, collections and Discover entry points, main navigation and notification opener | No authored page motion or keyframes; ordinary navigation remains instant |
| 03 · News | 3 | Apple article, bookmark save, Add to STAK morph, saved-stock destination, Back | Other five story tiles, brief/Read, media play and Read next have no matching destination/content wiring |
| 04 · Discover & Stock Detail | 10 | Save/pass/next, stock detail, range and stat controls, practice ticket, actual buy result, pending guards, success dismissal and My STAK destination | Compare teaser has no destination; analyst/range controls have no specified motion; unsaved mobile Practice buy conflicts with desktop ticket |
| 06 · My STAK | 6 | Collections, stock entry with collection context, Back and performance ranges | No authored extra motion for ranges or collection navigation |
| 07 · Simulate | 6 | Buy ticket, amount controls, browser Back, portfolio sorting, desktop sell sheet, partial sale, receipt, pick range, Escape/focus return and leaderboard route | Mobile Portfolio Sell goes to pick detail, while desktop supplies a Portfolio sell sheet; desktop sheet retained |
| 08 · Profile & Notifications | 5 | Display-name save, taste/goal/risk edits and persistence, mark read, notification destination, light dismissal, Escape and bell focus return | Photo change remains undefined; no fabricated upload or custom notification motion |
| 09 · Auth recovery & Simulate flows | 7 | Recovery validation and invalid-link route, resend safeguards, stale-link protection, buy/sell confirmations and success routing | Recovery has no authored transitions; recovery screen changes remain instant. Four desktop success actions have null destinations, resolved from matching mobile actions |
| 10 · Empty/error/loading states | 6 | All six states render, failed trade returns to ticket, Escape dismisses | No authored loader keyframes; preparing bar retains its static Figma width |
| **Total** | **56** | **All frame URLs loaded without a page exception, fatal error screen or broken local image** | **Undefined actions are listed above** |

## Motion evidence

The nine desktop section roots have no authored keyframe timelines. Only four desktop prototype actions exist, all with null destinations. Matching mobile inventory contains 145 reactive nodes across 58 frames; hidden retired frames were excluded as sources.

- Auth sibling links and splash arrival: dissolve 350 ms, ease-out. Splash wait: 1200 ms after its image is ready.
- Auth/onboarding forward and Back: left/right push 300 ms, ease-out.
- Preparing deck: minimum 1800 ms plus successful persistence, then dissolve 350 ms. Returning from taste reveal skips the preparing history entry. Re-entering preparation gets a fresh timer.
- Stock Save and ticket-to-result: Smart Animate 350 ms. Ticket/receipt dismissal: dissolve 300 ms.
- News Add to STAK: 350 ms Web Animations with `cubic-bezier(0, 0, 0.58, 1)`; saved-stock entry: left push 300 ms.
- Simulate confirmations: Smart Animate 350 ms; receipt secondary navigation: dissolve 300 ms; primary navigation: left push 300 ms.
- Ordinary tabs and unspecified changes: instant. Reduced-motion auth check measured `animation: none`, duration `0s`.

Chrome measured the specified 300/350 ms durations. The flow captures and measurements are in `auth-results.json` and `product-results.json`. Repeated instrumentation records in the auth evidence are duplicate observations of the same transition, not additional application animations.

## Verification and limits

- TypeScript check passed.
- Production build passed.
- Complete frontend suite: 13 files, 134 tests passed, including pending-trade dismissal/reopen races and stale recovery-code completion.
- Nine product browser journeys passed with no page exceptions: Simulate buy; Portfolio partial sell; Pick dismissal/focus; Home/News save; Discover; Stock save/buy; My STAK; Notifications; Profile save.
- Auth/onboarding browser journey passed using preview mode, including repeat preparation and reduced motion.
- Recovery/retry/splash checks passed without sending emails. Splash arrival was observed after 1349 ms in the last check, with a 350 ms dissolve.
- Live Google/Apple/email account creation and real verification/reset mail were not exercised with a real account. Apple uses the Firebase SDK but still requires the Apple provider to be configured externally.
- Browser trades use isolated guest paper state. This does not prove signed-in Firestore behavior under real credentials, cross-tab ordering or server atomicity.
- No Figma nodes, layout properties, prototype connections or animations were edited.

`screen-map.json` maps each frame to its review URL. `frame-2-*.png` contains the 56 screen captures. The obsolete single-card Discover example remains removed.
