// Figure `riff-five` (the Tour's "Every dimension", #7509): one riff, seen five ways at once. The riff is sixteen eighth
// notes at 112 BPM on low E, a guitar-like note (toy-kit's GUITAR) from a 100 mV pickup, through Q Dist's clipper: an
// op-amp's gain (Drive, swinging at most ±4.5 V on 9 V) into R4 (1 kΩ) and two 1N4148s back to back to ground, the
// diode pair solved with Shockley's equation and the solver's own diode (figure-maths DIODES.si). The five views, each
// with its switch: Wave (the voltage across the diodes on a triggered scope, the unclipped push dashed), Pitches (that
// wave's harmonics as bars on a pitch line), Circuit (the current through R4 and the diodes, one swing slowed right
// down), Room and Players (a 3D room with a speaker and two avatars, riff-room.ts, loaded only once one is on).
// Every view reads the same clock, so a note lands in all five at once. Play sounds the same notes through the same
// curve (a WaveShaper from the solved table). Nothing plays before that tap; the views move silently until then.
// Presets: data-views="wave,spectrum,…" (which start on; default all), data-drive (1 to 60, default 20).
import type { MountFigure } from "./index.ts";
import { DIODES, diodeCurrent } from "./figure-maths.ts";
import { ELECTRON, HOLE, SPARK, dataNumber, figureFrame, font, frameLoop, legendItem, note, palette, setReadout, slider, type Frame, type Palette } from "./figure-ui.ts";
import { GUITAR, guitarAt, toneWave, toySound } from "./toy-kit.ts";

export const VIEWS = [
  { id: "wave", words: "Wave" },
  { id: "spectrum", words: "Pitches" },
  { id: "circuit", words: "Circuit" },
  { id: "room", words: "Room" },
  { id: "players", words: "Players" },
] as const;
export type ViewId = (typeof VIEWS)[number]["id"];

/** The riff: semitones above low E (82.41 Hz), one an eighth note. A minor pentatonic run up and back. */
export const RIFF = [0, 3, 5, 7, 10, 7, 5, 3, 0, 0, 12, 10, 7, 5, 3, 5] as const;
export const BPM = 112;
export const STEP_S = 60 / BPM / 2;
export const LOOP_S = RIFF.length * STEP_S;
const NAMES = ["E", "F", "F♯", "G", "G♯", "A", "A♯", "B", "C", "C♯", "D", "D♯"];
export const hzOf = (semi: number) => 82.41 * 2 ** (semi / 12);
const nameOf = (semi: number) => `${NAMES[semi % 12]}${2 + Math.floor((semi + 4) / 12)}`;
/** A plucked note dies away with this time constant, seconds. */
export const DECAY = 0.3;
/** The pickup's peak, volts. */
export const PICKUP = 0.1;
/** The most the op-amp can swing on a 9 V supply, volts. */
export const RAIL = 4.5;
const R4 = 1000, SI = DIODES.si;

/** At riff time `t` (seconds; it loops): which note, its pitch, and how long it has sounded. */
export function noteAt(t: number) {
  const u = ((t % LOOP_S) + LOOP_S) % LOOP_S, i = Math.min(RIFF.length - 1, Math.floor(u / STEP_S)), semi = RIFF[i]!;
  return { i, semi, hz: hzOf(semi), age: u - i * STEP_S };
}
/** How loud the note is, `age` seconds after its pluck (0 to 1). */
export const env = (age: number) => Math.exp(-age / DECAY);

/** The voltage across the two diodes for the op-amp putting out `vo`: (vo − v) / R4 = 2·Is·sinh(v / n·Vt), by halving. */
export function solveClip(vo: number): number {
  let lo = Math.min(0, vo), hi = Math.max(0, vo);
  for (let k = 0; k < 48; k++) {
    const v = (lo + hi) / 2, f = (vo - v) / R4 - (diodeCurrent(v, SI) - diodeCurrent(-v, SI));
    if (f > 0) lo = v; else hi = v;
  }
  return (lo + hi) / 2;
}
/** solveClip from −RAIL to RAIL, worked out once: the views read it and the sound's WaveShaper is it. */
export const CLIP = Float32Array.from({ length: 2049 }, (_, i) => solveClip(-RAIL + (2 * RAIL * i) / 2048));
export const V_MAX = CLIP[2048]!;
/** The voltage across the diodes for `vo`, from the table (the op-amp can't swing past ±RAIL). */
export function clipped(vo: number): number {
  const x = ((Math.max(-RAIL, Math.min(RAIL, vo)) + RAIL) / (2 * RAIL)) * 2048, i = Math.min(2047, Math.floor(x));
  return CLIP[i]! + (CLIP[i + 1]! - CLIP[i]!) * (x - i);
}

/** Everything a view needs at time `t` with gain `drive`: the note, the op-amp's push now, the diodes' voltage, the current. */
export function moment(t: number, drive: number, phase: number) {
  const n = noteAt(t), level = env(n.age), vo = Math.max(-RAIL, Math.min(RAIL, drive * PICKUP * level * guitarAt(phase))), v = clipped(vo);
  return { ...n, name: nameOf(n.semi), level, vo, v, amps: (vo - v) / R4 };
}

/** The first `n` harmonics of the note now (its loudness and Drive), each in volts, from one swing of the clipped wave. */
export function harmonics(level: number, drive: number, n = 16): number[] {
  const N = 256, wave = Array.from({ length: N }, (_, k) => clipped(drive * PICKUP * level * guitarAt((2 * Math.PI * k) / N)));
  return Array.from({ length: n }, (_, h) => {
    let re = 0, im = 0;
    for (let k = 0; k < N; k++) { const a = (2 * Math.PI * (h + 1) * k) / N; re += wave[k]! * Math.cos(a); im -= wave[k]! * Math.sin(a); }
    return (2 * Math.hypot(re, im)) / N;
  });
}

const CSS = `
.rf-switches { display: flex; flex-wrap: wrap; gap: 6px; }
.rf-switches button { display: inline-flex; align-items: center; gap: 6px; min-height: 40px; padding: 6px 14px; border-radius: 999px; border: 0;
  font: inherit; font-weight: 700; cursor: pointer; color: var(--qs-soft); background: var(--qs-bg); box-shadow: inset 0 0 0 1px var(--qs-line); }
.rf-switches button[aria-pressed=true] { color: var(--qs-text); background: color-mix(in srgb, var(--qs-main) 26%, var(--qs-bg)); box-shadow: inset 0 0 0 2px var(--qs-main); }
.rf-switches i { width: 10px; height: 10px; border-radius: 50%; box-shadow: inset 0 0 0 2px currentColor; }
.rf-switches button[aria-pressed=true] i { background: var(--qs-main); box-shadow: none; }
@media (pointer: coarse) { .rf-switches button { min-height: 44px; } }
.rf-grid { display: grid; grid-template-columns: minmax(0, 1fr); gap: 8px; }
@media (min-width: 720px) { .rf-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } .rf-grid.rf-one { grid-template-columns: minmax(0, 1fr); } }
.rf-pane { position: relative; min-width: 0; }
.rf-pane[hidden] { display: none; }
.rf-pane canvas { display: block; width: 100%; border-radius: 10px; background: var(--qs-bg, #111315); }
.rf-pane > b { position: absolute; left: 10px; top: 8px; font-size: 12px; letter-spacing: .08em; text-transform: uppercase; color: var(--qs-soft); pointer-events: none; z-index: 1; }
.rf-off { margin: 0; padding: 24px; text-align: center; color: var(--qs-soft); }
`;

interface Pane { el: HTMLElement; canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D; w: number; h: number }

/** A 2D view's box: a name over a canvas `aspect(width)` tall that keeps its size and pixel ratio. */
function pane(f: Frame, grid: HTMLElement, name: string, label: string, aspect: (w: number) => number): Pane {
  const el = document.createElement("div"), b = document.createElement("b"), canvas = document.createElement("canvas");
  el.className = "rf-pane";
  b.textContent = name;
  canvas.setAttribute("role", "img");
  canvas.setAttribute("aria-label", label);
  el.append(b, canvas);
  grid.append(el);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("no 2D canvas");
  const p: Pane = { el, canvas, ctx, w: 0, h: 0 };
  const size = () => {
    const w = Math.max(200, Math.round(el.clientWidth || 300)), h = Math.round(aspect(w)), r = Math.min(devicePixelRatio || 1, 2);
    if (w === p.w && h === p.h) return;
    p.w = w; p.h = h;
    canvas.width = Math.round(w * r); canvas.height = Math.round(h * r);
    canvas.style.height = `${h}px`;
    ctx.setTransform(r, 0, 0, r, 0, 0);
  };
  const ro = new ResizeObserver(size);
  ro.observe(el);
  f.onDispose(() => ro.disconnect());
  size();
  return p;
}

const flat = (w: number) => Math.round(Math.min(280, Math.max(190, w * 0.52)));

function drawWave(p: Pane, pal: Palette, t: number, drive: number) {
  const { ctx: g, w, h } = p, n = noteAt(t), period = 1 / n.hz, top = 28, bot = h - 12, mid = (top + bot) / 2, range = 1.2;
  const y = (v: number) => mid - (v / range) * ((bot - top) / 2);
  g.clearRect(0, 0, w, h);
  g.strokeStyle = pal.line; g.lineWidth = 1;
  g.beginPath(); g.moveTo(0, mid); g.lineTo(w, mid); g.stroke();
  // the diodes' knee, about 0.6 V each way
  g.setLineDash([3, 5]); g.strokeStyle = pal.soft;
  for (const k of [0.6, -0.6]) { g.beginPath(); g.moveTo(0, y(k)); g.lineTo(w, y(k)); g.stroke(); }
  // triggered: three swings of the note from the start of the swing it is in now, as a scope locks to a note
  const start = n.age - (n.age % period), span = 3 * period, steps = Math.max(120, Math.round(w / 2));
  const line = (pick: (vo: number) => number, color: string, width: number, dash: number[]) => {
    g.setLineDash(dash); g.strokeStyle = color; g.lineWidth = width; g.beginPath();
    for (let k = 0; k <= steps; k++) {
      const age = start + (k / steps) * span, vo = drive * PICKUP * env(age) * guitarAt(2 * Math.PI * n.hz * age);
      const yy = Math.max(top - 6, Math.min(bot + 6, y(pick(vo))));
      if (k) g.lineTo((k / steps) * w, yy); else g.moveTo(0, yy);
    }
    g.stroke();
  };
  line((vo) => Math.max(-RAIL, Math.min(RAIL, vo)), pal.soft, 1.5, [5, 4]);
  line(clipped, HOLE, 2.5, []);
  g.setLineDash([]);
  font(g, 12); g.fillStyle = pal.soft; g.textAlign = "right";
  g.fillText(`${(span * 1000).toFixed(0)} ms across · ±${range} V`, w - 10, 18);
}

function drawSpectrum(p: Pane, pal: Palette, t: number, drive: number) {
  const { ctx: g, w, h } = p, n = noteAt(t), hs = harmonics(env(n.age), drive), lo = Math.log2(60), hi = Math.log2(6000);
  const l = 10, r = w - 10, top = 30, bot = h - 26;
  const x = (hz: number) => l + ((Math.log2(hz) - lo) / (hi - lo)) * (r - l), y = (db: number) => bot - ((Math.max(-60, db) + 60) / 60) * (bot - top);
  g.clearRect(0, 0, w, h);
  font(g, 11); g.textAlign = "center";
  for (const hz of [100, 300, 1000, 3000]) {
    g.strokeStyle = pal.line; g.lineWidth = 1; g.beginPath(); g.moveTo(x(hz), top); g.lineTo(x(hz), bot); g.stroke();
    g.fillStyle = pal.soft; g.fillText(hz < 1000 ? `${hz} Hz` : `${hz / 1000} kHz`, x(hz), h - 8);
  }
  const bw = Math.max(3, Math.min(10, w / 70));
  hs.forEach((v, k) => {
    const hz = n.hz * (k + 1);
    if (hz > 6000) return;
    const yy = y(20 * Math.log10(v + 1e-9));
    g.fillStyle = k === 0 ? HOLE : k % 2 ? ELECTRON : SPARK;
    g.beginPath(); g.roundRect(x(hz) - bw / 2, yy, bw, bot - yy, 2); g.fill();
  });
  g.textAlign = "right"; g.fillStyle = pal.text; font(g, 13, 700);
  g.fillText(`${nameOf(n.semi)} · ${n.hz.toFixed(0)} Hz`, w - 10, 18);
}

function drawCircuit(p: Pane, pal: Palette, m: ReturnType<typeof moment>, crawl: number) {
  const { ctx: g, w, h } = p, cy = Math.round(h * 0.38), gy = h - 22, ox = Math.max(30, w * 0.1), nx = w * 0.62, d1 = nx - 26, d2 = nx + 26;
  const mA = m.amps * 1000, glow = Math.min(1, Math.abs(mA) / 3);
  g.clearRect(0, 0, w, h);
  g.lineWidth = 2.5; g.strokeStyle = pal.soft; g.lineJoin = "round";
  // the op-amp, then R4, then the node, then the two diodes to ground
  g.beginPath(); g.moveTo(ox, cy - 22); g.lineTo(ox + 40, cy); g.lineTo(ox, cy + 22); g.closePath(); g.stroke();
  const r0 = ox + 40 + (nx - ox - 40) * 0.3, r1 = r0 + Math.min(70, (nx - ox) * 0.3);
  g.beginPath(); g.moveTo(ox + 40, cy); g.lineTo(r0, cy);
  for (let k = 0; k < 6; k++) g.lineTo(r0 + ((k + 0.5) / 6) * (r1 - r0), cy + (k % 2 ? 7 : -7));
  g.lineTo(r1, cy); g.lineTo(nx, cy); g.moveTo(d1, cy); g.lineTo(d2, cy);
  g.moveTo(d1, cy); g.lineTo(d1, gy); g.moveTo(d2, cy); g.lineTo(d2, gy); g.moveTo(d1 - 16, gy); g.lineTo(d2 + 16, gy);
  g.stroke();
  // D1 points down (carries current going in), D2 up (coming back): each lights with what it carries
  const diode = (x: number, down: boolean, on: number) => {
    const yc = (cy + gy) / 2, s = down ? 1 : -1;
    g.fillStyle = on > 0.02 ? `rgba(255, 214, 150, ${0.25 + 0.75 * on})` : pal.panel;
    g.beginPath(); g.moveTo(x - 11, yc - 9 * s); g.lineTo(x + 11, yc - 9 * s); g.lineTo(x, yc + 9 * s); g.closePath(); g.fill();
    g.strokeStyle = pal.text; g.lineWidth = 2; g.stroke();
    g.beginPath(); g.moveTo(x - 11, yc + 9 * s); g.lineTo(x + 11, yc + 9 * s); g.stroke();
  };
  diode(d1, true, mA > 0 ? glow : 0);
  diode(d2, false, mA < 0 ? glow : 0);
  // the current as dots: as many as there is current, along R4 and down (or up) the diode carrying it
  const path: [number, number][] = mA >= 0 ? [[ox + 40, cy], [d1, cy], [d1, gy]] : [[d2, gy], [d2, cy], [ox + 40, cy]];
  const lens = path.slice(1).map((q, k) => Math.hypot(q[0] - path[k]![0], q[1] - path[k]![1])), total = lens.reduce((a, b) => a + b, 0);
  const dots = Math.round(4 + 14 * glow);
  g.fillStyle = SPARK;
  for (let k = 0; k < dots; k++) {
    let s = (((crawl + k / dots) % 1) + 1) % 1 * total, seg = 0;
    while (seg < lens.length - 1 && s > lens[seg]!) { s -= lens[seg]!; seg++; }
    const a = path[seg]!, b = path[seg + 1]!, u = s / lens[seg]!;
    g.globalAlpha = 0.35 + 0.65 * glow;
    g.beginPath(); g.arc(a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u, 3.5, 0, 2 * Math.PI); g.fill();
  }
  g.globalAlpha = 1;
  font(g, 12); g.fillStyle = pal.soft; g.textAlign = "center";
  g.fillText("op-amp", ox + 14, cy + 40); g.fillText("1 kΩ", (r0 + r1) / 2, cy - 14);
  g.textAlign = "left"; g.fillText(`2 × ${SI.part}`, d2 + 18, (cy + gy) / 2 + 4);
  g.textAlign = "right"; g.fillStyle = pal.text; font(g, 13, 700);
  g.fillText(`${mA >= 0 ? "+" : "−"}${Math.abs(mA).toFixed(2)} mA`, w - 10, 18);
}

interface Room { draw(o: { t: number; level: number; v: number; note: number; beat: number; room: boolean; players: boolean }): void }

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "One riff seen five ways at once: its wave, its pitches, the current in the circuit, a 3D room and the players");
  const pal = palette();
  const style = document.createElement("style");
  style.textContent = CSS;
  f.root.append(style);
  const asked = (el.dataset.views ?? "").split(",").filter((v): v is ViewId => VIEWS.some((w) => w.id === v));
  const on = new Set<ViewId>(asked.length ? asked : VIEWS.map((v) => v.id));
  let drive = dataNumber(el, "drive", 1, 60) ?? 20, t = still ? 0.04 : 0, crawl = 0, slow = 0, clock: (() => number) | null = null;

  const switches = document.createElement("div");
  switches.className = "rf-switches";
  switches.setAttribute("role", "group");
  switches.setAttribute("aria-label", "Views");
  const grid = document.createElement("div");
  grid.className = "rf-grid";
  const off = document.createElement("p");
  off.className = "rf-off";
  off.textContent = "Every view is off. Turn one on above.";
  f.pic.append(switches, grid, off);

  const wave = pane(f, grid, "Wave", "The voltage across the clipping diodes on a scope, with the push before the clip dashed", flat);
  const spec = pane(f, grid, "Pitches", "The note's harmonics as bars on a pitch line", flat);
  const circ = pane(f, grid, "Circuit", "The current through the resistor and the two clipping diodes", flat);
  const roomEl = document.createElement("div");
  roomEl.className = "rf-pane";
  const roomName = document.createElement("b");
  roomEl.append(roomName);
  grid.append(roomEl);
  const panes: Record<ViewId, HTMLElement> = { wave: wave.el, spectrum: spec.el, circuit: circ.el, room: roomEl, players: roomEl };

  let room: Room | null = null, loading = false;
  const want3d = () => {
    if (room || loading || !(on.has("room") || on.has("players"))) return;
    loading = true;
    void import("./riff-room.ts").then((m) => { if (!gone) room = m.riffRoom({ ...f, pic: roomEl }); draw(); });
  };
  let gone = false;
  f.onDispose(() => { gone = true; });

  const show = () => {
    for (const v of VIEWS) panes[v.id].hidden = !on.has(v.id) && !(v.id === "room" && on.has("players")) && !(v.id === "players" && on.has("room"));
    roomName.textContent = on.has("room") && on.has("players") ? "Room and players" : on.has("room") ? "Room" : "Players";
    off.hidden = on.size > 0;
    grid.classList.toggle("rf-one", Object.values(panes).filter((p, i, all) => !p.hidden && all.indexOf(p) === i).length === 1);
    el.dataset.views = [...on].join(",");
    for (const v of VIEWS) switches.querySelector(`[data-view="${v.id}"]`)?.setAttribute("aria-pressed", String(on.has(v.id)));
    want3d();
  };
  for (const v of VIEWS) {
    const b = document.createElement("button"), dot = document.createElement("i");
    b.type = "button"; b.dataset.view = v.id;
    b.append(dot, v.words);
    const flip = () => { if (on.has(v.id)) on.delete(v.id); else on.add(v.id); show(); draw(); };
    b.addEventListener("click", flip);
    f.onDispose(() => b.removeEventListener("click", flip));
    switches.append(b);
  }

  legendItem(f, HOLE, "line", "the voltage across the diodes: what you hear");
  legendItem(f, "#7d868c", "dash", "the op-amp's push before the clip");
  legendItem(f, SPARK, "dot", "current (Circuit: one swing slowed down)");

  const draw = () => {
    const m = moment(t, drive, slow);
    if (on.has("wave")) drawWave(wave, pal, t, drive);
    if (on.has("spectrum")) drawSpectrum(spec, pal, t, drive);
    if (on.has("circuit")) drawCircuit(circ, pal, m, crawl);
    room?.draw({ t, level: m.level, v: m.v / V_MAX, note: m.i, beat: t / (STEP_S * 2), room: on.has("room"), players: on.has("players") });
    const cut = Math.max(0, 1 - clipped(drive * PICKUP) / Math.min(RAIL, drive * PICKUP));
    setReadout(f, [["Note ", m.name], ["Drive ", `× ${drive}`], ["Cut off the top ", `${Math.round(cut * 100)}%`], ["Peak current ", `${((Math.min(RAIL, drive * PICKUP) - clipped(drive * PICKUP)) * 1000 / R4).toFixed(2)} mA`]]);
  };

  let shape: WaveShaperNode | null = null, trim: GainNode | null = null, level: GainNode | null = null;
  const levelFor = (d: number) => Math.min(1.6, 0.8 / Math.max(0.05, clipped(d * PICKUP) / V_MAX));
  slider(f, {
    label: "Drive", min: 1, max: 60, step: 1, value: drive, show: (v) => `× ${v}`,
    onInput: (v) => {
      drive = v;
      if (trim && level) { const c = trim.context; trim.gain.setTargetAtTime(drive / RAIL, c.currentTime, 0.02); level.gain.setTargetAtTime(levelFor(drive), c.currentTime, 0.05); }
      draw();
    },
  });

  // the riff, through the same curve: each note an oscillator with its own pluck, ahead of time by a little
  let raw = 0;
  for (let k = 0; k < 2000; k++) { const p = (k / 2000) * 2 * Math.PI; raw = Math.max(raw, Math.abs(Math.sin(p) + GUITAR[2] * Math.sin(2 * p) + GUITAR[3] * Math.sin(3 * p))); }
  toySound(f, "Play the riff", (ctx, out) => {
    const pw = toneWave(ctx, GUITAR), t0 = ctx.currentTime + 0.08 - (t % LOOP_S);
    trim = ctx.createGain(); trim.gain.value = drive / RAIL;
    shape = ctx.createWaveShaper(); shape.curve = Float32Array.from(CLIP, (v) => v / V_MAX); shape.oversample = "4x";
    level = ctx.createGain(); level.gain.value = levelFor(drive);
    const cab = ctx.createBiquadFilter(); cab.type = "lowpass"; cab.frequency.value = 4500;
    trim.connect(shape).connect(level).connect(cab).connect(out);
    let next = Math.ceil((ctx.currentTime + 0.08 - t0) / STEP_S);
    const notes = new Set<OscillatorNode>();
    const ahead = () => {
      while (t0 + next * STEP_S < ctx.currentTime + 0.25) {
        const at = t0 + next * STEP_S, o = ctx.createOscillator(), g = ctx.createGain();
        o.setPeriodicWave(pw); o.frequency.value = hzOf(RIFF[((next % RIFF.length) + RIFF.length) % RIFF.length]!);
        g.gain.setValueAtTime(PICKUP / raw, at);
        g.gain.setTargetAtTime(0, at, DECAY);
        g.gain.setTargetAtTime(0, at + STEP_S - 0.012, 0.004);
        o.connect(g).connect(trim!);
        o.start(at); o.stop(at + STEP_S + 0.02);
        notes.add(o); o.onended = () => { notes.delete(o); g.disconnect(); };
        next++;
      }
    };
    ahead();
    const timer = setInterval(ahead, 50);
    clock = () => ctx.currentTime - t0;
    return () => {
      clearInterval(timer);
      clock = null;
      for (const o of notes) { try { o.stop(); } catch { /* done */ } }
      trim?.disconnect(); shape?.disconnect(); level?.disconnect(); cab.disconnect();
      trim = shape = level = null;
    };
  });
  note(f, "Circuit and Room are slowed so you can follow one swing; Wave and Pitches are the note as it is.");

  show();
  draw();
  frameLoop(f, still, (dt) => {
    t = clock ? Math.max(0, clock()) : t + dt;
    const m = moment(t, drive, slow);
    slow = (slow + dt * 2 * Math.PI * 0.8) % (2 * Math.PI);
    crawl += dt * (0.15 + Math.min(1, Math.abs(m.amps) * 1000 / 3) * 0.6);
    draw();
  });
  return f.dispose;
};
