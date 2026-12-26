# The Full Circle Contingent

The owner's mission (first drawn 2026-11-08, sharpened 2026-11-30). We built tools to make our own apps, and each
tool turned out to be a product. Put them in a row and you get one loop. **An idea goes in. A shipped app that people
use together comes out. What it teaches us goes back in.** Four products, each with one job:

| Product | Its one job | Like | Says |
| --- | --- | --- | --- |
| **Rusty Buns** | the idea engine | an engine | "Write it once. It runs on the web, the desktop and a server." |
| **codeSplitter** | the source control for your agents | GitHub, built for agents | "A dozen agents on one repo, and nothing ships that a person hasn't read." |
| **eqosys** | where apps live, get found and ship | a game store crossed with GitHub | "One account for your games, friends, saves, and the studio where you make them." |
| **Qollab** | multiplayer, added in one call | a party-and-rooms kit | "Friends playing your game together this week." |

This page is the map and the order of work. Each product's own design stays in its own doc (linked below).

## The loop

```
   an idea
      │
      ▼
   codeSplitter ──── agents and people edit a Rusty Buns app, line by line, side by side
      │                                  ▲
      ▼                                  │ what we learn: fixes, parts for the shelf
   Rusty Buns ────── deploys it (preview first), then the harness tests it:
      │              window.<app>.state(), bun run probe, WebMCP
      ▼                                  │
   eqosys ────────── it is listed: Play, Keep, Make, Ship. Players find it.
      │                                  │
      ▼                                  │
   Qollab ────────── friends, parties, room codes, saves ──┘
```

Edit, deploy, test, repeat, until enlightenment. **The loop is the product.** A feature that makes one step faster
or makes the next step easier to find comes before a feature that stands alone. When you touch one of the four,
ask: does this page point to the next step?

## The calls (2026-11-30)

**codeSplitter is the source control part of an agent IDE, not the whole agent IDE.** It holds the code, the
line-by-line history, threads, reviews, merges and deploys. The editor, the terminal and the agent's own loop stay in
whatever the person already uses (Claude Code, an editor, Agent Office). codeSplitter is what they all write to. So
it puts its effort into what only it can do: many agents in one file at once, a person reading every change before it
ships, and git that keeps going when a cloud is down. It doesn't try to be another editor.

**codeSplitter keeps its own sign-in, and eqosys is one button on it.** A developer arrives from GitHub, not from a
game store, and a password manager such as 1Password already takes the pain out of "one more account". So
codeSplitter keeps its own accounts (email and password, GitHub, personal tokens for agents) and adds **Sign in
with eqosys**. eqosys is already an OpenID provider (`apps/eqosys/src/oauth.ts`) ([#6700](https://github.com/QuinnsCode/RustyBuns/issues/6700)).
It works the other way too: eqosys's Make door opens codeSplitter already signed in. Neither product needs the
other to work. Each is better with the other.

**eqosys is the store crossed with GitHub, and later the host.** It's where an app gets found (the Library),
kept (Saves, Achievements) and made (the Studio, with codeSplitter behind the Make door). Hosting other people's games
is a demand test before it's a product: a **"Want us to host your game? Talk with us"** button adds the maker to
an interest list ([#6701](https://github.com/QuinnsCode/RustyBuns/issues/6701)). We build hosting when the list
says to.

**"Make an app in the eqoverse."** One button on eqosys's Home starts the whole loop. You name the app, it opens in
codeSplitter inside eqosys, and the Ship door gives two choices: **deploy to my own Cloudflare**
([#3978](https://github.com/QuinnsCode/RustyBuns/issues/3978)) or **host it for me** (the interest list, for now)
([#6702](https://github.com/QuinnsCode/RustyBuns/issues/6702)).

**Qollab is the multiplayer you add, not a platform you move to.** Your game keeps its own ticks and world.
Qollab handles the lobby, the reconnects and the chat around it. It's built into eqosys for every Q game, and
it's sold alone once it takes a developer's own sign-in ([#3978](https://github.com/QuinnsCode/RustyBuns/issues/3978)).

**Every product shows the next step.** codeSplitter offers "Ship it, then list it on eqosys". An eqosys app with no
multiplayer offers Qollab. Qollab points back to eqosys for sign-in and a library. Each step is shown once and can
be closed ([#6703](https://github.com/QuinnsCode/RustyBuns/issues/6703)).

## Say what it does for you, not how

On pages, pitches, READMEs and store listings, say what the person gets. Keep how it works for the docs and the code.
The how is ours. Telling it on every page gives away the recipe and tells the reader nothing they asked for.

| Say | Not |
| --- | --- |
| Three agents can change one file at the same moment. | Each file is a Durable Object with line ids. |
| Your git keeps going when a cloud is down. | Local-first sync to Cloudflare Artifacts. |
| Nothing ships that a person hasn't read. | Deploy gate on token scope and approval state. |
| Write it once: web, desktop and a server. | Bun, Rust cores, Workers and a compile step. |
| Friends playing together this week. | One Durable Object per room, WebSocket fan-out. |
| Your saves follow you to any device. | Per-user sealed blobs in a regional D1. |
| Your tenth game costs close to nothing to keep up. | In-process Durable Objects on a shared Linux box. |

The "Under the hood" parts of each README stay. They are for the person who already decided to look.

## Each piece, and what we have

| Piece | What it is here | Today |
| --- | --- | --- |
| **Engine** | Rusty Buns: write once, ship to a Worker, a desktop binary or a Linux box ([ROADMAP.md](ROADMAP.md)); pure Rust cores built three ways ([STORES.md](STORES.md)) | built; many games on it |
| **Shelf** | the parts our apps share: `packages/models`, `packages/rig`, `packages/terrain`, `packages/game-controls`, `packages/ui`, `packages/render` | listed on the playground shelf ([#4054](https://github.com/QuinnsCode/RustyBuns/issues/4054)); a maker's own parts not yet |
| **Templates** | every `apps/*` a maker can start from; `bun run new-game <id>` and New game on the Studio tab ([apps/starter-game](../apps/starter-game/README.md)) | built |
| **Harness** | how an agent sees and drives a running app: `window.<app>.state()`, `bun run probe`, WebMCP ([WEBMCP.md](../WEBMCP.md)) | each game has one, by convention; the starter ships one |
| **Office** | Agent Office in the Druids skin, inside codeSplitter ([MOVE.md](../apps/agent-office/MOVE.md)) | runs as a Bun binary; the move is [#3423](https://github.com/QuinnsCode/RustyBuns/issues/3423) |
| **Source control** | codeSplitter ([README](../apps/codesplitter/README.md)), Mervin for merges, git kept out of the maker's way | live |
| **Store and studio** | eqosys: Home, Library, Saves, Achievements, Studios with Play, Keep, Make, Ship ([VISION.md](../apps/eqosys/VISION.md)) | live; Make and Ship doors wired |
| **Multiplayer** | Qollab: friends, parties, room codes, spaces, saves ([README](../apps/qollab/README.md)) | live for our games; sold alone is [#3978](https://github.com/QuinnsCode/RustyBuns/issues/3978) |

## One box

The engine runs Durable Objects and sqlite in-process ([ROADMAP.md](ROADMAP.md), the `ws / stateful` row), so many
small games can share one Linux host instead of one Worker and set of bindings each. Hot games stay on Cloudflare. The
long tail packs onto a box. This is also what makes "host it for me" cheap enough to offer.

Measured with `bun scripts/one-box.ts` (#4056) on the builder Mac (darwin-arm64, Bun 1.4.3), 16 rooms of 4 players in each game, held 20 s:

| Game | Idle | 16 rooms in |
| --- | --- | --- |
| park-hide-seek | 43 MB | 63 MB |
| git-recon | 28 MB | 41 MB |
| both | 70 MB | 104 MB |

A room costs about 1 MB on the box. On Cloudflare an awake room bills its full 128 MB of Durable Object duration:
$0.0058 an hour past the 868 room-hours Workers Paid includes, $4.15 a month for a room open around the clock.
So a 4 GB box (a CPX22, EUR 19.99 a month) holds about 60 games like these, about 30 cents a game, where each
always-busy room on Cloudflare is $4. The same run on Linux is [#4084](https://github.com/QuinnsCode/RustyBuns/issues/4084) (a manual run).

## The order of work

1. **Sign in with eqosys on codeSplitter** ([#6700](https://github.com/QuinnsCode/RustyBuns/issues/6700)). This is the
   seam between the two biggest pieces, and the rest of the loop assumes it.
2. **Each product shows the next step** ([#6703](https://github.com/QuinnsCode/RustyBuns/issues/6703)). It's cheap,
   and it's what makes the loop feel like one product.
3. **"Want us to host your game? Talk with us"** ([#6701](https://github.com/QuinnsCode/RustyBuns/issues/6701)). It's one
   table and one form, and it tells us whether hosting is worth building.
4. **"Make an app in the eqoverse"** ([#6702](https://github.com/QuinnsCode/RustyBuns/issues/6702)), after 1 and 3.
5. **The whole loop, walked as a new maker and kept walking** (done 2026-12-16, below). Every break on the way fixed, and
   one journey test that goes from New game to a friends' party through the real eqosys and the real codeSplitter.
6. **Deploy into your own Cloudflare, and Qollab sold alone** ([#3978](https://github.com/QuinnsCode/RustyBuns/issues/3978)),
   behind the Ship door's "Deploy to my own Cloudflare", which opens the maker's own repo.
7. **The office inside codeSplitter** ([#3423](https://github.com/QuinnsCode/RustyBuns/issues/3423)), so a maker can hire
   agents from a browser instead of our Mac.
8. **Many games on one box, run on Linux** ([#4084](https://github.com/QuinnsCode/RustyBuns/issues/4084), a manual run). The
   deploy already packs several apps on one server (`targets.box.apps`, #5515).

Done since 11-08: new game from a template (#4053), the shelf (#4054), the Library listing design and build (#4055, #4075), the one-box
measurement (#4056), the shared box host (#4083, #5515), and order items 1 to 4: Sign in with eqosys (#6700), each
product shows the next step (#6703), the hosting interest list (#6701) and "Make an app in the eqoverse" (#6702); and
item 5, the whole loop walked as a new maker with its breaks fixed and a journey test that keeps it so (2026-12-16).

## Overnight 2026-11-30: calls that stand

Order items 1 to 4 shipped that night in two PRs, both merged: **#6708** (codeSplitter: Continue with eqosys, and
List it on eqosys after a deploy) and **#6710** (eqosys: the hosting ask, Make an app from Home, the loop's next-step
lines). Every call, with the other options and the undo cost, is in
[#6707](https://github.com/QuinnsCode/RustyBuns/issues/6707). Its one leftover, Make links adding `?signin=eqosys`
(#6709), went out in #6710. Nearly every call is cheap to undo. These are the ones to know before changing the code:

| Call | PR | Why look |
| --- | --- | --- |
| A codeSplitter account is linked to an eqosys sign-in only when eqosys says the email is verified; a verified eqosys email counts like GitHub or Google, handle grants and `ADMIN_EMAIL` included [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6707#issuecomment-7273884549) | #6708 | Medium to undo: linked accounts stay linked |
| An unverified eqosys email that matches an existing codeSplitter account is refused, not given a second account (emails are unique) [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6707#issuecomment-7274007411) | #6708 | Differs from the lead's call; medium to undo |
| The button shows only when `EQOSYS_ISSUER` is set: prod sets it, `office-preview` sets it empty, because eqosys hands a sign-in back only to the live address [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6707#issuecomment-7274007411) | #6708 | No eqosys sign-in on a preview |
| `?signin=eqosys` is followed by the page, not a server redirect, so the `#/…` part survives [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6707#issuecomment-7274007411) | #6708 | Don't move it to a 302 |
| The hosting ask and the two Ship choices show only on a studio's own games, not on QNTBR's apps or a pulled game; any studio member may ask, one ask per person per game [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6707#issuecomment-7274088971) | #6710 | Who sees the ask |
| The ask is personal data (consent): on the privacy page and in the download, gone with the account or studio, but with no withdraw button and no expiry [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6707#issuecomment-7274088971) | #6710 | Privacy wording |
| The ask is a plain form post (`/do/studio-host`), with no `eq_` tool or JSON API; only the super admin reads the **Hosting asks** list (newest 200) [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6707#issuecomment-7274088971) | #6710 | Agents can't ask or read it |
| "Deploy to my own Cloudflare" links to the game's own repo in codeSplitter, or the deploy guide while eqosys doesn't know the repo, until #3978 builds the button [[log]](https://github.com/QuinnsCode/RustyBuns/issues/6707#issuecomment-7273884549) | #6710 | Swap the link when #3978 lands |

The **List it on eqosys** card and the Qollab line are closed per repo or per game in this browser only
(localStorage), not on the account.

## Overnight 2026-12-03: what it left

The whole night, with every decision and report, is [#6974](https://github.com/QuinnsCode/RustyBuns/issues/6974).
This is what stands now.

**The maker's half of the loop works outside the monorepo.** A proof run on main `1afc40848` made a new game from the
starter, cloned it out, ran `bun install`, `bun run dev`, the probe handle, this machine's checks and a (faked) preview:
10 of 10 steps passed. The build is covered by `scripts/new-game.test.ts` in CI.

| PR | What a maker gets |
| --- | --- |
| #6992 | New game keeps a draft with no studio (a solo studio `<name>'s games` is made first); Make opens a game already made; a draft says what's next; party buttons hide inside a party |
| #7000 | A new game installs and builds in its own repo before 0.1.12 is on npm (vendored tarballs, #6842) |
| #6996 | codeSplitter desktop with GitHub out of reach: the starter comes from this checkout, backups on any repo, no bare status numbers |
| #7035 | A repo started on the desktop can go out to GitHub later, as a Push out mirror (#6993) |
| #7029 | A preview shows no git words, and a green one points to Deploy, then the Studio (#6987, #6988) |
| #7014 | The four READMEs open with this page's Says line, then the next step of the loop |
| #6983 | Park Hide & Seek iOS: a Privacy link and the App Store text (not compiled yet: Bob was off) |

**Calls to know before changing these** (the undo cost is in each #6974 line):

- The starter's vendored tarballs (`apps/starter-game/vendor/`) are temporary. Once `@rustybuns/*` 0.1.12 is on npm,
  delete `standalone` and `VENDOR` in `apps/codesplitter/src/starter.ts`, the folder, and `--vendor` in
  `scripts/new-game.ts`. Until then, repack with `bun run new-game --vendor` after a util change the starter uses.
- On the desktop the starter comes from the files git tracks in this checkout; if any is missing on disk, it digs from
  GitHub instead. GitHub not answering is `503 GitHubUnreachable`.
- A preview still comes down right after its check. A green one reuses the **List it on eqosys** card, with Deploy first.
- Sending a repo out always starts as **Push out**; old commits go up as they are, not restamped. A repo with a crew's
  copy is refused (`CrewCopy`).

**Waiting on the owner:** pick one of the four front-page tries (links in #6974), turn Bob on so the iOS shell and
Park Hide & Seek build in a simulator (rustybuns-manual#15), and deploy eqosys and codeSplitter from main.

**Still open from the night:** [#6842](https://github.com/QuinnsCode/RustyBuns/issues/6842) (until 0.1.12 is on npm),
[#6990](https://github.com/QuinnsCode/RustyBuns/issues/6990) (a local `git clone` hang),
[#6994](https://github.com/QuinnsCode/RustyBuns/issues/6994) (checks drop proxy settings, a decision first),
[#6995](https://github.com/QuinnsCode/RustyBuns/issues/6995) (small labels in a starter repo),
[#7032](https://github.com/QuinnsCode/RustyBuns/issues/7032) (preview panel at three widths) and
[#6654](https://github.com/QuinnsCode/RustyBuns/issues/6654) (the owner's boxes on local-first git).

## Walk 2026-12-16: a new maker, from Home to a friends' party

A fresh account walked the loop on this machine, nothing deployed: eqosys's dev server, and codeSplitter in-process
beside it, signed in through that eqosys. Each step, what broke, and what it does now:

| Step | What a new maker met | Now |
| --- | --- | --- |
| eqosys Home | **Want to make an app in the eqoverse?** opens the Studio tab with New game | the same |
| Name it | New game asked first for "its id, like rocket-golf"; a name like "Moon Golf" failed the box. A bad one spoke of https origins | It asks for a name; the id is made from it. A short or taken name says so on the form |
| Open in codeSplitter | The link always went to the live codeSplitter, so the loop couldn't be walked anywhere else | eqosys sends it to `CODESPLITTER_URL` when set (`VITE_CODESPLITTER_URL` under `bun run dev`) |
| Signed in through eqosys | eqosys asks once: Continue to codeSplitter | the same (a person says yes to each app once) |
| Pick a handle | Told "Sign in, then press New game on eqosys again" while signed in; after the handle, an empty profile, and the game never made | "Pick your handle, then Moon Golf is made", and the New game dialog opens right after |
| An agent edits it | A token's commit lands | the same |
| Ship, preview first | Ship opened on "the Worker and what it binds, with what `protect: true` keeps through destroy". The agent's commit, rightly, waits for her to read it, but the diff was the whole starter with its vendored tarballs, "cut short: read the rest in the repo" | Ship says what it does in plain words; the diff starts after the starter's own first commit, so she reads just the agent's change |
| Listed on eqosys | The first real deploy fills in the listing's site; review lists it | the same, now tested through the real codeSplitter |
| Friends get a party | Party, code, Ready, same room, saves | the same |

`apps/qollab/test/full-circle.test.ts` walks all of it in one go: the real eqosys routes, codeSplitter in-process
(sign-in, handle, starter, an agent token's commit, her approval, a preview with the deploy stood in for, the first real
deploy's report with a refreshed token), then two players in headless Chrome. "Deploy to my own Cloudflare"
opens the game's own repo since 2026-12-24. Left over: a person can't click the loop through on one machine without a small server
script ([#8164](https://github.com/QuinnsCode/RustyBuns/issues/8164)).

### Play before you ship (2026-12-23)

A friend with no game knowledge now plays and changes a game before anything is deployed. Name it on eqosys, press **Make it**
in codeSplitter, press **Play it**, and paste one prompt into any AI.

- `apps/codesplitter/src/play.ts` serves the repo as the running game (types stripped, npm packages from esm.sh), sandboxed as a
  profile page is. `play-eqosys.ts` stands in for `@rustybuns/util/eqosys` there and asks the page around the game.
- `/play/<id>` on eqosys (`app/play.tsx`, `app/play.client.ts`) is that page: it holds the token, and does the party and the saves.
  The messages between them are `@rustybuns/util/play`, one guard for both ends.
- Tested with simple prompts and a real AI, at most $0.75 and 5 minutes each: restyle, new rules, sound, a different game, 3D and a
  two-player race all ran the first time they were tried once the guide said what a party can do.
- What a party can't do from here: move two players in one shared world. It carries chat-sized messages, about one a second.

`apps/qollab/test/play-link.test.ts` walks it in headless Chrome, and `test/play-rig.ts` is the stage it runs on: qollab's lane
is the one that installs both apps.

### Walk it on this machine

Run eqosys with `VITE_CODESPLITTER_URL=http://localhost:<port> bun run dev` in `apps/eqosys`, and serve codeSplitter's
in-process app (`local()` in `apps/codesplitter/src/local.ts`) on that port with `EQOSYS_ISSUER` set to eqosys's dev address.
eqosys's dev server lets a loopback app sign in (`LOOPBACK_RETURNS`). Never point either at a live service.
