# The game suite: one place to make a game

A plan, not a build (2026-12-16; picture and order: [artifact](https://claude.ai/artifact/3oPfX2UCpLLFsvqdyCGbsd)). The owner asked to bundle the Full Circle Contingent ([FULL_CIRCLE.md](FULL_CIRCLE.md))
into one game-making suite, the way a big engine's editor holds the scene, the assets, the code, play and ship in one
window. Nothing here is decided until the owner picks from it.

**The idea in one line:** a game is one codeSplitter repo, and the suite is six panels over that repo. Each panel opens
a tool we already have. codeSplitter holds the project and keeps code and assets in sync for every person and agent at
once.

## The six panels

| Panel | What a maker does | Filled today by | Missing |
| --- | --- | --- | --- |
| **Scene** | lay out a level, scrub the timeline, move cameras and lights | `apps/stage` (scene JSON, takes, lights, cast), `packages/terrain` | Stage saves to the local disk on the dev server only; it doesn't open a codeSplitter repo |
| **Assets** | find, add and preview models; rig them | `packages/models` (code-made, GLB/STL/OBJ out and in), `packages/rig` + `apps/auto-rig`, Meshy Batch Studio (drawings to GLBs), the shelf on the playground | no asset list for a repo; binaries are whole files in git (no line merges, 5 MB page cap); the Blender queue runs on our builder Mac only |
| **Code** | change the game with people and agents side by side | codeSplitter (line-by-line, review, real git), the maker's own editor or Claude Code, `native/crates/rb_core` (same-bits Rust core), `@rustybuns/util` | hiring agents from the browser: the office inside codeSplitter is #3423 (slices 1 to 3 of 7 built) |
| **Play** | run it, see its state, get a score | dev server and preview deploys, the harness (`window.<app>.state()`), `bun run probe`, the hill-climb judges, `packages/game-controls`, `packages/ui` | probe and judges are scripts in this monorepo; a maker's repo has no Play button that shows state and a score |
| **Together** | add friends, parties, rooms, saves | Qollab, eqosys Saves and sign-in, the one-box host | Qollab sold alone and on a maker's own sign-in is #3978 |
| **Ship** | put it online, on a desktop, in the store | `@rustybuns/cli` (web, desktop, box), codeSplitter Deploy and previews, eqosys Library and the hosting ask | deploy into the maker's own Cloudflare is #3978; desktop builds aren't offered from codeSplitter |

Left out on purpose: the native React renderer (`packages/render`) is a one-person experiment, not the engine.

## How a game is packaged

A game is the repo the starter makes (`bun run new-game <id>`, or **New game** on the eqosys Studio):

- `rustybuns.config.ts`: where it ships (Worker, desktop, box).
- `src/`: the game code, with its harness handle.
- `scenes/*.json`: what the Scene panel edits.
- `public/`: models and sounds, what the Assets panel lists.
- its eqosys id: the Library listing, saves and the Qollab party.

The panels read and write only these files, through codeSplitter, so every change is a reviewed change, from a
person or an agent. Shipping is Deploy (codeSplitter) then List (eqosys).

## The order of work

Each slice is usable alone.

1. **Panels on a game repo.** codeSplitter sees `rustybuns.config.ts` and shows six tabs; each links to what exists now
   (Code is the files, Ship is Deploy, Play is the preview). One place to start.
2. **Stage opens a codeSplitter repo.** A scene edit saves as a branch change for review, not to the local disk.
3. **Assets panel.** List `public/` models with a 3D preview; drop a GLB in; **Rig it** sends it through the rigger and
   back as a change.
4. **Play panel.** The preview, the harness state and the probe's errors side by side, run against the preview.
5. **Shelf into a game.** Add a part from `packages/models` or `packages/terrain` to your repo in one click.
6. **Hire from the Code panel.** The office inside codeSplitter (#3423).
7. **Ship panel in one button.** Deploy to your own Cloudflare (#3978), list on eqosys, download a desktop build.
8. **A big-file store.** Large models kept by hash beside git, only when a game outgrows whole-file git.

Later, after these: judges as a score in the Play panel; Blender jobs for makers (needs a runner that isn't our Mac).

## For the owner to choose

- Is the suite a set of tabs inside codeSplitter's repo page (this plan), or a page of its own that opens codeSplitter?
  The 2026-11-30 call says codeSplitter is the source control, not the whole IDE; tabs that open other tools keep to
  that.
- Which slice first. This plan starts with 1 because it costs little and every later slice lands in it.
