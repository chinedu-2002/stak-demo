# STAK backend

Express + TypeScript API (`npm run dev`, `npm test`), deployed to Cloud Run by `cloudbuild.yaml`.

## League API (`/api/league`, contract v1)

One practice competition shared by the website's League and the apps' Simulate ranking. Every
practice order fills on the server at a real Finnhub price (clients never send a price). Boards rank
percentage return, not dollar size: **This week** is the trailing 7 days, plus **All time**. Everyone
starts with the same $10,000 of paper cash.

Requests and responses are JSON. Every route needs `Authorization: Bearer <Firebase ID token>` (the
existing `authMiddleware`; unverified password accounts get 403 `email_not_verified`), except the
public photo route and the internal routes.

| Route | What it does |
|---|---|
| `GET /api/league/me` | The caller's summary (cash, value, all-time and trailing-week return, ranks), positions valued at quotes at most 60 s old, the 20 latest sells, and the market session. `joined: false` until the first order; this GET never writes. |
| `GET /api/league/me/trades?limit=50&cursor=…` | The caller's fills, newest first (`limit` 1-100, opaque `nextCursor`). |
| `POST /api/league/orders` | `{clientOrderId, side: "buy", symbol, amount}` or `{clientOrderId, side: "sell", symbol, portion}` (1 = All, 0.5 = Half) or `{…, amount}` (dollars). Fills at a quote at most 15 s old, in the regular US session only. Retrying with the same `clientOrderId` replays the first result instead of filling twice. |
| `GET /api/league/leaderboard?period=week\|allTime&top=5&around=1` | The top rows, the rows around the caller and the caller's own row (`rank`, `rankChange` since the last close, `provisional` when they traded after the cached board). Players with no trades are never ranked. |
| `PUT /api/league/me/profile` | `{displayName}`: 1-40 letters, digits, spaces, `.` `'` `-`. Written to Firebase Auth and `users/{uid}`; boards show "First L." |
| `PUT /api/league/me/photo`, `DELETE /api/league/me/photo` | `{contentType: "image/jpeg" \| "image/png", data: <base64>}`, at most 300,000 bytes and 1024 px a side; EXIF/GPS, text and other metadata, embedded thumbnails and private chunks are stripped, the colour profile stays, and nothing after the end of the image is stored (see **Photos** below). |
| `GET /api/league/photos/:photoId` | Public image bytes (`Cache-Control: immutable`), so `<img>`, Coil and `AsyncImage` load them directly. |
| `DELETE /api/me` | Deletes the caller's whole account (owner decision O9): first the tombstone `deletedAccounts/{uid}`, then the league data, then `users/{uid}` and the account's Playground questions (`playgroundCache/{uid}_{dayKey}`), then the Firebase Auth user. Answers 204 with no body, also when sent again. The only route that deletes a player's league data. See **Deleting an account** below. |
| `POST /api/league/internal/snapshot` | Header `x-admin-secret`. `{kind: "auto" \| "intraday" \| "close"}`, for Cloud Scheduler. |
| `POST /api/league/internal/players/:id/moderate` | Header `x-admin-secret`. `{hidden, clearPhoto, nameOverride}` by public player id. `hidden: true` takes the player off the stored boards at once; a new name or a cleared photo shows from the next snapshot (run one with the route above). |

Errors are `{"error": "<log message>", "code": "<code>", …extra}`: 400 `invalid_request` / `invalid_symbol` /
`invalid_amount` / `invalid_portion` / `invalid_period` / `invalid_name` / `invalid_photo`; 404 `not_found`;
409 `insufficient_cash` / `not_held` / `insufficient_value` / `market_closed` (with `nextOpen`); 413
`photo_too_large`; 429 `order_limit` / `name_change_limit` / `photo_limit`; 503 `quote_unavailable`; 500
`internal`. Two upstream answers have no `code`: authMiddleware's 401 and the rate limiter's plain 429.
A deleted account's 401 has one, `account_deleted` (see **A deleted account's token**).
Nothing is written when an order is refused.

**Orders and retries**: an order that is stored always answers 200, even when the standing after it
cannot be read (the answer then values the account at the fill's quote and its last fill prices, with the
ranks `null` until the next read). So an error with one of the codes above means nothing was written. A
500, or a 502/503/504 that carries no code, says nothing about the order: a client that confirms again
must send the same `clientOrderId`, and the server replays the first fill or fills it once.

**No league-only delete**: there is no `DELETE /api/league/me` (removed 2026-11-16). It let a player wipe
a losing record and start again at $10,000, which the ranking must not allow, and no client called it. The
path answers 404 `not_found`, like any path no league route serves, and nothing is deleted. A player's
league data goes only with the whole account (`DELETE /api/me`).

**A deleted account's token**: `authMiddleware` accepts an ID token until it expires, up to an hour after
`DELETE /api/me` (a website left open in a tab). Such a token cannot bring the account back (owner,
2026-11-21; `src/services/deletedAccounts.ts`): `DELETE /api/me` first writes the server-only tombstone
`deletedAccounts/{uid}` = `{ deletedAt }` (nothing else; the uid is the document id), and every route that
writes for the caller runs `rejectDeletedAccount` after `authMiddleware`. A caller with a tombstone gets

    HTTP 401, Content-Type: application/json
    {"error":"Account deleted","code":"account_deleted"}

and the route does not run, so nothing is created, changed or added for that uid: not `users/{uid}`, not
`sessions`, `swipes` or `events`, not league data, not a per-user cache entry. Clients sign out on it; a
fresh token does not help. The routes checked: `GET /api/me` (it creates `users/{uid}` and logs a session),
`PUT /api/me`, `PUT /api/me/stak`, `/passed`, `/intel-state`, `/deck-order`, `POST /api/me/swipes/increment`,
`POST /api/swipe`, `POST /api/swipe/event`, `POST /api/playground/generate`, `GET /api/daily-brief` and
`GET /api/daily-brief/generated-lesson` (each writes a per-user cache entry), `POST /api/league/orders`,
`PUT /api/league/me/profile`, `PUT` and `DELETE /api/league/me/photo`. Not checked: `DELETE /api/me` (so it
can always run again), the read-only GETs (they write nothing and answer as for an empty account), and
`GET /api/daily-brief/featured-lesson` (the same for everyone). The check reads the tombstone through a
per-instance cache: a "deleted" answer is kept for the process's life (a new account always gets a new
uid), an "alive" answer for 60 s (`ALIVE_CACHE_MS`), and concurrent checks share one read, so most requests
cost no extra read. The instance that ran the delete refuses at once; another instance that answered the
same account in the minute before the delete refuses once its alive answer expires, so for at most 60 s
a write sent there can still land (set `ALIVE_CACHE_MS` to 0 to read on every write). A request that
passed the check just before the tombstone was written can still finish. When the tombstone cannot be
read, the request answers 500 `internal` and writes nothing. Beside it, the league still will not start a
new account for a caller whose Firebase user no longer exists (a user deleted in the Console has no
tombstone): a first order, name or photo answers `authMiddleware`'s own 401.

**Environment** (names only, values live in `.env` / Cloud Run):
- `FINNHUB_API_KEY` (`_2`, `_3`): required for fills and boards. Without it orders answer 503 `quote_unavailable` and boards stay as they were, flagged `stale`; no price is ever made up.
- `ADMIN_SECRET`: the internal routes.
- `PUBLIC_API_BASE_URL`: the deployed API origin, used for the photo URL stored in Firebase Auth (defaults to the request origin).
- `LEAGUE_SNAPSHOTS=on|off`: in-process snapshots (cron, boot catch-up, refresh-on-read) default on only when `NODE_ENV=production`, because they write to whichever Firestore the credentials point at.

**Snapshots**: every 15 minutes from 09:30 to 16:00 ET and a 16:10 ET close on trading days, from three
layers: node-cron in the deployed process (best effort, Cloud Run idles), a refresh started by a read of a
stale board, and Cloud Scheduler calling the internal route (the only layer that guarantees the close
with no traffic). A Firestore lease keeps runs single-flight across instances, and an in-process guard
keeps two runs on one instance apart.

**This week's base**: a player's close value on the base day (the latest trading day on or before 7
calendar days ago). If that close was never recorded (the close job missed the day), their latest
earlier close is used; a player with no close before the base day joined later, so their week runs from
the $10,000 start.

**Limits** (the in-memory ones are per instance): per player 60 reads, 10 orders and 10 profile/photo
writes a minute (`DELETE /api/me` has its own 10 a minute); in Firestore, 200 orders per ET day, 10 name
changes per day and 6 photo changes an hour.

**Photos** (`src/services/league/photos.ts`): a marker walk, no image library. It takes bytes out and adds
none, so the picture is stored as its encoder wrote it; a player's photo is public, so what is kept is the
picture and what changes how it is drawn. JPEG, before the first scan: of APP0 only a JFIF header stays,
stored as its 16-byte header alone, saying a thumbnail of 0 by 0, because a thumbnail can show the picture
as it was before a crop (the one place bytes are rewritten: its length and its two size bytes; its version,
units and densities stay); every other APP0 goes (a JFXX thumbnail, CIFF, AVI1, anything else). The ICC
colour profile stays: every APP2 segment that starts with `ICC_PROFILE\0`, all its parts, in the order they
come (without it a Display P3 photo from an iPhone looks duller on the board). Every other APP1-APP15
segment and every COM segment goes (EXIF, GPS, XMP, IPTC, MPF, FlashPix, Adobe). From the first scan on,
every APPn and COM segment between the scans of a progressive file goes (the scans, their tables and
headers stay; an ICC part there goes too), and so does everything after the end-of-image marker (a second
picture, a video, a camera's trailer). A JPEG with no scan (a frame header gives it a size, and there is no
picture) answers 400 `invalid_photo` (`reason: "decode"`). A file that stops after its first scan header and
before its end-of-image marker is kept up to the cut, less a marker or segment the cut went through, and no
marker is made up. Past the first scan, a segment length under 2 or a second start-of-image marker answers
400 `invalid_photo` (`reason: "decode"`). PNG: only the critical chunks (`IHDR`, `PLTE`, `IDAT`, `IEND`)
and the ones that change how the picture is drawn (`tRNS`, `gAMA`, `cHRM`, `sRGB`, `iCCP`, `sBIT`, `bKGD`,
`pHYs`, and the third edition's colour space and HDR levels `cICP`, `mDCV`, `cLLI`) stay, in order; every other chunk goes (text, `eXIf`, `tIME`, `hIST`, `sPLT`, private chunks, an
animation's frames: an animated PNG is stored as its still default image), nothing after `IEND` is kept, and
a PNG with no `IDAT` chunk answers 400 `invalid_photo` (`reason: "decode"`).

**Deleting an account** (`DELETE /api/me`, `src/services/accountDeletion.ts`): for a verified signed-in
user, first the tombstone `deletedAccounts/{uid}` = `{ deletedAt }` (`src/services/deletedAccounts.ts`;
from then on no route writes for the account, see **A deleted account's token**; when it cannot be
written the request answers 500 `internal` and nothing is deleted; a repeat keeps the first one), then, in
this order: the league data (`leagueAccounts/{uid}` and the player's rows on both stored boards,
then the account's `trades` and `daily` subcollections, then the user's `leaguePhotos`), `users/{uid}`
with anything stored under it and then the account's Playground questions
(`playgroundCache/{uid}_{dayKey}`, below), and last the Firebase Auth user (Admin SDK, so no recent
sign-in is needed). It answers 204 with no body. Every step is idempotent, and a failed step answers 500 `internal`
before the next step starts, so the Auth user (the caller's way back in) goes last: sending the request
again passes over what is already gone and finishes the rest. A repeat with the same ID token (valid for
up to an hour after it was issued, even once its user is gone) answers 204 too. Limited to 10 a minute
per player, plus the per-IP limit every `/api/me` route has. Logs name the failed step and the error code
only, never the uid, the email or an error message. A delete that stopped part-way leaves the account
taking no writes until a repeat finishes it. Activity records keyed by uid (`sessions`, `swipes`,
`events`) are not deleted: they stay in the database with the deleted account's id (owner, 2026-11-21:
"no it should be store in STAk database", then "Keep, still linked"). The privacy policy and Google
Play's Data safety form must say so (owner action).

The Playground questions are not one of those records: `src/routes/playground.ts` keeps the questions it
generated for an account in `playgroundCache/{uid}_{dayKey}`, one document per day, and they go with the
profile (lead ruling D16, 2026-11-21; finish brief 4b, B10). The delete asks for the document ids from
`{uid}_` up to, not including, `` {uid}` `` (U+0060, the character after `_`), which are exactly the ids
that start with `{uid}_`: ids only, 450 a page and a batch, each query starting after the last page's last
id. An id is deleted only when what follows `{uid}_` is a day key as `playground.ts` makes it (letters,
digits and `-`, never `_`), so another account whose uid begins with this uid, with or without `_`, keeps
its own. No index is needed, and a repeat costs one empty query. A generation already under way when the
delete starts can still store that day's document after it (see **A deleted account's token**); a repeat
removes it. The questions' copies in the shared cache (Redis or memory) are not deleted: they expire within
24 hours, and `POST /api/playground/generate` answers a deleted account 401 `account_deleted`.

**Leaving the board** (`src/services/league/store.ts`): a deleted player (`DELETE /api/me`) and a
player hidden by moderation leave the stored boards at once, not at the next snapshot, which after
Friday's close would be Monday's first run. One transaction deletes the account doc, removes the
player's row from both boards, closes the gap in the ranks and gives the boards a new version, so every
instance reloads them within 30 s (the instance that did it, at once); the valuation (`asOf`, returns) is
untouched. A snapshot that was already valuing the player cannot put them back: the removal is counted in
`leagueMeta/jobs.removals`, the snapshot writes its boards in a transaction that reads that count first,
and when it has moved the run drops whoever has left and writes again. At the close, a player's close
values and their `daily` doc are one write that fails when the account is gone, and the delete removes
the account doc before what is under it, so no `daily` doc is left under a deleted account.

**Firestore** (server-only; the Console rules must deny clients these paths): `leagueAccounts/{uid}`
(+ `trades/{clientOrderId}`, `daily/{dayKey}`), `leagueBoards/{week|allTime}` (+ `pages/{n}`, 500 rows
each), `leaguePhotos`, `leaguePrices`, `leagueSymbolCloses`, `leagueMeta/jobs`, and `deletedAccounts/{uid}`
(the tombstones). No composite index is needed.

Code: `src/routes/league.ts` and `src/services/league/`; tests in `src/routes/__tests__/league.unit.test.ts`
and `src/services/__tests__/league*.unit.test.ts` (Firestore, Auth and quotes faked, no network).
`DELETE /api/me` lives in `src/routes/me.ts` and `src/services/accountDeletion.ts`, tested in
`src/routes/__tests__/meDelete.unit.test.ts` (the same fakes, through the real `authMiddleware`). The
tombstone and the check live in `src/services/deletedAccounts.ts`, tested in
`src/services/__tests__/deletedAccounts.unit.test.ts` (the cache) and
`src/routes/__tests__/deletedAccount.unit.test.ts` (every checked route, through the real routers and
`authMiddleware`).
