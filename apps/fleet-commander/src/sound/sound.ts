// The game's sound on the page: opens the speakers at the first tap or key, plays what the battle (battle.ts) and the
// films (film.ts) say there is to hear, through the mix (mix.ts), and holds the mute button and the volume.
import { createElement, Volume2, VolumeX } from "lucide";
import { addCommands } from "@rustybuns/util/commands";
import { clamp, mulberry32 } from "@rustybuns/util";
import { field } from "@rustybuns/util/guard";
import type { Compiled } from "@rustybuns/util/lab/shotlist";
import type { Staging } from "../cinema/staging.ts";
import { flagship, type World } from "../sim/world.ts";
import { retip } from "../view/hud.ts";
import { BattleEar } from "./battle.ts";
import { filmSound, STEP, type FilmSound } from "./film.ts";
import { KINDS, KIT, RATE, type Kind } from "./kit.ts";
import type { Made } from "./kit-worker.ts";
import { INSIDE, Mix, type Heard } from "./mix.ts";

const MUTED = "fleet-commander.muted", VOLUME = "fleet-commander.volume";
/** Where the battle is heard from: the camera's eye, screen right on the table, and how loud the whole of it is. */
export interface Listener { eye: { x: number; y: number; z: number }; right: { x: number; z: number }; level: number; seen: (id: number) => boolean }
/** How far off a thing in the battle is half as loud, on a small map. */
const REACH = 2600;

export interface Sound {
  /** Once a frame, with the battle on the screen (null: none, or a scene is over it). */
  battle(w: World | null, at?: Listener): void;
  /** A scene starts at second `t`; `live`: a set piece of the battle. */
  film(c: Compiled, staging: Staging | undefined, t: number, live: boolean): void;
  /** The scene is at second `t`. */
  follow(t: number): void;
  /** The scene is over, or skipped: its sound goes with its picture. */
  cut(): void;
  /** A mute button: every one of them shows the same thing. */
  button(cls: string, attrs?: { key?: string }): HTMLButtonElement;
  toggle(): boolean;
  state(): SoundState;
}
export interface SoundState {
  /** The speakers are made (at the first tap or key) and open (`running`); `made`: how many takes of the kit are ready. */
  started: boolean; running: boolean; made: number; muted: boolean; volume: number;
  /** Voices let through since the page opened, by kind; now; and the most at once. `sounded`: those that reached the speakers. */
  played: Partial<Record<Kind, number>>; voices: number; most: number; sounded: number;
  film: { cues: Partial<Record<Kind, number>>; heard: number; bed: number; hush: number | null; blow: number | null } | null;
}

type Out = { ctx: AudioContext; master: GainNode; battle: GainNode; film: GainNode; engine: GainNode; bed: BedNodes };
type BedNodes = { level: GainNode; clash: GainNode; filter: BiquadFilterNode; after: GainNode };

export function makeSound(): Sound {
  const mix = new Mix(), kit = new Map<Kind, AudioBuffer[]>(), playing = new Map<number, { src: AudioBufferSourceNode; gain: GainNode }>();
  const buttons: { el: HTMLButtonElement; key: string }[] = [];
  let out: Out | null = null, made = 0, sounded = 0;
  /** What was pressed to open the speakers: if that was a mute button, opening them was the ask, not a mute. */
  let opened: EventTarget | null = null;
  let muted = localStorage.getItem(MUTED) === "1", volume = clamp(Number(localStorage.getItem(VOLUME) ?? 0.8) || 0, 0, 1);
  let ear: BattleEar | null = null, world: World | null = null;
  let on: { s: FilmSound; next: number; bed: number; t: number; seconds: number; heard: number } | null = null;

  /** Browsers open the speakers only for a tap or a key, so the first one does it (and one after a tab was hidden). */
  const wake = (e: Event) => {
    if (typeof AudioContext === "undefined") return;
    if (e.type !== "pointerup") opened = out?.ctx.state === "running" ? null : e.target;
    if (!out) {
      out = open();
      const { ctx } = out, worker = new Worker(new URL("./kit-worker.ts", import.meta.url), { type: "module" });
      worker.onmessage = (e: MessageEvent<Made>) => {
        const { kind, samples } = e.data, b = ctx.createBuffer(1, samples.length, RATE);
        b.copyToChannel(samples, 0);
        kit.set(kind, [...(kit.get(kind) ?? []), b]);
        if (++made === KINDS.reduce((n, k) => n + KIT[k].takes, 0)) worker.terminate();
      };
      // A key like Shift makes the speakers but does not open them: the buttons show which it is.
      ctx.onstatechange = draw;
      // Opened in the middle of a scene: its score comes in where it is.
      const bed = on?.s.beds[on.bed - 1];
      if (bed) setBed(bed);
    }
    if (out.ctx.state === "suspended" && !document.hidden) void out.ctx.resume();
  };
  for (const type of ["pointerdown", "pointerup", "keydown"] as const) window.addEventListener(type, wake, { capture: true, passive: true });
  document.addEventListener("visibilitychange", () => { if (out) void (document.hidden ? out.ctx.suspend() : out.ctx.resume()); });

  const level = () => { if (out) out.master.gain.setTargetAtTime(muted ? 0 : volume, out.ctx.currentTime, 0.03); };
  const draw = () => {
    for (const { el, key } of buttons) {
      el.replaceChildren(createElement(muted || out?.ctx.state !== "running" ? VolumeX : Volume2));
      if (key) el.insertAdjacentHTML("beforeend", `<kbd aria-hidden="true">${key}</kbd>`);
      el.setAttribute("aria-pressed", String(muted));
      retip(el, muted ? "Sound is off" : "Sound is on", "How loud is in the command menu (⌘K or Ctrl+K).", key);
    }
  };
  const setMuted = (v: boolean) => { muted = v; localStorage.setItem(MUTED, v ? "1" : "0"); level(); draw(); };
  const setVolume = (v: number) => { volume = clamp(v, 0, 1); localStorage.setItem(VOLUME, String(volume)); if (muted && volume) setMuted(false); level(); };

  const play = (h: Heard, bus: "battle" | "film") => {
    const v = mix.take(h, performance.now() / 1000);
    if (!v) return;
    if (v.drops !== null) hush(v.drops);
    const takes = kit.get(v.kind);
    if (!out || muted || out.ctx.state !== "running" || !takes?.length) return;
    const { ctx } = out, src = new AudioBufferSourceNode(ctx, { buffer: takes[v.take % takes.length]!, playbackRate: INSIDE.has(v.kind) ? 1 : 0.93 + ((v.id * 0.618) % 1) * 0.14 });
    const gain = new GainNode(ctx, { gain: v.gain });
    src.connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency: v.cut, Q: 0.5 })).connect(gain).connect(new StereoPannerNode(ctx, { pan: v.pan })).connect(out[bus]);
    playing.set(v.id, { src, gain });
    src.onended = () => playing.delete(v.id);
    src.start();
    sounded++;
  };
  const hush = (id: number) => {
    const p = playing.get(id);
    if (!p || !out) return;
    p.gain.gain.setTargetAtTime(0, out.ctx.currentTime, 0.012);
    p.src.stop(out.ctx.currentTime + 0.06);
  };
  const engine = (v: number) => { if (out) out.engine.gain.setTargetAtTime(v, out.ctx.currentTime, 0.35); };
  const setBed = (b: { level: number; tension: number; after: number }, slow = 1.4) => {
    if (!out) return;
    const { bed, ctx } = out, t = ctx.currentTime;
    bed.level.gain.setTargetAtTime(b.level * 0.2, t, b.level ? slow : 0.09);
    bed.clash.gain.setTargetAtTime(b.tension ** 2 * 0.5, t, slow);
    bed.filter.frequency.setTargetAtTime(130 + 520 * b.tension, t, slow);
    bed.after.gain.setTargetAtTime(b.after * 0.011, t, b.after ? 2.5 : 0.3);
  };

  const sound: Sound = {
    battle(w, at) {
      if (!w || !at) { if (!on) engine(0); return; }
      if (w !== world || !ear) { world = w; ear = new BattleEar(w); }
      const reach = REACH * (1 + (w.scale.spread - 1) * 0.12), { eye, right } = at;
      const near = (x: number, z: number) => 1 / (1 + (Math.hypot(x - eye.x, eye.y, z - eye.z) / reach) ** 1.7);
      for (const n of ear.listen(w, at.seen)) {
        if (n.x === undefined || n.z === undefined) { if (at.level === 1) play({ kind: n.kind, near: 0.6, pan: 0 }, "battle"); continue; }
        const dx = n.x - eye.x, dz = n.z - eye.z;
        play({ kind: n.kind, near: Math.min(1, near(n.x, n.z) * (n.size ?? 1)) * at.level, pan: clamp(((dx * right.x + dz * right.z) / (Math.hypot(dx, dz, eye.y) || 1)) * 1.1, -0.8, 0.8) }, "battle");
      }
      // The ship you stand in: louder the closer you look and the harder she runs.
      const fl = flagship(w);
      engine(fl && !fl.dead ? at.level * (0.25 + 0.75 * Math.min(1, fl.v / 40)) * near(fl.x, fl.z) * 0.5 : 0);
    },
    film(c, staging, t, live) {
      sound.cut();
      const s = filmSound(c, staging, live), next = s.cues.findIndex((q) => q.at >= t);
      on = { s, next: next < 0 ? s.cues.length : next, bed: 0, t, seconds: c.scene.seconds, heard: 0 };
      sound.follow(t);
    },
    follow(t) {
      if (!on) return;
      on.t = t;
      const { cues, beds, engines } = on.s;
      for (let q = cues[on.next]; q && q.at <= t; q = cues[++on.next]) { play(q, "film"); on.heard++; }
      let bed = on.bed;
      while (beds[bed] && beds[bed]!.at <= t) bed++;
      if (bed !== on.bed) { on.bed = bed; setBed(beds[bed - 1]!); }
      engine((engines[Math.floor(t / STEP)] ?? 0) * 0.4);
    },
    cut() {
      if (!on) return;
      const done = on.t >= on.seconds - 0.1;
      on = null;
      setBed({ level: 0, tension: 0, after: 0 }, 0.05);
      engine(0);
      mix.hush();
      // Skipped, it stops dead; played out, its last note is let go of.
      for (const { src, gain } of playing.values()) if (out) { gain.gain.setTargetAtTime(0, out.ctx.currentTime, done ? 0.3 : 0.012); src.stop(out.ctx.currentTime + (done ? 1.4 : 0.06)); }
    },
    button(cls, { key = "" } = {}) {
      const el = document.createElement("button");
      el.type = "button"; el.className = cls;
      el.addEventListener("click", (e) => { e.stopPropagation(); const asked = !muted && opened instanceof Node && el.contains(opened); opened = null; if (!asked) setMuted(!muted); });
      buttons.push({ el, key });
      draw();
      return el;
    },
    toggle() { setMuted(!muted); return !muted; },
    state: () => {
      const cues: Partial<Record<Kind, number>> = {};
      for (const q of on?.s.cues ?? []) cues[q.kind] = (cues[q.kind] ?? 0) + 1;
      return { started: !!out, running: out?.ctx.state === "running", made, muted, volume, played: { ...mix.played }, voices: mix.voices, most: mix.most, sounded, film: on && { cues, heard: on.heard, bed: on.s.beds[on.bed - 1]?.level ?? 0, hush: on.s.hush, blow: on.s.blow } };
    },
  };

  const P = "fleet_commander_sound";
  addCommands([
    { name: `${P}_toggle`, title: "Sound: on or off", group: "Sound", description: "Mute the game, or bring its sound back. Answers whether it is on.", execute: () => sound.toggle() },
    { name: `${P}_volume`, title: "Sound: how loud", group: "Sound", description: "Set how loud the game is, 0 to 100. Answers what it is now.", ask: "How loud, 0 to 100", inputSchema: { type: "object", properties: { volume: { type: "number" } }, required: ["volume"] }, execute: (args) => { const v = Number(field(args, "volume")); if (!Number.isFinite(v)) return "a number from 0 to 100"; setVolume(v / 100); return Math.round(volume * 100); } },
  ]);
  return sound;

  /** The nodes that are always there: the two buses, the room they ring in, the engines and the score's bed. */
  function open(): Out {
    const ctx = new AudioContext({ latencyHint: "interactive" }), r = mulberry32(7);
    const master = new GainNode(ctx, { gain: muted ? 0 : volume });
    master.connect(new DynamicsCompressorNode(ctx, { threshold: -14, ratio: 5, attack: 0.004, release: 0.22 })).connect(ctx.destination);
    // At the speakers' own rate: the room (a convolver) takes no other.
    const noise = (seconds: number, channels: number, at: (u: number) => number) => {
      const b = ctx.createBuffer(channels, seconds * ctx.sampleRate, ctx.sampleRate);
      for (let ch = 0; ch < channels; ch++) { const d = b.getChannelData(ch); let low = 0; for (let i = 0; i < d.length; i++) { low += (r() * 2 - 1 - low) * 0.22; d[i] = low * at(i / d.length); } }
      return b;
    };
    const hiss = noise(4, 1, () => 1), room = new ConvolverNode(ctx, { buffer: noise(3, 2, (u) => Math.exp(-6 * u)) });
    room.connect(master);
    const bus = (gain: number, wet: number) => { const g = new GainNode(ctx, { gain }); g.connect(master); g.connect(new GainNode(ctx, { gain: wet })).connect(room); return g; };
    const battle = bus(2, 0.12), film = bus(1.5, 0.4);
    const tone = (type: OscillatorType, frequency: number, vol: number, to: AudioNode) => { const o = new OscillatorNode(ctx, { type, frequency }); o.connect(new GainNode(ctx, { gain: vol })).connect(to); o.start(); };
    const wind = (frequency: number, vol: number, to: AudioNode) => { const n = new AudioBufferSourceNode(ctx, { buffer: hiss, loop: true }); n.connect(new BiquadFilterNode(ctx, { type: "lowpass", frequency })).connect(new GainNode(ctx, { gain: vol })).connect(to); n.start(); };

    const engine = new GainNode(ctx, { gain: 0 });
    engine.connect(master);
    tone("triangle", 41, 0.4, engine); tone("triangle", 41.6, 0.3, engine); tone("sine", 82.7, 0.16, engine); wind(110, 1.6, engine);

    // D, its fifth and its octave; the clash is the half step above and the tritone, let in as it gets worse.
    const level = new GainNode(ctx, { gain: 0 }), filter = new BiquadFilterNode(ctx, { type: "lowpass", frequency: 130, Q: 0.7 }), clash = new GainNode(ctx, { gain: 0 }), after = new GainNode(ctx, { gain: 0 });
    filter.connect(level).connect(film); clash.connect(filter); after.connect(film);
    tone("sawtooth", 36.7, 0.5, filter); tone("sawtooth", 36.86, 0.5, filter); tone("sawtooth", 73.6, 0.4, filter); tone("triangle", 55, 0.4, filter); wind(260, 0.5, filter);
    tone("sawtooth", 77.8, 0.4, clash); tone("sawtooth", 103.8, 0.3, clash); tone("sawtooth", 155.9, 0.14, clash);
    tone("sine", 1174.7, 1, after); tone("sine", 1177.1, 0.8, after); tone("sine", 880, 0.4, after);
    return { ctx, master, battle, film, engine, bed: { level, clash, filter, after } };
  }
}
