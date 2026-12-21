// `wrangler dev` for a test that needs workerd itself: started in its own process group on a free port, with throwaway
// state, resolved once it is ready, and gone with everything it started when the test stops or dies. Never deploys.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { freePort, groupDiesWith, killGroup } from "./chrome.ts";

/** The wrangler an app pins (package.json), or undefined before `bun install`. */
export const wranglerIn = (app: string) => Bun.which("wrangler", { PATH: join(app, "node_modules", ".bin") }) ?? undefined;

export interface WranglerDevOpts {
  bin: string;
  /** The folder holding wrangler.jsonc. */
  cwd: string;
  /** A free one by default. */
  port?: number;
  vars?: Record<string, string>;
}

export interface WranglerDev {
  /** host:port, for http:// or ws://. */
  host: string;
  /** What wrangler and the Worker have printed so far. */
  log: () => string;
  stop: () => Promise<void>;
}

/** Start it and resolve once it takes requests. workerd now and then crashes on a second start in the same CI job
 * (#4341): a process that dies before "Ready on" without an [ERROR] gets one more go on a fresh port; a config error,
 * a refused module or a hang fails straight away. */
export async function wranglerDev(o: WranglerDevOpts): Promise<WranglerDev> {
  const first = await startOnce(o, o.port || await freePort());
  if ("dev" in first) return first.dev;
  if (!first.crashed) throw new Error(`wrangler dev didn't start:\n${first.out.slice(-2000)}`);
  const again = await startOnce(o, o.port || await freePort());
  if ("dev" in again) return again.dev;
  throw new Error(`wrangler dev didn't start (twice; the first crashed):\n${again.out.slice(-2000)}`);
}

async function startOnce(o: WranglerDevOpts, port: number): Promise<{ dev: WranglerDev } | { out: string; crashed: boolean }> {
  const state = mkdtempSync(join(tmpdir(), "wrangler-dev-"));
  const args = ["dev", "--port", String(port), "--ip", "127.0.0.1", "--persist-to", state, "--show-interactive-dev-session=false"];
  for (const [k, v] of Object.entries(o.vars ?? {})) args.push("--var", `${k}:${v}`);
  const proc = Bun.spawn([o.bin, ...args], { cwd: o.cwd, stdout: "pipe", stderr: "pipe", detached: true, env: { ...process.env, WRANGLER_SEND_METRICS: "false", NO_COLOR: "1" } });
  // its own group, so stop takes workerd and esbuild with it; the watchdog does the same if this process dies first (#5337)
  const watch = groupDiesWith(proc.pid, state);
  let out = "";
  const read = async (s: ReadableStream<Uint8Array>) => { const r = s.getReader(), d = new TextDecoder(); for (let c = await r.read(); !c.done; c = await r.read()) out += d.decode(c.value, { stream: true }); };
  void read(proc.stdout); void read(proc.stderr);
  const stop = async () => { await killGroup(proc); watch.kill(9); rmSync(state, { recursive: true, force: true }); };
  const end = Date.now() + 60_000;
  while (!/Ready on http/.test(out)) {
    const crashed = proc.exitCode !== null && !/\[ERROR\]/.test(out);
    if (proc.exitCode !== null || Date.now() > end || /\[ERROR\]/.test(out)) { await stop(); return { out, crashed }; }
    await Bun.sleep(100);
  }
  return { dev: { host: `127.0.0.1:${port}`, log: () => out, stop } };
}
