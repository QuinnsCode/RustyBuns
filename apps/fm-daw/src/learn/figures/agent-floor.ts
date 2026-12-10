// The Tour (#7509, brief 10, "Built by a room full of agents"): how this app is built, from the repo's real history.
// Three views, each played back on one clock you scrub or let run, and heard after a tap:
//  - floor: the Agent Office floor during the Tour's own build. One desk a worker, a seat taken when its PR opened, the
//    desk lit when it merged and the page landed on main. Times, branches, sizes: the real PRs (gh, 2026-12-08).
//  - checks: one real PR (#7546, the robot page) going green: every CI check from its start to its end, then the merge.
//  - stack: the engine under it all, the app on RustyBuns' packages on Bun and Vite in your browser, with real file counts.
// Every open, check and merge is a note, so the history plays as a tune. Presets: data-view="floor|checks|stack"
// (default floor), data-at="0..1" (the clock, default 0, or 1 when still). data-state reads "<view> <done>/<all>".
import { choice, dataNumber, dataPick, legendItem, LOOK, note, palette, setReadout, slider } from "./figure-ui.ts";
import { glide, say, sayWrap, toyFrame, toySound } from "./toy-kit.ts";

/** A Tour page's PR. `open` and `merged` are hours after the first one opened (2026-12-08 05:38 UTC); null: still open. */
export interface TourPr { pr: number; worker: string; branch: string; page: string; open: number; merged: number | null; lines: number; files: number }
const h = (iso: string) => (Date.parse(iso) - Date.parse("2026-12-08T05:38:15Z")) / 3.6e6;
export const TOUR_PRS: readonly TourPr[] = [
  { pr: 7522, worker: "Nibble", branch: "nibble-017c", page: "Every dimension", open: h("2026-12-08T05:38:15Z"), merged: h("2026-12-08T21:28:34Z"), lines: 1064, files: 21 },
  { pr: 7523, worker: "Pixel", branch: "pixel-9595", page: "Why it sounds like that", open: h("2026-12-08T05:52:56Z"), merged: h("2026-12-08T23:31:21Z"), lines: 398, files: 8 },
  { pr: 7526, worker: "Widget", branch: "widget-ea89", page: "Build the pedal you played", open: h("2026-12-08T21:39:11Z"), merged: h("2026-12-08T23:19:06Z"), lines: 411, files: 7 },
  { pr: 7535, worker: "Nibble", branch: "nibble-b6b7", page: "Stack it", open: h("2026-12-08T21:55:17Z"), merged: h("2026-12-08T22:10:00Z"), lines: 387, files: 5 },
  { pr: 7546, worker: "Nibble", branch: "nibble-324c", page: "Wait, is that your robot?", open: h("2026-12-08T23:43:37Z"), merged: h("2026-12-09T00:09:45Z"), lines: 547, files: 7 },
  { pr: 7547, worker: "Gizmo", branch: "gizmo-ddce", page: "What is a sound?", open: h("2026-12-08T23:53:17Z"), merged: null, lines: 286, files: 5 },
  { pr: 7549, worker: "Bolt", branch: "bolt-1058", page: "Decks", open: h("2026-12-09T00:01:36Z"), merged: null, lines: 451, files: 5 },
];
/** The floor's clock runs from the first PR opening to just after the last event. */
export const FLOOR_HOURS = 19;

/** #7546's CI checks, in seconds from the first one starting (2026-12-09 00:00:06 UTC); the skipped ones left out. */
export const CHECKS_7546: readonly { name: string; from: number; to: number }[] = [
  { name: "flakes", from: 1, to: 37 }, { name: "plan", from: 1, to: 56 }, { name: "typecheck", from: 0, to: 73 },
  { name: "bites", from: 1, to: 157 }, { name: "containers-plan", from: 59, to: 108 },
  ...[417, 330, 287, 331, 338, 232, 335, 279, 353, 394].map((to, i) => ({ name: `test fm-daw ${i + 1}/10`, from: 58, to })),
  { name: "apps", from: 567, to: 571 },
];
/** It merged 579 s after the first check started (00:09:45 UTC). */
export const MERGED_7546 = 579;
const CHECK_SECONDS = 600;

/** The engine, bottom up: what this page runs on. Files: `git ls-files` on main, 2026-12-08. */
export const STACK: readonly { name: string; does: string; files: number | null }[] = [
  { name: "Your browser", does: "Web Audio, canvas and WebGL: every sound and picture here", files: null },
  { name: "Bun + Vite", does: "run the tests, serve this page while it's built, bundle it", files: null },
  { name: "@rustybuns/util", does: "sockets, guards, ports and hashes every app shares", files: 661 },
  { name: "@rustybuns/gear", does: "the amp, the pedals and the circuit solver", files: 46 },
  { name: "Qollab Studio (fm-daw)", does: "the desk, the jam room, Learn and this Tour", files: 1925 },
  { name: "Learn figures", does: "the live demos on this page, one file each", files: 99 },
];

const VIEWS = ["floor", "checks", "stack"] as const;
type View = (typeof VIEWS)[number];
/** One run of the clock, end to end, in seconds. */
const RUN = 16;
/** A pentatonic scale from A3, so any notes together sound fine. */
const SCALE = [57, 60, 62, 64, 67, 69, 72, 74, 76, 79, 81, 84];
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);

/** What happens on a view's clock (0..1), as notes: an open is a soft tap, a check or a merge a bell, a merge a chord. */
export function eventsOf(view: View): { at: number; notes: number[]; soft?: boolean }[] {
  if (view === "floor") return TOUR_PRS.flatMap((p, i) => [
    { at: p.open / FLOOR_HOURS, notes: [SCALE[i % 5]!], soft: true },
    ...(p.merged === null ? [] : [{ at: p.merged / FLOOR_HOURS, notes: [SCALE[i + 3]!, SCALE[i + 5]!, SCALE[i + 7] ?? 84] }]),
  ]);
  if (view === "checks") {
    const ends = [...CHECKS_7546].sort((a, b) => a.to - b.to);
    return [...ends.map((c, i) => ({ at: c.to / CHECK_SECONDS, notes: [SCALE[Math.min(i, 11)]!] })), { at: MERGED_7546 / CHECK_SECONDS, notes: [57, 64, 69, 76] }];
  }
  return STACK.map((_, i) => ({ at: (i + 0.5) / STACK.length, notes: [SCALE[i * 2]!, SCALE[i * 2 + 2] ?? 84] }));
}

/** How far the view's story is at clock `t`: [done, all]. */
export function doneAt(view: View, t: number): [number, number] {
  if (view === "floor") { const hr = t * FLOOR_HOURS; return [TOUR_PRS.filter((p) => p.merged !== null && p.merged <= hr).length, TOUR_PRS.filter((p) => p.open <= hr).length]; }
  if (view === "checks") return [CHECKS_7546.filter((c) => c.to <= t * CHECK_SECONDS).length, CHECKS_7546.length];
  return [Math.min(STACK.length, Math.floor(t * STACK.length + 0.5)), STACK.length];
}

const hm = (hours: number) => `${Math.floor(hours)} h ${String(Math.floor((hours % 1) * 60)).padStart(2, "0")} m`;
const ms = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

export function mount(el: HTMLElement, opts: { still: boolean }): () => void {
  let view: View = dataPick(el, "view", VIEWS) ?? "floor";
  const at = dataNumber(el, "at", 0, 1);
  let t = at ?? (opts.still ? 1 : 0);
  /** The clock runs by itself until someone moves it (or a preset set it). */
  let auto = at === undefined;
  /** Set while the sound plays: the clock follows the audio clock from here. */
  let heard: { ctx: AudioContext; t0: number; from: number } | null = null;
  const pal = palette();
  const height = (w: number) => (view === "floor" ? (w < 560 ? 760 : 440) : view === "checks" ? (w < 560 ? 470 : 400) : (w < 560 ? 580 : 380));

  const drawFloor = (g: CanvasRenderingContext2D, w: number, hgt: number, sec: number) => {
    const hr = t * FLOOR_HOURS, cols = w < 560 ? 2 : 4, rows = Math.ceil(TOUR_PRS.length / cols), top = 34, mainH = 64;
    const cw = (w - 24) / cols, ch = (hgt - top - mainH - 8) / rows;
    say(g, `The office floor, ${hm(hr)} after the first Tour PR opened`, 12, 16, { px: 13, weight: 700, color: pal.text, align: "left" });
    TOUR_PRS.forEach((p, i) => {
      const x = 12 + (i % cols) * cw + 6, y = top + Math.floor(i / cols) * ch + 4, dw = cw - 12, dh = ch - 10;
      const seated = p.open <= hr, merged = p.merged !== null && p.merged <= hr;
      const tone = merged ? LOOK.pine : seated ? LOOK.gold : LOOK.line;
      // the desk: a raised ring all round when lit, never one side
      g.fillStyle = "#1a1e24"; g.strokeStyle = tone; g.lineWidth = merged ? 2.5 : 1.5;
      g.beginPath(); g.roundRect(x, y, dw, dh, 12); g.fill(); g.stroke();
      // the monitor: code lines scrolling while the worker writes, a check mark once it's in
      const mw = Math.min(dw * 0.5, 90), mh = Math.min(dh * 0.26, 44), mx = x + dw / 2 - mw / 2, my = y + 10;
      g.fillStyle = "#0b0e14"; g.beginPath(); g.roundRect(mx, my, mw, mh, 5); g.fill();
      if (seated && !merged) {
        for (let k = 0; k < 5; k++) {
          const len = ((Math.sin(i * 7 + k * 3 + Math.floor(sec * 3 + k)) + 1) / 2) * 0.7 + 0.2;
          g.fillStyle = k % 2 ? LOOK.goldLit : LOOK.dim; g.fillRect(mx + 6, my + 6 + k * (mh - 10) / 5, (mw - 12) * len, 3);
        }
      } else if (merged) {
        g.strokeStyle = LOOK.pine; g.lineWidth = 3; g.beginPath();
        g.moveTo(mx + mw / 2 - 10, my + mh / 2); g.lineTo(mx + mw / 2 - 2, my + mh / 2 + 8); g.lineTo(mx + mw / 2 + 12, my + mh / 2 - 8); g.stroke();
      }
      // the worker: a head that bobs while it types, or an empty chair
      const hx = x + dw / 2, hy = my + mh + 15, bob = seated && !merged ? Math.sin(sec * 8 + i) * 1.5 : 0;
      g.fillStyle = seated ? tone : "transparent"; g.strokeStyle = seated ? tone : LOOK.line; g.lineWidth = 1.5;
      g.beginPath(); g.arc(hx, hy + bob, 9, 0, 6.283);
      if (seated) g.fill(); else g.stroke();
      say(g, seated ? p.worker : "desk free", hx, hy + 21, { px: 12, weight: 700, color: seated ? pal.text : pal.soft });
      sayWrap(g, p.page, hx, hy + 36, dw - 12, { px: 11, weight: 400, color: pal.soft, down: true });
      say(g, merged ? `#${p.pr} merged` : seated ? `#${p.pr} in review` : "", hx, y + dh - 10, { px: 11, weight: 700, color: tone });
    });
    // main: each merged page drops on the line in the order it landed
    const ly = hgt - mainH / 2 - 4, lx0 = 70, lx1 = w - 16;
    say(g, "main", 14, ly, { px: 13, weight: 700, color: pal.text, align: "left" });
    g.strokeStyle = LOOK.dim; g.lineWidth = 2; g.beginPath(); g.moveTo(lx0, ly); g.lineTo(lx1, ly); g.stroke();
    for (const p of TOUR_PRS) {
      if (p.merged === null || p.merged > hr) continue;
      const x = lx0 + (p.merged / FLOOR_HOURS) * (lx1 - lx0), fresh = Math.max(0, 1 - (hr - p.merged) * 2);
      g.fillStyle = LOOK.pine; g.beginPath(); g.arc(x, ly, 6 + fresh * 6, 0, 6.283); g.fill();
    }
    g.fillStyle = LOOK.gold; g.fillRect(lx0 + t * (lx1 - lx0) - 1, ly - 12, 2, 24);
  };

  const drawChecks = (g: CanvasRenderingContext2D, w: number, hgt: number) => {
    const s = t * CHECK_SECONDS, narrow = w < 560, nameW = narrow ? 112 : 140, x0 = 12 + nameW, x1 = w - 14, top = 34;
    const lane = (hgt - top - 40) / (CHECKS_7546.length + 1), X = (sec: number) => x0 + (sec / CHECK_SECONDS) * (x1 - x0);
    say(g, `PR #7546, ${ms(s)} after its checks started`, 12, 16, { px: 13, weight: 700, color: pal.text, align: "left" });
    CHECKS_7546.forEach((c, i) => {
      const y = top + i * lane + lane / 2, done = c.to <= s, running = c.from <= s && !done;
      say(g, c.name, 12, y, { px: 11, weight: 600, color: done ? pal.text : pal.soft, align: "left" });
      g.fillStyle = LOOK.line; g.fillRect(X(c.from), y - 4, X(c.to) - X(c.from), 8);
      if (c.from <= s) { g.fillStyle = done ? LOOK.pine : LOOK.gold; g.fillRect(X(c.from), y - 4, X(Math.min(s, c.to)) - X(c.from), 8); }
      if (running) { g.fillStyle = LOOK.goldLit; g.beginPath(); g.arc(X(s), y, 4, 0, 6.283); g.fill(); }
    });
    const my = top + CHECKS_7546.length * lane + lane / 2, merged = s >= MERGED_7546;
    say(g, "merge to main", 12, my, { px: 11, weight: 700, color: merged ? LOOK.pine : pal.soft, align: "left" });
    g.strokeStyle = merged ? LOOK.pine : LOOK.line; g.lineWidth = 2;
    g.fillStyle = LOOK.pine; g.beginPath(); g.arc(X(MERGED_7546), my, merged ? 8 : 6, 0, 6.283);
    if (merged) g.fill(); else g.stroke();
    for (let m = 0; m <= 10; m += narrow ? 5 : 2) say(g, `${m} min`, X(m * 60), hgt - 14, { px: 10, weight: 400, color: pal.soft });
    g.fillStyle = LOOK.gold; g.fillRect(X(s) - 1, top, 2, hgt - top - 30);
  };

  const drawStack = (g: CanvasRenderingContext2D, w: number, hgt: number) => {
    const lit = doneAt("stack", t)[0], top = 30, gap = 8, bh = (hgt - top - 16 - gap * (STACK.length - 1)) / STACK.length;
    say(g, "The engine under this page, from the bottom up", 12, 14, { px: 13, weight: 700, color: pal.text, align: "left" });
    STACK.forEach((l, i) => {
      const y = hgt - 16 - (i + 1) * bh - i * gap, on = i < lit, inset = i * Math.min(14, w * 0.02);
      g.fillStyle = on ? "#1f2a27" : "#1a1e24"; g.strokeStyle = on ? LOOK.pine : LOOK.line; g.lineWidth = on ? 2 : 1;
      g.beginPath(); g.roundRect(12 + inset, y, w - 24 - inset * 2, bh, 10); g.fill(); g.stroke();
      say(g, l.name, 24 + inset, y + bh * 0.3, { px: 13, weight: 700, color: on ? pal.text : pal.soft, align: "left" });
      sayWrap(g, l.does, 24 + inset, y + bh * 0.52, w - 48 - inset * 2, { px: 11, weight: 400, color: pal.soft, align: "left", down: true });
      if (l.files !== null) say(g, `${l.files} files`, w - 24 - inset, y + bh * 0.3, { px: 12, weight: 700, color: on ? LOOK.pine : pal.soft, align: "right" });
    });
  };

  const { f, redraw } = toyFrame(el, {
    name: "How this app is built: the agents' office floor, a pull request's checks going green, and the engine underneath, from the repo's real history",
    still: opts.still,
    height,
    draw: ({ ctx: g, w, h: hgt }, sec) => {
      g.fillStyle = LOOK.sky; g.fillRect(0, 0, w, hgt);
      if (view === "floor") drawFloor(g, w, hgt, sec); else if (view === "checks") drawChecks(g, w, hgt); else drawStack(g, w, hgt);
    },
    tick: (dt) => {
      if (heard) t = Math.min(1, heard.from + (heard.ctx.currentTime - heard.t0) / RUN);
      else if (auto) t = (t + dt / RUN) % 1.15;
      else return;
      if (t > 1 && !heard) return;
      clock.value = String(Math.min(1, t));
      show();
    },
  });

  // a note: a soft triangle with a quick fall, its top partials under 4 kHz
  const ring = (ctx: AudioContext, out: AudioNode, at: number, m: number, soft: boolean) => {
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = "triangle"; o.frequency.value = hz(m);
    g.gain.setValueAtTime(0, at); g.gain.linearRampToValueAtTime(soft ? 0.22 : 0.4, at + 0.01); g.gain.exponentialRampToValueAtTime(0.001, at + (soft ? 0.25 : 1.4));
    o.connect(g).connect(out); o.start(at); o.stop(at + 1.5);
    return o;
  };
  const sound = toySound(f, "Hear it", (ctx, out, done) => {
    const from = t >= 0.999 ? 0 : t, t0 = ctx.currentTime + 0.05, bus = ctx.createGain();
    bus.gain.value = 0; bus.connect(out); glide(ctx, bus.gain, 0.5);
    const oscs = eventsOf(view).filter((e) => e.at >= from).flatMap((e) => e.notes.map((m, k) => ring(ctx, bus, t0 + (e.at - from) * RUN + k * 0.04, m, !!e.soft)));
    heard = { ctx, t0, from };
    const end = setTimeout(done, ((1 - from) * RUN + 1.6) * 1000);
    return () => { clearTimeout(end); heard = null; for (const o of oscs) { try { o.stop(); } catch { /* already over */ } } bus.disconnect(); };
  });

  const clock = slider(f, {
    label: "Clock", min: 0, max: 1, step: 0.001, value: Math.min(1, t),
    show: (v) => (view === "floor" ? `+${hm(v * FLOOR_HOURS)}` : view === "checks" ? ms(v * CHECK_SECONDS) : `${doneAt("stack", v)[0]} of ${STACK.length}`),
    onInput: (v) => { sound.stop(); auto = false; t = v; show(); redraw(); },
  });
  const legendFor = () => {
    f.legend.replaceChildren();
    if (view === "stack") { legendItem(f, LOOK.pine, "box", "a layer this page runs on, and its size in files"); return; }
    legendItem(f, LOOK.gold, "band", view === "floor" ? "a worker writing its page" : "a check running");
    legendItem(f, LOOK.pine, "band", view === "floor" ? "merged: the page is on main" : "a check passed");
  };
  choice(f, "Show", [{ id: "floor", words: "The floor" }, { id: "checks", words: "A PR going green" }, { id: "stack", words: "The engine" }], view, (id) => {
    sound.stop(); view = id; t = 0; clock.value = "0"; legendFor(); show(); redraw();
  });

  const show = () => {
    const tt = Math.min(1, t), [done, all] = doneAt(view, tt);
    el.dataset.state = `${view} ${done}/${all}`;
    if (view === "floor") {
      const hr = tt * FLOOR_HOURS, open = TOUR_PRS.filter((p) => p.open <= hr && (p.merged === null || p.merged > hr));
      const lines = TOUR_PRS.filter((p) => p.merged !== null && p.merged <= hr).reduce((n, p) => n + p.lines, 0);
      setReadout(f, [["Desks taken ", `${all}`], ["Pages on main ", `${done}`], ["In review ", open.map((p) => `#${p.pr}`).join(", ") || "none"], ["Lines landed ", `${lines}`]]);
    } else if (view === "checks") {
      const s = tt * CHECK_SECONDS, running = CHECKS_7546.filter((x) => x.from <= s && x.to > s).length;
      setReadout(f, [["Checks green ", `${done} of ${all}`], ["Running ", `${running}`], ["Merged ", s >= MERGED_7546 ? `at ${ms(MERGED_7546)}` : "not yet"]]);
    } else {
      const l = STACK[Math.max(0, done - 1)]!;
      setReadout(f, [["Layers ", `${done} of ${all}`], ["Top so far ", done ? l.name : "none"]]);
    }
  };
  note(f, "Real history: the PRs, their workers' branches, their times and sizes, and #7546's checks are read from GitHub on 2026-12-08. Gizmo's and Bolt's pages were still in review then.");
  legendFor();
  show();
  redraw();
  el.dataset.figure = "on";
  return f.dispose;
}
