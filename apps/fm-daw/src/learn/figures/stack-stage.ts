// Figure `stack-stage` (the Tour's "Stack it", #7509): wire a stack on a stage, then stand in front of it. Pick a box
// from our gear list, one to four of them, series or parallel, on the tube head or one channel of the rack amp: the
// load and the watts are `stackLoad` (stack-wiring.ts, the gear package's own sums). Turn the master and pick where
// you stand: the level at your spot is the catalog's sensitivity (dB SPL at 1 W, 1 m) plus 10·log10 of each box's
// watts, plus 10·log10 of the box count (boxes adding as unrelated sources, a fair middle), minus 20·log10 of the
// distance (a point source in open air), held at each box's maxSpl. Sound reaches you distance / 343 m/s late; the
// mains draw is the amp's idle (the catalog's) plus the speakers' watts over a typical efficiency for its class, and
// what the speakers don't get is heat.
// The 3D stage is the gear package's own models (@rustybuns/models/gear) and you are the studio's own avatar. Play
// sounds the riff from `riff-five` through a soft clip, the box's own band (its lowCut and highCut) and the delay, at
// the level at your spot in real dB steps (held to what a laptop can play). Nothing plays before that tap.
// Presets: data-box, data-count, data-wiring, data-amp (as stack-wiring), data-master (1 to 10), data-stand (1 to 40 m).
import * as THREE from "three";
import { gear as gearInfo } from "@rustybuns/gear";
import { gear as gearModel, type GearId } from "@rustybuns/models/gear";
import { defaultAvatar } from "@rustybuns/util/avatar";
import { figure } from "../../studio/figure.ts";
import { choice, dataNumber, dataPick, figureFrame, frameLoop, legendItem, note, setReadout, slider } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";
import { DECAY, LOOP_S, RIFF, STEP_S, hzOf } from "./riff-five.ts";
import { AMPS, BOXES, stackLoad, type AmpId, type BoxId, type StackLoad, type Wiring } from "./stack-wiring.ts";
import { noWebgl, stage3d } from "./stage3d.ts";
import { GUITAR, glide, toneWave, toySound } from "./toy-kit.ts";

/** The speed of sound in room air, m/s. */
const SOUND = 343;
/** How much of the wall's power past idle reaches the speakers: about half for a class AB tube stage, about four
 *  fifths for a class D rack amp (typical figures, not a sheet's). */
const EFFICIENCY: Record<AmpId, number> = { "amp-head": 0.5, "qsc-pld4-5": 0.8 };
/** The level a laptop plays at full (TOY_LOUD), dB SPL at your spot: louder spots are held there. */
const TOP_DB = 125;

export interface Heard {
  /** What the channel puts into the stack at this master, and into each box, W. */
  watts: number;
  perBox: number;
  /** A box gets more than it is rated to take. */
  over: boolean;
  /** The level at your spot, dB SPL. */
  db: number;
  /** How late the sound reaches you, ms. */
  ms: number;
  /** How long a day you could stand there before it harms your hearing (85 dB for 8 h, half the time each 3 dB), minutes. */
  safeMin: number;
  /** The amp's draw from the wall and the part of it turned to heat, W. */
  wall: number;
  heat: number;
}

/** What you hear and what the amp does, for `s` (stackLoad) at `master` (1 to 10) from `stand` metres away. */
export function heard(s: StackLoad, boxId: BoxId, count: number, ampId: AmpId, master: number, stand: number): Heard {
  const box = gearInfo(boxId).speaker, draw = gearInfo(ampId).draw;
  if (!box || !draw) throw new Error(`${boxId} on ${ampId}: no speaker or draw in the catalog`);
  const k = (master / 10) ** 2, watts = s.watts * k, perBox = s.perBox * k, d = Math.max(1, stand);
  const each = watts > 0 ? Math.min(box.maxSpl, box.sensitivity + 10 * Math.log10(perBox)) : 0;
  const db = watts > 0 ? each + 10 * Math.log10(count) - 20 * Math.log10(d) : 0;
  // the catalog's idle draw, plus what the speakers get over the stage's efficiency (typical, not a sheet's)
  const wall = draw.idle + watts / EFFICIENCY[ampId];
  return { watts, perBox, over: perBox > box.ratedWatts, db, ms: (d / SOUND) * 1000, safeMin: 480 / 2 ** ((db - 85) / 3), wall, heat: Math.max(0, wall - watts) };
}

const fmt = (x: number, d: number) => String(Number(x.toFixed(d)));
const timeText = (min: number) => min >= 600 ? "all day" : min >= 60 ? `${fmt(min / 60, 1)} h` : min >= 1 ? `${Math.round(min)} min` : `${Math.max(1, Math.round(min * 60))} s`;
const STACK_W = 0.04;
/** Each box and amp's model: the same ids in both packages, checked here rather than cast. */
const MODEL: Record<BoxId | AmpId, GearId> = {
  "cab-4x12": "cab-4x12", "top-15-passive": "top-15-passive", "skeletal-mid-high": "skeletal-mid-high",
  "tapped-horn-18": "tapped-horn-18", "triple-21-sub": "triple-21-sub", "amp-head": "amp-head", "qsc-pld4-5": "qsc-pld4-5",
};

/** Where box `i` of `n` stands in a stack, metres: two wide, then a second row on top. */
function spot(i: number, n: number, size: { w: number; h: number }): [number, number] {
  const w = size.w + STACK_W, h = size.h, row = Math.floor(i / 2), inRow = Math.min(2, n - row * 2);
  return [(i % 2 - (inRow - 1) / 2) * w, row * h];
}

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "A stack of speaker boxes on a stage, an amp on it, and you standing in front: the level, delay and heat at your spot");
  let boxId: BoxId = dataPick(el, "box", BOXES.map((b) => b.id)) ?? "cab-4x12";
  let count = Math.round(dataNumber(el, "count", 1, 4) ?? 2), wiring: Wiring = dataPick(el, "wiring", ["series", "parallel"] as const) ?? "parallel";
  let ampId: AmpId = dataPick(el, "amp", AMPS.map((a) => a.id)) ?? "amp-head";
  let master = Math.round(dataNumber(el, "master", 1, 10) ?? 6), stand = Math.round(dataNumber(el, "stand", 1, 40) ?? 3);

  const s = stage3d(f, "A stage with a speaker stack and its amp, and you standing in front of it", 6, (w) => Math.round(Math.min(340, Math.max(220, w * 0.55))));
  const stack = new THREE.Group(), rings: { m: THREE.Mesh; born: number }[] = [];
  const you = figure(defaultAvatar("You"), "You", true);
  const face = new THREE.Vector3();
  f.onDispose(() => you.dispose());
  if (s) {
    s.turn.yaw = 0.45; s.turn.pitch = 0.22;
    const deck = new THREE.Mesh(new THREE.BoxGeometry(7, 0.4, 3.2), new THREE.MeshStandardMaterial({ color: 0x2b2420, roughness: 0.85 }));
    deck.position.set(0, -0.2, -0.6);
    const hall = new THREE.Mesh(new THREE.BoxGeometry(14, 0.05, 46), new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.95 }));
    hall.position.set(0, -0.425, 22);
    // a warm stage light from out front and above, so black boxes read against the dark
    const spot = new THREE.SpotLight(0xffe2c0, 60, 20, 0.6, 0.5, 1.2);
    spot.position.set(0, 5, 4);
    spot.target.position.set(0, 0.6, -1.2);
    s.scene.add(deck, hall, stack, you.group, spot, spot.target);
    // a line on the floor every 5 m, to read how far back you are
    const mark = new THREE.MeshBasicMaterial({ color: 0x3a3f45 });
    for (let z = 5; z <= 40; z += 5) {
      const m = new THREE.Mesh(new THREE.BoxGeometry(6, 0.01, 0.04), mark);
      m.position.set(0, -0.39, z + 0.4);
      s.scene.add(m);
    }
    const ringGeo = new THREE.RingGeometry(0.97, 1, 72, 1, 0, Math.PI);
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ color: 0xffd696, transparent: true, opacity: 0, side: THREE.DoubleSide, depthWrite: false }));
      m.rotation.x = -Math.PI / 2;
      s.scene.add(m);
      rings.push({ m, born: -1 });
    }
  } else noWebgl(f, "This browser can't draw 3D: the stage holds the stack you wire, its amp, and you in front of it.");

  /** Rebuilds the stack's models: the boxes two wide, the tube head on top, the rack amp on the deck beside. */
  const build = () => {
    for (const c of [...stack.children]) stack.remove(c);
    const size = gearInfo(boxId).size, rows = Math.ceil(count / 2);
    for (let i = 0; i < count; i++) {
      const m = gearModel(MODEL[boxId]), [x, y] = spot(i, count, size);
      m.rotation.y = Math.PI;
      m.position.set(x, y, 0);
      stack.add(m);
    }
    const amp = gearModel(MODEL[ampId]), as = gearInfo(ampId).size;
    amp.rotation.y = Math.PI;
    if (ampId === "amp-head") amp.position.set(0, rows * size.h, 0);
    else amp.position.set(-(Math.min(2, count) * (size.w + STACK_W)) / 2 - as.w / 2 - 0.3, 0, 0);
    stack.add(amp);
    stack.position.set(0, 0, -1 - size.d / 2);
    for (const r of rings) r.m.position.set(0, 0.02, -1);
  };

  const place = () => {
    const z = -1 + stand;
    you.group.position.set(0.9, z < 1 ? 0 : -0.4, z);
    you.group.rotation.y = 0;
    face.set(0, 1.2, -1);
    if (s) { s.turn.distance = Math.min(46, stand * 1.1 + 4.5); s.render(); }
  };

  let now = 0, lastNote = -1, clock: (() => number) | null = null;
  const loud = () => {
    const l = stackLoad(boxId, count, wiring, ampId), h = heard(l, boxId, count, ampId, master, stand);
    return { l, h, silent: h.watts <= 0 };
  };
  const draw = () => {
    const { l, h, silent } = loud(), u = ((now % LOOP_S) + LOOP_S) % LOOP_S, i = Math.floor(u / STEP_S);
    if (s) {
      if (i !== lastNote && !silent) { lastNote = i; const r = rings.find((q) => q.born < 0 || now - q.born > 1.6) ?? rings[0]!; r.born = now; }
      for (const r of rings) {
        const k = r.born < 0 ? 1 : (now - r.born) / 1.6, mat = r.m.material;
        r.m.scale.setScalar(0.3 + (stand + 1) * Math.min(1, k));
        if (mat instanceof THREE.MeshBasicMaterial) mat.opacity = k < 1 ? 0.55 * (1 - k) * Math.min(1, Math.max(0.15, (h.db - 70) / 50)) : 0;
      }
      you.pose({ speed: 0, seated: false, play: null, note: false, t: now, beat: silent ? null : now / (STEP_S * 2), look: face });
      s.render();
    }
    const bad = silent ? (l.kind === "tube" ? (l.under ? "under the lowest tap: no sound, rewire it" : "no tap matches: rewire it") : "under the amp's floor: it would shut down")
      : !l.cabled ? "too many cables for its jacks" : h.over ? "a box over its rating" : "";
    setReadout(f, [
      ["Load ", `${fmt(l.ohms, 2)} Ω${l.tap ? ` on the ${l.tap} Ω tap` : ""}`],
      ["Into the stack ", `${fmt(h.watts, 1)} W`],
      ["Each box ", `${fmt(h.perBox, 1)} of ${l.rated} W`],
      ["Where you stand ", silent ? "silence" : `${Math.round(h.db)} dB`],
      ["Arrives ", `${fmt(h.ms, 1)} ms late`],
      ["Safe for ", silent ? "all day" : timeText(h.safeMin)],
      ["From the wall ", `${Math.round(h.wall)} W`],
      ["Heat ", `${Math.round(h.heat)} W`],
      ...(bad ? [["Look out: ", bad] as [string, string]] : []),
    ]);
    el.dataset.state = [boxId, count, wiring, ampId, master, stand].join(" ");
    sound.quiet(silent);
  };

  legendItem(f, "#ffd696", "line", "a ring of air leaving the stack (slowed: real sound crosses 30 m in a tenth of a second)");

  // the riff, through a soft clip, the box's band and the trip to your spot, at the level there
  let level: GainNode | null = null, delay: DelayNode | null = null, band: [BiquadFilterNode, BiquadFilterNode] | null = null;
  const gainAt = () => { const { h, silent } = loud(); return silent ? 0 : Math.min(1, 10 ** ((h.db - TOP_DB) / 20)); };
  const retune = () => {
    const ctx = sound.live();
    if (!ctx || !level || !delay || !band) return;
    const box = gearInfo(boxId).speaker;
    glide(ctx, level.gain, gainAt());
    glide(ctx, delay.delayTime, Math.max(1, stand) / SOUND);
    glide(ctx, band[0].frequency, box?.lowCut ?? 60);
    glide(ctx, band[1].frequency, Math.min(6000, box?.highCut ?? 6000));
  };
  const sound = toySound(f, "Play the riff", (ctx, out) => {
    const pw = toneWave(ctx, GUITAR), t0 = ctx.currentTime + 0.08 - (now % LOOP_S), box = gearInfo(boxId).speaker;
    const drive = ctx.createGain(); drive.gain.value = 3;
    const clip = ctx.createWaveShaper(); clip.curve = Float32Array.from({ length: 1025 }, (_, j) => Math.tanh(((j / 512) - 1) * 3) / Math.tanh(3)); clip.oversample = "4x";
    const lo = ctx.createBiquadFilter(); lo.type = "highpass"; lo.frequency.value = box?.lowCut ?? 60;
    const hi = ctx.createBiquadFilter(); hi.type = "lowpass"; hi.frequency.value = Math.min(6000, box?.highCut ?? 6000);
    delay = ctx.createDelay(0.2); delay.delayTime.value = Math.max(1, stand) / SOUND;
    level = ctx.createGain(); level.gain.value = gainAt();
    band = [lo, hi];
    drive.connect(clip).connect(lo).connect(hi).connect(delay).connect(level).connect(out);
    let next = Math.ceil((ctx.currentTime + 0.08 - t0) / STEP_S);
    const notes = new Set<OscillatorNode>();
    const ahead = () => {
      while (t0 + next * STEP_S < ctx.currentTime + 0.25) {
        const at = t0 + next * STEP_S, o = ctx.createOscillator(), g = ctx.createGain();
        o.setPeriodicWave(pw); o.frequency.value = hzOf(RIFF[((next % RIFF.length) + RIFF.length) % RIFF.length]!);
        g.gain.setValueAtTime(0.5, at);
        g.gain.setTargetAtTime(0, at, DECAY);
        g.gain.setTargetAtTime(0, at + STEP_S - 0.012, 0.004);
        o.connect(g).connect(drive);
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
      for (const n of [drive, clip, lo, hi, delay, level]) n?.disconnect();
      level = delay = band = null;
    };
  });

  const changed = (rebuild: boolean) => { if (rebuild) build(); retune(); draw(); };
  choice(f, "Box", BOXES, boxId, (id) => { boxId = id; changed(true); });
  choice(f, "How many", (["1", "2", "3", "4"] as const).map((n) => ({ id: n, words: n })), String(count) as "1" | "2" | "3" | "4", (n) => { count = Number(n); changed(true); });
  choice(f, "Wired", [{ id: "series", words: "Series" }, { id: "parallel", words: "Parallel" }] as const, wiring, (w) => { wiring = w; changed(false); });
  choice(f, "Amp", AMPS, ampId, (id) => { ampId = id; changed(true); });
  slider(f, { label: "Master", min: 1, max: 10, step: 1, value: master, show: (v) => `${v}`, onInput: (v) => { master = v; changed(false); } });
  slider(f, { label: "Where you stand", min: 1, max: 40, step: 1, value: stand, show: (v) => `${v} m`, onInput: (v) => { stand = v; place(); changed(false); } });
  note(f, "Your speakers can't reach a stage's level: each dB step here is a real one, held to what a laptop plays.");

  build();
  place();
  draw();
  frameLoop(f, still, (dt) => { now = clock ? Math.max(0, clock()) : now + dt; draw(); });
  return f.dispose;
};
