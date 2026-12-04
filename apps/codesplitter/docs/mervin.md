# Mervin

Mervin is codeSplitter's merge engine: the line-id merge (`src/lines.ts`), the resolver levels and the
merge plan (`src/merge-plan.ts`) that puts clashing PRs in waves. It swerves out of the way of merge conflicts.

**Don't be the conflict in your git.** Git that keeps going.

Mervin keeps on swervin, so your agentic merge conflicts can stop hurting. Everyone has that "database guy";
Mervin is your agentic git and merge guy, out here solving the problems so your agent doesn't have to.

Mervin is built for the agentic era but is not an AI. It is a deterministic merge engine: no model, no
prompt, no sampling, so the same three inputs give the same merge every time, for free, in milliseconds.
It is designed for maximum collaboration with minimal friction: many agents and people on one repo at once,
their merge conflicts dissolving into merge solutions instead of piling up as work. A model only gets involved
when Mervin hands back a card, and then with the context to answer it.

Mervin is the merge engine this agentic era needs, and layered with a sync layer it makes agents go brrrr.
Let Mervin bring the intelligence to your merges, so you don't spend precious token budget on them and
human minds are free to steer the digsite.

The bigger picture, with Ester: [mervin-and-ester.md](mervin-and-ester.md).

Design note for running it locally and on Cloudflare: [mervin-engine.md](mervin-engine.md).

Real numbers on where a swarm of PRs got stuck, and which helper each jam belongs to: [jams.md](jams.md).

## Try it on your repo

```sh
bun scripts/mervin-try.ts https://github.com/you/your-repo.git   # or a local path
```

Clones the history bare (nothing checked out, nothing written to a local path) and says, in words, how many of the
conflicts your merges hit Mervin would have settled, how many merges needed no person to stop and resolve, and how
many fights the merge plan flagged while the PR was open. It reads merge commits, so a repo that squash-merges
every PR has nothing to replay and the report says so.

## The live count

Every merge that lands adds to a counter, and every stretch both sides changed that Mervin blended with no card and
nobody picking a side adds to a second one. `GET /api/stats` returns `{merges, solved}` and the landing page shows
them. D1 (`site_stats`) holds the counts; the `STATS` KV namespace holds a copy for a minute, so a visit is one KV read
and D1 is read about once a minute (`src/stats.ts`).

## The goal: 80% of fights seen coming

A PR "fights" when git's merge of it onto main conflicts. Mervin's goal is to flag **80% of the PRs that
will fight** while they are still open, so they can be ordered into waves or have the overlap settled early
instead of two agents finding out at merge time. Precision counts too: a flag that never fights is wasted
waiting.

## The scorecard

```sh
bun scripts/mervin-score.ts [repo ...] [--limit 200] [--json]
```

For each real merge commit of a branch into the mainline, the truth is git's merge of the two parents. The
predictors see only the branch's midpoint commit and the mainline as of that commit's date, then report
recall (fights flagged ahead) and precision (flags that fought) for four predictors: `overlap` (both sides
touched a file), `clash` (git's merge of the midpoints already conflicts), `lines` (the line-id merge of the midpoints
leaves cards) and `plan` (a commit that landed on the mainline since the base clashes with the midpoint on a file both
touched: the merge plan would have put the branch in a wave behind it). For what Mervin does once branches meet, see `mervin-corpus.ts` below.

### Recall on a corpus with real merges (expressjs/express)

```sh
git clone --bare https://github.com/expressjs/express.git express.git   # 11 MB
bun scripts/mervin-score.ts express.git --limit 400
```

Measured 2026-10-13: 202 merged PRs, 67 fought.

| Predictor | Flagged | Recall | Precision |
|---|---|---|---|
| overlap | 68 | 91% | 90% |
| clash | 62 | 88% | 95% |
| lines | 54 | 79% | 98% |
| plan | 57 | 84% | 98% |

The plan clears the 80% goal at 98% precision; the line-id predictor alone sits just under it. Express is one small
JavaScript repo: a bigger, mixed-language corpus is next (a full git/git clone dropped twice mid-download).

Needs repos with real merge commits. This repo squash-merges, so it scores nothing; use its replay
(`scripts/merge-plan.ts`) for its own history and the scorecard for pulled-in repos.

## What Mervin settles on a big repo (git/git)

`scripts/mervin-score.ts` asks whether a fight was seen coming. `scripts/mervin-corpus.ts` asks what happens
once two branches did meet:

```sh
git clone --bare https://github.com/git/git.git git.git
bun scripts/mervin-corpus.ts git.git --limit 400 --show 60
```

It walks every two-parent merge (not only first-parent: a repo that merges only green PRs keeps its hand-settled
conflicts in "merge main into the branch" commits), keeps the ones git's own merge-tree conflicts on, and
runs each conflicted file through `shadow()` with the merge commit's copy as the truth.

Measured 2026-10-13 on git/git: 3,718 merges scanned, 400 conflicted in git, 467 conflicted text files (218
more skipped: binary, over 3,000 lines, deleted on a side, symlinks).

| What Mervin did with a file git gave up on | Files | Share |
|---|---|---|
| **solved**: settled to exactly what the person committed | 200 | 43% |
| **close**: same lines in another order, or the same text bar indentation | 27 | 6% |
| **wrong**: settled clean to other text | 59 | 13% |
| **cards**: handed back to ask | 181 | 39% |
| gap: git merges it clean, Mervin conflicts | 1 | |

By language: C solved 102 of 200 (51%), shell 46 of 67 (69%), headers 19 of 51 (37%). Build files, `.gitignore`
and extensionless files (RelNotes, Makefile fragments, test scripts) are the weak spots.

`wrong` is an upper bound on silent corruption: a person resolving a conflict often edits more than the
conflict (adapts a call site to a rename on the other side), and no merge engine matches that. But the sample
shows two real engine faults:

1. **Two rewrites of one statement landed together.** Both sides wrapped one signature line onto two lines and
   ended it differently (`unsigned flags)` / `enum object_info_flags flags)`); the stretch-blend kept both
   endings, leaving the parameter declared twice. Fixed here (`splitDifferently`, `blend` in `src/lines.ts`):
   those asks as a card now. 63 wrong became 59, solved did not move.
2. **A block one side moved while the other edited around it** (odb.h) came out with its comment split: the stretch-blend dropped the branch's `*/`, `/*` and blank lines as "the same line main added". Fixed here (`blend` in `src/lines.ts`, #1390): only a line with some text counts as the same; the merge is well formed, main's block first.

## What Mervin settles on Rails (Ruby, Markdown)

```sh
git clone --bare https://github.com/rails/rails.git rails.git
bun scripts/mervin-corpus.ts rails.git --limit 400 --show 30
```

Measured 2026-10-13 on rails/rails: 16,000 merges scanned (the walk stops at `--limit` x 40; Rails has 26,585),
251 conflicted in git, 298 conflicted files replayed (3 skipped). Only 251 of 400 fights were found in that
window, so that is the whole sample.

| What Mervin did with a file git gave up on | Files | Share |
|---|---|---|
| **solved**: settled to exactly what the person committed | 80 | 27% |
| **close**: same lines in another order, or the same text bar indentation | 82 | 28% |
| **wrong**: settled clean to other text | 85 | 29% |
| **cards**: handed back to ask | 42 | 14% |
| lock: lockfiles, left to the package manager | 9 | 3% |
| gap: git merges it clean, Mervin conflicts | 0 | |

By language: Ruby solved 24 of 77 (31%) and asked on 31 (40%); Markdown solved 51 of 204 (25%), close on 81,
wrong on 62. Markdown is 68% of the sample, nearly all `CHANGELOG.md` and guides.

Against git/git: solved plus close is 54% here and 48% there, and `wrong` is 29% against 13%, so the silent
bad-merge rate more than doubles on this mix. It is a Markdown problem, not a Ruby one: 62 of the 85 wrong
files are `.md`, and 21 of the 77 Ruby files. Of the first 30 wrong files listed, 23 are `CHANGELOG.md`, the file
where both branches add an entry at the top and the person who merged chose an order or reworded one. Whether
those are engine faults or the person editing around the conflict is not yet looked at: pull a few and diff
them against `landed` before changing the resolver. Ruby is the other finding: the weak spot is cards (40%),
not silent mistakes, and Ruby has no `lint.ts` guard (Rust and Python have a parse check now, see below).

## The borg engine: Mervin on a loop

`scripts/borg-engine.ts` rolls Mervin through public git histories continuously, and keeps what people did
by hand:

```sh
bun run borg                                  # git/git, rails/rails, expressjs/express, one pass
bun run borg https://github.com/org/repo.git --limit 100 --agents 4 --loop --every 600
```

Each pass, per repo: clone bare (or fetch) into `~/.cache/borg`, replay the next `--limit` merges it has not seen
(`state.json` remembers them, so a loop walks a history back to its first merge), and tally what Mervin did with each
file git gave up on, as `mervin-corpus.ts` does. Wherever the person who merged did not land what Mervin made
(he asked, or settled to other text), the lines they added and dropped are appended to `lessons.jsonl`: the
**human edits**, the teaching set for the next resolver level. A reordering is not an edit.

With `--agents N` the same pass has a team of pretend agents rewrite the repo's latest commits into one file at once
(`scripts/borg-agents.ts`, also runnable alone: `bun scripts/borg-agents.ts <repo> [commit ...] --agents 4 --contest 0.3`).
A commit's diff is cut into units (one changed line; a run of new lines after one anchor), dealt to the agents, and
fired concurrently at the file's Durable Object on the local twins. With `--contest`, that share of the rewritten
lines also gets a second agent writing different text: two agents on one line. It passes when the file ends as the
commit wrote it, or, on a contested line, as exactly one of the texts offered. A lost update or an agent that never
lands fails the run. Nothing leaves the machine.

First pass on expressjs/express (2026-10-13, 60 conflicted merges, 183 files): 21 solved, 38 wrong, 122 cards, 138 human edits kept.
Most cards were `package.json` (both sides bump dependencies and scripts), so `package.json` now merges by key (`src/manifest.ts`): each key on its own, the higher version when both bumped one, and a card only for a script or field both rewrote. Same sample after: 36 solved, 44 wrong, 101 cards. The extra wrong are mostly people keeping the older version or moving a key, which no engine can know. The pretend team on the
latest 5 commits: 13 files, 4 exact, 9 settled on contested lines, 0 lost, 0 stuck.

## Mervin on the open PR board

```sh
bun scripts/mervin-board.ts            # every open PR, oldest first, stacked ones after their base
bun scripts/mervin-board.ts --check    # also install, typecheck and test the merged tree in a sandbox
bun scripts/mervin-board.ts --score <dir>   # after the real merge round: was the sandbox right?
```

### Ester the tester

Mervin's pal. When `--check` goes red, Ester (`scripts/ester.ts`) sorts each failing test by owner: **main** (fails
on main in the same sandbox, ignore), **flaky** (passed when only the failing runs were rerun once), **own** (an app
a PR with red CI of its own touches: that PR fixes it first), **wait** (the same, but its CI is still running: hold it), **slow** (the PR waits only on checks that always take 10
minutes or more: merge on the fast ones, not held) and **blocks** (only the merged tree breaks it; the PRs
that touched that app are named as suspects). Only `blocks` fails the check, and Ester ends with the PRs to hold back. On the live board (`scripts/mervin-live.ts`)
she sorts each PR's own red checks against main's run of the same check (main, wait or own) and posts the verdicts
with the row; codeSplitter draws them as an icon each beside the PR, the word and her reason on hover (#5784). Her report ends with the times she
weighs a rerun by: the slowest runs in the sandbox, what the flaky rerun cost, and the slowest CI check GitHub timed
on each PR.

She also keeps score of dependencies: the board tags each stage with the packages its `package.json` diff changed (the
package, not the lockfile, which every bump rewrites). After a red `--check` she prints **dependencies that hurt**: per
package, the PRs touching it, how many were `own` or `blocks`, and how many clashed, as a share of touches so a
package that is only touched a lot doesn't look guilty.

And she remembers tests (`scripts/ester-memory.ts`). Every `--check` runs the tests with bun's JUnit reporter, so she
sees the passes too, and gives each test an id (ten hex chars of `app: suite > name`, the same name her verdicts use).
The ledger (`.mervin/ester-memory.jsonl`) keeps one line per run with what passed, failed and skipped, and a verdict
per failure once someone says what it was: `fix` (a real failure, and the PR that fixed it is the incident report),
`stale` (the test was no longer valid and the PR rewrote or removed it) or `flaky` (she records these herself when the
rerun passed). A failure with no verdict after it stays listed as unresolved. `bun scripts/ester-memory.ts recall` then
answers the questions one run can't: **where failures land** (by test file, with how many were fixed, stale or flaky),
**never failed** in five or more runs and not a journey through the running app (candidates to cut or fold; a file that
imports the app kit counts as a journey and is kept out), and **stale-prone** files whose tests get rewritten more than
they catch anything. Any `bun test --reporter=junit --reporter-outfile=junit.xml` feeds it too with
`bun scripts/ester-memory.ts remember junit.xml`, and a fix PR closes its incident with `resolve <id> --pr <n>` (add
`--stale` when the test was the thing that was wrong).

The scorecard and corpus replay old merges. This one merges the board you have now, one stage per PR, onto
`origin/main` in a temp folder, and files each file in a tier:

- **certain**: no one else changed the file since the PR's base, so it's the PR's own copy. No merge logic ran,
  which is what makes it 100%.
- **agree**: git and Mervin both merge it clean, to the same text.
- **mervin**: git conflicts and Mervin settles it. These are the files that need `--check` to trust.
- **differ**: both clean, different text. Look at these.
- **card**: Mervin asks. That PR's change to the file isn't in the tree.

It only reads git and `gh pr list`. It never writes a ref, pushes or touches a worktree, and each run gets its
own folder, so agents can run it side by side. `--check` builds in shadow.ts's sandbox (empty HOME, none of
the shell's env).

Reruns are incremental. Each stage is cached in `.mervin/board-cache` (`--cache <dir>` to move it, `--no-cache` to
redo everything) by main's sha, the PR's head and the state of every file it touches, so a push to one PR reruns
that stage and only the later ones that share files with it; PRs with no files in common never invalidate each
other. `--check` installs once and runs the typecheck and the touched apps' tests side by side, as CI does. A
missing dependency (no `node_modules`) stops the board at the start with "run `bun install`". The board prints
total wall time and per-stage time. Measured 2026-10-13 on 12 open PRs (59 file merges): 35.6s cold, 12.2s rerun with
every stage cached (7.0s of it merging, the rest `gh` and writing the tree).

Merge the board for real the usual way: PRs, CI, the merge round. The sandbox tree is a forecast and never
gets pushed. Afterwards `--score` compares each file the sandbox wrote with main: **exact**, **close** (same
lines reordered, or only indentation differs), **wrong** (a silent bad merge, so make it a fixture in
`test/conflicts.test.ts`), or **asked** (a card, and what landed is the answer). It also prints each tier's
record, so "certain" and "mervin" earn their confidence from real rounds. Files a commit from outside the board
touched are `moved` and aren't scored, and neither are files of PRs that haven't landed.

Measured 2026-10-13 on 19 open PRs: 125 file merges, certain 91 (73%), agree 26, mervin 7, differ 0, card 1
(`shares.ts`, #1467 after #1456). `--check`: the merged tree typechecks, but codeSplitter's tests and one hippo-tycoon
test fail where main passes. Six of the 19 PRs are already red on their own (#1432, #1442, #1455, #1457, #1458,
#1476), which accounts for those, and #1432's migration shares its stamp (`20261013040000`) with one already on
main: a clash every per-file merge rates "certain". So a red board says to fix the red PRs first, and "certain"
covers one file's text, not the files around it.

## Mervin runs the merge round

```sh
bun scripts/mervin-merge.ts          # the plan: wave, or HOLD and why, one stamped line per PR
bun scripts/mervin-merge.ts --go     # put wave 1 on the merge train: one at a time, updated from main, merged on a green head
bun scripts/mervin-merge.ts --stack --push   # join the clean PRs into one PR, one merge commit each
```

This is the decision the office's PR agent made (#1506), taken over: Mervin reads the board and holds a PR whose
CI failed, whose file he carded, that clashes across files, that is stacked on an open PR, or that waits behind a
held one. `--stack` joins the clean ones (go, and every file certain or agree) into one branch with git plumbing, a merge commit per PR, and opens one PR listing what's in it and what isn't and why. Merge it as a merge commit; `git revert -m1` undoes it all or one PR. Every run is recorded to `.mervin/rounds/` (PR list with head shas and CI, main's sha, the board, the verdicts, the stack's tip) and pins each PR head under `refs/mervin/`, and `--upload ephemeral-mervin-rounds` puts it in that R2 bucket (made 2026-10-14 by hand with `wrangler r2 bucket create`, named `ephemeral-` so a cleanup that lists the account's resources and deletes the `ephemeral-*` ones finds it; empty R2 bills nothing), so `--replay <file>` reruns the same decisions on exactly that input, even after a force push. The rest go in waves (wave 2 touches files wave 1 does). The merge itself is the merge train
(`@rustybuns/util/train`, the same one behind the office's Merge when ready): one PR at a time, each updated from main
when it's behind, merged only once CI is green on that exact head, and taken out of the line when it fails a check
main itself passes, so two PRs that pass alone can't break main together (#2778 on 2026-10-29). A check main fails
too holds the line instead. The ruleset on `main` still decides. After the train, `--go` polls `mergeable` on the PRs behind them (waiting out UNKNOWN), reads main's red checks from main's own check runs (no `--main-red` by hand), reruns the failed jobs of a held PR whose failure ended before main went green, warns when a merge will make a waiting PR conflict, and notes a re-land (`Reland of #N` in the title or body) next to the PR it puts back. After a wave lands, run it again: the board is rebuilt on the new main.

**How long it takes.** The plan (no `--go`) on a real board of 5 to 6 open PRs took 3.4 to 5.0 s over three runs on 2026-10-14 (laptop, home network), about 0.7 s a PR, almost all of it `gh` reads (one `gh pr view` was 0.9 s, one `gh pr checks` 1.3 s). Nobody has yet timed a 30-PR board or a `--go` round (the concurrent merges, the `mergeable` poll, `gh run rerun --failed`); those touch GitHub for real and wait on the owner (#1771). The run prints `train done in X s` for the merge step, so the first real `--go` gives the number.

The lines
are stamped so the owner can tail a run. `--live` also appends the run's events to `.mervin/live.ndjson` for the
watch page (`bun scripts/mervin-watch.ts`, #1731), whose pause button holds the next merge of a `--go` for real.
Not done yet: running it inside a codeSplitter sandbox box.

### Mervin speaks up (#1519)

After the verdicts the plan prints `warning:` lines and a `suggest` line per held PR. When three or more open PRs
share files or collide (a migration stamp, an export, a route) he says "a lot of overlap incoming", offers the clean
ones as a `--stack`, and names the red PR that blocks the most others: fix that one first. Each held PR gets a
recommendation: a human (a card, a lockfile, a migration, a deploy file, or a file the engine settled but differs),
a swarm (three or more PRs wait behind it), two agents (a clash across two PRs, or a conflict with main), one agent
(small, alone), or no one yet (it only waits on something else). It only advises: you decide the order and can
override. The advice is recorded in the round file.

## Where Mervin is weak

- **Rust and Python: parsed, not name-checked.** Before a merge lands, `src/lint.ts` checks that a merged `.rs`, `.py` or `.pyi` file
  still parses (`src/syntax.ts`, #2446): brackets pair, strings and comments close, and each Python block has a body and
  dedents to a level some outer line used. It is a tokenizer of our own (no parser package, nothing installed), so it
  runs in the Worker on every merge, deterministic and with no tool on the box. As for TypeScript, only a problem neither
  side had counts, and the stretch Mervin blended comes back as a card, or a `lint:syntax:<kind>` card, settled as the
  branch to land anyway. Unlike TypeScript, names are not checked: a deleted `let` that a later line still uses lands.
  So a stretch both sides changed still also comes back as a `check` (below).
- **Other code is only flagged.** For the rest
  (C, Go, shell, and the names in Rust and Python) a stretch both sides changed where git would have stopped, and Mervin settled, now
  comes back as a `check` (#1389), like the prose fact checks: it never holds the merge, and the writer can settle it
  with a text. Where the repo has a `package.json` with a `test` or `build` script and test merges is on, that script runs on the merged tree first, and a failure comes back as a `lint:tests` conflict (#1401), settled as the branch to land anyway. Repos with no `package.json` run `make` (a Makefile), `cargo build` (Cargo.toml) or `go build ./...` (go.mod) instead, with nothing installed first (#1407); with none of those they are still only flagged. A `.rs` or `.py` file both sides changed also gets, with test merges on (off by default), Python's own parser (`ast`) and a `cargo check` in its crate on the merged tree, even in a mixed repo; a failure is a `lint:syntax` conflict, settled as the branch to land anyway (#2446). A box without python3 or cargo skips that tool; the hosted sandbox image has python3 but not cargo yet.
- **Recall measured on one small repo.** The 80% goal in this doc is about seeing fights coming; the recall number
  for it (mervin-score) is only from expressjs/express so far (above), and still needs a bigger corpus that keeps real merges.
- **Visible now, thinly.** The merge plan line and `GET /api/repos/:o/:r/merge-plan` (`engine`) name him, and the repo page
  and `GET /api/mervin` show the git/git corpus (settled / asked / other text, `src/mervin.ts`). The numbers there are
  this doc's table, not a live per-repo tally, and the merge page does not credit him per file yet.

## Learning your merge patterns (opt-in)

Built: the opt-in, the event log, the weekly report and delete-my-data (`src/mervin-learning.ts`;
`GET|PUT|DELETE /api/repos/:o/:r/mervin`; the Mervin panel on the repo page). Events sit in D1 for now; the R2
pipeline below and demoting a level are still design. The engine stays deterministic: learning never changes how a merge is computed, it changes what
Mervin notices and how he orders and flags, and it is off until a repo turns it on.

**What is kept.** One small event per merge, with no file contents and no diffs: repo, file extension, resolver
level that settled it (or `card`), whether the merged tree passed its checks, how the card was answered (main's,
the branch's, both, written, an agent), and whether the result was later reverted or edited. Paths are hashed
unless the repo says otherwise.

**Where it goes.** Cloudflare's R2 stack lets us keep it as plain tables with no database to run:

```
Mervin (Worker) -> Pipeline (stream + SQL transform) -> R2 Data Catalog (Iceberg table in R2) -> R2 SQL
```

This is the Basin skill's product set: Basin Pipelines to ingest, Basin Catalog for the Iceberg tables in R2,
Basin SQL to query across them (formerly Pipelines, R2 Data Catalog and R2 SQL). Per-repo hot state (the open-PR
overlap map) would stay in a MervinDO ([mervin-engine.md](mervin-engine.md), not built); R2 holds the history that is too
wide for it.

**What it is asked.**

- Which file types, directories and PR pairs fight here, so the merge plan weights them: `SELECT ext, count(*)
  ... WHERE outcome = 'card' GROUP BY ext`.
- Which resolver level this repo's people accept without editing, and which settle "wrong" (answered, then
  reverted). A level with a bad record on this repo is demoted to a card, which is the self-heal.
- Which card answers repeat (always main's on `package.json`, always both on `CHANGELOG.md`): suggested first,
  or proposed as a `.gitattributes` rule for a person to approve.

**Report.** A weekly summary per repo (settled, asked, wrong, top fighting paths, rules proposed), on the repo
page and `GET /api/repos/:o/:r/mervin`. Self-heal means demoting a level or suggesting a rule; it never rewrites history or
merges anything new without the same guards as today.

**Opt-in.** Off by default, per repo, switchable in settings, with delete-my-data. Nothing leaves the account
that owns the repo.

**Store: D1, one path (#1728).** The `mervin_events` table is the store; the Pipeline emitter (`MERVIN_EVENTS`, never bound
in a deploy) is deleted. A merge records one row per file that fought or was settled (`recordEvents`), with the card's
answer; `src/mervin-learn.ts` queries those rows. In the merge plan, branches whose files fought more go after calmer ones
(one place at most, stacks and held branches keep their order), and card answers that repeat come back as `rules` to approve.
Paths are hashed with the repo's name unless the owner sets `hash_paths: false`; delete-my-data removes every event (no salt
is kept). Levels are not learned: past `mergiraf`, no event records which level settled a file.

The Pipelines-to-Iceberg design below is where this goes if D1 ever gets too big; it is not built.

**Decision: Pipelines to Iceberg.** Plain R2 NDJSON plus R2 SQL is not an option, because R2 SQL only queries
Iceberg tables managed by the catalog; NDJSON would need our own reader in a Worker. It is also not cheaper (below).

**Price** (Cloudflare docs, 2026-10-14). One event is about 300 bytes and one per merge, plus one per card answered,
so call it 2 events per merge.

| Line | Rate | Included monthly |
|---|---|---|
| Pipeline ingest | free | all |
| Pipeline SQL transform | $0.04/GB | 50 GB |
| Delivery to R2 as Iceberg | $0.06/GB | 50 GB |
| Catalog operations | $9.00/million | 1 million |
| Compaction | $0.005/GB, $2.00/million objects | 10 GB, 1 million |
| R2 storage | $0.015/GB-month | 10 GB |
| R2 Class A (write) | $4.50/million | 1 million |
| R2 SQL | not listed on the pricing pages | n/a |

| Volume (opt-in repos x 20 merges/day) | Events/month | Data/month | A: Pipelines to Iceberg | B: NDJSON objects |
|---|---|---|---|---|
| 1,000 repos | 1.2M | 0.4 GB | $0 (inside every allowance) | $0 if one object per repo per day, but no SQL |
| 100,000 repos | 120M | 36 GB | about $0.6 storage in year one, ~$7 after a year at 400 days; transform and delivery stay inside 50 GB | $13.50 for 3M daily-batch writes, or $540 if an object per event; no SQL |

Fan-out: events reach one table through one stream; the catalog operation count is the pipeline's commits (one per
roll interval, about 9k a day at 5 minutes, 260k a month, under the 1M allowance), not the event count. Raise the roll
interval before turning compaction on. The cost grows with storage, not events, until a repo count well past 100k
(transform and delivery cross their 50 GB allowance near 140k repos on this model).

**Retention.** Keep events 400 days (a year of weekly reports plus a quarter of slack), then drop them with a scheduled
delete and snapshot expiration (free). Paths and the repo key are hashed with a per-repo salt kept in the repo's
MervinDO, so delete-my-data is: stop writing, delete the salt (the rows can no longer be tied to the repo), and let
retention remove them. Iceberg row deletes are not needed.

**Not done.** No live resources were created to check the numbers, and R2 SQL has no listed price, so the first
live pipeline (smallest stream, one table, destroy after) should read the bill and update this table.

### Cascade files: land them up front or at the end (idea, not built)

Some files make every other PR fight: a lockfile, a shared `types.ts`, a barrel `index.ts`, a migration folder, a
README table. Merge one early and each open PR that touched it goes stale and needs a rebuild; merge it late
and it keeps clashing with whatever landed before. Mervin can learn which paths do this per repo and use it to
order the round.

**Measure.** A path's cascade score is how many *other* open PRs it turns stale or carded when a PR touching it
lands. Two sources, both with no file contents: the overlap map in the MervinDO (how many open PRs touch the path
right now), and the history above (how often the path's merges ended as a `card`, grouped by path hash and
extension). Keep a score per path, per directory and per extension, so a new file in a known-bad directory
starts with its neighbours' score.

**Order.** Two choices per cascade path, picked by what the PR looks like:

- *Up front* when the change is small and mechanical (a lockfile bump, a version banner, a regenerated table):
  land it first so every later PR rebuilds once onto the settled file.
- *At the end* when it is a big hand edit nobody else depends on: let the small PRs go first so it rebases once
  instead of on every wave.
- The learned weight only breaks ties in `order` (`scripts/mervin-board.ts`). Stacking and CI holds still win, and
  a PR is never moved ahead of the PR it is stacked on.

**By language.** Cascade is learned per programming language as well as per path, because languages fail
differently: a `Cargo.lock` or `bun.lock` cascades, a Rust module rarely does, and Mervin settles JS/TS and HTML
by parsing but only flags the rest (see "Where Mervin is weak"). Language comes from the extension and
`.gitattributes` (`linguist-language`), with `linguist-generated` marking lockfiles and regenerated files as
up-front candidates. Each language keeps its own score and its own up-front/at-the-end lean for the repo.

**Mini tag.** The plan line, the board and the PR card show a small language tag like GitHub's: a colored dot and
the name (`TypeScript`, `Rust`, `Markdown`), one per language the PR touches, biggest first, at most three. A
cascading language gets a small down-arrow for "goes first" or up-arrow for "goes last", with the reason as
the tooltip. Colors are fixed per language, not learned, and the tag is an icon plus a word, never a wrapping label.

**Report.** Show the score on the plan line (`wave 1, first: lockfile cascades 6 PRs`) so a person sees why a PR
was moved, and a PR list given by hand (`bun scripts/mervin-merge.ts 12 9 14`) already beats any learned weight.

Open: whether to let a repo mark paths as cascade by hand in `.gitattributes` before enough history exists.

## Corpus to pull in

Busy repos that keep real merge commits, cloned in full (not shallow) to a scratch directory. Done: git/git, rails/rails, rust-analyzer and numpy (above).
Tried: rust-lang/cargo, which merges only green PRs through bors, so 1 of 1,600 merges was ever conflicted: no corpus.
Tried: pingdotgg/t3code, which squash-merges: 15 merge commits in 5,473, so no corpus either.
Still to check: a Linux subsystem tree, Django. Reference engines to compare against, not to vendor yet:
Spork and IntelliMerge (tree matching). Mergiraf now runs behind Mervin (next section).

## Mergiraf in Mervin's toolbelt

We love Mergiraf and we use it. It is a structured merge driver: it parses a file's three versions into syntax trees and
merges the trees, deterministically, in some 50 languages where Mervin reads only JS, TS and HTML. Mervin pulls it out of
his toolbelt as a handy double partial checker: a second deterministic pair of eyes on a file he left cards in. Where they
overlap, that is extra mindfulness, not waste. Determinism and AI both: use it all to do it all.

**How they differ.** Mergiraf answers one question very well: given these three versions of one file, what is the merge?
That is solved work, and Mergiraf solves it. Mervin is there for the harder work around it, so the AI gets to spend its
thinking on that rather than on the solved part:

- **Before the clash.** The merge plan reads every open PR, orders them into waves and holds the ones that would fight,
  so many conflicts never happen.
- **Across rebases.** Lines keep an id, so a moved block someone else edited is still the same block on the next merge.
- **What's left goes to an agent with context.** A conflict becomes a card (keep main's, the branch's, both, or write it),
  with a suggestion where he can make one, and an agent's answer is offered only once the file parses and its tests
  pass (when that check is on).
- **It learns.** An answered card can become a rule for the repo, so the next one is settled with no model at all.
- **Ester checks the result.** A merge that is clean as text but red in CI is sorted out by Ester, not shipped.

Over the 29 hunks in [merge-solutions.md](merge-solutions.md#12-mergiraf-over-the-same-hunks), Mergiraf settled 6, all of
which L3 settles too. It is built for moved and reordered code, which those hunks never had, so it runs after Mervin as a
second opinion rather than instead of him (`src/mergiraf.ts`):

- **Only on his cards.** A file Mervin settles never starts it. A file he leaves conflicts in gets one run, at most three
  files a merge, before any agent is asked.
- **Never against a refusal.** Where git's own line merge settles the file, Mervin refused on purpose (a rename, a strict
  delete), so Mergiraf isn't run.
- **Only as picks.** Its answer becomes a `{text}` pick for each card, taken only when it keeps every line Mervin settled
  and merging with the picks gives its text exactly. The merge then lints and tests it like any pick.
- **Credited.** The merge answer's `mergiraf` lists the files it settled, and learning records them as `mergiraf`, so
  every real merge is a head-to-head.
- **Where it runs.** Hosted, in the agent container (`sandbox/Dockerfile`, a static binary). On the desktop, when
  `MERGIRAF=on` and `mergiraf` is on PATH. A try that left conflicts isn't run again until one of the three versions moves.

It is GPL-3.0, so it runs as its own program and is never linked in or bundled into the Worker.

### Head to head on Rust and Python (#7097)

`scripts/mervin-vs-mergiraf.ts` walks a repo's merges the way `mervin-corpus.ts` does, takes each file git's merge
conflicted on, and runs it through Mervin (the line-id merge and lint a branch merge runs, Rust and Python parse
checks included) and through `src/mergiraf.ts`'s command. Each answer is scored against the committed file:
**right**, **wrong** (settled clean to other text) or **card** (left for a person).

```sh
git clone --bare https://github.com/rust-lang/rust-analyzer.git ra.git
bun scripts/mervin-vs-mergiraf.ts ra.git --at 8331f2ce9a3b --limit 300
```

Measured 2026-12-03, Mergiraf 0.20.0, with #7098 in. Both repos are pinned. The cap is 300 conflicted merges per
repo, but the walk stops after 12,000 merges, so neither repo reached the cap.

| Files git conflicted on | Files | Mervin right / wrong / card | Mergiraf right / wrong / card |
|---|---|---|---|
| Rust, rust-analyzer `8331f2ce9a3b` (31 conflicted merges of 11,989) | 58 | 10 / 10 / 38 | 11 / 14 / 33 |
| Python, numpy `3eccff1cd0db` (142 conflicted merges of 10,358) | 69 | 12 / **27** / 30 | 10 / 12 / 47 |
| TS | 0 | not measured | not measured |

- **Where Mervin wins:** he settles about as many files right as Mergiraf does, and on Rust he settles fewer files wrong (10 against 14).
- **Where he loses:** on Python he settles 27 files clean and wrong. Mergiraf leaves 17 of them as cards. That is the silent bad merge this table exists to catch. Fixed in #7151, below.

#### Python after #7151

Same pinned commits, rerun 2026-12-03. The scorer now also ignores blank lines (3 of the 27 differed from the committed
file only by one), so the old code is scored again the same way on the first row.

| Files git conflicted on | Mervin right / wrong / card | Mergiraf right / wrong / card |
|---|---|---|
| Python, numpy, before #7151 | 15 / **24** / 30 | 12 / 10 / 47 |
| Python, numpy, after #7151 | 15 / **11** / 43 | 12 / 10 / 47 |
| Rust, rust-analyzer, before and after | 11 / 9 / 38 | 11 / 14 / 33 |

What the 27 were, and what changed:

- **Both sides added different lines at one spot (12 files).** Docstring examples, statements in one function body, a
  decorator one side put over a function the other side added lines above, an import item missing its comma. Mervin
  landed both, main's first. In Python the indentation decides which block a line belongs to, so the order is the
  program. Now a card. Imports, list items one per line that all end in a comma, and whole `def` or `class` blocks side
  by side still land in order (they did, and were right, on numpy). Python only: Rust and TS have braces.
- **One side rewrote the file (1 file).** Main kept 6 of 84 lines; the branch's new lines went into the new file and
  used an `import` main had deleted. Now one card for the whole file (keep main's or the branch's), in any code file.
- **Only a blank line apart (3 files).** Scoring, now counted right for both engines.
- **The person edited past the conflict (11 files, still "wrong").** Read one by one: a renumbered API table, a word edit
  the person reverted, a comment moved, a stray backtick fence removed, an import trimmed, a block of main's the person
  dropped. In each, Mervin's file is the clean three-way merge and the person committed something else. Mergiraf gets 4
  of them wrong the same way. No rule tells these apart from a bad merge, so they stay counted as wrong: by the script
  the Python "wrong" is 11, about level with Mergiraf's 10, not well under it.

The tests are cut down from these files: `test/python-same-spot.test.ts`.
- **Not measured:** TS (neither repo has TS fights; the 29 TS hunks in merge-solutions.md §12 are still the only sample). Whether a "wrong" file was wrong or the person edited past the conflict: both engines are wrong together on 17 files. The samples are small, and numpy skipped 342 files (binary, over 3,000 lines, or deleted on a side).

## The live board (#1524)

`scripts/mervin-live.ts` keeps one picture of the open PRs on codeSplitter: every 30 seconds it stages the board again when a
PR's head, its CI or main moved, and posts the rows that changed (`POST /api/repos/:o/:r/board`). Each row has the PR's own CI,
what it's stacked on, its files per tier, its clashes, the Agent Office worker that owns it (`office-workers list --json`), and,
for a PR touching `package.json`, `bun.lock` or `packages/`, the apps and PRs it reaches. When PRs merge, the board they were
staged on is scored against main and the tiers' hit rates are kept. The UI (the branches panel) and the MCP tool `get_board` read
it: `waves` and `mergeable` come off the rows, and `get_board` with `pr` says what blocks that PR, who should take it, and what it blocks.

`get_board` also answers small (#1593): `brief=1` gives about four lines, ids first (`mergeable`, `red`, `waiting` on what, `waves`), and
`fields=ci,owner` keeps just those row fields. Experiment: do the board check three ways on the same task (raw `gh pr list --json ...`,
the same narrowed with `jq`/`tail`, and `get_board` with `brief=1`), and compare tokens and turns with Dexter (`bun apps/agent-office/ester/dexter.ts`).
The real numbers come from Dexter on live sessions.

```sh
CODESPLITTER_TOKEN=... bun scripts/mervin-live.ts --url https://<codesplitter> --repo owner/name   # --once, --dry
```

## Dependency fights (#1477)

`src/dep-docs.ts` (imports only `manifest.ts`; the registry, OSV and the sandbox are arguments, so tests are offline):

- `detectDependencyFiles` finds manifests and the lockfiles that follow them across npm (with workspace members), Cargo, Python, Go and Ruby.
- `settleDeps` asks the dependency's docs (`npmDocs`: npm deprecation and README notes, OSV advisories) when both sides bumped one across a major. Safe docs take the higher version; a breaking finding, no docs or a spent lookup budget gives a card ("x 1.3 to 2.0 renames `foo`; branch uses it at src/a.ts:12").
- `mergeTable` merges `Cargo.toml`, `pyproject.toml` and `go.mod` dependency tables by key, as `manifest.ts` does for `package.json`.
- `proveMerge` installs and builds the merged tree in a sandbox that is destroyed on success, failure and throw. Lookups and sandbox runs each draw on a `Budget`, so a pass and a repo have a cap.

Not wired into the live merge yet (it is async, `lines.merge` is sync), and express, rails and git/git have not been re-run against the table above.
