// Where codeSplitter is and as whom, for the office's server and the scripts that read codeSplitter while GitHub is
// out of reach (scripts/preflight.ts, scripts/pr.ts, #7067). The reply shapes are in codesplitter.ts.
//
// Where and as whom: CODESPLITTER_URL and CODESPLITTER_TOKEN (a cst_ token from your profile page), else what
// `codesplitter login` saved, else the desktop app if it's running, else the live site, signed out. The desktop
// takes a cst_ token too, but sits behind its own launch token: a URL like http://127.0.0.1:5199/?token=<it> (what
// RB_NO_BROWSER=1 prints, or what the running app leaves in ~/.codesplitters/desktop.json) hands that over as the
// cookie the desktop expects, and the token never reaches the page. No token is ever kept in the repo.
//
// Which repo stands in for GitHub: CODESPLITTER_REPO=owner/name (desk). Unset, the scripts only say GitHub didn't answer.
import { readFileSync } from "node:fs";
import { homedir } from "node:os";
import path from "node:path";
import { check, int, obj, opt, str, type Guard } from "./guard.ts";

export const LIVE = "https://codesplitter.notryanquinn.workers.dev";
/** owner/name. Neither part is `.` or `..`: the repo goes into an API path signed with the owner's token, and a dot
 *  part would climb out of `/repos/` to another route. */
export const REPO = /^(?!\.\.?\/)[\w.-]+\/(?!\.\.?$)[\w.-]+$/;

export interface Site { url: string; token?: string; cookie?: string }
type Env = Record<string, string | undefined>;

export function site(env: Env = process.env): Site {
  let conf: { url?: string; token?: string } = {};
  const dir = env.XDG_CONFIG_HOME ?? path.join(env.HOME ?? homedir(), ".config");
  try { conf = obj({ url: opt(str(2000)), token: opt(str(500)) })(JSON.parse(readFileSync(path.join(dir, "codesplitter", "config.json"), "utf8"))); } catch {}
  const u = new URL(env.CODESPLITTER_URL ?? conf.url ?? desktop(env.HOME ?? homedir()) ?? LIVE);
  const launch = u.searchParams.get("token");
  u.search = "";
  return {
    url: u.toString().replace(/\/$/, ""),
    token: env.CODESPLITTER_TOKEN ?? conf.token,
    ...(launch && { cookie: `rb_token_${u.port}=${launch}` }),
  };
}

/** The running desktop app's URL, launch token and all, from the 0600 file it keeps while it runs; else undefined. */
export function desktop(home: string): string | undefined {
  try {
    const d = obj({ url: str(2000), token: str(500), pid: int(1, 2 ** 31) })(JSON.parse(readFileSync(path.join(home, ".codesplitters/desktop.json"), "utf8")));
    process.kill(d.pid, 0); // throws when the app is gone and left the file behind (a crash, kill -9)
    return `${d.url}/?token=${encodeURIComponent(d.token)}`;
  } catch { return undefined; }
}

/** The headers that sign a request in as `s` says. */
export function signIn(s: Site): Record<string, string> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (s.token) headers.authorization = `Bearer ${s.token}`;
  if (s.cookie) headers.cookie = s.cookie;
  return headers;
}

/** One codeSplitter repo, read through a guard per reply. */
export interface Desk { repo: string; url: string; read: <T>(p: string, guard: Guard<T>) => Promise<T> }

/**
 * The codeSplitter repo named in CODESPLITTER_REPO, at site(); undefined when it isn't set (or isn't owner/name).
 * `read("/merge-plan", MergePlan)` asks GET /api/repos/<repo>/merge-plan and throws, saying why, on no answer, an
 * HTTP error or a reply of the wrong shape: never an empty answer read as "nothing there".
 */
export function desk(env: Env = process.env, get: typeof fetch = fetch): Desk | undefined {
  const repo = env.CODESPLITTER_REPO;
  if (!repo || !REPO.test(repo)) return undefined;
  const s = site(env);
  const read = async <T>(p: string, guard: Guard<T>): Promise<T> => {
    const where = `codeSplitter ${s.url} ${p.split("?")[0]}`;
    const r = await get(`${s.url}/api/repos/${repo}${p}`, { headers: signIn(s), signal: AbortSignal.timeout(10_000) })
      .catch((e: Error) => { throw new Error(`${where} did not answer: ${e.message}`); });
    if (!r.ok) throw new Error(`${where}: HTTP ${r.status}`);
    const v = check(guard, await r.json().catch(() => undefined));
    if (v === null) throw new Error(`${where}: a reply of the wrong shape`);
    return v;
  };
  return { repo, url: s.url, read };
}
