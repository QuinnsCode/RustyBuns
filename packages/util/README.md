# @rustybuns/util

The small helpers every Rusty Buns app shares: guards, bytes, JSON replies, rate limits, game rooms, sockets,
eqosys sign-in and more. Plain TypeScript files, one per job; import the one you need
(`import { obj, str } from "@rustybuns/util/guard"`). `bun run outline --api packages/util` lists every export.

## Three sides

Each module says where it runs. A new one says it in its own first comment, `// Side: shared`, and needs no line in
[api.json](api.json) or `package.json`, so two new modules never clash; the older ones are listed in api.json.

| Side | Runs in | May import |
| --- | --- | --- |
| `shared` | a page, a Worker, Bun | only other shared modules (no packages, no `node:`) |
| `web` | a page | shared and web |
| `server` | a Worker or Bun | shared and server |

So a shared type or guard is written once and both ends of the wire import it. A shared module also works as
a plain file somewhere else: `bun scripts/util-api.ts --copy guard http <dir>` copies it and the shared modules it
imports, nothing more.

## Two speeds

- **Stable** (`stable` in api.json: the root, `guard`, `bytes`, `http`, `limits`, `room`, `socket`, and what the root
  re-exports). Their exports are written down in [API.lock](API.lock), one signature a line. Adding an export is
  free: run `bun scripts/util-api.ts --update`. Changing or removing one takes
  `bun scripts/util-api.ts --update --break "why"`, which writes the change and the reason to `BREAKING.md` for the
  stable ring's release notes. Keeping the old export beside the new one is usually kinder.
- **Moving** (everything else). No promise: change it as the apps need.

## Lab

`src/lab/` is the wild end. Drop a file in (`src/lab/my-idea.ts`) and import it as `@rustybuns/util/lab/my-idea`:
no side, no lock, no api.json line. Only lab files may import lab, so nothing stable stands on it. When an idea
earns its keep, move it up to `src/`, give it a side, and it is a normal module.

## The check

CI runs `bun scripts/util-api.ts`: every module has exactly one side, imports go the right way, nothing outside lab
imports lab, and the stable exports match API.lock.

## Cut before you add

Grep before writing a helper. If it exists twice, pull it up and delete the copies in the same PR.
A PR that deletes more than it adds is the goal. codeSplitter's own helpers are in [its AGENTS.md](../../apps/codesplitter/AGENTS.md).

- Every app with a page has a Cmd+K menu (owner, 2026-11-27): `mountPalette({ button: true })` from `@rustybuns/util/palette`,
  over the same `addCommands` list its WebMCP tools use, so what an agent can call a person can press. A new app
  starts with one. On a phone the corner button slides away while the page scrolls down and comes back going up. A command that is a button the page has is `buttonCommand(selector, ...)` from
  `@rustybuns/util/commands`: listed while that button is on screen. Agent Office keeps its own Cmd+K. The framework
  samples (`apps/frameworks/*`) have no menu, on purpose (owner, 2026-11-27): don't add one. The parked
  tscircuit-desktop gets one when it is brought back.
- A character that chooses what to do, and says why: `@rustybuns/util/decide` ([card](pieces/decide.md), and geese to play with:
  `bun packages/util/pieces/samples/decide.html`). Don't write another scorer.
- A game's model credits (the `public/baked/credits.json` that `bun run bake <app> --go` writes) are a Cmd+K "Credits"
  entry from `creditsCommand()` in `@rustybuns/util/credits`; `isCredits` is the one guard for both ends.
- Game pieces: `Steps` in `@rustybuns/util/steps` is the loop that runs a game at one steady rate; don't write another
  accumulator. Each piece has a card with its good numbers in [pieces](pieces/README.md), and every mechanic our
  games have is listed in [notes/GAME_PIECES.md](../../notes/GAME_PIECES.md).
- `clamp`, `clamp01`, `lerp`, `esc`, `mulberry32` and `nextRandom` (a seeded stream kept on a sim's own state) are in
  `@rustybuns/util`: import them. A seeded sim that must play the same on every machine does its trig through
  `@rustybuns/util/dmath` (`sin`, `cos`, `atan2`, `exp`, `log`, `pow`, `hypot`: fdlibm in plain arithmetic), never `Math`,
  whose last bit differs between macOS and Linux. Chance that belongs to a place (what grows on this square) is `cellDice` in `@rustybuns/util/cell`, not a new hash. A game world's `TokenBucket`, `RoomMintGate` and `originAllowed` are `@rustybuns/util/limits`; its socket type,
  `WebSocketPair`, upgrade, attachment and fan-out are `Sockets` in `@rustybuns/util/room` (no `declare const WebSocketPair`, no `ws: any`);
  a page's socket (queue until open, decode every frame, retry after a close) is `connectSocket` in `@rustybuns/util/socket`.
  A JSON reply is `json` (or `privateJson`, which no cache may keep) in `@rustybuns/util/http`; a client's unchecked body is
  `readBody` there, and a body or reply read through a guard is `readJson` / `getJson`. A local server's default port
  is a row in `PORTS` (`@rustybuns/util/ports`), one number per service; `portArg` reads `--port 4790` or `--port manual`. `hex`, `b64url`, `digest` and `sha256`
  are `@rustybuns/util/bytes`. Don't write a local `const json = ...` again.
- Email goes out through `sendMail(env, msg)` in `@rustybuns/util/mail`, over the `send_email` binding
  (`EMAIL: { type: "send_email", allowedSenderAddresses: [MAIL_FROM] }` in rustybuns.config.ts) from `MAIL_FROM`
  (`no-reply@qntbr.com`), or from `EMAIL_FROM` when the app sets its own (#6964).
  `msg` is one `Mail` (the guard a fake binding in a test reads back too): `to`, `subject`, `text`, optional `html` and
  sender `name`; `linkMail(to, subject, lines, link)` builds the house account email. It never throws: `""` when it went,
  else why not, logged (no binding, so dev and tests send nothing; a wrong shape; the binding's error). `mailOn(env)` says
  whether mail is on (the binding is there). Don't call `env.EMAIL.send` by hand.
- Email comes in through `onEmail(handler)` in `@rustybuns/util/mail-in`, as the Worker's `email` export for
  `worker.email` in rustybuns.config.ts (#7005). It reads `message.raw` once, parses it with postal-mime and hands the
  handler one `Inbound` (envelope `from`/`to`, `subject`, `text`, `html`, `name`); a wrong shape gets `setReject`.
- Wall clocks in a time zone are `@rustybuns/util/zone`: `Zone` (the guard for "Europe/London"), `wall(t, tz)` (what a
  clock there reads) and `fromWall(y, m, d, h, mi, tz)` (the moment it reads that), with only Intl. Don't hand-roll offsets.
- What a route answers is one guard that both the server and the page import (`apps/park-hide-seek/src/api.ts`,
  `CheckoutReply` in skate-tech-park's `shop.ts`): the server writes `json(x satisfies Reply)`, the page reads
  `getJson(url, Reply)`. Never a `Record<string, unknown>` or an `as { ... }` on each side of the wire.
- Word search over texts in memory is `bm25Index` and `bm25` in `@rustybuns/util/bm25`: no server, no model, works in a page
  offline. A game's compendium (mechanics, story, lore, rulings) is entries in markdown read by `@rustybuns/util/compendium`;
  ask one with `bun run compendium <game> "..."`.
- A shot, a blast or a pickup is one line of numbers, played by `effects()` in `@rustybuns/util/sound`; `place` turns where it
  happened into how loud and which side. Its card, with the good numbers: [pieces/sound.md](pieces/sound.md).
- An MCP server over a list of commands is `mcpAnswer(tools, msg, server)` in `@rustybuns/util/mcp`, with `McpMessage` the
  guard for what comes in: initialize, ping, tools/list, tools/call. The app keeps only its transport (a stdio line in
  fm-daw's `scripts/studio-mcp.ts`, one POST in Excalibrawl's `/api/mcp`).
