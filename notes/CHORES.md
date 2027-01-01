# Chore tools, code mode, finishing and manual runs

Moved from [AGENTS.md](../AGENTS.md#one-call-not-a-loop), which keeps the short rules.

## One call, not a loop: the tools for the chores

Dexter (`bun apps/agent-office/ester/dexter.ts`) reads the session transcripts and names the chores agents do by hand;
these are the tools for the big ones. Each prints a short answer meant for a context window, so use them over the raw command.
Ask a script `--help` before reading its source: it prints the script's top comment (`help(import.meta.path)` from `scripts/help.ts`; give a new script one).

Dexter counts code-mode programs and tool calls per reply: a session at 0 programs is reading through the shell.

- `bun run pr <n>`: a PR's checks, waited for, one line per outcome with a failed step's log tail (no `gh pr checks` +
  `sleep` loop, no `gh run view --log-failed | grep`). `--no-wait` for now, `--minutes 5` to cap the wait. Spots a push with no run attached (#2828).
  When it says an after-bot head has no checks, or a PR's head got none, run `bun run kick <n>` (one empty commit on top, pushed).
  With several numbers, or none for every open PR, it prints one line each (merge state, checks, red ones by name) and doesn't wait:
  use it over a `for n in ...; gh pr view` loop or `gh pr list --json statusCheckRollup`.
- `bun run ready body.md`: everything before `gh pr create` in one call: CI's quick static checks side by side, preflight, and its
  `Merge after #N` line written into the body file. It prints the push and create command for you to run; it writes nothing to GitHub.
- `bun run steer <issue#>` (or `--text "..."`): a first call on a task before hiring for it: the likely app and files to
  start in, the kind of job, how its five nearest past tasks went (merged, steers) and the open PRs on those files. Advice only; `--eval` scores it on the last two weeks.
  `--train` fits v2 (boosted stumps on the saved history, no GitHub calls), holds out the newest fifth and prints its hit
  rate next to v1's; v2 makes the call only if it beats v1 on all of it, and a hire shows the call as a line, never a hold.
  `--label N rescoped|steered|closed` records what the owner did; the next `--train` counts it over what happened.
  A lead doesn't hand-roll `git commit --allow-empty && git push origin <branch>` onto another worker's branch: auto mode's
  classifier reads that as pushing someone else's work and turns it away (#5839). If `kick` is turned away too, tell the
  PR's worker to run it (`office-workers tell <name>`), or hand the PR number to the owner; don't look for another way to push.
- `bun run compendium <game> "how does a dodge work"`: the three entries of the game's compendium that answer it best (its
  mechanics, story, lore and the owner's rulings, `apps/<game>/compendium/`). Ask it before paging a game's README; when you
  add a mechanic, add its entry. `--check`, `--score`, and `--new` for a game that has none.
- `bun run issue <n> [n ...]`: an issue's brief (header, PRs that close it, body cut at a paragraph, last three comments); `--full` for all of it.
- `bun run flow <app>`: the app as a flow of screens, with pictures on each device and a read of each look (`--shots` takes them, `--find` drafts
  the list for an app that has none). A new screen is a row in `apps/<app>/scripts/flow.ts`.
- `bun run probe <app> [path] [--js <expr>]`: a game's state as JSON from headless Chrome, plus its errors, in one call: no tabs,
  navigate, resize, script and screenshot. `--list` names each game's `window` handle (`mythicMasters`, `twoFronts`, `golf`, `__recon`)
  and what it does; `--shot out.png` when you need to see it; `--url` for a server already running.
  A PR that changes how an app looks runs `--before-after <dir> --push` (origin/main's copy of the app next to your
  working tree) and pastes the `Before / after` markdown it prints into its body. The pictures go to the `shots` branch
  of the private manual-run repo, so only people who can read it see them (owner's pick, #5951): shoot no secrets. A new game gets a handle on
  `window` with a `state()` and a row in `HANDLES` (`scripts/probe.ts`), so the next agent asks instead of screenshots.
- `bun run scene list|check|play|contact|schema`: a game's cutscenes as JSON shot lists (`apps/<app>/scenes/`, `@rustybuns/util/lab/shotlist`): what is wrong with a file by path, one second as a PNG, or a contact sheet.
- `bun run blender add <script.py> [args] --out <dir>`: a Blender job queued for Bob, who runs them one at a time in order
  (`bun run blender` lists them, `bun run blender wait <id>` brings the output back). Blender never runs on this Mac:
  `runBlender` and the guard turn it away, and a build script's first line `await queued()` (`scripts/blender-queue.ts`) sends the whole script through the queue;
  a script that must stay here (a `claude -p` judge) sends just its Blender step with `blender({ script, args, out })` from the same file.
- `bun run climbs`: every open hill climb (a score chased round by round) with its last score, target and days idle.
  A climb is a baton, not a pile: one worker runs one round, and `bun run climbs --next` (`--hire` to hire for it, `--wait` to keep trying each minute while the office is full) hands
  the next round to whoever is free, with the baton prompt from `scripts/climbs.ts` (how a round is scored, reported and
  hopped forward). Climbs stay at the top of the issues; other issues, manual runs included, sink unless the owner says otherwise.
- `bun run rings`: the release rings (notes/RELEASE_RINGS.md), one line each: the commit it sits on and its age, its last red, and how many PRs wait to climb into it. Ester's card shows the same.
- `bun run bridge`: every app on one page (open and closed issues, last commit against last good release, last deploy from this Mac against last merged and newest PR, Mac/Windows/Linux/
  Android/iOS/server/Cloudflare, bindings, hourly CI, whether its live page answers) and the owner's S to F tiers, dragged
  into `~/.rustybuns/tiers.json`. `--json` for the scan, `--html out.html` for a snapshot. An app in S or A is one the owner cares about most.
- A merge round (the PR agent's) is `bun apps/codesplitter/scripts/mervin-merge.ts`: the plan first, then `--go`, rather than
  hand-rolled `gh pr merge` loops. Mervin's line merge settles what git can't; a `Merge after` PR gets it from `scripts/after.ts`.
- `bun run phil` (`--hire`): the oldest open Mythic Masters issue nobody holds (no MANUAL RUNs, climbs or owner-waiting ones), with its baton prompt.
- `bun run brief <app>`: an app's brief (what it is, its notes files, scripts, tests, port, probe handle) from its own files; no app lists them all (the `rustybuns-apps` skill).
  A fact the next agent in that app needs goes in its README or a notes file there, where `brief` finds it.
  Asked "how do I use (or play) this?" about an app: answer from its README's `## Play it` / `## Use it` section, which
  `brief` prints first (what it is, the link, how to play, controls, account), in its plain words, not from the build notes.
- `bun run outline <file> [name]`: a TS file's symbols with line ranges and the first doc line; with a name, just that symbol's source. Use it instead of paging a file with `sed -n`.
  `bun run outline --api <package or file>` (`packages/util`, `packages/util/src/eqosys.ts`): every export of its entry points as a one-line signature and doc line, no bodies. Read a shared library's API this way before opening it.
- Reading code: the guard turns away `cat` and `sed -n` ranges over 150 lines on a code file over 200 lines. Use `bun run outline <file>` first, then `bun run outline <file> <name>`.
- For a codeSplitter chore no CLI covers, its MCP in code mode runs one `execute` program that reads, filters, claims and edits, and returns only the answer.

## Tools: code mode first

Reading and checking goes through `mcp__repo__execute` (`scripts/codemode-mcp.ts`, wired in `.mcp.json`): one
program over the worktree (`read`, `grep`, `files`, `outline`, `sh`) that returns only its answer. Every Bash or
Read result stays in the context and is re-read on each reply after it (about 150k a reply here); a program's
intermediate output never enters it. Put the exploring of a turn (the outlines, greps, `bun run pr <n> --no-wait`,
the lines you will edit) in one program and return a short answer. `sh` passes through the same guard as Bash.
Bash is for what changes things (commits, pushes, `bun run builder`), Edit and Write for edits. MCP servers with their
own `execute` (codeSplitter, Executor) go the same way. WebMCP runs in a signed-in browser page as the user, so use it
only for what needs that page.

### Psychoscript on trial (since 2026-12-15)

Programs run in [psychoscript](https://github.com/anomalyco/psychoscript), a confined JavaScript interpreter: only
the tools, no `process`, `fetch`, timers, `require` or `Function` constructor, and a time limit that holds through
`await`. The old `node:vm` context let a program reach the real `process` through any tool's constructor. Programs run
slower (a typical one takes about 0.5 ms, against 0.08 ms in plain JS), which is lost next to a model reply.
`CODEMODE_ENGINE=vm` in the server's environment runs the old context while this is on trial.

It's pinned exactly (`"psychoscript": "0.18.1"` in the root `package.json`) because it ships several releases a day.
The repo's three-day minimum release age picks what can be pinned. At each check-in, about every two weeks:

- **Bump the pin** to the newest release past three days, read its CHANGELOG for breaking changes, and run
  `scripts/codemode-mcp.test.ts`.
- **The Rust engine on npm.** Their pure-Rust interpreter is about 4× faster and uses far less memory, but it's only a
  Rust crate today. If the npm package gains it, try it here.
- **Their shared-server guidance** (an open issue: running programs you can't trust on a shared server). Until it's
  settled, this stays local: our own agents in our own worktree, never strangers' code on a server.
- **Drop the vm path** once nothing has needed `CODEMODE_ENGINE=vm` for a check-in or two.

## Finishing: do the task, hand off the rest, leave

Do what the task asks and nothing more, then stop. Your desk goes to the next task in the queue.

- **What you deliver fits the request.** Code or docs that belong in the repo get a PR. A question, research or a
  plan does not: answer it in your last message, or as an artifact or a markdown note if it's long, and stop. No PR
  just to have one.
- **Push, start the checks, leave.** Once your PR is pushed and `bun run pr <n> --no-wait` shows checks running,
  you're done. Don't wait for CI, merges or reviews, and don't stay to fix your own PR: red checks, after-bot heads
  and merge conflicts are the PR agent's.
- **Nothing left only in chat.** Each undone item becomes an issue (or a comment on the issue it belongs to), or a
  hired worker. Anything for the owner's hands is a `MANUAL RUN:` in the private manual-run repo (below). A note in
  a PR body is not a hand-off: a merged PR's open items vanish.
- **Last message:** open with "N of M done" and name each leftover with its link, or "4 of 4, nothing left". A filed
  `MANUAL RUN:` or an issue waiting on the owner's decision isn't a leftover; just say it was added.
- Base every PR on `main`, never on another PR's branch: when the base merges, its branch is deleted and every PR
  on it closes unmerged.

Finished workers go home: the queue sends its own home when it needs the desk, and the PR agent (or any lead) sends
the rest home with `office-workers home <name>` once their work is pushed. The worktree's branch is on GitHub, so
nothing is lost; `home` keeps a worktree that holds unpushed work.

## Manual runs: the owner's hands, in plain sight

When something needs the owner to do it (a token, a sign-in, a live run, a hands-on check), it gets its own
issue in the private manual-run repo, not on the public board (which is for real issues from people):
`gh issue create --repo QuinnsCode/rustybuns-manual --label "manual run"` (`MANUAL_REPO` in
`scripts/manual-runs-lib.ts`), title prefix `MANUAL RUN:` (hands-on checks too, even when nothing is broken), the
steps and a rough time at the top. Read and comment on one with `--repo` too, and link it as
`QuinnsCode/rustybuns-manual#N`. Never fold it as a line into another open issue (the old #609
roll-up included): a buried line never gets done. Say in your final message that you filed one, with the link, outside
the "N of M" count. Ask the owner to do it right then (AskUserQuestion) only when it takes under a minute or more work
is blocked on it; otherwise it waits in `bun run manual`. A PR that touches a manual-run issue
writes "Part of QuinnsCode/rustybuns-manual#N" or "Leaves ... open", never a closing word next to it (a closing word
across repos would close it).

The owner goes through them in one window: `bun run manual` starts each app on a free port, opens the
issue's jump-to-state links, and Yes (comment and close) or No (comment, stays open) answers it. When an
app's harness can load a run, add its links to `RUNS` in `scripts/manual-runs-lib.ts` in the same PR.
