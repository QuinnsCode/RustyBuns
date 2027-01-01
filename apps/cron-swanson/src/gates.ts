// Gates: a job that runs a plain script and wakes an office worker only when the script prints something. The API can
// name a script from GATES below and nothing else: no command, path or argument is ever taken from a job. Gates run only
// where main.ts turns them on (`gatesOn`), which the hosted copy never is.
//
// A script prints one finding a line, worst first, as `[app] what is wrong`. Each line goes to the worker on that app, or
// to the PR agent when nobody is; nobody is ever hired. It runs with --hold: what it remembers goes to `<name>.next.json`
// and only becomes `<name>.json` once every prompt got through, so a prompt that failed is said again next time.
import { existsSync, renameSync } from "node:fs";
import { join } from "node:path";
import { arr, int, obj, opt, str, type Of } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";
import type { Job, Run } from "./api.ts";
import type { Deliver } from "./ticker.ts";

const REPO = join(import.meta.dir, "../../..");

interface Gate { script: string; minutes: number; intro: string; all: string }
/** Every script a gate may run, by name. Adding one is a pull request. */
export const GATES: ReadonlyMap<string, Gate> = new Map([
  ["vitamins", {
    script: "scripts/vitamins.ts", minutes: 10, all: "bun scripts/vitamins.ts --all",
    intro: "Vitamins (Cron Swanson's bloat check, a plain script). The worst things in your area; fix them by deleting, merging or closing, when your own work allows. Don't open an issue or hire for this.",
  }],
]);

/** Where a gate's script keeps what it has already said. */
export const stateFile = (name: string, next = false) => join(REPO, "apps/cron-swanson/data", `${name}${next ? ".next" : ""}.json`);

/** What people call an app besides its folder's name, in an issue's title or a worker's task. */
const ALSO: Record<string, string[]> = {
  "mythic-masters": ["mythic"],
  "fm-daw": ["qollab", "qdaw", "qdjs", "learn explore", "stomp box", "speaker lineup", "q amp"],
  "skate-tech-park": ["skate"],
  "fleet-commander": ["fleet"],
  "park-hide-seek": ["park hide & seek"],
  "druids-curse": ["druid's curse", "druids' curse"],
};
/** Where `text` first names `app`, or -1. */
export function named(app: string, text: string): number {
  const names = [app, app.replaceAll("-", " "), ...(ALSO[app] ?? [])];
  return text.toLowerCase().search(new RegExp(`\\b(?:${names.join("|")})\\b`));
}

/** Someone at a desk, as `office-workers list --json` says. */
const Seat = obj({ id: str(40), kind: str(40), board: opt(str(80)), task: opt(str(4000, { min: 0 })), pr: opt(obj({ number: int(1, 1e9), title: str(400, { min: 0 }) })) });
type Seat = Of<typeof Seat>;
const Floor = obj({ workers: arr(Seat, 500) });

const PR_AGENT = "PR agent";
/** The worker on `app`: one whose task names it, else whose pull request does. Board agents have their own work. */
export function leader(app: string, seats: Seat[]): Seat | undefined {
  const at = seats.filter((s) => s.kind === "agent" && !s.board);
  return at.find((s) => named(app, s.task ?? "") >= 0) ?? at.find((s) => named(app, s.pr?.title ?? "") >= 0);
}

export interface Parts {
  /** What `pmset -g batt` prints. */
  power(): Promise<string>;
  run(gate: Gate): Promise<{ code: number; out: string; err: string }>;
  seats(): Promise<Seat[]>;
  tell(id: string, prompt: string): Promise<void>;
  /** Every prompt got through: keep what the script remembers. */
  keep(name: string): void;
  log(line: string): void;
}

const WORST = 3;
function prompt(gate: Gate, lines: string[]): string {
  const more = lines.length - WORST;
  return [gate.intro, ...lines.slice(0, WORST).map((l) => `- ${l.slice(0, 600)}`), ...(more > 0 ? [`${more} more: ${gate.all}`] : [])].join("\n");
}

const why = (e: unknown) => (e instanceof Error ? e.message : String(e));
/** Is the Mac really charging? A cable that is in says nothing ("AC attached; not charging"). */
export const charging = (pmset: string) => /;\s*(charging|charged|finishing charge)\b/.test(pmset);

/** Sends each line to its app's worker, the rest (and whatever a worker didn't get) to the PR agent: one prompt each. Says how many. */
async function wake(gate: Gate, lines: string[], p: Parts): Promise<number> {
  const seats = await p.seats(), boxes = new Map<string, number[]>(), rest: number[] = [];
  lines.forEach((l, i) => {
    const app = /^\[([\w-]+)\]/.exec(l)?.[1], to = app && leader(app, seats);
    if (to) boxes.set(to.id, [...(boxes.get(to.id) ?? []), i]); else rest.push(i);
  });
  const pick = (at: number[]) => at.sort((a, b) => a - b).map((i) => lines[i]!);
  let sent = 0;
  for (const [id, at] of boxes) {
    try { await p.tell(id, prompt(gate, pick(at))); sent++; } catch (e) { p.log(`gate: ${id} didn't get it: ${why(e)}`); rest.push(...at); }
  }
  if (!rest.length) return sent;
  const agent = seats.find((s) => s.board === PR_AGENT);
  if (!agent) throw new Error("nobody fits and the PR agent isn't seated");
  await p.tell(agent.id, prompt(gate, pick(rest)));
  return sent + 1;
}

/** `send`, and a gate's script run through `p`. */
export function withGates(send: Deliver, p: Parts): Deliver {
  const busy = new Set<string>();
  const gate = async (job: Job, name: string): Promise<Pick<Run, "status" | "code" | "error">> => {
    const end = (status: Run["status"], error: string, code: number | null = null) => {
      p.log(`${job.name}: ${status}${error && `, ${error}`}`);
      return { status, code, error: error.slice(0, 500) };
    };
    const g = GATES.get(name);
    if (!g) return end("failed", `no gate script called "${name}"`);
    if (busy.has(name)) return end("skipped", "the last run is still going");
    busy.add(name);
    try {
      const power = await p.power();
      if (!charging(power)) return end("skipped", `the Mac isn't charging (${/\d+%;[^;]*/.exec(power)?.[0] ?? "pmset doesn't say"})`);
      const { code, out, err } = await p.run(g);
      if (code) return end("failed", err.trim().slice(-400) || "no reason given", Math.min(999, Math.abs(code)));
      const lines = out.split("\n").map((l) => l.trim()).filter(Boolean);
      const told = lines.length ? await wake(g, lines, p) : 0;
      p.keep(name);
      return told ? end("woke", `${lines.length} found, ${told} told`, 0) : end("ok", "", 0);
    } catch (e) { return end("failed", why(e)); } finally { busy.delete(name); }
  };
  return async (job, scheduledAt, firedAt) => {
    if (job.action.kind !== "gate") return send(job, scheduledAt, firedAt);
    const started = performance.now();
    return { ...await gate(job, job.action.script), ms: Math.round(performance.now() - started) };
  };
}

/**
 * Why gates stay off here, or null when they're on: CRON_SWANSON_GATES=1 is set, the server answers only this machine
 * (a hosted one can't), and it was started in an Agent Office terminal (`office-workers` works nowhere else).
 */
export function gatesOff(env: Record<string, string | undefined>, hostname: string | undefined): string | null {
  if (env.CRON_SWANSON_GATES !== "1") return "CRON_SWANSON_GATES isn't 1";
  if (hostname !== "127.0.0.1" && hostname !== "localhost") return "the server doesn't listen on this machine only (HOST=127.0.0.1)";
  if (!env.AGENT_OFFICE_WORKER_ID || !env.AGENT_OFFICE_HOOK_URL) return "it wasn't started in an Agent Office terminal";
  return null;
}

async function out(cmd: string[], o: { input?: string; minutes?: number } = {}) {
  const p = Bun.spawn(cmd, { cwd: REPO, stdin: new Blob([o.input ?? ""]), stdout: "pipe", stderr: "pipe", timeout: (o.minutes ?? 1) * 60_000 });
  const [text, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  return { code, out: text, err: p.signalCode ? `stopped after ${o.minutes ?? 1} min. ${err}` : err };
}
async function office(args: string[], input?: string): Promise<string> {
  const r = await out(["office-workers", ...args], input === undefined ? {} : { input });
  if (r.code) throw new Error(r.err.trim().slice(0, 300) || "office-workers failed");
  return r.out;
}

/** The real ones: this Mac's battery, the script under bun, and the office. */
export const PARTS: Parts = {
  power: async () => (await out(["pmset", "-g", "batt"])).out,
  run: (g) => out([process.execPath, g.script, "--hold"], { minutes: g.minutes }),
  seats: async () => Floor(parseJson(await office(["list", "--json"]))).workers,
  tell: async (id, text) => { await office(["tell", id], text); },
  keep: (name) => { if (existsSync(stateFile(name, true))) renameSync(stateFile(name, true), stateFile(name)); },
  log: (line) => console.log(line),
};
