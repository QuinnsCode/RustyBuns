# Tests, CI and PR checks

Moved from [AGENTS.md](../AGENTS.md#tests-ci-runs-the-suite), which keeps the short rules.

## Tests: CI runs the suite

CI runs `bun run typecheck` repo-wide (`typecheck.yml`) and the tests of each app a PR touched or whose imports reach
`packages/` code it changed (`apps.yml`; `bun test packages` when `packages/` or the lockfile moved; every app's suite runs hourly on `main`, `desktop-hourly.yml`). Commands: `scripts/ci-apps.ts`.

- Run only the test files you changed: `cd apps/<app> && bun test test/foo.test.ts`. Typecheck just that app if you like.
- The 64 GB builder Mac runs them faster and off this machine: `bun run builder run apps/<app> bun test test/foo.test.ts`
  sends your working tree as it is (no commit or push needed); `bun run builder origin/main` runs every suite you touched.
  When GitHub Actions is down, `bun run builder all` runs everything the `typecheck` and `apps` checks run (container
  images aside) on your committed branch and writes down a pass; `bun run builder passed` lists what is ready to merge.
  The valve (`bun run builder off|on`, bare `bun run builder` says which) is shut by default once `BUILDER_HOST` is set:
  tests and `build:native` go to Bob only while he serves (`~/builder/serve` on him: the owner turns him on for runs)
  (while his Mac drains, on battery or with a cable in that isn't charging, he takes no new run, Blender job or nightly sweep at any percent;
  runs already going finish, with no further suite under 20%, and at 13% he cuts them all off. `bun run builder run . pmset -g batt` always asks him; at 5% `serve` itself stops, and so does any builder command or headless Chrome on either Mac). When he isn't serving, a run
  says so in one line and exits 125 (nothing ran): push and let CI run them. `bun run builder --wait run ...` waits for him
  instead, and with it losing him or a cut-off mid-run waits and starts over, never fails. Shut, the
  guard hook turns away `bun test`, `bun run build`, `vite build` and `cargo build` here with the `builder run` line to use,
  and opening it is the owner's. Open, with
  no builder (`BUILDER_HOST` unset, or Bob not serving) `run` runs the test here, and a base-ref run
  names the suites GitHub CI will run and exits 0: push, then `bun run pr <n>`. Setting one up: [MAC_SETUP.md](../MAC_SETUP.md#part-4-a-builder-20-min-plus-the-first-installs).
- CI runs each app's tests in up to three lanes balanced by `apps/<app>/test-times.json` (`--lanes n` or `CI_LANES` in
  `scripts/ci-apps.ts` is the knob; `bun scripts/test-times.ts` refreshes the times from CI's own logs). A red
  `test <app> 2/3` is one lane: `bun scripts/ci-apps.ts lanes <app>` prints each lane's planned minutes and `builder run` line.
- A test file with no recorded time is weighed
  as the app's average file, still too light for a browser journey: after adding slow files, run
  `bun scripts/test-times.ts <app>` once (it reads one green run's logs; no polling) and commit the JSON. A lane killed
  for time says `test <app> k/n (planned m min) Still running after 10 min` and stops none of its sibling lanes.
- fm-daw's desktop builds (`desktop-drop`) run its tests with no Chrome (`noBrowser` in `scripts/ci-apps.ts`): each test
  that opens a page must be `test.skipIf(!hasChrome)`, and runs in the web lanes only (#8418).
- No root `bun test`, no whole-app suites, no repo-wide typecheck "to be safe". Push; CI does it.
- Don't rerun a passing test or loop on a flaky one. Note it; file an issue if real.
- A test with an open `ci-blocker` issue is quarantined on PRs (`scripts/quarantine.ts`, #7388): when it is a lane's only failure and the PR didn't edit its file, the lane reruns once without `--bail` and passes with a `quarantined` warning if nothing else fails. It still runs; main's hourly never quarantines.
- A fix's or a feature's tests should fail on the old code: `bun scripts/test-bites.ts` runs your changed test files on
  `origin/main`'s source and names the ones that pass there anyway (exit 1); `--lines` lists the changed lines they
  never ran; `--load` runs your changed journey tests 3 times with the CPU busy and names any that fail or come within
  20% of their limit. It runs tests, so with the valve shut: `bun run builder run . bun scripts/test-bites.ts --lines --load`.
- Before `gh pr create`, commit and run `bun scripts/preflight.ts` (the guard hook turns the create away until it has run on HEAD): it lists open PRs that change your files and how Mervin's board merges your branch after them (#3118), and names any file your branch puts back to an older copy main has since changed (a worktree reset onto a newer main, #5687): take main's copy unless you meant the revert. It also names each flaky wait your branch adds to a test (`scripts/flake-lint.ts`, #8451) and exits 1: CI's `flakes` check fails on the same lines, so fix them first. Paste the `Merge after #N` line it prints into the PR body (the guard turns the create away without it): the `after` workflow (`scripts/after.ts`, #5344) merges main into your branch and pushes once those land (sooner if main already conflicts with it), or comments and tags you if main no longer merges clean. A `card` or `clash` (exit 1) is a warning, not a stop: open the PR with the `Merge after` line, and Mervin and the `after` workflow order the merges.
- After pushing, `bun run pr <n> --no-wait` once to see the checks started, then finish (below). Don't wait on CI or tend your PR: a red check later is the PR agent's to fix or hire for.
- Claude Code's `/ship` and `/steward` (2.1.330+) keep tending a PR until it merges: they fix red checks, merge main in
  when it conflicts and answer review comments. They never merge. Only a line the owner types starts one. Open the PR
  our way first (preflight, the `Merge after` line). `/ship` won't push to this public repo from a worker, and the PR
  body it writes leaves out issue numbers. Then `/steward` only watches, and `/ship` runs `/code-review` here first.
  Both follow `.claude/skills/steward/SKILL.md`, and so does the cloud PR Steward. A PR with a `claude-pr-steward-*` or
  `claude-ship-*` label is held by a watch: don't push to it or loop on it, and `scripts/after.ts` steps aside too.
- A head committed by `rustybuns-after` (the after workflow's merge of main) gets no checks at all while after.yml
  pushes with its own token (#5733): push one commit of your own on top (an empty one is fine here); `bun run pr` says so.
- A push that gets no `typecheck` or `apps` run within a minute is a GitHub miss, not your code (#2828). An empty
  commit doesn't help; rebase onto `origin/main` and `git push --force-with-lease` (new head and merge-base) does.
  `gh workflow run <file> --ref <branch>` runs green but never attaches to the PR's checks. If it happens again,
  file an issue with the branch and times that links #2828; two sightings are worth a support ticket.
  If `gh run list` shows no run of any workflow for the whole repo, GitHub is holding the account, not one branch
  (#6649, 2026-11-28 12:07 UTC to that afternoon, while githubstatus.com said all green). Rebasing won't help. Use
  `bun run builder all` for checks and tell the owner. Once runs come back, push a new head so the PR gets its checks.
- What to write: a feature gets one journey through the running app (`local()` from `test/app-kit.ts`, or a
  script like `scripts/stress.ts`) by default; units are for weird corner cases (parsers, merge edge cases, limits).
  Don't assert on source text (`expect(html).toContain(...)`, CSS rules, markup wiring): it pins how the page is
  written, not what it does, and breaks on every refactor. Test the function (eval it out of the page) or the behaviour.
- Test what people do, not what could happen. Cover the path a user or agent walks every day, plus a failure
  they'd plausibly hit. Skip inputs nothing in the app produces (stack-depth limits, impossible orderings,
  "odd numbers become zero"), and don't pin a corner case because it once bit (`#1782`-style names): fix it, and keep
  a test only if the everyday path would also have caught it. As many tests as the feature needs, but if three differ
  only in input, write one table. When you touch a test file, delete tests there for cases nobody can reach.
- No native builds (`build:native`, cargo) or `desktop-drop.yml` unless the change needs it.
