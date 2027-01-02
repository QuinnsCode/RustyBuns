# codeSplitter reference

Every feature in detail, how to deploy it, and where the code lives.
The pitch is in [README.md](README.md).

## Features in detail

- **A file is a Durable Object.** It is the only writer for that file, so every edit from every agent lands in one order.
  Ops name lines by stable id, not index, so agents editing different lines never collide.
  Editing the same line is optimistic: an op carries the line's rev, and a stale one gets a 409 the agent retries.
  An edit that depends on other lines (is this variable ever reassigned?) sends `ifRev` and only lands if the whole file hasn't moved since it was read.
- **Branches and merges, by line.** An agent opens a branch (`POST /api/repos/:o/:r/branches`) and edits with `?branch=name`: the first time it touches a file, that file's Durable Object forks a copy of itself, every line id and rev intact.
  Reviewing the branch (`GET .../branches/:name`) shows each file's ops against main as it is now, and any conflicts.
  A merge (`POST .../branches/:name/merge`) is a three-way merge by line id that main's file applies in one batch, each line keeping its author: lines only one side touched merge cleanly, and so does a line or block one side moved and the other edited (the edit, and any lines added under it, follow it), the same new line added at the same spot on both sides (it lands once), a line both sides changed in different words (one re-indents, the other changes an argument), and a list or paragraph both added to (an import, a one-line object or type, a CSS rule line, a sentence: both land, main's first, or in order if the list was sorted).
  New lines both added at one spot land main's first, each block whole.
  A name one side renamed across the file (one word swapped for a name or dotted path, `.hero` to `.heroes.marines`, on two or more lines, with no use of the old one left on that side) is renamed in the lines the other side added too (#1156). A property and a bare name count apart, so a `hero:` key main kept doesn't stop `.hero` counting as renamed. A local or parameter renamed on two or more lines of one function, with none of it left there, is renamed in the other side's new lines in that function only, so other functions' names like it don't stop it (`dry` to `run.dry` in `mergeBranch`, #1257). So is an expression hoisted into a const: every `f(x)` in a function swapped for `name`, beside a new `const name = f(…)` there. And a local whose uses one side moved into a function it added, which returns `{ dry }`, reads as `run.dry` in the old function's other-side new lines when that function now calls `const run = dryRun(…)` (#1265); comments keep the word.
  A stretch both sides reshaped (lines added or deleted where the other side changed one too) is settled line by line when it can be: each old line paired with its version on each side, those merged as above, and lines only one side added kept whole, so a one-liner both added to with declarations added under it, or one reflowed onto lines of its own, merges.
  Conflicts are a line both sides rewrote in the same words (or one renamed a word the other newly uses; in prose and comments, short and common words like "a" and "it" don't count), one key added to a list two ways, a reshaped stretch that won't settle line by line (two rewrites of one function, or in code an old line one side removed: one conflict for the whole stretch, as git would), and the same line added on both sides in different places in the same block (it would land twice; the same setup line in two new tests is fine).
  Some files merge by their own rules: a lockfile both sides changed is one whole-file conflict (keep a side, then regenerate it), a config key (`.env`, JSON, YAML, TOML) the merge would define twice is a conflict, and in code, lines added right next to lines the other side deleted are a conflict (the deleted lines may be what the new ones use); prose like Markdown is left looser.
  Generated text, like the Layout table at the end of this file, sits between `<!-- generated: <command> -->` and `<!-- /generated -->` (`//` or `#` comments work too; with no closing marker it runs to the end of the file). When both sides touched it, a line merge would be stale even when it settled, so the merge keeps main's copy, never a card, and runs the command from the file's folder once the merge lands, on the merged tree in a throwaway clone (#1154). It runs the repo's code, so only where the owner turned on test merges, on the desktop or, for the site's admins, in a Cloudflare sandbox container as the tests are (#1192); otherwise the merge's `regenerated` says what to run.
  A repo overrides how a path merges in its `.gitattributes` (`src/policy.ts`): git's `merge=union` keeps both sides of a stretch both rewrote (main's first, a line both added once), `merge=binary` or `-merge` keeps one side's file whole, and `codesplitter-merge=lock|keyed|prose|code|union` picks a rule by name.
  `codesplitter-live=free|line|locked` and `codesplitter-leftover=ai|person|ci` say how live edits should go and who settles what the merge leaves (defaults: lockfiles locked and regenerated by CI, config and prose to a checked AI, code to a person); the review shows each file's `policy`.
  A merge that conflicts routes what's left by it (#1012). `ci`: a lockfile both changed is made again from main's and the manifests as merged, in a throwaway clone with install scripts off (as the doctor does for a `deps-*` branch, so on the desktop), put on the branch and taken whole; if it can't be, the 409's `note` says why. `ai`: a coding agent answers each conflict on its own, checked as `suggest_resolution` checks one, on the cheapest model (claude's haiku where claude is installed), where self-healing runs and on the site's `hosted` budget, three a merge at most. Its `answer` rides on the conflict in the 409 and the crew's review, kept until that conflict changes; nothing lands until you merge with its `{text}`, and one that failed comes with its failure, for a person. `person`: as before.
  A merge that settles with nothing left is checked by the lint (git's markers, a file that won't parse, a name that's no longer defined), which can't see a key or string one side renamed and the other still uses (#1096). So a file both sides changed under `codesplitter-check=tests` (code's default; `lint` for the rest) runs the repo's tests on the merged tree in a throwaway clone before it lands, where the owner turned on test merges, only that file's tests where the runner can tell. When they fail, the 409 has a `lint:tests` conflict on each such file and the run's `failure`; settle it as `"branch"` to land it anyway.
  Each is settled by its line in `resolve: {path: {line: pick}}`, a pick being `"main"`, `"branch"`, `"both"` (main's lines, then the branch's), `"both:branch-first"`, or `{"text": "..."}` (one or more lines of your own in its place, blamed on you); a lockfile, a doubled config key or code that won't build takes only main or branch.
  The review lists each conflict's `choices`, and for one line both sides only added words to at the same spot, a `suggestion` that keeps both, main's words first: merge with `{"text": suggestion}` to take it.
  A coding agent can write one too (`POST .../branches/:name/conflicts/agent {path, line, harness}`, `suggest_resolution` over MCP): it gets the conflict as git's markers with main's lines around it, main's commit messages to the file, and the branch's agent task or, for a branch from upstream, its upstream commit messages to the file. Its answer is checked: the merged file must parse, and the repo's tests run with it in a throwaway clone (only the tests for that file where the test script is plain `bun test`, `vitest` or `jest`, the whole script otherwise). It comes back as text for you to merge with, so nothing lands on its say-so.
  On the site, a branch with conflicts links from the repo's Branches to its merge page (`#/b/owner/repo/branch`): a card per conflict, the base, main's and the branch's version with their changed words marked and main's lines around it, the picks, Ask for an agent's answer, and what each pick lands as; Merge waits until every card is settled, and a merge refused for code that won't build says why there.
  A browser agent gets the same page as `list_conflicts` and `settle_conflict` over WebMCP.
  Any conflict anywhere merges nothing, and merged code that wouldn't build (a name declared twice by keeping both, or an HTML id on two elements) is refused, whatever was picked.
  A branch that changes what runs at build or deploy time (`package.json`, lockfiles, `rustybuns.config.ts`, `wrangler.*`, `.rustybuns/`, `alchemy.run.ts`, Dockerfiles, `build.ts`, `vite.config.*`, CI files) says so in the review, every changed line shown, and when the owner's next commit to main would deploy, the merge waits for "I've read the build changes" (`build_ok: true`).
  Branches come from crew and agents, and an agent can be prompt-injected.
  A branch can delete a file too (`DELETE .../branches/:name/files?path=`), text or binary: the review lists it as `deleted`, and the merge deletes it from main and from git there and then (making it again on the branch takes the deletion back).
  A branch can be stacked on another (`POST .../branches {name, parent}`): each file it opens forks from the parent's copy where the parent has one, it waits for the parent to merge first (409, and `POST .../merges` takes them oldest first, so the parent goes first), and when the parent merges, its copies move onto main's files: main gave the merged lines its own ids, so they're matched by text, then the stacked branch's changes go on by the same three-way merge, its lines winning where main changed them too.
  One that won't settle that way stays put, and its merge says which files.
  The merge plan (`GET .../merge-plan`, the `get_merge_plan` MCP tool, and a line over the repo's open branches; `src/merge-plan.ts`, #1155) puts the open branches in waves: everything in a wave merges together, and a branch waits a wave past any before it that it clashes with. Two clash when the second merges clean into main now but not once the first has landed, by codeSplitter's own merge, so a pair it settles by itself holds nothing up. They're taken in the bulk merge's order, the ones whose checks passed first, and a stacked branch waits for its parent. A PR agent reads it instead of dry-running every pair. When a branch merges, each one that clashed with it takes main in by itself, once (#1162): by the line-id merge, as merging it would, so a card the checked agent answers (#934) or a lockfile CI makes again (#1012) settles too. Settled, the branch's files start again from main's copy with its changes on top, and one that follows a branch upstream pushes there, as a merge of main's tip even where git alone would clash; cards left go to a rebuild task, where self-healing runs (#1219, `heal.ts`): each clash is settled as the checked agent answered it or else as the branch's side, the branch's files start again from main's copies with that on top, and a fix task is told main's side of each to put back, ending with a line per clash saying whether a merge rule could have settled it. The restart waits until that task is booked, so where none can start (self-healing off, a fix task running, the branch's attempts spent) the cards wait for a person. The merge's `took` says which, `rebuilding` with the task's id as `fix`. One that follows a branch upstream goes there when the task ends, as a merge of main's tip, not before: only then does it hold both sides, so the mirror's sync leaves it be meanwhile (#1226). The run says how that went (`pushed`), and its ENGINE lines are kept as `engine`; `GET .../agents/engine` (owner only) lists every rebuild's, newest first, the `yes` ones being what a new merge rule would take off agents. A branch that follows one upstream and clashes with main only in git (codeSplitter's merge settles it, GitHub's pull request shows a conflict) does the same at the mirror's next sync once main's commit is up (#1190): each sync looks at each pair of tips once, and a branch the line-id merge can't settle either, or one still waiting in the plan, is left be. Reading the plan keeps each branch's `after` (`branches.waits_on`), and its own checks wait till those have merged, so they run once, not before and again after. Where the owner posts our statuses to GitHub, each sync also posts `codesplitter/merge-order` on a followed branch's tip (#1219, `checks.ts` postOrder): pending while it waits for a branch ahead of it, success once its turn's up. Made a required check on main, it holds GitHub's merge-when-ready to the plan's order. `bun scripts/merge-plan.ts` replays 2026-10-12's merge-main fixes through the same test (`docs/merge-solutions.md` §11).
  The dispatch hint (`GET .../dispatch-hint?task=&paths=`, the `get_dispatch_hint` MCP tool, #1163) looks before a task starts: its files are the paths given plus the repo's files its text names (whole, or by a tail only one path ends in), and `busy` lists the open branches already changing any of them, the one sharing most first. Hold the task till they land, or stack its branch on the first (`POST .../branches {name, parent}`). Starting a coding agent answers with the same `busy` for its file and task, and the page's toast says so.
  This is built on the line-op log, not git branches, so blame and live sync work the same on a branch; git hears about it when main is catalogued.
- **Every line knows who wrote it and when.** The op log replays the file at any rev: blame and time travel come free.
  The file snapshots itself every 2,000 edits, so time travel replays from the nearest snapshot, and keeps ten: history reaches back at least 20,000 edits, and the log or time travel before that is a 410 naming the rev history starts at (read the file instead).
  The log comes a page at a time (#719): `GET .../do/log?since=&limit=` answers `{ops, next}`, at most 1,000 ops, and `next` is the rev to pass as `since` for the following page (null at the end).
- **Cataloguing** (a commit) hashes the file with its parent, indexes it for search (FTS5 in the repo's own `RepoSearch` Durable Object, `src/search.ts`) and **pushes the repo to Cloudflare Artifacts** as a real git commit.
  Artifacts only takes writes as a git push, so `src/git.ts` builds the objects and the pack itself (Web Crypto and `CompressionStream`, no git library) and speaks smart HTTP.
  The repo page has a `git clone` line with an hour-long read token.
- **Limits, and a fresh start when git fills up.** Every repo page has a Limits button (and ⌘K "Show this repo's limits", `GET /api/repos/:o/:r/limits`): how much of Artifacts' 1 GB a repo its git holds (measured by a fresh start, plus each push since; until then, what was pushed from here), the 32 MB a file cap, files waiting for git, the 256 KB / 5,000-line cap on opening a file, when a temporary dig goes, and where you stand on each of your rate limits.
  A push that doesn't land isn't lost: the file waits in `git_pending` and rides along with the next push that does.
  When git nears the cap (90%, or a push fails in words that read like a full repo), the repo **starts fresh** by itself on its next commit, or its owner presses Start git fresh (`POST /api/repos/:o/:r/fresh`): git moves to a new Artifact holding only the current files, as one root commit with the very same tree, so `git clone` stays one ordinary repo.
  No line loses anything, because its authors and history live in its file's Durable Object, not in git.
  It copies in steps small enough for one request, each its own push (each step's objects sit on staging commits on the new `main` until the last step moves `main` to the real root commit; staging on `main` itself keeps the Artifact's HEAD there, since Cloudflare points HEAD at the first branch pushed), driven by the page's polls and the hourly cron (up to ten minutes of steps a run); commits meanwhile wait and land after.
  The old Artifact is kept, history and all, until the owner deletes it from the panel.
- **Live, fast sync.** Edits go over the file's WebSocket and are acked; every open page gets the exact applied ops and patches itself in place (a gap in revs means a refetch).
  Presence shows who else has the file open.
- **Levels.** Well-loved repos imported: small libraries (mitt, clsx, Ky, Zustand, Hono, Express, Preact), Cloudflare's own open source (Actors, Containers, PartyKit, Cap'n Web, workers-rs, Sandbox SDK, Pingora, Agents, workerd and more), and the stack this app is built on (RedwoodSDK, Effect, React, Alchemy, Bun).
  They're imported into Artifacts shallow (depth 1) and read-only.
  Cloudflare's import stops at 40 MB even at depth 1, so a bigger repo (a level like Alchemy, or a GitHub dig) comes in from GitHub's tarball instead, its tip pushed as one commit with the same tree; past about 64 MB packed, or past Artifacts' repo size limit (Bun, Alchemy), a level is kept in R2 instead: its text files packed into ~8 MB chunks, each folder's entries in D1's tree cache, each read a ranged R2 get through the Cache API.
  A swarm digs those: one call lists the tip's tree, the files split into parts of about a chunk, and each part is a message on the `LEVEL_DIGS` queue, eight running at once (its `maxConcurrency`), each fetching its files raw from GitHub and writing its own chunk; the last part in writes the trees.
  Every import runs off that queue, so it carries on after the admin's page closes, and the level's row counts the parts in.
  Those levels browse and play like any other but have no git, so they can't be forked here (the desktop's local git takes any size).
  An admin imports each one, so a level costs nothing until then.
  The home page scrolls slowly through them.
  Browse any of them; fork one into your own excavation to dig.
  A file only becomes a Durable Object when someone opens it, and a catalogue pushes only what changed on top of the parent tree, so editing one line of a big repo costs one blob, a few trees and a commit.
  Git trees are cached in D1 forever (they're named by hash).
- **Dig it up = fork it.** Digging up a level, or any public GitHub repo (from your journal: type `owner/name` or pick from your own list), clones it into a git repo you own: a bare repo on this machine on the desktop, Cloudflare Artifacts on the edge.
  The dig box (home page and your profile) searches GitHub, or takes anything you copied there: a page URL, a remote, a `git clone` or `gh repo clone` line.
  A folder's URL (`github.com/QuinnsCode/RustyBuns/tree/main/apps/example`) digs up just that folder, at that branch, as the root of a repo named for it (#381): it comes from GitHub's tarball with everything else left out, so the rest of the repo never lands in git (`{repo, path?}` names the folder too).
  Only its Dig it up button digs: Enter in its fields doesn't, so picking one of your repos and a stray Enter can't clone it (#443).
  Nothing else digs either: no page load, palette command or seed does.
  A visitor's dig is temporary, so nobody's experiment runs up the bill: it lasts a day, and once `DIG_CAP` digs (default 20) are live the oldest goes first, rows, file Durable Objects and git together.
  Admins' digs keep.
  The repo and every file say where the fork came from and at which commit, and each line you mod is marked; untouched lines are blamed on `upstream`.
  GitHub never hears about any of it.
  Your repo list comes from a `GITHUB_TOKEN` secret, else your GitHub sign-in, else the GitHub CLI (`gh auth token`) on the desktop.
  Private GitHub repos dig up on the desktop: local git clones them with that token, passed to git for the one clone and never written into the repo.
  On the edge they show greyed out, because Cloudflare Artifacts imports public HTTPS remotes only.
  A dug fork listens to its upstream (#870), on the edge too: every hour, and when its page opens, it asks git's ref list on github.com whether upstream's branch moved past the fork's commit (no API call), and only then GitHub's compare API for how many commits, with the owner's token when there is one.
  The About panel's Upstream section says "N new upstream commits", and **Take them** opens what upstream changed as a branch (`upstream-<sha>`): each changed file with upstream's text, merged into main's live lines where those moved on too (upstream wins where both touched the same lines), new files new and deleted ones deleted, binary ones skipped.
  Review and merge it like any other; the fork then stands at upstream's tip.
  `GET /api/repos/:o/:r/upstream`, `POST …/upstream/hear|take`, `src/listen.ts`.
- **Public or private repos.** A private repo you can't see answers 404, in search too.
  The owner can delete a repo here, typing its name back to confirm (`DELETE /api/repos/:o/:r?confirm=:r`): its rows, its files' and branches' Durable Objects, its cuts, shares, logs and settings, and its git go together, as an expired dig's do.
  GitHub never hears, and a stack it deployed stays up.
- **Share some lines, not the repo.** Select a range (click a line number, shift-click another) and share it: a live link to just those lines that follows them by id as the file changes, and works from a private repo without opening anything else.
- **Right-click is ours on the code.** Right-click (ctrl-click on a Mac) a line for copy and every line command (share, stamp, hold, make private, cut) on what's picked. ⌘-click lines anywhere on them to pick scattered ones, say to blank them before you stream. Keys as in VS Code once the code has focus: ↑/↓, shift+↑/↓, ⌘A, ⌘L, ⌘C, Enter to edit, Esc. Shift+right-click still gets the browser's menu.
  GitHub's permalinks freeze a commit and need the whole repo public.
  Revocable by whoever shared it or the owner. A private repo's share stops once its sharer can't read the repo (they left the crew), and the owner lists every share and whether it still serves (`GET /api/repos/:o/:r/shares`).
- **Private lines in a public repo.** Select some lines and make them private: only the repo's crew (owner and collaborators) reads them.
  Everyone else gets a placeholder in the same place (the line's id and number stay, its text is blank): on the file page, in blame and time travel, on the live socket, in shares, playlists and branch reviews.
  A commit pushes the blank line to git and indexes it blank for search, so the remote never holds the real text; walls in the game come from git, so they're blank too.
  Privacy follows the line by id, so editing it keeps it private, and branches hide the same lines.
  Marking the first private line gives the crew a second git remote (an `owner--repo--crew` Artifacts repo, forked from the first) that every commit from then on pushes with the real text, after one commit that fills in lines already pushed blank (retried on the next commit if git's away); the repo page's Clone button hands the crew that clone line too, and previews, deploys and dependency fixes clone from it.
  Everyone else's clone gets the public text.
  Text already pushed before you marked it stays in git's history, so treat a leaked secret as leaked.
  `POST /api/repos/:o/:r/do/private?path= {lines: [ids], private}`.
  Use cases and the gaps in the way: [docs/private-lines.md](docs/private-lines.md).
- **Mirrors: Git going when git stops going (desktop).** Tick "keep it in sync" in the dig box and the repo becomes a mirror of the real one: GitHub, GitLab, or any git URL this machine can reach (`POST /api/mirrors {url}`, with this machine's own credentials: the GitHub token digs use, else git's credential helper or ssh keys).
  Every 5 minutes, and right after each commit, it fetches upstream's branch into the local bare repo, takes what's new (a fast-forward, or a merge commit made with `git merge-tree`, nothing checked out), lands it in any file open here as line edits by `upstream`, merged into live edits, and pushes back what upstream doesn't have yet.
  It never force-pushes.
  Commits go up as this machine's git `user.name` and `user.email`, with a `Co-authored-by` trailer when a handle like `agent-claude` made them. A fork turned into a mirror gets the same: its commits from before the turn are made again under this identity as they first go up (same files, dates and messages; the old ones stay in git under `refs/kept`).
  When upstream doesn't answer, the Upstream panel on the repo page says it's down and since when, with how many commits are waiting.
  Edits, commits, branches and agents carry on as usual, it tries again (backing off to every 15 minutes), and once upstream answers it catches up by itself.
  If both sides changed the same lines it stops at a clash and moves nothing until the owner picks Keep mine or Take upstream's for those files.
  If upstream rewrites its history (a force-push), it stops at rewritten until the owner picks Re-base on upstream (this copy's own commits replayed on upstream's, then pushed as a fast-forward) or Take upstream's (they're dropped).
  A repo with private lines pulls but doesn't push (its git holds them blank), unless the owner pushes the crew's copy: then that git, real text and all, is the one kept in step, and the repo's own git takes upstream's changes file by file, never its commits, with private-lined files left as they were.
  A mirror never starts fresh.
  Branches go both ways on asking: Push upstream on an open branch sends it up as a real git branch (one commit on main's tip with the branch's files, building on what went up last time and merging main in when it moved, so upstream only fast-forwards), and the Upstream panel lists upstream's other branches with Open here, which makes a codeSplitter branch of what that branch changed (pushing it again goes back to the branch it came from).
  After that each sync follows them: an open branch takes its upstream branch's new commits (Pull upstream does it now, and a push takes them in first, so it never writes over them), and once a branch merged here is committed and upstream's main holds all of it, its upstream branch is deleted, unless somebody added to it since.
  A branch stacked on one that main took in as a squash (#1200) left main at that parent's last head, the newest of its commits whose changes one of main's holds: opened then, it brings only its own changes; open already, the next sync moves its copies onto main's (the parent-only ones go back to main's, a copy edited here stays as it is); and its push is a merge of main's tip where git alone would replay the parent's commits as clashes.
  Files deleted upstream are deleted on the branch too, and a file the branch deleted goes from the git branch it's pushed to.
  Binary files come over too (#446): a branch can't hold their bytes as lines, so its row keeps the git blob upstream's branch has (pinned under `refs/branch-blobs/` so a gc keeps it), the review lists it as binary and changed, merging writes it into main's git (and upstream's at the next sync), and a push puts it in the branch's tree.
  A text file too big to dig (over 256 KB or 5000 lines, a lockfile say) comes over the same way rather than being skipped (#1094), and a merge holds (409) such a file that main changed too since the branch left it, rather than overwriting main's change (#1095): bring main into the branch upstream, then pull.
  It can't be opened as lines on the branch (415).
  `GET|POST /api/repos/:o/:r/mirror`, `GET|POST /api/repos/:o/:r/mirror/branches`, `POST /api/repos/:o/:r/mirror/branches/:b/pull|push`, `src/mirror.ts`.
  A folder mirror (`POST /api/mirrors {url, path}`, `src/folder-mirror.ts`) is one folder of a monorepo as a repo of its own: upstream's commits that touch the folder come in as its history, and its work goes up under the folder as the branch `codesplitter/<name>`, for a pull request, never to upstream's main.
  The workspace packages the folder depends on (`workspace:` ranges, transitively) and upstream's root `package.json` and lockfile are kept beside it, read-only, as a tree at `refs/folder-deps/<branch>` (listed as `deps` in the mirror's status), so a build can install without upstream's whole checkout (#1494).
- **Local out, GitHub in: which side leads (desktop, #464).** A mirror is GitHub-first by default: each sync hears from upstream, then pushes.
  In the Upstream panel, **Make this copy the source of truth** (`POST /api/repos/:o/:r/mirror {primary: "here"}`; `"upstream"` switches back) flips it: the bare repo in `~/.codesplitters` leads and upstream is its backup and the trigger for its Actions.
  A sync with commits waiting pushes them first, before fetching anything, and only fetches and merges when upstream moved too (the push is turned away, never forced).
  A clash still stops and asks, with Keep mine offered first.
  The git bar and the panel say where upstream stands from its side, as of the last check: "GitHub is behind by 3 commits", "ahead by 1" when a push reached GitHub that this copy hasn't pulled, or "in step" (#2954). The API has it as `mirror.upstream` (`{who, behind, ahead, line, says}`) in `git-state` and the mirror route, so an agent reads the same sentence, never a git error.
  If upstream is down, nothing stops.
  **Your own tools use it as a remote:** the Clone button's popover has a `git clone` line (read token, an hour) and, for the owner on the desktop, a **Push back** line, `git remote add codesplitter http://127.0.0.1:…/__rb/git/codesplitters/<owner>--<repo>.git` with a day-long write token (tokens live in memory, so a restart means copying a fresh one), served by the desktop's `git http-backend`.
  Make it a terminal's, an editor's or Agent Office's `origin` with GitHub as a second remote; what you push reaches upstream on the next sync.
  A pushed branch other than main opens a codeSplitter branch of the same name (#7068): its commits since it left main are the branch's edits, listed by `GET …/branches`, reviewed and merged like any other, and a later push lands what changed since. Once it merges, its git branch goes. A push git can't take that way is turned away with why, and nothing moves: a rewrite (force-push), a branch made in the app or already merged, or one edited in codeSplitter since the last push (git pull, then push again). Edits made in codeSplitter on a pushed branch reach its git branch as a commit before the next fetch lists it (#7082), so `git pull` brings them. A push over ssh is asked the same at the gate (`POST /api/ssh/refusals`).
  Not offered for a repo with private lines (its git holds them blank).
  A push reaches the files open here as lines too (#773): when one is opened or committed, and at each sync, the commits since the app last saw main (`repos.git_seen`) land in them as your edits, so the next commit here keeps what you pushed.
  A push lands as it arrives (the desktop's git server tells the app), so a page left open sees the pushed lines live.
  A file with no edits since its last commit is committed as pushed; one with edits not committed yet gets the push merged in.
  Where both touch the same lines, or lines right beside each other, it's a clash (#788): the edits here stay, the file page says so (live, on a page already open), and its commit waits (409) till the owner picks **Keep mine** (the next commit writes them over the push) or **Take pushed** (`POST /api/repos/:o/:r/pushes {path, take: "mine" | "pushed"}`).
  Making the file's lines match the push by hand settles it too.
  The app starts watching a repo's git when the repo is made, dug up or mirrored, so a push before its first commit here lands as well.
  **Worktrees:** `POST /api/repos/:o/:r/worktrees {branch, from?}` makes a real checkout with `git worktree add` off the bare repo, under `~/.codesplitters/.worktrees/<owner>--<repo>/`, for git branch `branch` (started off `from`, default main), and `{sha}` makes one detached at a commit for a check run.
  Commits in a branch's worktree land on that branch in the repo's git.
  The default branch never gets one, since the app moves it by itself.
  A run's worktree goes when it's removed (`DELETE .../worktrees/:name`) or after a day, a branch's once main holds the commits it made (or the branch is gone), and one with uncommitted changes stays.
  Every sync and every `GET .../worktrees` cleans up, and deleting the repo removes them all.
  `src/worktrees.ts`.
- **Pull-only: a mirror that never writes upstream (desktop, #1009).** **Make it pull-only** in the Upstream panel (`POST /api/repos/:o/:r/mirror {pullOnly: true}`), or tick **Pull-only** under the mirror box when you dig it up (`pullOnly: true` on `POST /api/mirrors`), so it never pushes even for a moment; `false` switches back makes the mirror one-way.
  Syncs still fetch and merge upstream's commits, but push nothing: a copy with commits upstream lacks settles as `held`, and they wait here until it's two-way again.
  It beats this copy leading, a merged branch's upstream branch is left in place, and pushing a branch or a tag answers 409.
- **Push-out: GitHub only receives (desktop).** The Upstream panel opens on a setup card with three buttons: **Push out**, **Two-way** and **Pull only** (`POST /api/repos/:o/:r/mirror {mode: "out" | "both" | "pull"}`). Under them, in plain words: where the source of truth is, which way commits move, what gates them, and where the backups are.
  Push-out makes the bare repo in `~/.codesplitters` the source of truth. A sync never fetches or merges upstream's commits, its branches included: it only pushes main, never forced.
  With checks running here (`PUT …/checks/settings {where: "here"}`, or **Run checks here first** on the card), main goes out only once every one of this machine's checks passed on that exact commit. If none ran on it yet, the sync starts them and waits (`held`). A red check keeps the commit here, and the next commit that passes goes out. A check that finishes on main wakes the mirror at once.
  If upstream has commits this copy doesn't, the push is turned away and nothing is written over or pulled in. The card says so, and switching to **Two-way** for one sync takes them in; leaving push-out asks twice.
  If upstream's rules turn a push to main away (a protected branch), it settles as `refused` and the work stays here.
  The status has `mode`, `pushOut` and `gated` (whether checks gate it), and the repo's pill says **Push-out**. `src/mirror.ts`.
- **Backup copies: the repo in two or three more places (desktop).** `POST /api/repos/:o/:r/backups {target}` adds a full folder path (another disk: `/Volumes/Spare/RustyBuns.git`, or `~/backups/…`) or any git remote this machine reaches (another Mac: `ssh://bob/~/RustyBuns.git`), three at most. A folder that isn't there yet is made a bare repo.
  After every commit and every mirror sync, each backup gets branches, tags and notes pushed to it, never forced. A backup that has a commit the repo doesn't is left as it is and says so, so a bad rewrite here can't wipe it. A disk that's unplugged says so too, and catches up after the next commit.
  `{run: true}` copies now, and `DELETE … {target}` stops copying there (the copy stays). The setup card lists each one with its last copy, and `GET …/backups` and the mirror status's `backups` have the same. A repo with private lines backs up its own git, where they're blank. `src/backups.ts`.
- **Beam: a branch's stack, cleaned up and handed over.** `POST /api/repos/:o/:r/beams {branch, kind?, onto?, title?, message?, to?, keep?, drop?}` takes git branch `branch` (pushed with the Push back remote, or made in a worktree) from where it left main, and leaves out the noise, each with why: a lockfile the repo doesn't use, lockfile churn with no `package.json` change, `node_modules/` and tool caches, build output the branch added, OS and editor leftovers, and env files (`keep` and `drop` override, by path).
  What's left goes on main's tip, or with `onto: "upstream"` on a GitHub fork's upstream tip (a plain read-only `git fetch`), by `git merge-tree` with no checkout, and is squashed into one commit: the stack's author if it had one, else this machine's git identity with the others as `Co-authored-by`, the title given or the first commit's, and the stack's subjects as the body.
  A 409 says what clashes, or that nothing's left once the noise is out.
  With `kind: "codesplitter"`, `branch` is a codeSplitter branch instead: its files as they are now, laid on main's tip the way a push upstream lays them, are the stack, cleaned up and squashed the same way (by this machine's git identity, whoever opened the branch as `Co-authored-by`).
  That's how an agent hands its work over as one commit: the MCP server's `beam_branch` and `get_beam` tools are these routes.
  A codeSplitter branch stacked on another beams as a commit per branch, in order: the bottom branch's files on main's tip, each next one's over it, the title given going on the top one (`stack` lists them, and the patch has them all).
  A stacked branch's copy of a file made before the branch under it changed that file would take that change back out, so the beam refuses it with `clash`.
  The commit is kept at `refs/beams/<id>` and checked like a pushed branch.
  `GET /api/beams/:id` is the beam and its diff for anyone with the link, `GET /api/beams/:id/patch` is `git format-patch`'s output for `git am`, `to` puts it in that handle's inbox (`GET /api/me/beams`, shown on the feed), and `DELETE /api/beams/:id` withdraws it and drops the ref.
  A repo with private lines can't beam (its git holds them blank).
  Nothing goes to GitHub.
  On the hosted site there's no git to run and no git branches, so `kind` defaults to `codesplitter` there and a beam goes onto main only, a commit per branch for a stacked one (`kind: "git"` and `onto: "upstream"` are a 501, and `GET .../beams` says `hosted: true`).
  The Worker's own git (`src/git.ts` `push`) lays the branch's files on main's tip, with the noise left as main has it, and pushes that as one commit to `refs/beams/<id>` on the repo's Artifacts remote, by whoever beams it with whoever opened the branch as `Co-authored-by`.
  The diff and the patch are written in JS from both sides' blobs (`src/patch.ts`), byte for byte what `git diff` prints; the patch is `git format-patch`'s mail without its diffstat block, which `git am` takes the same way.
  `src/beam.ts`.
- **Cut: some lines out, run, shared, merged back.** Select lines and press Cut (`POST /api/repos/:o/:r/cuts {pieces: [{path, from, to}]}`): the cut is those lines plus what they use: the file's imports and declarations they use, and, following relative imports into the repo's other files, the declarations they import and what those use in turn (packages aren't followed).
  Add more ranges for anything else you want in it, like a test that covers them.
  It's a branch, `cut-<id>`, whose files start as just those lines with their ids and revs, so the cut page edits them like any branch and Merge into main is the same line-by-line merge; lines that were never in the cut are left alone.
  Run tests (`POST /api/cuts/:id/run`, the repo's owner) runs `bun test` on the cut alone, on the desktop or in the agent sandbox's container for admins on Cloudflare, and marks each test's line pass or fail in the gutter, plus any cut line a failure's stack points at.
  Share hands out `/api/cuts/:id/share`, whose card (`card.png`, drawn in the Worker with no image library) shows the code and its result when the link unfurls on X, and a Post to X button.
  The card is set in DejaVu Sans Mono; pick Geist Mono, the app's own code font, in the Share panel (`?font=geist` on the share link).
  `scripts/card-font.ts` rasterizes another monospace font into the card's format.
- **Give a coding agent a task on a file (super experimental, run at your own risk).** On the desktop, the repo's owner presses Agent on a file page, picks claude, codex, pi or opencode (whichever CLIs are installed), and types a task.
  The CLI runs on this machine with its own login, its edit is diffed into line ops, and the lines land live, blamed on `agent-<name>`.
  Owner only, because the CLI runs as you and can run shell commands.
  On Cloudflare the Worker can't run them, so the button says so unless hosted agents are on (below).
  `bun agent.ts` does the same from a shell.
  **From a phone**, the repo's Phone button (`#/m/owner/repo`) puts it in one column: start an agent on a file, see every run's task and how it's going, and review and merge the repo's branches.
  **Stop it, or tell it something.** Each running agent's card has Stop: its CLI is killed (a hosted run's container destroyed within a couple of seconds), nothing more it does lands, and its claim on lines is lifted.
  **Its thread** (#3711). Each run's card links its thread, `#/t/owner/repo/<run>`: one room for the crew and the agent, live over a socket (one `AgentThread` Durable Object per thread), with who's here.
  Nothing already read is fetched twice: the page keeps the thread (its last 200 messages, its runs) in this browser and draws it at once, its socket asks only for what came after its last message (`?after=n`, on every reconnect too), and runs' states come pushed instead of polled. What you say shows at once and is swapped for the server's copy. On the desktop the thread's next run picks the last one's claude session up (`--resume`, in the same working directory) and is told only what people said since, so the model doesn't read the thread again; when the session is gone it reads the whole thread.
  **A quiet thread bills nothing** (#3715). A hosted run's container is destroyed the moment its turn ends, and claude's session still carries on: the container's server gives claude a config dir of its own (`CLAUDE_CONFIG_DIR`) and answers the session log claude kept there, which the thread keeps (`AgentThread`, `/session`, up to 8 M characters). When the next run starts, a new container gets the log back, its old directory swapped for the new one, and claude resumes it the same way. A container kept warm a few minutes instead would cost about $0.0008 per 5 idle minutes against about $0.0001 for a cold start, and would hold one of `AGENT_SANDBOX`'s two instances meanwhile, so there is none.
  The task is its first message. A teammate's message reaches the running agent as a note from them (`@sam: ...`), and the agent is told people also talk to each other there, so it acts only on what changes its task; what it says as it works, and what its run does, come back into the thread.
  Once a run has ended, the owner's Go (or `@agent` in what they say) starts the next run on the same task, reading the thread so far; a crew member's Go or `@agent` asks the owner instead, landing in their inbox, and the owner's Go starts it. A hosted claude run hears notes too: they stream down its one `/run` request to the container (`GET`/`POST .../agents/:id/thread`, socket at `.../thread/ws`).
  Inside the app a thread link opens it as a **modal** over the page you're on (#3723); the page view stays for a new tab or a shared link. It has a search box, a pick of who said it (one person or one agent, its run events with it) and a newest/oldest toggle.
  **Every thread at once** (#3734). The palette's "Open the newest thread" opens the repo's newest thread whose agent is going (else the one spoken in last); its "Every thread at once", the Threads list's link or `#/t/owner/repo/all` opens all of them: the 12 spoken in last, read once and merged by time, each line tagged with its thread (a click opens it), with the same search, pick of who and order. Neither has a key until you pick one: **Keys** (the keyboard button up top, or ⌘K "Keys…") records a key for each by pressing it and clears it with one click, kept in this browser (#3793). A key never fires while you type or while a dialog is open, and a browser key (⌘ or Ctrl with anything), Esc, Tab, Enter, an arrow or a key already taken is refused by name. The palette shows the key beside its command; a new keyable command goes in `KEYABLE` in client.html.
  **Files** go in from the paperclip, a drop or a paste (a screenshot): up to 1.5 MB each, the thread's last 20 kept in its own Durable Object (no bucket). A running agent finds each at `.thread/<n>-<name>` in its folder, written before the note that names it (a png, jpeg, gif or webp sent while claude listens also goes in that note's message as an image block, #3734, so it sees it without a Read); the next run, and any CLI's next round, starts with all of them there (`POST .../thread/files?name=&text=`, `GET .../thread/files/<n>`).
  With a crowd going, the Agents panel stops them in bulk: all of them, one harness's, or the ones holding the selected lines (`POST /api/repos/:o/:r/agents/stop {ids?, path?, harness?, lines?}`).
  "Tell it something" (`POST .../agents/:id/notes {text}`) reaches claude on the desktop while it works: it reads the task as streamed input, and a note lands at its next step, in the same run. Any other CLI, and a hosted run, gets the note in the prompt of its next run: when this run ends it goes round again on the file as it is, with every note so far (up to 5 extra runs).
  The run is the crew's to share: anyone on it sees the repo's runs and can tell one something, and the agent reads each note as `@who: text`, told that people there also talk to each other and to act only on what changes its task. Starting, stopping, accepting and rejecting stay the owner's.
- **Rusty Buns fit.** Every repo page says how easily `rustybuns init` could ship the repo as a desktop binary, a Worker and a server: ready, likely, needs work or poor, with the reasons.
  It reads the top level, `package.json` and any vite config, and asks the CLI's own detector (`@rustybuns/cli/fit`), so the two never disagree.
  Frameworks `init` doesn't infer yet (Next.js, SvelteKit, React Router / Remix, Nuxt) link to the issue tracking them; `node:http` servers, native addons and monorepo roots pull the verdict down.
  `GET /api/repos/:o/:r/fit`.
- **The dependency doctor.** On the repo page the owner turns it on (on up to 10 of their repos) and tunes it: how often (6 hours to a month), up to which level (patch, minor, major), how old a release must be (3 days by default, since a bad or hijacked release usually gets pulled within days), and what never to touch.
  It only proposes a version the current range doesn't already allow, so the lockfile's own updates aren't churned.
  It checks every workspace's package.json too, and asks the registry the repo's `.npmrc` names (per scope or for everything), with tokens from the owner's own `~/.npmrc` on the desktop, each sent only to its own host.
  What's worth taking lands on a branch, `deps-<date>`, edited by `agent-deps` and ready to merge, with the lockfile to match: the repo's lockfile picks bun, npm, pnpm or yarn, and on the desktop it is regenerated in a throwaway clone with install scripts off.
  With tests on (the owner's choice, since it runs the repo's own code), each update is first installed and tested in a throwaway clone that is deleted afterwards: a temp dir on the desktop, or on Cloudflare a fresh `AGENT_SANDBOX` container per try, for the site's admins only (it's there only with hosted agents on, `CODESPLITTER_AGENTS=1`, and bills container time), where git, the install and the tests run as a user apart from the agent CLI's, who can't read the agent's logins (#646); if they break together, each is tried alone and only the passing ones go on the branch.
  The owner can also pick a coding agent (claude, pi or opencode; `fix_with` takes no other) to fix an update that broke the tests, on the desktop: in the same kind of clone, with the update installed, it gets the failing output, the package's changelog, the repo's commits that touched the package and where it's used, and patches as many files as it needs; the tests run after each try, up to the owner's limit (3 by default).
  A fix that passes lands on the same branch, blamed on `agent-<harness>`; one that doesn't is left out with its last output.
  That fixer is one step of the **on-fail chain** (#861), which the owner builds from icons on the repo page, ordering and toggling them (`on_fail`, `["fix"]` by default): 🔁 retry the update, in case the break was a flake; 🤖 the fixer; 🔎 the fixer told to search the web for known breakage first (claude only, with its WebSearch tool, which runs on Anthropic's side so a container needs no more hosts); 📌 hold the release back, off the branch and skipped by later runs until the owner clears it from the held list; ↩️ roll back to the newest release one level smaller that passes (a major tries the newest minor, then the newest patch; a security fix is never rolled back); 📝 file the break as an issue in the repo's doctor list (`GET /api/repos/:o/:r/deps/issues`), once per release, tagged `force-fix` for a security update and `research` for any other, and end the chain; 🔔 email or notify the owner, once per release.
  Each update's chain stops at the first step that works and is capped as a whole: tries (test runs plus agent tries, 6 by default), minutes (30), and dollars of AI ($2), which counts what claude's JSON answer says each try cost and is checked before each try; pi and opencode report no cost, so they aren't counted.
  The report shows each step's icon with ✓, ✗ or – (skipped, with why), so it says which step settled each update or that the chain gave up.
  The owner can also **rank the packages they care about most** (#862), dragging them into order on the repo page (`rank`, up to 20, highest first), so a clash is settled by rule rather than by luck.
  Peer ranges first, before anything installs: each ranked update, highest first, keeps its target, and a lower one in the same package.json whose target falls outside the higher one's `peerDependencies`, or whose own peers don't take the higher one's target, is re-picked to the newest release that fits both and passes the doctor's other rules (level, minimum age, held back), or else stays where it is (`yielded`).
  Ranges read the way npm reads them (`||`, `^`, `~`, comparators, `18.x`); one it can't read counts as a fit.
  Then, with tests on, updates that each pass alone but break together are added in rank order, each kept only if it still passes with the ones above it; the unranked ones go on together after them, or are all left out, as before.
  A security fix never gives way, and unranked packages impose nothing, so with no ranking a run works as it did.
  The report says what each one gave way to and why.
  "Bring these up, solve around them": `POST …/deps/run {rank}` ranks for that run alone, leaving the saved ranking as it is, and the report says so.
  With **previews** on too (`preview`, off by default, #864, since it costs deploy time), what passed the tests is checked against a real deploy before it goes on the branch: the same preview deploy the owner starts by hand, with the branch's files laid over the clone, deployed to its own `preview-<id>` stage, checked to answer without a 5xx, and destroyed; never a real stage, since only a person ships.
  Without tests the deploy is the whole check.
  If the preview fails, each update goes up alone to find the one that broke it, that one goes down the on-fail chain (whose retry and roll back then have to pass the tests and a preview, and whose fix has to pass a preview after the tests), and what's left goes up together once more.
  Each preview counts against the owner's preview-deploy rate limit and is logged with their previews, by `agent-deps`; one that can't go (over the limit, or out of the run's time) keeps what it would have checked off the branch, for the next run.
  Previews run on the desktop app, with its logins, or on the site (#900) in the repo's hosted deploy container with its deploy key, when hosted deploys are on and the owner may use them: main's checked tip with the doctor's files laid over the clone, in an alarm of its own, counted against the owner's preview limit and the site's `containers` minutes, with no Alchemy state kept.
  A run there hands the preview over and puts nothing on a branch (the report's `waiting`); the next hourly cron runs the doctor again, asks with the same files, and gets the result, kept by commit, folder and files. Finding the update that broke one takes a run per preview, and files an AI fixer wrote wait for the desktop, so the keys never run them.
  With no tester there and container checks on (`CI_RUNNER`), the repo's own checks run on the same files alongside (#1294): main's tip with them laid over, in a check container with no secrets, counted against the owner's `checks` limit and the `containers` minutes. What fails them doesn't deploy, the branch waits for both, and the report's `checks` says how they went.
  **🪏 Digs** (#863, `digs`, up to 10, one per package): the owner names a future release of a dependency to watch for: `major` (the newest release of the next major line), a dist-tag (`beta`, `next`, `rc`, read from the registry's `dist-tags`) or an exact version.
  Each run looks for it, past the level and the ignore list since the owner asked for it by name, and once it's out tries it in the throwaway clone on top of what passes (in place of that package's own update), down the on-fail chain if it breaks (↩️ skips a dig, since the owner asked for that release).
  The report shows each dig as waiting, already in the range, held back, or out with how its tests went, and the owner hears once when one is first tried.
  Tries need tests on.
  With 🧺 "take it when it's green" on, one that passes (or that a fixer got through) goes on the branch, once it's as old as the minimum age; a prerelease is pinned exactly, a release keeps the range's `^` or `~`.
  A fix to a dig that isn't taken stays off the branch.
  Every run also asks [OSV](https://osv.dev) (GitHub's and npm's advisories) whether the version each range starts at has a known vulnerability.
  A vulnerable one is moved to the first release that fixes it, past the level and the minimum age, since the advisory and not the release says which version is safe, and raising the range makes every install take it whatever the lockfile held; the update says which advisories it fixes.
  One with no fixed release yet, or on the ignore list, is listed in the report as exposed.
  If osv.dev can't be reached the run goes on without it and says so.
  It runs from the Worker's hourly Cron Trigger (`crons` in `rustybuns.config.ts`), which Rusty Buns runs as a minute timer on the desktop.
- **The supply-chain watch** (`src/watch.ts`, #614).
  The same hourly cron polls each agent platform's status page (Anthropic, OpenAI, GitHub, npm and Cloudflare, at `/api/v2/status.json`) and keeps one line each; one that doesn't answer reads unknown.
  It also reads OSV's npm list of changed advisories (`modified_id.csv`, newest first) down to where it stopped last hour, at most 100 at a time, oldest first, and keeps every malicious-package advisory (`MAL-…`, from the OpenSSF malicious-packages feed); a withdrawn one is dropped.
  Every hour it sweeps every repo (a sweep that runs out of time picks up where it stopped the next hour, and one that new advisories arrived during runs again), checking each package.json (each workspace's too) against all the advisories kept: a dependency is a hit when its range could install a poisoned version, or the whole package is malicious, whether or not the repo's doctor is on and whatever version the range starts at.
  A sweep that runs out of time picks up where it stopped next hour.
  The repo's owner sees its hits, and the status lines, in the Dependencies section; `GET /api/watch` gives the status lines, and your repos' hits.
  Optional, and off unless the deploy sets `CODESPLITTER_WATCH_NEWS=1` (binding `WATCH_NEWS` and `ANTHROPIC_API_KEY`): once a day the cron asks Claude (Opus 5.5 at low effort, with web search, at most 5 searches) for the past week's news of compromised npm packages, and keeps each incident whose link was one of the search's results, for 30 days.
  It's marked **unverified** in the Dependencies section and in `GET /api/watch`'s `news`, and never makes a hit, since nothing checks what the page says.
  The run is booked before it starts, so one that fails waits a day too.
  Cost: about $0.05 of searches ($10 per 1,000) plus the tokens the results bring in, roughly $0.10 to $0.30 a run, so under $10 a month.
- **Deploy for real.** Next to preview deploys, the owner ships the repo's Rusty Buns stack to a stage they pick (`prod` by default) and leaves it up: clone, install, deploy, check.
  Only a person ships.
  The owner presses Deploy, or turns on "ship when I commit to main", and then only their own commits ship it; crew and agents (the dependency doctor too) never start a deploy.
  A commit during a deploy ships once more afterwards.
  A stack that adopts live resources ships only once the owner marks the repo as production.
  Every deploy and preview is logged (who, which commit, which stage, the result and the end of its output), and each repo keeps its last 50 of each.
  On the desktop it uses the logins on this machine; on Cloudflare it can run hosted, with a stored deploy key (below).
- **Webhooks for CI/CD.** The owner adds webhook URLs to a repo, each hearing some of `commit` (main catalogued and pushed to git), `branch.opened`, `branch.merged` and `deploy.finished`.
  Each delivery is GitHub-shaped JSON (a `push`, a `create`, a merged `pull_request`, a `deployment_status`), signed with HMAC-SHA256 of the body in `X-CodeSplitter-Signature: sha256=…` using the hook's secret, shown once.
  Every delivery is logged with the answer it got; every try is a message on the `HOOKS` Cloudflare Queue (sqlite in the desktop's own process), and a failed one books its next try on the queue after 1, 5, 30 and 120 minutes.
  Any can be sent again by hand.
  A hook's URL can't be a private, loopback or link-local address, and on the desktop each delivery checks where its host resolves first.
  `GET|POST /api/repos/:o/:r/hooks`.
- **Security audit log.** Making or revoking an API or CI token, adding or removing crew, making, revoking or claiming an invite, flipping visibility, adding or deleting a webhook, setting or removing a deploy key and deleting a repo each leave an append-only row: who, signed in how (cookie, token, OAuth, a queued job, an invite) and with which token, what, where, when and the caller's country.
  The owner reads a repo's on its page (`GET /api/repos/:o/:r/audit`, a deleted repo's too), and you read yours under your tokens (`GET /api/tokens/audit`).
  Invite links and CI tokens are kept as SHA-256 hashes, shown once; CI tokens expire (90 days by default).
- **One command palette (⌘K), one API.** Every action in the UI is a single API call, and the palette shows it next to the command, so people and agents do the same things the same way.
  The page also hands the palette to agents in the browser as [WebMCP](https://webmachinelearning.github.io/webmcp/) tools (`document.modelContext`, where the browser has it): each command on the current page is a tool (`share_lines`, `cut_lines_out`, `commit_this_file`, …), plus `current_page`, `open_page`, `list_files`, `read_file` and `select_lines`.
  They're registered again on every route, act as whoever is signed in, and answer with the page they left you on.
  To build your own UI, or drive it from an agent outside the browser, every call the page makes is in the API reference: `GET /api` as JSON, `/reference` to read (⌘K "API reference").
  It lives in `src/api.ts`, and a test fails if a route or a palette call is missing from it.
- **Outside agents: an OpenAPI spec and personal API tokens.** `GET /api/openapi.json` describes every palette command and the reads each view makes, with request and response shapes, so a script, Claude Code, or a gateway like [Executor](https://github.com/usefulsoftwareco/executor) can drive the app.
  Make a token on your profile page (read-only, or read and write; 1 to 365 days) and send it as `Authorization: Bearer cst_…`.
  It acts as you and counts against your rate limits, but it's never an admin, can't make tokens, sign in or out, or open live sockets, and only its hash is stored.
  Operations that can't be undone or ship code (delete a repo, merge, commit, deploy) carry `x-codesplitter-risky: true`: set them to need approval in the gateway's policy.
- **An MCP server.** `POST /api/mcp` is a remote MCP server (Streamable HTTP, no sessions) whose tools are the OpenAPI spec's operations, one per `operationId`, so the two never drift; each tool call is that HTTP call, made with the client's own token.
  Add it with `claude mcp add --transport http codesplitter https://<site>/api/mcp` and it signs in with OAuth (below), or pass `--header "Authorization: Bearer cst_…"` where there's no browser.
  Every MCP client gets the same sign-in from the URL alone, so the site only ever shows the one command and the URL (the profile page's **Connect your AI** box, ⌘K "Connect your AI", and `/mcp`), never per-client steps.
  `/mcp` lists every tool in words, with how to connect (`GET /api/mcp/tools` as JSON).
  A read token lists only the reads, and the risky operations are marked `destructiveHint`, so the client asks before calling them.
- **A CLI.** `bun cli.ts` (`apps/codesplitter`) is the same tools as commands, for an agent that would rather run a shell command than speak MCP: `bun cli.ts tools`, `bun cli.ts help read_file`, `bun cli.ts read_file --owner ryan --repo lab --path a.ts`, `--body JSON` (or `-` for stdin) for the ones that take one.
  Point it at a site with `CODESPLITTER_URL` and `CODESPLITTER_TOKEN` (or `--url`, `--token`); on the desktop, `--as NAME` signs in as a handle.
  Its commands come from the same list as the MCP tools, so the API, MCP and the CLI never drift.
  It sends its own user agent, so insights counts it as `cli`.
- **OAuth sign-in for apps.** Instead of copying a token, an app can sign in: Executor's Add account, or an MCP client added with no header (`claude mcp add --transport http codesplitter https://<site>/api/mcp`), whose 401 points it at `/.well-known/oauth-protected-resource/api/mcp`.
  It's OAuth 2.1's authorization code flow with PKCE (S256), public clients only (`src/oauth.ts`, metadata at `/.well-known/oauth-authorization-server`, and an `oauth2` scheme in the OpenAPI spec).
  A consent page asks you, signed in, to allow it read or read-and-write.
  An app on your own computer (a `127.0.0.1`/`localhost` redirect) can use any `client_id`; anything else registers (`POST /api/oauth/register`) and only goes back to the https URL it gave.
  Access tokens are API tokens an hour long, with the same limits; refresh tokens rotate on each use and last 30 days from the last (a year at most), and an old one used again ends the grant.
  Apps you've signed in show under your tokens on your profile page, and signing one out stops its tokens at once.
- **The game.** Every repo is a level of a first-person game (`play.html`): you're in the backrooms of the codebase, folders are rooms, files' lines are pasted on the walls, and they tear off and come at you as paper birds and wacky waving tube men.
  A file's type guards (`isRecord(x): x is …` and friends) crawl off its wall as noodle monsters, knots of their own lines that follow you from room to room; each swat snaps off a strand.
  You tear the repo's README off the wall, roll it up 🗞️ and swat them like flies; players in the same room can bop each other with theirs.
  One `GameRoom` Durable Object per level or repo is the lobby on its page.
  Pick a mode in the lobby: **horde** (the above), **wreck it** (a panic room: everyone smashes the walls, lava lamps and furniture made of the code, against the clock; nothing in the real repo is touched), or **smash the removed** (from a file's History or one of its commits: every line the diff took out is a desk, chair, shelf or lamp clad in that text; the lines it put in stand in ink, untouchable).
  Whatever breaks splits in two, text and all, with a beat of hit-stop and a camera kick; the halves tumble (paper flutters down like a leaf, lands face up), get punted when you walk into them, and split again each time you swat them, until they're shreds that crumble to confetti, so a wreck cleans up after itself.
  What's broken is kept by the room for the round, so everyone, late joiners too, sees the same wreckage.
  Each material has its own synth impact: thud, crash, shatter, splinter, then debris settling.
  On a phone there's no pointer lock: a stick walks (push it all the way to run), a drag anywhere else looks, and **swat** (tap, or hold to press) and **jump** buttons sit on the right.
- **The feature list** is `src/features/`, one file per feature (`<id>.json`: its icon, title and what), in the order `src/features/order.txt` gives, one id per line; one it doesn't name yet goes last.
  `build.ts` turns them into `features.json` (`features.ts`), so two branches that each add a feature merge clean.
  The home page shows it as a strip that scrolls sideways forever, and `/features.html` lists it in order: drag the cards (or use their arrows) to reorder, then Copy order.txt and paste it over that file.
- **Your profile is your own HTML and CSS** (sandboxed, no scripts), plus **playlists**: line ranges from any file you can see, read live.
  A track holds its lines by id, so it follows them as the file changes around them.

**Accounts** are Better Auth on D1: GitHub, Google, or email and password, from a drawer on the right.
They're on whenever `BETTER_AUTH_SECRET` is set; without it (the desktop, tests, demos) a name in a cookie is all it takes.
After signing in, everyone picks a handle of six or more characters (`POST /api/handle {name}`, with `GET /api/handle?name=` checking it as you type), once and for good: it's shown as `@handle` everywhere.
Short handles are an admin's to give out: `POST /api/admin/handles {handle, email}`, and whoever first signs in with that email, verified, gets it without picking.
GitHub and Google emails come verified.
Email accounts get a verification link at signup and a "Forgot your password?" link when the Worker can send mail: deploy with `CODESPLITTER_MAIL_FROM=accounts@your-domain` once that domain is onboarded to Cloudflare Email Sending (Workers Paid: 3,000 emails a month included).
Without it there's no account email, so an email account can't verify or reset, and only GitHub or Google sign-in gets grants.
Those emails count against the `mail` rate limit (5 an hour per IP).
Aliases on the desktop can be any length.
No person gets an `agent-` handle (signup, alias login or grant): those are the collaborators coding agents edit as.

**On your phone**, the desktop pairs instead of signing in.
It listens on 127.0.0.1, and every request needs its per-launch token, so a tunnel alone lets nobody in.
Signed in on the desktop, the 📱 button in the header shows the `tailscale serve` line for this launch's port and makes a pairing link for the address you give (`https://<mac>.<tailnet>.ts.net`): a one-time code from `POST /__rb/pair` that works for five minutes and trades for the token cookie, as the desktop's own launch does.
The drawer draws the link as a QR code too (`@rustybuns/util/qr`, nothing fetched), so the phone can just scan it.
Or `bun run phone` (in apps/codesplitter) does it all from a terminal: it finds the running desktop's port and launch token in `~/.codesplitters/desktop.json`, runs `tailscale serve` (`--off` stops it; `--cloudflare --public` or `--cloudflare --tunnel <name> --hostname <host>` use Cloudflare Tunnel instead), mints the code and prints the link with its QR code.
Through the tunnel the browser's Origin is `https://` while the desktop sees `http://`, which the app's same-site checks accept for the same host.
The phone then gets everything the desktop does, Agent button included.
Restarting the desktop signs paired phones out; start it with `RB_LISTEN=127.0.0.1:4800` to keep the port.

**Rate limits** (`src/limits.ts`) cap what costs money or invites abuse: sign-ins and new accounts per IP, and per handle digs (Artifacts imports), GitHub lookups on the site's token, code search, new repos, files, branches and webhooks, fresh starts, live line edits, commits (Artifacts pushes, branch merges included), shares and collections, hosted agent runs, preview deploys, hosted deploys (the Deploy button), and dependency-doctor runs started by hand.
Two rules are site-wide budgets that count everyone together, admins included, since what they cap is the site's bill: **hosted runs** (coding agents, conflict agents and feed digests on the site's API keys, 30 a day) and **container minutes** (container checks, 600 a day, about $8 a month at worst).
A hosted run is also stopped at its 15-minute deadline, however many times its CLI has gone round.
Each counts in fixed windows in D1, and a request over its cap gets a 429 with `retry-after`.
Line edits count the same whether they're POSTed or sent over the file's WebSocket: the Worker works out who a socket counts as when it opens, and the file's DO counts each edit, answering one over the cap with a `nack` that carries `retryAfter`.
Only requests from the internet count (Cloudflare stamps them with `cf-connecting-ip`), so the desktop and the Worker's own calls never do, and admins are never limited.
Admins tune each rule on the rate limits page (the gauge in the top bar, `#/admin/limits`; `GET|PUT /api/admin/limits`): its cap, its window, and what happens to a caller over it.
Under each rule is what callers actually got: their count per window across every window the sweep still keeps (about the last day), as low, median, mean, p90, p95, p99 and worst against the cap, and how many caller-windows went over.
**Reject** answers 429, **log** lets the request through and notes it, and **flag** lets it through and lists the caller at the top of the page.
Digs, preview deploys and doctor runs can also **queue**: the request waits in a D1 line (`limit_jobs`) and answers 202 with the caller's place and about when it runs, and once their window has room it's replayed as them, when the page polls `GET /api/jobs/:id`, or, with nobody polling, when its message on the `JOBS` Cloudflare Queue comes due (each queued request sends one, delayed until its window ends; the hourly cron sweeps up any a message missed).
The replay answers as the request would have (a preview's run, a doctor's report or `{running}`), and the page goes on polling the run itself.
The line holds one window's worth.
A caller who leaves the page finds their queued requests on their profile (`GET /api/jobs`): waiting ones with their place in line, finished ones linked to the repo they made or showing the error they hit, and the top bar shows a count while any are waiting.
Line edits and sign-ins can't queue: a queued edit would come back a conflict.
Nor can hosted deploys: one replayed while another runs would only get a 409, so their rule flags callers over the cap by default instead of rejecting them.
The page shows this window's hits and callers per rule, plus a week's log of each time a caller first went over in a window, each with a reset (`POST /api/admin/limits/reset {who, rule?}`) that clears their counts.
The hourly cron clears windows that have ended, and log entries and finished jobs older than a week.

**Checked on Cloudflare** (2026-10-09, Workers, D1, Durable Objects, Artifacts): three agents edited one file at once, cataloguing pushed a commit to Artifacts that a stock `git clone` and `git pull` fetched, a second catalogue chained onto the first, private repos answered 404 to others, search found catalogued code, and an edit streamed live to an open page.

**A real Deploy from the desktop** (2026-10-10): `scripts/deploy-check.ts` makes a throwaway one-Worker app into a repo in the running desktop app, commits it, sets a stage and presses Deploy through the same API calls as the Deploy panel, with nothing faked.
Clone, `bun install`, `rustybuns deploy` and the check went green in 20 s.
A second Deploy updated the same Worker from the kept Alchemy state, then `--destroy` took it down.
Run `bun run desktop` and then `bun scripts/deploy-check.ts --url … --cookie …` with `CLOUDFLARE_ACCOUNT_ID` set (see the script's header).

**The whole journey with a real app** (2026-11-03): `bun scripts/deploy-check.ts --app ../frameworks/hono-example --cli local --try --preview --drop COUNTER` pushes an example app in as a repo, then runs Ship's Build and plan, a preview (up on `preview-<id>`, answered, destroyed in 25 s), a real deploy, a commit that drops the KV binding (the redeploy is refused: it would delete the data), and a destroy. 52 s, nothing left on the account.
Since #3354 the commit that drops the binding is planned against the stage first (`POST .../deploy/plan`: main cloned, the stage's kept Alchemy state put back, `rustybuns plan --stage X`), and the plan lists `COUNTER delete`, `Worker update`, `Worker/COUNTER unbind` before anyone presses Deploy; the redeploy is armed for that plan's commit (`{plan: id}`, 409 once main moves) and still refused by the guard; the stage then comes down through Deploy settings' **Tear down** (`POST .../deploy/destroy {stage}`, asked twice, a stage marked Real only once its name is typed). 61 s.
In Ship, Preview sits between Plan and Stage, with the live URL while the preview is up.
The same journey on more examples (2026-11-05): elysia-example (3 min) and react-router-example (4.5 min, SSR with KV) go green end to end, and svelte-spa-example (built assets, no bindings) goes green through preview and two deploys to the same Worker.
react-router needed the stack's Build to record `build/` rather than a hardcoded `dist/`, and svelte-spa needed `wrangler` in its own devDependencies: a desktop deploy reaches this machine's Cloudflare login only through a wrangler the app installs, and the run's note now says so.
The rest are walked as they change, not all at once (#3649): `bun scripts/deploy-changed.ts` runs the journey on each framework example whose folder changed since `origin/main`, and when only the deploy machinery changed (Ship's try, preview and deploy routes, the CLI's deploy glue) on one example a day from a rotation; `--list` says which and why without deploying.
`--cli local` packs this checkout's `@rustybuns/*` and the pinned deploy set: npm's `@rustybuns/cli` 0.1.11 predates the Alchemy beta.84 provider packages, so an app outside the monorepo fails its plan with it until the next release.

**The same check on the live site** (#309): `bun scripts/deploy-check.ts --hosted --url https://codesplitter.notryanquinn.workers.dev --cookie '<your session cookie>'`, with `CLOUDFLARE_API_TOKEN` (a token scoped to *Workers Scripts: Edit* only) and `CLOUDFLARE_ACCOUNT_ID` set.
It signs in as an admin with that cookie, stores the token as the repo's deploy key, deploys twice in the site's `DeployRunner`, and fails unless both go green on the same Worker URL with the token never in the log.
It also says whether the deploy step's log streamed and how long each run took.
`--hosted --destroy` deletes that Worker and the stored key; delete the token in the dashboard after.

On the desktop, Artifacts is a Rusty Buns twin: bare repos in `~/.codesplitters/artifacts`, served by `git http-backend` behind each repo's tokens, so it needs `git` installed.
On Cloudflare, Artifacts needs the Workers Paid plan (10k operations and 1 GB a month included).

### Stress testing the free modes

`bun run stress` (`scripts/stress.ts`) runs the app in-process on the local twins, with webhook sends caught by a stub, so nothing leaves the machine and nothing is billed. It fires `cap + 25` concurrent requests at each rule that costs nothing to hit (repos, files, branches, search, hooks, commits, line edits) and checks that exactly `cap` get past the limiter, the rest get a 429 with `retry-after`, none is a 5xx, and the counters agree. Then it puts ten hooks on a repo and storms them with branches and commits: every event must reach every hook once and signed, a receiver that answers 500 or throws must book a retry, and a pile of redelivers at once must each go out once. Dig, GitHub lookups, hosted agents, previews, deploys, container checks, the dependency doctor and fresh starts are left out because they cost money in the cloud. Run on 2026-10-13 it held on every rule; line-level commits are the slow one (about 250 ms each).

The plan for testing the paid paths without a bill, and the capped live smoke, is in [docs/smoke-and-stress.md](docs/smoke-and-stress.md).

### Deploying (Cloudflare)

The steps from config to the world, in one table: [docs/alchemy.md](docs/alchemy.md).

`rustybuns deploy` owns the live site: Alchemy took over the wrangler-made Worker `codesplitter` and D1 `codesplitters-db` on 2026-10-09 (`targets.edge.adopt`), Durable Object storage intact.

**Releases go through `scripts/release.ts`.** The owner runs `zsh ~/release-codesplitters.sh` (a copy of `scripts/release-codesplitters.sh`, which each run refreshes from main, so a fix to it can't sit unused in the repo), which puts a release worktree of the agent-office clone on `origin/main` and hands over to it.
It fixes what it can (a locked 1Password, an expired wrangler login, Docker not running, the `wrangler.jsonc` and `.env.schema` that plan regenerates, main moving while you read) and stops on anything that could lose data or cost money: a plan row that deletes, replaces, unbinds or makes something, and the CLI's own warnings (a data delete, state under an old app name).
It always plans before it deploys, says so up front, and pings when a y/N is waiting (the terminal bell and a macOS notification with a sound), since the deploy question is the step that gets left.
`--checks` lets the first `CI_RUNNER` through and remembers that checks are on.
Its checks run against plans as `rustybuns plan` really prints them (Alchemy's rows through Effect's `[time] INFO (#1):` log prefix, the owner's own run among them) in `test/release.test.ts`, so a release fix is a PR, not a hand edit.

**The codesplitters names moved (#809, #825).** The D1, queues, R2 bucket and Vectorize index are `codesplitter-*`, and the app (which names the Alchemy state) `codesplitter`, since 2026-10-11; the one-time copy that moved them is gone.
On Cloudflare a rename replaces a resource and deletes the old one's data, so a deploy that renames one without `--allow-delete` is refused.
The Artifacts namespace keeps the name `codesplitters`, since every repo's stored remote names it (#823), and the desktop keeps its data in `~/.codesplitters`, moving its `codesplitters-db.sqlite` and queued messages to the new names itself (`renamedFrom`).
Its state is shared by every worktree of a clone (`.alchemy/state` links into the clone's `.git/rustybuns/alchemy/`), so deleting a worktree doesn't lose it, but a different clone, or a new stage (`--stage`, `$ALCHEMY_STAGE`; the default is `live_$USER`), starts empty.
With an empty state, `plan` says `create` for the Worker and D1, and says first that those creates are adopts: the deploy takes over the live ones by name rather than making new ones.
Anything else it marks `create` is really new.

**D1 has two migration ledgers, and only Alchemy's counts.** Wrangler applied 0001–0009 and recorded them in `d1_migrations`; on adoption Alchemy copied that history into its own `__alchemy_migrations` and has applied every migration since, leaving `d1_migrations` frozen at 0009.
So `wrangler d1 migrations list codesplitter-db --remote` shows everything after 0009 as pending though it's all applied.
Never run `wrangler d1 migrations apply --remote`: it would run those again and fail partway.
New migrations go in `migrations/` and the next `rustybuns deploy` applies them.

**Guards on stored data (`test/data-guards.test.ts`).** Three things fail a PR before it can strand or erase what's live:
- *Durable Object classes.* `wrangler.jsonc`'s migration tags only append. A tag already deployed can't change (Cloudflare code 10074), and `deleted_classes` erases that class's data, so it needs the tag named in `MAY_ERASE`. New tags go at the end of `LEDGER` in the test.
- *D1.* A migration with `DROP TABLE`, `DROP COLUMN` or `DELETE FROM` carries `-- destructive-ok: <why the rows are safe to lose>`. The table-rebuild pattern (copy, drop, rename) counts.
- *A file's Durable Object.* Its storage has no schema version, so the shapes of the keys it writes are pinned (`KEY_SHAPES`), and every dump in `test/fixtures/file-do/` must load in today's code and read back the same. Changing the layout means reading the old keys until those pass, like `DocStore` reads the old single `doc` key. Never edit a dump; add one for the new layout with `FREEZE_FILE_DO=<new-name> bun test test/data-guards.test.ts`.
To see what's applied:

```sh
npx wrangler d1 execute codesplitter-db --remote --command "select name, applied_at from __alchemy_migrations order by id"
```

```sh
cd apps/codesplitter
export CLOUDFLARE_ACCOUNT_ID=<your account id>        # wrangler can see more than one account
unset CLOUDFLARE_API_TOKEN                            # rustybuns reads wrangler's login itself
bun ../../packages/cli/src/index.ts plan              # expect no changes, or only updates
bun ../../packages/cli/src/index.ts deploy --yes
```

### Turning on accounts (Cloudflare)

A deploy replaces the Worker's bindings with the config's, so secrets set with `wrangler secret put` are dropped by the next one.
Export them in the deploying shell instead; the config only declares the ones that are set:

```sh
export BETTER_AUTH_SECRET=...     # any long random string: openssl rand -base64 32
export GITHUB_CLIENT_ID=... GITHUB_CLIENT_SECRET=...   # optional
export GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=...   # optional
bun ../../packages/cli/src/index.ts deploy --yes
```

OAuth callback URLs to register: `https://<your host>/api/auth/callback/github` and `.../callback/google`.
Set `BETTER_AUTH_URL` to the site's URL and `ADMINS` to the handles allowed to excavate levels.
The agents demo signs in by alias, so it only runs where accounts are off.

```sh
cd apps/codesplitter
bun agents.ts      # three agents edit one file at once, in-process; prints the blame
bun test test
bun run desktop    # the app in a window; data lives in ~/.codesplitters
```

To watch the agents live, open a file in the app, then point the demo at it with the URL and token the host printed:

```sh
bun agents.ts --url http://127.0.0.1:PORT --cookie 'rb_token_PORT=TOKEN'
```

To put a real coding agent (claude, codex, pi or opencode, installed and logged in) on a file: it edits a copy on disk, and its edit is diffed back into line ops under its own name.
If someone changes a line it also changed, it re-runs on the new text (`--retries`, default 2).
After the last run their version is kept and the conflicts are printed.

```sh
bun agent.ts --harness claude --url http://127.0.0.1:PORT --cookie 'rb_token_PORT=TOKEN' \
  --as agent-claude --repo owner/name --path src/app.ts --task "add a doc line to every function"
```

Each CLI brings its own login and model.
`--model` is passed straight through.

| Harness | Install | Login / model |
|---|---|---|
| `claude` | `npm i -g @anthropic-ai/claude-code` | `claude` once to log in |
| `codex` | `npm i -g @openai/codex` | `codex login`, or a custom provider in `~/.codex/config.toml`. Runs in its workspace-write sandbox |
| `pi` | `npm i -g @earendil-works/pi-coding-agent` (1.x; the old `@mariozechner` package is too old for the flags used here) | Defaults to Google, so pass `--model provider/id` (e.g. `anthropic/claude-sonnet-4-5`) with that provider's key in the env, or log in with `/login`. opencode's free tier refuses pi |
| `opencode` | `npm i -g opencode-ai` | `opencode auth login` and a `--model provider/id` from that provider. The free `opencode/*` models refuse runs with codeSplitter' locked-down permissions (no shell), so they don't work here |

A run's edit doesn't land on main as the agent writes it.
The agent works on a branch of its own, `agent-run-<id>`, and when it ends its batch shows on main's file page as a ghost diff: what it takes out struck through, what it puts in as grey rows, with a countdown.
When the clock runs out (8 seconds, `AGENT_REVIEW_MS`; `0` writes main directly as before), the batch merges into main by itself.
While it's on screen the landing waits; editing one of its lines, or Hold, stops the clock until you Accept; Reject throws it away, and each stretch can be left out alone.
Where someone changed a line on main meanwhile, their version stays and the line gets a small "kept yours" mark showing what the agent wanted.
A batch touching build or deploy files, or one the repo's required checks hold, waits for an Accept.
Come back to the page after a while away and a bar steps you through what changed meanwhile.
The crew sees the same waiting batch on the file and their reading it counts too: they can Hold it, while Accept, Reject and leaving a stretch out stay the owner's.
Anyone else who can read the file sees the ghost diff with no controls, with private lines blank (`GET /api/repos/:o/:r/agents/waiting?path=`).

A run has a budget, from its path's policy (#1077, `src/budget.ts`): `codesplitter-budget=80k` in `.gitattributes` is the context it may read, in tokens, and `codesplitter-over=handoff|escalate|downshift` is what happens past it (defaults: lockfiles 20k and config 60k downshift, prose 100k and code 150k hand off).
What a run reads is counted every round, from each CLI's own usage in its JSON output, cache reads and writes included: claude's `--output-format json`, codex's `exec --json`, pi's `--mode json` and opencode's `run --format json`. A run whose CLI reports none (it crashed first) is counted from what went in and out of it, at four characters to the token.
Before it goes round again (a note, or lines that moved under it) it stops if it's past the budget, failed the same way as last round, or would start a third conflict round.
It leaves a caveman-terse note, its own `DONE:`/`NEXT:`/`BROKE:`/`DONT:` lines if it ended its reply with them (the prompt asks), else what's known: what landed, the task, what broke.
Notes its owner sent that it never acted on (one that came in as it stopped, say) lead the note's `NEXT:` in their words, so the fresh agent still gets them (#1090).
`handoff` starts a fresh agent with that note as its whole task, on the branch the stopped one left, whose batch waits, held, till the fresh one is done and then lands as any batch does; `downshift` does the same on the cheapest model; `escalate`, or a third handoff, leaves the held batch and the note to a person.
A self-healing fix task that fails the same way as the one before (the same test or error text, times and durations aside) doesn't get the same task again: the next starts from a note saying what was tried, or under `escalate` it's a person's turn.
Each run on the page says about how many tokens it read and, when it stopped short, "handed off at ~N tokens because …", with its note.

> **⚠️ Super experimental, run at your own risk.** Coding agents run real CLIs that can edit files and run shell commands, and hosted runs spend your API keys.
> They're off by default on Cloudflare: a deploy only includes them when you set `CODESPLITTER_AGENTS=1`.
> Their keys come from 1Password, like the accounts secrets, so there's nothing else to export.

On Cloudflare a Worker is a V8 isolate: it has `node:fs` now, but it can't start the agents' CLIs (claude, codex, pi and opencode are native programs that run shell commands).
So when `AGENT_SANDBOX` is bound (deploy with `CODESPLITTER_AGENTS=1`), the file page's Agent button (`POST /api/repos/:o/:r/agents`, or `bun agent.ts ... --hosted`) runs the agent in a container instead.
Each run starts its own container (`sandbox/Dockerfile`: every CLI plus a small server), hands it the file, and stops it when the agent is done, so nothing bills while idle; `AGENT_SANDBOX` caps it at two at once on the `basic` size.
The CLIs log in with these secrets, read through varlock from the `codesplitter` vault: `ANTHROPIC_API_KEY` (`op://codesplitter/anthropic/api-key`; never a Claude subscription login, which is for your own use, #559), `OPENAI_API_KEY` (`openai/api-key`), `CODEX_API_KEY` (`codex/api-key`).
Each is optional: make the items for the harnesses you use, and the rest stay unset.
Containers need the Workers Paid plan.
A container can't reach the host, so it works with accounts on, and it needs them: hosted runs bill the site's keys, so only an owner listed in `ADMINS` can start one, and with aliases anyone could claim an admin's handle.
Without `BETTER_AUTH_SECRET` the deploy refuses `CODESPLITTER_AGENTS=1` and the route answers 501.
Each run's container only gets its own CLI's keys.
Nor can it go just anywhere (#681): it starts with the internet off, and its HTTP and HTTPS go through the Worker's `EgressGate` (`src/egress.ts`), which lets out only the run's CLI's API (`api.anthropic.com`, `api.openai.com`, and `models.dev` for opencode), GitHub when it has a `GH_TOKEN`, and for the dependency doctor's runs the repo's git remote, npm's and yarn's registries and any the repo's `.npmrc` names.
A cut's tests get nothing.
Anything else gets a 403 naming the host.
On GitHub a hosted agent is nobody until its owner says otherwise: on the dig panel, the bot button on one of their linked GitHubs (`POST /api/github/agent {id|null}`) makes that one the account their agents work as, handed to each run's container as `GH_TOKEN` and `GITHUB_TOKEN`.
Link a bot account and pick it, and the agents' clones and API calls stay apart from yours; the GitHub you dig as is never passed on unless you pick it here too.

### Search across repos (Cloudflare)

Off by default.
Search in one repo is its own `RepoSearch` Durable Object (FTS5).
Across repos, without more, it fans out to at most 50 repos you can see, yours first, then the most recently committed, so a repo past those is missed.
Deploy with `CODESPLITTER_VECTORS=1` and the Worker gets one Vectorize index across every repo (`codesplitter-vectors`, 384 dimensions, with metadata indexes on `repo` and `pub`) and Workers AI to fill it (#636).
Each commit embeds its file with `@cf/baai/bge-small-en-v1.5`, 40 lines a chunk, up to 16 chunks a file (FTS5 still has all of it), tagged with its repo and whether that was public.
A search embeds the words, takes the nearest chunks among public repos and the caller's own, checks against D1 that the caller may still see each repo, and asks the 10 nearest repos' FTS5: their hits come first, then the nearest chunks of files those didn't name.
Before anything's embedded it falls back to the fan-out, as the desktop always does (it has no Vectorize).
A repo made private disappears from other people's searches at once, since D1 decides; one made public is found across repos once the hourly cron has re-tagged its chunks.
The cron embeds up to 200 files an hour that the index doesn't have as committed: everything from before the flag, re-tagged repos, and any embed that failed (`repo_search.stale` counts them).
`POST /api/admin/scale/search-embed` runs one round of that by hand.
A deleted file or repo takes its vectors with it.

Cost: Workers AI's free 10,000 neurons a day embed roughly 5M tokens, and Vectorize on Workers Paid includes 10M stored dimensions (about 26,000 chunks) and 50M queried a month, past which it's $0.05 per 100M stored and $0.01 per 1M queried.
The first backfill is the big spend: about one chunk per 40 lines of every committed file.

### Hosted deploys

Off by default.
Deploy the site with `CODESPLITTER_DEPLOYS=1` and accounts on (`BETTER_AUTH_SECRET`), and an owner listed in `ADMINS` can store deploy keys in the repo's Deploy panel, one per provider the stack's targets use, each scoped rather than global:

- **Cloudflare** (`targets.edge`): an API token with Workers Scripts edit on one account (plus D1 and R2 edit if the app binds them), and its account ID.
- **Railway** (`targets.box` on Railway): a team token, scoped to one team.
- **Hetzner** (`targets.box` on Hetzner): a Cloud API token, read & write, made in the one project it deploys to.

Then Deploy, and their own commits to main if they turned that on, ship from the site instead of their machine.
Each step's output streams into the panel as it runs.
An x86 Hetzner box (`cpx`, `cx`, `ccx`) whose `native/` crates aren't committed as `native/dist/<crate>/linux-x64/` builds them in the deploy container, which has Rust (this adds to the run's time, inside its 13 minutes).
A `cax` (arm64) box's crates need Docker, which the container doesn't have: the run reads the config and refuses before it deploys anything, saying to deploy that one from the desktop.
Railway boxes build their crates in Railway's own image, so they deploy from the site as usual.

**The sealing key comes from 1Password, never your shell.** With `CODESPLITTER_DEPLOYS=1` the config turns on `experimental.wheel: "human"`, and `DEPLOY_SECRETS_KEY` is read from 1Password at deploy time through [varlock](https://varlock.dev) (the copy the rustybuns CLI ships with), behind your Touch ID, straight into the Worker's secret.
Once:

1. Install the 1Password CLI (`brew install 1password-cli`) and turn on Settings → Developer → "Integrate with 1Password CLI" in the 1Password app.
2. In a vault named `codesplitter`, make a Password item named `DEPLOY_SECRETS_KEY` whose password is 32 random bytes in base64 (`openssl rand -base64 32`).
   Elsewhere?
   Point `DEPLOY_SECRETS_KEY_OP` at its reference (1Password's "Copy Secret Reference").
3. `rustybuns generate` writes `.env.schema` (names and the reference, no values).
   Commit it.

**Rotating it.** Changing the item alone would orphan every stored key (and each repo's kept Alchemy state).
Instead:

1. Make a Password item `DEPLOY_SECRETS_KEY_OLD` holding the current key, then put a new one (`openssl rand -base64 32`) in `DEPLOY_SECRETS_KEY`.
2. Deploy.
   Everything sealed still opens, under either key.
3. On the admin page (the gauge in the header), press **Re-seal** under Deploy keys: every key and every repo's state is sealed under the new key.
   Anything that opened under neither is named, not dropped.
4. Delete the `DEPLOY_SECRETS_KEY_OLD` item and deploy again.

- **Write-only.** Only the owner sets, replaces or removes a key (`PUT|DELETE /api/repos/:o/:r/deploy/key/:provider`, `cloudflare`, `railway` or `hetzner`; Cloudflare's without one).
  The API never returns it: it shows who set it, when, and its last 4 characters.
  It's sealed with AES-GCM under `DEPLOY_SECRETS_KEY`, bound to its repo and provider, in D1.
- **Unsealed into one run.** Each repo has a `DeployRunner` Durable Object, so one deploy at a time; each run starts its own container (`deploy-sandbox/Dockerfile`: git, bun, node and a small server) with the keys in its env (`CLOUDFLARE_API_TOKEN` / `CLOUDFLARE_ACCOUNT_ID`, `RAILWAY_API_TOKEN`, `HCLOUD_TOKEN`, whichever are stored), then destroys it.
  A run gets 13 minutes, inside the 15 a Durable Object alarm may take.
  It's a separate image and binding from `AGENT_SANDBOX`: agent containers never see a deploy key.
  The keys are scrubbed from the run's output, even split across two pieces of a stream.
- **Only the hosts it needs** (#681).
  The container starts with the internet off, and its HTTP and HTTPS go through `EgressGate` (`src/egress.ts`), an entrypoint of the Worker that passes a request on only to the repo's git remote, the package registries (npm's and yarn's) and the API of each provider it holds a key for (`api.cloudflare.com`; Railway's `backboard.railway.com` and `storage.railway.app`; `api.hetzner.cloud`), and answers anything else 403 with the host's name.
  The runtime reads the HTTPS with a CA of its own that the image trusts at start.
  Known limits: a Hetzner deploy SSHes to its new server, an address nobody knows before the run, so a run holding a Hetzner key keeps other ports open (its HTTP and HTTPS are still gated); and an install that fetches from anywhere else (a dependency straight from GitHub, a postinstall that downloads a binary) is refused, so the deploy fails naming the host.
- **The same stack each time.** The container forgets, so the repo's Alchemy state is kept by its `DeployRunner` between runs, sealed under `DEPLOY_SECRETS_KEY` (it holds the app's secrets), and put back before the next deploy.
  Without it each deploy would make a new Worker under a new name.
- **Only a person ships.** The owner's button or the owner's own commit; never an `agent-*` handle.
  Refused in alias mode, where anyone can claim a handle.
  Every hosted deploy is in the log with its keys' last 4.
- **Only the owner's code, or code they read** (#646).
  The keys run whatever is on main, so a hosted deploy walks the commits the deploy would clone back to the owner's last approval (`src/deploy-review.ts`).
  Each has to be the owner's own: their commit of a file nobody else edited since its last commit (the file's Durable Object records who did).
  Anything else (a crew or agent commit, the owner's commit of a file with someone else's edits in it, a merge, a mirror's or an import's commits) holds the deploy: the button answers 409, an owner's commit doesn't ship, and the Deploy panel lists what's waiting, shows the diff (`GET /api/repos/:o/:r/deploy/review`) and offers **Approve and deploy**, which approves main's tip (`POST .../deploy {approve: sha}`) and everything before it.
  The runner checks again just before it unseals the keys, and fails the run unless the clone is the very commit it checked.
  Desktop deploys run the same code with the logins on the owner's machine, so they're held the same way (#682): same review, same panel, and the clone has to be the commit that was checked.

What it protects against: crew can change code but can't see keys or deploy targets, and their code only reaches a key once the owner has read it and approved it.
Agents have no keys; code a prompt injection plants waits on a branch for a person.
Agents are on separate branches, containers and CLI keys, and no agent commit deploys.

### Checks in a container (Cloudflare)

Off by default.
Checks that run here are queued for a runner to claim (`src/checks.ts`).
On the desktop the app is that runner (#750): it drains its own queue in-process as soon as checks are queued, and on its 5-minute cron for any left over, one run at a time per repo, in a temp dir on your machine, so there's no `scripts/runner.ts` to start by hand.
On Cloudflare a Worker can't run a test suite, so without a runner of your own the runs wait and are cancelled after 6 hours.
Deploy with `CODESPLITTER_CHECKS=1` and they run in containers instead (`src/ci-runner.ts`): a `CiRunner` Durable Object per repo claims each queued run through the same `claimRun` as any runner, so one run at a time per repo, one per alarm, each in a fresh container (`deploy-sandbox/ci.Dockerfile`: git, bun, and the deploy image's small server) that's destroyed when the run ends.
It clones the run's commit, or main with a branch's files laid over it, runs the check's command, streams the log, and reports.
The container gets no secrets at all, starts with the internet off, and reaches only the repo's git remote and npm's and yarn's registries through `EgressGate` (#681).
A run gets 13 minutes (it's in an alarm).
A newer commit cancels the runs still queued on an older one, and each run counts against the `checks` rate limit, charged to the repo's owner: 30 an hour by default, admins exempt, tunable on `#/admin/limits`.
Its minutes (rounded up, the first taken as it starts) come off the site-wide `containers` budget, 600 a day, which admins' runs count against too.
One over either is cancelled before a container starts, saying so.
No Rust and no Docker in the image, so checks that need them belong on the desktop or a runner of your own.

What it costs (Containers on Workers Paid, priced 2026-10-11, [Cloudflare's pricing](https://developers.cloudflare.com/containers/pricing/)): a `basic` instance is 1/4 vCPU, 1 GiB and 4 GB of disk, billed per 10 ms while it runs, memory and disk as provisioned, CPU as used: $0.0000025 per GiB-second, $0.000020 per vCPU-second, $0.00000007 per GB-second.
A 5-minute run at full CPU is about $0.0023 (memory $0.00075, CPU $0.0015, disk $0.00008), and a full 13-minute one about $0.006.
The plan includes 25 GiB-hours, 375 vCPU-minutes and 200 GB-hours a month, about 300 five-minute runs.
`maxInstances: 2` caps the worst case: two containers busy around the clock is about $41 a month before the included usage.
The clone and installs are egress (1 TB a month included).
To turn it off, deploy again without the flag: the binding goes.

### CI for your public repo, on your own machine

The setup (#978): mirror the public GitHub repo into the desktop app on a machine you own, and set its checks to run `here` or `both`.

```
 GitHub (public repo)                 your machine
 ├─ main, your branches ──mirror──▶  codeSplitter desktop ── runs checks in-process
 └─ fork PRs  ✗ never mirrored         (listens on 127.0.0.1 only)
```

What the code backs up:

- **Fork PRs can't get in.** A mirror's sync fetches upstream's default branch (`refs/heads/<branch>`), and opening one of upstream's other branches fetches `refs/heads/<ref>`; nothing fetches `refs/pull/*`, where fork PRs live (`src/mirror.ts`).
  A fork's `.github/workflows` edit never reaches your machine, and `.github/` means nothing here anyway: what runs comes from `codesplitter.ci`, package.json's scripts, or a required check's `command` (`src/checks.ts`).
- **Nothing listens.** The desktop binds 127.0.0.1, and the mirror is outbound git.
  A runner of your own pulls its work too (`scripts/runner.ts`, `POST …/checks/claim`): another box can join with no open port of its own, as long as it can reach the site.
- **Your hardware.** Checks run with whatever the machine has: Rust, Docker, a big disk, all night.

The caveats:

- **Merged code runs at home.** Review is the gate, so read what you merge.
  A check gets none of your logins (#1010, `src/check-env.ts`): the desktop's queue and `scripts/runner.ts` run the clone and the command with only `PATH` and the locale from your environment, an empty `HOME` and `TMPDIR` of their own, and `CI=1`, so no `gh`, `wrangler`, npm or cloud token, and no SSH agent.
  They still run as you unless you give them a sandbox user, though on macOS `sandbox-exec` keeps them out of your home (they read only the tools on `PATH` there and write nothing there), and their package caches are their own, in your temp dir. For a user of their own: make a standard macOS user with no logins, allow `$USER ALL=(cs-checks) NOPASSWD: ALL` in `/etc/sudoers.d/cs-checks`, and set `CODESPLITTER_CHECKS_USER=cs-checks` for the desktop (or `--user cs-checks` for a runner); every run then goes through `sudo -n -u cs-checks`, in `/tmp`, with umask 000 so the app can still clean up.
  Turn on the pin (the pin button by "Checks run", or `PUT …/checks/settings {pinned: true}`) and only the required checks with a `command` in the settings run: `codesplitter.ci` and package.json's scripts at the commit are ignored, a run queued without a command from the settings is cancelled at the claim rather than falling back to `bun test`, so a merged edit can't change the job on your machine.
- **The mirror is two-way unless you say otherwise.** By default it pushes this copy's commits upstream, never forced.
  That's a way out, not a way in.
  Make it pull-only (`{pullOnly: true}`, #1009) and codeSplitter never writes to GitHub: syncs only fetch, and branch and tag pushes answer 409.
- **Merged main runs here too.** When a sync takes upstream's commits onto main (a fast-forward, a merge or a re-base), the repo's checks queue here on main's new tip, as `upstream` (#1008), beside GitHub's results for it.
  A sync that only pushes this copy's commits queues nothing: they were checked when they were made.
  A pull-only mirror queues them the same way.

### The security model: your code, your app, your provisioning, your destruction

What you hand codeSplitter, and what it promises back.
Each promise below names the test that proves it, as `` `test/<file>` ``: "the test's name".
`test/trust.test.ts` reads this section and fails when a cited test is gone or renamed, and when a `DELETE` route in the API is missing from the destruction table, so the promises can't drift from the code.
`bun run smoke` (`scripts/smoke.ts`) runs every cited test and the stress script, and prints a row per promise.
The gaps are at the end; they are issues labelled `security`.
There are 53 promises today (`test/trust-promises.ts` reads them). Run on 2026-10-14, when there were 51: all held, 321 tests, and every stress rule and faked paid path green.

**Your code.**

- A private repo is a 404 to everyone outside its crew, in search, feeds and follows too.
  `test/codesplitter.test.ts`: "private repos are invisible to everyone else, in search too"; `test/follows.test.ts`: "a private repo only its crew can follow, and only its crew sees in a list".
- Private lines in a public repo reach the crew only; git, search and everyone else get them blank, and a crew remote gets their text.
  `test/codesplitter-github.test.ts`: "private lines in a public repo: the crew reads them, everyone else, git and search get them blank".
- A shared link shows the lines it names and nothing else. It follows them by id, so a line written later between two shared lines shows too, and a shared line that is moved drops out.
  `test/codesplitter-github.test.ts`: "share a few lines of a private repo: live, following the lines, nothing else leaks".
- A `cst_` token is stored as a SHA-256 hash, shown once, always expires, and a read token only reads.
  `test/tokens.test.ts`: "personal API tokens: made once, scoped, limited and revoked"; `test/tokens.test.ts`: "personal API tokens: made once, scoped, limited and revoked".
- No token is ever an admin, and none can make tokens, sign in, or touch the account: a leaked one can't outlive itself.
  `test/tokens.test.ts`: "personal API tokens: made once, scoped, limited and revoked".
- An agent let in by invite gets its own handle and a token held to that one repo.
  `test/invites.test.ts`: "an agent's token reaches its repo only, can't show private lines again, and goes when it leaves the crew (#645)".
- Every answer carries a Content-Security-Policy, no framing, no sniffing and HTTPS only, and a cookie-signed write from another site is refused.
  `test/security.test.ts`: "every Worker answer carries them, and the static pages get the same through _headers"; `test/security.test.ts`: "a cookie-signed write from another site is refused; this site's, a bare one and a bearer one aren't".
- Sign-up, password resets and joining a crew as a person pass Cloudflare's bot check when the site has one.
  `test/security.test.ts`: "sign-up, reset links and joining a crew as a person want the check's answer; agents' door doesn't".
- An agent's edit is blamed on the agent, by the server, so authorship can't be forged.
  `test/agent.test.ts`: "an agent's edit lands as line ops, attributed to the agent".
- A branch that touches build or deploy files says so, and a merge that would ship waits for a person to read them.
  `test/codesplitter-github.test.ts`: "a branch that changes build or deploy files says so, and a merge that would ship waits for the owner to read it".
- Every change to who can get in is in an append-only audit log: tokens, crew, invites, visibility, webhooks, deploy keys, repo deletes.
  `test/audit.test.ts`: "logs who changed tokens, the crew, invites, visibility and hooks, for the owner and on your tokens page".
- A webhook never reaches a private, loopback or link-local address, and every delivery is signed.
  `test/audit.test.ts`: "private, loopback and link-local hosts are refused"; `test/audit.test.ts`: "a delivery to a name that resolves inward isn't sent".
- Over a rate limit is a 429 with `retry-after`, never a 5xx, on every rule that costs nothing to hit; `bun run stress` fires `cap + 25` at each.
  `test/tokens.test.ts`: "personal API tokens: made once, scoped, limited and revoked".

**Your app.** Hosted agents and checks run your code in a container, apart from everything else.

- Only the owner starts a hosted agent on a repo, only an owner in `ADMINS` may bill the site's keys, and nothing runs while accounts are off.
  `test/sandbox.test.ts`: "only the owner starts one"; `test/sandbox.test.ts`: "an owner who isn't in ADMINS can't start one: it bills the site's keys"; `test/sandbox.test.ts`: "with accounts off, nothing runs: anyone could claim an admin's handle by alias".
- Each run gets a fresh container with only its own harness's login, and the container stops when the run ends.
  `test/sandbox.test.ts`: "a run only gets its own harness's logins that are set"; `test/sandbox.test.ts`: "starts the container, waits for its server, and stops it after the run".
- The container starts with the internet off; its HTTP and HTTPS go through the egress gate, which passes only that run's hosts.
  `test/egress.test.ts`: "AgentSandbox starts its container with the internet off and the run's list on the gate"; `test/egress.test.ts`: "forwards a request to a host on the run's list, and refuses any other".
- An agent container never sees a deploy key.
  `test/deploy-hosted.test.ts`: "an agent container never gets the deploy secrets".
- Hosted runs share one daily budget for the site, admins included, and a run past 15 minutes is stopped with nothing landed.
  `test/sandbox.test.ts`: "hosted runs share one daily budget for the site, admins' runs included (#797)"; `test/sandbox.test.ts`: "a hosted run past its 15 minutes is stopped, however many times its CLI went round, and nothing lands (#797)".
- A CLI that fails in the container is a failed run; nothing it left lands.
  `test/sandbox.test.ts`: "a CLI that fails in the container comes back as a failed run, and nothing lands".
- An agent's batch waits for a person on its own branch; a rejected batch never lands and its branch goes.
  `test/agent-routes.test.ts`: "a rejected batch never lands, and its branch goes".
- A check on the desktop or a runner keeps only `PATH` and the locale: no logins, its own `HOME`, and git never asks the keychain.
  `test/check-env.test.ts`: "a check keeps only PATH and the locale: no logins, its own HOME and TMPDIR, package caches apart from the owner's (#1010)"; `test/check-env.test.ts`: "git under a check's empty HOME never asks the keychain: macOS would pop Keychain Not Found".
- The dependency doctor's test clone runs the repo's checks beside it in a container with no secrets, and what fails goes on no branch.
  `test/deploy-hosted-review.test.ts`: "with no tester, the repo's checks run on the same files alongside, in a container with no secrets; the branch waits for both (#1294)"; `test/deploy-hosted-review.test.ts`: "what fails the repo's checks doesn't deploy, and goes on no branch (#1294)".

**Your provisioning.** A deploy key is the most dangerous thing you give us.

- A key is write-only: the owner sets, replaces or removes it, and the API never hands it back, only who set it, when, and its last 4.
  `test/deploy-hosted.test.ts`: "only the owner sets, replaces and removes it, and it never comes back".
- It's sealed with AES-GCM under `DEPLOY_SECRETS_KEY`, bound to its repo and provider: a seal moved to another repo or provider doesn't open.
  `test/deploy-hosted.test.ts`: "a sealed key opens only for its own repo, and each seal is different"; `test/deploy-hosted.test.ts`: "a key sealed for one provider doesn't open as another's".
- A key can't be stored while accounts are off, or by an owner outside `ADMINS`.
  `test/deploy-hosted.test.ts`: "with accounts off, a key can't be stored: anyone could claim the owner's handle"; `test/deploy-hosted.test.ts`: "an owner who isn't in ADMINS can't store one or deploy from the site".
- It's unsealed only into one run's own container, and scrubbed from that run's log, even split across two pieces of the stream.
  `test/deploy-hosted.test.ts`: "needs a key; then runs in its own container with the key in its env, hidden from the log"; `test/deploy-hosted.test.ts`: "a step's output shows while it runs, with a key split across two pieces still hidden"; `test/deploy-hosted.test.ts`: "Railway and Hetzner keys go into the container's env for a box target, hidden from the log like Cloudflare's".
- Only the owner's own code ships, or code the owner read and approved: a crew or agent commit holds the deploy, hosted or desktop.
  `test/deploy-hosted.test.ts`: "the owner's own commit ships when they turned it on; crew commits never do"; `test/deploy-hosted-review.test.ts`: "a crew commit holds the deploy, keys sealed, until the owner approves the diff at that tip"; `test/deploy.test.ts`: "a crew commit holds a desktop deploy until the owner approves the diff at that tip".
- The runner checks again before it unseals the keys, and won't deploy a clone of any other commit than the one it checked.
  `test/deploy-hosted-review.test.ts`: "the runner checks again before it unseals the keys, and won't deploy a clone of another commit"; `test/deploy.test.ts`: "a desktop deploy won't run a clone of another commit than the one it checked".
- One deploy per repo at a time, 13 minutes each, and a run out of time fails and still cleans up.
  `test/deploy.test.ts`: "a commit while a deploy runs ships once more afterwards; a second press is refused"; `test/deploy-hosted.test.ts`: "each command gets what's left of the run's time; a run out of time fails and still cleans up".
- A stack that adopts live resources ships only once the owner says it's production.
  `test/deploy.test.ts`: "a stack that adopts live resources ships only once the owner says it's production".
- The sealing key rotates without losing a stored key or a stack's state, and anything that opens under neither is named, never dropped.
  `test/deploy-hosted.test.ts`: "what the old key sealed opens while it's DEPLOY_SECRETS_KEY_OLD, and an admin's re-seal moves keys and state onto the new one"; `test/deploy-hosted.test.ts`: "something sealed under neither key is reported, not dropped".
- Setting or removing a key is in the audit log, without the key.
  `test/audit.test.ts`: "deploy key changes are logged, without the key".

**Your destruction.** What each delete takes, what it leaves, and the test that holds it to that.

| Delete | What goes | What stays | Proved by |
| --- | --- | --- | --- |
| `DELETE /api/me` | Your account, every repo you own with its files, branches, git and Artifacts, your tokens, grants, sessions and audit rows; your OAuth logins are revoked at GitHub and Google first. | Lines and branches you made in other people's repos, under your handle, which is retired so nobody can pass as you. With `scrub=1`, or an admin's scrub later, `@ghost` takes its place. | `test/privacy.test.ts`: "deleting asks for the handle, then buries the account and retires the handle"; `test/privacy.test.ts`: "the Better Auth rows go, the handle is retired, and the old cookie is no one"; `test/privacy.test.ts`: "deleting the account revokes them at GitHub and Google, before the tokens go"; `test/privacy.test.ts`: "asked for at the delete, @ghost takes its place on lines, ops, commits and branches"; `test/privacy.test.ts`: "a token can't export or delete; only the person can" |
| `DELETE /api/repos/:o/:r` | Every row keyed by the repo (files, branches, cuts, shares, follows, agent runs, checks, Mervin's and Dexter's notes, settings), its scoped tokens, its agent threads' messages and files, and git. GitHub never hears. | The repo's audit trail, for its owner, until the account goes. | `test/codesplitter-github.test.ts`: "the owner deletes a repo, once its name is typed back: rows, files, branches, cuts, shares and git"; `test/codesplitter-github.test.ts`: "a deleted repo's agent runs, threads and switches go with it: a remade one of the same name starts with none"; `test/audit.test.ts`: "a deleted repo's trail stays for its owner; erasing the account takes it"; `test/follows.test.ts`: "deleting a repo drops its follows; deleting an account drops theirs and of them" |
| `DELETE /api/tokens/:id` | The token: its next request is a 401. | The audit row that says it was made and revoked. | `test/tokens.test.ts`: "personal API tokens: made once, scoped, limited and revoked" |
| `DELETE /api/oauth/grants/:id` | The app's grant and every token under it, at once. | | `test/oauth.test.ts`: "you see your apps on your profile and sign them out; revoke ends a grant too" |
| `DELETE /api/repos/:o/:r/deploy/key[/:provider]` | The sealed key. A run already queued fails instead of deploying. | The audit row, without the key. | `test/deploy-hosted.test.ts`: "a removed key fails the run instead of deploying" |
| `POST /api/repos/:o/:r/agents/stop` | The agent's process or container, its claim on the lines, and anything it left. | Its run, marked stopped. | `test/agent-routes.test.ts`: "Stop kills a running agent: nothing it left lands, its claim is lifted, and it shows as stopped"; `test/sandbox.test.ts`: "Stop on a hosted run: the run sees it in D1 and destroys its container, and nothing lands" |
| A preview stage | The stage's Worker, once its checks ran. A destroy that fails keeps the stage's state sealed and a later alarm destroys it in a fresh container, backing off between tries. | | `test/deploy-hosted-review.test.ts`: "a failed destroy keeps the stage's state sealed; a later alarm destroys it in a fresh container, then drops it (#1299)" |
| `DELETE /api/repos/:o/:r/collaborators/:name` | Their seat, and an agent's token for this repo. | The lines they wrote, under their name. | `test/invites.test.ts`: "an agent's token reaches its repo only, can't show private lines again, and goes when it leaves the crew (#645)" |
| `DELETE /api/repos/:o/:r/invites/:id` | The pending invite. | A claimed one's row, without its token. | `test/invites.test.ts`: "only the owner invites; invites expire and can be revoked" |
| `DELETE /api/repos/:o/:r/checks/tokens/:id` | The CI token. | Its audit row. | `test/gh-compat.test.ts`: "CI tokens: the owner's to make, list and revoke; the secret shows once" |
| `DELETE /api/repos/:o/:r/hooks/:id` | The webhook and its secret. | Its deliveries' log, and its audit row. | `test/hooks.test.ts`: "only the owner manages hooks; the secret is shown once" |
| `DELETE /api/repos/:o/:r/branches/:b/files` | The file on that branch; merging deletes it from main and its git. | The file on main until the merge. | `test/codesplitter-github.test.ts`: "a branch deletes a file, and merging deletes it from main and its git (#440)" |
| `DELETE /api/repos/:o/:r/worktrees/:name` | The worktree, changes and all; never main itself. | Its branch, in git. | `test/worktrees.test.ts`: "the worktrees route: owner only, never main itself, and a run's goes when it's removed" |
| `DELETE /api/repos/:o/:r/fresh` | The old git a fresh start moved off, once you ask. | The fresh Artifact. | `test/fresh.test.ts`: "moves git to a new Artifact with the same files as one commit, and keeps the old" |
| `DELETE /api/repos/:o/:r/tags/:name` | The tag here. | A mirror's upstream tag. | `test/mirror-pushes.test.ts`: "tags: fetched from upstream on asking, made and deleted here, pushed up, never clobbered (#879)" |
| `DELETE /api/repos/:o/:r/mervin` | The learning events kept for the repo. | Merges and files; learning stays as set. | `test/mervin-learning.test.ts`: "off by default: nothing is kept; on keeps hashed events; delete removes them" |
| `DELETE /api/shares/:id` | The share link. | The lines. | `test/codesplitter-github.test.ts`: "share a few lines of a private repo: live, following the lines, nothing else leaks" |
| `DELETE /api/beams/:id` | The beam's commit ref. | The branch it came from. | `test/beam.test.ts`: "squashes the stack onto main without its noise, keeps it under refs/beams, and hands over a patch that applies" |
| `DELETE /api/repos/:o/:r/stamps` | Your stamp on that line. | | `test/stamps.test.ts`: "a stamp goes on a line, an agent's too, and follows it by id through edits" |
| `DELETE /api/repos/:o/:r/play-agent` | The key in the line you last copied for your AI, for this one game: the AI's next request with it is a 401. Yours alone, by whoever made it, signed in on the site; no token can ask. | The game and all the AI saved in it, your keys for other games, and anyone else's key for this one. Copying a new line makes a new key. | `test/play.test.ts`: "a maker takes back their own key for one game: it stops at once, the rest stays, and a new line can be made" |
| `DELETE /api/me/programs/:name` | The saved program, by its owner only. | | `test/codemode.test.ts`: "an agent saves a program, reruns it by name with new input, and sees only its own" |
| `DELETE /api/follows/:id` | The follow, by the follower only. | | `test/follows.test.ts`: "unfollow is the follower's alone" |
| `DELETE /api/me/ssh-keys/:id` | The SSH key, by its owner only: the ssh gate's next login with it is refused, since the gate keeps no key list. | Its audit row, with the fingerprint. | `test/ssh-keys.test.ts`: "a key added is found by its fingerprint as whose it is, until it's removed" |
| `rustybuns deploy --hosted --destroy` | The site's own Worker and the stored key. | The API token, to delete in the dashboard. | By hand: it's the owner's command against the live account. |

**Not yet.** Open, each an issue labelled `security`:

- Crew and invited agents can still commit straight to `main`; protecting it is #1426.
- A personal write token or OAuth grant reaches every repo the account does, unless the token is held to one (`repo` on `POST /api/tokens`). Deleting a repo, changing its crew and setting deploy keys take the third scope, `admin`, or the signed-in site (#1427).
- A hosted codex or pi holds only a stand-in for its key and `GH_TOKEN`; the egress gate adds the real ones on the way out (#1655, `src/egress.ts`), and `GH_TOKEN` goes only to harnesses with a shell (#1428).
- Crew can start the owner's hosted agents through heal, `build_ok` is self-attested, and a read token gets a write remote on the desktop; #1429.
- On a laptop, every agent runs as you: the office's secrets and your `gh` login are readable by any of them (#667); [notes/SECURITY_AUDIT.md](../../notes/SECURITY_AUDIT.md) has the whole list.

## Conventions

Most merge conflicts here start on one hot line that two branches both grew ([docs/merge-solutions.md](docs/merge-solutions.md), §5).
These keep growth to whole lines, which merge as plain inserts (#935):

- **One item per line, with a trailing comma,** for objects, types and import lists that grow: the doctor's `Settings`, `Report` and `Update` (`src/deps.ts`), the imports in `src/worker.ts`, the doctor's save body in `src/client.html`.
- **One sentence per line** in README.md, REFERENCE.md and the docs.
  It renders the same.
  A list item's later lines sit indented under its text.
- **One setting, one declaration.**
  The doctor's settings each have a line in `FIELDS` (`src/deps.ts`), and the SQL, the reader, the checks and the API reference are built from it.
- **Migrations are named for when they were written,** `YYYYMMDDHHMMSS_name.sql` in UTC, not the next number, which two branches can both take.
- **A feature is its own file** in `src/features/`, built into `features.json`.
- **A file says its own Layout row** on its first line, `// Layout: what it is`, and `bun run layout` builds the table below from those (`layout.ts`). The table sits between `<!-- generated: bun run layout -->` and `<!-- /generated -->`, so a codeSplitter merge where both sides touched it keeps main's copy and runs the command again, never a card.

## Layout

<!-- generated: bun run layout -->
| File | What |
|---|---|
| `agent.ts` | one real coding agent on one file |
| `agents.ts` | the three-agent demo |
| `deploy-sandbox/` | the deploy container image: git, bun, and the server that runs one command; `ci.Dockerfile` is the check container's image, the same server without the deploy tools |
| `features.ts`, `src/features/` | the home page's feature strip: a file per feature and their order, built into `features.json` |
| `migrations/` | the D1 schema. A new one is named for when it was written, `YYYYMMDDHHMMSS_name.sql` in UTC, not the next number (`test/migrations.test.ts`) |
| `sandbox/` | the container image: the CLIs, and the server that runs one on one file |
| `src/agent-routes.ts` | the file page's Agent button: start a run, list runs |
| `src/agent-run.ts` | runs an agent on a file: snapshot, edit in a sandbox, diff, post, re-run on conflicts |
| `src/archive.ts` | Artifacts: trees (cached), files, first-open materializing, catalogue pushes |
| `src/audit.ts` | the security audit log: tokens, crews, invites, visibility, webhooks, deploy keys and repo deletes, append-only |
| `src/backups.ts` | backup copies: a repo's git, pushed to two or three more places after each commit (desktop) |
| `src/beam.ts` | beams: a git or codeSplitter branch's stack cleaned of noise and squashed into one commit at `refs/beams/<id>`, its page, patch and inbox |
| `src/branches.ts` | branches: forking a file onto one, review, merge |
| `src/budget.ts` | agent budgets (#1077): what a run reads, when it's cut short, and the caveman-terse note fresh eyes start from |
| `src/card.ts`, `src/font.ts`, `src/font-geist.ts` | the cut's social card: a PNG drawn with a bitmap of DejaVu Sans Mono, or Geist Mono |
| `src/check-env.ts` | what a check's command sees: a scrubbed environment, its own empty HOME, TMPDIR and package caches, and the sandbox user if one is set, else (on macOS) a sandbox profile that keeps it out of the owner's home |
| `src/checks.ts` | checks: runs, the merge gate, what runs here (per workspace in a monorepo), the claim protocol, GitHub's results |
| `src/chunks.ts` | levels too big for Artifacts at all: their text files as chunks in R2, read through the cache |
| `src/ci-runner.ts` | the built-in check runners: the desktop draining its own queue, and the per-repo `CiRunner` that runs each check in a container |
| `src/conflict-agent.ts` | one merge conflict (or a settled stretch to fact-check) handed to a coding agent: git's markers in, the settled lines out |
| `src/cuts.ts` | cuts: picking lines and following what they use across files, the cut's branch, running its tests, the share page |
| `src/deploy-keys.ts` | hosted deploys' write-only keys: sealing, the owner's routes, who may deploy |
| `src/deploy-review.ts` | what a deploy (hosted or desktop) may run with the owner's keys: the owner's own commits, or what they approved after reading the diff |
| `src/deploy-runner.ts` | the per-repo Durable Object that runs a hosted deploy in its own container |
| `src/deploy.ts` | deploys: settings, the log, the desktop runner |
| `src/file-do.ts` | the file Durable Object: ops, log, time travel, commits, a live socket |
| `src/fit.ts` | the Rusty Buns fit check: how easily `rustybuns init` could box the repo |
| `src/folder-mirror.ts` | folder mirrors: one folder of a monorepo kept in step as a repo of its own, both ways |
| `src/git-state.ts` | every git state of a repo in one answer, for the bar on the repo page |
| `src/git.ts` | a git push with no git library: objects, trees rebuilt only along changed paths, pack, receive-pack |
| `src/github.ts` | GitHub: a token from wherever there is one, your repos, digging one up as a fork |
| `src/gitpath-data.ts` | gitpath's data for a hosted repo: a file's commits with parents and line counts, and the repo's busiest files |
| `src/gitpath-upstream.ts` | gitpath's history from before the repo was on codeSplitter, read from its GitHub upstream |
| `src/gitpath/gitpath.ts`, `src/gitpath/scene.ts`, `src/gitpath/models.ts`, `src/gitpath/page.ts`, `src/gitpath/build.ts`, `src/gitpath/serve.ts` | gitpath, a file's commit graph in 3D (three.js), a unicycle game on the hot path, and a model per piece of the stack (gitpath.ts is the pure parts, tested in `test/gitpath.test.ts`; scene.ts and models.ts draw the 3D; page.ts is the controls and the game; `bun run gitpath` serves it; data from `scripts/gitpath-log.ts`) |
| `src/harness.ts` | the coding-agent CLIs and the prompt each one gets |
| `src/heal.ts` | self-healing CI: a failed required check, or a merge guard tripping, opens a fix task on the branch |
| `src/hooks.ts` | outgoing webhooks: the owner's hooks, signed deliveries, the log, retries |
| `src/identity.ts` | accounts (Better Auth) or aliases, and handles |
| `src/leaks.ts` | the secrets an agent's edit must never carry into a repo |
| `src/levels.ts` | the levels: import, browse, fork |
| `src/lines.ts` | the line model: ops, conflicts, replay. Pure functions |
| `src/mentions.ts` | @mentions in agent threads: who a message names, kept in their inbox till they open the thread |
| `src/merge-plan.ts` | merge plan (#1155): the open branches in waves, by codeSplitter's own merge as the clash test; the dispatch hint's file guess (#1163) |
| `src/mergiraf.ts` | Mergiraf, a structured merge driver, as a second opinion on a file Mervin left cards in |
| `src/mervin-learn.ts` | Mervin learning (#1511): the repo's D1 events in, plan weights and rule suggestions out |
| `src/mirror.ts` | mirrors: keeping a desktop repo in step with its upstream, through outages, with either side leading |
| `src/model-review.ts` | reviewing a model change by picture: which changed files are models, and the before/after page |
| `src/noodles.ts` | the game's noodle monsters: finds a file's type guards and their line ranges |
| `src/openapi.ts` | `GET /api/openapi.json`, the API for outside agents |
| `src/patch.ts` | a unified diff and a `git format-patch` mail written in JS, for beams on the hosted site where there's no git to run |
| `src/pipeline-bus.ts` | the bus's AI pass: a bus lane with no command leaves into one agent run over every change aboard, its verdict kept per bus |
| `src/pipeline-hooks.ts` | the pipeline's hooks at a merge: an AI's or a person's yay or nay, kept per branch and hook against the branch's hash |
| `src/pipeline-lanes.ts` | the pipeline's lanes driving the checks: each lane's count kept per repo in D1, and Ester's call on a change's files |
| `src/pipeline-routes.ts` | the pipeline's routes: a repo's road for one change (GET .../pipeline), and any pipeline's (POST /api/pipeline) |
| `src/pipeline.ts` | the road every change takes (branch, coordinate, Mervin, Ester's test lanes, yours) and the three places an AI hooks in |
| `src/policy.ts` | policy per path: how live edits go, the merge rule, who settles what is left, how a settled merge is checked, an agent's budget; defaults under the repo's `.gitattributes` |
| `src/protect.ts` | protect main (#1426): an owner setting that keeps crew and agents off main. |
| `src/push-events.ts` | Artifacts push events (#1580): a push that didn't come from codeSplitter goes in the repo's audit log |
| `src/sandbox.ts` | the container Durable Object hosted agents run in |
| `src/share-tokens.ts` | read tokens handed to people other than a repo's owner, recalled when the repo goes private |
| `src/swarm.ts` | digging a big level in parts off the `LEVEL_DIGS` queue, side by side |
| `src/sync.ts` | an agent's text edit to line ops: a Myers diff that keeps line ids, and a rebase onto the file as it is now |
| `src/tarball.ts` | past Artifacts' 40 MB import cap: a repo's tip from GitHub's tarball, pushed as one commit |
| `src/thread-do.ts` | one Durable Object per agent thread: its messages, its runs, who is here, and the live sockets |
| `src/tokens.ts` | personal API tokens: make, revoke, and who a bearer token acts as |
| `src/train.ts` | the merge train (#3323): one speculative check run per merge-plan wave, a green car merging whole, a red one halving till it finds whose it is |
| `src/try-out.ts` | try Rusty Buns on a repo or an agent's branch: init, then an offline plan |
| `src/util.ts` | small helpers every file may use: hex, base64url, SHA-256, HTML escaping, plurals, batching |
| `src/why.ts` | git notes as the "why" of a commit (#1580): what an agent's commit says about its run, written and read back |
| `src/worker.ts` | routes, visibility, profiles, playlists, search |
| `src/worktrees.ts` | real checkouts (`git worktree add`) off a desktop repo's bare git, per branch or per run, cleaned up when done |

<!-- /generated -->
