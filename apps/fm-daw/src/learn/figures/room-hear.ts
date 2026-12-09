// Figure `room-hear` (the Tour's "Bedroom to the big stage", #7509): one song in four of the studio's own rooms. The song
// is `bot-jam`'s band, the desk's drum machine and the demo beat's bass line, rendered by the desk's engine in its
// worker (bot-band.ts). Each room is a real studio room (src/studio/rooms): the desk concert's carpeted little room for
// a bedroom, the live room, the sound stage and the open-air Desert Gathering for a festival field. How each rings is
// the studio's own sound model (studio/sound.ts `acoustics` and `impulse`, the same impulse response the jam room
// plays through), heard from where you stand: the direct sound falls 6 dB each time the distance doubles while the
// room's sound stays level everywhere (the room constant, Hopkins-Stryker), so near the band you hear the band and far
// away you hear the room. The speakers are our gear list's (@rustybuns/gear): their sensitivity sets the level, their
// low and high cut the band you hear. People soak up sound (the gear package's PERSON_SABINS), so a full room rings
// shorter, and a crowd talks: shaped noise at about 60 dB a person at a metre, adding up as unrelated sources.
// Level steps are played at half size (each real 2 dB as 1 dB), so the bedroom is still audible on a laptop.
// Nothing sounds before Play.
// Presets: data-room (bedroom, live, stage, field; default bedroom), data-stand (metres from the band, held to the
// room), data-crowd (people in the room, held to what it fits), data-rooms="bedroom,stage" (which rooms the picker
// offers; default all four).
import { PERSON_SABINS, gear } from "@rustybuns/gear";
import { check } from "@rustybuns/util/guard";
import { DESERT_GATHERING } from "../../studio/rooms/desert-gathering.ts";
import { DESK_CONCERT } from "../../studio/rooms/desk-concert.ts";
import { LIVE_ROOM } from "../../studio/rooms/live.ts";
import { SOUND_STAGE } from "../../studio/rooms/sound-stage.ts";
import type { StudioDef } from "../../studio/room.ts";
import { MATERIALS, PLAIN, acoustics, impulse, wallMaterial, type Material } from "../../studio/sound.ts";
import { BotReply, type BotAsk } from "./bot-band.ts";
import { ELECTRON, HOLE, LAMP, choice, dataNumber, dataPick, figureCanvas, figureFrame, font, frameLoop, legendItem, note, palette, setReadout, slider, type Canvas } from "./figure-ui.ts";
import type { MountFigure } from "./index.ts";
import { glide, toySound } from "./toy-kit.ts";

export const ROOM_IDS = ["bedroom", "live", "stage", "field"] as const;
export type RoomId = (typeof ROOM_IDS)[number];

interface Place {
  id: RoomId;
  words: string;
  def: StudioDef;
  /** The spot the band plays from (the impulse response's source), and the speakers: where each box stands. */
  spot: string;
  boxes: readonly (readonly [number, number])[];
  /** The gear list's boxes: the one that sets the level and the top, and the bass bin under it, if any. */
  top: string;
  sub?: string;
  /** What each box gets, W. */
  watts: number;
  /** The way you walk away from the band, and how near and far you can stand, m. */
  from: readonly [number, number];
  away: readonly [number, number];
  near: number;
  far: number;
  stand: number;
  /** Where the crowd fits (x0, z0, x1, z1), how many it holds and how many come by default. */
  floor: readonly [number, number, number, number];
  most: number;
  crowd: number;
}

export const PLACES: readonly Place[] = [
  { id: "bedroom", words: "Bedroom", def: DESK_CONCERT, spot: "drums", boxes: [[-1.3, -0.4], [1.3, -0.4]], top: "fill-8-powered", watts: 0.25,
    from: [0, 0.6], away: [0, 1], near: 0.8, far: 3.4, stand: 1.8, floor: [-2.6, 1.6, 2.6, 3.9], most: 4, crowd: 1 },
  { id: "live", words: "Live room", def: LIVE_ROOM, spot: "drums", boxes: [[-1.8, 1.6], [2.4, 2.0]], top: "top-12-powered", watts: 3,
    from: [0.4, 1.4], away: [-0.97, -0.25], near: 1, far: 4.5, stand: 3, floor: [-4.3, -1.2, -1.6, 2.0], most: 12, crowd: 0 },
  { id: "stage", words: "Sound stage", def: SOUND_STAGE, spot: "drums", boxes: [[-1.2, -3.2], [6.6, -3.2]], top: "top-15-passive", watts: 50,
    from: [2.7, -4.6], away: [-0.25, 0.97], near: 2, far: 11, stand: 9, floor: [-5.5, 2.55, 5.5, 6.75], most: 90, crowd: 90 },
  { id: "field", words: "Festival", def: DESERT_GATHERING, spot: "dj", boxes: [[-7.7, -10], [7.7, -10]], top: "stack-mid-high", sub: "horn-sub-21", watts: 150,
    from: [0, -8.4], away: [0, 1], near: 3, far: 24, stand: 16, floor: [-12, -4, 12, 16], most: 1500, crowd: 800 },
];
const place = (id: RoomId) => PLACES.find((p) => p.id === id) ?? PLACES[0]!;

/** The speed of sound, m/s. A speaker box radiates into half the space in front of it (directivity 2). */
const SOUND = 343, Q = 2;
/** A person's absorption at 500 Hz and 1 kHz, m² (the crowd model's). */
const PERSON = (PERSON_SABINS[500]! + PERSON_SABINS[1000]!) / 2;
/** A person talking over the music at a metre, dB SPL. */
const VOICE = 60;
/** The level played at full, dB SPL; each 2 dB under it plays 1 dB quieter. */
const TOP_DB = 112;

export interface Heard {
  /** The level at your spot (direct and room together), the share of it that is the room's, dB SPL and 0 to 1. */
  db: number;
  room: number;
  /** How long it rings at 500 Hz to 1 kHz, empty and with this crowd in it, s. */
  rt: number;
  rtFull: number;
  /** When the sound reaches you, ms. */
  ms: number;
  /** The crowd's own noise at your spot, dB SPL (minus infinity with no one there). */
  crowdDb: number;
}

/** The room constant's sums at mid bands: how much the room soaks up (m² sabins) and its surface. */
function soak(def: StudioDef, spotAt: readonly [number, number]) {
  const ac = acoustics(def, { at: [spotAt[0], spotAt[1]] });
  let a = 0, s = 0;
  for (const [m, m2] of Object.entries(ac.space.surfaces) as [Material, number][]) {
    a += m2 * (MATERIALS[m].a[2] + MATERIALS[m].a[3]) / 2;
    s += m2;
  }
  return { ac, a, s };
}

/** What you hear in `p` standing `stand` metres from the band with `people` in the room. */
export function heard(p: Place, stand: number, people: number): Heard {
  const spot = p.def.spots.find((s) => s.id === p.spot);
  const { ac, a, s } = soak(p.def, spot?.at ?? [0, 0]);
  const full = a + people * PERSON, alpha = Math.min(0.99, full / s);
  // the room constant: open sky soaks up nearly everything, so outdoors it is huge and the room's share near nothing
  const R = (s * alpha) / (1 - alpha);
  const sens = gear(p.top).speaker?.sensitivity ?? 95, n = p.boxes.length;
  // the power each box puts out, from its sensitivity at 1 W and 1 m in its own half-space
  const lw = sens + 10 * Math.log10(p.watts) - 10 * Math.log10(Q / (4 * Math.PI));
  // the direct sound from each box at its own distance; the room's sound is level everywhere. Out of doors only the
  // ground throws sound back, so only its share of the surface sends any of it back to you
  const [ux, uz] = [p.from[0] + p.away[0] * stand, p.from[1] + p.away[1] * stand];
  const direct = p.boxes.reduce((t, [bx, bz]) => t + Q / (4 * Math.PI * Math.max(0.25, (ux - bx) ** 2 + (uz - bz) ** 2)), 0);
  const ground = p.def.outdoor ? (ac.space.surfaces[(p.def.materials ?? PLAIN).floor] ?? 0) / s : 1;
  const reverb = (n * 4 * ground) / R;
  const db = lw + 10 * Math.log10(direct + reverb);
  const crowdDb = people > 0 ? VOICE + 10 * Math.log10(people) + 10 * Math.log10(1 / Math.max(1, stand * 0.5) + 4 / R) : -Infinity;
  return { db, room: reverb / (direct + reverb), rt: ac.mid, rtFull: ac.mid * a / full, ms: (stand / SOUND) * 1000, crowdDb };
}

/** The room's tail at `rate`, unit energy per side, without the direct sound, rung down to `rtFull` from `rt`. */
function tailOf(p: Place, rate: number, rt: number, rtFull: number): { l: Float32Array<ArrayBuffer>; r: Float32Array<ArrayBuffer> } {
  const ir = impulse(p.def, p.spot, rate);
  const k = -6.9078 * (1 / rtFull - 1 / rt) / rate;
  const shape = (x: Float32Array<ArrayBuffer>) => {
    const y = new Float32Array(x);
    y[0] = 0;
    let e = 0;
    for (let i = 1; i < y.length; i++) { y[i]! *= Math.exp(k * i); e += y[i]! * y[i]!; }
    const g = 1 / Math.sqrt(e || 1);
    for (let i = 0; i < y.length; i++) y[i]! *= g;
    return y;
  };
  return { l: shape(ir.l), r: shape(ir.r) };
}

/** How it rings, for the picture: the energy in 4 ms steps over 1.2 s, in dB under the direct sound at your spot. */
const ENV_RATE = 8000, ENV_STEP = 32, ENV_S = 1.2;
function envelope(tail: Float32Array, h: Heard): number[] {
  const steps = Math.round((ENV_S * ENV_RATE) / ENV_STEP), out: number[] = [];
  const dry = 1 - h.room, wet = h.room;
  for (let k = 0; k < steps; k++) {
    let e = k === 0 ? dry : 0;
    for (let i = k * ENV_STEP; i < (k + 1) * ENV_STEP && i < tail.length; i++) e += wet * tail[i]! * tail[i]!;
    out.push(10 * Math.log10(Math.max(1e-9, e)));
  }
  const top = Math.max(...out);
  return out.map((d) => d - top);
}

export const mount: MountFigure = (el, { still }) => {
  const f = figureFrame(el, "One song in four rooms: the room seen from above with the band, the speakers, the crowd and you, and how long it rings where you stand");
  const pal = palette();
  const offered = (el.dataset.rooms ?? ROOM_IDS.join(",")).split(",").flatMap((s) => PLACES.filter((p) => p.id === s.trim()));
  const options = offered.length ? offered : [...PLACES];
  let p = place(dataPick(el, "room", options.map((o) => o.id)) ?? options[0]!.id);
  const firstStand = dataNumber(el, "stand", 0.5, 40), firstCrowd = dataNumber(el, "crowd", 0, 5000);
  let stand = Math.min(p.far, Math.max(p.near, firstStand ?? p.stand));
  let people = Math.min(p.most, Math.round(firstCrowd ?? p.crowd));
  legendItem(f, HOLE, "box", "a speaker");
  legendItem(f, ELECTRON, "dot", "you");
  legendItem(f, LAMP, "dot", "the band");
  legendItem(f, pal.soft, "dot", "the crowd");
  legendItem(f, LAMP, "ring", "the sound, slowed down");

  let h = heard(p, stand, people);
  const tails = new Map<string, { l: Float32Array<ArrayBuffer>; r: Float32Array<ArrayBuffer> }>();
  const tail = (rate: number) => {
    const key = `${p.id}:${rate}:${people}`;
    let t = tails.get(key);
    if (!t) { t = tailOf(p, rate, h.rt, h.rtFull); tails.set(key, t); }
    return t;
  };
  let env = envelope(tail(ENV_RATE).l, h);
  const youAt = (): [number, number] => [p.from[0] + p.away[0] * stand, p.from[1] + p.away[1] * stand];
  const seeded = (n: number) => {
    let s = 0x2f6b ^ n;
    return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909)) >>> 0) / 4294967296;
  };
  let wave = 0, flash = 0;

  const plan = (c: Canvas, x0: number, y0: number, x1: number, y1: number) => {
    const { ctx } = c, { w, d } = p.def.size, out = !!p.def.outdoor;
    font(ctx, 12, 700); ctx.fillStyle = pal.text; ctx.textAlign = "left"; ctx.textBaseline = "top";
    const named = p.def.name.toLowerCase().includes(p.words.toLowerCase()) ? p.def.name : `${p.words}: ${p.def.name.replace(/^The /, "the ")}`;
    ctx.fillText(`${named}, from above`, x0, y0);
    const top = y0 + 20, sc = Math.min((x1 - x0) / w, (y1 - top) / d), ox = (x0 + x1) / 2, oy = (top + y1) / 2;
    const X = (x: number) => ox + x * sc, Y = (z: number) => oy + z * sc;
    // the floor and the outside walls, each in its material's colour; out of doors, only a dashed edge of open sky
    const mats = p.def.materials ?? PLAIN;
    ctx.fillStyle = MATERIALS[mats.floor].color; ctx.globalAlpha = 0.28; ctx.fillRect(X(-w / 2), Y(-d / 2), w * sc, d * sc); ctx.globalAlpha = 1;
    const side = (m: Material, ax: number, az: number, bx: number, bz: number) => {
      ctx.strokeStyle = MATERIALS[m].color; ctx.lineWidth = out ? 1 : 4; ctx.setLineDash(out ? [4, 5] : []);
      ctx.beginPath(); ctx.moveTo(X(ax), Y(az)); ctx.lineTo(X(bx), Y(bz)); ctx.stroke();
    };
    side(mats.walls.back, -w / 2, -d / 2, w / 2, -d / 2); side(mats.walls.front, -w / 2, d / 2, w / 2, d / 2);
    side(mats.walls.left, -w / 2, -d / 2, -w / 2, d / 2); side(mats.walls.right, w / 2, -d / 2, w / 2, d / 2);
    ctx.setLineDash([]);
    for (const wl of p.def.walls) {
      ctx.strokeStyle = MATERIALS[wallMaterial(wl)].color; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.moveTo(X(wl.from[0]), Y(wl.from[1])); ctx.lineTo(X(wl.to[0]), Y(wl.to[1])); ctx.stroke();
    }
    // the crowd
    const rand = seeded(people), [fx0, fz0, fx1, fz1] = p.floor, shown = Math.min(people, 400);
    ctx.fillStyle = pal.soft; ctx.globalAlpha = 0.75;
    for (let i = 0; i < shown; i++) {
      const x = fx0 + rand() * (fx1 - fx0), z = fz0 + rand() * (fz1 - fz0);
      ctx.beginPath(); ctx.arc(X(x), Y(z), Math.max(1.4, Math.min(3, sc * 0.18)), 0, Math.PI * 2); ctx.fill();
    }
    // the band's seats
    ctx.fillStyle = LAMP; ctx.globalAlpha = 1;
    for (const s of p.def.spots) if (s.kind !== "couch" && s.kind !== "desk") { ctx.beginPath(); ctx.arc(X(s.at[0]), Y(s.at[1]), 3, 0, Math.PI * 2); ctx.fill(); }
    ctx.globalAlpha = 1;
    // the sound going out from each box, slowed so it takes 1.4 s to cross the room
    const reach = wave * Math.hypot(w, d);
    ctx.save();
    ctx.beginPath(); ctx.rect(X(-w / 2), Y(-d / 2), w * sc, d * sc); ctx.clip();
    ctx.strokeStyle = LAMP; ctx.globalAlpha = Math.max(0, 1 - wave) * 0.9; ctx.lineWidth = 2;
    for (const [bx, bz] of p.boxes) { ctx.beginPath(); ctx.arc(X(bx), Y(bz), Math.max(1, reach * sc), 0, Math.PI * 2); ctx.stroke(); }
    ctx.restore();
    ctx.fillStyle = HOLE;
    for (const [bx, bz] of p.boxes) ctx.fillRect(X(bx) - 5, Y(bz) - 5, 10, 10);
    // you, and the line back to the band
    const [ux, uz] = youAt();
    ctx.strokeStyle = ELECTRON; ctx.lineWidth = 1.5; ctx.setLineDash([3, 4]);
    ctx.beginPath(); ctx.moveTo(X(p.from[0]), Y(p.from[1])); ctx.lineTo(X(ux), Y(uz)); ctx.stroke(); ctx.setLineDash([]);
    ctx.fillStyle = ELECTRON; ctx.beginPath(); ctx.arc(X(ux), Y(uz), 6 + flash * 4, 0, Math.PI * 2); ctx.fill();
    font(ctx, 12, 700); ctx.textAlign = "left"; ctx.textBaseline = "middle"; ctx.fillStyle = pal.text;
    ctx.fillText(`you, ${stand.toFixed(1)} m`, X(ux) + 10, Y(uz));
  };

  const rings = (c: Canvas, x0: number, y0: number, x1: number, y1: number) => {
    const { ctx } = c;
    font(ctx, 12, 700); ctx.fillStyle = pal.text; ctx.textAlign = "left"; ctx.textBaseline = "top";
    ctx.fillText("How it rings where you stand", x0, y0);
    const t = y0 + 22, b = y1 - 22, l = x0 + 34, r = x1 - 6, lo = -60;
    const px = (s: number) => l + (s / ENV_S) * (r - l), py = (dB: number) => t + (Math.min(0, Math.max(lo, dB)) / lo) * (b - t);
    font(ctx, 11); ctx.fillStyle = pal.soft; ctx.strokeStyle = pal.line; ctx.lineWidth = 1;
    for (const dB of [0, -20, -40, -60]) {
      ctx.beginPath(); ctx.moveTo(l, py(dB)); ctx.lineTo(r, py(dB)); ctx.stroke();
      ctx.textAlign = "right"; ctx.textBaseline = "middle"; ctx.fillText(`${dB}`, l - 4, py(dB));
    }
    for (const s of [0, 0.4, 0.8, 1.2]) { ctx.textAlign = s === 1.2 ? "right" : s === 0 ? "left" : "center"; ctx.textBaseline = "top"; ctx.fillText(`${s} s`, px(s), b + 4); }
    const bw = Math.max(1, (r - l) / env.length);
    env.forEach((dB, k) => {
      if (dB <= lo) return;
      ctx.fillStyle = k === 0 ? ELECTRON : HOLE;
      const x = px((k * ENV_STEP) / ENV_RATE);
      ctx.fillRect(x, py(dB), Math.max(bw - 0.5, k === 0 ? 3 : 1), b - py(dB));
    });
    // the ring time, at the 60 dB line
    const at = px(Math.min(ENV_S, h.rtFull));
    ctx.strokeStyle = pal.text; ctx.setLineDash([4, 3]);
    ctx.beginPath(); ctx.moveTo(at, t); ctx.lineTo(at, b); ctx.stroke(); ctx.setLineDash([]);
    font(ctx, 11, 700); ctx.fillStyle = pal.text; ctx.textAlign = at > (l + r) / 2 ? "right" : "left"; ctx.textBaseline = "top";
    ctx.fillText(`rings ${h.rtFull.toFixed(2)} s`, at + (at > (l + r) / 2 ? -4 : 4), t + 2);
  };

  const { redraw } = figureCanvas(f, "The room from above, and how long it rings where you stand", (w) => (w < 560 ? Math.round(w * 1.35) : Math.round(Math.max(270, w * 0.44))), (c) => {
    if (c.w < 560) { plan(c, 10, 8, c.w - 10, c.h * 0.62); rings(c, 10, c.h * 0.65, c.w - 10, c.h - 4); }
    else { plan(c, 12, 10, c.w * 0.56, c.h - 10); rings(c, c.w * 0.6, 10, c.w - 12, c.h - 10); }
  });

  // the sound: the band's loops, through the speakers' band, split into the direct sound and the room's
  let worker: Worker | null = null, asked = 0, band: BotReply | null = null;
  type Live = { ctx: AudioContext; mix: GainNode; dry: GainNode; wet: GainNode; conv: ConvolverNode; level: GainNode; low: BiquadFilterNode; high: BiquadFilterNode; crowd: GainNode; srcs: AudioScheduledSourceNode[] };
  let live: Live | null = null;
  const gainOf = (db: number) => Math.min(1, 10 ** ((db - TOP_DB) / 40));
  const cuts = () => ({ low: gear(p.sub ?? p.top).speaker?.lowCut ?? 60, high: Math.min(16000, gear(p.top).speaker?.highCut ?? 16000) });
  const roomBuffer = (ctx: AudioContext) => {
    const t = tail(ctx.sampleRate), b = ctx.createBuffer(2, t.l.length, ctx.sampleRate);
    b.copyToChannel(t.l, 0); b.copyToChannel(t.r, 1);
    return b;
  };
  /** Sets every level for the room, the spot and the crowd; a new room swaps in its own ring, crossfaded. */
  const tune = (swap: boolean) => {
    if (!live) return;
    const { ctx } = live, c = cuts();
    if (swap) {
      const conv = ctx.createConvolver(), wet = ctx.createGain();
      conv.normalize = false; conv.buffer = roomBuffer(ctx); wet.gain.value = 0;
      live.mix.connect(conv).connect(wet).connect(live.level);
      const old = live;
      glide(ctx, old.wet.gain, 0);
      setTimeout(() => { old.conv.disconnect(); old.wet.disconnect(); }, 200);
      live = { ...live, conv, wet };
    }
    glide(ctx, live.low.frequency, c.low); glide(ctx, live.high.frequency, c.high);
    glide(ctx, live.dry.gain, Math.sqrt(1 - h.room));
    glide(ctx, live.wet.gain, Math.sqrt(h.room));
    glide(ctx, live.level.gain, gainOf(h.db));
    glide(ctx, live.crowd.gain, people > 0 ? gainOf(h.crowdDb) * 0.5 : 0);
  };
  const startBand = () => {
    if (!live || !band) return;
    const { ctx } = live;
    for (const data of [band.robot, band.friend]) {
      const n = data.length >> 1, b = ctx.createBuffer(2, n, ctx.sampleRate);
      let max = 1e-6;
      for (const v of data) max = Math.max(max, Math.abs(v));
      const k = (data === band.robot ? 0.55 : 0.4) / max, l = b.getChannelData(0), r = b.getChannelData(1);
      for (let i = 0; i < n; i++) { l[i] = data[2 * i]! * k; r[i] = data[2 * i + 1]! * k; }
      const s = ctx.createBufferSource();
      s.buffer = b; s.loop = true; s.connect(live.low);
      s.start(ctx.currentTime + 0.03);
      live.srcs.push(s);
    }
    f.host.dataset.band = "on";
  };
  f.host.dataset.band = "off";
  toySound(f, "Play the song", (ctx, out) => {
    const mix = ctx.createGain(), dry = ctx.createGain(), wet = ctx.createGain(), conv = ctx.createConvolver(), level = ctx.createGain();
    const low = ctx.createBiquadFilter(), high = ctx.createBiquadFilter(), crowd = ctx.createGain(), c = cuts();
    low.type = "highpass"; low.frequency.value = c.low; high.type = "lowpass"; high.frequency.value = c.high;
    conv.normalize = false; conv.buffer = roomBuffer(ctx);
    low.connect(high).connect(mix);
    mix.connect(dry).connect(level);
    mix.connect(conv).connect(wet).connect(level);
    level.connect(out);
    // the crowd: noise in the band of voices, rising and falling a little, as people talk and shout
    const n = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), nd = n.getChannelData(0), rand = seeded(7);
    for (let i = 0; i < nd.length; i++) nd[i] = rand() * 2 - 1;
    const noise = ctx.createBufferSource(), voice = ctx.createBiquadFilter(), sway = ctx.createOscillator(), swayAmt = ctx.createGain(), swayed = ctx.createGain();
    noise.buffer = n; noise.loop = true; voice.type = "bandpass"; voice.frequency.value = 700; voice.Q.value = 0.9;
    sway.frequency.value = 0.7; swayAmt.gain.value = 0.3; swayed.gain.value = 0.7;
    sway.connect(swayAmt).connect(swayed.gain);
    noise.connect(voice).connect(swayed).connect(crowd).connect(out);
    crowd.gain.value = 0;
    noise.start(); sway.start();
    live = { ctx, mix, dry, wet, conv, level, low, high, crowd, srcs: [noise, sway] };
    tune(false);
    if (band) startBand();
    else {
      f.host.dataset.band = "baking";
      worker ??= new Worker(new URL("./bot-jam-worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent) => {
        const got = check(BotReply, e.data);
        if (!got || got.id !== asked) return;
        band = got;
        startBand();
      };
      worker.postMessage({ id: ++asked, groove: "floor", rate: ctx.sampleRate } satisfies BotAsk);
    }
    return () => {
      if (!live) return;
      for (const s of live.srcs) { try { s.stop(); } catch { /* not started */ } }
      live = null;
      f.host.dataset.band = "off";
    };
  });
  f.onDispose(() => worker?.terminate());

  const show = () => {
    const room = Math.round(h.room * 100);
    setReadout(f, [
      ["Room ", `${p.def.size.w} × ${p.def.size.d} m${p.def.outdoor ? ", open sky" : `, ${p.def.size.h} m high`}`],
      ["Speakers ", `${p.boxes.length} × ${gear(p.top).what}${p.sub ? ` over ${gear(p.sub).what}s` : ""}`],
      ["Rings for ", `${h.rtFull.toFixed(2)} s${people > 0 && h.rtFull < h.rt - 0.005 ? ` (${h.rt.toFixed(2)} s empty)` : ""}`],
      ["At you ", `${Math.round(h.db)} dB, ${room < 1 ? "nearly all straight from the speakers" : `${room} % of it the room`}`],
      ["Reaches you ", `${h.ms.toFixed(1)} ms after it leaves`],
      ["Crowd ", people ? `${people} ${people === 1 ? "person" : "people"}, ${Math.round(h.crowdDb)} dB of talk` : "nobody else"],
    ]);
    el.dataset.state = `${p.id} ${stand.toFixed(1)} ${people}`;
    el.dataset.room = p.id;
    el.dataset.db = h.db.toFixed(1);
    el.dataset.share = h.room.toFixed(3);
    el.dataset.rt = h.rtFull.toFixed(3);
  };
  const update = (swap: boolean) => {
    h = heard(p, stand, people);
    env = envelope(tail(ENV_RATE).l, h);
    show(); redraw(); tune(swap);
  };

  let standIn: HTMLInputElement | null = null, crowdIn: HTMLInputElement | null = null;
  const setRange = (input: HTMLInputElement | null, lo: number, hi: number, step: number, v: number) => {
    if (!input) return;
    Object.assign(input, { min: String(lo), max: String(hi), step: String(step) });
    input.value = String(v);
    input.dispatchEvent(new Event("input"));
  };
  if (options.length > 1) choice(f, "Room", options, p.id, (id) => {
    p = place(id);
    stand = p.stand; people = p.crowd;
    setRange(standIn, p.near, p.far, 0.1, stand);
    setRange(crowdIn, 0, p.most, p.most > 100 ? 10 : 1, people);
    update(true);
  });
  standIn = slider(f, { label: "Where you stand", min: p.near, max: p.far, step: 0.1, value: stand, show: (v) => `${v.toFixed(1)} m from the band`,
    onInput: (v) => { if (v === stand) return; stand = v; update(false); } });
  crowdIn = slider(f, { label: "Crowd", min: 0, max: p.most, step: p.most > 100 ? 10 : 1, value: people, show: (v) => `${v} ${v === 1 ? "person" : "people"}`,
    onInput: (v) => { if (v === people) return; people = v; update(false); } });
  note(f, "The rooms are the studio's own, and so is how they ring. Each step of 2 dB plays as 1 dB here, so the bedroom is still audible on a laptop. The ring on the floor plan is slowed right down: real sound crosses the bedroom in about a hundredth of a second.");

  frameLoop(f, still, (dt) => {
    const was = wave;
    wave = (wave + dt / 1.4) % 1;
    const reach = wave * Math.hypot(p.def.size.w, p.def.size.d), [ux, uz] = youAt();
    const d = Math.min(...p.boxes.map(([bx, bz]) => Math.hypot(ux - bx, uz - bz)));
    if (was * Math.hypot(p.def.size.w, p.def.size.d) < d && reach >= d) flash = 1;
    flash = Math.max(0, flash - dt * 3);
    redraw();
  });
  show();
  redraw();
  return f.dispose;
};
