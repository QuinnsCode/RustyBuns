# Qollab: realtime rooms, built into eqosys

Design note from the spike in [#3046](https://github.com/QuinnsCode/RustyBuns/issues/3046). The build in the list at the bottom has shipped (status below); this note stays as the record of why.

**Since the studios spike (2026-11-06, [VISION.md](VISION.md)):** Qollab is the Durable Object layer, and it holds the per-player
object too. One `Hub` a player (friends, presence, notes), then one object a room they meet in (`Party` a room code, `Space` a
group), plus cloud saves and Qlave's roster. Its code is `src/qollab/` and its paths are one router, `src/qollab/routes.ts`
(`/hub`, `/api/hub`, `/q/party*`, `/q/space*`, `/q/save/*`, `/q/qlave/roster`), entered only with an app's token through
`src/door.ts`. eqosys keeps who you are: accounts, sign-in, tokens, access, the app library, achievements, studios, privacy.

**Its own Worker (#3816):** `apps/qollab` serves those paths and hosts `Hub`, `Party` and `Space`. eqosys still answers on
eqosys.qntbr.com and hands every Qollab path to it over a service binding (`QOLLAB`, `isQollab` in `routes.ts`), so no game
changes a URL; eqosys's pages, account delete and privacy export call the three objects there through cross-script bindings.
Qollab reads eqosys's D1 (a reference into eqosys's stack, so the user id stays the only key and nothing is copied), keeps
eqosys's `Vault` where it is, and checks a token against eqosys's public keys over a binding back (`EQOSYS`), holding the
signing key only for Qlave tickets. `bun run dev` in `apps/eqosys` runs both Workers. Deploy Qollab first: its first deploy
moves the three classes, with their data, out of eqosys's Worker; then eqosys, which binds them there.

## What it is

Realtime rooms for any app on Cloudflare: rooms, seats, parties, presence and saves in one call. It is two
things at once (owner, 2026-11-08, #3972). Inside eqosys it is the part of the one account that knows who you are
playing with: friends, presence, parties, chat and cloud saves across every Q app, each app plugging in. And it is a
product of its own, somewhere between a self-hostable app platform and a realtime rooms kit, for other developers to
use without eqosys; that needs their own sign-in at the door, which is #3978 (today every door checks an eqosys token).
The pitch and the words the pages use are in [VISION.md](VISION.md#the-pitch-2026-11-08-3972). A game keeps its own rooms, ticks and sync, as fast as it
is today, and reads user things off the account.

## The split

| Owner | Holds | Never holds |
| --- | --- | --- |
| eqosys | identity, keys, access, the app library, achievements, studios (the business accounts) | game state, sockets |
| Qollab hub (`src/qollab/hub.ts`) | friends and presence (`Hub`, one DO a player) | game state |
| Qollab rooms (`src/qollab/party.ts`) | parties (one DO a party), room codes, ready and start, party chat, cloud-save blobs | the shape of a save, a game's live state |
| Qollab spaces (part of eqosys) | spaces (one DO a space), text channels and their history, voice channels and who may join them, mute and kick | audio |
| Qlave ([QuinnsCode/clave](https://github.com/QuinnsCode/clave), qlave.dev) | voice rooms: peer-to-peer audio, signalling, TURN, server mute as eqosys orders it | members, accounts, any list of who may talk ([QLAVE.md](QLAVE.md)) |
| each game | its world DO, ticks, gameplay sync, the schema of its own saves | a second friends list, a second lobby |

**Decision (owner, 2026-11-01, #3168): an app's main data stays in the app.** Decks in the deck app live in its
own storage (`DECKS_KV`), not in `/q/save`, with the app's own caps (10 draft decks, tier limits). The app only
reads who the person is from eqosys (the OIDC `access_token` / `userinfo`) and keys its own data by that user id.
`/q/save/<slot>` is for small per-person things that should follow someone across apps, such as cross-app
settings.

Friends and presence stay where they are. The `Hub` already answers `ask`, `accept`, `drop`, `presence` and
`note` per person; Qollab reads a party member's friends through `hubAsk` and never keeps its own graph.

Everything stays Workers and Durable Objects. Qollab's data is one D1 (`parties`, `saves`) and the party DO's
storage. No table is shared with eqosys's D1 and nothing joins across them: the user id in the token is the
only key that crosses.

## Where it lives

Routes under `apps/eqosys` at `/q/*`, a `Party` Durable Object beside `Hub`, and its own D1 binding. One
Worker, one deploy, one domain, which keeps service-to-service auth to a minimum: a party only ever talks to
the hub through the binding, never over HTTP. If the party traffic ever needs its own scaling it moves to
its own Worker behind the same paths; nothing in a game changes.

## How a game joins

1. The page signs in through `@rustybuns/util/eqosys` as it does today and holds a token (`aud` = the game's app id).
2. The page opens `wss://eqosys.qntbr.com/q/party/<code>` offering the subprotocols `eqosys` and the token (a header, so
   no access log keeps the token in a URL; `?token=` still works for the iOS kit). Qollab's Worker runs `TokenChecker`
   with `aud` = the token's own `aud`, checks that app id is in `APPS`, and attaches `{ user, app }` to the socket.
   A party is scoped to one app: a token for another app cannot join it.
3. The party DO is the lobby: members, ready flags, a host, chat. When the host starts, the party tells every
   member `{ kind: "start", room, seat }` and the game does what it does now with its own world DO. Qollab's
   job in a session ends at "start"; it stays open only for chat and for a late joiner to be handed the same room.
4. Room codes are minted by the party DO (`RoomMintGate` at the door), six characters, no vowels, 24 hours unless the host picks another lifetime (an hour to a week, the `hours` rule).

A game that already has a lobby (`park-hide-seek`) deletes it; a game with none (`skate-tech-park`) gets one
for the price of the socket above. The shared client is a small `party()` beside `eqosys()` in
`@rustybuns/util/eqosys`: `make`, `join(code)`, `ready(bool)`, `start()`, `say(text)`, and an `onStart`.

**Voice in a party** ([#4463](https://github.com/QuinnsCode/RustyBuns/issues/4463)): one Qlave room a party, so the people in it
can talk before and after "start", a quick meeting by code. `talk()` asks the party for a one-use ticket (the `chat` rule says
who may talk, in voice as in text) and `inVoice(bool)` tells everyone who is in; `lobbyPanel` has the row (Join voice, who is
talking, mute yourself, hang up). A party mute is a voice mute, the host's take-out or block drops them from the room, and the
party ending (its age, the host shortening it, the host's account deleted) ends the room. Details in [QLAVE.md](QLAVE.md#5-voice-in-a-party).

## Answers to the spike's questions

1. **Friends and presence**: stay in eqosys's `Hub`. Qollab reads; it does not own.
2. **Deletion**: `members.ts`'s delete already clears sessions, links, access and the hub. It gains one more
   step: delete the person's `saves` rows and party memberships in the same Worker (one D1 call, no fan-out
   needed while Qollab is in-process). Games stay as they are: they hold no per-account data beyond what the
   token gave them for the session. If a game ever keeps account data, it registers an erase URL in `APPS`
   and eqosys calls it with a signed token (`aud: "erase"`) until it answers 200. Not built until a game needs it.
3. **Service-to-service auth**: there is none to design while Qollab is in-process. The one future case is
   the erase call above, which gets its own `aud` and a 60-second life.
4. **Key rotation**: `Jwks` accepts up to 8 keys; `jwksOf` serves the key in `EQOSYS_SIGNING_KEY` first, then any retired keys in `EQOSYS_PREVIOUS_KEYS` (a JSON array of JWKs). Rotation is: put the new key in `EQOSYS_SIGNING_KEY` and the old one in `EQOSYS_PREVIOUS_KEYS`, wait longer than the
   longest JWKS cache (`TokenChecker` keeps one a few minutes, and refetches on an unknown key id), remove the old one from the list a day later. `rotation.test.ts` signs with A, rotates to B, and checks A's token still verifies.
   Post-quantum (#6958): `EQOSYS_PQ_SIGNING_KEY` (ML-DSA-44, `bun scripts/keygen.ts --pq`) signs beside the EC key, so a token has four parts and the JWKS says `require: ["ES256", "ML-DSA-44"]`; an app refuses a token missing either. Dropping ES256 later: unset `EQOSYS_SIGNING_KEY`, put its public half in `EQOSYS_PREVIOUS_KEYS` until its last token expires; `require` becomes `["ML-DSA-44"]`.
5. **Revocation lag**: ten minutes is fine for a lobby. For chat it is not: a muted or banned person must go
   quiet now. The party DO keeps a `muted` set it checks on every `say`, and eqosys's ban writes to the
   person's `Hub`, which the party reads on join. No `tokens_valid_after` table.
6. **Chat safety**: 280 characters a message, `TokenBucket` at 2 a second with a burst of 5 on each socket,
   last 200 messages kept per party and gone with the party, report (a `note` to the host and a row through the game-report path from #3049) and mute per member, and friends-only by default: a party made with `open: false`
   accepts, on its code alone, only the host's friends (a party link lets its holder in: "Getting in" below). Public parties come later, with the report path already in place.
7. **Cloud saves**: `PUT /q/save/<slot>` with the token; body up to 256 KB, opaque. Qollab keeps the last 5
   versions a slot, 20 slots an app, 50 MB a person across apps, and never reads a body. Conflict rule: last
   write wins, but the reply carries the previous version's id and time so a game can offer "keep the cloud
   one" itself. Saves live in D1 as blobs for now; R2 when a game needs bigger.

## What is built on

`packages/util`: `Sockets` (`room.ts`), `TokenBucket`, `RoomMintGate`, `originAllowed` (`limits.ts`),
`connectSocket` (`socket.ts`), `TokenChecker` and `Claims` (`token.ts`), the sign-in client (`eqosys.ts`).
`apps/eqosys`: `Hub` and `hubAsk` (`hub.ts`), `APPS` (`apps.ts`), account delete (`members.ts`).

## The build, in order

1. Party join from a token: the `Party` DO, `/q/party/<code>` upgrade, `TokenChecker` on the door. Shipped (#3061).
2. Room code mint and join, `RoomMintGate` and the code format. Shipped (#3062, #3082).
3. Ready and start gate, with `onStart` in the shared client and Skate Tech Park as the first adopter. Shipped (#3063, #3083).
4. Party chat, friends-only, with mute and report. Shipped (#3064, #3087).
5. Cloud saves. Shipped (#3065, #3089).
6. Account delete clears Qollab; Park Hide & Seek deletes its own lobby. Shipped (#3066, #3092, #3101).

## Spaces

A party lasts one game night; a **space** is where the same people stay between games: a group with text
channels, like a chat server's rooms. It belongs to people, not to an app: a token from any Q app opens it, so
friends who play different games still share one. A studio's game (a listing) is somebody else's code holding the
player's token, so its token opens only the space of the studio that made it: not the player's other spaces, no invite
into one, and no new one (#6234).

- **Where it lives:** D1 holds who owns a space and who is in it (`spaces`, `space_members`, migration 0007), so
  "my spaces" is one query and the Worker checks membership before a socket reaches the space. A `Space` Durable Object
  per space (`src/space.ts`) holds its channels, their messages and who is online.
- **Joining:** the owner hands out a twelve-letter invite (a party code's alphabet, twice as long: it is copied, never read out,
  and lets anyone in for good). One account or address may try 20 different invites, or party codes, a minute. Up to 500
  members a space, 10 spaces a person owns. A studio's space seats the studio, up to 5,000 people (`STUDIO_MEMBERS`, #5320).
- **Channels:** `#general` to start; the owner adds more (up to 20 text and voice together, lower-case, digits and
  dashes) and deletes any but `#general`.
- **Voice channels:** carried by Qlave ([QLAVE.md](QLAVE.md)). A member asks the space for a one-use ticket and
  joins with `@rustybuns/util/voice`; everyone sees who is in each voice channel beside the online list. The owner's
  mute and kick, deleting a channel or the space, and deleting an account all reach Qlave as orders.
- **Messages:** the same rules as party chat (`src/chat.ts`, shared): 280 characters, 2 a second with a burst of 5.
  Kept in pages of 50 in the object's storage, the last 10,000 a channel; `history` reads a page back, oldest first.
- **Threads (#4794):** `say(channel, text, reply)` answers a message in a thread. A reply is a message of the channel like any
  other, naming the one it answers (`reply`); a reply to a reply joins the same thread, so threads are one deep. The message it
  answers counts its replies (`replies`), and `thread(channel, id)` reads it back with its newest 99 replies.
- **Search (#4794):** `search(channel, q)` finds the newest 50 kept messages in a channel that hold `q` (in the text or the
  name, case aside), from the channels the asker sees. A socket searches 3 times at once, then once every 5 seconds.
- **Roles (#4380):** owner, admin, member, guest (`SpaceRole` in `@rustybuns/util/eqosys`). An owner and an admin run the space:
  channels, private channels, the invite, mute and kick; only an owner acts on another admin. A member sees every channel that isn't
  private. A guest sees #general and the private channels they are let into, and no voice channels. In a person's own space the owner
  hands roles out (`space_members.role`, a member to start); a studio's space takes the studio's (owner, admin, and a maker is a
  member) and refuses the role button. A changed role closes the person's sockets with `ROLE_CHANGED`, and the page comes back with it.
- **Private channels:** a text channel those who run the space add as private (`privateChannel`) and let people into or out of
  (`allow`). Its tab, messages and history reach only those who run the space and the people let in; deleting it or an account
  takes it or them off the list.
- **Files (#5320):** the paperclip (`postFile(space, channel, blob, name)`, `POST /q/space/<id>/file`) puts a file of up to 10 MB on
  Qollab's R2 bucket (`FILES`, `qollab-files`) and posts it as a message whose text is its name and whose `file` names it; a space
  keeps up to 1 GB, a person posts 10 a minute, a muted one none. `fetchFile` (`GET /q/space/<id>/file/<file id>`) hands it back to
  a member who sees its channel, always as a download, keeping its type only for images, PDFs, plain text and common audio and video.
  `unsay(channel, id)` deletes a message (its sender's own, or anyone's for those who run the space); deleting the message, its
  channel, the space or the sender's account, or its page ageing out, takes the file off R2.
- **Direct messages (#5543):** `dm(id)` opens (or finds) a channel of two, `dm-<id>`, with another member; it comes back to the
  `dm` handler and sits in the space's `dms`. Only its two people see it, those who run the space neither, and it leaves the export.
  Say, history, search and files take it like any channel. It goes, messages and files too, when either of them leaves, is kicked,
  leaves the studio or deletes their account. Up to 5,000 a space.
- **Status lines:** `status(text)` puts up to 80 characters under your name in everyone's online list; empty clears it.
- **Admin and legal (#5543):** those who run a space set how long messages stay (`keep(days)`, 1 to 3,650; 0 goes back to a
  channel's newest 10,000); the object's alarm takes older ones out once a day, threads and files too. `exportSpace(id, channel?)`
  (`GET /q/space/<id>/export`) hands them every text channel, or one, as JSON. `audit()` reads the log of role changes, kicks,
  channel deletes, retention changes and exports (the newest 1,000), Studio tab removals and role changes included.
  `kick(id, true)` takes someone out of every space they are in that the kicker runs too, each by its own rules (`removeEverywhere`).
- **Company sign-in only (#5543):** once a studio proved its company sign-in domain, its owner can make company sign-in the only
  way in for that domain's emails (Studio tab, `sso.ts ssoOnly`). Turning it on signs everyone on the domain out; a password,
  GitHub, Google or Apple sign-in or sign-up with such an email is then refused. An owner on the domain must have signed in
  through the company once first, so they can't lock themselves out. Changing the domain turns it off.
- **Office words:** a business studio's space says so (`office` in its info), and the panel says "meeting" for its voice
  channels (VISION.md#the-words).
- **Moderation:** the owner and admins mute (text and voice) and kick; anyone reports, which reaches them and files a row through the game-report path.
- **Deletion:** deleting an account deletes the spaces it owns (everyone is closed out) and takes its messages out of the rest.
- **In a game:** `spacesPanel` in `@rustybuns/util/spaces` (beside the party's `lobbyPanel`) lists your spaces, makes and joins them, and opens one: channel tabs, the messages with "Load older", a reply button on each that opens its thread, a channel search, a text box, who is online, voice channels (join, who is talking, mute yourself, hang up), and the owner's add and delete channel, copy invite, mute and kick. Styleless; the page skins it and hands it its icons. Skate Tech Park opens it from the HUD for a signed-in rider.
- **On eqosys:** the home lists your spaces beside your friends (how many are on in each, from the space's `/on`), and the party you sit in now (its room code, seats and who is ready, from the party's `/peek`; `src/qollab/side.ts`). Each space opens on `/spaces`, the same `spacesPanel`, on a token for eqosys's own pages (`GET /api/home-token`, ten minutes, asked again while open). Only the spaces' doors take that token, and only from eqosys's own origin.
- **Voice on `/spaces`:** that page alone adds Qlave's origin to its `connect-src` (`src/csp.ts`), so its voice channels join as a game's do.
- **Not yet:** Qlave telling eqosys who is in each voice room (QLAVE.md §4).

## Getting in: links, not homework

How a person reaches their friends, from the easiest case to the hardest (owner, 2026-11-13):

- **A party link is the invitation.** Copy link in the lobby carries the party's invite key, and whoever holds the current key
  comes in: a friend or not, with an account from before today or one made a minute ago. The `join` rule is for someone who has
  only the six-letter code. Blocked, full and closed-once-started still hold, the host's `invite` rule says who may hand the
  link out, and a new link retires the old one. Before this a first-timer with the host's link was told to go and be added as a
  friend on eqosys first.
- **A friend link makes friends.** Every hub has one (`link` in its state, `/add/<id>/<key>` on eqosys, `friendLink()` on the
  page's hub client). The person who opens it signs in or makes an account, presses "Be friends", and both hubs hold the other:
  no email typed, nothing to accept. The press is theirs to make, so a page that sends a browser to somebody's link befriends nobody.
  A link a game copies names it (`/add/<id>/<key>?app=<id>`, which `friendLink()` adds): once they answer, eqosys sends them on
  to that game's front door instead of leaving them on the Friends tab (#4437).
- **Add friend on a party member.** Each member's row in the lobby's Settings has "Add <name> as a friend" (`party.befriend(id)`).
  The party checks both are in it now and not kept apart, then has the asker's hub ask by id (`/met`, which only a party can
  call): the other pressing it too, or having pressed first, makes them friends. Nobody befriends a stranger by id from a page.
- **Signing in beside the game.** `signInHere()` on the `eqosys()` client (and `accountChip` given `onSignIn`) opens eqosys in a
  small window. The page keeps running and keeps the PKCE verifier; the window comes back with the code, hands it over on a
  same-origin BroadcastChannel and closes. A blocked window falls back to the whole-page trip. Every game that signs in through eqosys is on it (Mythic Masters first, #4418; the rest in #4419): its account chip signs in beside the game, and a party link opened signed out shows one "Sign in to join Ada's party" step (`signInToJoin` in @rustybuns/util/lobby, named by the link's `from`, which Copy link adds) and then the lobby, whose Copy friend link hands out `hub().friendLink()`.
- **One account, several ways in.** The Account tab adds GitHub, Google or Apple to the account someone is signed in to, so the
  phone's Apple sign-in and the laptop's Google one open the same games, friends, saves and achievements.

## Posts and reactions ([#4020](https://github.com/QuinnsCode/RustyBuns/issues/4020), [#4810](https://github.com/QuinnsCode/RustyBuns/issues/4810))

**The core is built** (owner said yes to the design, 2026-11-19): the `posts` and `reactions` tables, the routes in
`src/qollab/board.ts`, `eqosys().board()` with its guards in `@rustybuns/util/board`, and the posts and reactions in account
delete and the privacy export. An app takes part once `APPS` gives it a `board` (its kinds of post and its icons). Counts
are added up on read rather than kept on the post's row, so a reaction taken back or an account deleted never leaves one
behind. Report and hide are built too (#5317): `POST /q/posts/<id>/report` files a row through the game-report path (the post's
id and its author's opaque id, never the words), and an owner or admin of the app's studio hides a post with
`PUT /q/posts/<id>/hidden` (a `hidden` column, left out of every feed; `DELETE` brings it back) or deletes it; in the page,
`board().report(id)` and `board().hide(id, on)`. Blocking is built (#5349): an account blocks another, in every app, with
`PUT /q/posts/<id>/block` (the post's author), lists them with `GET /q/blocks` (each by their id in this app) and unblocks with
`DELETE /q/blocks/<id>` (a `blocks` table, in account delete and the privacy export); a signed-in `GET /q/posts` leaves out
everyone the reader blocked, and the cached signed-out read is as it was. In the page, `board().block(postId)`, `blocked()` and
`unblock(id)`. Both apps sign in through eqosys and use it: Excalibrawl's prompt posts and fight reactions (#5315, its
README's "Prompt posts and reactions") and What Would Fantano Say's shared reviews. Their people never meet in a party: one
person puts something up, and others react to it (owner, 2026-11-08).

**A post** is one short thing a signed-in person puts up in one app, for anyone to see: a line of text (up to 280
characters, as in chat) and a pointer to the thing it is about, which the app keeps (#3168). Qollab keeps only the post
itself: `{ id, app, by, kind, ref, text, at }`. `kind` is the app's word for it (`prompt`, `review`), `ref` the app's name
for the thing (`fight:K3X9`, `review:<clip hash>`). Qollab never reads what `ref` points to; the app draws the post.

**A reaction** is one press by one signed-in person on one thing: `{ app, ref, by, icon }`. `icon` is one of a short list the
app sets in `APPS` (up to 6 lucide names: `flame`, `laugh`, `skull`), never free text, so a reaction can't carry words to
moderate. One of each icon a person a thing; pressing it again takes it back. A reaction's `ref` is any thing in the app,
not only a post: a fight nobody posted can still get flames, and a post is the thing `post:<id>`. Everyone sees the counts;
only the person sees which ones are theirs.

**For the two apps:**

| | Excalibrawl | What Would Fantano Say |
| --- | --- | --- |
| a post | a prompt you want drawn (`kind: "prompt"`, no `ref`) | your review, shared (`kind: "review"`, `ref: "review:<clip hash>"`) |
| reactions on | each fight's replay (`fight:<id>`), each prompt post | each shared review |
| what the app does with them | the next hour's fight takes the prompt with the most reactions this hour | a "most reacted this week" list |
| the app keeps | its replays in R2, as now | the review text by clip hash in its own KV (today it keeps none: the share button sends text) |

**Where it lives.** A post is never live the way a party is, so no socket and no Durable Object to start: two D1 tables in
Qollab (`posts`, `reactions`, with each post's counts kept on its row), HTTP routes in `src/qollab/routes.ts`, and the
token door as every other Qollab path. Reading a feed needs no sign-in (an edge cache for 30 seconds); posting and reacting
need the app's token. If live counts on a fight ever matter, one `Board` object an app pushes them; not before.

**Paths.** `GET /q/posts?app=&kind=&before=` (newest first, 50 a page, or `sort=top&since=` for the most reacted),
`POST /q/posts`, `DELETE /q/posts/<id>` (the author, or the app's studio), `GET /q/reactions?app=&ref=` (up to 50 refs a
call: counts plus your own), `PUT` and `DELETE /q/reactions` (`{ ref, icon }`). In the page: `eqosys().board()` with
`post`, `list`, `react(ref, icon, on)`, `counts(refs)`. One guard file both ends import.

**Safety.** Posts: 10 an hour a person an app, 280 characters, the same word check as chat. Reactions: `TokenBucket` at 2 a
second, burst 5. Anyone signed in can report a post (the game-report path); the app's studio hides one. Account delete takes
the person's posts and reactions; the privacy export lists them. A blocked person's posts are hidden from the one who
blocked them.

**The owner's answers** (2026-11-19): a post can stand alone (`ref` is optional); no replies, reactions only; a signed-out
visitor reads the feed; and posts show only in the app at first, not on eqosys.

**The build:** (1) eqosys sign-in in both apps (account chip, `signInHere`); (2) the tables, routes
and `board()` client with one journey test (two people: one posts, the other reacts, both see the count, the reaction taken
back); (3) Excalibrawl's prompt posts and fight reactions; (4) Fantano's shared reviews and their reactions; (5) report, hide,
delete and export.

## Guest lists: who may do what, and who let them in

`@rustybuns/util/guests` is a headless guest list any place can keep: one owner, roles with a rank and a list of what
they allow (the list's own `invite`, `revoke`, `block`, `roles`, plus an app's, such as Qollab Studio's play, edit, mix
and lead in `apps/fm-daw/src/guest-list.ts`), invites that hand out a role (uses, an end time), revokes (with everyone the
person brought in, on request), blocks, and a log. You act only on people ranked below you and hand out only roles below
yours, so a mod can't promote themselves. The keeper (a Durable Object, a World) stores one `GuestList`, reads each
request with the `GuestAct` guard and runs `act`; a page draws it with `guestPanel` (`@rustybuns/util/guest-panel`), which
wears the game's eqosys skin, or builds its own look from `guestRows`, `powers` and `invitable`. Not wired into a keeper yet.

## After "start": seats ([#3878](https://github.com/QuinnsCode/RustyBuns/issues/3878))

Qollab's job ends at "start", and each game then builds its own room. The survey (2026-11-06) of what each one builds:

| | Skate Tech Park | Park Hide & Seek | Splat Spray | Git Recon | Mythic Masters | Hippo Tycoon | Two Fronts |
| --- | --- | --- | --- | --- | --- | --- | --- |
| door: `whoIs`, strip `X-*`, vouch, room code, mint gate | yes | yes | yes | yes | yes (token only) | desktop shell | HTTP seat links |
| seat keyed by a hash of the login (`publicId`) | yes | yes | yes | raw uid | yes | own | token hash |
| second tab or reconnect closes the old socket (4001) | yes | yes | yes | yes | yes | own | no |
| player leaves only with their last socket | yes | yes | yes | yes | yes | own | n/a |
| loop runs while anyone is here | yes | yes | yes | yes | no timer | own | no |
| late joiner gets the room | view | view | view | welcome | `all` + `seen` | own | HTTP view |
| who is here | in view | in view | in view | roster | `hi` / `bye` | own | n/a |
| dead page swept (ping) | | | | idle close | yes | | |
| in-game chat | | | | | | | |
| host migration, spectators | | host flag | | owner picks | | gallery | |

Repeated by three or more, and now in `@rustybuns/util/seats`:

- **`seatDoor(req, { door, room, gate })`** for the game's Worker: websocket, origin, room code, `whoIs`, mint gate, the client's `X-*` stripped, X-User-Id / X-User-Name / X-RB-Principal vouched. The game picks its Durable Object from `room` and sends it `request`.
- **`vouched(req, app, fallbackName)`** for the world: the edge's word as `{ uid, id: publicId(app, uid), name, host }`.
- **`Seats`**, a `Sockets` whose attachments are seats: `take(seat)` (the new socket in, older tabs closed with `SEAT_CLOSE.replaced`, `back` when the player was already here), `leave(ws)` (the id once their last socket goes, told once), `here()` (one seat a player).
- **`Loop`**: the world's tick, started on a join and stopped when the room empties.
- On the page: `who(guest)` on `eqosys()` (the token while it lasts, else the guest uid), `guestId(key, { tab })`, and `SEAT_CLOSE` / `seatClosed(code)` in `@rustybuns/util/socket`.

Skate Tech Park, Park Hide & Seek, Splat Spray and Git Recon run on them. The game's tick, sync, views and welcome stay the game's.

**Where they live:** `packages/util`, not Qollab. They run inside each game's own Worker and Durable Object, and after "start" the game never calls Qollab, so Qollab moving to its own Worker ([#3816](https://github.com/QuinnsCode/RustyBuns/issues/3816)) changes nothing in them, and a game's data stays in the game (#3168). Qollab keeps what is about people, not a room: the party, its chat, and handing a late joiner the room code.

**In-game chat** is the party's: the party socket stays open after "start", so a game shows `lobbyPanel`'s chat in play rather than building its own. No game repeats one yet.

**Not moved yet:** Mythic Masters' Region (its own ping sweep and full code 4003; its trail state is in flight on #3876), Hippo Tycoon (its Room owns its sockets), and Two Fronts (HTTP seats; account-bound seats are #3826).

## Events ([#6052](https://github.com/QuinnsCode/RustyBuns/issues/6052))

An event belongs to the eqosys account that made it, apart from any one app: a token from any Q app (or eqosys's own pages)
opens it. Qollab does the coordinating (what, when, where, who, and later the page, RSVPs and the door); Qollab Studio
picks an event up for the stage and the sound, and Qollab keeps only the link to that plan (`where.plan`), never the plan.

- **The record:** `Event` in `@rustybuns/util/events`, the guard both ends import. In the order a host answers: the kind
  (club, gig, wedding, party, festival, other) with a name and one line; `when` (doors, start, set times, curfew, and the
  crew's load-in, soundcheck and load-out); `where` (an address, a map pin, the plan's link); `who` (a cap, anyone, RSVP
  or invite only, ages); `there` (the line-up, what's on offer, what the RSVP asks). The kind only fills in the defaults
  (`kindDefaults`: a wedding is invite only and asks about plus-ones, food and a song); every part can be changed.
- **Where it lives:** one D1 row an event (`events`, its draft and its guest list as JSON read back through their guards),
  no Durable Object: nothing about it is live. `edited` moves forward on every change, so a calendar file can follow it.
- **The crew:** roles on the event's guest list (`@rustybuns/util/guests`, `EVENT_ROLES`: promoter, security, crew, artist, vip, guest).
  The owner is all of them; a role with `edit` changes the event; only the owner deletes it.
  `GET /q/events/<id>/door` says who the event lets in and the caller's own role, which its studio turns into grants (#6554), with
  when that level may walk in (`opensFor`) and the channels it plays (`channelsFor`, from the event's `sound`).
  `POST /q/events/<id>/invite` with `{ role }` answers an invite link's code for a role below the caller's.
  `where.room` is the online room: the event's page shows those it lets in a Walk in button and their own night
  (`RUN_SHEET`: before, during, after), only for a Qollab Studio link.
- **Routes:** `GET /q/events` lists yours (soonest first, undated last), `POST` makes one from `{ kind, name }` and any parts,
  `GET`, `PUT` (the parts sent replace those parts whole) and `DELETE /q/events/<id>`. Someone not on its list hears 404.
  Up to 50 events an account. `events()` in the same module is a page's side. Deleting the account deletes its events.
- **Public page** (`/e/<id>`, `app/events.tsx`): readable signed out by anyone with the link. It shows the event, its picture, its
  QR code and "Add to my calendar" (`/e/<id>/event.ics`; its SEQUENCE is `edited` in seconds, so adding the file again after a
  change moves the entry). The guest list, the plan's link and the crew's times are not on it.
- **The host's pages** (`event-host.ts`, `app/event-host.tsx`, signed in with eqosys): `/events` lists the events you own and
  makes one; `/e/<id>/host` changes it (roles with `edit`: every part, the set times and the picture) and lists its guests, 100 a
  page with a find by name (roles with `revoke` or `block`: remove, block, unblock, by the guest list's own rank rules). Someone
  removed or blocked loses their RSVP, so their ticket stops working. Invite links are cancelled where they are listed, on the
  event's page. Times are the host's own zone where the page's script runs, else UTC. Deleting an event is still the API only.
- **The picture:** one an event, JPEG, PNG or WebP by its first bytes, 500 KB at most, in D1 (`event_pictures`), public at
  `/e/<id>/picture`. The page's script shrinks a phone's photo before sending it. At most 25 MB an account (50 events).
- **RSVP** (`qollab/rsvp.ts`, signed in with eqosys): one row a person in `event_rsvps`, with their name and answers to
  `there.asks`; for a plain guest that row is their place at the event (`listWith` reads it as a guest's line), so any number up
  to `who.cap` can come. `who.cap` counts people and plus-ones, inside the write. The JSON guest list (500 at most) keeps the
  crew, the blocked and the invite links. `invite` events take only someone already on the event or with an invite link; a host
  (or a role with `invite`) makes links on the page, and a crew link joins without taking a place. Only the owner downloads the
  CSV (`/e/<id>/list.csv`). A plain guest reading `GET /q/events/<id>` sees their own line only, never the others or any invite
  code. The API's `guests` no longer names plain RSVPs to the host either: the CSV and the host's page do.
- **What a big event costs:** each RSVP and page view adds up the places taken from an index, one row read a person coming. A
  5,000 person event is tens of millions of rows; a full 100,000 one is on the order of 15 billion, about the size of the 25
  billion a month Workers Paid includes ($0.001 a million after).
- **Tickets and the door:** one signed QR ticket a person (a plus-one gets their own), on the event's page. Door mode
  (`/e/<id>/door`, roles with `door`) shows who is in against the cap. Scan with the page's camera where the browser can read
  QR codes, or with the phone's camera app (the ticket is a link to the door). A ticket lets one person in, once.
- **Deleting an account** deletes its events and takes the person off every list they joined.
- **Not yet:** the hand-off to Qollab Studio (#6076); invite, reminder and thank-you emails (shown as "coming soon", they send
  nothing); paid tickets and flyers.

## Status

All six steps are on `main`. Key rotation (Q4) is built too (`EQOSYS_PREVIOUS_KEYS`), and open parties already work (`POST /q/party?open=1` skips the friends check; same rate limit, mute and report). The erase URL (Q2) is built: set `erase` on an app in `APPS` and account delete POSTs there with an `aud: "erase"` bearer token (60 seconds, `sub` the person), three tries; the account is kept unless it answers 200. No game sets it yet.

Test: one journey with two signed-in players: make a party, join by code, ready up, start, both land in the
same room.
