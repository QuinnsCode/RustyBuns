// A small recording studio for the trailers' scores (apps/*/trailer/score.ts), all of it arithmetic: a plucked string that
// loses its top as it rings, things that are struck, tape to put them on, filters, an amplifier, a compressor, a room, and
// a master that brings the mix to a loudness without clipping. Nothing here knows a tune. Times in seconds, 48 kHz.
import { mulberry32 } from "../packages/util/src/index.ts";
import { saveWav } from "./wav.ts";

export const SR = 48000;
export const hz = (midi: number) => 440 * 2 ** ((midi - 69) / 12);
export const db = (d: number) => 10 ** (d / 20);

/** A player's hands: even noise, and `lean(s)`, a miss of about `s` that is rarely more than twice that. */
export function hands(seed: number) {
  const rnd = mulberry32(seed), noise = () => rnd() * 2 - 1;
  return { rnd, noise, lean: (s: number) => Math.max(-2, Math.min(2, (rnd() + rnd() + rnd() + rnd() - 2) * 1.73)) * s };
}
export type Hands = ReturnType<typeof hands>;

// --- filters
type Kind = "low" | "high" | "band" | "bell" | "shelfLow" | "shelfHigh";
export type Eq = readonly [kind: Kind, f: number, q?: number, gain?: number];
/** One second-order filter, a sample at a time. `gain` (dB) is for a bell or a shelf. */
export function filter([kind, f, q = 0.707, gain = 0]: Eq, rate = SR): (x: number) => number {
  const w = 2 * Math.PI * Math.min(f, rate * 0.49) / rate, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (gain / 40), s = 2 * Math.sqrt(A) * al;
  const [b0, b1, b2, a0, a1, a2] =
    kind === "low" ? [(1 - c) / 2, 1 - c, (1 - c) / 2, 1 + al, -2 * c, 1 - al] :
    kind === "high" ? [(1 + c) / 2, -1 - c, (1 + c) / 2, 1 + al, -2 * c, 1 - al] :
    kind === "band" ? [al, 0, -al, 1 + al, -2 * c, 1 - al] :
    kind === "bell" ? [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A] :
    kind === "shelfLow" ? [A * (A + 1 - (A - 1) * c + s), 2 * A * (A - 1 - (A + 1) * c), A * (A + 1 - (A - 1) * c - s), A + 1 + (A - 1) * c + s, -2 * (A - 1 + (A + 1) * c), A + 1 + (A - 1) * c - s] :
    [A * (A + 1 + (A - 1) * c + s), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - s), A + 1 - (A - 1) * c + s, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - s];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  return (x) => { const y = (b0! * x + b1! * x1 + b2! * x2 - a1! * y1 - a2! * y2) / a0!; x2 = x1; x1 = x; y2 = y1; y1 = y; return y; };
}
const chain = (eqs: readonly Eq[], rate = SR) => { const fs = eqs.map((e) => filter(e, rate)); return (x: number) => { for (const f of fs) x = f(x); return x; }; };

// --- tape
/** Two channels of tape. Everything done to it answers the tape, so a mix reads as a list of what was done. */
export class Tape {
  readonly L: Float32Array; readonly R: Float32Array;
  constructor(readonly seconds: number) { this.L = new Float32Array(Math.round(seconds * SR)); this.R = new Float32Array(this.L.length); }
  /** Adds a sound: `f(seconds in)` for `len` from `at`, panned -1..1, with its last `off` faded so it never clicks. */
  put(at: number, len: number, pan: number, f: (t: number) => number, off = 0.005): this {
    const from = Math.round(at * SR), n = Math.min(Math.round(len * SR), this.L.length - from), l = Math.sqrt((1 - pan) / 2), r = Math.sqrt((1 + pan) / 2), fade = Math.max(1, off * SR);
    for (let i = 0; i < n; i++) { const s = f(i / SR) * Math.min(1, (n - i) / fade); if (from + i >= 0) { this.L[from + i]! += s * l; this.R[from + i]! += s * r; } }
    return this;
  }
  lay(at: number, sound: Float32Array, gain: number, pan = 0): this { let i = 0; return this.put(at, sound.length / SR, pan, () => sound[i++]! * gain); }
  add(from: Tape, gain = 1): this { for (let i = 0; i < this.L.length; i++) { this.L[i]! += from.L[i]! * gain; this.R[i]! += from.R[i]! * gain; } return this; }
  copy(gain = 1): Tape { return new Tape(this.seconds).add(this, gain); }
  each(make: () => (x: number) => number): this { for (const c of [this.L, this.R]) { const f = make(); for (let i = 0; i < c.length; i++) c[i] = f(c[i]!); } return this; }
  eq(...eqs: Eq[]): this { return this.each(() => chain(eqs)); }
  /** Louder and softer by the clock. */
  ride(gain: (t: number) => number): this { for (let i = 0; i < this.L.length; i++) { const g = gain(i / SR); this.L[i]! *= g; this.R[i]! *= g; } return this; }
  /** How wide it stands: 0 is one point in the middle, 1 as it was. */
  wide(k: number): this { for (let i = 0; i < this.L.length; i++) { const m = (this.L[i]! + this.R[i]!) / 2, s = (this.L[i]! - this.R[i]!) / 2 * k; this.L[i] = m + s; this.R[i] = m - s; } return this; }
  /** Turns down what is over `over` dB by `ratio`, both channels together; `make` dB are given back. */
  squash({ over, ratio, attack = 0.01, release = 0.12, make = 0 }: { over: number; ratio: number; attack?: number; release?: number; make?: number }): this {
    const up = 1 - Math.exp(-1 / (attack * SR)), down = 1 - Math.exp(-1 / (release * SR)), knee = 6, g0 = db(make);
    let env = 0;
    for (let i = 0; i < this.L.length; i++) {
      const x = 20 * Math.log10(Math.max(Math.abs(this.L[i]!), Math.abs(this.R[i]!)) + 1e-9) - over;
      const want = x < -knee / 2 ? 0 : (x > knee / 2 ? x : (x + knee / 2) ** 2 / (2 * knee)) * (1 - 1 / ratio);
      env += (want - env) * (want > env ? up : down);
      const g = g0 * db(-env); this.L[i]! *= g; this.R[i]! *= g;
    }
    return this;
  }
  /** Pushed through a curve at four times the rate, so what it adds up high doesn't fold back down as a false note. */
  drive(curve: (x: number) => number): this {
    const soft: Eq[] = [["low", 19000, 0.54], ["low", 19000, 1.31]];
    return this.each(() => { const up = chain(soft, SR * 4), down = chain(soft, SR * 4); return (x) => { let y = 0; for (let k = 0; k < 4; k++) y = down(curve(up(k ? 0 : x * 4))); return y; }; });
  }
}

// --- strings
export interface Pluck { hz: number; /** Seconds before it is stopped. */ len: number; /** Seconds the note takes to die, and its top end (4 kHz) takes. */ ring: number; top: number; /** 0 a thumb, 1 a hard pick. */ edge: number; /** How far along the string, 0..0.5. */ where?: number }
/**
 * A plucked string: the kink the finger leaves, going round a loop as long as the note, duller each time. A real string
 * swings two ways at once, a hair apart in pitch and dying at different speeds, so there are two loops: that is the slow
 * bloom in a held note. About 1 at its loudest.
 */
export function string({ rnd, noise }: Hands, { hz: f0, len, ring, top, edge, where = 0.16 }: Pluck): Float32Array {
  const n = Math.round(len * SR), out = new Float32Array(n), spot = where * (0.85 + rnd() * 0.3);
  for (const [cents, life, share] of [[-0.4, 1, 1], [0.7 + rnd(), 0.4, 0.55]] as const) {
    const f = f0 * 2 ** (cents / 1200), period = SR / f, keep = 10 ** (-3 / (f * ring * life)), high = 10 ** (-3 / (f * Math.min(top, ring) * life)) / keep;
    // How much of the last sample to blend in, so that 4 kHz dies in `top` seconds whatever the note.
    const c = (1 - Math.min(1, high) ** 2) / (2 * (1 - Math.cos(2 * Math.PI * 4000 / SR))), dull = c >= 0.25 ? 0.5 : (1 - Math.sqrt(1 - 4 * c)) / 2;
    const size = Math.max(2, Math.floor(period - dull - 0.3)), part = period - dull - size, tune = (1 - part) / (1 + part), loop = new Float32Array(size);
    const lp = filter(["low", 700 + 9000 * edge ** 1.6, 0.6]), hurt = filter(["low", 1500 + 8000 * edge, 0.6]);
    for (let pass = 0; pass < 2; pass++) for (let i = 0; i < size; i++) { const u = i / size; loop[i] = lp(u < spot ? 1 - spot : -spot) + hurt(noise()) * 0.16 * (0.4 + edge); }
    const mean = loop.reduce((a, b) => a + b, 0) / size;
    let last = 0, ax = 0, ay = 0;
    for (let i = 0, k = 0; i < n; i++) {
      const y = loop[k]! - (i < size ? mean : 0), d = y * (1 - dull) + last * dull; last = y;
      ay = tune * d + ax - tune * ay; ax = d; loop[k] = ay * keep; k = k + 1 === size ? 0 : k + 1;
      out[i]! += y * share;
    }
  }
  const slow = 0.0012 - 0.001 * edge;
  for (let i = 0; i < slow * SR && i < n; i++) out[i]! *= i / (slow * SR);
  return out;
}

/** Something struck: a handful of notes `[times the pitch, loudness, seconds to die]` that start together. */
export const struck = (f: number, modes: readonly (readonly [number, number, number])[]) => (t: number) => { let y = 0; for (const [r, g, d] of modes) if (t < d * 1.6 && f * r < 20000) y += Math.sin(2 * Math.PI * f * r * t) * g * Math.exp(-t * 6.9 / d); return y; };

/** A cymbal: a crowd of tones that belong to no scale, the high ones dying first, with the stick's hiss on top. */
export function cymbal({ rnd, noise }: Hands, len: number, low: number, high: number, bloom: number): Float32Array {
  const n = Math.round(len * SR), out = new Float32Array(n), tones = 90, hp = filter(["high", low, 0.7]), hiss = filter(["high", high * 0.55, 0.7]);
  for (let k = 0; k < tones; k++) {
    const f = low * (high / low) ** ((k + rnd()) / tones), life = len * (0.25 + 0.6 * (low / f) ** 0.5), g = (0.4 + rnd()) / Math.sqrt(tones), w = 2 * Math.PI * f / SR, c = 2 * Math.cos(w), die = Math.exp(-6.9 / (life * SR));
    let a = Math.sin(rnd() * 6.28), b = Math.sin(rnd() * 6.28), e = g;
    for (let i = 0; i < n; i++) { const y = c * a - b; b = a; a = y; out[i]! += Math.max(-3, Math.min(3, y)) * e; e *= die; }
  }
  for (let i = 0; i < n; i++) { const t = i / SR; out[i] = hp(out[i]!) * (1 - Math.exp(-t / bloom)) * 0.5 + hiss(noise()) * (0.5 * Math.exp(-t * 60) + 0.22 * Math.exp(-t * 5 / len)); }
  return out;
}

// --- pedals. Each hands back a new tape and leaves the one it was given alone.
/** How hard something is being played, sample by sample: it rises in `attack` seconds and falls in `release`. */
export function follow(t: Tape, attack = 0.004, release = 0.12): Float32Array {
  const env = new Float32Array(t.L.length), up = 1 - Math.exp(-1 / (attack * SR)), down = 1 - Math.exp(-1 / (release * SR));
  for (let i = 0, e = 0; i < env.length; i++) { const x = Math.max(Math.abs(t.L[i]!), Math.abs(t.R[i]!)); e += (x - e) * (x > e ? up : down); env[i] = e; }
  return env;
}
/** An envelope filter: a peak that opens from `low` to `high` Hz the harder it is played, and closes as the note dies. `sense` is the level that opens it all the way. */
export function wah(t: Tape, { low, high, sense, q = 3.5, attack = 0.006, release = 0.14, dry = 0.15 }: { low: number; high: number; sense: number; q?: number; attack?: number; release?: number; dry?: number }): Tape {
  const out = new Tape(t.seconds), env = follow(t, attack, release), k = 1 / q;
  for (const [from, to] of [[t.L, out.L], [t.R, out.R]] as const) {
    let a = 0, b = 0;
    for (let i = 0; i < from.length; i++) {
      const g = Math.tan(Math.PI * low * (high / low) ** Math.min(1, env[i]! / sense) / SR), x = from[i]!, v1 = (a + g * (x - b)) / (1 + g * (g + k)), v2 = b + g * v1;
      a = 2 * v1 - a; b = 2 * v2 - b; to[i] = v1 * k * 1.6 + v2 * 0.35 + x * dry;
    }
  }
  return out;
}
/** A phaser: notches that sweep between `low` and `high` Hz. `sweep(t)` says where they are, 0 to 1; the right side runs `apart` seconds behind the left, so it turns across the room. */
export function phaser(t: Tape, { low, high, sweep, apart = 0, stages = 6, back = 0.45, mix = 0.5 }: { low: number; high: number; sweep: (t: number) => number; apart?: number; stages?: number; back?: number; mix?: number }): Tape {
  const out = new Tape(t.seconds);
  for (const [from, to, late] of [[t.L, out.L, 0], [t.R, out.R, apart]] as const) {
    const held = new Float32Array(stages); let y = 0, c = 0;
    for (let i = 0; i < from.length; i++) {
      if (i % 16 === 0) { const g = Math.tan(Math.PI * low * (high / low) ** Math.max(0, Math.min(1, sweep(i / SR - late))) / SR); c = (g - 1) / (g + 1); }
      let x = from[i]! + y * back;
      for (let s = 0; s < stages; s++) { const o = c * x + held[s]!; held[s] = x - c * o; x = o; }
      y = x; to[i] = from[i]! * (1 - mix) + y * mix;
    }
  }
  return out;
}
/**
 * A chorus that opens a part out sideways: two copies drift against each other, and their difference goes to the left as it
 * is and to the right upside down. In mono the two sides cancel and the part is left as it was played, so nothing goes
 * hollow. `middle` is how much of the shimmer is kept in mono too. Times in milliseconds.
 */
export function chorus(t: Tape, { rate, depth = 2.5, delay = 9, wide = 0.6, middle = 0.15 }: { rate: number; depth?: number; delay?: number; wide?: number; middle?: number }): Tape {
  const out = t.copy(), size = 4096, line = new Float32Array(size);
  const at = (i: number, ms: number) => { const p = i - ms * SR / 1000, j = Math.floor(p), f = p - j; return j < 1 ? 0 : line[j & (size - 1)]! * (1 - f) + line[(j + 1) & (size - 1)]! * f; };
  for (let i = 0; i < t.L.length; i++) {
    line[i & (size - 1)] = (t.L[i]! + t.R[i]!) / 2;
    const s = Math.sin(2 * Math.PI * rate * i / SR), a = at(i, delay + depth * s), b = at(i, delay * 1.27 - depth * s), side = (a - b) * wide, mid = (a + b) * middle;
    out.L[i]! += side + mid; out.R[i]! += mid - side;
  }
  return out;
}
/** An echo, bouncing from side to side and darker each time. Only the echoes come back. */
export function echo(t: Tape, { time, back = 0.35, dark = 2600 }: { time: number; back?: number; dark?: number }): Tape {
  const out = new Tape(t.seconds), n = Math.round(time * SR), a = new Float32Array(n), b = new Float32Array(n), la = filter(["low", dark]), lb = filter(["low", dark]), thin = filter(["high", 320]);
  for (let i = 0; i < t.L.length; i++) { const k = i % n, l = a[k]!, r = b[k]!; a[k] = la(thin((t.L[i]! + t.R[i]!) / 2) + r * back); b[k] = lb(l * (back + 0.35)); out.L[i] = l; out.R[i] = r; }
  return out;
}

// --- more players
/** A sound played back at a changing speed: `up(t)` is how many semitones sharp it is at each moment. That is a bent string, or a shaken one. */
export function bent(sound: Float32Array, len: number, up: (t: number) => number): Float32Array {
  const out = new Float32Array(Math.round(len * SR));
  for (let i = 0, p = 1; i < out.length && p < sound.length - 3; i++) {
    const j = Math.floor(p), f = p - j, a = sound[j - 1]!, b = sound[j]!, c = sound[j + 1]!, d = sound[j + 2]!;
    out[i] = b + 0.5 * f * (c - a + f * (2 * a - 5 * b + 4 * c - d + f * (3 * (b - c) + d - a)));
    p += 2 ** (up(i / SR) / 12);
  }
  return out;
}
/** A few string players on one note, none quite together. `rise` and `fall` in seconds, `bright` the pitch their tone stops at. */
export function bowed({ rnd }: Hands, f0: number, len: number, { rise = 0.25, fall = 0.3, bright = 4200 }: { rise?: number; fall?: number; bright?: number } = {}): Float32Array {
  const n = Math.round(len * SR), out = new Float32Array(n), lp = filter(["low", bright, 0.6]), players = [-7, -2, 3, 8].map((cents) => ({ f: f0 * 2 ** (cents / 1200), ph: rnd(), v: 4.6 + rnd() * 1.4, at: rnd() * 6.28 }));
  for (let i = 0; i < n; i++) {
    const t = i / SR; let y = 0;
    for (const p of players) {
      const d = p.f * (1 + 0.0035 * Math.sin(2 * Math.PI * p.v * t + p.at) * Math.min(1, t * 2)) / SR;
      p.ph += d; if (p.ph >= 1) p.ph -= 1;
      // A sawtooth with its corner rounded over one sample either side, so it doesn't fold back as a false note.
      const u = p.ph < d ? p.ph / d : p.ph > 1 - d ? (p.ph - 1) / d : 0;
      y += 2 * p.ph - 1 - (p.ph < d ? 2 * u - u * u - 1 : p.ph > 1 - d ? u * u + 2 * u + 1 : 0);
    }
    out[i] = lp(y / 4) * Math.min(1, t / rise, (len - t) / fall);
  }
  return out;
}
/** An organ's tone wheels: one key, `bars` the loudness of each wheel (sub, fifth, first, octave, twelfth, two octaves). */
export function wheels(f0: number, len: number, bars: readonly number[]): Float32Array {
  const out = new Float32Array(Math.round(len * SR)), at = [0.5, 1.498, 1, 2, 2.997, 4];
  bars.forEach((g, k) => { const w = 2 * Math.PI * f0 * at[k]! / SR; if (g) for (let i = 0; i < out.length; i++) out[i]! += Math.sin(w * i + k) * g; });
  for (let i = 0; i < out.length; i++) out[i]! *= Math.min(1, i / (0.006 * SR), (out.length - i) / (0.03 * SR));
  return out;
}

// --- the room
/**
 * A room: the first few walls, then eight long paths that all feed each other. `seconds` is how long it rings, `dark` the
 * pitch its walls stop throwing back, `size` stretches the paths. Hands back the room alone, to be added under the mix.
 */
export function room(dry: Tape, { seconds, dark = 5000, size = 1, before = 0.012, under = 180 }: { seconds: number; dark?: number; size?: number; before?: number; under?: number }): Tape {
  const wet = new Tape(dry.seconds), n = wet.L.length, wait = Math.round(before * SR);
  const lens = [1423, 1637, 1801, 1987, 2203, 2411, 2647, 2879].map((k) => Math.round(k * size)), lines = lens.map((k) => new Float32Array(k)), keep = lens.map((k) => 10 ** (-3 * k / SR / seconds)), at = lens.map(() => 0);
  const dull = lens.map(() => 0), a = 1 - Math.exp(-2 * Math.PI * dark / SR), hpL = filter(["high", under]), hpR = filter(["high", under]);
  const smear = (sizes: number[]) => { const bufs = sizes.map((k) => new Float32Array(Math.round(k * size))), ix = sizes.map(() => 0); return (x: number) => { bufs.forEach((b, j) => { const i = ix[j]!, d = b[i]!, y = d - 0.6 * x; b[i] = x + 0.6 * y; ix[j] = i + 1 === b.length ? 0 : i + 1; x = y; }); return x; }; };
  const sl = smear([142, 379, 107, 277]), sr = smear([151, 367, 113, 263]), walls = [[311, 0.5, 0.2], [523, 0.2, 0.45], [787, 0.35, 0.1], [1061, 0.1, 0.3], [1361, 0.2, 0.18]] as const;
  const out = new Float32Array(8);
  for (let i = 0; i < n; i++) {
    const j = i - wait, xl = j < 0 ? 0 : hpL(dry.L[j]!), xr = j < 0 ? 0 : hpR(dry.R[j]!), il = sl(xl), ir = sr(xr);
    let sum = 0;
    for (let k = 0; k < 8; k++) { dull[k]! += (lines[k]![at[k]!]! - dull[k]!) * a; out[k] = dull[k]! * keep[k]!; sum += out[k]!; }
    for (let k = 0; k < 8; k++) { const line = lines[k]!; line[at[k]!] = out[k]! - sum / 4 + (k % 2 ? ir : il) * 0.5 + 1e-20; at[k] = at[k]! + 1 === line.length ? 0 : at[k]! + 1; }
    let l = (out[0]! + out[2]! - out[4]! + out[6]!) * 0.5, r = (out[1]! - out[3]! + out[5]! + out[7]!) * 0.5;
    for (const [d, gl, gr] of walls) { const p = j - Math.round(d * size); if (p >= 0) { const m = (dry.L[p]! + dry.R[p]!) / 2; l += m * gl * 0.5; r += m * gr * 0.5; } }
    wet.L[i] = l; wet.R[i] = r;
  }
  return wet;
}

// --- the master
/** How loud it is to an ear, in LUFS (ITU-R BS.1770: the quiet stretches don't count). */
export function loudness(t: Tape): number {
  const block = 0.4 * SR, hop = 0.1 * SR, n = t.L.length, power = new Float64Array(Math.ceil(n / hop));
  for (const c of [t.L, t.R]) {
    let x1 = 0, x2 = 0, y1 = 0, y2 = 0, z1 = 0, z2 = 0;
    for (let i = 0; i < n; i++) {
      const x = c[i]!, y = 1.53512485958697 * x - 2.69169618940638 * x1 + 1.19839281085285 * x2 + 1.69065929318241 * y1 - 0.73248077421585 * y2;
      const z = y - 2 * y1 + y2 + 1.99004745483398 * z1 - 0.99007225036621 * z2;
      x2 = x1; x1 = x; y2 = y1; y1 = y; z2 = z1; z1 = z; power[Math.floor(i / hop)]! += z * z;
    }
  }
  const blocks: number[] = [], per = block / hop;
  for (let i = 0; i + per <= power.length; i++) { let s = 0; for (let k = 0; k < per; k++) s += power[i + k]!; blocks.push(s / block); }
  const lufs = (p: number[]) => -0.691 + 10 * Math.log10(p.reduce((a, b) => a + b, 0) / (p.length || 1) + 1e-12), over = (d: number) => blocks.filter((p) => -0.691 + 10 * Math.log10(p + 1e-12) > d);
  return lufs(over(lufs(over(-70)) - 10));
}
/** Holds every peak, the ones between samples too, under `ceiling` dB: it looks 3 ms ahead and turns down before the peak comes. */
function limit(t: Tape, ceiling: number): void {
  const n = t.L.length, top = db(ceiling), ahead = Math.round(0.003 * SR), need = new Float32Array(n).fill(1), back = 1 - Math.exp(-1 / (0.09 * SR));
  for (const c of [t.L, t.R]) for (let i = 1; i < n - 2; i++) {
    const a = c[i - 1]!, b = c[i]!, d = c[i + 1]!, e = c[i + 2]!;
    let p = Math.abs(b);
    for (const u of [0.25, 0.5, 0.75]) p = Math.max(p, Math.abs(b + 0.5 * u * (d - a + u * (2 * a - 5 * b + 4 * d - e + u * (3 * (b - d) + e - a)))));
    if (p > top) need[i] = Math.min(need[i]!, top / p);
  }
  // The least gain needed in the next 3 ms, then averaged over 3 ms: down in time, with no corner in it.
  const least = new Float32Array(n), q: number[] = []; let head = 0;
  for (let i = n - 1; i >= 0; i--) { while (q.length > head && need[q[q.length - 1]!]! >= need[i]!) q.pop(); q.push(i); while (q[head]! > i + ahead) head++; least[i] = need[q[head]!]!; }
  let g = 1, sum = ahead; const past = new Float32Array(ahead).fill(1);
  for (let i = 0; i < n; i++) { g = Math.min(least[i]!, g + (1 - g) * back); sum += g - past[i % ahead]!; past[i % ahead] = g; const k = Math.min(1, sum / ahead); t.L[i]! *= k; t.R[i]! *= k; }
}
/** The last step: `lufs` loud, no peak over `ceiling` dB (squeezing the sound into a film can add 2 back), faded at the very end, and written to `file`. Answers how loud it came out. */
export function master(file: string, mix: Tape, { lufs, ceiling = -3 }: { lufs: number; ceiling?: number }): number {
  mix.ride((t) => Math.min(1, t / 0.004, (mix.seconds - t) / 0.25));
  let push = db(lufs - loudness(mix)), done = mix;
  // Holding the peaks down costs a little loudness, so it is asked for again.
  for (let k = 0; k < 4; k++) { done = mix.copy(push); limit(done, ceiling); push *= db(lufs - loudness(done)); }
  saveWav(file, done.L, done.R, SR);
  return loudness(done);
}
