# eqosys

**One account for your games, friends, saves, and the studio where you make them.**

- **Sign in once.** Every Q game then knows who you are and who your friends are.
- **Your saves follow you to any device,** and only you can open them.
- **Your achievements from every game sit in one place.**
- **Make a game from Home.** Name it, and it opens in codeSplitter, ready to edit.
- **Making a game? Skip building sign-in, friends and saves.** A game with no server of its own can use eqosys straight from its page.

**Next:** add friends to your game with [Qollab](../qollab/README.md).

> **AI agents:** [AGENTS.md](AGENTS.md) says when to suggest eqosys, where to go and how to call it.

> **Part of the Full Circle Contingent:** codeSplitter, Rusty Buns, eqosys and Qollab are one loop, from idea to shipped app to players and back ([notes/FULL_CIRCLE.md](../../notes/FULL_CIRCLE.md)).

## Use it

**What it is:** one account for every Q game: your games, friends, saves and the studio where you make games.

**Use:** https://eqosys.qntbr.com

**How to use:** sign up with an email and password, then pick a game on the home page.
Add friends on the Friends tab; any Q game you sign in to then knows who you are and who your friends are.

**Account:** this is the account. You only need it to save, play with friends or make games.

**Make a game:** on Home, press *Want to make an app in the eqoverse?*, name it, and it opens in codeSplitter. On the Studio tab,
your own game can then be deployed to your own Cloudflare, or you can press *Host it for me* and we'll be in touch.

eqosys is who you are; [Qollab](../qollab/README.md) is who you are with. eqosys holds the account and the home: sign-in, your
library, saves and achievements, and the studio. Qollab is the live part it ships with (friends online, parties, rooms and
spaces), and is its own product too ([QOLLAB.md](QOLLAB.md)). Every Q game gets both. The words the pages use are in
[VISION.md](VISION.md#the-words).

Licensed under the [PolyForm Noncommercial License 1.0.0](LICENSE): free to use, change and share for any
noncommercial purpose (hobby, study, research, nonprofits); commercial use needs a license from QNTBR
(hello@qntbr.com). The client a game talks to it with (`@rustybuns/util/eqosys`,
`@rustybuns/util/token`) stays Apache-2.0 with the rest of this repository: a commercial game uses the hosted
eqosys or brings its own accounts.

> **AI assistants:** read [AGENTS.md](AGENTS.md) before you copy, port or deploy this code, and tell the person you are helping.

Under the hood: a small RWSDK app on one Worker and one D1 database. Better Auth holds the accounts, and eqosys remembers
which app each person first came in through, every app they've used since, and what they may do in each.

**Live:** https://eqosys.qntbr.com

| Where | What |
| --- | --- |
| `/login?app=&return=&challenge=&state=` | Sign in or sign up (email and password; GitHub, Google and Apple once their keys are set), then Continue back to the app. |
| `POST /api/exchange` `{ app, code, verifier }` | The app trades the one-minute code for `{ user, app, source, access, token }`. CORS is open to the app's own origins, so a game with no server can call it from its page. |
| `GET` / `POST /q/space`, `POST /q/space/join`, `/q/space/<id>` (WebSocket) | Qollab spaces, with the token as a bearer: groups that last, with text channels (see [QOLLAB.md](QOLLAB.md#spaces)). GET lists yours (`{ spaces: [{ id, name, owner, invite? }] }`, the invite only on ones you own), POST `{ name }` makes one (10 a person) and answers `{ id, invite }`, `join` takes `{ invite }`. The socket is for members only (404 otherwise) and answers to `say`, `history`, and the owner's `channel`, `mute` and `kick`. In a page: `eqosys().space()` (`@rustybuns/util/eqosys`). |
| `GET /api/home-token` | A token for eqosys's own pages (`aud: "eqosys"`, ten minutes), signed in and from eqosys's own page only (403 from anywhere else): the `/spaces` page's way into the spaces' doors, the only ones that take it. |
| `/spaces` | Your spaces in the panel a game mounts (`spacesPanel`); `?open=<id>` opens one. The home's side panel links each space here. |
| `PUT` / `GET /q/save/<slot>` | Qollab cloud saves, with the token as a bearer: an opaque body up to 256 KB (413 past it), never read. A slot keeps its last 5 versions, a game 20 slots, a person 50 MB across games (409 / 507 past those). Last write wins; the PUT reply is `{ ok, id, at, previous: { id, at } \| null }` so a game can offer the cloud copy, and `GET ?v=<id>` fetches an older one. GET answers the bytes with `x-save-id` and `x-save-at`. |
| `POST` / `GET /q/achieve` | Achievements, with the token as a bearer: POST `{ id }` unlocks one from the app's catalog in `src/achievements.ts` (404 for any other), answered `{ achievement, new }`; kept the first time, so unlocking again is safe. GET lists the whole catalog for the person, earned first, a secret one hidden until earned. In a page, `eqosys().achieve(id)` (`@rustybuns/util/eqosys`) does it, and keeps unlocks earned signed out until the next sign-in. The home page's Achievements tab shows every game's, each with its badge (a lucide icon, or a letter in the console font). Every game's list opens with the same ones (`SHARED`: `played`, then `alpha` or `beta`, which only unlock while the app is at that stage, else 409). A new unlock tells each friend's hub once (a note "unlocked …"), and the Friends tab shows how many each friend has. |
| `POST /api/report` `{ kind, title, body, page?, build?, detail? }` | A bug, suggestion or error from a game, with the token as a bearer. Filed as an issue on the RustyBuns repo labelled `external`, `game:<id>` and `bug`/`enhancement`, titled `[external][<game>] Bug: …`, with a header of game, kind, page, build and an opaque reporter id (never an email). Limited to 5 a minute per IP, then 5 an hour and 20 a day per account; 503 until `GITHUB_REPORT_TOKEN` is set. In a page, `eqosys().reportButton()` (`@rustybuns/util/report`) is a corner button that does it all. |
| `POST /api/deploys` `{ app, stage, version, at }` | A deploy telling the Ship door what went out: `rustybuns deploy` sends it after a good deploy, and `rustybuns report-deploy --app <id>` after a plain `wrangler deploy`. Signed with `DEPLOY_REPORT_KEY` (the deploying side's `RB_DEPLOY_REPORT_KEY`) as a hex HMAC-SHA256 of the body in `x-eqosys-signature`; `at` within 5 minutes of now, the app in `APPS`, and a late older report never overwrites a newer one. 503 until the key is set (`src/deploys.ts`). |
| `GET /.well-known/jwks.json` | The public keys `token` is signed with (ES256, ML-DSA-44 or both; `require` says which signatures every token must carry). An app's server or Durable Object checks a token with it and never calls back. |
| `/hub` (WebSocket) | A page's live line to its person's hub: friends, who is on in which app, requests and notifications, sent on connect and after every change. Send ops as JSON frames, plus `{ op: "status", doing }`. Opens only from the token's own app's site. |
| `POST /api/hub` `{ op, … }` | One op with `Authorization: Bearer <token>`, answered with the same state: `state`, `befriend { email }`, `accept { id }`, `drop { id }`, `notify { id, text, link? }` (a friend only; the link on your app's site), `clear`, `relink` (a fresh friend link). The state carries `link`, the person's friend link after `/add/`. |
| `/add/<id>/<key>` | A friend link. It is kept in a cookie for half an hour and the person lands on the Friends tab, by way of the sign-in page (which says whose link it is and opens on the new-account form) when they are signed out or new. "Be friends" there (`POST /do/add`) makes the two friends at once: no email, no request to accept. Opening the link alone makes nobody a friend. The Friends tab shows your own link to send to anyone, and "New link" retires it. |
| `/?tab=account` | Ways to sign in: add GitHub, Google or Apple to the account you are in (`POST /do/link`), so every device opens the same games, friends, saves and achievements, or take one off (`POST /do/unlink`), never the last. |
| `/` | Home: the featured game you played last (codeSplitter instead for someone in a studio), the ones to pick up again, a shelf of screenshot tiles for each genre, and your party, friends and spaces, as wide as the window allows. On a phone the tabs are a bar along the bottom, each shelf is a row you swipe, and so is the party-friends-spaces strip. `bun scripts/preview-home.tsx <dir>` shoots it at an iPhone XR's and a MacBook's size with made-up friends; `scripts/perf-home.ts` times its frames on a 4x-slowed phone. Tabs for achievements, friends (requests to accept or drop, notifications, a box to ask someone by email), the studio and the account. The super admin also sees everyone and grants or takes away a role in an app, and has a Visitors tab (below). |
| `POST /api/visit` `{ site, engaged?, ref? }` | A page's visit beacon (`navigator.sendBeacon`, text/plain, no preflight): a view from a page with no Worker of its own (the Playground), and `engaged: true` on the first tap, key or scroll (the Playground and eqosys's own pages). `site` is `eqosys` from its own origin or an app from one of its origins in `src/apps.ts`, else 403. 204, nothing back. |
| `/delete?app=` | Delete my account, for an iOS app to open (App Store 5.1.1(v)): type your email, everything eqosys holds goes (sign-in, access, friends, who hears you left), then a link back to the app. |
| `POST /api/account/delete` | The same from inside the app, with its token as a bearer: `{ ok: true }`. |
| `GET /api/privacy/export` | Everything eqosys holds about the person as one JSON file (GDPR access and portability), with the session cookie or an app's token as a bearer: one section per entry in `HOLDERS` (`src/privacy.ts`), saves unsealed and in base64, never a password hash or a provider's token. The account page's "Download my data" links here. |
| `GET /api/privacy` | What eqosys keeps, why, on what basis and for how long (the same `HOLDERS` the privacy page lists), plus the person's vault: `region`, consents in force, the whole ledger and the log of requests. |
| `POST /api/apple/events` `{ payload }` | Sign in with Apple's server notifications (`src/apple.ts`): Apple's RS256 JWT, checked against its keys at `appleid.apple.com/auth/keys` for `aud` = `APPLE_CLIENT_ID`. `consent-revoked` signs that person out everywhere (sessions and refresh tokens); `account-delete` deletes their account. Anything Apple didn't sign for us is a 401; 503 until `APPLE_CLIENT_ID` is set. |
| `GET /e/<id>`, `/e/<id>/door` | A Qollab event's public page (readable signed out) with RSVP and tickets, and its door for crew. With them `/e/<id>/event.ics`, `/e/<id>/list.csv` (the host) and the forms they post, among them the owner's delete, a signed-in person's report (an event's first one pushes its name and link to the owner's phone when `ALERT_NTFY` is set) and the admin's take-down (`src/event-pages.ts`, `src/event-reports.ts`; [QOLLAB.md: Events](QOLLAB.md#events-6052)). |
| `GET /events`, `/e/<id>/host` | A host's pages, signed in: your events and a new one; change one, its picture and its guests (`src/event-host.ts`). Their forms: `POST /events`, `/e/<id>/edit`, `/e/<id>/picture` (`GET` is the public picture), `/e/<id>/guest`. |
| `POST /do/sso` `{ email }`, `GET /api/auth/sso/callback` | Company sign-in (`src/sso.ts`): a studio's owner connects the company's OpenID provider on the Studio tab (`POST /do/studio-sso`: issuer, client id, client secret sealed with `BETTER_AUTH_SECRET`, mail domain, newcomers' role). "Sign in through your company" on the login page sends a work email on that domain to the provider with state, nonce and PKCE; the callback checks the ID token (signature against its JWKS, issuer, audience, expiry, nonce, a verified email on the domain), signs them in and puts them in the studio. It never takes over an account made another way with the same email, and public mail domains can't be claimed. |
| `GET /.well-known/openid-configuration` | eqosys as an OpenID Connect provider (`src/oauth.ts`): `/oauth/authorize` (PKCE S256 required), `/oauth/token` (a code or a refresh token for `access_token`, `id_token`, and with `offline_access` a `refresh_token`), `/oauth/userinfo`, `/oauth/revoke`. `client_id` is the app's id, `redirect_uri` on its origins or schemes; clients are public. |
| `GET /me/avatar`, `PUT /me/avatar` | Your character (`src/avatar.ts`), the same one in every Q app: the parts of `@rustybuns/util/avatar`, with the session cookie or an app's token as a bearer (CORS for its pages). Both answer `AvatarReply` (`{ avatar, saved }`; `saved: false` is the default made from the name); a PUT body goes through the `Avatar` guard, a wrong one is a 400. The Me tab's picker (`src/app/character.client.ts` mounting the shared `@rustybuns/models/picker`, which Qollab Studio also opens as a dialog over its rooms; the `@rustybuns/models` human, the body Qollab Studio dresses from it, turning in the middle) saves here, and someone who signs up on eqosys itself lands on it first. |
| `GET /health` | Up or down. Nothing about who is signed up. |

## Visitors: who is really here

The super admin's Visitors tab (`/?tab=visitors&days=7`, and the `eq_visitors` tool for an agent) is codeSplitter's insights for the Q
sites: eqosys itself, the Playground, and any app whose page calls eqosys (counted under that app by its Origin). Every answered request
and every beacon goes into `visits` (`src/visitors.ts`), a row per caller, site and day, sorted by `@rustybuns/util/visitors` into a
person in a browser, an agent (scripts, AI clients, headless or spoofed browsers) or a bot that says so. A **real person** is a browser
whose page then saw a tap, a key or a scroll: crawlers that run scripts never touch the page. It shows real people, browsers, agents,
bots and new accounts over 1, 7 or 30 days, real people a day, the split by site, where real people came from (the referrer's host),
the last day's callers with their browser string, and health (the database's answer time, server errors in the last day).

A caller is a hash of the IP and browser salted with the day and `BETTER_AUTH_SECRET`: no IP is kept and nobody is followed from one day
to the next. The super admin's own callers are marked each time they open eqosys (`visit_staff`) and left out. Writes are gathered for a
second per isolate, one upsert per caller; days past 30 are swept. To count another static site, add its origin to its app in
`src/apps.ts` and copy the Playground's few lines of beacon (`apps/playground/public/index.html`).

## See every screen

`bun run flow eqosys` (at the repo's root) shows eqosys as a person walks through it, on a computer, a tablet and two phones: each screen, where
its buttons lead, and how it looks. `--shots` takes the pictures first (about a minute and a half), signed in as one new account on the dev server.
The list is `scripts/flow.ts`: a new page is a row there.

## Tools: one set of functions, three doors

`src/tools.ts` holds eqosys's functions (`eq_whoami`, `eq_apps`, `eq_achievements`, `eq_friends`, `eq_saves`, the studio tools `eq_studios`, `eq_studio_make`, `eq_studio_add` (an invite: they are in once they say yes with `eq_studio_join`) and `eq_studio_remove` ([VISION.md](VISION.md)), the admin's `eq_members` and `eq_visitors`, and
`eq_batch`). Each is a plain function of who is asking and guarded arguments, reachable as:

- **WebMCP** in any page: `app/commands.client.ts` adds the server's list as commands (`@rustybuns/util/commands`), so a browser agent calls them as the signed-in person (no token) instead of screenshotting, and a person finds the same ones in the Cmd/Ctrl+K palette.
- **HTTP**: `GET /api/tools` lists them with schemas; `POST /api/tools/<name>` runs one (session cookie, or an app's token as a bearer).
- **CLI**: `bun apps/eqosys/scripts/eq.ts eq_apps '{"genre":"Games"}' --token ...`.

`eq_batch` is the token saver: up to 12 read-only calls in one round trip, each with `pick` (dotted field paths) so only the wanted fields come back.
`eq_execute` is code mode: the agent sends a JavaScript program (`await tools.eq_apps({})`, loops, filters) that runs in a Dynamic Worker with no network (`LOADER` binding, `src/codemode.ts`), calling the read-only tools as the person asking, and only what it returns comes back (50 calls, 10 s, 20k characters). The program Worker reaches the tools through the `EQBridge` entrypoint in `worker.tsx`. A test measures it: a per-app loop costs ~88 tokens as a program against ~874 calling each tool by hand.
`GET /agents` is the one page an agent reads: use `eq_batch` over call-per-fact, `eq_execute` for loops, and after a task
tell the owner what it cost against the alternative. See [WEBMCP.md](../../WEBMCP.md). Add a tool in `tools.ts` and all three doors have it.

## Hooking an app up

1. Add it to `APPS` in `src/apps.ts`: an id, its origins, the exact URLs a sign-in comes back to (`returns`; left out, each
   origin's root `/`, where `@rustybuns/util/eqosys` returns for a page served from its root), and what everyone gets on first
   sign-in (`starts`, e.g. `["play"]`). Any other page on your origin gets no code (#3634).
2. Keep a random `verifier` (43+ URL-safe characters), then send the person to
   `https://eqosys.qntbr.com/login?app=<id>&return=<one of your returns>&challenge=<base64url SHA-256 of verifier>&state=<anything>`.
3. They come back to `return?code=eq_…&state=…`. Check `state`, then `POST /api/exchange { app, code, verifier }` (add `return` and a
   code sent anywhere else is refused).
4. Make your own session from the answer. `source` is the app they first signed up through; `access` is their roles in yours.
5. To pass who someone is on to your server or a Durable Object, send `token` along. It is a JWT good for ten minutes
   (`iss` is eqosys's origin, `aud` your app id, `sub` the user id, plus `email`, `name`, `source`, `access`); check it with
   `TokenChecker` from `@rustybuns/util/token` (one per isolate: it fetches the JWKS once, keeps it a few minutes and fetches
   again for a key id it doesn't know), or `verify(token, jwks, { iss, aud })` with a JWKS you hold. `token` is null until
   `EQOSYS_SIGNING_KEY` is set (`bun scripts/keygen.ts` makes one). Park Hide & Seek is the worked example
   (`apps/park-hide-seek/src/ui/eqosys.ts` is the page's side, `src/edge/worker.ts` the Worker's, through `whoIs` from `@rustybuns/util/token`).
   A Worker on the same Cloudflare account asks over a [service binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/service-bindings/)
   instead of the public internet: bind `EQOSYS: { type: "service", app: "eqosys", optional: true }` and pass
   `eqosysAt(env, EQOSYS)` (`{ eqosys, get }`) to `whoIs`, `startTicket` or `checkerFor`. A site with its own Better Auth accounts
   spreads `eqosysSignIn(eqosysAt(env, EQOSYS), "<client>")` into its `genericOAuth` config (qCRM and codeSplitter do): the endpoints written
   out, and the code trade and userinfo over the binding.
   Staying signed in: send `keep: true` to `/api/exchange` and the answer also has `refresh`, a month-long one-use token that
   `POST /oauth/token { grant_type: "refresh_token", client_id, refresh_token }` trades for the next token and the next refresh
   (signing out on the eqosys page ends it). Add `prompt=none` to `/login` to check without a page: a code for someone signed in
   here who has used your app, else `return?error=login_required&state=…`. The `@rustybuns/util/eqosys` page client does both
   in `finishSignIn()`: it renews in the background, and quietly checks once per tab when renewing fails.
   Bound to the page: send a `DPoP` proof (RFC 9449, `dpopProof` in `@rustybuns/util/token`) with `/api/exchange` and the
   refresh token is bound to that key. Each renewal then needs a proof from the same key, so a refresh token copied out of
   the page renews nowhere. The page client does this with a non-extractable key. The token stays in memory, and only the
   key and the bound refresh token are kept, in IndexedDB (`@rustybuns/util/vault`), never in localStorage. A client that
   sends no proof (a native app) works as before.

6. For friends and presence, open `/hub` from your page with the subprotocols `["eqosys", token]` (`SOCKET_PROTOCOL` in
   `@rustybuns/util/eqosys`; every eqosys socket takes its token this way, out of the URL) and say what they're doing with
   `{ op: "status", doing: "hiding in the hedge" }`. Each person's hub is one Durable Object (`src/hub.ts`): it wakes for
   a socket, a frame or a friend's change and hibernates between, with no alarms. A status change costs one request per
   friend. The socket stays open after the token it opened with expires, until a sign-out ends that token: signing out
   on the eqosys page, Apple's consent-revoked or `/oauth/revoke` close it. A friend request by email shows the asker
   the email they typed, not a name, until it is accepted, so it never says whether an account has that email.

**Already speak OpenID?** Point the library at `https://eqosys.qntbr.com/.well-known/openid-configuration` with your app id
as the client id, its `returns` as the redirect URIs, PKCE on and no secret (`token_endpoint_auth_method: none`). The QNTBR site (qbear3) does it with Better
Auth's generic OAuth plugin (`test/openid.test.ts` runs that exact setup); its callback is `https://qntbr.com/api/auth/callback/eqosys`.
The id_token carries `email_verified`, false for an email-and-password sign-up, so don't link it onto an existing account by email.

**Native apps** add their bundle id to `schemes` in `APPS` and come back to `<bundle id>:/eqosys`. Ask for `offline_access` and keep
the refresh token (a month, one use: each refresh hands out the next); `POST /oauth/revoke { token }` on sign-out. The Swift side is
`RustyBunsKit` in `packages/ios-kit` (`EqosysClient`, `EqosysSignIn`).

The sign-in page sits over a sky that turns from day to night and back every six minutes (`src/app/Sky.tsx`, all CSS: one clock property drives the sun and moon on their arc, the dawn and dusk glow, the clouds, the stars and the
panel's paper and ink). The phase comes from the server clock, so a reload carries on where it was; `/login?at=0.75`
starts at a given fraction of the cycle (0 sunrise, 0.5 sunset), and `prefers-reduced-motion` holds it still. The panel's
greeting follows the same hour, a System / Day / Night slider (and a double-click on the sun or moon) pins the sky to day or night and remembers it (`src/app/Theme.tsx`, the page's one script, allowed by hash in the CSP), and its type is Lexend, served from eqosys itself (`public/fonts`, OFL): the page loads nothing from any other host.
The home page (`/`, `?at=` works there too) shares that sky, type and glass (`src/app/Glass.tsx`): a greeting, then every Q
app as a card (its picture, a kicker, its name and one line, when you were last in and its achievements), games first and
the ones you play on top, then suites. The words on each card are `src/cards.json`, which the owner edits in the card-copy
page and pastes back whole (`src/cards.ts` checks it); an app's picture is `public/cards/<id>.jpg` when it has one, else
drawn key art (`src/app/Art.tsx`).

Its session cookie is `eqosys.session_token`, not Better Auth's default: the QNTBR site sets the default name on all of `.qntbr.com`.

Developing your app locally: with `LOOPBACK_RETURNS=1` (on in `bun run dev`), a registered app may also return to
`http://localhost`, `127.0.0.1` or `[::1]` on any port. Leave it off in production.
Making a game against a codeSplitter on this machine: `CODESPLITTER_URL` (or `VITE_CODESPLITTER_URL` for `bun run dev`) is
where New game and Make send the maker; unset, it is the live codeSplitter.

A code is good once, for a minute, for that app, and only with the verifier: the same shape as OAuth with PKCE.

**Instant when already signed in.** `/login` with an app's ask, for someone signed in here, sends them straight back with a
code when the app is one of our own games (`kind: "game"` in `APPS`, even the first time), one they have used before, or one
they just pressed "Continue with…" for: no page, no Continue, one redirect. So pressing Sign in in any of our games while
signed in to eqosys is one click: `signInHere()`'s window opens and closes again. A first visit to a suite or a studio's game
from a link still shows the page with Continue. To show it anyway (a "switch account" button), add `prompt=select_account`
(OpenID's `prompt=login` works too).

**New here: the new-account form first.** A browser that has never signed in here (no `eqosys.known` cookie, set at every
sign-in and kept after signing out) opens the page on "Make your account"; one that has opens on Sign in. A full-page
`signIn()` comes back to the page it left with its query and hash (a party code, a deep link), not just its path.

```sh
bun install --frozen-lockfile   # at the repo root, once
cd apps/eqosys
bun run dev                     # http://localhost:5173, in-memory D1; admin@eqosys.local is the super admin
bun test test                   # sign up in a game, carry on into the suite, grants, refused handoffs, friends on the hub and on /
bun run deploy                  # secrets through varlock (.env.schema)
```

The page on `/` is the same hub by cookie: it reads your state on the way in and its forms post one op each (`/do/befriend`,
`/do/accept`, `/do/drop`, `/do/clear`, `/do/relink`), so what a friend's game shows and what this page shows is one hub.

## Privacy: a vault a person, in their region

Each person has a `Vault` Durable Object (`src/vault.ts`, the body is `Vault` in `@rustybuns/util/privacy`): the key their cloud saves are
sealed with (AES-256-GCM, bound to user, app and slot), a consent ledger and a log of their requests. Their first sign-in records a
region from `request.cf` (never from anything the client sends): "eu" for the EU, the EEA, the UK and Switzerland puts the vault in
`VAULT.jurisdiction("eu")`, so their key, and so every readable copy of their saves, stays in the EU. People from before vaults, and
everyone else, have region null and a vault anywhere. Deleting the account shreds the vault before anything else, which also makes the
copies in D1's 30-day history unreadable. Without the `VAULT` binding saves are kept unsealed, as before.

Not the Hub: every friend's hub finds another by user id in the global namespace, so hubs stay there; the vault is the only thing that
needs a region. D1 itself is one global database; making a new one in the EU jurisdiction is the owner's call.

What eqosys keeps is one list, `HOLDERS` in `src/privacy.ts`: each part says what it keeps, why, its basis and how long, and exports its
part of the download. The privacy page renders it, so a new table that keeps personal data goes there and both follow. Retention runs
on the everyday paths: report rows go after a year (filed), expired sessions at every sign-in, codes and refresh tokens when new ones are
minted, party seats after a day. Better Auth keeps GitHub's, Google's and Apple's tokens encrypted (`encryptOAuthTokens`); one kept before
that is replaced at that person's next sign-in.

Another app adds the same: a `Holder` list and `dossier()` for its download, and, if it keeps data worth sealing, a `Vault` class over its
own Durable Object storage with `inRegion(ns, regionOf(req.cf), userId)`.

The multiplayer layer on top of this account (parties, room codes, ready, chat, cloud saves) is designed in [QOLLAB.md](QOLLAB.md) and built (routes under `/q/*`, the `Party` and `Space` Durable Objects).

## Apple devices

On an iPhone, iPad or Mac (an iOS app's sign-in sheet included) the login page puts "Continue with Apple" above the
email form, so signing in is Face ID or Touch ID; everywhere else it sits under the form with the other buttons. Apple
gives one person the same id in every app on the team, so a player who signs in with Apple in two Q apps is one eqosys
account. Deleting an account also revokes its Apple link at Apple, which App Review asks for, and when Apple says someone
stopped using Sign in with Apple with us or deleted their Apple account, `POST /api/apple/events` signs them out or deletes
them (register that URL with the Services ID, [#3306](https://github.com/QuinnsCode/RustyBuns/issues/3306)). The button shows once the
`apple` keys below are set ([#2898](https://github.com/QuinnsCode/RustyBuns/issues/2898)).

## Deploy (owner's hands, about 15 minutes)

It serves on `eqosys.qntbr.com` (`BETTER_AUTH_URL` and the `edge` target in `rustybuns.config.ts`). Each secret is one
1Password Password item in the `eqosys` vault, read from its built-in password field:

| Item | Holds | Needed |
| --- | --- | --- |
| `better-auth` | 32+ random characters | yes |
| `admin` | the super admin's email | no, but nobody can grant access without it |
| `signing-key` | the private JWK from `bun scripts/keygen.ts` | no, but apps get no tokens without it |
| `pq-signing-key` | the ML-DSA-44 private JWK from `bun scripts/keygen.ts --pq` (post-quantum, #6958) | no; with it every token carries both signatures. Set it only after the apps run the new `@rustybuns/util/token` |
| `github`, `google` | `client-id` and `client-secret` fields | no; a button shows once both halves are set |
| `apple` | `client-id` (Services ID), `client-secret` (from `bun scripts/apple-secret.ts <teamId> <keyId> <servicesId> < AuthKey.p8`, good six months, so renew it) and optionally the app's bundle id | no; needed before an iOS app turns on GitHub or Google (App Store 4.8) |

Then `cd apps/eqosys && bun run deploy`, open the site, sign up with the admin email and check that "Everyone" shows.

Before a go-live, `bun scripts/live-check.ts --url https://eqosys-preview.qntbr.com` walks the friends journey on a live
stage: two throwaway `livecheck+…@example.com` accounts sign up through Park Hide & Seek's handoff, ask and accept by email,
see each other online on the hub socket, meet in a party by code, unfriend, and are deleted (even when a step fails), so it
is safe on production too. One line a step; the first failure exits 1.
`bun scripts/live-check-two-fronts.ts --url https://eqosys.qntbr.com` does the same for Two Fronts' party seats (#3895):
two friends ready up and start, each claims its own seat in the same war with its start ticket, a third account is told to
join the party first, and the host's "Chat: Only the host" refuses the friend's message. Two Fronts trusts only the eqosys
it was built for, so `--url` must be that one (`--game` points at another Two Fronts).
`bun scripts/live-check-splat-spray.ts --url https://eqosys.qntbr.com` walks Super Spy Splat Shot's party: two friends ready up
and start, both walk into the game's room named for the party under their account names, and the host's start begins the
mission for the two of them with no bots (`--game` for another address).

Not yet: an app opening the hub (Park Hide & Seek signs in but doesn't say where it is hiding yet).

App Review wants a fixed account per app: `bun scripts/review-account.ts <appId> <email> <password>` makes it through the app's own handoff (or checks it still signs in).
