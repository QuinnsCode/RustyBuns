# Gated automations: a script checks first, an agent only when it finds something

The idea: a scheduled job is a script, not a prompt. The script reads the world (CI, GitHub, a page, a file) with
plain code. When everything is fine it exits and spends zero tokens. When something is wrong it hands an agent a
prompt that already holds the evidence (the failed log, the diff, the PR number). The model does the judging, never
the looking.

```
every 5 min ─► gate script (bun, no model) ─► all fine? exit 0, nothing spent
                                          └─► broke?  print a prompt + the logs ─► an agent wakes with it
```

## What we already do this way

- `bun run pr <n>` waits on CI in the script, not in the agent's turns, and prints only the failed step's tail
  (Dexter counted 2,285 `gh pr checks` / `sleep` calls in 14 days before it).
- `scripts/after.ts` (after.yml, hourly and on each push to main) merges main into waiting PRs with no model at all,
  and comments only when a person must choose.
- Mervin's board check (`mervin-board.ts --check`) and Ester's sorting of failing tests are plain code; an agent reads
  the result.
- `mcp__repo__execute` is the same code-mode idea for reads: one program, only the answer comes back.

## Where we still pay for nothing

1. **Hourly Claude publishes that may change nothing.** `scripts/releases.ts --publish` (each waking hour) and
   `apps/agent-office/ester/ledger-daily.ts` call `headless()` in `scripts/launchd.ts`: a Sonnet `claude -p` run
   every time, even when the page is byte-for-byte the last one. Gate: hash the HTML, keep the last published hash
   next to the log, skip `headless()` when it matches. About 15 runs a day become the few that matter.
2. **Workers that poll CI in their own turns.** Workers are told to look at their checks every few minutes when Bob
   is off. Each look is a turn re-reading the whole context. Gate: run `bun run pr <n>` with `run_in_background`
   (or under `Monitor`); the worker sleeps for free and wakes once, with the red log, or never.
3. **Overnight and `/loop` wake-ups.** A self-paced loop that wakes to "see if anything changed" spends a turn to
   learn "no". The wake should come from a gate script that exits only when its condition holds (a PR went red, a
   worker went idle, a merge landed), so a quiet hour costs nothing.
4. **Cron Swanson can only ring or call a URL.** It is our scheduler, but it can't wake an agent. Add one job kind,
   `gate`: run a script; empty output means done; any output is a prompt, sent to the office (`office-workers tell`,
   or a hire when no one is seated). Then every chore below is one `cron-swanson.json` line plus one small script.
5. **Judges that rerun on the same pictures.** The Mythic judge loops (`judge-loop.ts`) show a fresh `claude -p`
   BEFORE and NOW. When NOW's images hash the same as the last judged set, reuse the last score.

## Gates worth writing once Cron Swanson has `gate`

| Every | Gate (plain code) | Prompt only when |
|---|---|---|
| 5 min | open office PRs' checks (`bun run pr --no-wait`) | a check went red: the PR, its worker, the failed tail |
| 15 min | `office-workers list` | a worker has been idle with an open, red PR for 30 min |
| hour | release rings (`bun run rings`) | a ring has a new red since the last look |
| hour | `bun run docs --check` on main | it fails: the lines it would add |
| day | live deploys' health URLs | one is down: the URL and the status code |
| day | rate-limit and token spend (Dexter's reading) | spend is over the day's line |

## Rules for a gate script

- Exit 0 and print nothing when all is well. Anything printed is the prompt, so print the evidence, not chatter.
- Keep its own state (last hash, last red SHA) so the same problem prompts once, not every tick.
- Outside data goes through `@rustybuns/util/guard`, like everywhere else.
- Cheapest model for the agent it wakes (no surprise cloud bills). A gate that fires every tick is a bug.

## Next steps

Tracked in #7203: gate the two hourly publishes first (smallest change,
measurable saving), then the Cron Swanson `gate` job kind.
