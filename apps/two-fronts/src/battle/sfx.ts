// Battle sound, all of it made on the spot with Web Audio: no files to fetch. Everything sits an octave down: blaster bolts are a
// falling pitch, blasts are filtered noise over a thump, Thunder Marines grunt low through their masks and
// the Wooka hoot, bark and howl like gorillas and howler monkeys, rough in the throat, with a
// chest-beat now and then. Each sound is placed: quieter with distance, panned to the side it came
// from. M mutes, and the choice is remembered.
import { calls, type Line, utter, whiteNoise } from "@rustybuns/util/throat";

export type Voice = "marines" | "wooka";
export interface Ear { x: number; z: number; rx: number; rz: number } // where you hear from, and which way is right
type At = { x: number; z: number };

const MUTE_KEY = "two-fronts:muted";
const MAX_VOICES = 28;   // sounds playing at once; past this, new ones are dropped
const QUIET = 0.02;      // anything this quiet after distance isn't worth playing

// `far` stretches how far sound carries, for a battle on a bigger field (orbit is miles wide).
export function makeSfx(far = 1) {
  let ctx: AudioContext | null = null, master: GainNode | null = null, noise: AudioBuffer | null = null;
  let voices = 0;
  let muted = false;
  try { muted = localStorage.getItem(MUTE_KEY) === "1"; } catch { /* private window: unmuted */ }
  let ear: Ear = { x: 0, z: 0, rx: 1, rz: 0 };

  // Browsers only let audio start from a click or key, so the first one opens it.
  const wake = () => {
    if (!ctx) {
      if (typeof AudioContext === "undefined") return;
      ctx = new AudioContext();
      const squash = ctx.createDynamicsCompressor();
      squash.threshold.value = -16; squash.ratio.value = 6;
      master = ctx.createGain();
      master.gain.value = muted ? 0 : 0.7;
      master.connect(squash).connect(ctx.destination);
      noise = whiteNoise(ctx);
    }
    if (ctx.state === "suspended") ctx.resume().catch(() => { /* the fight closed it first */ });
  };

  // A chain for one sound at a place: gain for distance, pan for side. `reach` is how far it carries.
  const place = (at: At | null, loud: number, reach: number): { out: GainNode; t: number } | null => {
    if (!ctx || !master || muted || voices >= MAX_VOICES) return null;
    let gain = loud, pan = 0;
    if (at) {
      const dx = at.x - ear.x, dz = at.z - ear.z, d = Math.hypot(dx, dz);
      gain *= 1 / (1 + (d * d) / (reach * reach * far * far));
      if (d > 1) pan = Math.max(-1, Math.min(1, (dx * ear.rx + dz * ear.rz) / d)) * 0.8;
    }
    if (gain < QUIET) return null;
    const out = ctx.createGain();
    out.gain.value = gain;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    out.connect(p).connect(master);
    return { out, t: ctx.currentTime };
  };
  // Free the voice when its last part ends.
  const hold = (node: AudioScheduledSourceNode) => { voices++; node.onended = () => voices--; };
  const env = (g: AudioParam, t: number, peak: number, attack: number, decay: number) => {
    g.setValueAtTime(0.0001, t);
    g.exponentialRampToValueAtTime(peak, t + attack);
    g.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  };
  const osc = (type: OscillatorType, out: AudioNode) => { const o = ctx!.createOscillator(); o.type = type; o.connect(out); return o; };
  const noiseSrc = (out: AudioNode) => { const n = ctx!.createBufferSource(); n.buffer = noise; n.loop = true; n.loopStart = Math.random(); n.connect(out); return n; };
  const filter = (type: BiquadFilterType, f: number, q = 1) => { const b = ctx!.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };

  // A blaster bolt: a bright pitch falling fast, a second one a little off for body. `heavy` is a
  // vehicle cannon or turret: lower, longer, with a thud of noise under it.
  const laser = (at: At | null, heavy = false, loud = 0.35) => {
    const c = place(at, loud, heavy ? 45 : 28);
    if (!c) return;
    const { out, t } = c, len = heavy ? 0.32 : 0.16, top = (heavy ? 450 : 950) * (0.9 + Math.random() * 0.2);
    const g = ctx!.createGain();
    env(g.gain, t, 1, 0.004, len);
    const lp = filter("lowpass", heavy ? 1200 : 2600);
    g.connect(lp).connect(out);
    for (const [type, k] of [["sawtooth", 1], ["square", 1.012]] as const) {
      const o = osc(type, g);
      o.frequency.setValueAtTime(top * k, t);
      o.frequency.exponentialRampToValueAtTime((heavy ? 30 : 80) * k, t + len);
      o.start(t); o.stop(t + len + 0.02);
      hold(o);
    }
    if (heavy) {
      const ng = ctx!.createGain();
      env(ng.gain, t, 0.6, 0.003, 0.18);
      ng.connect(filter("lowpass", 250)).connect(out);
      const n = noiseSrc(ng);
      n.start(t); n.stop(t + 0.25);
      hold(n);
    }
  };

  // A blast: noise through a closing low-pass, a thump that sinks, and for an orbital strike a
  // long rumble after. Carries a long way.
  const boom = (at: At, big = false) => {
    const c = place(at, big ? 1 : 0.6, big ? 140 : 60);
    if (!c) return;
    const { out, t } = c, len = big ? 2.6 : 0.9;
    const ng = ctx!.createGain();
    env(ng.gain, t, 1, 0.006, len);
    const lp = filter("lowpass", big ? 2600 : 3600, 0.7);
    lp.frequency.setValueAtTime(big ? 2600 : 3600, t);
    lp.frequency.exponentialRampToValueAtTime(90, t + len);
    const crunch = ctx!.createWaveShaper();
    const curve = new Float32Array(256);
    for (let i = 0; i < 256; i++) { const x = (i / 128) - 1; curve[i] = Math.tanh(x * 3); }
    crunch.curve = curve;
    ng.connect(crunch).connect(lp).connect(out);
    const n = noiseSrc(ng);
    n.start(t); n.stop(t + len + 0.05);
    hold(n);
    const tg = ctx!.createGain();
    env(tg.gain, t, big ? 1.4 : 0.9, 0.005, big ? 1.1 : 0.45);
    tg.connect(out);
    const thump = osc("sine", tg);
    thump.frequency.setValueAtTime(big ? 55 : 70, t);
    thump.frequency.exponentialRampToValueAtTime(big ? 14 : 20, t + (big ? 1 : 0.4));
    thump.start(t); thump.stop(t + (big ? 1.2 : 0.5));
    hold(thump);
  };

  // The Wooka's calls and the Thunder Marines' grunts are the shared voices (@rustybuns/util/throat), said from a place.
  const speak = (at: At | null, loud: number, line: Line) => {
    const c = place(at, loud, 26);
    if (c && ctx && noise) hold(utter(ctx, c.out, line, noise));
  };
  const r = (a: number, b: number) => a + Math.random() * (b - a);

  // The Wooka are built like gorillas and howler monkeys, and sound it: low, rough in the throat,
  // chesty. `size` stretches the pitch down for a bigger one (a Chub 0.8, Warbur 0.55, a Mossback
  // 0.45; the small ones are 1).
  const hoot = (at: At | null, loud = 0.4, size = 1) => speak(at, loud, calls.hoot(size));
  const bark = (at: At | null, loud = 0.45, size = 1) => speak(at, loud, calls.bark(size));
  const howl = (at: At | null, loud = 0.6, size = 1) => speak(at, loud, calls.howl(size));
  // A fist on a chest: a few hollow thumps, quick, getting louder.
  const thump = (at: At | null, loud = 0.5, size = 1) => {
    const c = place(at, loud, 30);
    if (!c) return;
    const n = 3 + Math.floor(Math.random() * 3);
    for (let i = 0; i < n; i++) {
      const s = c.t + i * r(0.11, 0.15);
      const g = ctx!.createGain();
      env(g.gain, s, 0.6 + i * 0.12, 0.003, 0.13);
      g.connect(c.out);
      const o = osc("sine", g);
      o.frequency.setValueAtTime(48 * size, s); o.frequency.exponentialRampToValueAtTime(24 * size, s + 0.1);
      o.start(s); o.stop(s + 0.16);
      hold(o);
      const ng = ctx!.createGain();
      env(ng.gain, s, 0.35, 0.002, 0.05);
      ng.connect(filter("lowpass", 700)).connect(c.out);
      const nz = noiseSrc(ng);
      nz.start(s); nz.stop(s + 0.08);
      hold(nz);
    }
  };
  // The usual din: mostly hoots and barks, now and then a low rumbling mutter, "grrm-wubba-grm".
  const chatter = (at: At | null, loud = 0.3, size = 1) => {
    const roll = Math.random();
    if (roll < 0.4) return hoot(at, loud, size);
    if (roll < 0.65) return bark(at, loud, size);
    speak(at, loud, calls.mutter(size));
  };
  const squeal = (at: At | null, loud = 0.45, size = 1) => speak(at, loud, calls.scream(size));
  const whoop = (at: At | null, loud = 0.4, size = 1) => speak(at, loud, calls.whoop(size));
  const grunt = (at: At | null, dying = false, loud = 0.5) => speak(at, loud, calls.grunt(dying));
  const hurt = (who: Voice, at: At | null, dying = false, loud?: number, size = 1) => (who === "wooka" ? squeal(at, loud, size) : grunt(at, dying, loud));

  // A thrown spear or a hex: a short swish of noise through a sweeping band.
  const swish = (at: At, loud = 0.25) => {
    const c = place(at, loud, 25);
    if (!c) return;
    const { out, t } = c, g = ctx!.createGain(), bp = filter("bandpass", 600, 3);
    bp.frequency.setValueAtTime(500, t); bp.frequency.exponentialRampToValueAtTime(2600, t + 0.22);
    env(g.gain, t, 1, 0.05, 0.2);
    g.connect(bp).connect(out);
    const n = noiseSrc(g);
    n.start(t); n.stop(t + 0.3);
    hold(n);
  };
  // Flat tones for the HUD: a tick on a hit, a two-note chime for a new objective, a buzz when
  // you're leaving the area.
  const beep = (notes: number[], len: number, type: OscillatorType, loud: number) => {
    const c = place(null, loud, 1);
    if (!c) return;
    notes.forEach((f, i) => {
      const g = ctx!.createGain(), s = c.t + i * len;
      env(g.gain, s, 1, 0.005, len * 0.9);
      g.connect(c.out);
      const o = osc(type, g);
      o.frequency.value = f;
      o.start(s); o.stop(s + len);
      hold(o);
    });
  };
  const tick = () => beep([1200], 0.04, "square", 0.08);
  const chime = () => beep([330, 495], 0.14, "triangle", 0.3);
  const warn = () => beep([110, 110], 0.12, "square", 0.12);
  // A war drum: a hide skin hit hard, a low thump that falls, twice.
  const drum = () => {
    const c = place(null, 0.7, 1);
    if (!c) return;
    for (const [i, f] of [[0, 45], [0.22, 35]] as const) {
      const g = ctx!.createGain(), s = c.t + i;
      env(g.gain, s, 1, 0.004, 0.35);
      g.connect(c.out);
      const o = osc("sine", g);
      o.frequency.setValueAtTime(f, s); o.frequency.exponentialRampToValueAtTime(f * 0.5, s + 0.3);
      o.start(s); o.stop(s + 0.4);
      hold(o);
    }
  };
  // A dropship overhead: a low rotor beat, lumpy, that swells and goes past.
  const rotor = (len = 3) => {
    const c = place(null, 0.5, 1);
    if (!c) return;
    const g = ctx!.createGain(), lp = filter("lowpass", 260, 1.2);
    env(g.gain, c.t, 1, len * 0.3, len * 0.7);
    g.connect(lp).connect(c.out);
    const o = osc("sawtooth", g);
    o.frequency.setValueAtTime(38, c.t); o.frequency.linearRampToValueAtTime(44, c.t + len * 0.5); o.frequency.linearRampToValueAtTime(34, c.t + len);
    const beat = ctx!.createGain(), lfo = ctx!.createOscillator();
    lfo.type = "square"; lfo.connect(beat.gain);
    lfo.frequency.value = 11;
    beat.gain.value = 0.5;
    g.connect(beat).connect(lp);
    o.start(c.t); o.stop(c.t + len); lfo.start(c.t); lfo.stop(c.t + len);
    hold(o);
  };
  // The blaster venting: a hiss of steam that dies away.
  const vent = () => {
    const c = place(null, 0.22, 1);
    if (!c) return;
    const g = ctx!.createGain(), hp = filter("highpass", 2600, 0.8);
    env(g.gain, c.t, 1, 0.02, 1.1);
    g.connect(hp).connect(c.out);
    const n = noiseSrc(g);
    n.start(c.t); n.stop(c.t + 1.2);
    hold(n);
  };

  const setMuted = (m: boolean) => {
    muted = m;
    try { localStorage.setItem(MUTE_KEY, m ? "1" : "0"); } catch { /* not remembered, that's all */ }
    if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.7, ctx.currentTime, 0.05);
  };

  return {
    wake, laser, boom, chatter, hoot, bark, howl, thump, squeal, whoop, grunt, hurt, swish, tick, chime, warn, drum, rotor, vent,
    hear: (e: Ear) => { ear = e; },
    get muted() { return muted; },
    toggle: () => setMuted(!muted),
    close: () => { void ctx?.close(); ctx = null; },
  };
}
export type Sfx = ReturnType<typeof makeSfx>;
