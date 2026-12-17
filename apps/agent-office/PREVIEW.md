# Office preview runbook

How to run the ephemeral preview from [MOVE.md](MOVE.md) section 1 (#1385). The stage is `office-preview` in
`apps/codesplitter/rustybuns.config.ts`. It has its own Worker, D1, R2 bucket, four queues, Artifacts namespace and
rate-limit namespace, takes nothing over from the live Worker (`renamedFrom` is dropped for a stage with its own
Worker name), protects nothing, runs no crons and has Turnstile off. `test/office-preview-stage.test.ts` fails if it
ever shares a name with the live stage.

**What is built.** The floor's Durable Object (`OfficeFloor` in `apps/codesplitter/src/office.ts`, slice 1 of MOVE.md's
build order): `/api/office/<floor>` answers with its queue, desks and roster, takes the office's socket messages at
`/api/office/<floor>/ws`, and is bound on this stage only, for the signed-in owner only. The 3D client (Agent Office,
made by WebDevCody, slice 2) opens at `/office/` on this stage, showing that floor's queue and desks live; this stage's
build alone carries it. `bun scripts/office.ts --seed` in `apps/codesplitter` shows the same page on your machine.

**Desks run codeSplitter agents** (slice 3). `POST /api/office/<floor>` with `{t: "worker.spawn", repo: "owner/name", path, prompt}`
seats a worker and starts an agent run on that file as you, through the repo's agents route, so its checks hold (the repo's owner,
`ADMINS`, the daily `hosted` budget, two `AgentSandbox` containers at most). The desk then shows the run: working while
it goes, then done or exited, with the branch its batch waits on and the tail of its output. Sending that worker home
through the same POST (`worker.kill`) stops the run. There is no terminal at the desk (slice 4).

**Hire from the browser.** The office page has a **Hire on a repo** panel (top left, `src/office-hire.ts`): pick one of
your repos, a file and a task, and it sends that POST. It lists each desk's run with what the agent said, a **Review the
change** link to the file page (where the batch waits as a ghost diff to accept or throw away) and **Send home**, which
stops a running run. `bun scripts/office.ts --seed` gives you a repo and a stand-in agent to try it with no model.

**What is not built yet.** A hire from the 3D office's own buttons still seats a plain worker, and sending home a
running one from there is refused: use the panel ([#4072](https://github.com/QuinnsCode/RustyBuns/issues/4072)).
The four gaps in MOVE.md (PTY over WebSocket,
container lifetime, per-floor cost cap, auth mapping) are not in it, so checks 1 to 5 below can't pass until those land.
They are filed as follow-ups; this stage is where they get tried.

## Stay-alive rule (#1412)

The owner wants the Druids office running in codeSplitter and kept up until they have seen it. Until they say so:

- Do not `rustybuns destroy --stage office-preview`, and do not send home the worker driving the preview.
- The live office (`apps/agent-office` binary) and the live codeSplitter stage keep running untouched.
- Deploy and viewing are a MANUAL RUN: they need the owner (secrets via varlock).
- Price it first (below and `COSTS.md`), smallest resources, destroy only after the owner has seen it.

**Historical:** the owner floated moving codeSplitter to "its own room" on 2026-10-14, during the Cloudflare git competition (now over). Settled on 2026-11-09: codeSplitter stays in this repo for now (#3423).

## Price (put the real figure on the PR before deploying)

Containers are billed by use, at the `basic` size (1/4 vCPU, 1 GiB, 4 GB disk), about $0.03 an hour per running
container at Cloudflare's published rates. Check the current rates before relying on this. Idle bills nothing: a run's
container is stopped when it ends. A verification pass is at most 5 checks, each a handful of short runs,
`AGENT_SANDBOX` capped at 2 at once: under 1 container-hour in total, well under $1, plus the model tokens of the
throwaway tasks. Workers, D1, R2, queues and Durable Objects stay inside Workers Paid's included usage at that scale.
The destroy removes all of it.

## Run it (the owner; secrets go through varlock)

1. A throwaway GitHub repo and a fine-grained token scoped to that one repo. Never `QuinnsCode/RustyBuns`.
2. `cd apps/codesplitter`, then `DEPLOYS=1 AGENTS=1 CHECKS=1 rustybuns deploy --stage office-preview` (the
   `CODESPLITTER_` prefix is accepted too). Read the plan; it must list only `codesplitter-office-preview*` names.
3. Run checks 1 to 5 from MOVE.md and write each result on the PR.
4. Only after the owner has said they have seen the Druids office running in codeSplitter (see the stay-alive rule
   below): `rustybuns destroy --stage office-preview`. Read the KEPT/REMOVED list (#1381); KEPT must be empty. Revoke the token
   and delete the throwaway repo.

**Stay up until the owner has seen it** (this rule came from #1412, closed without the office being built: see #3423; it applies once something is deployed on the stage). Once the Druids office is deployed on this stage, don't run step 4 (and don't
send home the worker driving it) until the owner says they have seen it running ([#1412](https://github.com/QuinnsCode/RustyBuns/issues/1412)).
