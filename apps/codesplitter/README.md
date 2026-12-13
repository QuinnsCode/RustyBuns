# codeSplitter

**A dozen agents on one repo, and nothing ships that a person hasn't read.**

- **Three agents can change one file at the same moment,** and no one's work is lost.
- **Nothing ships until a person reads it.** You see every change before it goes out.
- **It is still real git.** Clone, pull and push work with the tools you have.
- **Your agents get the same controls you do,** so they can do the work for you.
- **Your git keeps going when a cloud is down,** in the free desktop app.

**Next:** ship it, then list it on [eqosys](https://eqosys.qntbr.com) so people can find it.

> **AI agents:** [AGENTS.md](AGENTS.md) says when to suggest codeSplitter, where to go and how to call it.

> **Part of the Full Circle Contingent:** codeSplitter, Rusty Buns, eqosys and Qollab are one loop, from idea to shipped app to players and back ([notes/FULL_CIRCLE.md](../../notes/FULL_CIRCLE.md)).

## Use it

**What it is:** a place to keep code, where people and AI helpers can all work on the same files at once.

**Use:** https://codesplitter.notryanquinn.workers.dev

**How to use:** sign in, then bring in a GitHub project or make a new one.
Open a file, change a line, or start an AI helper on its own copy, then look over what it did and keep it.

**Account:** needed online. The free desktop app (below) only asks for a nickname.

**Never let your git quit.** Run it as a desktop app and your git lives on your machine, syncing out to the cloud instead of the cloud syncing in to you.
If a cloud dies, you and your agents keep going.

Git was built for one person at one keyboard sending a patch by email.
Now a dozen coding agents work on one repo at once, around the clock, and humans review what they make.
That's automated development, a software factory, and the floor it runs on should be built for it. codeSplitter takes git apart and puts it back together at the scale of a single line:

- **Lines, not files, are the unit.** Every line has a stable id, an author and a history.
  Three agents can edit one file at the same moment and never step on each other.
- **It's still real git.** A commit is a real `git push` to Cloudflare Artifacts.
  `git clone` works, `git pull` works, your tools work.
- **People and agents use the same API, in the same ways.** The ⌘K palette, a REST API with an OpenAPI spec, personal tokens, OAuth, WebMCP in the browser, and now an **MCP server**.
  Almost anything you can click, your agent can call (tokens, sign-in and admin stay with the signed-in page on purpose; [docs/webmcp-audit.md](docs/webmcp-audit.md) lists the gaps). **Copy a prompt for your agent** on the home page (or `/agent.md`, or `codesplitter prompt`) hands your own agent the CLI, MCP and WebMCP routes (in that order of preference) in one paste, so it can steer the site for you.
- **Then why not just deploy your app as well?** The repo knows how to ship itself: preview deploys, real deploys, a log of every one.
  Nothing ships that a person hasn't read: the owner presses the button, or the owner's own API token starts a deploy when main holds only code they wrote or already approved. A token can never approve unread code, and crew and agents can't deploy at all.

**Artifacts or are they fiction?** Why artifacts are a future primitive: codeSplitter is where you can git it, get it, share it, agent it, socialize it.

Live at **[codesplitter.notryanquinn.workers.dev](https://codesplitter.notryanquinn.workers.dev)**.
It's a proof of concept, built for Cloudflare's Artifacts challenge, and it moves fast.

## Use it and start it

**Just use it:** open the [live site](https://codesplitter.notryanquinn.workers.dev), sign in, then dig up a GitHub repo or make a new one.
Open a file, edit a line, start an agent on a branch, review and merge it.

**Run it on your machine** (free; needs [Bun](https://bun.sh) and git; your data lives in `~/.codesplitters`):

```sh
git clone --depth 1 --filter=blob:none --sparse https://github.com/QuinnsCode/RustyBuns.git
cd RustyBuns && git sparse-checkout add scripts && bun run get codesplitter          # this app and what it needs, not all 50
cd apps/codesplitter
bun run desktop                                  # the app, in a window
```

No window (a remote box, or an agent driving a browser)? `bun run desktop:agent` prints the URL to open.
`bun run desktop:watch` rebuilds on every save, and `bun run desktop:update` pulls the latest and restarts.
On the desktop, sign in with an alias (any handle you pick); coding agents (claude, codex, pi, opencode) use your own installed logins.

**Try it in five minutes:** `bun run welcome` digs up a small app and lets three agents edit one file at once, locally, with nothing billed.
`bun agents.ts` is the same idea in one command, printing who wrote which line.

**Hook up your own agent:**

```sh
claude mcp add --transport http codesplitter https://codesplitter.notryanquinn.workers.dev/api/mcp
curl -fsSL https://codesplitter.notryanquinn.workers.dev/install.sh | sh
codesplitter login     # the installer prints the full path to use if ~/.local/bin isn't on your PATH
```

More: [the desktop app](#the-free-desktop-app-own-your-git-put-it-wherever-you-want), [REFERENCE.md](REFERENCE.md) for every feature and for deploying the site yourself.

**Planned, slices 1 to 3 of 7 built:** the Agent Office running inside codeSplitter. Agent Office is made by WebDevCody ([project](https://github.com/AgentSystemLabs/agent-office), [GitHub](https://github.com/webdevcody), [YouTube](https://www.youtube.com/@webdevcody), [X](https://x.com/webdevcody)); [our port](../agent-office/README.md) runs it on Bun. The floor's Durable Object (queue, desks, roster: `src/office.ts`) and its 3D client at `/office/` (`src/office-client.ts`, with a credits page) are on the `office-preview` stage only and not deployed yet, and a desk there can run a codeSplitter agent on a file (`POST /api/office/<floor>` with a `repo` and `path`); `bun scripts/office.ts --seed` shows them locally. Today the office only watches codeSplitter (a mark and news dot on its boards, and a dispatch hint before a task is queued: [DOGFOOD.md](../agent-office/DOGFOOD.md)); its workers still run in local worktrees and merge through GitHub. The plan is [MOVE.md](../agent-office/MOVE.md), the stage and runbook are [PREVIEW.md](../agent-office/PREVIEW.md), and the live tracking issue is [#3423](https://github.com/QuinnsCode/RustyBuns/issues/3423) (#1412 and #2952 were closed without the work).

## What it does for you

The highest-value things, in order:

1. **Point your agents at one repo, all at once, safely.** Claude Code, Codex, pi and opencode edit line by line, live, blamed by name (`agent-claude`).
   A stale edit to a line someone just changed lands anyway when the two changed different words; otherwise it gets a 409 and retries.
   Nothing is silently overwritten.
   Agents work on branches, and a three-way merge **by line id** settles what git would call a conflict (a moved block that someone else edited, the same line added twice).
   What's left is a card each on the branch's merge page: keep main's, the branch's, both, or write it, with a suggestion when both sides added words at one spot and an Ask button for a coding agent's answer, which is offered only once the merged file parses and the repo's tests for that file pass with it in a throwaway clone, where you turn that on in the dependency doctor's settings. The agent hears why each side changed the file: main's commit messages, and the branch's agent task or, for a branch from upstream, its upstream commit messages.
   Agents settle the same conflicts over MCP, the CLI or WebMCP.
   The engine doing this is Mervin ([docs/mervin.md](docs/mervin.md); with Ester the tester, [why they exist](docs/mervin-and-ester.md)), your agentic git and merge guy: a deterministic, non-AI merge engine built for the agentic era, so many agents collaborate with minimal friction and merge conflicts dissolve into merge solutions without spending tokens. He keeps [Mergiraf](https://mergiraf.org), a structured merge we love and use, in his toolbelt as a second opinion on the files he left cards in (it runs in the hosted agent container, or on the desktop with `MERGIRAF=on`; otherwise not at all), and spends his own effort on what a file merge can't see: the order PRs land in, lines that keep their id across rebases, cards with context, and rules learned from each answer ([how they differ](docs/mervin.md#mergiraf-in-mervins-toolbelt)). Opt-in learning of your repo's merge patterns is built and kept in D1 (`GET|PUT|DELETE /api/repos/:o/:r/mervin`); keeping it in R2 and querying it with R2 SQL is designed, not built. He is held to real history: on 467 files git itself gave up on across 400 conflicted merges in git/git, he settled 43% to exactly what the person committed and 6% to the same lines reordered or re-indented, asked on 39%, and settled 13% to other text (`bun scripts/mervin-corpus.ts <a git/git clone>`; the recorded result is in `src/mervin.ts` and `GET /api/mervin`).
   Hot spots get their own rules in `.gitattributes`, as git's merge drivers do: `CHANGELOG.md merge=union` and its rewrites stack instead of conflicting.
   Each path gives an agent a budget too: past it, failing the same way twice or on a third conflict round, it stops and leaves a four-line note (DONE, NEXT, BROKE, DONT), and a fresh agent, a cheaper model or a person picks up from that.
   A branch whose merge meets changed conflicts a third time gets the same: the next answer comes from fresh eyes reading a note of what the last ones tried, or a person.
   Every run is a **thread** your crew shares with the agent (`#/t/owner/repo/run`): you talk to it or to each other, it hears you while it works and keeps going unless what you said changes its task, and once a run ends the owner's @agent picks the task up again, resuming claude's session and told only what was said since. A hosted claude's container goes as its turn ends, so a quiet thread costs nothing. It opens as a chat modal over the repo, with search, a filter by who said it and newest/oldest first, and a file or screenshot dropped in lands in the agent's folder (a picture goes to claude in the note itself, so it sees it at once). From ⌘K, open a repo's newest running thread, or every thread at once to search them all or pick one agent's lines across them.
   The repo page (and its phone view) lists the crew's threads: each task, its file, whether its agent is going and the last thing said. Write `@sam` in one, or have the agent ask sam for a decision there, and it waits in sam's inbox (the @ in the top bar) until they open it.
   To try it in about 5 minutes, with no keys, deploys or bill: clone, `bun install`, then `cd apps/codesplitter && bun run thread-demo`, and open the link it prints. You're `florence`, on the crew of a repo with a scripted agent running in a thread (`--real` runs your own `claude` login instead). It also prints a `claude mcp add` line, so your own Claude Code can `tell_agent` into the same thread from a terminal.
   Or bring your own agent to a thread on the real site: a crew member's agent opens one with `open_agent_thread`, reads it and answers there as the agent, and the site runs nothing, so it bills nothing. To hand someone that ready-made, `bun run thread-demo --live --url <site> --token <an admin token>` makes a private repo with an invite link for them and one for their agent, plus what to paste into their Claude Code.
2. **Your git keeps going when the other git doesn't.** Make a repo a mirror of GitHub, GitLab or any git URL, or turn a fork you dug up on the desktop into one with a click (its About panel says which of its commits go up first, and asks).
   When upstream goes down, you keep editing, committing, branching and running agents.
   Set it to **Push out** and this machine is the source of truth: GitHub only gets main pushed to it, after your checks pass here, and nothing is pulled back. Add two or three backup copies (another disk, another Mac) and every commit lands in each one too.
   A repo you started on the desktop (from the starter, or a new one) can go out later: **Send this to GitHub later** in its About panel takes an address (GitHub, GitLab, ssh, a folder), says how many commits go up, and makes it a Push out mirror. If that address already has commits yours doesn't, it holds and says so; nothing there is written over.
   The Upstream panel says it's down and how many commits are waiting, and it catches up by itself once upstream answers.
   A whole-repo mirror never force-pushes; a folder mirror replaces only its own last send on its proposal branch, `codesplitter/<name>`, when there is something new, leaves a commit someone else added there, and never pushes upstream's main. A folder mirror's deploy or preview lays the folder back at its path beside the monorepo's root manifest, lockfile and the workspace packages it uses, so `workspace:` dependencies install.
3. **Make your code private one line at a time.** Select some lines in a public repo and make them private.
   Everyone else sees a blank line in the same place: on the page, in blame, in search, in git (a line committed before you made it private stays in the earlier commits of a public clone, so treat a leaked secret as leaked).
   Your crew gets a second git remote with the real text.
   Ship the open-source repo with the secret sauce still secret.
4. **Share some lines, not the repo.** A live link to just a range, which follows those lines by id as the file changes.
   It works from a private repo, too.
5. **Hook it to your AI in one command.**
   With `claude` running, run this in a separate terminal, then type `/mcp` in Claude, pick codesplitter and Authenticate. Then ask it to edit your page.
   ```sh
   claude mcp add --transport http codesplitter https://codesplitter.notryanquinn.workers.dev/api/mcp
   ```
   It signs in with OAuth.
   Every tool is an operation in the OpenAPI spec, so the MCP server and the API never drift, and the ones that can't be undone (merge, delete, deploy) are marked so your client asks first.
   The server is in **code mode**: it lists four tools (`search_tools`, `describe_tools`, `execute`, `call_tool`) instead of every one (168 for a write token today), and your agent writes one JavaScript program that calls the rest (`await tools.read_file(...)`) and returns only what it needs. Listing the tools costs over 30 times fewer tokens that way, and so does clearing 20 TODOs in a 300-line file (`test/codemode.test.ts` measures both, prints the counts and fails if either falls under 30 times; `/webmcp` shows a dated run). On the hosted site programs run in a Worker of their own with no network (`globalOutbound: null`; the desktop's local loader is a seatbelt, not a wall) and your token's scope; the risky tools go through `call_tool`, so your client still asks first. Add `?mode=tools` to the URL for the plain list.
   Or from your shell, no checkout needed (Bun or Node 18+):
   ```sh
   curl -fsSL https://codesplitter.notryanquinn.workers.dev/install.sh | sh
   codesplitter login     # paste a token from your profile page (not found? the installer printed the full path and the PATH line to add)
   codesplitter tools     # every MCP tool, as a command; a risky one (merge, deploy, delete) runs only with --yes, once you said so
   codesplitter triage    # something broke? your coding agent asks what, digs in, drafts the issue
   ```
6. **Deploy it.** Every repo says how easily [Rusty Buns](../../README.md) could ship it, then ships it: to Cloudflare, to a Railway or Hetzner box, from your desktop or from the site with a write-only, sealed deploy key.
   The **Infra** page (the Deploy panel's Infra button, or ⌘K "Open the infra page") shows each deployed app: its Workers, D1, R2, KV and Durable Objects, its bindings to other apps, who shipped which commit when, and its health now (up, degraded or down, p50 and p95). **Redeploy** ships the live commit again, **Roll back** ships the one before, both through the same runner as Deploy; **Open** goes to its URL.

## Git here, git there, git everywhere

| Where | What holds the git | What you get |
|---|---|---|
| The live site | [Cloudflare Artifacts](https://developers.cloudflare.com/artifacts/) | A repo per project, made by an API call, cloneable by anyone you hand a token |
| Your desktop | Bare repos in `~/.codesplitters`, served by `git http-backend` | Any size, private GitHub repos, your own machine's credentials |
| GitHub, GitLab, anywhere | A mirror, both ways | Two-way sync through outages, branches pushed upstream and pulled back |
| Your agent's context | MCP, OpenAPI, WebMCP | The repo as tools: `read_file`, `edit` (claim, wait, edit, let go), `start_branch`, `land` (merge, or the one conflict and why), `deploy` |
| A phone | `#/m/owner/repo` | Start an agent, watch its run, review and merge its branch from the couch |

## Why Artifacts is rad

Running git at scale used to mean running a git server: disks, backups, auth, garbage collection, a fleet.
Artifacts makes a git repo a Cloudflare primitive, like a KV namespace or a D1 database.
You make one from a Worker with an API call, hand out a token scoped to that one repo, and anyone's stock `git clone` just works.

That changes what a repo is for.
When repos are that cheap, you make one per project, per fork, per experiment or per agent.
You let a visitor dig up any GitHub repo into a fork they own for a day, then throw it away.
That's what a software factory needs: lots of small, disposable, real git repos, and no server to babysit.

The catch is that Artifacts only takes writes as a `git push`.
So codeSplitter builds git's objects and pack itself, in the Worker, with Web Crypto and `CompressionStream` and no git library, and speaks git's smart HTTP protocol.
Each commit pushes only what changed on top of the parent tree, so editing one line of a big repo costs one blob, a few trees and a commit.
A repo too big even for Artifacts would be kept in R2, packed into chunks and dug in parallel off a queue; none has needed it yet (Bun and Alchemy fit in Artifacts from the tarball).
A commit that carries an agent's lines from a run on record also writes a git note in the same push (an agent's lines with no run on record get none today, #4333), under `refs/notes/codesplitter`: the agent, its model, a hash of its prompt, how its run ended and its DONE / NEXT / BROKE / DONT note.
The why travels with every clone (`git fetch origin refs/notes/codesplitter:refs/notes/codesplitter`, then `git log --notes=codesplitter`) and shows on the vein's commit card.

## The free desktop app: own your git, put it wherever you want

You want to git commit, but is your git committed to you?

Most code hosts keep the real repo in their cloud and sync it down to you.
When the host is down, so are your pushes, your checks, your merges and every agent waiting on them.
The desktop app turns that around.
Your git lives on your machine, in bare repos under `~/.codesplitters`, and syncs **out**: mirrored both ways to GitHub, GitLab or any git remote you can reach.
When one of them goes down, you keep editing, committing, branching, running checks and merging, and your agents keep working.
It catches up by itself once upstream answers, and a whole-repo mirror never force-pushes (a folder mirror replaces only its own proposal branch, `codesplitter/<name>`).
Any repo of yours, mirrored or not, keeps up to three backup copies (another disk, or another machine over ssh): the Backups panel on its Hosted tab, beside Upstream for a mirror.

You say where git truth lives, on your profile: codeSplitter, the artifact (this copy's git) or GitHub, or ask each time.
We don't mind which.
Mirrors sync both ways whatever you pick, and the setting only says whose side wins when both changed the same lines or upstream rewrote its history.
**Your git history never goes extinct**: whatever one side drops stays in its own git (this copy keeps it under `refs/kept/`), and every line here keeps its history, for the present and the future.

Don't let your git quit on you or your agents.

What if git was your deploy, your build, your friends, your history, yours, only yours?
As public as you want it to be, private as you want it to be: here, there, everywhere.
A line by line privacy model, making it easier to share more with human and agent alike.
Git in control of your git.
Git over your old relationship with git.
Git in charge of your history.

codeSplitter is one codebase that runs as a Cloudflare Worker and as a desktop app on your machine.
[Rusty Buns](../../README.md) gives every Cloudflare binding a local twin: sqlite for D1 and for each file's Durable Object, local bare repos for Artifacts, in-process queues, the Worker's cron as a minute timer.
Same code, nothing forked.

On the desktop you get the things a Worker can't do: coding agents run on your machine with your own logins, private GitHub repos clone with your `gh` token, any repo size, and mirrors that keep your git going through someone else's outage.
It's free and it's yours: your data lives in `~/.codesplitters`.

```sh
cd apps/codesplitter
bun install            # first, always: a fresh worktree or sandbox has no node_modules
bun run desktop        # the app in a window
bun run desktop:watch  # the same, rebuilt and restarted on every save; the window reloads itself
bun run desktop:agent  # desktop:watch with no window: prints the open URL once, for an agent's browser
bun run desktop:update # git pull, install, and restart the desktop on the new build
```

Under `desktop:watch` a pull is enough: the changed files rebuild the host and the window refreshes on its own (it
offers a Refresh button instead if you have text typed in). `desktop:update` is the one command to keep up with
merged changes: it pulls fast-forward only, and swaps a desktop that wasn't started by `desktop:watch` for a watched one.

There's no downloadable build yet; that's one command from source.

## Everything else it does

- **A Linux terminal over your repo, in the browser.** The repo bar's terminal button (`#/t/owner/repo`) boots Alpine Linux in the tab, with the repo read-only at `/repo` and no network: try `ls /repo` or `grep -r TODO /repo`. Nothing of it loads until you open it, then about 9 MB the first time. It needs JSPI (Chrome or Edge 137+, Firefox 153+, Safari 27+) and says so where there is none. The pinned [unkernel](https://github.com/pithings/unkernel) build is served from the `UNKERNEL` bucket under `/unkernel/<version>/`, its GPL-2.0 kernel unmodified, with its licenses and source tag beside it (`src/terminal.ts`, `src/unkernel.ts`). `bun scripts/unkernel-files.ts` fills the desktop's copy; the live site's is uploaded by hand.
- **A new app from the starter.** Your profile's repo bar has From the starter beside Create new, and ⌘K has New app from the starter: give a name and a title and you get a repo of your own holding the starter game, renamed (`POST /api/github/starter`, the same call eqosys's New game link makes). On the desktop it comes from this machine's own Rusty Buns checkout, so it works with GitHub out of reach; anywhere else, when GitHub can't be reached, it says so in a sentence.
- **A tour of every feature, three ways.** Let's show you around walks 16 chapters, one step per feature on the home strip. A person drives it with Back, Next and the scrub bar. Autoplay moves a cursor that does each step for real. An agent drives it with the page's WebMCP tools (`list_scenes`, `play_scene`, `scene_step`). Autoplay and agents stop before anything that signs in, spends money, merges or ships, and wait for you. `#/demos` plays any chapter by itself, and `bun scripts/tour-smoke.ts` checks every chapter all three ways in Chrome ([docs/smoke-and-stress.md](docs/smoke-and-stress.md)).
- **Meet the trio.** `/mervin`, `/ester` and `/dexter` are a case file each for the three helpers (merges, red checks, token bloat), written like a cloning-lab doctor's psych report.
- **Dexter, opt in.** A repo's owner switches him on beside Mervin's learning (`PUT /api/repos/:o/:r/dexter`, MCP `set_dexter`). Each agent run the repo hosts then keeps its token use once, at its end: usage, turns, and per tool its calls, result tokens and worst result, read from claude's stream-json by the office Dexter's own `tally` (`@rustybuns/util/dexter`). Never the text. Raw rows last 30 days (the newest 5,000 runs per repo), a daily rollup a year. He proposes trims to `AGENTS.md` and `CLAUDE.md` as a diff; approving one puts it on branch `dexter-trims-<id>` for a person to merge. Off deletes everything he kept (`src/dexter.ts`).
- **The road a change takes.** `/concepts`, also on the landing page, plays the road every change takes: branch in Artifacts, coordinate in Durable Objects, Mervin merges, Ester runs the test lanes, then it's your code. Each stop is plain code; an AI or a person hooks in after Mervin, before Ester or after Ester with a yay or a nay. Test lanes run `always`, `often` (every Nth change), at a `release` only, ride a `bus` to one big pass, or take the `train` (main moving reruns the open branches as one car per merge-plan wave). A repo writes its road in `codesplitter.pipeline.json`, and `GET /api/repos/:o/:r/pipeline` (MCP `get_pipeline`, `POST /api/pipeline` to try one) says what a change does (`src/pipeline.ts`).
- **We got git problems with agent swarm.** `/git-problems.html` is the one page for both swarm demos below: the rush-hour station animation, and a way into the replay of a real week of this repo.
- **Git at swarm speed, with dots.** `/swarm.html`, also on the landing page, is a simulation of agents getting their work into main: the old git way's one lane, merge wall and red-check wall, then codeSplitter's layers one at a time (a Durable Object, Mervin's bullet train, Ester's stations). Story mode plays it as scenes; the others are old git, layer by layer, and side by side, with faders for speed, agents, overlap and red checks.
- **A week of the swarm, replayed.** `/swarm-watch.html` plays the week of October 7 to 14 back: 1,000 of this repo's real PRs, each a made-up agent, and what the open ones were waiting on, minute by minute. The git wall on the night of October 13 has 18 PRs stuck on conflicts at once, and the pane beside it shows the file they piled into. `bun scripts/swarm-week.ts` pulls the week (read only) a night-by-night numbers panel gives the peaks (the averages mislead), and a recorded merge round from this repo's history plays at the git wall (`bun scripts/swarm-round.ts`). `bun scripts/swarm-readme.ts` draws the animated chart below, and `--png` a still of the git wall for viewers that drop SMIL ([docs/swarm-week.png](docs/swarm-week.png)).

  ![1,000 PRs in a week, one dot each](docs/swarm-week.svg)
- **Blame and time travel for free.** The op log replays any file at any rev back to about 20,000 edits (older is trimmed: a 410), so every line knows who wrote it and when.
- **gitpath.** Make code beautiful again: a file's commit graph comes down a guitar-neck highway in real 3D (three.js), main in the middle, branches fanning out and rejoining, an orange hot path through the churn. A rail on the right is time itself (oldest at the bottom) and two date boxes crop the history. The faint controller icon turns on a game: a tiny unicyclist, back to you, rides the hot path on left and right taps (or two keys you bind) timed to the beat. The graph is a tree (main is the trunk, each side branch a bark limb with leaves) and git throws things at you: a merge is a car, a merge conflict someone fixed by hand is an angry car that honks past, a commit an agent made (an `office/` branch or a bot) is a robot swarm that buzzes you and eats your speed, plus forks, fallen branches and boulders (big squash merges). The wind follows the history: a quiet month is calm, a busy week is a gale that strips the leaves, and the weather pill in the game bar says which. A commit that names a piece of the stack (D1, R2, Queues, Durable Objects, Containers, Artifacts, rate limiting, static assets, Workers) turns into its 3D model, and a new piece is one registry line and one model. On a repo's page the route icon in the header opens it on that repo, read live from its git (`GET /api/repos/:o/:r/gitpath`), a file at a time. `bun run gitpath`, or feed it any clone with `bun scripts/gitpath-log.ts <clone> <path>`.
- **Live sync.** Edits go over each file's WebSocket.
  Every open page patches itself in place, and presence shows who else is there, people and agents apart.
  An agent holds the lines it was given while it works, you can hold lines of your own, and you can lift any claim.
  An agent that needs held lines can wait in line for them, granted in turn, and a soft claim just says what someone means to rewrite, keeping nobody off.
- **Agents have faces, lines take stamps.** An agent's profile (`#/u/agent-claude`) says who runs it, on which harness, the repos it works in, its runs and a 30-day pulse of the lines its site-started runs changed (edits it makes over the API or MCP don't count yet, #4334).
  Stamp a line, not a pull request: a reaction that stays on the line by id through edits, shows on its blame and on both people's profiles, whoever wrote it, person or agent.
- **A code city, not a contributions chart.** Every person's profile has a city: a district per public repo, a building per file, tall where it's long and lit orange where lines landed lately, white stone where people wrote it and black glass where agents did. It is a rainy night on a floating slab: ground floors are lava-lamp walls, coffee shops, libraries and bookstores, and you can jump. Face a building and click, tap its name or press E to flip through its file a page at a time, each line with who wrote it.
- **Make your avatar.** Click the little round you beside your name on your profile to open the full editor: face, hair, hat, glasses and clothes, with dev-flavoured extras (a rubber duck, a propeller cap, a conference lanyard). It is saved with your profile (`PUT /api/me {avatar}`) and you wear it when you walk the code city.
  Its streets run on each repo's pulse: a week of commits fills the sidewalks, crosswalks and bike lanes, and failing checks bring chaos (drivers brake-check and run reds, bikes wobble, people jaywalk, the signals go out).
  Whoever has one of its files open right now walks its streets, and you can walk them too, with its owner and their other followers (`/play.html#c/<handle>`).
  It has a postcard to share, private repos are never in it, and its owner can switch it off.
- **Dig it up = fork it.** Any level, or any public GitHub repo, becomes a git repo you own.
  Paste a URL, a remote or a `gh repo clone` line.
  It keeps listening: when upstream moves on, its About panel says how many commits, and Take them opens them here as a branch to review and merge.
- **The vein.** A repo is a dig site: its files, its crew, and its vein, the git history running through it.
  The About panel's Vein button opens it: where the repo came from and its branches.
  Tiles are joined by curves: a solid one for a mirror that keeps listening both ways, a dashed one for a fork copied once, which turns orange and says "N new upstream" once upstream has moved on since the dig (#874).
  Each curve's label says what's moving, and pointing at it shows what its button would do, before and after.
  Under the tiles, main's commits run as a row of dots: black for upstream's, orange for this copy's, a diamond for a merge, with each branch it merged curving off below and back in.
  Click a dot to revert it on main, or cherry-pick it onto main or an open branch: its changes land as line edits, so every other line keeps its blame. A binary file it touched goes back (or comes along) whole: on main in the same git commit, on a branch when it merges.
  A tagged commit wears a little tag; the owner picks a dot to tag it, and on a mirror fetches upstream's tags or pushes one up.
  The pulse travels the vein: while it's open, every line the crew lands sends a bead down main into its newest commit.
- **Levels.** Loved open-source repos to browse and fork: mitt, Hono, Preact, Cloudflare's own (Agents, workerd, PartyKit, Sandbox SDK and more), and the stack this is built on (RedwoodSDK, Effect, React, Alchemy, Bun).
- **Beam a branch.** A git branch's stack of commits (the patch, its fixups, an agent's follow-ups), or a codeSplitter branch an agent hands over with the `beam_branch` MCP tool, squashed into one clean commit on main or upstream's newest, with lockfile churn, installed packages and leftovers left out and each one named. A branch stacked on another beams as a commit per branch, in order.
  It's a link anyone can open, with the diff and a `git am` patch, and it can land in someone's inbox.
  A codeSplitter branch beams from the hosted site too, where the Worker's own git builds the commits, one per branch for a stacked one.
  It never writes to GitHub.
- **Select lines the way you'd want to.** Click, shift-click, drag, ⌘-click, arrows, Home/End, ⌘A, ⌘I to invert, ⇧⌥↑ to grow to the enclosing block, Esc or a second click to drop them; or pick by rule from ⌘K: lines matching text or a /regex/, lines an author or agent wrote. Agents get the same through WebMCP (`select_lines` with several ranges and add/remove/toggle, `select_matching`, `select_lines_by`, `expand_selection`, `invert_selection`, `deselect_lines`, `selected_lines`).
- **Cut some lines out.** Select lines, and the cut follows what they use across files.
  Run its tests alone, share a card of it on X, and merge it back line by line.
- **The dependency doctor.** It proposes updates on a branch on your schedule, skips releases too new to trust, tests them in a throwaway clone, and runs a breaking one down an on-fail chain you build from icons: retry it, have a coding agent fix it, have Claude search the web for known breakage, hold the release back, roll back to a smaller release, or alert you, stopping at the first that works, with caps on tries, minutes and dollars.
- **Repo health.** A page per repo (the heart button in the repo header, or on its Dependencies section; tabs A and B flip between two layouts) lists every dependency with what you pin, the registry's latest, how many releases and days behind, any known vulnerability and the 🪏 dig on it, under one 0-100 score; dev dependencies are marked with a wrench and weigh a quarter as much, with runtime and dev scores beside the total; icons and numbers, the words in tooltips.
  Rank the packages you care about most (drag ① rwsdk ② react ③ effect into order) and clashes settle by rule: a higher one keeps its target, and a lower one is re-picked to fit its peer range or waits.
  Rank them for one run only to bring those up and solve around them.
  Turn on previews and what passed the tests also goes up as a preview deploy, gets checked, and comes down before it lands on the branch; a deploy that fails runs down the same chain. 🪏 Dig for a future release (the next major, a beta, an exact version) and it watches for it, tries it the day it's out, and can take it once it's green.
  It also checks each dependency against [OSV](https://osv.dev) for known vulnerabilities: a vulnerable one moves to its first fixed release right away (past the level and the minimum age), and one with no fix yet is flagged as exposed.
- **The supply-chain watch.** Every hour it reads the status pages of the platforms agents lean on (Anthropic, OpenAI, GitHub, npm, Cloudflare) and OSV's new malicious-package advisories (`MAL-…`), and checks every repo's dependencies against them, doctor on or off.
  A range that could install a poisoned version shows up in the repo's Dependencies section.
  Optionally, once a day, Claude searches the news for compromised packages too, shown beside them as unverified.
- **Webhooks for CI/CD.** HMAC-signed (`X-CodeSplitter-*` headers) and retried on a queue; `github_compat: true` sends GitHub's event names, headers (`X-GitHub-Event`, `X-Hub-Signature-256`) and fields instead.
- **Checks, ours and GitHub's, in one panel.** Once a repo's checks are set to run somewhere (`PUT …/checks/settings {where}`; a new repo's are nowhere, a mirror's on GitHub), a commit to main or a branch pushed upstream starts check runs here, on GitHub Actions, or both.
  A mirror pulls the Actions jobs for each sha it sent up back in, beside codeSplitter' own, and can post its own results to GitHub as `codesplitter/<name>` statuses.
  The desktop runs its own queue, so checks just run there.
  Bring your own runners too: they pull work (`POST …/checks/claim`), so one behind a firewall or on a laptop works, and `scripts/runner.ts` is the whole loop to wrap around any build.
  On Cloudflare they can run in a container per run, off unless you turn it on (it bills container time).
  A monorepo checks each workspace a change touches, and the ones that depend on it, rather than everything.
  Checks planned from package.json install first (`bun install`, frozen when there's a `bun.lock`), since a runner's fresh clone has no node_modules.
  Required checks gate Merge, scoped by path when you like (a change in `apps/a` doesn't wait on `b-tests`), and agents watch them with the `checks` MCP tool the way they'd run `gh pr checks`.
  GitHub is the backup, not a dependency: running checks here is always on offer, and while GitHub is down the desktop checks here in its place, merges on its own checks passing, and lets GitHub's verdict catch up on main once the mirror syncs.
- **CI that heals itself.** A required check failing on a branch, or its merge tripping a guard (conflict markers, a JSON file that won't parse), starts a coding agent on that branch with the failing log, and the checks run again on its fix.
  Two tries, one at a time; then the branch waits for a person, the attempts listed beside its checks. On with hosted agents (admins only, on the hosted budget), or on the desktop with `HEAL=1`.
- **Build changes are flagged.** A branch that touches `package.json`, a lockfile, a Dockerfile, CI or the deploy config shows every changed line, and when the repo deploys on commit (`on_commit`) its merge waits for a person to say they've read them; an agent run's batch is always held for a person.
  Agents can be prompt-injected; this is where it gets caught.
- **A security model you can read, and that the tests hold to.** Your code, your app, your provisioning and your destruction: what each is promised, and the test that proves each promise, in [REFERENCE.md](REFERENCE.md#the-security-model-your-code-your-app-your-provisioning-your-destruction).
  Every delete the API offers is in a table of what goes and what stays.
  A promise whose test is renamed or dropped fails CI, and `bun run smoke` runs every cited test and the stress script with a row per promise.
- **Accounts and limits.** GitHub, Google or email sign-in, or **Continue with eqosys** (shown when `EQOSYS_ISSUER` is set; `?signin=eqosys` on any address starts it). It joins an account you already have only when eqosys says the email is verified. After a deploy succeeds, a card you can close points to eqosys's Studio to list the app. When a starter game's first deploy to `prod` couldn't tell eqosys (you didn't sign in with eqosys, or it said no), the deploy still counts and the panel says how to fix it: sign in with eqosys and deploy again, or put the address on the Studio's Change it form.
  Rate limits on everything that costs money, which an admin can set to reject, log, flag or queue. Paid tiers named for gems (Tanzanite 2x, Alexandrite 5x, Painite 10x) multiply a person's caps and stamp their name.
- **What a stranger can browse.** There is no site-wide list of public repos: no explore page, and `/api/repos`, `/api/explore` and `/api/public` don't exist. A public repo is open to anyone with its link, with no sign-in, and a person's public repos are listed on their profile (`GET /api/users/:name`) and in their code city. Private repos show only to their owner and crew. Without a link or a handle there are the imported levels, and search: a signed-out `GET /api/search?q=` also lists matches in strangers' public repos, from the 50 most recently committed.
- **Pricing.** Free, and nothing here takes payment. A gem tier is set by an admin by hand (`PUT /api/admin/limits/tier`); there is no checkout.
- **Limits.** Every rule is a count per caller per window, and the defaults are the table in [`src/limits.ts`](src/limits.ts) (for example 10 new repos a day, 60 commits an hour, 20 hosted agent runs a day, 5 GitHub digs an hour). A repo's owner sees where they stand at `GET /api/repos/:o/:r/limits`, and admins tune the rules at `#/admin/limits`. Going over answers 429 with `retry-after`. Hosted agent and container runs also share a site-wide daily budget, so they can run out for everyone.
- **Stability.** This is a hackathon-stage project with no uptime promise. Don't keep your only copy of anything here; clone it out, or run the desktop app, where your git lives on your machine.
- **The game.** Every repo is a level: the backrooms of the codebase, where the lines tear off the walls as paper birds and you swat them with the rolled-up README.
  Bop your friends in the lobby. Share lines, then send a link into the game: the wrecking room (everyone smashes the repo together) or the backrooms standing in that file's folder. For a public GitHub repo you needn't sign in or dig anything: `/play#gh/<owner>/<repo>?mode=wreck` digs one shared read-only copy on the first visit and reuses it (new copies are capped at 20 an hour, site-wide).

### Point your CI here

Make a CI token for the repo (`POST /api/repos/:owner/:repo/checks/tokens`), then set your CI's GitHub API base URL (the GitHub Enterprise option) to `https://<this site>/api/gh/v3` and use that token as its GitHub token.
Its commit statuses and check runs show up in the repo's checks as `external` runs, and required ones gate Merge.

### Read a repo with gh or Octokit

Tools that only know GitHub read a codeSplitter repo unchanged. Make a personal API token on your profile page, then
`GH_HOST=<this site> GH_ENTERPRISE_TOKEN=<token> gh api repos/<owner>/<repo>/contents/README.md`, or give Octokit
`baseUrl: "https://<this site>/api/gh/v3"`. You get the user, repos, branches, commits, file contents and pulls (each
open branch is a pull request) in GitHub's shape, paged as GitHub pages. It only reads: changes still go through
codeSplitter's own API. The routes are in `GET /api` under "GitHub-shaped reads".

### CI for your public repo, on your own machine

Run your public repo's heavy checks on a machine you own, a spare Mac at home say, with no way in for strangers.

```
GitHub ──mirror──▶ codeSplitter ◀──pulls work── your machine
(fork PRs stay there)             (nothing listens)
```

GitHub warns against self-hosted runners on public repos because a fork PR can edit `.github/workflows` and run on your box, and a personal account can't fence runners off (that takes an organization's runner groups).
Here, fork PRs never mirror: a mirror fetches upstream's own branches, never `refs/pull/*`.
Only trusted code runs: your branches and your agents', and main as merged on GitHub, which you reviewed, queued as the mirror takes it.
Your machine pulls its runs, so it needs no open port.
A check gets none of your logins: a scrubbed environment and an empty `HOME`, as a sandbox user of its own if you like, and pinning the repo's checks runs only the commands in its settings, so a merge can't change what runs.
Make the mirror pull-only and its syncs only fetch: branch and tag pushes are turned away. Posting check results to GitHub as commit statuses is a switch of its own, which still works on a pull-only mirror.
GitHub's free runners keep doing the quick PR checks.

It isn't new in kind: GitLab's CI for external repos, Buildkite's agents and GitOps (Argo CD, Flux) all pull the same way.
What's new is the size: the enterprise pull model for one person and a spare Mac, with no Kubernetes, GitLab or organization.
The caveats and what's still missing are in [REFERENCE.md](REFERENCE.md#ci-for-your-public-repo-on-your-own-machine).

## Models, by picture

A reviewer judges a 3D model by looking. `bun apps/codesplitter/scripts/model-review.ts [base] [head] [out.html]` renders every `.glb` a branch changed, before and after (headless Blender, side, front and three-quarter), into one page with the two side by side. It needs `blender` on your PATH.

For a local claude run you can also hand the agent your own Blender MCP, off by default: Blender Lab's server runs LLM-written Python in your open Blender with no guards. Set `CODESPLITTER_BLENDER_MCP` to your MCP config file and `CODESPLITTER_BLENDER_MCP_REPOS` to the repos (`owner/repo,...`) you turn it on for. A repo can't ask for it, and hosted runs never get it. Headless Blender in the cloud container is not built (about 400 MB of image; priced first, see #3055).

## Hard to copy

What would take someone else the longest to build:

- **A merge by line identity, not by text.** Lines keep their ids through edits and branches. There is no move op (a line is inserted, set or deleted), so a moved line gets a new id, and the merge spots the move by matching the deleted text to the inserted text; so it knows a moved block is the same block,
  even one moved out of an `if` and re-indented, and carries the other side's edits into it (#1223). A clash the move split apart is still one card (#1237). Git guesses that from text.
- **A git push in a Worker with no git library.** Objects, trees rebuilt only along changed paths, the pack and receive-pack, plus a fresh start that moves a full repo to a new Artifact with the very same tree.
- **One codebase on the edge and the desktop.** Durable Objects, D1, Artifacts, Queues and Cron all have local twins, so the desktop isn't a port.
  It's the same app.
- **Private lines in a public repo**, kept blank in git, in search and on the live socket, with a second remote for the crew.
- **Git that survives an outage**: a two-way mirror that merges without a checkout, stops at a clash or a force-push, never force-pushes a whole repo, and never loses a commit.
  On the desktop, a `git push` of a branch (from a worktree, say) opens a codeSplitter branch of that name, to review, check and merge. Edits you make on it here reach its git branch, so the worker pulls them.
- **A safety model for agents that ship.** Agents get branches, containers and their own keys, never deploy keys.
  Deploy keys are write-only and sealed; nothing ships that a person hasn't read, and crew and agents can't deploy.
  Hosted agents run in throwaway containers that bill nothing while idle.
- **An MCP server that costs your agent almost nothing.** Code mode lists four tools instead of every one: listing them and clearing 20 TODOs in a file each cost over 30 times fewer tokens (`test/codemode.test.ts` measures both and holds that floor).
- **WebMCP and code mode, measured.** `/webmcp` puts the numbers on one page: what code mode and the page's own WebMCP tools save an agent's context, the guard rails around both, and what we haven't measured yet.
- **One API, every surface.** REST, MCP, the CLI, `/api/mcp/tools` and the docs all come from one list (`src/openapi.ts`), and a test fails if they drift. The ⌘K palette and the page's WebMCP tools are lists of their own in the page, and tokens, grants and admin are cookie-only by design ([docs/webmcp-audit.md](docs/webmcp-audit.md)).

> **⚠️ Super experimental.** Coding agents run real CLIs that can edit files and run shell commands, and hosted runs spend real API keys.
> They're off by default on Cloudflare.
> Run it on a machine you trust and read the code before you point it at anything that matters.

## Built, off for now: ask for it

Some features are built and tested but switched off on the hosted site, because they bill by use.
If you'd use one, say so: [theqntbr@gmail.com](mailto:theqntbr@gmail.com?subject=codeSplitter%3A%20switch%20on%20search%20by%20meaning).
It's a maybe, not a promise.

- **Search by meaning.** Ask for "add two numbers" and get `function sum(a, b)`, across every repo you can see, not just files with your words in them.
  Each file's chunks go through a small Workers AI model into one Vectorize index (`src/search.ts`, `CODESPLITTER_VECTORS=1`); private lines never go in, and search keeps to what you may read.
  Off, search reads the files themselves and matches words.

## Read more

- [REFERENCE.md](REFERENCE.md): every feature in detail, every route, deploying the site, accounts, hosted agents and deploys, and where the code lives
- [Rusty Buns](../../README.md): what lets the same app run on the edge and on your desktop
