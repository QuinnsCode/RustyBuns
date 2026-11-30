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
5. **Deploy into your own Cloudflare, and Qollab sold alone** ([#3978](https://github.com/QuinnsCode/RustyBuns/issues/3978)).
6. **The office inside codeSplitter** ([#3423](https://github.com/QuinnsCode/RustyBuns/issues/3423)), so a maker can hire
   agents from a browser instead of our Mac.
7. **Many games on one box, run on Linux** ([#4084](https://github.com/QuinnsCode/RustyBuns/issues/4084), a manual run). The
   deploy already packs several apps on one server (`targets.box.apps`, #5515).

Done since 11-08: new game from a template (#4053), the shelf (#4054), the Library listing design and build (#4055, #4075), the one-box
measurement (#4056) and the shared box host (#4083, #5515).
