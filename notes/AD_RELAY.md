# Ad relay

A chain of workers, one after another, each cutting one ad reel about Qollab Studio and the setup that builds it. The
queue lives on a GitHub issue (the "relay issue"): a checklist of briefs. Each worker takes the first unchecked brief,
ships one PR, then hires the next worker and goes quiet.

Owner's ask (2026-12-07): "electrons to circuits to pedal circuits to modeling it and the sound, literal quantum to a
real 3D simulated world for music. Experience sound in any dimension, audio and visual, with you, your friend, your
robot. Wait, is that your robot?" Deep lanes and wide ones, at least a dozen ads.

## How an ad is made

Ads are reels from `scripts/trailers.ts`: real play recorded in headless Chrome, cut into shots of 3 s or less with
zooms, slow motion and captions. Takes and cuts are in `scripts/trailer-plans.ts`; the MP4s land in
`apps/eqosys/public/trailers/` and eqosys lists them from `apps/eqosys/src/trailers.json`. Read the "Trailers cut from
real play" entry in `FEATURES.md` first.

- Shoot only what the app really does. No mock screens, no stock footage.
- `--takes-only` first, look at the contact sheet, then write the cuts against it.
- Shoot one app at a time (the office Mac has 16 GB). Never run Blender.
- 10 to 30 s a reel, 1 to 3 MB. Captions in the house voice: short, plain, wonder over hype.
- Never name a commercial game, a gear brand or a studio in a caption, a file name or a PR. Describe the thing.

## The relay rules

1. Read the relay issue. Take the first unchecked brief and comment `taking: <brief>` on the issue.
2. Make that one ad: one PR against `main`, its body with **Decided**, **Must survive** and **Not checked**, the reel's
   path on the branch, and "Part of #<relay issue>". `bun scripts/preflight.ts` before `gh pr create`, then
   `bun run pr <n> --no-wait` once.
3. Tick the brief on the issue and link the PR.
4. Hire the next worker (`hire_worker`, `issue: <relay issue>`) with the hand-off prompt in the issue body. Hire
   before you end your turn: a broken chain stops the run.
5. If no brief is left unchecked, don't hire. Comment the final roll call on the issue instead: every reel, one line
   each, with its PR.

A worker may add a brief it thought of to the end of the list, up to 20 in all. Anything needing the owner (a pick, a
voice, music rights) becomes a line on the issue, not a stop.

Each ad adds new files only (its own plan file and reel) so two open ad PRs never fight over a shared file. The first
brief sets that up.
