// A scope on every piece of a frame. A frame that takes 300 ms while every system reports 0.2 ms is not a mystery, it
// is an unmeasured region: this times every piece of the frame on its own, nests each under its parent, and keeps
// rolling numbers, so "what is slow" is a table you read, not a guess you test one console command at a time.
//
//   const q = new QProfiler();
//   q.frameStart();
//   q.time("render", () => { q.time("render.trees", drawTrees); renderer.render(scene, camera); });
//   q.frameEnd();
//   q.baseline();   // freeze today's numbers ... make a change ...
//   q.report();     // every scope against the baseline: a regression says so at once
//
// Each row has TOTAL (with its children) and SELF (without): a slow parent with fast children does the work itself; a
// slow parent with one slow child has a named culprit. `watch(path, ms)` records the frames a scope goes over, and
// `spikeMs` keeps every slow frame with its breakdown, so a frame budget is checked, not hoped for.
//
// Cost: one performance.now() pair per scope (about 120 calls a frame at 60 scopes, tens of microseconds). `enabled =
// false` turns it off. Presentation-side only: never in a sim.
//
// From Druids' Curse (src/app/game/render/qProfiler.ts).
import { num, obj, rec, str } from "../guard.ts";

/** Samples kept per scope for percentiles. ~4s at 60fps. */
const WINDOW = 256;

/** How many spikes to retain before the oldest is dropped. */
const SPIKE_MAX = 60;

/** A single timed scope's rolling state. */
interface Scope {
  /** Dotted path, e.g. "frame.render.trees". */
  path: string;
  /** Display depth, derived from the path at creation. */
  depth: number;
  /** Ring of TOTAL ms per frame (including children). */
  ring: Float32Array;
  /** Ring of SELF ms per frame (excluding children). */
  selfRing: Float32Array;
  /** Next write index into the rings. */
  head: number;
  /** How many samples have been written, capped at WINDOW. */
  filled: number;
  /** Frames in which this scope ran at all. */
  frames: number;
  /** Times entered across all frames (a scope may run more than once). */
  calls: number;
  /** Worst single frame ever seen, ms. */
  max: number;
  /** Running total, for a lifetime mean independent of the window. */
  sum: number;
  /** This frame's accumulated total and self, reset each frame. */
  cur: number;
  curSelf: number;
  /** Whether this scope was entered this frame. */
  seen: boolean;
}

/** One scope's frozen numbers, for a baseline. */
interface Snap {
  mean: number;
  p95: number;
  max: number;
  self: number;
}

/** A baseline as saveBaseline writes it, read back. */
const Saved = obj({ label: str(200), at: num(0, 1e15), snap: rec(obj({ mean: num(0, 1e9), p95: num(0, 1e9), max: num(0, 1e9), self: num(0, 1e9) })) });

/** A recorded slow frame. */
interface Spike {
  at: number;
  iso: string;
  ms: number;
  /** Why it was recorded: over the frame threshold, or a named watch. */
  reason: string;
  /** Per-scope totals for THAT frame only, biggest first. */
  rows: [string, number][];
  /** Counter values at that moment. */
  counts: Record<string, number>;
  /** Free-form context the host supplied (position, scene, chunk counts). */
  note: string;
}

/** A threshold the caller asked to be told about. */
interface Watch {
  path: string;
  ms: number;
  /** Fired count, so a persistent problem doesn't spam. */
  hits: number;
  /** Don't log more than once per this many ms. */
  quietUntil: number;
}

export class QProfiler {
  /** Master switch. False makes time() a branch and nothing else. */
  enabled = true;

  /** Print a console line the moment a watch trips. */
  loud = true;

  /** A frame at or above this many ms is recorded as a spike. */
  spikeMs = 45;

  private scopes = new Map<string, Scope>();
  /** Insertion order, so the report reads like the frame runs. */
  private order: string[] = [];
  /** Open scope stack: [path, startedAt, childMsSoFar]. */
  private stack: { path: string; t0: number; child: number }[] = [];
  /** Live counters for this frame (draws, triangles, entity counts…). */
  private counts: Record<string, number> = {};
  /** Counter rolling sums, for the report's average column. */
  private countSum: Record<string, number> = {};
  private countFrames = 0;

  private baseSnap: Record<string, Snap> | null = null;
  private baseLabel = "";
  private baseAt = 0;

  private spikeLog: Spike[] = [];
  private watches: Watch[] = [];

  /** Wall time of the whole frame, kept separately from the scope tree so a
   *  frame with no scopes at all still reports honestly. */
  private frameRing = new Float32Array(WINDOW);
  private frameHead = 0;
  private frameFilled = 0;
  private frameCount = 0;
  private frameT0 = 0;
  /** performance.now() at the END of the previous frame. The difference is
   *  time the browser spent NOT in our loop — GC, compositing, another task.
   *  Reported as "_outside" so it can never be confused with our own work. */
  private lastEnd = 0;

  /** Optional: host-supplied context string, stamped into each spike. */
  noteFn: (() => string) | null = null;

  // ── lifecycle ────────────────────────────────────────────────────────

  /** Call once at the very top of the frame, before any work. */
  frameStart(): void {
    if (!this.enabled) return;
    const now = performance.now();
    if (this.lastEnd > 0) this.bump("_outside", now - this.lastEnd, now - this.lastEnd);
    this.frameT0 = now;
    this.stack.length = 0;
  }

  /** Call once at the very bottom of the frame, after the last work. */
  frameEnd(): void {
    if (!this.enabled) return;
    const now = performance.now();
    const ms = now - this.frameT0;

    // Any scope left open is a begin() without an end(). Close them rather
    // than leaking into the next frame, and say so — an unbalanced pair
    // silently corrupts every number after it.
    while (this.stack.length > 0) {
      const open = this.stack[this.stack.length - 1]!;
      console.warn(`[q] scope "${open.path}" was never closed — auto-closing`);
      this.end();
    }

    this.frameRing[this.frameHead] = ms;
    this.frameHead = (this.frameHead + 1) % WINDOW;
    if (this.frameFilled < WINDOW) this.frameFilled++;
    this.frameCount++;

    // Commit each scope's accumulated frame totals into its rings.
    for (const path of this.order) {
      const s = this.scopes.get(path)!;
      if (!s.seen) { s.cur = 0; s.curSelf = 0; continue; }
      s.ring[s.head] = s.cur;
      s.selfRing[s.head] = s.curSelf;
      s.head = (s.head + 1) % WINDOW;
      if (s.filled < WINDOW) s.filled++;
      s.frames++;
      s.sum += s.cur;
      if (s.cur > s.max) s.max = s.cur;
      s.cur = 0; s.curSelf = 0; s.seen = false;
    }

    for (const k in this.counts) {
      this.countSum[k] = (this.countSum[k] ?? 0) + this.counts[k]!;
    }
    this.countFrames++;

    this.checkWatches(ms);
    if (ms >= this.spikeMs) this.record(ms, `frame >= ${this.spikeMs}ms`);

    for (const k in this.counts) this.counts[k] = 0;
    this.lastEnd = performance.now();
  }

  // ── measuring ────────────────────────────────────────────────────────

  /** Open a scope. Must be matched by end(). Prefer time() where possible. */
  begin(label: string): void {
    if (!this.enabled) return;
    const parent = this.stack.length > 0 ? this.stack[this.stack.length - 1]!.path : "";
    const path = parent ? `${parent}.${label}` : label;
    this.stack.push({ path, t0: performance.now(), child: 0 });
  }

  /** Close the innermost open scope. */
  end(): void {
    if (!this.enabled) return;
    const f = this.stack.pop();
    if (!f) { console.warn("[q] end() with no open scope"); return; }
    const total = performance.now() - f.t0;
    this.bump(f.path, total, total - f.child);
    // Charge the whole span to the parent's child budget, so the parent's
    // SELF column excludes it.
    const p = this.stack[this.stack.length - 1];
    if (p) p.child += total;
  }

  /** The normal way to measure: wraps fn, returns whatever fn returns. */
  time<T>(label: string, fn: () => T): T {
    if (!this.enabled) return fn();
    this.begin(label);
    try { return fn(); } finally { this.end(); }
  }

  /** Record a counter for this frame (draw calls, triangles, live meshes).
   *  Last value written wins; the report shows the window average. */
  count(key: string, value: number): void {
    if (!this.enabled) return;
    this.counts[key] = value;
  }

  /** Add to a counter rather than replacing it — for things counted as they
   *  happen (entities processed, meshes added this frame). */
  add(key: string, n = 1): void {
    if (!this.enabled) return;
    this.counts[key] = (this.counts[key] ?? 0) + n;
  }

  private bump(path: string, total: number, self: number): void {
    let s = this.scopes.get(path);
    if (!s) {
      s = {
        path,
        depth: path.split(".").length - 1,
        ring: new Float32Array(WINDOW),
        selfRing: new Float32Array(WINDOW),
        head: 0, filled: 0, frames: 0, calls: 0, max: 0, sum: 0,
        cur: 0, curSelf: 0, seen: false,
      };
      this.scopes.set(path, s);
      this.order.push(path);
    }
    s.cur += total;
    s.curSelf += self;
    s.calls++;
    s.seen = true;
  }

  // ── watches ──────────────────────────────────────────────────────────

  /**
   * "Tell me when X goes over N ms." The path is a scope path (or a prefix
   * of one — "render" matches "frame.render" and its children are not
   * matched, only exact tails). Fires at most once a second per watch.
   */
  watch(path: string, ms: number): void {
    const existing = this.watches.find((w) => w.path === path);
    if (existing) { existing.ms = ms; return; }
    this.watches.push({ path, ms, hits: 0, quietUntil: 0 });
    console.log(`[q] watching "${path}" > ${ms}ms`);
  }

  unwatch(path: string): void {
    this.watches = this.watches.filter((w) => w.path !== path);
    console.log(`[q] unwatched "${path}"`);
  }

  private checkWatches(frameMs: number): void {
    if (this.watches.length === 0) return;
    const now = performance.now();
    for (const w of this.watches) {
      const s = this.find(w.path);
      const v = s ? this.lastSample(s) : (w.path === "frame" ? frameMs : 0);
      if (v < w.ms) continue;
      w.hits++;
      this.record(frameMs, `${w.path}=${v.toFixed(1)}ms > ${w.ms}ms`);
      if (this.loud && now >= w.quietUntil) {
        w.quietUntil = now + 1000;
        console.warn(`[q] WATCH ${w.path} = ${v.toFixed(1)}ms (limit ${w.ms}ms, hit #${w.hits})`);
      }
    }
  }

  /** Resolve a short name to a scope: exact path, else unique tail match. */
  private find(name: string): Scope | null {
    const direct = this.scopes.get(name);
    if (direct) return direct;
    let hit: Scope | null = null;
    for (const p of this.order) {
      if (p === name || p.endsWith(`.${name}`)) {
        if (hit) return null;   // ambiguous; caller should use the full path
        hit = this.scopes.get(p)!;
      }
    }
    return hit;
  }

  private lastSample(s: Scope): number {
    if (s.filled === 0) return 0;
    return s.ring[(s.head - 1 + WINDOW) % WINDOW]!;
  }

  // ── statistics ───────────────────────────────────────────────────────

  private stats(ring: Float32Array, filled: number): { mean: number; p50: number; p95: number; max: number } {
    if (filled === 0) return { mean: 0, p50: 0, p95: 0, max: 0 };
    const a = Array.from(ring.subarray(0, filled));
    let sum = 0;
    for (const v of a) sum += v;
    a.sort((x, y) => x - y);
    return {
      mean: sum / filled,
      p50: a[Math.floor(filled * 0.5)]!,
      p95: a[Math.min(filled - 1, Math.floor(filled * 0.95))]!,
      max: a[filled - 1]!,
    };
  }

  // ── spikes ───────────────────────────────────────────────────────────

  private record(ms: number, reason: string): void {
    // One entry per frame however many watches tripped: merge the reason.
    const last = this.spikeLog[this.spikeLog.length - 1];
    if (last && last.at === this.frameT0) { last.reason += ` + ${reason}`; return; }

    const rows: [string, number][] = [];
    for (const path of this.order) {
      const s = this.scopes.get(path)!;
      const v = s.cur > 0 ? s.cur : this.lastSample(s);
      if (v > 0.05) rows.push([path, v]);
    }
    rows.sort((a, b) => b[1] - a[1]);

    this.spikeLog.push({
      at: this.frameT0,
      iso: new Date().toISOString(),
      ms, reason,
      rows: rows.slice(0, 18),
      counts: { ...this.counts },
      note: this.noteFn ? this.noteFn() : "",
    });
    if (this.spikeLog.length > SPIKE_MAX) this.spikeLog.shift();
  }

  /** Every recorded spike, newest last. Copied to the clipboard. */
  spikes(n = SPIKE_MAX): string {
    if (this.spikeLog.length === 0) {
      const msg = `[q] no spikes recorded (threshold ${this.spikeMs}ms)`;
      console.log(msg);
      return msg;
    }
    const out = this.spikeLog.slice(-n).map((s) => {
      const rows = s.rows.map(([p, v]) => `${p}=${v.toFixed(1)}`).join(" ");
      const cnt = Object.entries(s.counts).map(([k, v]) => `${k}=${v}`).join(" ");
      return `[q-spike] ${s.iso} ${s.ms.toFixed(0)}ms (${s.reason})\n` +
             (s.note ? `    ${s.note}\n` : "") +
             `    ${rows}\n` +
             (cnt ? `    counts: ${cnt}\n` : "");
    }).join("");
    console.log(out);
    this.copy(out);
    return out;
  }

  clearSpikes(): void { this.spikeLog.length = 0; console.log("[q] spikes cleared"); }

  // ── baseline ─────────────────────────────────────────────────────────

  /**
   * FREEZE THE CURRENT NUMBERS AS THE REFERENCE. Take one after a clean run
   * on known-good code; every report from then on shows the delta, so a
   * change that costs 4ms somewhere unrelated is visible the moment it
   * happens rather than three sessions later.
   */
  baseline(label = "baseline"): void {
    const snap: Record<string, Snap> = {};
    for (const path of this.order) {
      const s = this.scopes.get(path)!;
      const t = this.stats(s.ring, s.filled);
      const self = this.stats(s.selfRing, s.filled);
      snap[path] = { mean: t.mean, p95: t.p95, max: t.max, self: self.mean };
    }
    const f = this.stats(this.frameRing, this.frameFilled);
    snap["*frame"] = { mean: f.mean, p95: f.p95, max: f.max, self: f.mean };
    this.baseSnap = snap;
    this.baseLabel = label;
    this.baseAt = Date.now();
    console.log(`[q] baseline "${label}" captured: frame mean=${f.mean.toFixed(2)}ms p95=${f.p95.toFixed(2)}ms over ${this.frameFilled} frames`);
  }

  /** Save the baseline as JSON you can paste back later (survives reloads). */
  saveBaseline(): string {
    if (!this.baseSnap) { console.warn("[q] no baseline to save — call q.baseline() first"); return ""; }
    const json = JSON.stringify({ label: this.baseLabel, at: this.baseAt, snap: this.baseSnap });
    console.log(json);
    this.copy(json);
    return json;
  }

  /** Restore a baseline saved earlier: q.loadBaseline(pastedJson). */
  loadBaseline(json: string): void {
    try {
      const o = Saved(JSON.parse(json));
      this.baseSnap = o.snap;
      this.baseLabel = o.label;
      this.baseAt = o.at;
      console.log(`[q] baseline "${o.label}" restored (${new Date(o.at).toISOString()})`);
    } catch (e) {
      console.error("[q] loadBaseline failed — paste the exact string saveBaseline printed", e);
    }
  }

  dropBaseline(): void { this.baseSnap = null; console.log("[q] baseline dropped"); }

  // ── the report ───────────────────────────────────────────────────────

  /**
   * THE ONE REPORT. Every scope, nested, with mean/p95/max/self, its share of
   * the frame, and — if a baseline exists — how far it has moved since.
   *
   * `minMs` hides scopes whose mean is below it, so the noise floor doesn't
   * bury the signal. Pass 0 to see literally everything.
   */
  report(minMs = 0.02): string {
    const f = this.stats(this.frameRing, this.frameFilled);
    const fps = f.mean > 0 ? 1000 / f.mean : 0;
    const L: string[] = [];

    L.push(`[q] ${this.frameCount} frames | window ${this.frameFilled}`);
    L.push(`    FRAME  mean ${f.mean.toFixed(2)}ms (${fps.toFixed(0)} fps)  p50 ${f.p50.toFixed(2)}  p95 ${f.p95.toFixed(2)}  max ${f.max.toFixed(1)}`);
    if (this.baseSnap) {
      const b = this.baseSnap["*frame"];
      if (b) {
        const d = f.mean - b.mean;
        const pct = b.mean > 0 ? (d / b.mean) * 100 : 0;
        L.push(`    vs "${this.baseLabel}"  ${d >= 0 ? "+" : ""}${d.toFixed(2)}ms (${pct >= 0 ? "+" : ""}${pct.toFixed(0)}%)  ${this.verdict(pct)}`);
      }
    }
    L.push("");
    L.push(`    ${"scope".padEnd(38)}${"mean".padStart(8)}${"self".padStart(8)}${"p95".padStart(8)}${"max".padStart(9)}${"%frm".padStart(7)}${this.baseSnap ? "     Δmean" : ""}`);
    L.push(`    ${"-".repeat(38 + 8 + 8 + 8 + 9 + 7 + (this.baseSnap ? 10 : 0))}`);

    for (const path of this.order) {
      const s = this.scopes.get(path)!;
      const t = this.stats(s.ring, s.filled);
      if (t.mean < minMs) continue;
      const self = this.stats(s.selfRing, s.filled);
      const share = f.mean > 0 ? (t.mean / f.mean) * 100 : 0;
      const name = "  ".repeat(s.depth) + path.split(".").pop();
      let row =
        `    ${name.padEnd(38)}` +
        `${t.mean.toFixed(2).padStart(8)}` +
        `${self.mean.toFixed(2).padStart(8)}` +
        `${t.p95.toFixed(2).padStart(8)}` +
        `${t.max.toFixed(1).padStart(9)}` +
        `${share.toFixed(1).padStart(7)}`;
      if (this.baseSnap) {
        const b = this.baseSnap[path];
        if (!b) row += "       NEW";
        else {
          const d = t.mean - b.mean;
          const mark = d > 0.3 ? " ▲" : d < -0.3 ? " ▼" : "  ";
          row += `${(d >= 0 ? "+" : "") + d.toFixed(2)}`.padStart(9) + mark;
        }
      }
      L.push(row);
    }

    // Scopes that existed in the baseline and have since gone missing —
    // usually a rename or a deleted system, occasionally a system that
    // silently stopped running.
    if (this.baseSnap) {
      const gone = Object.keys(this.baseSnap)
        .filter((k) => k !== "*frame" && !this.scopes.has(k) && this.baseSnap![k]!.mean >= minMs);
      if (gone.length) L.push(`\n    gone since baseline: ${gone.join(", ")}`);
    }

    if (this.countFrames > 0) {
      const cs = Object.keys(this.countSum).sort();
      if (cs.length) {
        L.push("");
        L.push(`    counters (window avg): ${cs.map((k) =>
          `${k}=${(this.countSum[k]! / this.countFrames).toFixed(0)}`).join("  ")}`);
      }
    }

    if (this.watches.length) {
      L.push(`    watches: ${this.watches.map((w) => `${w.path}>${w.ms}ms (${w.hits} hits)`).join("  ")}`);
    }
    L.push(`    spikes recorded: ${this.spikeLog.length} (threshold ${this.spikeMs}ms) — q.spikes() to dump`);

    const out = L.join("\n");
    console.log(out);
    this.copy(out);
    return out;
  }

  private verdict(pct: number): string {
    if (pct > 10) return "⚠ REGRESSED";
    if (pct > 3) return "slightly worse";
    if (pct < -10) return "✓ IMPROVED";
    if (pct < -3) return "slightly better";
    return "unchanged";
  }

  /** The worst offenders by SELF time — where the work actually happens,
   *  ignoring parents that merely contain slow children. */
  worst(n = 12): string {
    const rows = this.order.map((p) => {
      const s = this.scopes.get(p)!;
      return { p, self: this.stats(s.selfRing, s.filled).mean };
    }).sort((a, b) => b.self - a.self).slice(0, n);
    const out = `[q] worst by SELF time:\n` +
      rows.map((r, i) => `    ${(i + 1).toString().padStart(2)}. ${r.p.padEnd(40)} ${r.self.toFixed(2)}ms`).join("\n");
    console.log(out);
    return out;
  }

  /** Forget every measurement but KEEP the baseline and the watches — the
   *  normal thing to do between two runs you want to compare. */
  clear(): void {
    this.scopes.clear();
    this.order.length = 0;
    this.frameRing.fill(0);
    this.frameHead = 0; this.frameFilled = 0; this.frameCount = 0;
    this.counts = {}; this.countSum = {}; this.countFrames = 0;
    this.spikeLog.length = 0;
    console.log("[q] measurements cleared (baseline and watches kept)");
  }

  /** Everything, including the baseline and watches. */
  reset(): void {
    this.clear();
    this.baseSnap = null;
    this.watches.length = 0;
    console.log("[q] full reset");
  }

  private copy(text: string): void {
    navigator.clipboard?.writeText(text).catch(() => {
      console.warn("[q] clipboard blocked — copy the console output above");
    });
  }

  /** Print the available commands. Nobody remembers an API this wide. */
  help(): void {
    console.log([
      "[q] QProfiler",
      "  q.report(minMs?)    the table: every scope, mean/self/p95/max/%frame, vs baseline",
      "  q.worst(n?)         top offenders by SELF time",
      "  q.baseline(label?)  freeze current numbers as the reference",
      "  q.saveBaseline()    JSON for the current baseline (survives reload)",
      "  q.loadBaseline(s)   restore one",
      "  q.dropBaseline()",
      "  q.watch(path, ms)   warn + record whenever that scope exceeds ms",
      "  q.unwatch(path)",
      "  q.spikes(n?)        dump recorded slow frames with full breakdown",
      "  q.clearSpikes()",
      "  q.clear()           forget measurements, keep baseline + watches",
      "  q.reset()           forget everything",
      "  q.spikeMs = 45      spike threshold",
      "  q.enabled = false   turn the whole thing off",
    ].join("\n"));
  }
}