// The audio's load on every page (#6939): the one sampler of the audio clock against the wall clock, over every context
// the page plays to the speakers (scope-tap.ts's list). graphics.ts's `audioStress` turns each reading into 0 (safe) to
// 1 (dropping out); music first's watch (graphics-panel.ts) and the busy chip (scope-button.ts) both read it here. It only
// reads: nothing is paused or slowed because of it.
import { check, num, obj } from "@rustybuns/util/guard";
import { watchHeard } from "./scope-tap.ts";
import { audioStress } from "./studio/graphics.ts";

/** How often the clock is read (ms). */
export const LOAD_EVERY_MS = 500;
/** The warning comes up once the load stays at or over WARN_AT for WARN_MS, and goes once it stays under CLEAR_AT for CLEAR_MS. */
export const WARN_AT = 0.8, WARN_MS = 3000, CLEAR_AT = 0.5, CLEAR_MS = 3000;

export interface Warn { on: boolean; /** since when the load has stood past the line that would flip `on` (ms), or null */ since: number | null }
/** The busy warning's next state, from the last one and the load now. */
export function warnStep(w: Warn, load: number, now: number): Warn {
  const crossing = w.on ? load < CLEAR_AT : load >= WARN_AT;
  if (!crossing) return w.since === null ? w : { on: w.on, since: null };
  const since = w.since ?? now;
  if (now - since >= (w.on ? CLEAR_MS : WARN_MS)) return { on: !w.on, since: null };
  return w.since === since ? w : { on: w.on, since };
}
/** The load as the chip shows it: one decimal, `0.0%` to `100.0%`. */
export const loadWords = (load: number) => `${(Math.min(1, Math.max(0, load)) * 100).toFixed(1)}%`;

/** Underruns the browser has counted on this context, where it says (Chrome's playbackStats), else 0. */
const Stats = obj({ underrunEvents: num(0, Number.MAX_SAFE_INTEGER) });
function underruns(ctx: BaseAudioContext): number {
  const stats: unknown = "playbackStats" in ctx ? ctx.playbackStats : undefined;
  return check(Stats, stats)?.underrunEvents ?? 0;
}

type Reading = { wall: number; audio: number; under: number };
const heard = new Map<BaseAudioContext, number>();
const last = new Map<BaseAudioContext, Reading>();
const listeners = new Set<(load: number) => void>();
let load = 0, at = 0, started = false;
let timer: ReturnType<typeof setInterval> | null = null;

function tell(v: number) { load = v; for (const f of listeners) f(v); }

function sample() {
  const now = performance.now();
  // a hidden tab's timers run late: that gap is no stall, so start every window again
  if (now - at > 2000) last.clear();
  at = now;
  let worst = 0;
  for (const c of heard.keys()) {
    if (c.state !== "running") { last.delete(c); continue; }
    const r = { wall: now, audio: c.currentTime * 1000, under: underruns(c) };
    const p = last.get(c);
    if (p) worst = Math.max(worst, audioStress(r.wall - p.wall, r.audio - p.audio, r.under - p.under));
    last.set(c, r);
  }
  tell(worst);
}

function start() {
  if (started) return;
  started = true;
  watchHeard((node, on) => {
    const c = node.context, n = (heard.get(c) ?? 0) + (on ? 1 : -1);
    if (n > 0) heard.set(c, n);
    else { heard.delete(c); last.delete(c); }
    if (heard.size && !timer) { at = performance.now(); timer = setInterval(sample, LOAD_EVERY_MS); }
    else if (!heard.size && timer) { clearInterval(timer); timer = null; tell(0); }
  });
}

/** The latest load, 0 to 1 (0 while nothing plays). */
export function audioLoad(): number { start(); return load; }
/** `fn` with each new reading, until the answer is called. */
export function onLoad(fn: (load: number) => void): () => void {
  start();
  listeners.add(fn);
  return () => { listeners.delete(fn); };
}
