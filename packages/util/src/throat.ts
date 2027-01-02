// Voices with no recordings: a buzz in the throat, pushed through a mouth that changes shape. A `Line` is a few
// syllables as numbers, `utter` says it, and `calls` has seven to start from, never the same twice. They grunt, hoot,
// howl and mutter; they don't speak words. Lifted from Two Fronts, which plays all its creatures and soldiers through
// it. The card: ../pieces/throat.md.

/** One syllable. `f0` is the pitch of the throat, `f1` and `f2` the two notes the mouth rings at (its vowel), all in Hz and
 *  each sliding from the first number to the second. `len` and the `gap` after it are in seconds. */
export interface Syllable { f0: [number, number]; f1: [number, number]; f2: [number, number]; len: number; gap: number }
/** Something to say. `mask`: through a full-face helmet, boxed in. `grit` 0..1: how rough the throat is. */
export interface Line { syllables: Syllable[]; mask?: boolean; grit?: number }
type Random = () => number;

const between = (random: Random, a: number, b: number) => a + random() * (b - a);
/** Vowels as mouth shapes: oo, ah, ee, uh, eh. */
const VOWELS: [number, number][] = [[350, 800], [800, 1250], [300, 2300], [620, 1200], [530, 1850]];
// The same made at the back of a big mouth: a "hoo", a "wah" and an "uh".
const OO: [number, number] = [340, 760], AH: [number, number] = [760, 1180], UH: [number, number] = [560, 1050];

/** Two seconds of plain noise, the breath in a rough voice. Make one for the whole game and share it. */
export function whiteNoise(ctx: AudioContext): AudioBuffer {
  const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = noise.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return noise;
}

/** Says `line` into `out`, which sets how loud it is and where. Gives back the source that ends last, to count or stop. */
export function utter(ctx: AudioContext, out: AudioNode, line: Line, noise: AudioBuffer): OscillatorNode {
  const { syllables, mask = false, grit = 0 } = line, t = ctx.currentTime;
  const osc = (type: OscillatorType, to: AudioNode) => { const o = ctx.createOscillator(); o.type = type; o.connect(to); return o; };
  const filter = (type: BiquadFilterType, f: number, q: number) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
  const g = ctx.createGain();
  g.gain.value = 0;
  // Grit: the voice is chopped by a fast buzz (a rough throat), with breath blown through it.
  const am = ctx.createGain();
  am.gain.value = 1 - grit * 0.5;
  am.connect(g);
  const src = osc("sawtooth", am), f1 = filter("bandpass", 600, 6), f2 = filter("bandpass", 1200, 8), mix = ctx.createGain();
  // A little wobble in the voice, so it sounds alive.
  const wobAmt = ctx.createGain(), wob = osc("sine", wobAmt);
  wobAmt.gain.value = syllables[0]!.f0[0] * 0.03;
  wobAmt.connect(src.frequency);
  wob.frequency.value = 7 + Math.random() * 4;
  g.connect(f1).connect(mix); g.connect(f2).connect(mix);
  // Through a full-face mask it is boxed in and a little crushed.
  if (mask) { const m = filter("bandpass", 900, 1.4); mix.gain.value = 2.2; mix.connect(m).connect(out); } else { mix.gain.value = 2.6; mix.connect(out); }
  let s = t;
  for (const y of syllables) {
    src.frequency.setValueAtTime(y.f0[0], s); src.frequency.linearRampToValueAtTime(y.f0[1], s + y.len);
    f1.frequency.setValueAtTime(y.f1[0], s); f1.frequency.linearRampToValueAtTime(y.f1[1], s + y.len);
    f2.frequency.setValueAtTime(y.f2[0], s); f2.frequency.linearRampToValueAtTime(y.f2[1], s + y.len);
    g.gain.setValueAtTime(0.0001, s);
    g.gain.exponentialRampToValueAtTime(1, s + 0.015);
    g.gain.setValueAtTime(1, s + y.len * 0.6);
    g.gain.exponentialRampToValueAtTime(0.0001, s + y.len);
    s += y.len + y.gap;
  }
  src.start(t); src.stop(s + 0.05); wob.start(t); wob.stop(s + 0.05);
  if (grit > 0) {
    const buzzAmt = ctx.createGain(), buzz = osc("square", buzzAmt);
    buzzAmt.gain.value = grit * 0.5;
    buzzAmt.connect(am.gain);
    buzz.frequency.value = between(Math.random, 26, 48);
    buzz.start(t); buzz.stop(s + 0.05);
    const breath = ctx.createGain();
    breath.gain.value = grit * 0.35;
    breath.connect(g);
    const bp = filter("bandpass", 900, 0.8);
    bp.connect(breath);
    const n = ctx.createBufferSource();
    n.buffer = noise; n.loop = true; n.loopStart = Math.random(); n.connect(bp);
    n.start(t); n.stop(s + 0.05);
  }
  return src;
}

/** Seven to start from. `size` stretches the pitch down for a bigger body: 1 is a big ape, 0.45 something enormous. */
export const calls = {
  /** An ape's hoot: "hoo, hoo, hoo-hoo-hoohoo", each shorter than the last and climbing. */
  hoot(size = 1, random: Random = Math.random): Line {
    const n = 3 + Math.floor(random() * 4), base = between(random, 85, 115) * size, syllables: Syllable[] = [];
    for (let i = 0; i < n; i++) {
      const p = base * (1 + i * 0.06), len = 0.2 * Math.pow(0.82, i) + 0.05;
      syllables.push({ f0: [p * 0.92, p * 1.08], f1: [OO[0] * 0.95, OO[0]], f2: [OO[1], OO[1] * 0.9], len, gap: len * 0.5 });
    }
    return { syllables, grit: 0.5 };
  },
  /** A short sharp "WAH": a warning, or picking a target. */
  bark(size = 1, random: Random = Math.random): Line {
    const p = between(random, 130, 170) * size;
    return { syllables: [{ f0: [p * 1.2, p * 0.75], f1: [AH[0] * 0.9, AH[0]], f2: [AH[1], AH[1] * 0.9], len: between(random, 0.1, 0.16), gap: 0 }], grit: 0.7 };
  },
  /** A deep pulsing "RO-O-O-OAH" that carries across a forest. */
  howl(size = 1, random: Random = Math.random): Line {
    const p = between(random, 75, 95) * size;
    return { grit: 0.85, syllables: [
      { f0: [p, p * 1.5], f1: [OO[0], UH[0]], f2: [OO[1], UH[1]], len: 0.28, gap: 0.03 },
      { f0: [p * 1.5, p * 1.7], f1: [UH[0], AH[0]], f2: [UH[1], AH[1]], len: 0.32, gap: 0.03 },
      { f0: [p * 1.7, p * 1.55], f1: [AH[0], AH[0]], f2: [AH[1], AH[1]], len: 0.36, gap: 0.04 },
      { f0: [p * 1.55, p * 0.8], f1: [AH[0], OO[0]], f2: [AH[1], OO[1]], len: between(random, 0.5, 0.7), gap: 0 },
    ] };
  },
  /** A low rumbling mutter, two to four syllables, almost words: "grrm-wubba-grm". */
  mutter(size = 1, random: Random = Math.random): Line {
    const vowel = () => VOWELS[Math.floor(random() * VOWELS.length)]!;
    const n = 2 + Math.floor(random() * 3), base = between(random, 95, 140) * size, syllables: Syllable[] = [];
    for (let i = 0; i < n; i++) {
      const a = vowel(), b = vowel(), p = base * between(random, 0.85, 1.2);
      syllables.push({ f0: [p, p * between(random, 0.8, 1.15)], f1: [a[0] * 0.95, b[0] * 0.95], f2: [a[1] * 0.95, b[1] * 0.95], len: between(random, 0.09, 0.16), gap: between(random, 0.02, 0.07) });
    }
    return { syllables, grit: 0.45 };
  },
  /** Hit or dying: a harsh scream, starting high and falling away to a growl. */
  scream(size = 1, random: Random = Math.random): Line {
    const p = between(random, 260, 350) * size;
    return { syllables: [{ f0: [p, p * 0.4], f1: [AH[0], 700], f2: [AH[1], 1300], len: between(random, 0.35, 0.5), gap: 0 }], grit: 0.8 };
  },
  /** Charging, or thrown: a rising whoop that breaks into a roar. */
  whoop(size = 1, random: Random = Math.random): Line {
    const p = between(random, 115, 150) * size;
    return { grit: 0.65, syllables: [
      { f0: [p, p * 1.9], f1: [OO[0], AH[0]], f2: [OO[1], AH[1]], len: 0.2, gap: 0.02 },
      { f0: [p * 1.9, p * 1.2], f1: [AH[0], UH[0]], f2: [AH[1], UH[1]], len: 0.26, gap: 0 },
    ] };
  },
  /** A soldier in a helmet: one low "uh" or "hngh". Dying, it is longer and falls further. */
  grunt(dying = false, random: Random = Math.random): Line {
    const p = between(random, 52, 70), [f1, f2] = dying ? [700, 1150] : [560, 1000];
    return { syllables: [{ f0: [p * 1.15, p * (dying ? 0.7 : 0.9)], f1: [f1, f1 * 0.85], f2: [f2, f2 * 0.9], len: dying ? between(random, 0.35, 0.5) : between(random, 0.14, 0.2), gap: 0 }], mask: true, grit: 0.6 };
  },
};
