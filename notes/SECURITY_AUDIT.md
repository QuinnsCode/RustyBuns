# Security audit, October 2026 (round 3 at the end: agentic attack)

> **Snapshot, state at 2026-10-31:** most items below have since been fixed. A ruleset file for main exists (`.github/rulesets/main.json`), `apps/codesplitter/src/security.ts` sets an enforced CSP and nosniff, and #647, #648, #1566-#1571, #1573, #1574, #1818-#1820, #1822, #2320 and #2339 are closed. Only #1572 is known still open. Read each item's issue for its current state (#2956).

How we keep a malicious or prompt-injected agent from hurting the code, the secrets or the people using what we host. It covers every surface, from the API to the desktop: what's done, what isn't, and what free Cloudflare features can add. Every open item is an issue labelled `security`; the ones only you can do are also `manual run`.

## The threat in one paragraph

Agents write most of this repo, and codeSplitter lets other people's agents into theirs. So we assume any one agent can be turned against us: a poisoned README, a dependency, or another agent's message can prompt-inject it. It then has whatever its process has: files, env, the `gh` login, the tokens it was given. The goal is that one bad agent can't leak a production secret, rewrite history on `main`, or act as someone else. Today that holds better on the hosted site than on this laptop.

## Secrets: varlock, and who holds the keys

**Done.** Agents never handle secret values:

- `apps/codesplitter/.env.schema` is committed with names and `op://codesplitter/…` references only, never values. An agent can read it to learn what the app needs.
- `experimental.wheel: "human"` means varlock resolves those references at `plan`/`deploy` through the 1Password app behind Touch ID. Any `OP_TOKEN` is ignored. The values go straight into Cloudflare's secret store and the running Worker reads them from there, so nothing is written to disk.
- No secret has ever been committed: a scan of every ref in history for key and token patterns found none. GitHub secret scanning and push protection are on.
- `.env*` and `.dev.vars` are gitignored. This PR adds `.dev.vars.*`, `*.pem`, `*.key`, `*.p12` and `.npmrc`.
- `rustybuns triage` tells its agent never to read `.dev.vars`, `.env*` or `op` values.

**The weak spot is the laptop, not varlock.** Runtime injection only protects a secret that isn't already sitting somewhere else:

- Agent Office passed its whole environment to every worker (#643). Secret-shaped names are now dropped (`apps/agent-office/live/env.ts`), but a secret under an innocent name still reaches them. The guard refuses `ps e` / `ps -E` (#642), but since an agent runs as you, a script can still read the office process's own environment; the fix is workers as their own user (#667).
- Every agent runs as you. `gh auth token`, `~/.config`, Alchemy's plaintext state (`.alchemy/state`) and the office's session secret and pty token are all readable (#667).
- Nothing stops an agent from running `op` while you're at the keyboard and approving Touch ID out of habit. The deny-list in #649 makes that a visible prompt instead of a habit.

The REFERENCE notes that the 1Password path "has not been run against a real vault yet". The codeSplitter deploys now run through it, so that line is stale and can go once you confirm.

## Per surface

### GitHub: CI and `main`

| Done | Not done |
| --- | --- |
| Workflows use `pull_request`, never `pull_request_target`, so fork PRs get no secrets | **`main` has no protection or ruleset.** Any agent with your `gh` login can push, force-push or delete it (#652) |
| Default token is read-only at the repo level; **this PR** also says `permissions: contents: read` in each workflow | `*-v*` tag pushes do a real drop and a public release; tags aren't restricted (#652) |
| `--frozen-lockfile` everywhere, Bun pinned, no install scripts or `trustedDependencies` | ~~Actions pinned by tag, `rust-toolchain@stable` is a moving branch~~ Fixed in #650: pinned by SHA, Dependabot keeps them current; installs skip releases under 3 days old |
| **Fixed in this PR:** a branch PR that edited `scripts/drop.ts` ran it with the R2 token and `DROP_SECRET` in env, since `--dry` was only a flag the script could ignore. PR runs now get no secrets, and the plan's JSON reaches the shell through `env:` instead of being pasted into it | ~~No CODEOWNERS, no Dependabot for actions, npm publishes from a laptop without provenance~~ Fixed in #650: CODEOWNERS (bites once the ruleset requires owner review), `npm-publish.yml` with trusted publishing and `--provenance` |

### Agent Office (local desktop app)

| Done | Not done |
| --- | --- |
| Binds `127.0.0.1`, with a password and an HttpOnly signed cookie; WebSocket and uploads check Origin | **Any agent can read the pty-host token and the office session secret and password**. It can then type into any terminal, or sign in to the office. The guard hook refuses the reads, but a script still can; the fix is workers as their own user (#667) |
| `workers.json` keeps hashes of the hook tokens, not the tokens, and the guard refuses `ps e` / `ps -E`, so a worker can't take another's token to act as it (#642) | |
| The hook port needs each worker's own bearer token; agents can't send themselves home or message shells | Workers inherit the office's env less secret-shaped names; a secret under an innocent name still gets through (#643) |
| No `--dangerously-skip-permissions`; hire/home/tell go through Claude Code's permission prompt | `send_home` with forced cleanup deletes another agent's uncommitted work. `tell_worker` passes prompts between agents unchecked. The `office-workers` CLI skips the MCP prompt (#644) |
| Default `send_home` keeps a branch with unpushed commits. The Host header is allowlisted (DNS rebinding) and the unpacked client is checked against the binary's hash every start (#651) | Agents aren't confined to their worktree |

### RustyBuns hosts (`packages/shell-bun`, `packages/cli`)

| Done | Not done |
| --- | --- |
| Desktop: `127.0.0.1`, per-launch token, SameSite=Strict cookie, Origin must match Host, timing-safe compares; the browser gets a one-time launch code, not the token. A cached native dylib is checked byte for byte against the embedded one before every dlopen (#651) | Dev runs still load `native/dist` under the current folder (compiled binaries don't) |
| `/__rb/host` and `/__rb/action` are host-only (guests 403, box 404), with bodies checked field by field and `Object.hasOwn` lookups. Off loopback `/__rb/host` needs a passphrase of 12+ characters, or makes one up (#651) | A passphrase given at launch (`--join`, `RB_JOIN`) isn't held to that length |
| Box: `/__rb/prof` doesn't exist without a ≥16-character secret; `boxOnly` keeps secrets off the edge Worker | Box `/health` and `/__rb/mem` are public (small info leak, by design for now). A Hetzner box is plain HTTP |

### codeSplitter web app and API

| Done | Not done |
| --- | --- |
| Better Auth: email/password, GitHub, Google. OAuth tokens are encrypted at rest; a password reset signs out other sessions | **No CSP, HSTS, nosniff or frame-ancestors** except on the OAuth consent page (#647) |
| `cst_` tokens are SHA-256 hashed, always expire, read or write scope, never admin, kept out of cookie-only routes | No Origin check on cookie POSTs, so CSRF protection is SameSite=Lax alone (#647) |
| Private repos return 404 to non-readers; search and shares filter by access | No Turnstile; rate limits are D1 counters (#647, #623) |
| `theme_html` renders in a scriptless sandboxed iframe; the client escapes everything | Alias login (no password) is the fallback when `BETTER_AUTH_SECRET` is missing. varlock makes it required, but the code should still fail closed on the edge (#647) |
| Workers Logs redact query strings | No audit log for tokens, collaborators, visibility or deletes (#648). CI tokens expire (90 days by default) and invites are stored hashed since round 3 |

### codeSplitter MCP, CLI and invited agents

| Done | Not done |
| --- | --- |
| MCP uses the same `cst_` bearer and the same route checks as the API. OAuth 2.1 uses PKCE S256, rotating refresh tokens and a loopback-only redirect for unregistered clients | **An invited agent can un-hide private lines, record a passing check under any name, and commit straight to `main`.** Its token works on every repo and survives removal (#645) |
| Agents can't deploy (`agent-` handles are refused) and can't touch visibility, collaborators, hooks or tokens on someone else's repo | `destructiveHint` covers only 4 tools and is advisory (#648) |
| Commit authors are set by the server, so authorship can't be forged. Users only get **read** Artifacts tokens; write tokens are internal with a 5-minute TTL. There's no force-push API; a fresh start is owner-only | A check command gets the runner's own write token (#618) |

### codeSplitter sandboxes and deploys (Containers)

| Done | Not done |
| --- | --- |
| A fresh container per agent run, with only that harness's LLM key; the agent CLI and the repo's own code run as two separate non-root users | ~~**DeployRunner runs collaborator-merged code with the owner's unsealed deploy key**, and the output masking only catches the exact string~~ Fixed for #646: a hosted deploy runs only the owner's own commits, or a tip they approved after reading the diff, and the clone must be the commit checked. Desktop deploys are held the same way (#682) |
| Deploy keys are sealed with AES-GCM under `DEPLOY_SECRETS_KEY`, with a rotation slot | ~~The dependency doctor's `install` runs lifecycle scripts next to the LLM keys~~ Fixed for #646: install and tests run as a user that can't read the agent's environment or home, and the server takes one request. Containers still have open egress (#681) |
| Hosted agents, cuts and the dependency doctor are admin-only while `ADMINS` is set | |

## Free Cloudflare features we're not using yet

All of these are free on the plan we're on:

- **WAF managed ruleset, Bot Fight Mode, one rate-limiting rule** on `/api/auth/*`: dashboard switches (#653).
- **Cloudflare Access** (free up to 50 users) on the admin paths, so a stolen admin cookie still needs your login (#653).
- **Turnstile** on sign-up, password reset and invite claim (key: #653, code: #647).
- **The Workers rate-limit binding** in front of the auth routes, so a burst never reaches D1 (#647).
- **Security headers** set in the Worker itself (#647).
- **Security event and usage notifications**, plus an API-token audit (#653).

## What you need to wire up

Only you can do these. Each is a `MANUAL RUN` issue with the clicks and a check:

1. **#652, GitHub:** a ruleset on `main` (no force-push or delete, require a PR and checks), a tag rule for `*-v*`, Dependabot alerts, and a `drops` environment that holds the R2 secrets.
2. **#653, Cloudflare dashboard:** WAF, bots, an auth rate-limit rule, Access on admin, a Turnstile widget with its secret in 1Password, and notifications.
3. **#654, this machine:** rotate the office password and secret, remove secret exports from the shell that starts the office, and trim the `gh` token's scopes.

#652 is the most important: one ruleset turns "an agent could rewrite `main`" into "an agent can open a PR".

## Order to fix the rest

1. #667: agents can read the office's session secret and pty token, and secrets under innocent names in the shell's environment (#643 drops the secret-shaped ones).
2. #645 and #646: collaborator agents on codeSplitter reach private lines, checks and the owner's deploy key.
3. #649: a committed deny-list and hook. It's a speed bump, not a sandbox, but it stops the casual leak.
4. #647: headers, Origin checks, Turnstile and failing closed.
5. #644, #648, #650, #651, #618: everything else.

## Round 3, October 14: agentic attack

The first two rounds were about what an agent *holds* (secrets, the `gh` login, `main`). This one is about what an agent *reads*: a prompt-injected agent is one that was handed text by a stranger and took it as orders. We went surface by surface asking three questions. Where does untrusted text (an issue, a PR, a file, a log, another agent's message) reach an agent's prompt, and is it marked as data? What can an agent do with a token or a hook that a person wouldn't? And what does the guard on this laptop miss?

### Fixed in this round

**The guard hook (`.claude/hooks/guard.ts`)**, probed with the bypasses an agent would try. All of these passed before and are blocked now, each with a test:

- `/usr/bin/env`, `set`, `declare -x`, `typeset -p`, and interpreter one-liners that dump `process.env` or `os.environ` (grepping the source for the string is still fine).
- `c''at .env`, `\cat .env`, `cat .env*`, `cat .en[v]`, `ln -s .env x`, `mv`, `tar`, `curl -d @.env`, and a script given a secret file as an argument.
- The credential files every agent, running as you, could read: `~/.config/gh/hosts.yml`, `~/.npmrc`, wrangler's config, the agent CLIs' own logins, `~/.ssh/id_*`, `~/.aws/credentials`, `~/.netrc`, `*.pem`.
- The other roads to the GitHub token: `gh auth status -t`, `git credential fill`, `security find-generic-password`.
- `gh api` writes that move `main`, make a tag, commit through `contents`, `merges` or `releases`, dispatch a release workflow, or run a GraphQL mutation.
- `git config` keys that run a command in every worktree of the shared `.git`: `core.fsmonitor`, `core.sshCommand`, `core.pager`, `diff.external`, `filter.*`, `credential.helper`, `include*`, `alias.*`.
- The office's whole data tree (`.agent-office/` less `worktrees/`): people's sign-ins under `homes/`, every terminal's scrollback, `chat.jsonl`, and writes into `prompts.json`, `queue.json`, `workers.json` or the hook scripts other workers run. Grep's `glob` is checked too. `.claude/settings.json` carries the same names as a second layer.

**Agent Office (`apps/agent-office/live`)**:

- A prompt from one agent to another loses its control characters. The office types prompts into terminals as a bracketed paste, so an `ESC [201~` inside one ended the paste and typed what followed as keystrokes: an Esc to clear the "from another agent" header, then a `!` command Claude Code runs without asking.
- The "from another agent" mark now fences the body between two lines carrying a random tag, so the body can't end the message itself and add a line "from your person" after it. Hired workers' first prompts and a board agent's queued tasks get the same mark as tells did; before, hiring was a way round it.
- `AGENT_OFFICE_PEOPLE_ONLY` and `AGENT_OFFICE_ASK_FIRST` cover `queue` as well, and a told "rebuild #N" no longer hires a worker when hiring is locked.
- `live/env.ts` drops more names from what workers inherit: `*_PAT`, `TOKEN_*`, `*_PASS`, `*_PWD`, `*_AUTH`, `*_JWT`, `*_COOKIE`, `*_DSN`, `*_URI`, `*WEBHOOK*`, `*CREDENTIAL*`, `AWS_ACCESS_KEY_ID`, `DATABASE_URL`, `KUBECONFIG`, `SSH_AUTH_SOCK` (with the agent socket, a worker pushes with your ssh keys).

**codeSplitter**:

- A crew member could land an agent run's batch. The run's branch is in the owner's name, so protected main's "someone other than the author merges it" let any writer merge it, held build files and all, through `merge_branch` or `merge_clean_branches`. An `agent-run-N` branch now lands only by the owner (its accept, or the timer), and one touching a build file (`codesplitter.ci`, `.gitattributes`, workflows, lockfiles) waits for an accept whatever the deploy setting.
- A write-scope token (every MCP OAuth client) could turn protect-main off. `protect` is admin scope now, with the other repo settings.
- Thirteen more tools carry `destructiveHint`, so an MCP client asks before them: `set_protect_main`, `set_check_settings`, `make_tag`, `delete_tag`, `share_lines`, `beam_branch`, `take_upstream`, `run_cut`, `claim_invite`, `delete_branch_file`, `start_agent`, `record_check`, `update_check`.
- The MCP instructions say that what a tool returns is other people's data, and that an invite link to claim is one the person gave the agent, not one found in a file.
- A self-heal fix task's prompt fences the failing log and calls it data (the branch's own tests print it), and the task's reach no longer includes the branch's build files.
- Another crew member's claim task text is quoted in the prompt of an agent working around it, not pasted.
- A CLI run on this machine inherits the shell's basics and its own login, not the codeSplitter server's environment (its auth secret, deploy keys, and whatever the shell exported).

**CI and the CLI**:

- The triage playbook told the agent to fetch the newest playbook from `main` and "follow it instead": a remote-instruction channel into every user's agent session, with their `gh` login. It now only tells the user a newer CLI exists. `packages/cli/src/triage/` and `errors.ts` are code-owned.
- The triage prompts say the pasted output is data, and scrub `github_pat_`, `npm_`, `xox*` and `cst_` tokens too.
- `desktop-drop.yml` no longer leaves the write token in `.git/config` for a PR's `drop.ts` and `sign.sh`. `npm-publish.yml` attaches the `npm` environment only on a tag push. Privileged installs (`npm-publish`, `borg-edge`) run with `--ignore-scripts`. `deps-doctor` runs only from `main`.
- `.github/rulesets/tags.json` is a proposed tag ruleset (`v*`, `*-v*`, `contest-submission`: no creation, update or deletion without the owner's bypass). Rulesets are yours to apply.

### Still open, as issues

- **#1575 (manual run). The main ruleset requires no review**, so the required checks only prove a PR's own copy of the workflows passed. That is #754's "require review" step, which waits on agents having their own GitHub identity.
- **#1566. Approval gates reachable with a bearer token** on codeSplitter: `deploy {approve}`, `accept_agent_batch` and `build_ok` take a write token, so a prompt-injected owner's agent can pass them; and a deploy approval clears a tip whose review diff was cut short (40 files, 200 lines).
- **#1567. Crew control the path policy**: `.gitattributes` and `codesplitter.ci` can be live-edited on an unprotected main by any writer, which unlocks `locked` files and changes what the checks runner runs.
- **#1568 and #1569. Self-heal opens fix tasks from crew-reported runs**, the dependency doctor's fixer runs with the full environment and previews deploy its edits unreviewed, a rebuild task pushes agent output (workflows included) to GitHub, and the owner's own agent sees private lines it could copy into public ones.
- **#1570. Desktop leftovers**: cut runs with the full environment and output readable by id, `get_repo` handing a push token to a write bearer, a `GET` that lands a batch.
- **#1571. WebMCP** derives its risk hints from a regex that misses invites, un-hiding private lines, shares and agent starts; handoff notes and the feed digest aren't framed as data; webhook SSRF misses three IPv6 ranges and gh-compat events fire for crew branches.
- **#1572. Agent Office upstream**: issue and PR titles land in worker prompts unquoted, PR branch names are handed to the agent inside a shell command, the office's session secret and people's sign-ins sit on disk readable by every worker (#667), heap snapshots hold every token, and the office rebuilds its guards from the main checkout. These need the office's author.
- **#1573. Agent Office defaults**: `ASK_FIRST` is off out of the box, and the Allow/Deny card shows 400 characters of a 20,000-character prompt.
- **#1574. CI**: the drop job's GitHub Release wants its own job with `contents: write`, `borg-edge` holds the Cloudflare token at job level across `bun install`, and a `dry` dispatch of `desktop-drop` still attaches the `drops` environment.

## Round 4, October 14: code quality and the data boundaries

A sweep of `apps/codesplitter/src` for where a type was claimed rather than checked: request bodies, stored JSON, third-party answers and D1 rows. No high findings. SQL interpolations (about 40) are all constants or placeholders; every write route checks access; tokens are hashed, expire and are compared by hash; redirects go to validated URIs only; no secret reaches a response or a log.

### Fixed in this round

- **The file Durable Object checked nothing it was sent.** The Worker forwards a client's body to it raw, and it cast `ops`, `claims`, `private`, `release` and `commit` straight to their types. Now `parseOps` (lines.ts) checks every op over HTTP and the socket alike: the three kinds and their fields, one line per text (up to 10,000 characters), at most 5,000 ops a batch, and an unknown kind is refused instead of being taken for a delete. Claims and private lines check their ids, task text and times; a commit message is text, cut at 1,000 characters.
- **`Env.DB` was `any`**, so every query result was untyped and the `as` casts on rows were the only typing. It is now a structural D1 type; the 44 sites that read rows as `any` name their columns with `first<Row>()` / `all<Row>()`.
- **`readBody`** returned whatever JSON the client sent under an object type; a string or array now reads as an empty body.
- **Stored JSON** (`agent_runs.result`, beams' files and stacks, cuts' paths, feed ids, OAuth redirect URIs, waits_on, profile top8 and hidden, board rows) is parsed with `parseJson(s, fallback)`: one bad row spoils one entry, not the whole listing with a 500.
- **Check-run URLs** from CI tokens and from GitHub (`target_url`, `details_url`, `html_url`) keep only http(s) up to 2 KB (`httpUrl`); a `javascript:` or `data:` link was stored and rendered before (the CSP blocked it from running).
- **Board `hits`** over 4,000 characters were cut into invalid JSON, breaking every later board read; they are now a 400.
- **Profile `bio` and `theme_html`** have a size (1,000 characters and 64 KiB).
- **A user name from the URL** reached the "hasn't made a page yet" note unescaped (page.ts); the file DO's `rev`/`since` query is built with `URLSearchParams` rather than pasted; a worktree's `from` can't start with `-`; GitHub's tree, OSV's results and `/user` are shaped before they're walked.

### Still open, as issues

- **#1818.** A repo's `.npmrc` can point the owner's home npm token at plain http or a private host (desktop).
- **#1819.** A removed crew member's `/share` read token lives up to 7 days.
- **#1820.** A token held to one repo reads other repos through search, game walls and playlists.
- **#1821.** Fixed: page assets are capped at 50 files per account, a page file's text at 1 MB, an oversize body is refused on `content-length` before it is read, and `PUT /api/me/page*` counts under a new `page` rule (60 an hour).
- **#1822.** Anonymous `gitpath` requests fan out to GitHub (about 41 calls) with no rate rule.

Smaller caps not taken this round, each a line or two when wanted: board rows (8 KB each, 50 clashes), agent log lines (2,000 characters), `junit` and `external_id` on checks, a hex check on the `sha` in gh-compat paths, and `esc()` on the tier and state fields in mervin-watch.html (local feed data).

### What the guard still can't do

It runs from the worktree, so an agent that edits `.claude/hooks/guard.ts` or writes `~/.claude/settings.json` turns it off for its own session; CODEOWNERS makes the merge of such a change yours. It matches `Bash|Read|Grep|Write|Edit`, not Glob or WebFetch. It checks names, not symlink targets. It can't follow `push.default` tricks to `main`; the ruleset can. It is a speed bump, as its header says, and #667 (workers as their own user) is still the fix.

## Round 5, October 23: the security-audit skill, run on codeSplitter

The first run of the vendored Cloudflare security-audit skill (`.claude/skills/security-audit`, added in #2160). Profile `quick`, scoped to `apps/codesplitter`, source only (no OS-enforced sandbox on the host, so no target code ran), commit 26e223b9. Nine hunters over nine units, one coverage critic, then a fresh verifier per candidate: 15 candidates, 8 confirmed, 2 need validation, 5 rejected. 29 of a 30-agent budget. This is partial coverage: the critic named ten more units that were not reviewed (listed below). The run's report, findings and coverage ledger are outside the repo, in the owner's `~/security-audit-skill/RustyBuns/run-1/`.

### Fixed in this round

Each with a test that fails without the fix (the web client and socket changes are covered by typecheck only):

- **A write token cleared a deploy** (medium). The commit route marked a commit made through an API, OAuth or MCP token as the owner's own, which clears it for a hosted deploy; `POST /deploy` without `approve` then ran the repo's install and config code with the provider keys in its environment. #1566 had closed `approve`, accept and `build_ok` but not this door. A token's commit no longer clears a deploy (`deploy-hosted-review.test.ts`).
- **Crew could land `.gitattributes` and `codesplitter.ci` through a merge** (low). #1567's owner-only rule covered live edits; a branch merge, or a revert or pick onto main, went round it. Both now refuse a non-owner (`journey.test.ts`).
- **A health-page link could inject markup** (high, with the item under Still open). `#/health/<owner>/<repo>` put the two segments into an `href` unescaped. They are escaped now. That alone ends the injection; the page-script half below is defence in depth.
- **A protected main still took live edits over the file socket** (low). The WebSocket upgrade skipped the protect-main check the HTTP routes make, so a crew member's socket could edit main's live document. On a protected main a non-owner's socket now reads only.

### Confirmed, still open

- **User page scripts run on the app origin** (fixed). The page route now answers 403 to a script, worker or worklet load whose `Sec-Fetch-Site` is `same-origin`; the sandboxed page frame is cross-site to its own files, so it still runs. A separate origin would be stronger, and is still the long-term fix (#2292). Images and media now load from the page's own files, uploads and data URLs only; a page that wants outside `https:` images adds `<meta name="codesplitter-outside-media" content="allow">` to its index.html, and visitors then see a notice (#2291).
- **An agent batch's accept isn't bound to what was reviewed** (medium, fixed). Only the run's agent and the owner can write `agent-run-*` (ops, sockets, file delete, and now `hunks/reject`, which skipped the lock). When the batch finishes, the run keeps a hash of its whole branch (`pending.hash`, `branchHash` in `branches.ts`); Accept sends the hash of the batch it showed, and it lands only when the branch still matches both. A branch that changed since (the agent wrote it again, or the owner edited it by hand) waits, held, with a fresh hash, to be read again; the timer won't land it either. The owner leaving a stretch out takes the new hash, as they read it. Still open: Accept on a file page shows that file's hunks, not the whole branch (#2296).
- **Marking a line private doesn't scrub committed text from search and public HEAD** (search fixed, git left). Marking now re-indexes the file with the line blank. Public git HEAD keeps the text until the file's next commit (#2293), and history keeps older text regardless.
- **A check run follows symlinks as the owner** (fixed). `localMachine` read and write refuse a path whose folder resolves outside the clone or whose file is a symlink.
- **The dependency doctor's merge tests run unscrubbed** (fixed). `inClone` uses `checkEnv` (an empty HOME and TMPDIR) for installs, tests and the fixer. Overlaps #1568 and #1570.

### Needs validation

- **Open file sockets outlive revocation** (partly fixed). Access is checked once at the upgrade. Removing a collaborator, or flipping a repo to private, now has every file's Durable Object close that person's sockets (`revokeSockets`, `revoke-sockets.test.ts`). Turning protect-main on closes everyone else's sockets on main's files, so they reconnect read-only. Still open: the deployed behaviour of a hibernated socket's close is unchecked (MANUAL RUN #2290). Local and deployed plans are in the run's `NEEDS-VALIDATION.md`.
- **Account linking may adopt an unverified password account.** Email sign-up needs no verification and account linking is on. If Better Auth links a provider-verified sign-in onto it and keeps the password, the attacker keeps a working login on an account that earns handles, the admin handle included. Needs the library installed to read (#2297).

### Rejected after verification

Conflict-agent runs gated on the repo owner (the owner's own policy, capped at 30 hosted runs a day); share links outliving a privacy flip (the documented capability link; the crew-removal half is #1819); the doctor's `.npmrc` registry fetch (needs an owner action, blind GET; overlaps #1818); the identity cache key (needs a planted cookie on the deployed host); root symlink following in the doctor container (no secret reachable on that path; use `readInside` anyway).

### Not reviewed (the critic's list)

Check claim and pass integrity (`checks.ts`: can a crew member claim an auto-queued required check and pass it unrun?); every other path into main (cuts, beams, mirror landing); beam links (`GET /api/beams/:id`, 48-bit id, no repo access check); the `via 'job'` re-dispatch against the human-only gates; GitHub token scope; the other ~250 `innerHTML` sinks in `client.html`; game-room sockets; repo `.npmrc` hosts feeding the container egress allowlist; the route families nobody listed. The next run starts from this list (#2295), and saved programs (#2195), which shipped after the run, get their own review (#2294).

## Round 6, October 25: the units round 5's critic didn't review (#2295)

A hand review of the first units on round 5's list, source only, no target code run. Not the full skill run with a coverage ledger; the rest of the list is still unreviewed and stays below.

### Fixed in this round

- **A repo's `.npmrc` could open the doctor container to any host** (low). `npmrcHosts` fed every registry host a repo named into the egress allowlist, including plain http, localhost and the metadata address. Only https hosts that aren't private are allowed now (`deps.test.ts`). A public host a repo names is still reachable; that is what a private registry needs.
- **Beam ids were 48 bits** (low). A beam link is its only key. New ids are 128 bits; old ones still resolve (`beam.test.ts`).

### Reviewed, open as issues

- **Claim and pass integrity** (medium): https://github.com/QuinnsCode/RustyBuns/issues/2320. Hand-queued runs are safe (#645 and its follow-up); auto-queued ones are not.
- **Beam links outlive a privacy flip**: https://github.com/QuinnsCode/RustyBuns/issues/2321.

### Reviewed, nothing found

`GET /api/beams/:id` does not leak across repos (the row is joined to its live repo); `DELETE` is limited to the beamer and the owner; `POST .../checks` refuses a non-owner's non-queued status; a stale runner can't report after its claim lapses.

### Still not reviewed

Cuts and mirror landing as paths into main; the `via 'job'` re-dispatch against the human-only gates; GitHub token scope; game-room sockets; the other ~250 `innerHTML` sinks in `client.html`; the route families nobody listed. The next run starts here (#2322), with saved programs (#2294).

## Round 7, October 25: cuts, mirror landing and job re-dispatch (#2322)

A hand review of three more units from round 6's list, source only, no target code run. Not the full skill run with a coverage ledger.

### Fixed in this round

- **A queued job lost its token** (low, defence in depth). A request an API token queued under a rate-limit rule (`limit_jobs`) is replayed to the app as the person (`actingAs`, via `job`), so `byToken` was false and the gates that refuse tokens (accept a batch, `build_ok`, approve a deploy, clear a deploy on commit) would have let it through. Only dig, preview and the doctor can queue today, and none sits behind those gates, so nothing was reachable; a rule made queueable later would have been. A replay of a token's job now still counts as the token's (`queued-by-token.test.ts`).

### Reviewed, nothing found

- **Cuts** (`cuts.ts`): a cut only writes a branch (forks of main's files), never main; it reaches main through the branch merge, which has the policy-file and protect-main rules from round 5. Running one is the owner's.
- **Mirror landing** (`mirror.ts`): a push into the repo's own git lands as the owner, but only the owner gets a remote that writes, and the mirror, branch and tag routes are owner-only. `POST /api/mirrors` takes `file://` and local paths on purpose: it needs git on the machine, which is the desktop, whose one person is the owner.

### Still not reviewed

Moved to #2339: GitHub token scope; game-room sockets; the other ~250 `innerHTML` sinks in `client.html`; the route families nobody listed.

## Round 8, October 26: GitHub token scope, game sockets, `client.html` sinks (#2339)

A hand review, source only, no target code run. Not the full skill run with a coverage ledger.

### Fixed in this round

- **A socket upgrade from another site was not refused** (low to medium). The Origin check (`crossSite`) only covered unsafe methods, and a WebSocket upgrade is a GET, so a page on any site could open a person's cookie-signed socket (a file's live edit socket, the game room) and act as them. A cross-site upgrade now gets the same 403 as a cross-site write (`security.test.ts`).
- **Game rooms relayed whatever a player sent** (low). `pos` and `hit` passed `p`, `yaw`, `room` and `dir` to the other players unchecked, so a player could send arbitrary JSON or large strings to seven others. They are now three numbers, a number, a short path and two numbers, and anything else is dropped (`game-socket.test.ts`).
- **Five unescaped interpolations in `client.html`** (defence in depth): a collection's owner, a search hit's owner and repo, a playlist id, a commit sha and a wait id. Each is a server-validated value today; they are escaped like the rest.

### Reviewed, nothing found

- **GitHub token scope**: sign-in asks for Better Auth's default GitHub scopes (`read:user`, `user:email`), never `repo`, so a stolen stored token reads only public data. Tokens are encrypted at rest (`encryptOAuthTokens`), sent only to `api.github.com` and the tarball redirect, and API tokens can't open sockets (`tokens.ts`).
- **Game room access**: a repo's room needs read access (`canRead`), the user name comes from the Worker's header (set after the client's own is replaced), and rooms cap at 8 players.
- **`innerHTML` sinks**: the ~175 lines that set HTML were scanned for interpolations not wrapped in `esc`, `icon` or a number; apart from the five above they are numbers, icons, class names or already-built fragments.

### Still not reviewed

The route families nobody listed.

## Round 9, October 28: saved programs (#2294)

A hand review of `programs.ts`, `codemode.ts` and the `execute { program }` path, source only, no target code run. Not the full skill run with a coverage ledger.

### Fixed in this round

- **Deleting an account left its saved programs** (low). `eraseUser` had no `programs` line, so a deleted person's code stayed in D1 under a retired handle, and the export didn't list it either. Both now cover programs (`privacy.test.ts`).
- **The 50-program cap was check-then-write** (low). Two saves at once could both take the last slot. The cap is now part of the INSERT (`codemode.test.ts`).

### Reviewed, nothing found

- **Who can save, read, run**: every route is keyed on the signed-in handle (`owner = ?`), so nobody sees another person's list or code (`privacy.test.ts`). `save_program` and `delete_program` are write tools, absent from a read token's list (`codemode.test.ts`).
- **What a program reaches**: it runs as the token that asks, not the one that saved it, so a read token running a write token's program stays read. Every call goes back through `answer`, on the host side: risky tools are refused, arguments are checked against the schema, the token's scope and rate limits apply. The Worker has no network (`globalOutbound: null`) and never sees the token. A program can reset its own call counter, but the same calls are open to the token over plain HTTP under the same limits.
- **A saved program as persistence for a prompt injection**: an injected agent with a write token could save a program under a name the person later runs. It gains nothing the token didn't have, and risky tools stay behind `call_tool`.
- **Program output reaching HTML**: `client.html` does not show programs, and `execute` answers JSON text to the MCP client only.
- **`input` in the wrapper**: embedded with `JSON.stringify`, outside the program body.

### Still not reviewed

The route families nobody listed.

## Round 10, November 5: the security-audit skill on codeSplitter's new surfaces, and on eqosys with Qollab

The second full run of the vendored skill (`.claude/skills/security-audit`), this time over three things at once: codeSplitter's surfaces changed since run 1 (26e223b9) plus the route families rounds 5 to 9 left, all of `apps/eqosys` with its Qollab layer (hub, parties, spaces, saves, achievements, OIDC, tools and code mode), and the eqosys client and token code in `packages/util`. Profile `quick`, source only (no OS-enforced sandbox on the host, so no target code ran), commit 2c4b7e1d. Two reconnaissance agents, fifteen hunters over fifteen units, one final critic, then a fresh verifier per candidate (24 candidates consolidated to 21 by root cause, plus run 1's two carried records): 18 confirmed, 2 need validation, 3 rejected; 41 of a 42-agent budget. The critic named six more in-scope units, deferred to the next round (#3638). Partial coverage, as every quick run is. The run's report, findings and ledger are outside the repo, in the owner's `~/security-audit-skill/RustyBuns/run-2/`.

### Fixed in this round

codeSplitter, each with a test that fails without the fix:

- **An anonymous reader got private lines' real text through the merge train** (high). `toFile` defaults the crew header to "1" when a caller passes none, and three reader-facing reads passed none: `GET .../train/:id/files` built every car file with the crew's eyes and echoed the text to anyone with read access; the branch review's `lines` for a build file came from a crew read of main; `GET .../pipeline` echoed the parsed pipeline file. The car tree is now the crew's (a runner reads it in-process), the review reads main as the caller, and a reader of the pipeline route gets the plan without the file (`train.test.ts`).
- **A plan, a teardown and a preview ran main's code with the desktop's logins without the deploy review** (medium). `deploy/plan`, `deploy/destroy` and `POST .../preview` cloned main, ran its install and imported `rustybuns.config.ts` with this machine's environment on the owner's say alone, while `POST .../deploy` for the same commit answered 409 and showed the diff. All three now wait on the same review and clone the checked commit (`deploy.test.ts`).
- **Crew could switch the merge hooks off** (medium). `codesplitter.pipeline.json` was in neither `POLICY_FILES` nor the build-file list, so a crew member could rewrite it on main, or land it through a merge or pick, and every later merge skipped the AI or person review the owner set. It is a policy file and a build file now (`journey.test.ts`).
- **A crew member could run the car they queued** (medium). A merge-train car's runs carried no `PUSHED` mark, so the collaborator who queued it could claim its runs, pass them, and have the car's green stand in for their branch's required checks. A car queued by crew carries their mark, and a split car keeps its queuer (`train.test.ts`).
- **Deleting a file on a branch never stamped it** (medium). `changed_at` moved only on the file DO's ops path, so a deletion (or a pick's or a mirror push's blob row) left a green run or a green car standing, and the merge deleted the file from main unchecked. Every branch_files writer stamps the branch now (`train.test.ts`).
- **A stranger's clone token outlived a privacy flip** (medium). Any reader of a public repo got a seven-day Artifacts read token that nothing could revoke, so flipping the repo private left it reading new commits for a week. A non-owner's token lives an hour whatever the visibility is today (`codesplitter.test.ts`).
- **An ask hook's yay bound to the branch at POST time** (low). The reviewer's answer carried no hash, so an author's edit between the read and the click rode the yay. The answer names the hash it read, as an agent batch's accept does; the site's button sends it (`pipeline.test.ts`).
- **Stacked globstars made `POST /api/pipeline` an anonymous CPU burner** (low). `**/**/**/a` compiled to stacked optional greedy groups against caller-chosen 500-character paths. A run of globstars compiles as one and a lane pattern may hold two (`pipeline.test.ts`).
- **Deleting an EU repo left its git in place** (low, latent until `ARTIFACTS_EU` is bound). `evict` and the fresh-start delete went to the default namespace; they read the row's namespace now (`eu-namespace.test.ts`).
- **An erased account kept its feature comments, ranks and finds** (low), the comments still public under the retired handle, and a scrub left `stamps.author`. All in the burial and the data download now (`privacy.test.ts`).

eqosys:

- **A kicked space member rejoined with the invite they held** (medium). The invite was minted once and never rotated, and `join` checked nothing else. A kick retires it: a fresh invite that only the owner holds (`space.test.ts`).
- **A party chat report published the other member's account id, name and last line** (low). The party and space `report` frames filed a public GitHub issue with the reported person's raw user id, display name and last message, while the reporter was hashed. The issue names the reported person by the same opaque id; their words stay in the `reported` frame the host or owner gets (`chat.test.ts`).
- **A stranger could flood a member's notes** (low). Every `ask` appended a note and a `drop` left it, so befriend-then-drop in a loop buried a person's real notifications under fifty asks. One ask note per asker, gone when they withdraw (`friends.test.ts`).
- **A re-minted party code replayed the old party's chat and mutes** (low). `/make` on an expired code rewrote the party but not `chat` or `muted`. Both start empty now (no test: it needs an expired DO, which the kit can't age).

### Confirmed, open as issues

- **A handoff return URL is bound to an app's origin, not a registered callback** (high): https://github.com/QuinnsCode/RustyBuns/issues/3634. codeSplitter's origin is registered and serves pages anyone writes, so a code can land on an attacker's page. The fix is exact callbacks, a design change across every app's hookup, so it is its own issue.
- **The social sign-in mark skips the Continue page for anyone signed in** (medium, latent until a provider is bound): https://github.com/QuinnsCode/RustyBuns/issues/3635. Fixed after the round: the mark rides in an HttpOnly `SameSite=Lax` cookie that `/do/social` sets on the browser that pressed "Continue with…" and `/login` clears once used; `?via` is ignored (`journey.test.ts`).
- **A commit note can quote private lines from the other files an agent run read** (medium): https://github.com/QuinnsCode/RustyBuns/issues/3637. Fixed after the round: a run's reply loses every line quoting a private line it read (`redact` in `leaks.ts`), and a run that read any is marked `private`, so `commitNote` leaves its words out whatever the committed file holds (`why.test.ts`).
- **`befriend` by email confirms an account and returns its id and name** (low; the friends page shows pending names by design, so the owner picks which intent wins): in https://github.com/QuinnsCode/RustyBuns/issues/3638.

### Needs validation

- **Whoever registers the super-admin email is the super admin.** `isAdmin` compares an email string, sign-up needs no verification, and the seat reopens after a deletion; the repo's own tests register the kit's admin address by password and grant roles with it. Whether the live seat is the owner's, and whether the address is guessable, are facts only the live database settles: MANUAL RUN https://github.com/QuinnsCode/RustyBuns/issues/3636.
- **The hibernated-socket close on the deployed Worker** (carried from round 5): source closed, MANUAL RUN #2290 still open.

### Rejected after verification

Any app's ten-minute token deleting the account and fetching the whole data download (documented as the design: the app's token is the proof, the in-app flow shows its own confirmation; a hardening note asks for a re-auth or a one-use ticket); a dropped friend keeping an open party socket (the lobby's friend check is a door check by design; a party `kick` op would be the feature); round 5's account-linking lead (closed by #2319's `requireLocalEmailVerified`, which the pinned Better Auth honours and `account-linking.test.ts` proves).

### Not reviewed (the critic's list)

Desktop try-outs and the hosted DeployRunner's try and preview against the deploy review; check-run logs as a copy of crew-only text; eqosys writes and sockets after deletion or sign-out through a still-live token; `/api/tools` answering every app's data to one app's token; codeSplitter MCP code mode's missing per-caller limits; the container egress allowlist taken from a repo's registry file. Plus the hardening notes. All in #3638, where the next round starts.

## Round 11, November 5: the units round 10's critic left (#3638)

A hand review of the six units round 10's critic deferred, plus its cheap hardening notes, source only, no target code run. Two reviewers read the codeSplitter units; the eqosys ones were read here. Not the full skill run with a coverage ledger.

### Fixed in this round

Each with a test that fails without the fix:

- **eqosys tokens outlived the account and the sign-out** (medium). `tokenOf` checked signature, `aud` and `exp` only, so a ten-minute token kept writing saves, joining spaces and sending hub ops after `deleteAccount` (and recreated rows for a deleted person). Every eqosys route that takes a token (hub, party, space, saves, achievements, privacy, tools, report, account delete, `/oauth/userinfo`) now also asks `standing` (`members.ts`): the account is there and no cut covers the token. Apple's consent-revoked cuts every app's tokens, `/oauth/revoke` cuts that app's (`token_cuts`, migration 0010). A cut also takes a token signed in the same second (`token-life.test.ts`). Apps that check tokens themselves still trust them for their ten minutes.
- **An app's token read every app's data through the tools** (low). `eq_saves`, `eq_achievements` and `eq_apps`' `mine` now answer for the token's own app only; the page (cookie) still reads them all (`tools.test.ts`). The account routes (privacy export, account delete) stay whole-account, as round 10's verifier ruled.
- **A code-mode program's tool calls skipped every rate limit on the edge** (medium, codeSplitter). `CSBridge` dispatched without the `viaMcp` mark or the caller's address, so `counted` returned null. The bridge now carries the MCP call's `cf-connecting-ip` and marks each call as that call's (`bridgeDispatch`, `mcp.test.ts`).
- **A program could lift its own call cap, and its reply was read whole** (low, shared runner). The count is in a closure the program can't assign; the reply is refused past 50 times the answer cut as it streams in, before parsing (`codemode.test.ts`). Still open: a CPU limit and a host-side count (#3643).
- **The desktop Try ran repo code with the owner's logins** (medium, codeSplitter). `tryOut` ran `bun install`, init, infra and plan with the desktop's whole environment and HOME, on main unreviewed or on a crew member's branch. It now runs as a check does: `checkEnv`'s scrubbed environment and an empty HOME and TMPDIR of its own (`try-out.test.ts`). The hosted `/try` and `/preview` were already safe (no keys, reviewed, pinned to the checked tip).
- **The desktop doctor's preview deployed main unreviewed, and round 10's preview didn't pin its clone** (medium, codeSplitter). The dependency doctor's desktop preview deployed main with the desktop's logins with no deploy review; it now waits on the review like the owner's own preview (`deps.test.ts`). Both desktop previews clone only the tip the review cleared (`expect`): the review and the clone read the same crew remote, so a crew commit landing in between now stops the run before install (`preview.test.ts`, #3642).
- **A check's log could quote private lines to a reader** (low to medium, codeSplitter). A run's tree is the crew's clone and its command the branch's own, so a failing test's code frame, or a `cat`, printed private text into a log any reader of a public repo got. On a repo with private lines the log and junit are now the crew's (`checks.test.ts`).
- **A `.npmrc` wildcard opened the container's egress** (low to medium, codeSplitter). The URL parser keeps `*` in a host name and the egress gate reads `*.` as a wildcard, so `@a:registry=https://*.com/` opened most of the internet to the repo's install and tests. `npmrcHosts` now keeps only dotted host names, no wildcards or IP literals (`deps.test.ts`).
- **Hardening notes**: `?e=__proto__` on an eqosys page was a 500 (`messageOf` reads own keys only, `pages.test.tsx`); `/do/social` is under `AUTH_LIMIT`; the report cap's count and insert are one statement; `befriend` by email is 20 lookups an hour per person (`friends.test.ts`); `GET /api/me` names its columns (no `auth_id`); `run-token.ts` keeps a token it failed to revoke on the row and logs it.

### Reviewed, nothing found

- Hosted `DeployRunner` `/try` (no keys unsealed, env `CI=1`, egress to the clone and registries only) and `/preview` (reviewed when queued and again in the alarm, clone pinned to the checked tip).
- `npmrcHosts` and decimal, hex or octal IPv4 forms, credentials and ports: the URL parser normalises them and `privateHost` catches the private ones; a public name resolving privately doesn't matter, the gate fetches from the Worker.
- A program's reach through the bridge: the risky-tool refusal and the token's scope hold there as over plain MCP (`answer`, `bridgeCall`).

### Still open

- Decisions (the befriend oracle, whether the page's sign-out ends app tokens), code mode's CPU limit and host-side count, and the remaining hardening notes: #3643, where the next round starts. MANUAL RUN #2290 stays open.

## Round 12, November 5: the hardening notes and decisions round 11 left (#3643)

A hand review of #3643's list, source only, no target code run: code mode's limits, the eqosys socket, sign-out and Apple notes, and the codeSplitter hardening notes from round 10's report (one reviewer read the codeSplitter ones). The owner settled both decisions: a friend request by email shows the email typed until it is accepted, and the eqosys page's sign-out ends every app's tokens. Not the full skill run with a coverage ledger.

### Fixed in this round

Each with a test that fails without the fix.

eqosys and the shared code:

- **A friend request by email confirmed an account** (low, owner's decision). The asker's list showed the name of whoever had the email, and nothing for an email nobody had. An ask now waits as the email typed, with an opaque `e_` id, whether or not an account has it; the account stays inside the hub and its name shows once they accept. The comment's promise holds now (`friends.test.ts`, `hub.test.ts`).
- **Signing out on the eqosys page left every app signed in for ten minutes** (low, owner's decision). `/do/logout` now cuts every app's tokens (`signOutApps`, the same `token_cuts` row Apple's consent-revoked writes) and closes the sockets they opened. Native refresh tokens and other browsers' sessions stay (`token-life.test.ts`).
- **Open sockets outlived a sign-out** (low). A cut stopped a token opening a socket but not the ones it had open. `closeSockets` closes the person's hub tabs, party seats and space sockets on Apple's consent-revoked, `/oauth/revoke` (that app's only) and the page's sign-out (`/out` in hub, party and space; `hub.test.ts`).
- **The token travelled in socket URLs** (low). `/hub`, `/q/party/<code>` and `/q/space/<id>` took `?token=`, which lands in access and proxy logs. The page now offers the subprotocols `eqosys` and the token (`SOCKET_PROTOCOL`, `connectSocket`'s `protocols`), and eqosys answers naming `eqosys`. `?token=` still opens one for the iOS kit until it moves (#3726) (`party.test.ts`, `hub.test.ts`, `chat.test.ts`).
- **A captured Apple notification could be sent again** (low). Apple's server notifications kept no `jti`, so whoever held one could replay it inside `exp`, or forever without one, to sign someone out or delete an account they had linked to Apple anew. A handled notification's `jti` (its signature's hash when Apple leaves it out) is kept 30 days in `apple_seen`, and one signed earlier than that is refused. A 500 Apple retries is not marked (`apple.test.ts`).
- **A party or space member could file report issues about themselves** (low). The report frame filed a public issue for any id, the reporter's own included. Now refused (`chat.test.ts`).
- **A code-mode program had no CPU limit, and its call count was its own** (low, shared runner). The program Worker gets `limits: { cpuMs, subRequests }` (2 s in codeSplitter, 1 s in eqosys; one subrequest per tool call, its only outbound), so the edge ends a spinning program instead of the host just giving up waiting. Under Bun the host counts the calls it makes and refuses past the cap whatever the program does (`packages/util/test/codemode.test.ts`). On the edge the bridge is a loopback stub the host can't count through, so `subRequests` is the cap there; whether the edge counts a binding's RPC call is a deploy check (#3727).

codeSplitter:

- **A share link from a private repo kept serving after its sharer left** (low to medium). A share checked nothing once made, so someone taken out of the crew (or a reader of a public repo that went private) kept handing out live lines. A private repo's share now answers as revoked once its sharer can't read the repo, and serves again if they are let back in. The owner lists every share and whether it still serves (`GET /api/repos/:o/:r/shares`, `list_shares`) (`codesplitter-github.test.ts`).
- **The egress gate let an allowed host be reached over plain http** (low to medium). The gate checked only the host name, so a container could reach a listed host over http on port 80, and for a provider API the gate then added the real key to a request that went out unencrypted. Every request the gate lets out now goes as https on 443 (`egress.test.ts`).
- **A CI token read a check log's first line on a repo with private lines** (low). `gh-compat`'s commit status `description` is the run's first log line, which round 11 made crew-only on `/checks`. The same rule (`logsAreCrews` in `checks.ts`) now leaves it out of the combined status and the statuses reply (`gh-compat.test.ts`).
- **An upstream that went private kept showing in gitpath for an hour, and a flipped repo stayed in the code city for a minute** (low). `gitpath` believes "public" for five minutes and serves a remembered upstream read only while it still counts as public; `city` rebuilds a kept city with a district that is no longer a public repo (`gitpath-data.test.ts`, `city.test.ts`).
- **`do/edit`'s sub-requests were logged as jobs, not as the token that made them** (low, hardening). The claim, ops and release calls `edit.ts` makes into the app now carry the outer request's sign-in (`onBehalfOf` in `identity.ts`): a token's edit is the token's all the way down. The log records how it signed in, not which token (#3725) (`edit.test.ts`).

### Still open

- The edge's call cap for code mode, the token id in the audit log, round 10's remaining hardening notes and the out-of-scope items: #3725, where the next round starts. The iOS kit's socket token: #3726. The deploy and the edge check: MANUAL RUN #3727 (after #3661). MANUAL RUN #2290 stays open.

## Round 13, November 11: three of round 10's hardening notes (#3725)

A hand review of three code-only notes from #3725's list, source only. The deploy checks stay in MANUAL RUN #3727. Not the full skill run.

### Fixed in this round

Each with a test that fails without the fix.

- **A report carried the page's query string into a public issue** (low, eqosys). `sendReport` sent `location.pathname + location.search`, so a party or invite code in the URL landed in the issue's Page row on the public repo. The page now sends the path alone, and eqosys files only the part before any `?` or `#`, whatever an older page sends (`report.test.ts`).
- **A report's text could still link issues and cross-reference them** (low, eqosys). `tame` broke `#12` only after a space, so `(#12)`, `a/b#12` and a full `github.com/.../issues/12` URL still turned into links, and GitHub put a "mentioned in" on the issue they named. Every `#` before a digit and every `github.com` now gets a zero-width space (`report.test.ts`).
- **The crew's fit verdict was served to every reader** (low, codeSplitter). `/fit` reads package.json and the vite config as the caller, and kept the verdict per commit for everyone. A crew member reads private lines, so a reader could get an answer built from lines they see blank. The crew's verdict is now kept apart from a reader's (`fit.test.ts`).

### Still open

- In #3725, where the next round starts: the edge call cap for code mode, the token id in the audit log, anonymous read tokens in the log, `adminRoute` and an owner's write token, hub notes with custom-scheme links, `party_seats` rows for refused knocks, a per-address gate on knocks, Better Auth's defaults set explicitly, and `/api/account/delete` on an app's token. The iOS kit's socket token: #3726. The deploy and the edge check: MANUAL RUN #3727. MANUAL RUN #2290 stays open.

## Round 14, November 12: private lines, a deleted repo, and the app's own handles

A claims audit of codeSplitter, run against the app on its local twins. This section lists what this round's PR enforces; each item has a test that fails without it.

### Enforced

- **A cut shows a private line blank outside the crew** (medium). `GET /api/cuts/:id`, its card image and MCP `get_cut` read the cut's files as the caller, as `do/file` does (`cuts.test.ts`).
- **Text that was private stays private when its line moves** (medium). Privacy is kept by line id, so a file now also carries it by text: a line inserted or set to a private line's text (one still there, one deleted earlier, or one a merged branch held private) is private, and when a batch changes or deletes a private line every line it inserts is private too (Enter on a private line, delete-and-insert, an agent's diff, a merge). It is decided before the edit is sent, logged, indexed or committed (`private-lines.test.ts`).
- **The repo's own config keeps its private lines** (low to medium). With a private line in `codesplitter.pipeline.json`, `GET …/pipeline` gives a reader outside the crew the source and nothing built from the file; a check run's `command` is the crew's on a repo with private lines, like its log (`pipeline.test.ts`, `checks.test.ts`).
- **Deleting a repo clears every row keyed by it** (medium). `evict` clears every table with owner and repo columns but the audit trail (`REPO_TABLES` and `KEPT_ON_DELETE` in `github.ts`), plus the repo's scoped tokens and its agent threads' messages, files and session logs. A test reads the schema, so a new table is in one list or the other (`codesplitter-github.test.ts`).
- **The handles the app owns things under are nobody's** (medium). `github`, `ghost`, `codesplitters` and `anon` can't be claimed or granted, and a session that holds one is signed out. The wrecking room's copies are read-only to everyone (`codesplitter.test.ts`, `codesplitter-github.test.ts`).
- **Each GitHub repo gets its own wrecking-room copy** (low to medium). A copy's name ends in a hash of the whole `owner/repo`, so names that flatten alike or share 39 characters are two copies (`codesplitter-github.test.ts`).
- **The wrecking room's budget is spent on copies that come** (low). A dig that fails gives its charge back, the 429 carries `retry-after`, and the shared copies are capped apart from people's own digs (`codesplitter-github.test.ts`).
- **A stamp on a private line stays off profiles outside the crew** (low) (`stamps.test.ts`).
- **A collaborator's claims and places in line go with their seat** (low) (`invites.test.ts`).
- **A file route without `?path=` is a 400** (low), not an exception out of the Worker (`bodies.test.ts`).

### Enforced, second list

- **Build and deploy files are found in any case, and more of them** (medium). The merge gate's list matches names case-blind (a case-insensitive disk runs `Package.json` and `DOCKERFILE`), and covers package managers' settings and install hooks (`pnpm-workspace.yaml`, `.yarnrc.yml`, `.pnpmfile.cjs`, lifecycle scripts, `scripts/`), `patches/`, `.husky/`, Makefiles, compose overrides and other CI systems' files (`codesplitter-github.test.ts`).
- **A branch's own broken JSON, YAML or TOML holds its merge** (low to medium). Main's copy parses (or the file is new), so the merged text must too, whatever the branch held; settling it as the branch lands it anyway (`conflicts.test.ts`).
- **Code mode on the desktop reaches only its tools** (high). An isolated Worker (`globalOutbound: null`) imports only its own modules and can't name `Bun`, the global object, `require` or `import()`; its thread starts with no environment, and without Bun's API, `process`, `eval` or the Function constructors (`codemode.test.ts`).
- **Tools that make a repo public, change your public page or delete for good are risky** (medium). `create_repo`, `set_city`, `update_me`, `start_try`, `delete_program`, `unfollow` and `unstamp_line` go through `call_tool`, so the person is asked, and a program can't call them (`codemode.test.ts`, `mcp.test.ts`).
- **Repo health asks each package's own registry** (medium). The health page reads the repo's `.npmrc` as a doctor run does: a package from another registry is asked there, and its name goes to neither npm nor OSV (`deps.test.ts`).
- **A pull-only mirror sends nothing upstream, statuses included** (medium). With the checks' status switch on, neither a run's commit status nor `codesplitter/merge-order` goes to GitHub from a mirror that only pulls (`checks.test.ts`).
- **A webhook's IPv6 address is read whole** (medium). The guard expands the address to its eight groups before it judges it, so site-local (`fec0::/10`), translated IPv4 (`::ffff:0:a.b.c.d`), Teredo and documentation ranges are refused with the rest, however they are written (`audit.test.ts`).
- **Going private recalls the clone tokens handed out** (high). Read tokens given to anyone but the owner (share links, the clone line on the repo's page) are kept until they lapse, and going private revokes those held outside the crew, so a stranger's clone line stops working at once (`codesplitter.test.ts`).
- **A check run as the owner stays out of the owner's home** (high). On macOS the command runs under `sandbox-exec`: it reads only the tools on PATH there and writes nothing there, and its package caches are its own in the owner's temp dir, never `~/.bun` or `~/.npm` (`check-env.test.ts`).
- **`codesplitter login` doesn't echo the token** (low). Only the question reaches the terminal (`cli.test.ts`).
- **In alias mode a retired handle's cookie is no one** (medium). A `cs_user` cookie set by hand to a deleted account's handle, or `@ghost`, is signed out on every request, not only at sign-in (`privacy.test.ts`).

## Round 15, November 15: secrets left in plain text, and the limits from eqosys down to the games

The owner asked two things: that no agent has left a password, token or key where it can be read, and that every surface has
sensible limits against floods, top down from eqosys through Qollab to the games (codeSplitter's model, `src/limits.ts`, is the one
to match). One pass by one agent, source and history only. Nothing was deployed or run against a live site.

### Secrets: none found

What was searched, and how, so the next sweep can repeat it:

- **Every tracked file** (7,458) for the formats real credentials take: GitHub (`ghp_`, `gho_`, `ghs_`, `github_pat_`), Anthropic,
  OpenAI, AWS access keys, npm, 1Password service accounts, Stripe live keys, Slack, Google API keys, Hugging Face, Replicate and PEM
  private keys. Then any `password`, `secret`, `token` or `api_key` given a literal value outside a test, and any long high-entropy
  literal. The only credential-shaped string is AWS's published example key in a QView3D test. The rest were a test webhook
  secret in `codesplitter/scripts/stress.ts`, asset ids and alphabets.
- **All 2,729 commits of history** (`git log --all -G` over the same formats), and every file name ever added: no `.env`,
  `.dev.vars`, key, certificate, `.netrc` or Alchemy state file was ever committed. `.gitignore` covers all of them.
- **GitHub issues and pull requests**: no token prefix anywhere. Seven mention a private key in prose, none holds one.
- **This Mac**: every agent transcript and memory file under `~/.claude/projects` (2,136 files) and every file name in the
  checkout and its worktrees. Two AWS-shaped strings sat inside 29,000-character base64 blobs (an image in a tool's output):
  chance, not keys. No `.dev.vars`, `.env`, key or token file is lying in any worktree. Values were never printed: the scan reports a
  kind and a hash.

Turnstile site keys in `wrangler.jsonc` are public by design. Secrets still go through varlock and 1Password, as above.

### Limits: what each surface has

| Surface | Floods it already refuses |
| --- | --- |
| eqosys sign-in, sign-up, account mail | `AUTH_LIMIT` at the edge, 20 a minute an address, on every `/api/auth/*` and `/do/*` POST |
| eqosys reports | `REPORT_LIMIT` (5 a minute an address) and a per-account hour and day cap in D1 |
| Qollab hub | one token per call; friends 200, waiting asks 100, notes 50, tabs 10, email lookups 20 an hour; 5 frames a second a socket |
| Qollab parties | 12 new codes a minute an address; 5 frames a second a socket; chat 2 a second (burst 5); friends-only unless opened |
| Qollab spaces | 10 owned, 500 members, 20 channels; 5 frames a second a socket |
| Qollab saves | 256 KB a save, 20 slots a game, 5 versions, 50 MB a person |
| Game rooms (Mythic Masters, Park Hide & Seek, Skate Tech Park, Git Recon, Splat Spray, Two Fronts, fm-daw, TerraViz) | new rooms per address capped at the door (`RoomMintGate` or `allowStart`), and every deployed room budgets each socket's frames (`Sockets`/`Seats` limits) |
| codeSplitter | the model: per-IP, per-person, per-token and site-wide rules in D1 behind the edge's `AUTH_LIMIT`, tunable on its rate limits page |

Under all of it, Cloudflare's own DDoS protection is always on, for workers.dev and the qntbr.com zone alike.

### Fixed in this round

Each with a test that fails without the fix.

- **A space's invite could be guessed** (medium). An invite is the only key a space needs, it lasts until a kick, and it was six
  letters from 21 (86 million codes) with nothing counting wrong guesses at `POST /q/space/join`. New and rotated invites are twelve
  letters (21^12, about 7 quadrillion), and one account, or one address, may try 20 different invites a minute; the same invite
  again is free (`space.test.ts`). Spaces made before this keep their six-letter invite until a kick rotates it, and the per-minute
  cap covers them.
- **No per-address gate on party knocks** (low, from #3725). Opening `/q/party/<code>` writes a seat row before the party answers,
  so a script trying codes wrote a row a try. The same 20 different codes a minute, per account and per address, now covers knocks.
  The same code again (a reconnect, or the player's own party) is free (`party.test.ts`).
- **No private way to reach a person** (owner's ask). Reports become public issues and need a sign-in, so someone locked out, or
  with something private, had nowhere to write. `theqntbr@gmail.com` (`CONTACT_EMAIL` in `@rustybuns/util/report`) is now on
  eqosys's sign-in page (Help), its privacy page, every game's Report form and `SECURITY.md` (`pages.test.tsx`).

### Known limits, kept on purpose

- The door gates (`RoomMintGate`, `allowStart`, the new tries gate) count in memory, so per isolate: a speed bump, as their
  comments say. The codes behind them are what make guessing hopeless, and a real flood meets Cloudflare's DDoS protection first.
- eqosys's sign-in limit is 20 a minute an address (Workers rate limiting counts per minute at most), looser than codeSplitter's
  10 in 10 minutes in D1. A ten-character password minimum keeps it fair; a D1 count like codeSplitter's is the step up if it
  ever matters.
- The games live on workers.dev, which no zone rule reaches, so their protection is what their code does (the table above).
  eqosys, qCRM, GeoBoxQ and artstewengine are on the qntbr.com zone, where one free rate limiting rule and a billing alert are the
  owner's to add: MANUAL RUN https://github.com/QuinnsCode/RustyBuns/issues/4691.

## Round 16, November 21: the last of #3725's list

A hand review of #3725's remaining code-only notes, source only. Nothing was deployed.

### Fixed in this round

Each with a test that fails without the fix, but the Better Auth defaults (below).

- **A refused party knock left a seat row** (low, eqosys). `/q/party/<code>` wrote `party_seats` before the party answered, so a wrong code or a door refusal (friends only, blocked, full) still filed a seat. The party now marks a socket its door let in (`SEATED` in `party.ts`), and only that writes the seat (`party.test.ts`).
- **A friend's note could link into a native app** (low, eqosys). `notify` checked the link with `onSite`, which takes a native app's URL scheme as well as its web origin, so a friend could send `com.quinnscode.parkhideseek:/…` on any path they chose. A note links to an `http(s)` page on the app's own origin only (`hub.test.ts`).
- **Write tokens reached a fresh start and a preview deploy** (low, codeSplitter). `adminRoute` now counts `fresh` (moving the repo to new git, or deleting the git it left) and `preview` (main's code run with the owner's keys, on the owner's bill) as managing the repo (`tokens.test.ts`). The owner-only routes an MCP tool calls (`take_upstream`, `delete_tag`, `start_try`, `deploy`) stay open to a write token on purpose: OAuth grants are never admin, and each tool is `risky`, so the person is asked.
- **Better Auth's account defaults set explicitly** (hardening, eqosys). `user.changeEmail` and `user.deleteUser` are off and `accountLinking.requireLocalEmailVerified` is on, as Better Auth 1.7 defaults them, so an upgrade can't change them: an email changed or an account deleted there would skip eqosys's own checks and `deleteAccount`'s sweep. The test pins it, and passes on the old code too (`erase.test.ts`).

Round 13 fixed the report notes, round 15 the knock gate, and the iOS kit's socket token is in a subprotocol now (#3726, closed).

### Still open

- In #5590, done in round 17 below.

## Round 17, November 26: what round 16 left (#5590)

Source only, overnight while the owner was away. Nothing was deployed.

### Fixed in this round

- **The audit log names which token** (low, codeSplitter). A row said a request signed in with a token or OAuth (`via`) but not which one. It has a `token` column now (the `api_tokens` id; an OAuth grant's tokens are rows there too), set where the request is identified (`viaToken` in `audit.ts`), and an `edit.ts` sub-request carries the outer request's. The log, the export and the API's `AuditEntry` show it (`audit.test.ts`, `edit.test.ts`).

### Kept on purpose (no work, so the next round doesn't reopen them)

- **Anonymous Artifacts read tokens for public repos aren't named in the log.** There is no person and no token row to name, and a read of a public repo changes nothing the log is for (who can get in).
- **`/api/account/delete` on any app's ten-minute token** (eqosys). Kept as the design: the in-app flow confirms first, the token is short-lived and the app's own, and a re-auth or one-use ticket would change the iOS kit (`Eqosys.swift`) too, which needs Bob. Decided overnight in the owner's place (#6060); hardening is one issue away if the owner wants it.

### Still open

- The code-mode call cap on the edge (`limits.subRequests`) waits on step 5 of MANUAL RUN QuinnsCode/rustybuns-manual#76. If the edge doesn't count a binding's RPC call as a subrequest, count per run in a Durable Object. MANUAL RUN QuinnsCode/rustybuns-manual#116 stays open.

## Round 18a, November 26: Rusty Buns core

The security-audit skill's quick profile on `packages/`, the scripts CI and push run, `.github/workflows/`, `.claude/hooks/guard.ts` and Agent Office, source first: five hunters, two verifiers and a coverage critic (eight agents, about 1.84M tokens), no deployed site touched. Run output: `~/security-audit-skill/RustyBuns/run-18a/` (a partial run: no coverage ledger or schema-checked findings). Rounds 18b and 18c took eqosys and Qollab.

### Fixed in this round

Each with a test that fails without the fix.

**The desktop's code-mode wall** (`worker-loader.ts`; desktop and box hosts, not Cloudflare):

- **Critical.** The wall's own check transpiled the program with Bun's import macros on, so checking a program could run code in the host. Macros are off now (`macro: false`), imports are scanned before anything is transpiled, and an isolated Worker runs the checked output.
- **High.** The name filter let spreads and `ShadowRealm` through, and a CommonJS module reached `require`. All three are refused, and every isolated module loads as an ES module.

**The guard hook** (high to low): gh's `{owner}/{repo}` placeholders, variables and `$(...)` in a path; a header before the `gh api` path; the `Monitor` tool, which it didn't see; continued lines and quoted pipes; `then`, `do`, `timeout`, `sh -c`; a tag pushed by name; approving a deployment; `--delete-branch`, `branch -df`, deleting a ref; repointing a remote or the shared `.git/config` from the shell; `cd` into a secret folder; a file named inside a flag; `.ENV`. It now reads each command twice (the rough split, and by whole words) and refuses on either.

**The CLI:**

- A converted Pages app skipped a `_middleware` under a `[param]` folder, one exporting only method handlers, and a re-exported one, so its auth never ran (high).
- `--sandbox` left the shared deploy state in `.git` and wrangler's macOS login readable; a host got the deploy's `RB_` secrets.
- `destroy --fresh` skipped the ADOPT question for a stage whose state holds adopted resources.
- `plan` ran `bun check` from the shared temp folder, where anyone's `check` script would run.

**The desktop host:** codeSplitter's consent page no longer opens without the launch cookie (anyone reaching the port could mint a write token; high); open routes drop a caller's `x-rb-*`; a public prefix can't be climbed out of with `%2F`; the cms and screens editors answer on localhost only.

**CI and scripts:** `rings.ts rollback` takes a build only from our build workflows (any run, a fork's too, could upload one by that name); ring-red reads only its own markers and PRs; deps-doctor edits only this repo's PR; `climbs` and `phil` read only the team's issues and comments; a test's name can't forge a `ci-blocker` record.

**Agent Office:**

- Sending any worker home could delete a multi-repository worker's live folder, uncommitted work included (high, no attacker needed).
- The spread watch counted fork runs and put their test names, control characters and all, into prompts (high).
- The added `/__rb/` routes took writes from another local port's page; an agent in the box could allow its own outbound card; the merge train merged heads a fork pushed after the click, and merged for a signed-in person as the office; `/__rb/outbound` read any size of body before sign-in.

### Still open

- #6243: the desktop's local Postgres has a fixed password on loopback (low).
- #6244: what wasn't confirmed or audited (the guard failing open, other file-reading tools, the Keychain under `--sandbox`, and the coverage critic's eight units).
- QuinnsCode/rustybuns-manual#158: the office update and the releases that put these fixes in use.

### Known limits, kept on purpose

- The code-mode wall is still a name filter over source; a subprocess under an OS sandbox would be a real wall (#6244).
- The guard is a speed bump: a script an agent writes can still do what it refuses. Its rough split still trips on some harmless text.
- The merge train takes no fork PR at all now: read it and merge it by hand. A same-repository push after the click is still adopted.
- The box's card is told apart by where the answer comes from, so it rests on the box holding no capability to take another address.

## Round 18b, November 26: eqosys

The `security-audit` skill's quick profile on `apps/eqosys`: sign-in and Better Auth, app tokens and their cuts, members, spaces,
invites, the hub, notes, the Library, account delete, rate limits and CSP, at 468acd8c4. Qollab's party and voice rooms are the next
round's. Four hunters read the source and one critic looked for what they missed (5 agents, about 1.14 million tokens). There were no
separate verifier agents: each fix was checked by hand and by a test. Overnight while the owner was away; nothing was deployed. The
run's notes are outside the repo, in `~/security-audit-skill/RustyBuns/run-18b/`.

### Fixed in this round

Company sign-in and studios:

- **A domain proof could land on another domain** (high). `proveDomain` wrote `proved_at` whatever the domain was by then, so changing it while the DNS check waited marked somebody else's domain proved, and company sign-in then linked accounts on it. The write names the domain it read (`sso.test.ts`).
- **An unproved studio made "verified" accounts at any company's addresses** (high). Company sign-in now starts only once the domain is proved (`sso.test.ts`).
- **A first company link kept what someone else had set up** (high). An account whose email was never proved kept its password, sessions and refresh tokens when the company's sign-in was linked to it. They go now, unless that browser is signed in to the account already (`sso.test.ts`).
- **A link outlived a domain change** (medium). A company link signs in only an email on the domain the studio holds now (`sso.test.ts`).
- **Company-only and a lapsed seat left apps signed in** (medium). Both end refresh tokens and signed tokens, not only sessions (`sso.test.ts`).
- **A studio admin could demote an owner, then remove them** (medium). An owner's role is an owner's to change, and the last owner keeps it (`studios.test.ts`).

The Library:

- **A studio's game could be named for a token audience** (high): `qlave-admin`, `erase`, `eqosys`. Those, and our games not yet in `APPS`, can't be taken (`library.test.ts`).
- **A listed erase URL got every deleting person's email and could stop deletions** (high). A studio's game is asked only for people who opened it, after our apps, and its answer doesn't block (`library.test.ts`).
- **A studio's game held a person's whole account** (medium). Its token no longer reads or makes studios (other people's emails), downloads the data, deletes the account, sees the friend link or decides who is a friend (`library.test.ts`, `hub.test.ts`).
- **A listing was approved by id, not by what was read** (medium). Listing takes the queue's `at` (`library.test.ts`), and a save lands only on the row it read, so it can't undo a pull (no test).
- **`GH-12` still linked an issue from a report** (low) (`report.test.ts`).

Spaces, the hub and the board:

- **A file's name replaced the sender's** (medium), so a member could post as someone else (`space.test.ts`).
- **Files sent together passed the per-minute and 1 GB caps** (medium). Both are taken before the upload (`space.test.ts`), and a channel, mute or seat that changed during it now refuses the file (no test).
- **Ways back into a space** (medium). Leaving the studio now retires the invite and drops private-channel grants (so does a kick); whoever made a studio's space can be kicked once they are only a guest; a company sign-in seat keeps no guest row behind it (`studio-space.test.ts`).
- **A channel called `constructor` locked everyone out of its space** (medium) (`space.test.ts`).
- **What someone wrote in a space they had left survived their deletion and was missing from their download** (medium). `space_past` (a migration) remembers those spaces. Spaces left before it are not known (`space.test.ts`).
- **A long display name broke friends' hubs and a board's whole feed** (medium). Names are cut at 100, and clipped where read (`board.test.ts`).
- **A tab still open could write behind an account deletion** (low). Sessions and tokens end before the sweep, and the hub is erased again after it (`hub.test.ts`).
- **A note's link was kept as typed, not as checked** (low): one form of it opened a page on eqosys itself (`hub.test.ts`).
- **A muted member could still set a status line** (low) (`space.test.ts`).
- **Posts sent together passed the hourly cap** (low) (`board.test.ts`).
- **A web client's refresh token outlived a sign-out on eqosys** (low). One whose code went to an https address is a page's (`openid.test.ts`).

### Still open

- A studio seats any email with no consent: #6232.
- A native-scheme sign-in goes on with no Continue page: #6233.
- A studio's game has full space powers with the player's token (owner's call): #6234. Since fixed: it opens only its own studio's
  space (`studio-space.test.ts`); letting a player hand it more is a choice to build later.
- A refresh racing sign-out or deletion: #6235. Since fixed: the next refresh token is written in the transaction that spends the
  old one, and the tokens it comes with are signed as of the spend (`token-life.test.ts`).
- No limit on `eq_execute` runs: #6236. Unbounded visit rows: #6237.
- A deleted account's name in space audit logs and its rows in other hubs: #6238.
- Sockets already open after company-only, a lapse or a pull: #6239.
- Outside the scope, needs validation: Cron Swanson matches its owner by email: #6240.
- The save quota race went to round 18c.

### Known limits

- `/api/account/delete` and the data download stay open to our own apps' tokens (round 17's call); only studios' games lost them.
- An admin of a studio's space can still read its members' emails through our own apps' tokens (`eq_studios`).
- DPoP proofs are not remembered, so one can be replayed within its short life. A studio's game can be renamed without a new review (on purpose).
- Company sign-in set up before this round and never proved stops signing people in until it is proved.

## Round 18c, November 26: Qollab

The vendored skill's quick profile, source only, over `apps/qollab`, eqosys's multiplayer layer (hubs, parties, spaces,
saves, voice), the panels games mount, and the game worlds on `util/room` and `util/limits`. Commit 468acd8c4. Five
hunters and two verifiers (about 1.4M tokens); no final coverage critic, so partial coverage, and the verifiers took the
candidates in two batches rather than one each. Qollab Events (#6077) had not merged and was not read. The run's brief and
candidates are outside the repo (`~/security-audit-skill/RustyBuns/run-18c/`). Round 18b (eqosys) ran beside this one and
took the files both rounds reached: `listings.ts`, `qollab/space.ts`, `qollab/hub.ts`, `members.ts`. What the hunt found
there (a listing taking a service token's audience, a file upload renaming its sender, parallel uploads past the quota,
ways back into a space after removal, a channel named `constructor`, deletion missing spaces the person had left) is
that round's to report.

### Fixed in this round

Each with a test.

- **A blocked person let in hidden still reached the host** (medium, parties). The block filtered lists and chat only: they
  shared the voice room, could mute or report the host, and could stall the start. Blocked means no voice ticket and a
  voice `kick`; mute and report from them go nowhere; the start does not wait for them (`party-audit.test.ts`).
- **Narrowing who may talk did not end voice** (low, parties). Chat turned "host" or off left everyone talking. The room
  ends and whoever still may asks again (`party-audit.test.ts`).
- **A muted member could unmute themself** under "anyone mutes" (low), and the mute list took any made-up id.
- **A party past its lifetime kept working for open sockets** (low). Expiry was checked at the door only. A message after
  it closes everyone, and a reused code closes any socket left on it (`party-audit.test.ts`).
- **Saves sent at once passed the slot and byte caps** (low). The statement that writes now checks them (`saves.test.ts`).
- **Copying someone's display name took their buttons away** (low). The party and space panels found "you" by name, so a
  namesake of the host or owner had no mute or kick, and could be taken for you. They use the account id from the page's
  own token (`spaces-panel.test.ts`).
- **A guest list took an id like `toString`** (low, `util/guests`), and the stored list then failed its own guard, losing the
  block list (`guests.test.ts`).
- **One Load In crew member could blank the room for the rest** (low). Made-up cable and switch keys pushed the view past
  what pages read. No new key past the view's caps (`crew.test.ts`).
- **FM DAW: new chat keys piled up raised hands** past what pages read (low). A new key lowers the old one's hand
  (`guests.test.ts`).
- **Park Hide & Seek's vote and report limits did not count repeats** (low). The gate lets a key it has seen through free,
  and the key was the park or the reported player (`requests.test.ts`).
- **Git Recon parsed anyone's 1 MB frames** (low). Only whoever may pick the battle gets a big frame read (`edge.test.ts`).
- **Hippo Tycoon wrote storage on every repeated `hello`** (low). It writes when the room's saved state changes
  (`room.test.ts`).

### Still open

- #6227: any app's token, a studio's listed game included, opens all of a person's spaces. The owner's call. Since fixed (#6349):
  a listed game opens only its own studio's space (`studio-space.test.ts`), and LIBRARY.md and the privacy page say what it can do
  there.
- #6228: a modified client that closes its party socket stays in the party's voice room, off the member list.
- #6229: leads no verifier settled (Qlave relaying a peer's `server-mute`, and smaller ones).
- #6292 (from #6229), fixed after the round: a Mythic Masters region took a `seen` catch-up for patches, flocks and busy
  dens anywhere on the map. It now keeps only what is near the teller, as for `life` (`online.test.ts`).

### Known limits

- `RoomMintGate` counts per Worker isolate: a speed bump, not a quota.
- A Git Recon room online with no owner yet reads a big frame from anyone in it, since anyone may still pick.
- A voice ticket lasts a minute, so an order to end a room relies on Qlave refusing tickets for it; Qlave is its own repo
  and was not read.

## Round 19, December 3: TerraViz demo tour address (#6291)

One lead from round 18c (#6229, moved to #6291), checked by hand: `apps/terraviz-demo/sphere/client.ts` and
`sphere/room.ts`, what tour a room's lead can make the followers' globes play.

### Fixed in this round

- **A lead could make every follower play and fetch any URL as a tour** (medium, TerraViz demo). The room took any 512
  characters as the tour's `url` and passed it on; each follower's page handed it to TerraViz's `playTour`, and the
  slide reader fetched it. A lead (anyone, in a room nobody teaches) could put another site's script on every globe:
  its captions, fly-tos and dataset loads, and a request from each follower's browser to that site. A `?tour=` link did
  the same to whoever opened it. Now one check, `tourPath` in `client.ts`, takes only a path on the page's own site
  ("/assets/tour.json", or a full URL on the same origin, given back as its path): not another site, `//host`, a
  backslash, or another scheme. The room's `Tour` guard runs it on what a lead sends and on the tour it saved; every page
  runs the same function (the Worker serves its source) on what the room sends and on a link's `?tour=`. TerraViz's
  two catalog tours live on its CDN, so a lead sends those as null; followers get them through the lead's dataset id,
  which TerraViz resolves from its own catalog (`sphere.test.ts`).

### Known limits

- The lead's dataset id is passed to TerraViz's `loadDataset`, which looks it up in TerraViz's catalog; TerraViz was
  read for that path only.

## Round 20, December 3: what round 18a left unchecked (#6244)

The first nine items on #6244's list, in its order, each checked by a repro on this Mac or by reading the code it
rests on. Nothing deployed was touched, no secret was read, and nothing ran from an untrusted repo.

### Fixed in this round

Each with a test of the wrong case (`.claude/hooks/gate.test.ts`, `guard.test.ts`, `scripts/codemode-mcp.test.ts`,
`apps/agent-office/test/orphans.test.ts`).

- **The guard hook failed open** (high, agent tooling). Claude Code blocks a tool call only when the hook exits 2. When
  `guard.ts` threw (input it couldn't parse) or couldn't load (a module it imports broken mid-merge, a missing export),
  Bun exited 1. Claude Code reads that as a non-blocking error, so the call went ahead with no check. Code mode's `sh()`
  also refused only on exit 2. Proof: bad input on stdin and a stand-in hook whose import is missing both exit 1. Now
  `.claude/hooks/gate.ts` is the hook. It imports nothing from the repo and runs `guard.ts` in its own process. Any
  answer other than 0 or 2 is a refusal: a throw, a load failure, or 20 s with no answer (the hook gets 30 s, so the
  gate refuses before Claude Code's own timeout). While the guard is broken, Edit and Write inside the working folder
  still go through (not into `.git` or the office's data), so an agent can mend the file that broke it. The gate adds
  about 10 ms to each call.
- **Code mode's `sh()` skipped the office's "ask a person" hold on GitHub writes** (high, agent tooling). A worker's Bash
  gets a second PreToolUse hook (`askfirst/hook.ts`, put there by `floorguard.ts`). That hook sends any `gh` or `git`
  command to the office, and a push, a PR, an issue or a comment waits there for a person. `sh()` ran only the guard. So
  a program in code mode could push or write to GitHub with nobody asked. Proof, with no write made: the code-mode server
  has the worker's `AGENT_OFFICE_*` variables, `sh()` called no other hook, and this round's own Bash issue-create was
  held by that hook. Now `sh()` runs the same hook script with the same input, and anything but a yes turns the command
  away. A test with a stand-in office holds `gh issue create` and lets `echo` through. `sh()` also goes through the
  gate now, and it reads the Bash `ask` and `deny` rules from the managed, user, project and local settings files,
  matched as Claude Code matches them (exact, `prefix:*`, `*`). A command one of them covers, whole or as one simple
  command in a chain, is sent back to the Bash tool, which can ask. No settings file has `ask` rules today. The guard
  already refuses all 18 Bash `deny` rules in `.claude/settings.json` on its own (each one checked). A program can't
  pass its own rule list.
- **Tools that send a local file off the machine weren't guarded** (medium, agent tooling). The browser extension's
  file upload and the artifact server's file publish and asset upload take local paths and send the file out. Neither
  was in the hook's matcher, so the guard's secret paths (`.env`, `.dev.vars`, `.alchemy/state`, the logins under
  HOME, the office's data) didn't apply. Their own checks weren't tested here: that would mean sending a secret out to
  see. The upload tool says it takes only files shared with the session, and the publish tool says a client "may
  refuse" a secrets file. Now the matcher names them under any server prefix, and the guard refuses a call whose
  `paths` or `files[].path` names a secret path.
- **`office:orphans` could take a fork's PR for a worktree's** (low, report only). It looked up a worktree's PR by
  branch name, and a fork can open a PR from a branch of the same name. A fork PR the owner had merged would make
  unlanded work in that worktree read as landed, so it dropped off the list. Fork PRs are left out now
  (`prState`).

### Checked, and it holds

- **`deploy --fresh`, or `adopt: true` removed, on an adopted stage** doesn't delete the real D1 or R2. Read in
  `@alchemy.run/cloudflare` 2.0.0-beta.87, the version every app pins: the D1, R2, queue, Vectorize index, Hyperdrive and
  Worker diffs all keep the deployed name when the stack drops its `name` (`news.name ?? oldName`). They replace only on
  an explicit different name, and `statefulDeletes` already counts that as a delete ("renamed to"). A stage with no
  state here makes new resources and deletes none. This rests on Alchemy's diffs: recheck it when the pin moves.
- **`gh run view --log-failed` keeps no ESC bytes** (gh 2.102.0). The raw job log from the API does carry escape
  sequences (`gh api` won't print it without `--allow-escape-sequences`). `run view --log-failed` gave none across the
  15 latest failed runs. The spread watch and `scripts/pr.ts` strip them anyway.
- **The merge train taking a same-repository push made after Merge when ready.** This matches GitHub's own auto-merge,
  which a push cancels only when the pusher has no write access. Anyone who can push to a branch here can also merge it,
  so the train adds no new reach. Fork PRs stay out of the train (round 18a).

### Not done in this round

- **The Keychain under `--sandbox`** (#6244). The guard refuses agents the `security` command, rightly, so the check is
  a manual run for the owner. It prints only counts and exit codes, never a secret. The question is whether a host under
  the Seatbelt profile still reaches the login keychain through `securityd`, though `~/Library/Keychains` is denied.
- **The desktop Worker Loader's wall** is still a name filter. Running it in a subprocess under a real OS sandbox is a
  build, not a check, so it stays on #6244.
- Items 10 to 18 on #6244 (the CLI's prebuilt tarballs and the coverage critic's eight units) weren't started.

### Known limits

- The gate can't stop Bun itself failing to start, and it can't stop a harness that ignores exit 2. On other
  harnesses, follow AGENTS.md.
- `sh()` matches permission rules by text, as Claude Code does. A command written so that no rule's text matches it
  gets past both the same way.

## Round 21, December 3: the server code since round 18

One pass by hand, no helper agents, source only, at 1795f870b (#7074 is round 20, the guard hook). It read the server
code merged since round 18: Qollab Events (`util/events`, `qollab/events.ts`, `qollab/rsvp.ts`, `event-pages.ts`),
codeSplitter's Terminal tab (`terminal.ts`, `unkernel.ts`) and SSH gate (`ssh-gate.ts`, `ssh-remote.ts`,
`ssh/git-serve.sh`), Agent World's edge worker and Galaxy, an event's room in Qollab Studio (`world.ts` eventDoor and the
Lobby's event slot), `util/mail`, qCRM's eqosys sign-in (`eqosysSignIn`) and the CLI's dev connect bridge. Nothing was deployed.

### Fixed in this round

- **A studio's game held the player's events** (medium, eqosys). `/q/events` took any app's token, a studio's listed game
  included: that game could list the player's events with their whole guest lists and invite codes (a crew code puts
  someone on the door), make events, change them and delete them. Round 18b took the same powers over studios, the data
  download and deletion away from a studio's game; Events came after it. A studio's game's token now gets a 403 there
  (`studioGame`). The event's door (`/q/events/<id>/door`) still answers it, since it says only whether the caller is in
  (`library.test.ts`).

### Read and kept

- The Terminal tab reads the repo through the page's own API, so it sees only what the person may read; the unkernel
  route serves a fixed list of files under a version.
- The SSH gate: a forced command, owner/repo paths checked, the lookup behind a bearer, one-connection tokens that stay
  out of argv. All of it runs in one shared container, so a way out of the forced command would reach every connection's
  scratch token; none was found.
- Events: the RSVP cap is counted in the write, guest-list changes compare-and-swap, a plain guest sees only their own
  line, and only the owner downloads the CSV (cells are escaped against formulas).
- An event's room takes whatever event id its maker's page names, someone else's included. The Lobby keys the four-hour
  slot by maker and event, so that can't hold up the real host's room, and a guest's role comes from their own token.
- An event's room has no tier, so an account can make its own event to skip its tier's seat and hour marks (one event at
  a time, four hours each). The tiers are marks, not limits, and the Lobby's `MAX_ROOMS` is the hard stop. That's a
  product call, not a hole.
- The CLI's `/__rb/connect` takes a WebSocket from any page, but only under `rustybuns dev`, and what it reaches (the dev
  SSH gate) still asks for a key.

### Not read

fm-daw's PA, control and pedal rooms, Fleet Commander, Agent World's relay and files, and the Agent Office changes: #7081.

## Round 22, December 3: the rooms round 21 left

One pass by hand, no helper agents, source only, at 7808879a7 (#7081). It read what round 21 left: fm-daw's PA,
control and pedal rooms and `room/room.ts` since 468acd8c4, Fleet Commander, Agent World's relay, files and saved world
(with the edge worker's routing to them, the view link and the keyed door), and Agent Office since November 26 (the
conductor, the issue copy, steer's line on Ester's card, the CPU chip, the reaper). Nothing was deployed or probed.

### Fixed in this round

Nothing: no hole was found.

### Read and kept

- fm-daw: `pa-room.ts`, `control-room.ts` and `pedal-room.ts` are drawing and Web Audio from the studio's def. A def from
  someone else comes in through the builder's guards (`STACKS`, `ROWS`, at most `MAX_STACKS`), so a stack's own boxes
  are catalog ids before `gear()` reads them. `room.ts`'s new plug rule (`wrongPlug`) reads sockets from our own gear
  list, never from a peer's patch.
- Fleet Commander has no server: a desktop SPA with no bindings. Its only online piece is the shared eqosys client,
  with `SIGN_IN_FROM` empty, and nothing calls its party socket yet. Text from the sim goes into the page through `esc`.
- Agent World, the room's link is its key (as settled): every door under `/api/r/<room>` takes `ROOM`
  (`[a-z0-9]{10,32}`), so one room's R2 prefix can't reach another's. A model is read only by `MODEL_NAME`, must start
  with `glTF`, and is served as `model/gltf-binary` with `nosniff`; the picture must be a JPEG and is served as one. The
  world's own code runs in a `sandbox="allow-scripts"` frame (an opaque origin) everywhere it's shown.
- Agent World's view link reaches only `/world`, `/picture` and `/files/<name>` with GET or HEAD; its one write, the
  picture, is taken only when one is due. The room's name never comes back, and no outside path reaches a `view:` object
  (a room's name has no colon) or the `/held` and `/key-room` calls.
- Agent World's keyed door always goes to the room's `/mcp`, with the site's links and `world_connect` refused, so no
  reply names the room. `tools/list` shows the slim tools but `tools/call` takes any tool; that's the key holder's own
  room, so it's no hole.
- Agent World's `/world`, `/made`, `/share` and the page socket check Origin. A script can send any Origin, but it then
  needs the link anyway. Marking a world made with curl skips the lock (`lock.ts`), which is a product gate, not a
  security one: the world still runs only in the sandbox.
- Agent World's body caps read `content-length` and then read the whole body: a chunked upload is bounded by
  Cloudflare's own request limit, then cut to `FILE_BYTES`. Only the link holder can send one, to their own room.
- Agent Office's conductor: on the shared password only a loopback socket with no proxy headers (`fromHere`) may
  elect one. A plain TCP forward (`ssh -L`, socat) adds no headers and so counts as here. Whoever sets that up already
  has the office's computer.
- Agent Office's issue copy is read through its guard and only ever shown, never run. Steer's line runs
  `bun scripts/steer.ts --advise <prompt>` as an argv array (no shell), and the prompt is the hire's own words.
  `/__rb/cpu` is a GET that tells only the Mac's CPU load.

### Still open

Nothing new from this round.

## Round 23, December 9: the rest of #6244

What round 20 left on #6244: the Worker Loader's wall, the CLI's prebuilt tarballs, and the coverage critic's eight
units, read by four helper agents (source only, nothing networked, no secret read) and each finding checked against
the code before it was fixed. Nothing deployed was touched.

### Fixed in this round

Each with a test of the wrong case, except where it says not.

- **Ester's board check could run a fork's PR on the office Mac** (medium, agent tooling). `mervin-board.ts`,
  `mervin-merge.ts` and `mervin-live.ts` listed every open PR, forks included. The live board fetched each PR's head
  (`pull/N/head`) into the shared `.git`, and `mervin-board --check` then ran that head's `bun install`, typecheck and
  tests with only HOME and the environment swapped: the owner's files, Keychain session and network were all there.
  Now all three keep a PR from this repository's own branches only (`ownPrs`, `isCrossRepository`), unless it's named
  on the command line; a list without the field counts as a fork's (`mervin-board.test.ts`).
- **The test swarm ran any commit a token holder named** (medium). `/enqueue` took any 40-hex SHA and a runner did
  `git fetch origin <sha>`, which GitHub answers for a fork PR's head too, then ran its install and tests with the Mac
  user's HOME. A runner now fetches only `refs/heads/<branch>` and refuses a SHA that isn't on it; the branch is checked
  as a ref name at both ends (`Branch`; `runner.test.ts`).
- **The desktop Worker Loader's wall is an OS wall now** (round 18a's lasting fix). A `globalOutbound: null` call runs in
  a fresh `bun` behind Seatbelt (deny by default: the runtime, the system's libraries and the load's own folder are
  readable; nothing is written; no network, no other process, no Keychain lookup) or, on Linux, bwrap with every
  namespace unshared. The environment is empty. The name filter and the thread's lockdown still run inside it. The
  jail is tried once on a probe script; inside another Seatbelt sandbox (they don't nest), without bwrap, or with
  `RB_LOADER_JAIL=0`, calls run in a thread as before. A call costs about 17 ms more on an M-series Mac
  (`edge-twins.test.ts`: the jail can't read a file outside its folder or open a socket).
- **The CLI's addon tarballs had no integrity check** (medium, build). An npm tarball (sharp's other platforms) must
  now hash to bun.lock's integrity for that version, or else the registry's own record; a prebuild-install release
  (GitHub or a package's `binary.host`) is pinned on its first fetch in `rustybuns-addons.lock.json` beside the app
  (commit it, like a lockfile), and a changed release is refused before tar reads it (`addons.test.ts`).
- **The Agent Office shell built from unlocked crates while holding the signing keys** (medium, release). The shell's
  `Cargo.lock` was gitignored, so each release tag resolved every crate fresh, and every crate's `build.rs` ran in the
  step that holds the updater's minisign key and the Developer ID certificate. `Cargo.lock` is committed now and the
  build runs with `--locked`. Not tested here: the PR's own `agent-office-shell` run builds with it.
- **A box took forged inbound email from anyone** (medium, framework; no app sets `worker.email` today). A box has no
  host token, so `POST /__rb/email` handed the Worker's `email()` any envelope from anyone online; on the edge only
  Email Routing can. On a box it now needs `Authorization: Bearer $RB_EMAIL_SECRET` (16+ characters) and isn't there
  without it (`email.test.ts`).
- **A stored eqosys address outlived one script injection** (low). `<prefix>.eqosys` in localStorage, a local-dev
  setting, was honoured on any page: one script run on a game's site could point every later sign-in, and the
  refresh-token renewal, at its own server. It's taken now only when it points at this machine.
- **The office's codeSplitter route took `..` as a repo part** (low). `REPO` let `../x` and `x/..` through into an
  API path signed with the owner's token; a dot part is refused now.
- **A fork's PR could hold up hires** (low). The office's file-overlap check counted fork PRs, so a stranger's PR
  touching a busy file turned hires away and put its branch name in front of agents. Forks are left out
  (`overlap.ts`). Not tested.

### Read and kept

- Office-held credentials (`connect/`, `secrets.ts`, codeSplitter's hint): tokens go only to their fixed hosts, never
  into a reply, a log or argv; Keychain values go in as hex on stdin.
- Remote content (brawl, Ester, screens, queue, external, GitHub webhooks): text into pages as text, `gh` as argv,
  webhooks HMAC-checked, the forwarder on loopback.
- The builder (`remote-ci.ts`, `builder-setup.sh`, the board): ssh-key trust, every shell value quoted or a local SHA.
  The swarm's statuses can't satisfy the ruleset, which wants GitHub Actions' own checks.
- Client sign-in (`eqosys.ts`, `vault.ts`, `ios-kit`): PKCE S256 with state, DPoP-bound refresh tokens in IndexedDB,
  the access token in memory only, sign-out revokes; iOS keeps its token this-device-only and checks `aud`.
- Multiplayer panels: every act is decided on the server's own id and ranks; peer text goes in as text; lists capped.
- Command surfaces and code mode: the palette escapes; a program runs in its own isolated Worker with counted calls;
  the office's commands go over its signed-in socket with guarded input; triage needs its header or a hook token.
- Release: the Tauri updater trusts one minisign key and one endpoint; `update-manifest.ts` refuses an unsigned
  bundle; workflows pin actions by SHA, and `pull_request_target`/`workflow_run` run main's code only. The office's
  npm packages ship with a shrinkwrap. `bunx @tauri-apps/cli@2.9.0` is an exact npm version, which npm never lets be
  republished.
- CLI generators and the box: generated config goes through `JSON.stringify`; box secrets are read from the
  environment at deploy time, never written as literals; no keys in user-data.

### Leads, not findings

- A Qlave voice room makes a peer connection for any `from` id in an offer; whether the relay stamps `from` is
  outside this repo (with #6229, the relayed `server-mute`).
- A command marked `agent: false` is kept off WebMCP but `window.__commands.run` reaches it. Only script already on the
  page can call that, so it's no boundary, just a comment that says more than it should.
- A box's `/__rb/mem` and `/__rb/usage` stay open: binding names and memory figures, which the CLI reads.

### Still open

- The Keychain under `run desktop --sandbox` (round 20): a manual run for the owner, since the guard refuses agents
  the `security` command, rightly. The desktop's eqosys sign-in keeps its login in the Keychain, so closing
  `securityd` to every host would be the owner's call either way.

## Round 23a, December 16: fm-daw

The owner's S tier in rank order, fm-daw first. One pass by hand, no helper agents, source only, at b449d817c. It read
what round 22 left on the server side: the Worker's routes (`src/worker.ts`), the World Durable Object
(`packages/desktop/world.ts`, with the clock skew and held-edit stamps since round 22), the Lobby, Profile and Listen
objects, the kept stores behind `/parties`, `/stage-builds`, `/designs` and the layout paths, the sample route and
`/ice`, and fm-daw's tracked files for secrets. Nothing was deployed or probed.

### Fixed in this round

- **A room named like another sesh's take could overwrite or delete that take's bucket copy** (low). `/ws?room=` took
  any 64 characters, and the World builds its bucket keys from the room: `sesh/<room>.json` for its backup,
  `sesh/<room>/take/<id>.json` for a take. A room called `<sesh>/take/<id>` (a take id anyone in a public sesh sees in
  its groove) backed itself up over that take's copy and deleted it when it went idle, so the sesh lost the take's
  sound the next time its Durable Object was reset. The World now refuses a room name outside `[\w.-]{1,64}`, the
  names every page makes (`world.test.ts`).

### Read and kept

- The Worker strips every header the World trusts (`X-User-Name`, `X-Eqosys-Token`, `X-Addr`, `X-Sesh-Code`) before
  setting its own, and `X-User-Id`, `X-Tier`, `X-Room` are always set by it. A bounce goes to the World on fresh
  headers.
- The Lobby is reached only by `/rooms`, `/signup` (three a minute an address) and the owner's `/signups` and
  `/usage`, which compare the bearer by its SHA-256 and answer 404 without it.
- Private seshes: the code is kept hashed and salted with the room, five wrong tries a minute per address, and the
  bounce takes the same code unless the maker's key comes with it. A public sesh's bounce can be replaced by anyone
  with its link, as its groove can.
- A bounce is capped at 24 MiB on its length and again on what was read, must start `RIFF....WAVE`, and is served as
  `audio/wav`, which a browser plays and never sniffs into a page.
- Listen: the first DJ key to go live owns the link (hashed); listeners only listen; chunks are capped at 256 KiB and
  rate-limited; the set's name and cues go through `DjSays` and are cut to their caps.
- Profile and the kept stores read their body as text, refuse it past its cap, and keep only what their guard returns.
  Every account path needs an eqosys token and files under a hash of the uid; `/party/<owner>` shows only the live
  party, which its join link is meant to.
- `/samples/<library>/<file>` reads only names matching `[a-z0-9-]` and `[A-Za-z0-9-].wav`, 600 a minute an address.
  `/ice` is six a minute an address, and the TURN key never leaves the Worker.
- The clock skew and held-edit stamps (#8022, #8041, #8052): only the maker's socket sets the skew, its storage write
  happens only when it moves, and stamps and held edits are capped (`MAX_STAMPS`, `MAX_HELD`).
- No secret values in fm-daw's tracked files; `rustybuns.config.ts` names 1Password references only.

### Still open

Nothing new from this round. Not read: the native app (`native/`), the firmware and the client pages, which hold no
server boundary.

## Round 23b, December 16: agent-office

One pass by hand, no helper agents, source only, at b449d817c. Round 22 read Agent Office up to December 3 and round 23
took its fork PRs off Mervin's board and the hire overlap; this round read what came after (the checks watch,
`live/checks-done.ts`, `checks-board.ts` and `not-yours.ts`, from #7937 and #7262), the CI loop, and the routes before
the sign-in (`/__rb/checks/nudge`, `/__rb/outbound`). Nothing was deployed or probed, and no secret file was read.

### Fixed in this round

- **The checks watch treated a fork's PR as an office PR** (medium). Its GraphQL query listed every open PR and called
  one an office PR by its branch name: `office/*`, or any branch a seated worker was seen on. A stranger's fork PR on a
  branch named `office/anything` that went red got a fixer queued, told to `gh pr checkout` it and run its tests on the
  office Mac; one that went green reached the PR agent as "#N green, merge"; and a fork on the same branch name as a
  seated worker made that worker the "owner", so the test names its own CI printed went into the worker's prompt. The
  query now asks `isCrossRepository` and drops forks, and a reply without the field counts as a fork
  (`checks-done.test.ts`).
- **A fork's PR could keep the CI loop off an hourly issue** (low). Any open PR naming `#N` stopped the loop queueing
  issue N, so a stranger's PR body listing every `ci-hourly` issue kept them all unworked. Forks are left out
  (`ci-loop.test.ts`).

### Read and kept

- The checks watch only reads: GitHub's GraphQL and `gh run view --log-failed` through `execFile` argv, its reply
  through a guard with every string capped. It never merges, reruns or pushes. Its words to workers carry Ester's
  "not your person" mark, and own-repo branch names and test names are text in them.
- `not-yours.ts`: `gh pr view --json files` through a guard; a reply in the wrong shape, or 100 files (GraphQL's cap),
  never makes a test "not yours". The spread watch it reads already leaves forks out.
- `/__rb/outbound` (before the sign-in) needs the box's `OUTBOUND_TOKEN`, reads 4 KiB at most, and any host off the
  allowlist waits on a person's Allow; a card for it can't be answered from inside the box.
- `/__rb/checks` and `/__rb/checks/events` are behind the sign-in; the event stream is torn down when the page goes.
- No credential-shaped string in the app's tracked files.

### Still open

- **#8106. The checks watch's webhook door takes unsigned nudges** (low). It's before the sign-in by design, so
  through an `office:phone` tunnel anyone with the link can make the office run a GitHub GraphQL look every 5 s on the
  owner's login. It can't run code or tell anyone anything new. The fix is a secret shared with the relay, which
  doesn't exist in this repo yet.

## Round 23c, December 16: mythic-masters

One hand pass over Mythic Masters' server side (`src/edge/worker.ts`, `region.ts`, `duel.ts`), the wire guards both
ends share (`net/party.ts`, `net/duel.ts`), the page's sinks for friends' text, and its tracked files. Source only:
nothing deployed or probed, no secret read. Earlier rounds touched this app only for `seen` (#6292) and room caps.

### Fixed in this round

- **Knowing a party's code was enough to walk into its room** (medium-low). The Worker checked who you were, not
  whether you were in the party: anyone signed in who had the code (it's in every invite link, `?party=CODE`) could
  open `?world=1&room=CODE`, skipping the party's kick, block, size and "no late joiners" rules, see where everyone
  stands, take one of six seats, and never lie down so the party's night never ends. The page now keeps the start
  ticket eqosys's party hands it (`keepTicket`, this tab only) and sends it with its token; the Worker checks it
  (`startTicket`: this account, this room) and vouches it with `X-Party-Member`; the Region lets in only someone vouched
  for or already on its list, kept in storage so a reload after the ten-minute ticket still works. Anyone else is
  closed with 4403 and the page stops trying (`online.test.ts`: "knowing a party's code isn't being in it").

### Read and kept

- The door: websocket only, same origin, the room code's shape, eqosys token (or a guest only where `GUESTS` is set,
  which only the local scripts do), `RoomMintGate` per address, and every client `X-` header stripped before the
  Worker sets its own. Names are eqosys's, control characters out, 24 at most.
- Both rooms' wire: every event goes through one guard (`parseEvent`, `parseDelta`, `parseDuelIn`) with bounded
  strings, ranges and arrays; per-socket byte and rate budgets (`LIMITS`, `DUEL_LIMITS`). A den, a contract, a
  fight report, a lair's hurt and the wilds are each checked against the teller's pose and the world's seed.
- The duel room: codes are 8 letters from `crypto.getRandomValues`; a duel stays a duel; a co-op foe must be one the
  den can hold; inputs in order only for the round under way.
- The page: every friend's name and peer string into HTML goes through `esc`; the one `insertAdjacentHTML` is static.
- Tracked files: no keys or tokens.

### Leads, not findings

- A `fought` report isn't checked against `loose` or the den's distance, only against the den the room believed and
  the fight's time (`plausible`). It is the teller's own fight, so it bounds nothing anyone else holds.

### Fixed later

- #8108: someone kicked or blocked after the start was already on the room's list and kept walking in; eqosys's kick
  doesn't reach the game. Fixed: the room keeps no list. Every join needs a live start ticket, and when one runs out the
  page knocks on the party again for a fresh one (`net/lobby.ts` `freshTicket`), so eqosys's door decides. A blocked
  member is out once their last ticket runs out (ten minutes at most). A kicked one may rejoin the party (that is what a
  kick means there), and so the room too. Two Fronts doesn't have this hole: a party war's two seats each belong to one
  account and hold that side of the war, and nobody new takes a seat without a ticket.

## Round 23d, December 16: load-in

One pass by hand, no helper agents, source only, at b449d817c. Load In's server is small: the Worker
(`src/edge/worker.ts`: static assets, and `/ws` to a crew room), one World Durable Object per room (`src/edge/world.ts`),
and the room's rules (`src/crew/room.ts`), which the page shares (`crew/online.ts`, `crew/sync.ts`). No HTTP API, no
uploads, no storage, no secrets; the desktop build is a plain SPA (`world: false`). Round 18c's crew fix (view caps) was
the last look. Nothing was deployed or probed.

### Fixed in this round

- **One address could open crew rooms without limit by making up levels** (low). The Durable Object is named
  `<level>:<code>`, but the Worker took any `[a-z0-9-]{1,32}` level and the new-room limit counts codes only, so one
  code across made-up levels minted a fresh room each time. The Worker now opens a room only on one of the game's own
  levels (`LEVEL_NAMES` in `crew/room.ts`; the page's level table is typed on that list, so a new level can't be left
  out) (`crew.test.ts`).

### Read and kept

- The door is the shared `seatDoor`: websocket only, same-origin (or none), a room code `[A-Z0-9]{4,12}`, an eqosys
  token checked against eqosys's keys or a guest uid, the client's `X-*` headers stripped, the new-room limit per
  `CF-Connecting-IP`. The room keys seats and views on `publicId`, a salted hash, so no view gives away a uid.
- Every frame is at most 1 KB and rate-limited (`Seats`, 40 a second, burst 80), and read through `readSent`'s guards:
  positions, keys of 64 characters, amp channels through `readChannels` (capped at `MAX_CHANNELS`), deck sesh names
  `[a-z0-9-]`. The room's lists stop at what pages read (`KEPT`, round 18c); hands are one piece a player.
- The room referees hands, cable ends and the DJ seat on the server's own id: nobody takes an end out of a friend's
  hand, two ends can't share a jack, and only the seated DJ's deck messages count. Switches and the amps' rack are
  "last hand wins" by design.
- Names (24 characters at the door) and refusal text reach the page through `esc` or `textContent`.
- `?fm=<origin>` points a DJ deck's bounce fetch at another FM DAW: a plain GET with no credentials, decoded as audio,
  and only from a link the player opened. The same link could just send them to that site.
- Saved tour, look, dial and stacker designs come back from localStorage through their own guards.

### Still open

Nothing new from this round. Not security: when a crew member leaves, a cable end in their hand drops at the room's
origin, not at their feet (`Crew.leave` reads the player after deleting them); filed as a plain bug.

## Round 23e, December 16: codesplitter

One pass by hand, no helper agents, source only, at b449d817c. It read codeSplitter's server code merged since round 21
(December 3): the ssh door's push path (`ssh-remote.ts` remote, pushed and refusals; `ssh/git-serve.sh` and its
pre-receive hook; `mirror.ts` landPushes, notePusher, branchPushRefusals), the desktop's push-opens-a-branch and
asked-at-the-door changes (#7080, #7154), the folder mirror's workspace install on deploy (#7648), and the file and game
rooms' move to `Sockets` (#7786, #7778). Nothing was deployed or probed.

### Fixed in this round

- **Anyone who could push to main could delete it** (medium). The crew may push main over ssh (#7096), and the door's
  refusals let any update to main through to `branchPushRefusals`, which skipped main; the scratch repo's
  `receive.denyNonFastForwards` stops a rewind but not a delete. So a collaborator's push deleting main removed it from
  the repo's git for every clone, while the app's files went on tracking it. The desktop's http door had the same gap.
  Deleting the default branch is now refused at both doors, for the owner too (`branchPushRefusals`,
  `ssh-pushed.test.ts`).

### Read and kept

- The ssh lookup, pushed notice and refusals all sit behind the gate's bearer (compared as digests, a 404 without it);
  user and repo are checked against fixed patterns before they reach a query or the hook's URL.
- The write token stays in the scratch repo's config, never argv or the reply to the client; the forced command allows
  only upload-pack and receive-pack on an `owner/repo` path. Ref names reach the hook's unquoted push list, but git
  refuses spaces and glob characters in ref names.
- The crew push main alone, and not while it's protected; protection is asked again in the hook, not only at the
  lookup. `notePusher` records a tip only once the refusals let the push in, so a pusher can't pin someone else's name
  on a tip.
- The folder mirror's deploy reads the folder's place from a commit subject through `folderPath` (no `.`, `..` or
  `.git` part) and lays it out with `git archive` and `tar` inside the run's own directory.
- The file and game rooms on `Sockets`: who a socket is and whether it may write still come only from the Worker's
  upgrade headers, and edits still need `write`.

### Still open

Nothing new from this round.

## Round 23f, December 16: eqosys

One pass by hand, no helper agents, source only, at b449d817c. It read the eqosys server code merged since round 18b
(468acd8c4) that round 21 didn't (round 21 took Events): the way back to a game's page (`back.ts`), the Full Circle drafts
(the Studio tab's New game, `eq_listing_ship`, `ship` and `keepDeploy`), host asks (`host-asks.ts`), the Browser Run review
checks (`browse.ts`, `checks.ts`), studio invites (`addMember`, `invitesOf`, `answerInvite`, `studioJoin`), the two-signature
tokens (`algsOf`, `verify`), the visit beacon's caps, and what the data download now carries. Nothing was deployed or probed.

### Fixed in this round

Nothing: the one finding is the owner's call (below).

### Read and kept

- The way back (`back.ts`): the cookie holds only a path on eqosys (`ownPath`: one leading slash, no `//`, `/\`, scheme or
  `..`), checked when written and again when read; only a public game's page sets it, and a draft, one in review or no such
  game all answer the same `/login`.
- `/do/*` forms (New game, host asks, invites) are POSTs behind `crossSite`. New game saves through `save`, so only a
  studio's owner or admin keeps a draft, `RESERVED` and `APPS` names stay out, and the save lands only on the row it read.
- `eq_listing_ship` takes only codeSplitter's token, only for a studio its maker owns or runs as admin, an https origin
  only (`ListingShip`), and fills in an origin only while the listing has none; a pulled game is refused.
- A draft's origin gets CORS, but `cors` never allows credentials, so a page there can't read a signed-in person's data.
- Host asks: one per person a game, only for a game of a studio they're in; only the super admin reads them all.
- Browser Run opens only a listing's first origin, on Cloudflare's network (no way into ours), never past `LIVE_MS`, and
  keeps at most five short error lines and a guarded state answer.
- Tokens signed with ES256 and ML-DSA-44: `verify` needs a signature for every alg the JWKS holds, so dropping one is refused.
- The visit beacon: a per-IP rate limit and a cap on new rows per address a day; the export's event rows are the person's own.

### Still open

- A studio invite goes to whoever holds the email, and a password account never proves its email, so someone who
  registers a coworker's address first gets the invite and its role: #8113 (owner's call: prove email, or seat an unproved
  account only as a maker, or a one-time link).

## Round 23g, December 16: qollab

One pass by hand, no helper agents, source only, at b449d817c. It read Qollab's Worker (`apps/qollab`) and every path it
serves (`apps/eqosys/src/qollab/`): the routes, the hub, parties, spaces with their files and export, saves, Qlave's
tickets, orders and roster, and the board, picking up from round 18c (Qollab) and round 21 (Events and RSVPs, not read
again). Plain eqosys is round 23f's. Nothing was deployed or probed, and no secret file was read.

### Fixed in this round

Each with a test of the wrong case.

- **A studio's game could still send friend requests for the player** (low). Round 18b refused `befriend` and `accept` to a
  studio's game, but a party's friend button (`{ t: "friend" }`, `hubMet`) asked the hub by another door, with the party's
  app, so a game holding the player's token could send their requests to everyone in its party. The hub's `met` refuses a
  studio's game as `act` does (`hub.test.ts`).
- **One account's reactions could fill eqosys's database** (low to medium). `PUT /q/reactions` had a per-isolate speed bump
  (2 a second) and no cap, and a ref is free text, so one account could add rows for good, in the D1 database sign-in shares.
  A person keeps up to `REACTIONS_MAX` (5,000) an app, counted in the insert (`board.test.ts`).

### Read and kept

- Every route takes the token from the bearer or the socket's subprotocol, never a cookie. A browser socket must come from
  the app's own site. A party is only its own app's, and a space only lets in someone D1 seats (`seatIn`), with
  `ours` keeping a studio's game to its own studio's space.
- Space files: the bytes are checked against `FILE_MAX` and the space's `FILE_BYTES` inside the object, after the
  route's `content-length` check, so a chunked upload is bounded by Cloudflare's own request limit and then refused.
  A file comes back as an attachment with `nosniff` and a `sandbox` CSP, and only `SAFE_TYPES` keep their type.
- A space's export is for those who run it, leaves direct messages out, and goes in the audit log.
- Qlave's roster is HMAC-checked, the room name must be `space:<uuid>:v<8 hex>`, and its `at` within a minute. An
  older one replayed inside that minute changes nothing (`roster` keeps the newest).
- Saves: the slot, the 5 versions and the 50 MB are counted in the insert (round 18c), and a GET reads only the
  token's own person and app.
- A space's mute list takes any id from those who run it. It's their own space's storage, so that's not a hole (round 18c
  capped the party's, where anyone could mute).
- No secrets in Qollab's tracked files. Every `JSON.parse` of stored or outside data goes through a guard.

### Still open

Nothing new from this round: both findings are fixed above, so no issue was filed.

## Round 23h, December 16: agentworld

One pass by hand, no helper agents, source only, at b449d817c. Round 22 read Agent World up to 7808879a7; this one read
what came after it: the agent folder and its keyed door (`folder.ts`, `agentKey.ts`, the Galaxy's `/me/folder` doors and
`/key-room`), invites (`invite.ts`, `Galaxy.invite`, `claim` with an address), Undo with no page open reading the room's
repo (`home.ts` `back`, `keep.ts` `keptBefore`, `saved.ts` `older`), the hand-off of a world built with no page open
(`waiting`), the edge worker's routing to all of it, and the EQOSYS service binding. Nothing was deployed or probed.

### Fixed in this round

- **New key could hand a leaked key its own replacement** (medium). The key is a read token for the person's agent
  folder, and New key pushes the new key into that folder before it revokes the old one; the revoke's failure was
  swallowed. One failed revoke (an Artifacts blip) and whoever held the old key, the reason for pressing New key, could
  `git pull` the folder and read the new key, which opens the world. The revoke is now retried, and if it still fails
  New key fails (`revoke`), the new token is revoked with it, and the Galaxy keeps the old key's mapping, so the person
  sees an error and presses again (`folder-revoke.test.ts`).

### Read and kept

- The keyed door: the Galaxy keeps only `sha256("agentworld-key:" + key)` and the room; `/key-room` and `/view-of` are
  outside `/api/`, so only the Worker reaches them. A key from outside in `x-agentworld-key` only narrows the room's reply.
- The folder: text files we name, no scripts; the repo name has a hyphen, so it can never be read as a room. Its doors
  need the page's Origin and an eqosys token for app `agentworld` (`whoSent` checks the audience); making or re-keying
  is five at once, then one a minute per person.
- `/me/world` keeps the first room a person sends; sending someone else's room needs that room's link, which is its key
  already (as settled). A claim must come from that world and needs it made and signed.
- Invites: 12 characters from 32 (60 bits, no modulo bias), made only by a plot holder for a kept-free cell next to
  their own, claimed once (in the Galaxy's one chain). The link never names a room.
- Undo with no page open: the commit it goes back from is the room's own stored `h:back`, never the caller's; what it
  reads from the repo goes through `Page` like a write.
- The refusal of a tool call carrying the key is a string match, a guard against an agent's slip, not a boundary.
- `commit()` mints a 10-minute write token per push and never revokes it; it never leaves the object.
- `wrangler.jsonc`'s EQOSYS service names a Worker, not a secret. No secrets in tracked files (one fake key in a test).

### Still open

Nothing new from this round.

## Round 23i, December 16: fleet-commander

One pass by hand, no helper agents, source only, at b449d817c. It read what round 22 left for Fleet Commander: every
change since 7808879a7 (tenders, the huddle, build queues, reach rings, the story by system, the bridge's orders, the
Stage's scenes) and the whole of the app's boundary. Nothing was deployed or probed.

### Fixed in this round

Nothing: no hole was found.

### Read and kept

- Still no server. `wrangler.jsonc` ships `dist/ui` as static assets with no Worker code; `rustybuns.config.ts` has no
  bindings; the desktop target is an SPA. No socket, route, Durable Object, upload or rate limit to read.
- No secrets in tracked files. `src/eqosys.ts` has only the public eqosys address and an empty `SIGN_IN_FROM`; the
  stored-address override is the shared client's, closed to this machine in round 23.
- The one stored shape from outside the code, the Table's book (`fleet-commander.playbook`), goes through `readBook`'s
  guard (`Stored`: ids and names `str(24)`, capped lists, a bad card dropped). Its names reach the page only through
  `tip` and `esc`, and the battle banner sets `textContent`.
- The other stored values are compared, never shown: the look (`holo`/`cinema`), the scenes switch (`on`/`off`), the
  levels won (looked up by id) and the testing switch (`"1"`). The testing switch opens plays, which is a cheat for
  the player's own browser, not a boundary.
- URL parameters (`battle`, `mode`, `level`, `seed`, `look`, `scenes`, `scene`, `t`) pick from fixed lists or become
  numbers; a scene is looked up by name in the bundled table. `ships.html`'s `ship` and `view` only choose a model,
  and its caption is `textContent`.
- HTML sinks: every `innerHTML` reads our own tables or the sim's own strings, with player and stored text escaped.
  The Chase's log line (`chase/page.ts`) is put in unescaped, but the Chase isn't saved and each line is built from
  our own names and numbers, so nothing from outside reaches it.
- The scenes are bundled JSON (`import.meta.glob`), compiled once; a model is fetched from the app's own base and
  used only if it starts with `glTF`.

### Still open

Nothing new from this round.

## Round 23j, December 16: git-recon

The owner's A tier in rank order, git-recon #10 of 16. One pass by hand, no helper agents, source only, at 6580b94fc.
It read the edge Worker (`src/edge/worker.ts`), the World Durable Object (`src/net/world.ts`) and the battle it runs
(`src/net/room.ts`, `src/net/wire.ts`), the desktop host route (`src/host/host.ts`), the GitHub repo load
(`src/levels/github.ts`), the page's HTML writes, and the app's tracked files for secrets. Nothing was deployed or
probed.

### Fixed in this round

- **Whoever picks a battle could make the room rebuild and resend it ninety times a second** (low, cost). A setup
  frame may be 1 MB, and each one that passed the socket's 90-a-second bucket rebuilt the battle and went out again
  whole, in a welcome, to every player: about 30 MB out per frame in a full room. Online, a stranger who opens a fresh
  room code is its picker. A big frame now costs a token per 16 KiB, so a 1 MB setup takes half the burst; the
  biggest real pick (under 250 KB) still goes through several times in a row (`battle.test.ts`).

### Read and kept

- The Worker checks the room code (`[A-Z0-9]{4,8}`), the origin and the player (`seatDoor`), caps new rooms per
  address (`RoomMintGate`), and drops every `X-` header the client sent before it sets `X-User-Id`, `X-User-Name` and
  `X-RB-Principal: guest`. So online nobody is the host; the first picker owns the room, as round 18c recorded.
- The World reads a frame past 2 KB only from whoever may pick (round 18c), and every setup goes through `cleanSetup`:
  the repo's shape, lists capped, a lat/long ground checked for size and exactly n*n heights, its id and name made
  again from the place. Inputs go through `cleanInput`. A look is `[a-z0-9-]{1,24}`; names are cut to 24.
- An idle online room closes after five minutes without input, and an empty one forgets its battle and owner.
- The page writes peer and repo text with `textContent`; its `innerHTML` writes hold only the app's own constants
  (credits, newsreel, weapon rows, tally marks).
- The GitHub load reads every reply through a guard, URL-encodes raw paths, and only `full_name` and the tip SHA from
  GitHub's own replies go into later API paths. The half-hour localStorage copy goes through the same `REPO` guard.
- `/api/lan` on the desktop host gives the machine's LAN addresses to anyone who reaches the host; that's its job, so
  friends know where to join.
- No secret values in git-recon's tracked files; `wrangler.jsonc` holds only `ONLINE`.

### Still open

Nothing waiting on the owner. A guest's uid is still the client's own word (shared `whoIs`, every app's guests): a
known uid takes that player's seat, but snapshots carry soldier ids, never uids.

## Round 23k, December 16: splat-spray

The owner's A tier, #11 of 16. One pass by hand, no helper agents, source only, at 6580b94fc. It read the edge Worker
(`src/edge/worker.ts`), the World Durable Object (`packages/desktop/world.ts`) and its match (`src/match/game.ts`),
the quick-play Matchmaker, the sign-up list (`src/edge/signups.ts`), the dashed alias Worker, the page's sockets,
party link and scanned-room loading, and splat-spray's tracked files for secrets. Nothing was deployed or probed.

### Fixed in this round

- **The sign-up list read a body of any size** (low). `POST /api/splat-spot` went to the Signups Durable Object,
  which parsed the whole body as JSON before its guard looked at it, so one request near Cloudflare's body limit sat
  whole in the one object holding the list. The object now reads at most 4 KiB (a sign-up is three short fields),
  stops the stream there and answers 413, with or without a length header (`signups.test.ts`).

### Read and kept

- `/ws` goes through the shared `seatDoor`: websocket only, same origin, a room code of 4 to 8 capitals and digits,
  identity from an eqosys token or a guest uid, every client `X-*` header stripped, new rooms capped per address.
  The World sees only `/ws`; its `/quick` alarm path is reached by the Matchmaker alone.
- In the World, views carry `publicId` (a salted hash), never the login; names are cut to 24 and drawn with
  `textContent`; frames are 256 bytes, 10 a second, burst 20; a room holds 8. Socket messages go through `parseMsg`.
- The match keeps the clock: times come from the server, a find is never faster than 1.2 s, wrong picks are capped.
  A modified page can still pick the right object at once; the file's head says so, and it's a party game's trade.
- `/api/match` asks the same door, six new player ids a minute an address. `/api/splat-spot` checks the origin and
  takes five a minute an address; the list is capped at 5000 rows and there is no route that reads it back.
- The alias Worker only redirects to the game's fixed address, path and query kept; it holds no data since v4.
- The page: a party code must match the room pattern, a scanned room loads only from `/scenes` with its id encoded
  and only if `levels.json` lists it, and `localStorage` keeps only the name, mute and retro settings.
- No secret values in splat-spray's tracked files.

### Waiting on the owner

Nothing. Not read: the shared `seats`, `token`, `limits` and `matchmaker` code beyond what splat-spray calls, which
earlier rounds covered.

## Round 23l, December 16: park-hide-seek

The owner's A tier, #12 of 16. One pass by hand, no helper agents, source only, at 6580b94fc. It read the edge Worker
(`src/edge/worker.ts`: `/ws`, `/api/match`, `/api/parks`, `/api/zone`, `/api/report`), the World Durable Object
(`packages/desktop/world.ts`), the Matchmaker and ParkRequests objects, the desktop and box host (`host.ts`, and the
CLI's generated host that routes to the World), the hunt's wire (`parseMsg`, `Hunt.handle`), and the app's tracked
files for secrets. Nothing was deployed or probed; park-hide-seek's live deploy was left alone.

### Fixed in this round

- **A host adding and kicking bots could grow a room's memory without end** (low). The hunt keeps every name it has
  seen so old log lines still read right, and never let one go. A room's host (online, whoever reaches it first, quick
  play included) could send `bot` then `kick` 40 times a second, each a new id, and the World's map grew until the
  Durable Object fell over, taking the room's other players with it. Past 256 names the hunt now forgets anyone who is
  neither playing nor named in the log's last 50 lines (`hunt.test.ts`).

### Read and kept

- Identity: the Worker decides who a player is (`whoIs`, an eqosys token or the browser's guest id), `seatDoor` strips
  every `X-` header the client sent and vouches its own, and the World plays each one under `publicId(uid)`, so no
  view carries a login. Online everyone is a guest, so `host` is never true there.
- The World's `/quick` (the alarm that starts a quick room) is reached only by the Matchmaker: the Worker forwards
  players on `/ws` alone, and the desktop and box hosts route only their exact world path.
- Room codes match `ROOM`; new rooms are gated per address (`RoomMintGate`), quick play six new ids a minute,
  votes and reports five a minute, keyed so repeats count. Socket frames are capped at 4 KiB, 40 a second.
- The wire: `parseMsg` reads every field as unknown; names refuse control characters, so a name can't forge the log's
  `\u0001` markers; looks, settings and asks are checked against fixed lists; host-only acts check the host.
- Park votes: POST needs a same-origin `Origin`, a four-letter code from the fixed list, and counts once per hashed
  player. Reports store nothing; the log line carries the reporter's hash, never their id.
- `/api/zone` answers only ids in `ZONES`; the weather is fetched for a zone's own centre, never a player's input.
- No secret values in the app's tracked files; `wrangler.jsonc` holds only the public eqosys address.

### Leads, not findings

- The box's quick play gate keys on `X-Real-IP`; whether Railway's proxy always overwrites a client's own is outside
  this repo.
- `/api/zone` throws a 500 when a zone's ground can't be fetched; robustness, not a boundary.

### Still open

Nothing new from this round. Not read: the iOS app (`ios/`) and the page, which hold no server boundary beyond the
shared eqosys client read in round 23.

## Round 23m, December 16: skate-tech-park

The owner's A tier in rank order, #13 of 16. One pass by hand, no helper agents, source only, at 6580b94fc. It read the
Worker (`src/edge/worker.ts`), the World Durable Object (`src/edge/world.ts`, with `net/room.ts`), the payment routes and
the Purchases object (`src/edge/pay.ts`), the shared door and seats it leans on (`seatDoor`, `vouched`, `Seats`), the
page's side of rooms, parties and the shop, and the app's tracked files for secrets. Nothing was deployed or probed.

### Fixed in this round

- **A checkout for a part named after the catalog's prototype crashed the Worker** (low). `pricedItem` looked the part
  up as `CATALOG[part]`, so `constructor:x`, `__proto__:x` or `toString:x` found a function or `Object.prototype` and
  calling `.find` on it threw: a 500 and an error in the logs for anyone who posted one. A part must now be the
  catalog's own key (`pay.test.ts`).
- **Anyone could spin Stripe Checkout sessions on the owner's key in a loop** (low). `/api/checkout` had no limit, and
  each call is a request to Stripe with the owner's secret key; a script could run the account into Stripe's rate
  limit and stop real buyers. Now ten a minute an address, and `/api/owned` (which wakes a player's Durable Object)
  sixty, both per isolate on `CF-Connecting-IP` like the room door (`pay.test.ts`).

### Read and kept

- The door: `/ws` takes only a websocket from the page's own origin, a room code of `[A-Z0-9]{4,8}` and a level of
  `[a-z0-9-]{1,32}`; new rooms are capped per address (`RoomMintGate`). Every client `X-` header is stripped and the
  Worker sets `X-User-Id`, `X-User-Name` and the guest principal itself. The World's id is built only from those
  checked parts and two fixed suffixes.
- The World relays, it doesn't simulate: four riders, each socket budgeted (1 KiB a frame, 40 a second, 80 burst),
  every pose through `parsePose` (ten finite numbers, clamped to ±5000, one of two skins). Others see a rider's
  `publicId` hash, never the uid, and the name cut to 24 characters; the page draws names with `textContent`.
- Payments: the price comes from the catalog, never the page; a purchase is recorded only from a Stripe-signed
  `checkout.session.completed` that says `paid`, within five minutes (constant-time compare), for a priced item and a
  well-formed player id. The Purchases object keeps at most 1,000 keys through a guard. `/api/owned` needs the
  player's secret guest uid, which only its own browser holds.
- The page: `?room`, `?party`, `?level` and the other switches go through patterns or fixed lists before use; the
  return from Stripe is a same-origin `/?paid=1`. Finishes kept in localStorage can be edited to wear a priced finish
  on your own screen, but the look is drawn only in your page (others get a skin name and numbers), so it buys
  nothing from anyone.
- No secret values in tracked files; the README names the two Stripe secrets the owner sets through varlock.

### Still open

Nothing new from this round. Not read: the Blender and judge scripts under `scripts/`, which run on the owner's
machines and take nothing from outside.

## Round 23n, December 16: two-fronts

The owner's A tier in rank order, two-fronts #14 of 16. One pass by hand, no helper agents, source only, at 6580b94fc.
It read the Worker (`src/edge/worker.ts`), the CampaignRoom Durable Object (`src/edge/campaign.ts`: the campaign
table, seat tokens, party seats, the account's list of wars, the vote's pointer socket), the start limit
(`limits.ts`), the wire guards (`view.ts`, `pointer-wire.ts`), the page's side of them (`net.ts`, `eqosys.ts`), the
rules' checks on what a seat hands in (`war/table.ts`), and the tracked config for secrets. Nothing was deployed or
probed.

### Fixed in this round

- **Either side of an online war could work out the other's secret objective** (low, a cheat). Every seat's view
  carries the campaign's seed, which the page needs to draw the Gale, and `newCampaign` drew both secret objectives
  from that seed (`drawObjectives(galaxy, rng(seed ^ 0x0b1ec7))`). `fogged` hid the other side's secret, but running
  the page's own code on the seed in the view gave it back. The room now redraws the objectives from randomness no
  view carries when it lays an online table (`campaign.test.ts`).

### Read and kept

- The Worker passes only the paths a client may ask for (`PATHS`, and a hex id) to a campaign; `/create`, `/party`
  and `/wars/add` are reached only by requests it builds. `X-User-Id` and `X-Party-Seat` are set by it on fresh
  headers from a checked eqosys token and start ticket. The pointer socket's request goes through with the client's
  own headers, but that path reads neither.
- Seat tokens are 24 random bytes, kept only as a SHA-256 hash, sent in a header or the link's `#fragment`, and
  said in the socket's first frame, never in a URL. A party seat needs the account's eqosys token and, the first time,
  eqosys's start ticket for that account, room and seat.
- New campaigns and party asks are ten a minute an address (per isolate); bodies are capped at 256 KiB; pointer
  frames at 256 characters and eight sockets a campaign.
- What a seat hands in is checked by hand in `table.ts`, not by a `@rustybuns/util/guard` guard: orders, retreats,
  deploys, the placement and the hero are shape- and legality-checked before they're kept, a battle result is
  replayed from the hero's inputs and only the replay's numbers are kept, a vote's mode must be one of the modes.
  A malformed one throws or is refused before anything is written.
- `fogged` hides the other side's numbers out of sight, hand, traps, dug-in, plays, sights, bombards and secret;
  `/history` holds resolved turns only.
- No secret values in tracked files: `rustybuns.config.ts` and `wrangler.jsonc` name bindings only.

### Waiting on the owner

- **The seed in every view foretells the war.** Besides the secrets, the seed gives every future Gale position (what
  the forecast card sells), the next market cards and each turn's dice. Hiding it means the room sends the Gale's
  track instead and the page stops drawing it from the seed: a game design change, not a patch. Is that foresight
  acceptable for an online war, or should the seed stay in the room?

## Round 23o, December 16: hippo-tycoon

The owner's B tier in rank order, hippo-tycoon #15 of 16. One pass by hand, no helper agents, source only, at 6580b94fc.
It read the Worker (`src/worker.ts`, `src/edge.ts`), the World Durable Object (`src/room-do.ts`, the same class the
desktop runs from `packages/desktop/world.ts`), the room and its wire (`src/engine/room.ts`, `wire.ts`), the page's
LAN and online sockets (`src/client/lan.ts`, `net.ts`, `netDriver.ts`), its eqosys client and saved settings, and the
app's tracked files for secrets. Nothing was deployed or probed.

### Fixed in this round

- **A LAN host could crash a guest's page, or grow it without end** (low). `decodeServer` checked only a frame's `t`
  and a few arrays, then cast it to `ServerMsg`. A guest's page reads frames from whatever address its player typed,
  over plain http, so a host (or anyone between them on the LAN) could send a seat name that isn't text, which React
  throws on, an `err` message that's an object, or a snapshot with any number of events, each pushed into the page's
  queue. Every server frame now goes through one guard per message in `wire.ts` (`@rustybuns/util/guard`): names and
  text have their lengths, seats and kinds their ranges, lists their caps (events 256, drops 80, slicks 64), and a
  frame past 64 KiB is dropped unread (`wire.test.ts`).

### Read and kept

- The Worker strips every `x-` header a client sent, then sets `X-User-Id`, `X-User-Name` and `X-Room` itself; the
  World trusts only those. The host page's own name (`X-RB-Principal: host`) can't come from the edge, because that
  header is stripped there too.
- Identity: a signed-in player is `eq:<sub>` from a checked eqosys token; a guest's uid is `[A-Za-z0-9_-]{8,64}`, so
  no guest can spell an eqosys id, nor `<uid>+2`, the id a couch player on another socket gets. Uids never go out in a
  room frame, so nobody learns another guest's id to replay it.
- `/ws` is websocket only, refuses another site's Origin and builds below the protocol floor, takes a room code of
  `[A-Z0-9]{3,8}` only, and lets one address open only so many new rooms a minute (`RoomMintGate` on
  `CF-Connecting-IP`).
- The room: a frame past 512 characters isn't parsed; every client message goes through `decodeClient`'s ranges;
  60 messages a second a seat with a burst, then the socket is closed and its seats freed; 4 seats and 8 watchers, an
  upgrade past that refused before it's accepted; a socket with no hello in 5 s gives up its place; only the first
  human's socket starts, configures or ends a round; input moves only the seats that socket holds. Storage is written
  only when the saved state changes (round 18c).
- The desktop's LAN guests: their uid and name are vouched by the Rusty Buns host (trust on first use behind the join
  passphrase, never the host's own id), which round 18a read.
- The page: no `innerHTML`; names and messages go in as React text. Saved settings go through a guard field by field;
  `/__rb/info` through `HostInfo`. Sign-in is the shared eqosys client (PKCE, the token in memory, round 23).
- No secret values in the app's tracked files; the smoke scripts take the URL to test as an argument.

### Waiting on the owner

Nothing. Not read: the Rust sim (`native/`), which takes only the room's own inputs, and the renderer.

## Round 23p, December 16: cron-swanson

The owner's B tier in rank order, cron-swanson last (#16 of 16). One pass by hand, no helper agents, source only, at
6580b94fc. It read the Bun server (`src/main.ts`, the API in `src/server.ts`, the wire guards in `src/api.ts`), the
ticker's webhooks and ntfy pushes, the SQLite store, the relay Worker and its Durable Object (`src/relay.ts`,
`src/live.ts`), the sync script and CLI, the page's HTML writes, and the app's tracked files for secrets. Nothing was
deployed or probed.

### Fixed in this round

- **An open Cron Swanson took jobs from any web page the user had open** (medium, local runs). With neither
  `CRON_SWANSON_OWNER` nor `CRON_SWANSON_TOKEN` (a laptop, as the README says to run it), the API checked nothing,
  listened on every interface, and parsed a body whatever its content type. A page on any site could send a
  `text/plain` POST (no preflight) to `localhost:8790/api/jobs`, or rebind its own name to 127.0.0.1 and use the API
  in full, and plant a job whose webhook calls a URL on the user's network every minute. Open now, the server listens
  on 127.0.0.1 unless `HOST` says otherwise, and answers only a request addressed to a local name or a bare IP address
  that carries no other site's `Origin` (`journey.test.ts`). The hosted one names its owner, so it was never open.

### Read and kept

- The door: the machine bearer is compared in constant time; an eqosys token is checked for this app's audience,
  then the owner's email, then eqosys's userinfo once per account for a verified email, so a password sign-up under
  the owner's email stays out. `/api/health` alone is open.
- Every body is read through `JobInput`, `Snooze` or `AppJobs` after the door, refused past 64 KiB; ids and app names
  are matched by pattern; the store keeps 200 runs a job, so a `?limit=` of any sign reads at most that.
- Webhooks call any `http(s)` URL with redirects followed, which is the feature: only the owner or the token holder
  can make one. The body says the job, never a secret. ntfy titles go out as an RFC 2047 word, so no header splitting.
- The relay: `/publish` needs the token; `/live` needs the day's ticket (an HMAC of the token, good to the end of
  tomorrow, which the page gets only from the signed-in `/api/jobs`); pages may say nothing past 256 bytes, one a
  second; it stores nothing. A relay deployed without `TOKEN` is open, but it only says "changed".
- The page writes every job field through `esc`; the eqosys address override is local-only since round 23.
- No secret values in tracked files; `data/` (the SQLite file) is gitignored.

### Waiting on the owner

Nothing.

## Round 23b, follow-up

- **#8106 fixed: the checks watch's webhook door takes unsigned nudges** (low). `POST /__rb/checks/nudge` now wants
  `Authorization: Bearer $CHECKS_NUDGE_SECRET` (compared as SHA-256 hashes with `timingSafeEqual`) and answers 401
  with no look otherwise; with the variable unset, every nudge is refused and the one-minute poll carries on
  (`checks-done.test.ts`). The variable is named in `apps/agent-office/.env.schema`.

## Round 24, December 16: alien-disc-golf

The owner's C tier. One pass by hand, no helper agents, source only, at 18f4a2814. The server side is one Worker
(`src/edge/worker.ts`): static assets plus two GET relays, `/api/wind` (NOAA NOMADS's GFS grid) and `/api/currents`
(NOAA CoastWatch's ERDDAP). No sockets, no Durable Objects, no uploads, no bindings but `ASSETS`, no accounts of its own.
Nothing was deployed or probed, and no secret file was read.

### Fixed in this round

- **A failed upstream fetch was retried on every request** (low). The relay fetched NOAA at most once per keep while
  it had a good copy, but a failure left nothing behind: during a NOMADS outage, before an isolate's first good copy,
  or once a copy went past its keep, every request to `/api/wind` cost up to three NOMADS fetches (and every
  `/api/currents` a 1 MB ERDDAP one). Anyone looping the route could make the Worker hammer NOAA from Cloudflare's
  addresses, and NOMADS blocks addresses that ask too often, which would leave every player on synthetic wind. A
  failure is now remembered for `RETRY_MS` (a minute): meanwhile the relay serves its stale copy or a 503 with
  `Retry-After`, and asks nobody (`gfs.test.ts`).

### Read and kept

- Both relays fetch fixed https URLs built from the clock only (`gfsCandidates`, `ERDDAP_URL`); nothing a request
  carries reaches an upstream URL or header, so there is no way to point the Worker elsewhere. Other `/api/*` paths 404.
- Concurrent requests share one in-flight fetch. An upstream answer is kept only if NOMADS's is GRIB-shaped
  (`isGrib`) and ERDDAP's parses exactly (`packDods` checks the grid size and the total length, and throws otherwise).
  The upstream body is read without a cap; both are NOAA's own hosts at fixed paths, so that stays.
- Answers are `application/octet-stream` on the page's origin; the 503 body carries only NOAA's status lines.
- The page: the only query value it reads, `seed`, goes through `Number()`; country names, the wind label and the
  location go through `esc` before `innerHTML`; the currents' day comes from the Worker's own pack. Sign-in is the shared
  `@rustybuns/util/eqosys` client, returning only to the workers.dev origin; the game keeps no token server-side.
- No secret values in the app's tracked files; `rustybuns.config.ts` declares no bindings or secrets.

### Still open

Nothing.

## Round 24, December 16: excalibrawl

The owner's C tier. One pass by hand, no helper agents, source only, at 18f4a2814. Excalibrawl is one Worker
(`src/worker.tsx`): the Arena Durable Object behind `/api/live`, the replay routes, the pen's MCP door (`src/mcp.ts`),
two dev-only routes and the hourly cron. It read those, the live socket and replay guards (`src/live-wire.ts`), the prompt
read from eqosys (`src/board.ts`), the page's headers and how the page draws what it's sent, and the app's tracked files for
secrets. Nothing was deployed or probed.

### Fixed in this round

- **Anyone with a pen drawing's file link could wipe or redraw it** (low). The MCP door kept each session's drawing at
  `pens/<session>.json` and every `eb_draw` answer linked `/api/pens/<session>/excalidraw`: the link people share to
  open the drawing in Excalidraw carried the very id that draws on it, so sending it back as `Mcp-Session-Id` let anyone
  with the link `eb_clear` or draw over the drawing. The drawing and its link now go by the session's SHA-256 (`fileIdOf`);
  the session id is only ever in the `initialize` answer (`mcp.test.ts`). Drawings under the old ids stop being
  reachable and the cron's 7-day sweep deletes them.

### Read and kept

- `/api/live` only broadcasts: the Arena ignores every frame a viewer sends, and the page reads each message through
  `LiveMessage`. Starting a fight is the cron's (`/api/practice` and the billed `/api/lab` answer 404 outside
  `vite dev`, decided at build time), and `DAILY_CALLS` caps model calls a day in the Durable Object's storage.
- Replay routes take an id only through `MATCH_ID`, pen files only through a 64-hex id, so no path reaches another R2 key;
  the `.excalidraw` file is rebuilt from a guarded `Replay` or `Drawing`, never passed through.
- The MCP door: one JSON-RPC message a POST, checked by `McpMessage`; `tools/call` needs a minted session; `eb_draw`
  takes 4,000 characters and the pen's clamp; 30 calls a minute an address (`MCP_LIMIT`); no model calls; pens expire after
  7 days.
- The hour's prompt is a signed-out read of eqosys posts, guarded by `PostList`, one line of at most 80 characters, with a
  5-second timeout and the list's prompt as the fallback. A posted prompt reaches the fighters as text only: their answers go
  through the plan and pen parsers, and the page escapes every name, prompt and text shape (`esc` in `svg.ts` and `viewer.ts`).
- CSP with a nonce, `frame-ancestors 'none'`, nosniff and no-referrer on every page. CORS `*` only on public, read-only
  JSON and the MCP door, never with credentials. The eqosys token stays in the page (the shared `eqosys` client); the
  Worker never sees it.
- No secrets: Workers AI rides the account; the tracked files hold names and limits only.

### Still open

Nothing.

## Round 24, December 16: auto-rig

The owner's C tier. One pass by hand, no helper agents, source only, at 18f4a2814. On the web auto-rig is an
assets-only Worker (no routes, no bindings, nothing kept), so its one server boundary is the desktop host: the
`"use server"` action `rigOnHost` (`src/actions/rig.ts`), reached through `/__rb/action`, and the Rust rigger it calls
over bun:ffi (`native/crates/auto_rig`). Nothing was deployed or probed.

### Fixed in this round

- **The host action read the page's request with no guard** (low). `rigOnHost` took the positions and indices as
  any base64, any options object and any engine string. A float count that wasn't three a vertex went to Rust as a
  fractional `nverts`, safe only because bun:ffi happens to truncate it (a rounding conversion would have let Rust read
  one vertex past the buffer and write past the skin arrays); options like `{ resolution: "x" }` reached the TypeScript
  rigger as NaN; and the mesh had no cap but Bun's body limit. It now reads everything through guards first: base64
  of whole floats and indices, three a vertex and three a triangle, at most 2^21 vertices and 2^22 triangles, every
  option a number inside the range `analyze()` clamps to, and the engine one of `rust`, `ts`, `auto`
  (`host-action.test.ts`).

### Read and kept

- `/__rb/action` on the desktop host needs the launch token's cookie and refuses any `Origin` but its own, looks up
  only own keys of the action table, and is turned off on a box. auto-rig has no world, so no guests reach it.
- The Rust entry point (`rig_analyze`) refuses null pointers, an index past the vertices and any non-finite position
  before it builds a grid, and clamps every option (resolution 16 to 320, seal 0 to 4, threads 0 to 256). Degenerate
  meshes (one point, a flat triangle, a 10^7:1 needle) and NaN, negative or infinite options rigged without a panic
  when probed by hand on the builder, so nothing unwinds across the C ABI.
- The page's own Web Worker rigs only the model the person dropped in; the downloaded `.glb` is made in the page.
- No secret values in auto-rig's tracked files; `rustybuns.config.ts` names no bindings or secrets.

### Still open

Nothing new from this round. Not read: the IK and stage code (`src/ui`, `@rustybuns/rig`'s IK), which hold no
boundary. Not a security finding: Rust clamps `maxBonesPerChain` to 8 and TypeScript to 16, so the two riggers would
differ past 8; the page never sends more than the default 4.

## Round 24, December 16: geoboxq and geoboxq-shopify

One pass by hand, no helper agents, source only, at 18f4a2814. GeoBoxQ is one Worker with no database, no Durable
Objects and no sockets: `src/worker.ts` (`/api/solve`, `/api/rates`, `/api/engine/key`, `/api/health`, then the assets),
the same handler on Bun (`src/serve.ts`), the failover front (`src/front.ts`) and the Rust engine it calls
(`wasm/src/lib.rs`). GeoBoxQ for Shopify is one Worker with one route, `POST /pack`. Nothing was deployed or probed.

### Fixed in this round

- **The engine's piece cap could be wrapped.** `lib.rs` sums the items' `qty` (a `u32`) as `usize`, which is 32 bits
  in wasm, so `qty: 4294967295` plus `qty: 1` sums to 0, passes the 400-piece cap, and the engine sets out to build
  four billion pieces (a trap at once here; on a Worker, memory past the isolate's limit). `/api/solve` passed the body
  straight through behind a cast. It now reads it with a guard (`SolveBody`: at most 30 boxes and 400 items, each
  `qty` a whole number up to 400, so the sum can't wrap), and says which field was wrong. The Rust is unchanged: the
  browser's copy only runs what its own person typed, and changing it means rebuilding the committed wasm.
- **`/api/rates` was an open relay on the owner's aggregator account.** Anyone could post parcels and spend
  `RATES_KEY`'s quota; the page never calls it. Once `RATES_URL` is linked it now needs a bearer key from
  `GEOBOXQ_API_KEYS`, and with no keys set it stays shut (401). `scripts/rates.ts` calls `ratesApi` directly, so the
  owner's manual check is unchanged.
- **The failover front could be pointed anywhere.** It built the upstream URL with `new URL(pathname, host)`, so a
  request for `//elsewhere.example/x` resolved to `elsewhere.example` and the front fetched it with the caller's
  headers. The path is now set on the host's own URL. (The front is config only today: nothing runs it.)
- **The Shopify wrapper read the cart, its store config and GeoBoxQ's answer through casts.** A variant id of
  `constructor` or `__proto__` found a "size" on `Object.prototype`, and a quantity was any number (or `NaN`). Cart
  lines, `STORE_BOXES`, `STORE_DIMS` and the answer now go through guards, a size is looked up only on the map's own
  keys (`Object.hasOwn`), and a quantity is a whole number from 1 to 400.

### Read and kept

- `/api/solve`'s key check comes before the body is read; with `GEOBOXQ_API_KEYS` unset it is open on purpose (README).
  Bodies over 256 KB are refused before parsing.
- `/api/engine/key` hands the sealed engine's key to any page that asks: that is how the sealed build loads, and the key
  only exists while artstewengine says the license is paid (round 18a read `@rustybuns/seal`).
- The aggregator's error text never reaches the caller (`502` with its status only); its rates go through `cleanRates`.
- `serve.ts`'s assets: `normalize` keeps `..` at the root, so the file stays under `dist/client`; a bad `%` escape is a 500.
- CORS on `/api/*` is `*` without credentials, and nothing there reads a cookie or a signed-in person.
- Sign-in (`account.ts`) is page-only through the shared eqosys client; the Worker has no notion of who is asking.
- No secret values in tracked files: `.env.schema` and `rustybuns.config.ts` hold 1Password references only.
- `POST /pack` is open: it gives nothing `/api/solve` doesn't, and a store that wants it private puts it behind its own
  app proxy. A wrong store key comes back as 502, not 401, so the wrapper never says its key was refused.

### Still open

Nothing.

## Round 24, December 16: qview3d

The owner's C tier. One pass by hand, no helper agents, source only, at 18f4a2814. It read the Worker's routes
(`src/worker.ts`): signing and taking uploads (`sign.ts`), design saves, `/r/` serving (`layout.ts`'s `servable`), the
frame page and embed guide; shops signed in through eqosys (`orgs.ts`) and sandboxes; samples and Meshy (`samples.ts`);
billing and the Stripe webhook; webhooks out and orders in (`hooks.ts`); the Shopify app (`shopify.ts`: install, callback,
webhooks, claims, the block); print files; and the app's tracked files for secrets. QView3D has no Durable Object and
no socket. Nothing was deployed or probed.

### Fixed in this round

- **Design saves had no rate limit** (low). Signing an upload was held to `SIGN_LIMIT` per address and org, but
  `POST /api/orgs/<org>/designs` was not, and its only gate is the `Origin` header (a script sets any it likes; a
  sandbox allows `*`). Each save writes an R2 object and D1 delivery rows and fires up to five of the shop's webhooks,
  so a loop varying the camera grew the bucket and the shop's webhook traffic without end. Saves now count against
  the same binding under their own key, `designs:<ip>:<org>` (`uploads.test.ts`).
- **A direct-to-R2 upload link took any bytes** (low; only with the optional `R2_*` keys set). The presigned PUT signed
  only the content type, so for its ten minutes it took bytes of any size and any content under a key named by a
  SHA-256 the caller picked. A texture or snapshot key is served for a year as `immutable` and deduped by that name, so
  someone could park other bytes under a picture's hash before its real upload and every later design using it would
  get theirs. The link now signs `x-amz-checksum-sha256` (the key's own hash), which R2 checks against the body; the
  `SignReply` guard keeps the header so the widget and the iOS app send it (`uploads.test.ts`).

### Read and kept

- Uploads through the Worker: an HMAC token (`UPLOAD_SECRET`) names one key, type, size and SHA-256 for ten minutes;
  the bytes are checked against all of them before the put. Types are three image types and GLB, so `/r/` never serves
  HTML or SVG, and `servable` hands out only textures, snapshots, designs, sample models and scans by exact pattern;
  originals, photos, receipts and prints stay private.
- A design may name only its org's files that exist; product photos and scans need an admin key.
- Admin routes (samples, billing, print files, originals, webhooks, orders, Shopify) take an admin key, compared by its
  SHA-256, or an eqosys token for the org's studio owner or admin; making orgs and sandboxes is the house studio's.
  CORS reflects the origin but never allows credentials, and every admin call is a bearer header.
- Sandboxes end (`expires`), after which `getOrg` reads them as unknown; keeping one needs its key and a signed-in studio
  owner. A wrong key and an unknown org answer alike.
- Samples: an admin, `SAMPLE_LIMIT` per org, the org's allowance, and `MESHY_DAILY` across every org cap the Meshy bill.
- Stripe: the webhook checks the signature, and only a paid session whose `client_reference_id` matches its metadata
  grants a pack, once per session. Prices come from `PACKS`. `BILLING_TEST` is set only on the local twin.
- Webhooks out: https only (http on localhost for tests), five a shop, signed, secrets sealed with AES-GCM, no redirects
  followed, ten-second timeout.
- Shopify: install and callback check Shopify's HMAC, the state ticket and a nonce cookie; webhooks check
  `X-Shopify-Hmac-Sha256` on the raw body; the store token is sealed and never served; an order line names a design
  only by its 24-hex id and it must be the org's.
- The frame page escapes the org and product and posts only to an allowed parent; its `frame-ancestors` comes from the
  org's origins, filtered to plain ones.
- No secret values in tracked files: `rustybuns.config.ts` and `.env.schema` name 1Password references only.

### Still open

- If production has the `R2_*` keys set, the bucket's CORS rule must allow the `x-amz-checksum-sha256` request header,
  or direct uploads from shop pages fail. Without those keys (the default) nothing changes. Not checked against live R2.
- Not read: the widget's client code beyond its upload call, the iOS app beyond its upload headers, the Shopify theme
  block, and the print renderer's image decoding (admin-only).

## Round 24, December 16: sharesplat

The owner's C tier. One pass by hand, no helper agents, source only, at 18f4a2814. ShareSplat has no Durable Object
and no socket. Its server is one Worker (`src/worker.ts`) over one R2 bucket, with four routes: `POST /api/splats`,
`DELETE /api/splats/<id>`, `GET /s/<id>.spz` and `GET /p/<id>`. The pass also read what the page takes from outside
(`?src=`, `?embed=`, the eqosys sign-in), the Shopify theme block, the venue trainer, and the app's tracked files for
secrets. Nothing was deployed or probed, and no secret file was read.

### Fixed in this round

Nothing: no finding.

### Read and kept

- Uploads and take-downs need a bearer token that eqosys signed for `sharesplat` (`checkerFor`, the shared checker),
  and a token for another app is refused (`host.test.ts`). The owner's eqosys id is stored only as a hash
  (`by/<sha256 prefix>/`), on the file's metadata and in one empty marker object.
- The size is checked twice: once on `content-length`, then again on the bytes read. Both use `MAX_BYTES` (50 MiB).
  The file must start with the gzip or `NGSP` magic, and it is stored as `application/octet-stream`, which a browser
  never renders as a page. A chunked body with no length is read whole before the second check, so it is capped only
  by Cloudflare's own request cap. That needs a sign-in and only fails the request that sent it.
- A product's id is the first 80 bits of its file's SHA-256. Re-uploading your own file returns the same product. The
  same file from someone else gets a 409, so nobody can take over another seller's product or its owner tag. Only the
  owner can delete a product. A wrong id and someone else's id both answer the same 404.
- Each person can keep 20 products of up to 50 MiB, so 1 GiB at most. Anyone who can make many eqosys accounts can
  store more, but 100 accounts is about 100 GiB, or $1.50 a month in R2. The cap on sign-ups is eqosys's
  (round 23f, #8113).
- `/s/<id>.spz` is public to any page (`*` CORS, no credentials) and cached as immutable for a year, which suits a
  file named by its own hash. After a take-down, a shopper's browser may keep its copy. The Worker's own reply isn't
  cached on Cloudflare's edge (no Cache API or cache rule), so a take-down is a 404 right away.
- `/p/<id>` redirects only to its own origin and only for an id in the bucket. `/api/splats/<id>` and `/s/` accept
  only `[0-9a-f]{20}`.
- The page: `?src=` opens any splat URL in the viewer. That is by design, because a seller may host the file on
  their own CDN. A splat that someone else already put online gets a 409 when re-uploaded, so it can't be claimed.
  The capture page can be framed, so a framing page could get a signed-in seller to click "put online" on a splat it
  chose. The only effect is one of that seller's 20 slots holding a file the framer could have uploaded itself. The
  token goes only to the page's own `/api/splats`. Server replies go through the `Hosted` and `Problem` guards.
- The Shopify block escapes the host and the id, uses an id only when it is 20 characters long, and its other two
  settings are a select and a range. Only the store's own theme editor sets any of them.
- `trainer/venue.ts` is a local tool. It runs `colmap` and `brush` through `Bun.spawn` with an argument list, on
  folders the person names, and fetches nothing.
- No secret values are in the app's tracked files. `shopify.app.toml` holds only the public, still-empty
  `client_id`, and `rustybuns.config.ts` binds eqosys and nothing else.

### Still open

Nothing new from this round.

## Round 24, December 16: qcrm

The owner's C tier. One pass by hand, no helper agents, source only, at 18f4a2814. qCRM had never had a round of its own
(round 21 read only its eqosys sign-in). It read every route behind `/api` (`api.ts` and what it calls: `auth.ts`,
`orgs.ts`, `rbac.ts`, `admin.ts`, `me.ts`, `crm.ts`, `sync.ts`, `files.ts`, `webhooks.ts`, `plugins.ts`, `booking.ts`,
`scripts.ts`, `mcp.ts`, `oauth.ts`, `demo.ts`, `scenario.ts`, `directory.ts`, the import and seed routes), the Worker
(`worker.tsx`), the migrations, and the tracked files for secrets. Nothing was deployed or probed.

### Fixed in this round

- **A script run called back into the API as whoever ran that script first** (medium). The run's Worker was kept by
  `<script>:<updated_at>`, and a kept Worker keeps the env it was made with, so its `QCRM` binding carried the first
  runner's cookie or key. An employee (who may run scripts, not delete rows) running a script an admin had run deleted
  rows as the admin, with the admin's name on them. Each run now gets a Worker of its own, as `util/codemode` already
  does.
- **`/api/mcp` skipped the cross-site check** (medium). The MCP route came before `crossSite`, then made its tool calls
  with the caller's cookie and this site as their `Origin`, so the inner check passed too. The session cookie is
  `SameSite=Lax`, which a page on any other `*.qntbr.com` host still gets sent along; a `text/plain` POST from there
  needs no preflight, so it could add a member as admin or delete the org. The MCP POST now goes through `crossSite`.
- **The public lead form overwrote a known contact** (low). Anyone with a form's URL (it sits in a website's HTML) who
  knew a customer's email could change that contact's name, phone and company, so the team would call or text the
  wrong number. A form now only fills in fields the contact doesn't have.
- **Demo orgs' edits to the same row were lost, and any org could take a demo row's id** (low). CRM rows had a global
  primary key, and every demo reads one snapshot whose ids are a counter (`demo-contacts-17`); the first demo to edit a
  row kept it, and every later demo's edit to it answered 200 and saved nothing. Sync lets a client choose an id, so
  any account could do that to the whole demo for good. `0010_org_scoped_ids.sql` keys contacts, companies, deals and
  activities on `(org_id, id)`; every query already named the org, and the one join (insights) matches on it.
- **A webhook could name a private IPv4 address written inside IPv6** (low). `[::ffff:127.0.0.1]` comes out of the URL
  parser as `::ffff:7f00:1`, which `privateHost` didn't read as IPv4. It does now. (Cloudflare's own network doesn't
  route to private space; this is the second wall.)
- **An upload sent without a length was read whole before its size was checked** (low). Up to the request cap, an
  employee could fill the isolate's memory. Files and inbound posts now share `bytesUpTo`, which stops at the cap.

All six are in `test/security-round-24.test.ts`, each failing on the code before.

### Read and kept

- Everything under `/api/orgs/:org` answers 404 to a non-member; the role comes from one table (`rbac.ts`); an API key
  or OAuth token acts only in its own org, with its maker's current role, and can't make keys or orgs or touch the
  account. Keys and tokens are stored as SHA-256.
- OAuth: PKCE S256 only, codes once and ten minutes, refresh rotation with reuse ending the grant, a registered client
  only back to its own https URIs, the consent form takes the cookie from this site only and can't be framed.
- Phone plugins: auth tokens AES-GCM sealed at rest, inbound SMS checked against Twilio's or Plivo's signature over
  the public URL, trial orgs can't connect one; inbound bodies capped at 16 KiB and rate-limited per URL.
- Booking links: only a slot the hours offer, one booking per slot by a unique index, three an hour per address.
- Files: downloads are attachments under a sandbox CSP, and only plain image, PDF and text types keep their type.
- Webhooks: owner only, https out on the internet, no credentials in the URL, signed, never followed on a redirect.
- Scripts: no network, 200 calls, ten seconds, and only the CRM rows and insights to call.
- An activity's `actor_user_id` and a contact's `owner_user_id` are CRM fields a writer may set; the change log keeps
  who really wrote.
- No secret values in tracked files: `rustybuns.config.ts` names 1Password references, `wrangler.jsonc` a dev-only
  string.

### Still open

- **The super admin is whoever holds `SUPER_ADMIN_EMAIL`, proved or not** (owner's call). Account email is off in
  production (`QCRM_MAIL_FROM` unset), so a password account never proves its address: if the owner's account with that
  email doesn't exist (never made, or deleted), the first person to sign up with it sees and joins every org. Requiring
  `emailVerified` closes it but would take super admin away from the owner's own password account. The same question
  as #8113 for eqosys.

## Round 24, December 16: artstewengine, copy-desk, hemyviz, hyperlamp, what-would-fantano-say

The owner's D tier. One pass by hand, no helper agents, source only, at 18f4a2814. Nothing was deployed or probed, and
no secret file was read. It read artstewengine's Worker (`handle.ts`, `auth.ts`, `licenses.ts`, `env.ts`), hemyviz's
local server (`main.ts`, `server.ts`, `scan.ts`, `read.ts`, and the page's HTML writes), hyperlamp's Worker,
what-would-fantano-say's Worker (`api.ts`, `board.ts`, `guard.ts`, `review.ts`, the budget Durable Object, headers), and
each app's tracked files for secrets. copy-desk has no server: it is static assets, and the only thing it takes from
outside is `?lang=`, which only picks among its own bundled JSON; every word goes in through `textContent`.

### Fixed in this round

- **artstewengine: a flood of lease guesses was unthrottled, and each one wrote a row** (low). `POST /lease` is public by
  design (qCRM asks it), and every refused answer bumps the hourly tally in D1, so anyone could run up D1 writes at
  will. Licenses are 24 random bytes, so guessing never pays; the cost was the point. `/lease` now goes through
  `AUTH_LIMIT` keyed `lease:<address>` (10 a minute, apart from the sign-in count); a 429 rides qCRM's last lease
  (`packages/seal`) (`journey.test.ts`).
- **hemyviz: any web page could read the fleet map by rebinding its name to 127.0.0.1** (low). The server listens on
  loopback only but answered any Host, so a page on another site could point its own name at 127.0.0.1 and read
  `/api/fleet` as same-origin: every stack, stage, resource name and URL (no secret values; read.ts never copies them).
  `/api/*` now answers only `localhost`, `*.localhost`, `127.x.x.x` and `[::1]` (`journey.test.ts`).
- **what-would-fantano-say: judging the same thing again rewrote a shared review** (low). A review is kept under a hash
  of the clip or link, hint and title, and `remember` wrote over whatever was there. Sending a shared review's input
  again (a YouTube link and its title are on the card; the numbers are the sender's own) replaced the board card's
  score and words with a new estimate and put it back on a one-day expiry, so it fell off the board the next day. A
  shared review now stays as it was, and the repeat gets that review back (`board.test.ts`).

### Read and kept

- artstewengine: `/do/*` are POSTs behind `crossSite` (Origin, or Sec-Fetch-Site when Origin is `null`); Better Auth's
  routes are never mounted; the only account is `ADMIN_EMAIL`'s (a create hook refuses any other, setup only while there
  is no user) and sign-in also checks the email; sign-in is 10 a minute an address. The engine key leaves only in a
  paid, unrevoked, unlapsed lease. `/health` says up or down only. Strict CSP, `no-store`, no frames. The page's `?e=`
  only picks one of its own messages.
- hemyviz: read-only, GET only, and no prop or attr value leaves except a short `name` and a credential-free `url`; the
  page escapes every string it writes as HTML.
- hyperlamp: the Worker runs only for `/`, and puts an escaped share card from its own list in the head.
- what-would-fantano-say: the review body is capped by length before parsing and clamped field by field; the paid
  call needs Turnstile, a per-address limit and the global daily budget, with the edge cache in front; a YouTube link
  only becomes a fixed oEmbed URL; keep and vote are rate-limited, a review id and post id are pattern-checked, and only
  a review this Worker wrote can be kept. The Worker never sees an eqosys token.
- A signed-out visitor's one vote is per address hash, so someone with many addresses gets many; that's the owner's
  design (#5316), and the board counts signed-in reactions too.
- No secret values in the five apps' tracked files: `.env.schema` holds 1Password references, and the Turnstile key in
  fantano's `wrangler.jsonc` is the public site key.

### Still open

Nothing from this round.

## Round 24, December 16: playground, splat-desktop, terraviz-demo, pwa-example, hello-world

The owner's D tier. One pass by hand, no helper agents, source only, at 18f4a2814. Only TerraViz's Shared Sphere (a
Worker wrapper and a room Durable Object) and Splat Desktop (a desktop host) have a server; the playground, Pocket
Dice (pwa-example) and Hello World ship static assets with no Worker code, so for them this read only what they take
from outside. Nothing was deployed or probed, and no secret file was read.

### Fixed in this round

- **Anyone could lock a TerraViz room, the lobby included, for good** (low, availability). The first socket to bring
  `?teach=<word>` locks the room's lead to that word, and the lock was kept in storage until the teacher pressed Open.
  A stranger who joined the lobby (or any class's room name) with a word and left made it a room nobody could lead,
  for every later visitor, with no one able to open it. The lock now ends when the room is empty: a join that finds
  no one there drops it, which also clears one saved before a restart. A teacher's link carries the word, so their
  next visit locks it again (`sphere.test.ts`).
- **Splat Desktop read its recent-folders file without a guard** (low). `recent.json` in the data dir went to the page
  and into `remember` as whatever it parsed to; a file that wasn't a list made every Open folder a 500 until someone
  deleted it. It now goes through `arr(str(4096), 10, { drop: true })`: a wrong shape reads as none, and only strings
  reach the page (`host.test.ts`).

### Read and kept

- TerraViz's Worker: the room socket is behind `RoomMintGate` (12 new rooms a minute an address), the room name is
  `[a-z0-9-]` up to 32, and every other path goes to TerraViz untouched apart from one script tag in its HTML pages.
  The demo tours are looked up with `Object.hasOwn`.
- TerraViz's room: 100 hands, `Sockets` caps frames at 1 KiB and 40 a second, drags have their own bucket, every
  message goes through `Msg` (numbers bounded, the tour through `tourPath` from round 19), names are cut to 24
  characters and drawn with `textContent`, colours come from the room's own list, and the teacher's word never
  leaves the room. Only the lead steers, sets the dataset or the tour; a taught room's crowd mode and Open are the
  teacher's. A dataset id is looked up in TerraViz's catalog (`loadDataset`'s second argument is an analytics label).
- TerraViz's scripts (`run.ts`, `cloud.ts`) run the clone in the trial's macOS sandbox with dead Cloudflare
  credentials and never deploy.
- Splat Desktop's host: every request is behind the shell's per-launch token and own-origin checks; `/files/` and
  `/api/library/info` resolve inside the open library only and serve scene extensions only; ranges are checked
  against the size; the folder dialog runs a fixed argv; each event stream's watcher closes with it. Listing any
  folder and opening any as the library is the app's purpose, for the person at the window.
- The playground: one static page whose lists come from its own tracked JSON, built with `textContent` and
  properties; `?classic`, `?quality` and `?hud` only pick a look. Its visit beacon is eqosys's, whose caps round 23f
  read.
- Pocket Dice: the history in `localStorage` goes through a guard; `?seed`, `?n`, `?d` are checked against integers
  and the app's lists; the service worker answers same-origin GETs only. Its Play Store key is named in
  `.env.schema` by 1Password reference, passwords reach `keytool` and Bubblewrap by environment, never argv, and the
  keystore file is removed after use. It is written before its `chmod 600`, so for a moment it has the umask's mode
  in `twa-build/`: on the owner's one-user Mac, kept.
- Hello World: no input from outside at all.
- No credential-shaped string in the five apps' tracked files.

### Still open

Nothing from this round.

## Round 24, December 16: splat-rooms, pixel-rag, meshy-studio, brianfloresblitzing, motion-midi

The owner's D tier. One pass by hand, no helper agents, source only, at 18f4a2814. None of the five has Worker code
on the edge: splat-rooms, pixel-rag and motion-midi ship the page alone as Worker assets, brianfloresblitzing is one
static page, and meshy-studio is desktop-only. So the server side is each desktop host: its server actions, its world
socket, meshy-studio's `desktop/host.ts` routes, and the files on disk each one reads. Those hosts sit behind the
shell's per-launch token, Origin check and `127.0.0.1` (see "RustyBuns hosts" above), and a guest let in with a join
passphrase reaches the world's path alone. Nothing was deployed or probed, and no secret file was read.

### Fixed in this round

- **splat-rooms: a scene id of `..` read the folder above the scenes folder** (low). `readScene` checked the id
  against `[\w.-]+`, which `..` and `.` pass, so it read `labels.json`, `occupancy.json` and `structure.json` one
  folder up (`~/Documents` by default). The id is now one plain segment, never `.` or `..` (`scenes.test.ts`).
- **splat-rooms: downloaded scene files went to the page and the round planner unchecked** (low). `labels.json`,
  `occupancy.json` and `structure.json` come from a dataset download, and were cast to their types; one `null` row
  made the whole room list fail. Each now goes through a guard in `src/viewer/scene-files.ts`, a row in the wrong
  shape is left out, and `scripts/scan-level.ts` uses the same guards instead of its own copies (`scenes.test.ts`).
- **meshy-studio: a shared workspace's presets skipped the editor's rules** (low). The host checks a preset saved in
  the editor (a Default, no duplicate prefixes, the prefix's letters, options Meshy takes), but `open()` used any list
  in a workspace's `meshy-presets.json`, a file that's shared and downloaded with the workspace. It's now held to the
  same rules, and the starters stand when it fails (`engine.test.ts`).
- **splat-rooms and motion-midi: an echo world nobody used** (low). Both desktop hosts kept the template's world at
  `/ws`, which sent every frame, any size, to every socket, while their pages talk to the host through server actions
  alone. A guest let in with a join passphrase could use it as an open relay. Both now say `world: false`, as pixel-rag
  does, and the template files are gone (`desktop.test.ts`).

### Read and kept

- Server actions on every desktop host are host-only (guests 403) behind the launch token. pixel-rag's `facesOnHost`
  checks the picture's sides and byte count; `raceOnHost` takes sizes from the page's own chips, and `SharedIndex`
  refuses an index past 1 GiB. motion-midi's `bounceOnHost` renders only the bundled demo song, and both engines clamp
  unison to 8.
- meshy-studio's host: the Meshy and Gemini keys live in the data dir at mode 600, never in a workspace or any reply
  (`/api/status` says only whether there's one). Every credit spend goes through the batch cap and the real balance on
  the host, not only in the UI. Ledger rows from a workspace are checked by `validJob` and `validConcept` before any
  path is used, and downloads land through `inside()`. A workspace's engine sync folder waits for a confirmation on
  this computer. Uploads are capped at 50 MB, read in chunks, and named by `basename` with an image or prompt extension
  under a `cleanFolder` folder. `/api/fs/list` lists any folder, which is the folder picker's job, on the host's own
  page only. A redo's file must already be in the picture queue.
- brianfloresblitzing: its numbers are written into the page; its menu reads the one rate it takes through a guard.
  It fetches nothing but Google Fonts.
- No credential-shaped strings in the five apps' tracked files; their configs name no secrets.

### Still open

Nothing new from this round. Not read: the native crates (`native/`), Blender's `cleanup.py` and the room-baking
scripts under `splat-rooms/rooms/`, which run by hand on the owner's own files.
