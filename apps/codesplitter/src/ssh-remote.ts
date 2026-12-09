// The ssh gate's remote lookup (#5541): GET /api/ssh/remote?user=&repo=owner/name&mode=read|write, bearer
// SSH_GATE_SECRET (a 404 without it, like the drain). The gate's git-serve.sh (ssh/) asks it once per connection,
// for the user its key lookup named (#5504), and reads back two lines: the repo's smart-HTTP remote and a token for
// it. Anything else is an error status whose plain-text body is the reason the git client sees.
//
// read takes read access, as the API's: a private repo you can't see is "not found". The crew get the crew remote
// (private lines' real text) once there is one, as GET /api/repos/:o/:r hands it them; anyone else's token is kept
// so going private recalls it (share-tokens.ts).
//
// write is what the app can land as it would the desktop's Push back (#464, #773), for a repo with no private lines.
// The owner pushes any branch; the crew push main alone, and not while it's protected (#7096, protect.ts mainClosed),
// as the app's own editor lets them. It comes into the open files as the pusher's edits through landPushes
// (mirror.ts), whichever door it came in by. A crew member's other branches would land as the owner's
// (landBranches), so they're turned away at the door: open a branch in the app. On the desktop the push is heard as
// it lands (hearPushes). Cloudflare Artifacts tells the Worker of no push made outside it (#5699), so git-serve.sh
// says so once git-receive-pack is done: POST /api/ssh/pushed {user, repo}, the same bearer, read through SshPushed
// (ssh-key.ts). Before a push goes on, git-serve.sh's pre-receive hook asks POST /api/ssh/refusals the questions an
// http push is asked (#7082), so a push over a branch edited here is turned away at the door with why, whichever
// door. A push to main it lets in is noted with its pusher (mirror.ts notePusher, #7321), so one whose notice went
// missing still lands as the pusher's, at the next write lookup or whatever lands pushes first.

import { access as artifactAccess, handleFor } from "./archive.ts";
import { json, readBody, type Env } from "./env.ts";
import { branchPushRefusals, landPushes, localGit, notePusher, refuseForcedPushes, seeGit } from "./mirror.ts";
import { mainClosed } from "./protect.ts";
import { repoRow } from "./repos.ts";
import { handOut } from "./share-tokens.ts";
import { SshPushed } from "./ssh-key.ts";
import { check } from "@rustybuns/util/guard";
import { sha256 } from "./util.ts";

/** A token lasts long enough for one connection's mirror fetch and push, and no longer. */
export const SSH_TOKEN_TTL = 600;
const NAME = /^[A-Za-z0-9_-][A-Za-z0-9._-]{0,99}$/;
const HANDLE = /^(?=.{1,39}$)[a-z0-9]+(-[a-z0-9]+)*$/;

type Access = (owner: string, repo: string, user: string) => Promise<{ read: boolean; write: boolean }>;

const say = (status: number, reason: string) => new Response(`${reason}\n`, { status, headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });

/** Whether the request carries the gate's bearer. Compared as digests so the check takes the same time wherever it differs. */
async function fromGate(req: Request, env: Env) {
  const secret = env.SSH_GATE_SECRET, given = req.headers.get("authorization")?.replace(/^Bearer /, "") ?? "";
  return !!secret && (await sha256(given)) === (await sha256(secret));
}

export async function sshRemoteRoutes(req: Request, env: Env, p: string[], url: URL, access: Access): Promise<Response | null> {
  if (p[1] === "ssh" && p[2] === "pushed" && !p[3] && req.method === "POST") return pushed(req, env, access);
  if (p[1] === "ssh" && p[2] === "refusals" && !p[3] && req.method === "POST") return refusals(req, env, url, access);
  if (!(p[1] === "ssh" && p[2] === "remote" && !p[3] && req.method === "GET")) return null;
  if (!(await fromGate(req, env))) return say(404, "not found");
  const q = (k: string) => url.searchParams.get(k) ?? "";
  const user = q("user"), mode = q("mode"), [owner = "", repo = "", extra] = q("repo").split("/");
  if (!HANDLE.test(user) || !NAME.test(owner) || !NAME.test(repo) || extra !== undefined || (mode !== "read" && mode !== "write"))
    return say(400, "the lookup takes user, repo (owner/name) and mode (read or write)");
  const a = await access(owner, repo, user);
  if (!a.read) return say(404, "not found");
  const h = await handleFor(env, owner, repo).catch(() => null);
  if (!h) return say(404, "it has no git yet");

  if (mode === "read") {
    const crew = a.write ? await handleFor(env, owner, repo, true).catch(() => null) : null;
    const art = crew?.crew ? await artifactAccess(crew.handle, crew.remote, "read", SSH_TOKEN_TTL) : await handOut(env, owner, repo, user, h, SSH_TOKEN_TTL);
    return remote(art);
  }
  if (!a.write) return say(403, "you can read it but not push to it");
  const closed = await mainClosed(env, owner, repo, user);
  if (closed) return say(403, MAIN_CLOSED);
  if ((await handleFor(env, owner, repo, true).catch(() => null))?.crew) return say(403, "it has private lines, which its git holds blank: change it in the app");
  if (!localGit(env)) {
    // A notice that never came lands now, before this push; a repo never pushed to gets its baseline (mirror.ts seeGit).
    await landPushes(env, owner, repo).catch(() => {});
    await seeGit(env, owner, repo).catch(() => {});
  }
  await refuseForcedPushes(env, owner, repo).catch(() => {});
  return remote(await artifactAccess(h.handle, h.remote, "write", SSH_TOKEN_TTL));
}

/**
 * POST /api/ssh/pushed: the gate's push landed in the repo's git; bring it into the files now, as the desktop does
 * when it hears one, as the pusher's edits (#7096). Only someone who may write: the write lookup hands no one else
 * a token that writes. The gate doesn't read the reply (the push has landed either way), so `landed` is for the
 * logs and tests only.
 */
async function pushed(req: Request, env: Env, access: Access) {
  if (!(await fromGate(req, env))) return say(404, "not found");
  const n = check(SshPushed, await readBody(req));
  if (!n) return say(400, "the notice takes user and repo (owner/name)");
  const [owner = "", repo = ""] = n.repo.split("/");
  if (!(await access(owner, repo, n.user)).write) return say(403, "you can read it but not push to it");
  const landed = await landPushes(env, owner, repo, n.user).then(() => true, () => false);
  return json({ landed });
}

/**
 * POST /api/ssh/refusals?user=&repo=owner/name (#7082): the gate's pre-receive hook asks, before a push goes on,
 * what a push over http is asked (mirror.ts branchPushRefusals). The body is the hook's own stdin, an "old new ref"
 * line per ref; the answer is a reason per line, none when it may go in. Anything but a 200 turns the push away.
 */
async function refusals(req: Request, env: Env, url: URL, access: Access) {
  if (!(await fromGate(req, env))) return say(404, "not found");
  const user = url.searchParams.get("user") ?? "", [owner = "", repo = "", extra] = (url.searchParams.get("repo") ?? "").split("/");
  if (!HANDLE.test(user) || !NAME.test(owner) || !NAME.test(repo) || extra !== undefined) return say(400, "the question takes user and repo (owner/name)");
  if (!(await access(owner, repo, user)).write) return say(403, "you can read it but not push to it");
  const updates = (await req.text()).split("\n").map((l) => /^([0-9a-f]{40,64}) ([0-9a-f]{40,64}) (refs\/\S+)$/.exec(l.trim())).filter((m) => m !== null).map(([, old = "", next = "", ref = ""]) => ({ ref, old, new: next }));
  const main = `refs/heads/${(await repoRow<{ branch: string | null }>(env, owner, repo, "branch"))?.branch ?? "main"}`;
  if (user !== owner) {
    // The crew push main alone, while it's open to them (the write lookup asked, but protection may have come on since).
    const closed = !!(await mainClosed(env, owner, repo, user));
    const crew = updates.filter((u) => u.ref !== main || closed).map((u) => ({ ref: u.ref, why: u.ref === main ? MAIN_CLOSED : CREW_BRANCH }));
    if (crew.length) return said(crew);
  }
  const no = await branchPushRefusals(env, owner, repo, updates);
  // Let in: main's new tip is this user's, should the notice after it go missing (#7321).
  const tip = no.length ? undefined : updates.find((u) => u.ref === main && !/^0+$/.test(u.new));
  if (tip) await notePusher(env, owner, repo, tip.new, user);
  return said(no);
}

const MAIN_CLOSED = "main is protected: edit on a branch in the app, and the owner merges it";
const CREW_BRANCH = "the crew push main alone over ssh: open a branch in the app for this";

/** The refusals' answer: a "ref: why" line per ref turned away, none when the push may go in. */
function said(no: { ref: string; why: string }[]) {
  return new Response(no.map((n) => `${n.ref}: ${n.why.replace(/\s+/g, " ")}\n`).join(""), { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
}

/** The two lines git-serve.sh reads: the remote, then its token (without Artifacts' `?expires=` tail, as a clone line has it). */
const remote = (art: { remote: string; token: string }) =>
  new Response(`${art.remote}\n${art.token.split("?")[0]}\n`, { headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" } });
