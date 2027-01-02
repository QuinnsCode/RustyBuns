# Starter Game

<!-- monorepo: what we read here; a new game's copy drops it (renameStarter, apps/codesplitter/src/starter.ts) -->
> **What it proves:** a new game's first hour, already done: a small game with an eqosys sign-in, a Qollab party and a harness (`window.starterGame.state()`) an agent reads instead of screenshots. Made from the Rusty Buns starter: **New game** on the eqosys Studio page gives you a repo of your own, or `bun run new-game <id>` in the Rusty Buns repo.
<!-- /monorepo -->
<!-- maker
> **Starter Game is your game, in a repo of your own.** It came from the Rusty Buns starter with an eqosys sign-in, a
> Qollab party and a harness (`window.starterGame.state()`) already in. Change `src/game.ts` to make it yours, press
> **Deploy** in codeSplitter to put it online, then list it on eqosys and play it with friends ([Take it around the loop](#take-it-around-the-loop)).
-->

## Play it

<!-- monorepo -->
**What it is:** a tiny game of catching falling stars in a basket, made to be copied when you start a new game.

**Play:** not online yet. Run it yourself: `bun install` then `bun run dev`, in your game's repo.
<!-- /monorepo -->
<!-- maker
**What it is:** a tiny game of catching falling stars in a basket, until you change it.

**Play:** not online yet. Press **Deploy** in codeSplitter (or run `bun run deploy`), then put its address here.
-->

**How to play:** move the basket under the falling stars. A caught star is a point; miss three and the round is over.

**Controls:** Desktop: the mouse or the arrow keys. · Phone: move your finger.

**Account:** not needed: you play as a guest.

## Run it

In your game's own repo, from its top folder:

```
bun install
bun run dev              # in the browser
bun run desktop:dev      # as the desktop app
bun test                 # a round, played by the test
bun run deploy           # a preview on the web (needs a Cloudflare login)
```

`bun run deploy` builds the page and ships it with wrangler; it prints the address. `bunx rustybuns deploy` is the same
through the Rusty Buns CLI.

## What's in it

| File | What it does |
| --- | --- |
| `AGENTS.md` | what an agent reads first: where things are, what to keep true, three good first asks. Yours to add to |
| `src/game.ts` | the game: plain data and one `step`, no DOM. Rewrite this first. |
| `src/main.ts` | the page: draws, reads input, the menu, `window.starterGame` (the harness), and its page commands `starter_game_how_to_play`, `_start` and `_state` (WebMCP tools for an agent, and the Cmd/Ctrl+K list). Keep how_to_play's words on the menu: it reads them from there |
| `src/eqosys.ts` | the eqosys sign-in, the Qollab party client and the cloud save, with this game's id |
| `test/game.test.ts` | a round as a player plays it |

## Sign-in and parties

The page plays as a guest until eqosys knows the game. To turn sign-in on:

1. On [eqosys](https://eqosys.qntbr.com), open Studio, then **Add a game**: id `starter-game`, and your site's address.
2. Put the same address in `SIGN_IN_FROM` in `src/eqosys.ts`, and deploy (`bun run deploy`).

Signed in, **Make a party** gives a code to hand out; friends type it in **Join** and press **Ready**. The host's **Start**
waits until everyone is ready, then seats everyone (`state().party.seat`) and starts the round on every page, with
everyone's names along the top.

### Invite

In a party, **Invite** copies a link to it: your site's address with `?party=<code>&invite=<key>` (`state().party.link`).
Whoever opens it signs in once if they aren't yet (eqosys brings them back to the same link) and lands in that party with no
code to type, then presses **Ready**. Opened after the host's **Start**, it drops them straight into the room. The `invite`
key is the party's own link key from eqosys, not anyone's sign-in: it lets someone who isn't the host's friend in, and the
host's **relink** (`party().relink()`) makes the links handed out so far stop working. Typing the code in **Join** still works.

The page keeps the party it is in (`starter-game.party` in localStorage: the code, the invite key, whether it made it), so
leaving and opening the game again, from the Library's **Play** or anywhere, seats the player back in it with no link. It
forgets it once the party is gone or turns them away. In a party the note under the buttons says what to do next.

## Saves and Keep

Signed in, the game keeps your progress (best score, rounds played) on your eqosys account: each round's end saves it
(`saveProgress` in `src/eqosys.ts`, eqosys's cloud saves, `PUT /q/save/progress` with your token), and signing in on
another device brings it back (`loadProgress`, keeping the better of the two). Signed out, nothing is kept. The menu
shows your best; `state().progress` has `best`, `rounds` and `saved` (when eqosys last took it). Grow `Progress` with the
game; a save is up to 256 KB.

Once the game is in the eqosys Library, its page there has **Play** (your site, where you sign in) and **Keep**: what
eqosys keeps of you in it, each save and when it was written. Playing it signed in puts it on your shelf (**Pick up where
you left off**).

## Take it around the loop

From an idea to two friends in one room:

<!-- monorepo -->
1. On eqosys's Home, press **Want to make an app in the eqoverse?**, name the game in your studio's **New game**, and it
   opens in codeSplitter. Your studio keeps it as a draft.
<!-- /monorepo -->
<!-- maker
1. Done: this repo is your game, and your eqosys studio keeps it as a draft.
-->
2. In codeSplitter, press **Deploy**. Its first real deploy fills in the draft's address on eqosys, shows on the studio's Ship
   door, and puts that address in `SIGN_IN_FROM` (`src/eqosys.ts`) for you. Deploy once more so the live site has it (with
   deploy on commit on, that happens by itself). The party is already in: `party()` is the one call.
3. On eqosys's Studio tab, **Send** it. Once it's reviewed, it's in the Library with **Play** and **Keep**.
4. Two friends open the game and sign in. One presses **Make a party** and hands out the code, the other types it in
   **Join** (or opens the host's **Invite** link) and presses **Ready**, and the host presses **Start**. Both pages show the same room and both names
   (`state().party`: `room`, `seat`, `names`).

## The harness

`window.starterGame.state()` returns the round (phase, score, lives, stars), whether you're signed in, and the party.
`start()` and `aim(x)` drive it. When the game grows, grow `state()` with it.

<!-- monorepo -->
## Only in the Rusty Buns monorepo

These paths exist in the Rusty Buns repo, not in a game's own repo:

- Run it from the repo root: `bun install --frozen-lockfile`, then `cd apps/starter-game && bun run dev`.
- The `apps/qollab` test `test/full-circle.test.ts` walks the loop through the running apps, with two
  browsers in one room.
- `bun run probe starter-game` reads the harness from headless Chrome. Grow its row in `HANDLES` (`scripts/probe.ts`) with `state()`.
<!-- /monorepo -->
