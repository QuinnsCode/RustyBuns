// The Stage Builder's measurement rig (#7586), inside Test it: a measurement mic on its tripod you press or drag
// anywhere on the floor, pink noise from the desk through the build's own PA, and what a system tech reads off it: the
// RTA, the transfer function (the desk's send against the mic) and the subs against the tops, where you step the sub
// channel's delay until their phase traces meet and the sum at the crossover comes up. The maths is
// `@rustybuns/gear/measure` (Sound Guy Simulator's tune view draws the same plots); this reads the stacks where the
// build stands them, the amp channels the PA runs on (pa-room.ts `roomCrossover`) and the room (sound.ts `acoustics`,
// its critical distance). It measures when the mic, the delay or the noise changes, never per frame and never in the
// audio thread. stage-page.ts owns the Test it panel and the pointer, and calls these.
import { esc } from "@rustybuns/util";
import { gear, type Source } from "@rustybuns/gear";
import type { ChannelDsp } from "@rustybuns/gear/crossover";
import { pinkNoise } from "@rustybuns/gear/crossover-audio";
import { alignment, OPEN_AIR, rta, transfer, type Box, type Point, type Rig, type Room } from "@rustybuns/gear/measure";
import * as THREE from "three";
import { PaRoom, paSources, roomCrossover } from "./pa-room.ts";
import { floorAt, inStage, stagesOf, type StudioDef } from "./room.ts";
import { acoustics } from "./sound.ts";

/** What the measurement screen shows: the RTA, the whole transfer function, or the subs against the tops. */
export const VIEWS = [
  { id: "rta", words: "RTA" },
  { id: "transfer", words: "Transfer" },
  { id: "align", words: "Subs vs tops" },
] as const;
export type View = (typeof VIEWS)[number]["id"];

/** The mic's capsule on its tripod, metres over the floor it stands on: ear height. */
export const MIC_Y = 1.5;
/** One press of the sub delay, ms. */
export const STEP_MS = 0.25;
/** As far as the delay steps either way, ms (alignment looks 20 ms each side). */
const MAX_MS = 20;
/** Within this many dB of the best sum at the crossover, the subs and tops are lined up (load-in's tune.ts too). */
export const ALIGNED_DB = 0.2;
/** Pink noise from the desk, dB SPL from one box at 1 m. */
export const NOISE_DB = 100;
/** How narrow a PA box throws (its directivity factor, Q): what the critical distance counts. */
const BOX_Q = 10;

/** The room as the mic hears it: out of doors no reverberant field; indoors the critical distance from the room's
 *  volume and its mid reverb time (0.057 √(Q V / RT60)), and a hall's noise 60 dB under a box at 1 m. */
export function measureRoom(def: StudioDef): Room {
  if (def.outdoor) return OPEN_AIR;
  const a = acoustics(def);
  return { criticalM: 0.057 * Math.sqrt((BOX_Q * a.space.volume) / Math.max(0.1, a.mid)), noiseDb: -60 };
}

/**
 * The build's PA as the mic hears it: every box where its stack stands, on each amp channel that feeds it (a box with
 * two ways is on two channels). `subMs` is the sub channel's (channel 0) delay, ms; under 0 the subs can't go, so
 * the channels above take that much delay on top of their own instead. Null keeps the preset's.
 */
export function measureRig(def: StudioDef, subMs: number | null = null): { rig: Rig; preset: ChannelDsp[]; split: boolean } {
  const preset = roomCrossover(def).map((b) => b.dsp), bands = preset.length ? preset : [{ gainDb: 0, delayMs: 0, polarity: 1 as const }];
  const ids = roomCrossover(def).map((b) => gear(b.box).speaker);
  const on = (s: Source): number[] => {
    const own = ids.flatMap((sp, i) => (sp === s.speaker ? [i] : []));
    return own.length ? own : [s.speaker.highCut > 200 ? Math.min(1, bands.length - 1) : 0];
  };
  const boxes: Box[] = paSources(def).flatMap((s) => on(s).map((band) => ({ band, x: s.pos.x, y: s.pos.y, z: s.pos.z })));
  const set = subMs === null ? bands : bands.map((b, i) => ({ ...b, delayMs: i === 0 ? Math.max(0, subMs) : b.delayMs + Math.max(0, -subMs) }));
  return { rig: { bands: set, boxes }, preset, split: bands.length > 1 };
}

const W = 260, H = 120, COH_TOP = 2;
/** A log frequency axis from `lo` to `hi` Hz across the plot, its grid lines at `marks`. */
function axis(lo: number, hi: number, marks: readonly number[]) {
  const x = (hz: number) => (Math.log(hz / lo) / Math.log(hi / lo)) * W;
  const words = (f: number) => (f >= 1000 ? `${+(f / 1000).toFixed(1)}k` : `${Math.round(f)}`);
  const grid = marks.map((f) => `<line x1="${x(f).toFixed(1)}" x2="${x(f).toFixed(1)}" y1="0" y2="${H}" class="sm-grid"/><text x="${(x(f) + 2).toFixed(1)}" y="${H - 3}" class="sm-hz">${words(f)}</text>`).join("");
  return {
    x,
    /** A trace, lifted where `keep` says no, out of range, or where a phase wraps (a jump of over half the plot). */
    path(hz: readonly number[], v: readonly number[], y: (v: number) => number, keep: (i: number) => boolean = () => true) {
      let d = "", last: number | null = null;
      hz.forEach((f, i) => {
        if (f < lo || f > hi || !keep(i)) return void (last = null);
        const py = y(v[i]!);
        d += `${last !== null && Math.abs(py - last) < H / 2 ? "L" : "M"}${x(f).toFixed(1)} ${py.toFixed(1)}`;
        last = py;
      });
      return d;
    },
    svg: (body: string, label: string) => `<svg class="sm-plot" viewBox="0 0 ${W} ${H}" role="img" aria-label="${label}">${grid}${body}</svg>`,
  };
}
const FULL = axis(20, 20000, [100, 1000, 10000]);
const line = (d: string, cls: string) => `<path d="${d}" class="${cls}"/>`;

/** Lucide's icons, drawn from their paths. */
const icon = (d: string) => `<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const ICON = {
  minus: icon(`<path d="M5 12h14"/>`),
  plus: icon(`<path d="M5 12h14"/><path d="M12 5v14"/>`),
  // audio-waveform: the pink noise
  noise: icon(`<path d="M2 13a2 2 0 0 0 2-2V7a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0V4a2 2 0 0 1 4 0v13a2 2 0 0 0 4 0v-4a2 2 0 0 1 2-2"/>`),
  back: icon(`<path d="m15 18-6-6 6-6"/>`),
};
const button = (act: string, words: string, glyph = "", cls = "", extra = "") =>
  `<button type="button" class="sb-btn ${cls}" data-act="${act}" aria-label="${esc(words)}" title="${esc(words)}"${extra}>${glyph}<span>${esc(words)}</span></button>`;

/** A tripod with the mic on top, standing at the origin: drawn as the builder's outline, so it reads from up high. */
function tripod(scale: number): THREE.Group {
  const g = new THREE.Group(), m = new THREE.MeshBasicMaterial();
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, MIC_Y, 6), m);
  pole.position.y = MIC_Y / 2;
  g.add(pole);
  for (let k = 0; k < 3; k++) {
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.8, 5), m), a = (k * 2 * Math.PI) / 3;
    leg.position.set(Math.cos(a) * 0.2, 0.34, Math.sin(a) * 0.2);
    leg.rotation.set(Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5);
    g.add(leg);
  }
  const mic = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.05, 0.35, 8).rotateX(Math.PI / 2), m);
  mic.position.set(0, MIC_Y, 0.15);
  g.add(mic);
  g.scale.setScalar(scale);
  return g;
}

export type StageMeasure = ReturnType<typeof stageMeasure>;

/** The rig for the build `def` (the build doesn't change while it is up: any change ends Test it). */
export function stageMeasure(def: StudioDef) {
  const room = measureRoom(def), first = measureRig(def);
  /** Where the tripod stands (x, z), the sub channel's delay (ms; under 0 the tops take it), and what's up. The amp's
   *  sub channel comes out of the box at 0 ms: the delay the stacks want is what the measurement is for. */
  let at: [number, number] | null = null, held: [number, number] | null = null, subMs = 0, noise = false, view: View = first.split ? "align" : "rta";
  let sound: { ctx: AudioContext; pa: PaRoom; src: AudioBufferSourceNode } | null = null;
  let key = "", cached: ReturnType<typeof read> = null;

  const mic = (): Point | null => (at ? { x: at[0], y: floorAt(def, ...at) + MIC_Y, z: at[1] } : null);
  function read() {
    const m = mic();
    if (!m) return null;
    const { rig, split } = measureRig(def, subMs);
    return {
      rta: rta(rig, m, { room, levelDb: NOISE_DB }),
      all: transfer(rig, m, { room }),
      subs: split ? transfer(rig, m, { room, only: [0] }) : null,
      tops: split ? transfer(rig, m, { room, only: [1] }) : null,
      align: split ? alignment(rig, m) : null,
    };
  }
  /** Measured when the mic or the delay moves, from the cache otherwise. */
  const measured = () => {
    const k = JSON.stringify([at, subMs]);
    if (k !== key) { key = k; cached = read(); }
    return cached;
  };

  /** The PA as heard at the mic: the noise into the build's own PA, with the sub delay as set. */
  function hear() {
    if (!sound) return;
    if (first.split) sound.pa.setBands(measureRig(def, subMs).rig.bands);
    const m = mic(), [sx, sz] = def.stage?.at ?? [0, -def.size.d / 2];
    if (m) sound.pa.listen(m.x, m.z, Math.atan2(m.x - sx, m.z - sz));
  }
  function setNoise(on: boolean) {
    noise = on;
    if (!on) { sound?.src.stop(); void sound?.ctx.close(); sound = null; return; }
    if (sound || typeof AudioContext === "undefined") return;
    const ctx = new AudioContext(), pa = new PaRoom(ctx, def, ctx.destination), src = new AudioBufferSourceNode(ctx, { buffer: pinkNoise(ctx), loop: true }), gain = new GainNode(ctx, { gain: 0.25 });
    src.connect(gain).connect(pa.input);
    src.start();
    void ctx.resume();
    sound = { ctx, pa, src };
    hear();
  }

  /** The panel's insides. */
  function html(): string {
    const tabs = `<div class="sm-tabs" role="tablist">${VIEWS.map((v) => button("m-view", v.words, "", v.id === view ? "sb-on" : "", ` data-view="${v.id}" role="tab" aria-selected="${v.id === view}"${v.id === "align" && !first.split ? " disabled" : ""}`)).join("")}</div>`;
    const sub = subMs >= 0 ? `Subs +${subMs.toFixed(2)} ms` : `Tops +${(-subMs).toFixed(2)} ms`;
    const delay = first.split ? `<div class="sm-delay">${button("m-earlier", "Subs earlier", ICON.minus, "sb-icon")}<span><b>${sub}</b><small>sub channel delay</small></span>${button("m-later", "Subs later", ICON.plus, "sb-icon")}</div>` : "";
    const foot = `<div class="sm-foot">${button("m-noise", noise ? "Stop the noise" : "Pink noise", ICON.noise, noise ? "sb-on" : "")}${button("m-done", "Back", ICON.back)}</div>`;
    const head = `<b>Measure</b>${tabs}`;
    if (!at) return `${head}<span>Press the floor to set the mic down; drag to move it.</span>${foot}`;
    if (!noise) return `${head}<span class="sm-warn">Pink noise is off: run it from the desk.</span>${delay}${foot}`;
    const m = measured();
    if (!m) return `${head}${foot}`;
    let plot: string, says: string;
    if (view === "rta") {
      const bw = W / m.rta.hz.length;
      plot = FULL.svg(m.rta.hz.map((_, i) => { const h = Math.max(0, Math.min(H, ((m.rta.db[i]! - 40) / 70) * H)); return `<rect x="${(i * bw + 0.5).toFixed(1)}" y="${(H - h).toFixed(1)}" width="${(bw - 1).toFixed(1)}" height="${h.toFixed(1)}" class="sm-bar"/>`; }).join(""), "RTA, 1/3 octave");
      says = "What the mic hears, 25 Hz to 20 kHz, 1/3 octave";
    } else if (view === "transfer" || !m.align || !m.subs || !m.tops) {
      const top = Math.max(...m.all.magDb), mag = (v: number) => Math.min(H / 2, ((top + 3 - v) / 40) * (H / 2)), ph = (v: number) => H / 2 + ((180 - v) / 360) * (H / 2);
      // coherence on its own 0 to 1 scale over the top half, 1 just inside the edge: out of doors it is 1 nearly
      // everywhere, and a trace on y = 0 is cut in half by the plot's edge and lost
      const coh = (c: number) => COH_TOP + (1 - c) * (H / 2 - COH_TOP);
      plot = FULL.svg(line(FULL.path(m.all.hz, m.all.coherence, coh), "sm-coh") + line(FULL.path(m.all.hz, m.all.magDb, mag), "sm-mag") + line(FULL.path(m.all.hz, m.all.phaseDeg, ph), "sm-phase"), "Transfer function: level, coherence, phase");
      says = `<span class="sm-k sm-mag-k">level</span> <span class="sm-k sm-coh-k">coherence</span> <span class="sm-k sm-phase-k">phase</span>`;
    } else {
      // the subs and the tops on their own, phase, two octaves either side of where they cross and where each is within
      // 20 dB of the other: the traces should meet on the crossover line
      const subs = m.subs, tops = m.tops, both = (i: number) => Math.abs(subs.magDb[i]! - tops.magDb[i]!) < 20, ph = (v: number) => ((180 - v) / 360) * H;
      const hz = m.align.crossoverHz, near = axis(hz / 4, hz * 4, [hz / 2, hz, hz * 2]);
      const xo = `<line x1="${near.x(hz).toFixed(1)}" x2="${near.x(hz).toFixed(1)}" y1="0" y2="${H}" class="sm-xo"/>`;
      plot = near.svg(xo + line(near.path(subs.hz, subs.phaseDeg, ph, both), "sm-subs") + line(near.path(tops.hz, tops.phaseDeg, ph, both), "sm-tops"), "Phase of the subs and the tops at the crossover");
      says = `<span class="sm-k sm-subs-k">subs</span> <span class="sm-k sm-tops-k">tops</span> phase at ${m.align.crossoverHz} Hz: ${m.align.phaseGapDeg}° apart`;
    }
    const a = m.align, ok = !!a && a.bestDb - a.sumDb < ALIGNED_DB;
    const verdict = !a ? "" : ok ? `<span class="sm-pass">Subs and tops lined up</span>` : `<span class="sm-trip">${(a.bestDb - a.sumDb).toFixed(1)} dB thin at the crossover</span>`;
    return `${head}${plot}<small>${says}</small>${delay}${verdict}${foot}`;
  }

  /** A press on the panel; false when it isn't the rig's. */
  function act(what: string, el: HTMLElement): boolean {
    switch (what) {
      case "m-view": { const v = VIEWS.find((x) => x.id === el.dataset.view); if (v) view = v.id; return true; }
      case "m-earlier": case "m-later": {
        subMs = Math.round(Math.max(-MAX_MS, Math.min(MAX_MS, subMs + (what === "m-later" ? STEP_MS : -STEP_MS))) * 100) / 100;
        hear(); return true;
      }
      case "m-noise": setNoise(!noise); return true;
    }
    return false;
  }

  return {
    html, act,
    /** Where the tripod is drawn (x, z): carried, or where it stands; null before it is out. */
    at: () => held ?? at,
    /** The tripod to draw, for a floor this big. */
    tripod: () => tripod(Math.max(1, Math.max(def.size.w, def.size.d) / 20)),
    /** Carry the tripod over (x, z) while it is dragged: only drawn, measured once it is down. */
    carry(x: number, z: number) { held = [x, z]; },
    /** Set the mic down at (x, z), or why not (it stays where it was): on the floor, not on a stage, where it would
     *  hear the band and not the PA. */
    drop(x: number, z: number): string {
      held = null;
      if (Math.abs(x) > def.size.w / 2 || Math.abs(z) > def.size.d / 2) return "the mic goes on the floor";
      if (stagesOf(def).some((st) => inStage(st, x, z))) return "out front: on the stage the mic hears the band, not the PA";
      at = [x, z];
      hear();
      return "";
    },
    /** What the harness reads. */
    state() {
      const a = noise ? measured()?.align : null;
      return {
        mic: at ? { x: at[0], z: at[1] } : null, noise, view, subMs, criticalM: Number.isFinite(room.criticalM) ? +room.criticalM.toFixed(1) : null,
        ...(a ? { crossoverHz: a.crossoverHz, subsLateMs: a.misalignMs, phaseGapDeg: a.phaseGapDeg, sumDb: a.sumDb, bestDb: a.bestDb, suggest: a.suggest, aligned: a.bestDb - a.sumDb < ALIGNED_DB } : {}),
      };
    },
    stop() { setNoise(false); },
  };
}
