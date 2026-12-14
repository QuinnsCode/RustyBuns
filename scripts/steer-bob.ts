// Steer v2's model trained on Bob (#7053), with no daemon on the office Mac. The history (~/.rustybuns/steer.sqlite and
// steer.jsonl) is built from this Mac's transcripts, so it lives here. When STEER_BOB=1 and BUILDER_HOST are set, each
// `bun run steer --sync` (and the sync a steer call runs itself every 6 hours) also:
//   1. copies the history to Bob's ~/.rustybuns (a consistent snapshot, the sqlite file is in WAL mode)
//   2. fetches Bob's ~/.rustybuns/steer-model.json, which his nightly run (builder-nightly.sh) trains from the last copy
// `bun run steer --fetch` does step 2 alone. Bob off, asleep or slow: both steps give up after a timeout and steer goes on.
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { Database } from "bun:sqlite";
import { check } from "../packages/util/src/guard.ts";
import { builder, type Builder } from "./remote-ci.ts";
import { Model } from "./steer-model.ts";

const PUSH_MS = 120_000, FETCH_MS = 20_000;

/** A model file fetched from Bob: written over `file` only when it passes the guard and is trained on data at least as
 *  new as the one here, so a wrong-shaped or older file never replaces a good model. Returns what happened. */
export function takeModel(text: string, file: string): string {
  let v: unknown = null;
  try { v = JSON.parse(text); } catch { /* not JSON: the guard turns it away */ }
  const got = check(Model, v);
  if (!got) return "Bob's model file is the wrong shape: kept the one here";
  let mine: Model | null = null;
  if (existsSync(file)) { try { mine = check(Model, JSON.parse(readFileSync(file, "utf8"))); } catch { /* unreadable: replace it */ } }
  if (mine && mine.dataAt > got.dataAt) return "Bob's model is older than the one here: kept it";
  writeFileSync(file, JSON.stringify(got) + "\n");
  return `took Bob's model (${got.rows} tasks, data to ${new Date(got.dataAt).toISOString().slice(0, 10)}, ${got.beats ? "v2 makes the call" : "v1 stays the call"})`;
}

const ssh = (b: Builder, script: string, opts: { stdin?: Blob; timeout: number }) =>
  Bun.spawnSync([...b.ssh, b.host, script], { stdin: opts.stdin, stdout: "pipe", stderr: "pipe", timeout: opts.timeout });

/** Steps 1 and 2 above, when switched on; one line saying how it went, or null when it is off. */
export function syncWithBob(home: string, env = process.env): string | null {
  if (env.STEER_BOB !== "1" || !env.BUILDER_HOST) return null;
  const b = builder(env.BUILDER_HOST), db = path.join(home, "steer.sqlite"), log = path.join(home, "steer.jsonl");
  if (!existsSync(db)) return "steer: no history to send Bob yet";
  const dir = mkdtempSync(path.join(tmpdir(), "steer-bob-")), snap = path.join(dir, "steer.sqlite");
  try {
    const src = new Database(db, { readonly: true });
    try { src.run(`VACUUM INTO '${snap.replace(/'/g, "''")}'`); } finally { src.close(); }
    for (const [from, to] of [[snap, "steer.sqlite"], [log, "steer.jsonl"]] as const) {
      if (!existsSync(from)) continue;
      const p = ssh(b, `mkdir -p .rustybuns && cat > .rustybuns/${to}.part && mv .rustybuns/${to}.part .rustybuns/${to}`, { stdin: Bun.file(from), timeout: PUSH_MS });
      if (p.exitCode !== 0) return `steer: couldn't send the history to Bob (${p.stderr.toString().trim() || "timed out"}); the model here stays`;
    }
  } finally { rmSync(dir, { recursive: true, force: true }); }
  return `steer: history sent to Bob; ${fetchFromBob(home, b)}`;
}

/** Step 2 alone: Bob's last trained model, through takeModel. */
export function fetchFromBob(home: string, b: Builder | null = process.env.BUILDER_HOST ? builder(process.env.BUILDER_HOST) : null): string {
  if (!b) return "BUILDER_HOST is not set: no Bob to fetch from";
  const p = ssh(b, "cat .rustybuns/steer-model.json", { timeout: FETCH_MS });
  if (p.exitCode !== 0) return `no model from Bob (${p.stderr.toString().trim() || "timed out"}): has his nightly trained yet?`;
  return takeModel(p.stdout.toString(), path.join(home, "steer-model.json"));
}
