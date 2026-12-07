// Telling eqosys what went out, for a studio's Ship door (apps/eqosys/src/deploys.ts): after a good `rustybuns deploy`, or by
// `rustybuns report-deploy` after a plain `wrangler deploy`. A signed POST of { app, stage, version, at }, the HMAC key being
// RB_DEPLOY_REPORT_KEY (eqosys's DEPLOY_REPORT_KEY). With no key it says so and does nothing; a refused report only warns,
// since the deploy itself went out. Every deploy is also written down on this Mac (logDeploy, key or no key) for the
// bridge (scripts/bridge.ts), which shows each app's last deploy next to its last merged PR.
import { appendFileSync, mkdirSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join } from "node:path";

/** Where this Mac keeps its deploys, one JSON line each: ~/.rustybuns/deploys.jsonl. */
export const DEPLOY_LOG = join(homedir(), ".rustybuns", "deploys.jsonl");

/** Write one deploy down, with the folder it went out from (the app's id in apps/). Never fails the deploy. */
export function logDeploy(r: Report, file = DEPLOY_LOG, cwd = process.cwd()) {
  try {
    mkdirSync(dirname(file), { recursive: true });
    appendFileSync(file, JSON.stringify({ ...r, dir: basename(cwd) }) + "\n");
  } catch { /* a read-only home: the deploy still went out */ }
}

/** @rustybuns/util/bytes's hmacHex, which eqosys checks against; the published CLI doesn't depend on @rustybuns/util, so its own copy. */
async function hmacHex(secret: string, body: string) {
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return Array.from(new Uint8Array(await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(body))), (x) => x.toString(16).padStart(2, "0")).join("");
}

export const EQOSYS = "https://eqosys.qntbr.com";

export interface Report { app: string; stage: string; version: string; at: number }

/** The version a deploy reports: the app's package.json version, plus the commit it was built from when there is one. */
export async function versionHere(cwd = process.cwd()): Promise<string> {
  const pkg = await Bun.file(`${cwd}/package.json`).json().catch(() => null) as unknown;
  const v = pkg && typeof pkg === "object" && "version" in pkg && typeof pkg.version === "string" ? pkg.version : "0.0.0";
  const git = Bun.spawnSync(["git", "rev-parse", "--short", "HEAD"], { cwd, stdout: "pipe", stderr: "ignore" });
  const sha = git.exitCode === 0 ? git.stdout.toString().trim() : "";
  return sha ? `${v}+${sha}` : v;
}

/**
 * The commit a deploy from `cwd` ships, when that is exactly what it ships: HEAD, with no uncommitted change to a
 * tracked file anywhere in the repo (a package edit changes the app too). Undefined otherwise, or outside git.
 */
export function cleanCommit(cwd = process.cwd()): string | undefined {
  const head = Bun.spawnSync(["git", "rev-parse", "HEAD"], { cwd, stdout: "pipe", stderr: "ignore" });
  if (head.exitCode !== 0) return undefined;
  const dirty = Bun.spawnSync(["git", "status", "--porcelain", "--untracked-files=no"], { cwd, stdout: "pipe", stderr: "ignore" });
  if (dirty.exitCode !== 0 || dirty.stdout.toString().trim()) return undefined;
  return head.stdout.toString().trim() || undefined;
}

/** Send one report. Answers a line for the deploy's log. */
export async function reportDeploy(r: Report, env: Record<string, string | undefined> = process.env, send: typeof fetch = fetch): Promise<string> {
  const key = env.RB_DEPLOY_REPORT_KEY;
  if (!key) return "eqosys's Ship door wasn't told about this deploy: no RB_DEPLOY_REPORT_KEY";
  const body = JSON.stringify(r), url = `${(env.RB_EQOSYS_URL || EQOSYS).replace(/\/$/, "")}/api/deploys`;
  const res = await send(url, { method: "POST", body, headers: { "content-type": "application/json", "x-eqosys-signature": await hmacHex(key, body) } }).catch(() => null);
  if (res?.ok) return `told eqosys: ${r.app} ${r.stage} ${r.version}`;
  return `warning: eqosys didn't take the deploy report (${res ? res.status : "unreachable"}${res?.status === 404 ? `: ${r.app} isn't in its APPS` : ""}); the deploy itself went out`;
}
