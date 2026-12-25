// The blown brass voice (params.ts MODE 4). native/crates/fm_daw/src/brass.rs mirrors it line for line.
// Lips buzz: one sharp puff of air a wave, a wavetable of up to 130 harmonics. The bell keeps its own favourite
// pitches whatever note is played, so its resonances are fixed filters and a slide moves through them. Blown harder,
// the air in the tube steepens and the top wakes up, always a moment after the note does; breath comes through in
// puffs, once a wave. A section is up to four players on one note, apart by how fast they beat together (Hz, not
// cents: cents shimmer slowly down low and turn to a nervous wobble up high), one of them an octave down.
const TAU = 2 * Math.PI;
const WAVE = 1024, COUNTS = [130, 96, 72, 48, 36, 27, 20, 15, 11, 8, 6, 4, 3, 2, 1], TOP_HZ = 11000;
/** The resonances of a trumpet, a horn and low brass: Hz, half-width in Hz, level; and what gets through between them. */
const BELL_HZ = [[560, 1250, 2450, 4200], [380, 750, 1900, 4200], [230, 520, 1050, 2100]];
const BELL_WIDE = [[320, 480, 700, 1300], [260, 330, 800, 1300], [170, 260, 450, 800]];
const BELL_GAIN = [[0.5, 1.25, 0.7, 0.25], [1.1, 0.9, 0.3, 0], [1, 1.2, 0.8, 0.45]];
const BELL_BASE = [0.34, 0.5, 0.7];
/** How far the buzz opens: its low-pass at the softest, Hz, and how many times higher at the hardest; and each one's darkness. */
const CUT_LOW = [420, 260, 130], CUT_SPAN = [13, 9.5, 17], DARK = [1, 0.8, 1];
// Loudness made even: one over the tone's RMS, by pitch (every 3 semitones from midi 20) and by how open it is.
const EVEN_F = 34, EVEN_B = 20, EVEN_MIDI = 20;
/** The side players' beats against the lead, a second: they never line up, so the section never pulses. */
const BEATS = [0, 0.7, -1.1], SIDE = 0.6;
/** One voice's state: 4 phases, attack, glow, drift, rough, air x2, the low-pass x2, the bell x8. */
export const BRASS_Z = 20;
/** One track's bell: 4 resonances of [a1, a2, a3, gain]. */
export const BRASS_K = 16;

const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
/** Which two of the three bells `kind` (0 trumpet, 0.5 horn, 1 low brass) sits between, and how far. */
const lower = (kind: number) => (kind >= 0.5 ? 1 : 0);
const between = (xs: number[], kind: number) => { const i = lower(kind); return lerp(xs[i], xs[i + 1], kind * 2 - i); };

/** The buzz at each harmonic count, the same at every sample rate. */
const SRC = new Float64Array(COUNTS.length * WAVE);
/** The loudness tables by their top frequency: the same at every rate past 24.4 kHz. */
const EVENS = new Map<number, Float64Array>();
function source() {
  if (SRC[0] !== 0) return;
  for (let c = 0; c < COUNTS.length; c++) for (let n = 1; n <= COUNTS[c]; n++) {
    const amp = Math.pow(n, -0.35), turn = Math.floor(WAVE * (0.25 + (0.012 * n * n) / (1 + n * 0.16)));
    for (let i = 0; i < WAVE; i++) SRC[c * WAVE + i] += amp * Math.sin((TAU * ((i * n + turn) % WAVE)) / WAVE);
  }
}
function evenTable(limit: number): Float64Array {
  const had = EVENS.get(limit);
  if (had) return had;
  const out = new Float64Array(3 * EVEN_F * EVEN_B);
  for (let kind = 0; kind < 3; kind++) for (let fi = 0; fi < EVEN_F; fi++) {
    const f = 440 * Math.pow(2, (EVEN_MIDI + fi * 3 - 69) / 12), top = Math.max(1, Math.min(COUNTS[0], Math.floor(limit / f)));
    for (let b = 0; b < EVEN_B; b++) {
      const hard = b / (EVEN_B - 1), cut = CUT_LOW[kind] * Math.pow(CUT_SPAN[kind], hard), shape = Math.min(1, 0.15 + hard * 1.7);
      let power = 0;
      for (let n = 1; n <= top; n++) {
        const h = n * f;
        let bell = BELL_BASE[kind];
        for (let i = 0; i < 4; i++) { const d = (h - BELL_HZ[kind][i]) / BELL_WIDE[kind][i]; bell += BELL_GAIN[kind][i] * Math.exp(-d * d); }
        const amp = ((bell * shape + 1 - shape) / (1 + (h / cut) * (h / cut))) * Math.pow(n, -0.35);
        power += amp * amp;
      }
      out[(kind * EVEN_F + fi) * EVEN_B + b] = 1 / Math.sqrt(power / 2);
    }
  }
  EVENS.set(limit, out);
  return out;
}

export class Brass {
  private readonly even: Float64Array;
  private readonly limit: number;

  constructor(private readonly sr: number) {
    this.limit = Math.min(TOP_HZ, sr * 0.45);
    source();
    this.even = evenTable(this.limit);
  }

  /** A track's bell, from a trumpet (0) through a horn (0.5) to low brass (1). */
  tune(kind: number, out: Float64Array, at: number) {
    const l = lower(kind), u = kind * 2 - l;
    for (let i = 0; i < 4; i++) {
      const f = lerp(BELL_HZ[l][i], BELL_HZ[l + 1][i], u), k = (1.18 * lerp(BELL_WIDE[l][i], BELL_WIDE[l + 1][i], u)) / f;
      const g = Math.tan((Math.PI * f) / this.sr), a1 = 1 / (1 + g * (g + k)), o = at + i * 4;
      out[o] = a1; out[o + 1] = g * a1; out[o + 2] = g * g * a1; out[o + 3] = k * lerp(BELL_GAIN[l][i], BELL_GAIN[l + 1][i], u);
    }
  }

  private evenAt(f: number, hard: number, kind: number): number {
    const x = Math.min(Math.max((69 + 12 * Math.log2(f / 440) - EVEN_MIDI) / 3, 0), EVEN_F - 1.001), y = Math.min(hard * (EVEN_B - 1), EVEN_B - 1.001);
    const xi = Math.floor(x), yi = Math.floor(y), u = x - xi, v = y - yi;
    const at = (k: number) => {
      const o = (k * EVEN_F + xi) * EVEN_B + yi, e = this.even;
      return lerp(lerp(e[o], e[o + 1], v), lerp(e[o + EVEN_B], e[o + EVEN_B + 1], v), u);
    };
    const l = lower(kind);
    return lerp(at(l), at(l + 1), kind * 2 - l);
  }

  /** One player's buzz at `f` Hz, their phase kept in z[o]. */
  private buzz(z: Float64Array, o: number, f: number): number {
    let c = 0;
    while (c < COUNTS.length - 1 && COUNTS[c] * f > this.limit) c++;
    const x = z[o] * WAVE, i = Math.floor(x), w = x - i, a = SRC[c * WAVE + (i & (WAVE - 1))], b = SRC[c * WAVE + ((i + 1) & (WAVE - 1))];
    const q = z[o] + f / this.sr; z[o] = q - Math.floor(q);
    return a + (b - a) * w;
  }

  /**
   * One sample. `f` the note's pitch now (Hz), `loud` its envelope, `x` how hard it's blown (0..1), `lag` how fast the
   * buzz follows, `settle` 1 at the front of the note falling to 0, `wob` the vibrato (-1..1), `hiss` white noise;
   * `section` 0 a soloist to 1 a wide section (0.5 as real players sit), `low` the octave-down player, `air` breath.
   */
  step(z: Float64Array, o: number, bell: Float64Array, bo: number, f: number, loud: number, x: number, lag: number, settle: number,
    wob: number, hiss: number, kind: number, section: number, low: number, air: number, tone: number): number {
    z[o + 6] += hiss * 0.45 - z[o + 6] * 0.0012;
    z[o + 7] += (hiss * 0.5 - z[o + 7]) * 0.012;
    const base = Math.max(f * Math.pow(2, (z[o + 6] * 0.22) / 1200), 8);
    const bright = (0.2 + 0.8 * Math.pow(x, 1.3)) * between(DARK, kind);
    z[o + 5] += (bright * Math.pow(loud, 1.7) - z[o + 5]) * lag; // the brightness trails the loudness
    const hard = Math.min(Math.max(z[o + 5] * 1.02 + wob * 0.035 + z[o + 7] * 0.5 * (0.5 + 0.5 * x), 0), 1);
    const side = SIDE * Math.min(1, section * 2);
    const ev = this.evenAt(base, hard, kind);
    let s = this.buzz(z, o, base);
    if (side > 0) for (let i = 1; i < 3; i++) s += this.buzz(z, o + i, Math.max(base + BEATS[i] * section * 2, 8)) * side;
    s *= ev;
    if (low > 0) s += this.buzz(z, o + 3, base * 0.5) * this.evenAt(base * 0.5, hard, kind) * low;
    s /= Math.sqrt(1 + 2 * side * side + low * low);
    // the steepening buzz: a critically damped low-pass that opens
    const cut = Math.min(between(CUT_LOW, kind) * Math.pow(between(CUT_SPAN, kind), hard), this.sr * 0.45);
    const g = Math.tan((Math.PI * cut) / this.sr), a1 = 1 / (1 + g * (g + 2)), a2 = g * a1, a3 = g * a2;
    const v3 = s - z[o + 11], v1 = a1 * z[o + 10] + a2 * v3, v2 = z[o + 11] + a2 * z[o + 10] + a3 * v3;
    z[o + 10] = 2 * v1 - z[o + 10]; z[o + 11] = 2 * v2 - z[o + 11];
    // the bell
    let ring = 0;
    for (let i = 0; i < 4; i++) {
      const c = bo + i * 4, q = o + 12 + i * 2;
      const u3 = v2 - z[q + 1], u1 = bell[c] * z[q] + bell[c + 1] * u3, u2 = z[q + 1] + bell[c + 1] * z[q] + bell[c + 2] * u3;
      z[q] = 2 * u1 - z[q]; z[q + 1] = 2 * u2 - z[q + 1];
      ring += u1 * bell[c + 3];
    }
    const shape = Math.min(1, 0.15 + hard * 1.7);
    const y = v2 * (between(BELL_BASE, kind) * shape + 1 - shape) + ring * shape;
    z[o + 8] += (hiss - z[o + 8]) * (0.2 + 0.44 * tone);
    z[o + 9] += (z[o + 8] - z[o + 9]) * 0.09;
    const puff = (z[o + 8] - z[o + 9]) * air * (0.04 + 0.05 * settle + 0.045 * Math.max(0, y));
    return loud * ((y + 0.12 * y * y - 0.12) * (1 + z[o + 7] * 0.7 * x) * 0.42 + puff);
  }
}
