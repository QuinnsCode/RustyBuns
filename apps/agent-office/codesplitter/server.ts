// GET /__rb/codesplitter?repo=owner/name, behind the office's sign-in (http/router.js): what's new on that
// codeSplitter repo for each board (news.ts). The office asks, not the page, so the token stays on this machine
// and codeSplitter needn't allow another origin. Where codeSplitter is and as whom: site() in
// @rustybuns/util/codesplitter-site, shared with the scripts that read codeSplitter while GitHub is down (#7067).
import { arr, check, obj, str, type Guard } from "@rustybuns/util/guard";
import { REPO, signIn, site, type Site } from "@rustybuns/util/codesplitter-site";
export { desktop, LIVE, site, type Site } from "@rustybuns/util/codesplitter-site";
import { Hint, stillBusy, type Held, type QueueAdd } from "./hint.ts";
import { noteSaved } from "../../../scripts/conflicts-saved.ts";
import { AgentRuns, Branches, Checks, summarize, type Summary } from "./news.ts";

const FRESH_MS = 15_000;
const HOLD_MAX = 8000;   // a held task rides in the query string, and the office has no body to read here
const HOLD_DAYS = 14;

/** The route; null for any other path. */
export function codesplitterRoute(s: Site = site(), get: typeof fetch = fetch) {
  const cache = new Map<string, { at: number; body: Promise<unknown> }>();
  const api = async <T,>(p: string, guard: Guard<T>): Promise<T | null> => {
    try {
      const r = await get(`${s.url}/api${p}`, { headers: signIn(s), signal: AbortSignal.timeout(8000) });
      return r.ok ? check(guard, await r.json()) : null;
    } catch { return null; }
  };
  // Tasks the hint card's Wait is holding (#1287), per repo, until the branches they wait on have merged. Held here,
  // not in the page, so a reload keeps them; the page sends the queue.add itself once one is ready (take).
  const held = new Map<string, Held & { repo: string }>();
  const prevented = new Map<string, number>(); // per repo, every hold since the server started: a conflict that never happened
  const ready = async (repo: string): Promise<Held[]> => {
    const mine = [...held.values()].filter((h) => h.repo === repo);
    if (!mine.length) return [];
    const branches = await api(`/repos/${repo}/branches`, arr(obj({ name: str(500), status: str(500) }), 10_000));
    const gone = Date.now() - HOLD_DAYS * 864e5;
    return mine.filter((h) => h.at > gone && stillBusy(h, branches)?.length === 0);
  };
  const look = async (repo: string): Promise<{ site: string; repo: string; boards: Summary | null }> => {
    const [branches, checks, runs] = await Promise.all([
      api(`/repos/${repo}/branches`, Branches),
      api(`/repos/${repo}/checks?ref=main`, Checks),
      api(`/repos/${repo}/agents`, AgentRuns), // the owner's only; anyone else sees no runs
    ]);
    const none = !branches && !checks && !runs;
    return { site: s.url, repo, boards: none ? null : summarize(branches, checks?.runs ?? null, runs) };
  };
  // GET /__rb/codesplitter/hold?repo=  what's held for the repo and what's ready to queue now.
  // POST .../hold?repo=&msg=<queue.add json>&branches=a,b  hold a task. POST .../hold/take?id=  claim a ready one
  // (once; it's gone after) or DELETE .../hold?id= to drop it.
  const hold = async (method: string, url: URL): Promise<{ status: number; body: unknown }> => {
    const repo = url.searchParams.get("repo") ?? "";
    const id = url.searchParams.get("id") ?? "";
    if (method === "GET") {
      if (!REPO.test(repo)) return { status: 400, body: { error: "repo is owner/name" } };
      const now = await ready(repo);
      return { status: 200, body: { held: held.values().filter((h) => h.repo === repo).map(({ repo: _, ...h }) => h).toArray(), prevented: prevented.get(repo) ?? 0, ready: now.map((h) => h.id) } };
    }
    if (method === "DELETE") return { status: 200, body: { dropped: held.delete(id) } };
    if (method !== "POST") return { status: 405, body: { error: `GET, POST or DELETE ${url.pathname}` } };
    if (url.pathname.endsWith("/take")) {
      const h = held.get(id);
      if (!h || !(await ready(h.repo)).includes(h)) return { status: 409, body: { error: "not ready" } };
      held.delete(id);
      return { status: 200, body: h.msg };
    }
    const raw = url.searchParams.get("msg") ?? "";
    const branches = (url.searchParams.get("branches") ?? "").split(",").filter(Boolean).slice(0, 20);
    let msg: QueueAdd | undefined;
    try { msg = JSON.parse(raw); } catch {}
    if (!REPO.test(repo) || raw.length > HOLD_MAX || msg?.t !== "queue.add" || typeof msg.prompt !== "string" || !branches.length)
      return { status: 400, body: { error: "repo, msg (a queue.add under 8KB) and branches" } };
    const h = { id: crypto.randomUUID(), repo, msg, branches, at: Date.now() };
    held.set(h.id, h);
    prevented.set(repo, (prevented.get(repo) ?? 0) + 1);
    noteSaved("hold", `hold ${h.id}`); // and on disk, so the daily ledger counts it after a restart
    return { status: 201, body: { id: h.id } };
  };
  return async (method: string, url: URL): Promise<{ status: number; body: unknown } | null> => {
    if (!/^\/__rb\/codesplitter(\/hint|\/hold|\/hold\/take)?$/.test(url.pathname)) return null;
    if (url.pathname.includes("/hold")) return hold(method, url);
    if (method !== "GET") return { status: 405, body: { error: `GET ${url.pathname}` } };
    const repo = url.searchParams.get("repo") ?? "";
    // GET /__rb/codesplitter/hint?repo=&task=  the dispatch hint (#1187): the open branches already changing the
    // files a task names, asked before it's queued. Nothing busy when codeSplitter can't say.
    if (url.pathname.endsWith("/hint")) {
      if (!REPO.test(repo)) return { status: 400, body: { error: "repo is owner/name" } };
      const task = (url.searchParams.get("task") ?? "").slice(0, 4000);
      return { status: 200, body: await api(`/repos/${repo}/dispatch-hint?task=${encodeURIComponent(task)}`, Hint) ?? { files: [], busy: [] } };
    }
    if (!repo) return { status: 200, body: { site: s.url, repo: null, boards: null } };
    if (!REPO.test(repo)) return { status: 400, body: { error: "repo is owner/name" } };
    const hit = cache.get(repo);
    if (hit && Date.now() - hit.at < FRESH_MS) return { status: 200, body: await hit.body };
    const body = look(repo);
    cache.set(repo, { at: Date.now(), body });
    return { status: 200, body: await body };
  };
}
