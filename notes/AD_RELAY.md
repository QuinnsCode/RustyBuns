# Tour relay

A chain of workers, one after another, each building one Tour marketing page in Qollab Studio (`apps/fm-daw`): a
ready-made page that explains one offering to someone new, with live demos inside. The queue lives on GitHub issue #7509, a
checklist of briefs. Each worker takes the first unchecked brief, ships one PR, then hires the next worker.

Owner's ask (2026-12-07): "electrons to circuits to pedal circuits to modeling it and the sound, literal quantum to a
real 3D simulated world for music. Experience sound in any dimension, audio and visual, with you, your friend, your
robot. Wait, is that your robot?" Then: "whole pages, not one sentences: whole mini examples of all these deep dives
or ways to conceptualize what I have here. As marketing pages: ready-made examples to explain to people all these offerings I have inside." Deep lanes and wide ones, at least a dozen. Short video reels were tried
first and turned down.

## What a Tour page is

- Written for someone who has never seen the app: a hero (the promise plus a live demo) → 4 to 6 sections, each with a
  live widget and a few short lines on what you see and why it matters → who it is for → a "try it" link into the real
  room, lesson or tool. Sell only what is really there. Its own URL, title, description and share card (og:image).
- Built from the real parts: lesson figures in `src/learn/`, the audio engine, the amp and pedals, circuits, rooms,
  QDJs. Import them, never copy them. If a part can't be embedded, link into it.
- Sound you can touch on every page, starting only after a tap.
- House rules: the clay palette, Lucide icons and no emojis, no one-sided borders on rounded boxes, every screen size
  from a phone up, the page in Cmd+K.
- One page adds only new files (`src/tour/pages/<name>.ts`, found by the Tour index), so open Tour PRs don't fight
  over a shared file. Brief 1 sets that up.

## The relay rules

1. Read #7509. Take the first unchecked brief and comment `taking: <brief>`.
2. Build that one page: one PR against `main`, its body with **Decided**, **Must survive** and **Not checked**, and
   "Part of #7509". Run `bun scripts/preflight.ts` before `gh pr create`, then `bun run pr <n> --no-wait` once.
   A visual PR adds `bun run probe fm-daw --before-after <dir> --push`.
3. Tick the brief on #7509 and link the PR.
4. Hire the next worker (`hire_worker`, `issue: 7509`) with the hand-off prompt in the issue body, before you end
   your turn. A broken chain stops the run. If the office says files collide, hire with `hold`.
5. If no brief is left unchecked, don't hire. Post the roll call on #7509 instead: every page, one line each, with
   its PR.

A worker may add a brief it thought of to the end of the list, up to 20 in all. Anything that needs the owner (a pick,
a voice, a model) becomes a line on the issue, not a stop. Never name a commercial game, gear brand or studio.
