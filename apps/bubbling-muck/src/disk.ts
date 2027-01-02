// The muck on disk: one file, one line for each thing that happened. Any agent in any worktree adds a line; nothing has
// to be running. MUCK_FILE moves it.
import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { dirname, join } from "node:path";
import { check } from "@rustybuns/util/guard";
import { json, parseJson, readJson } from "@rustybuns/util/http";
import { act, happened, type Happened } from "./muck.ts";

export const muckFile = () => process.env.MUCK_FILE ?? join(homedir(), ".bubbling-muck/muck.jsonl");

/** Everything that happened. A line that doesn't read is skipped. */
export function load(file = muckFile()): Happened[] {
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8").split("\n").flatMap((l) => { const h = l && check(happened, parseJson(l)); return h ? [h] : []; });
}
export function append(h: Happened, file = muckFile()): void {
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(h)}\n`);
}

const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/;
/** GET /api/muck reads the log; POST adds one act of the person's. Only this computer's own page may do either. */
export async function api(req: Request, file = muckFile()): Promise<Response | null> {
  if (new URL(req.url).pathname !== "/api/muck") return null;
  const host = req.headers.get("host") ?? "", from = req.headers.get("origin");
  if (!LOCAL.test(host) || (from && from !== `http://${host}`)) return json({ error: "this muck is local" }, 403);
  if (req.method === "GET") return json({ log: load(file) });
  if (req.method !== "POST") return json({ error: "GET or POST" }, 405);
  if (!req.headers.get("content-type")?.startsWith("application/json")) return json({ error: "send JSON" }, 415);
  const a = await readJson(req, act);
  if (!a) return json({ error: "not a steer, sink or undo" }, 400);
  append({ ...a, at: Date.now() }, file);
  return json({ log: load(file) });
}
