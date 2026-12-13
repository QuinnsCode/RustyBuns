// The sampler's voices (#7998): a key plays the recording of the nearest root at its loudness layer, retuned by
// playback speed, and a key hit again at that layer plays the other take. The web plugin (src/wam/sampler.ts) runs
// this on the audio thread and the renders (scripts/sampler-renders.ts) run it in Bun, so it's one function that
// uses nothing from outside itself: the WAM SDK sends it to the audio thread as text.

/** One recording, as the voices hold it: 16-bit samples, one array per side. */
export interface Zone { root: number; layer: number; take: number; rate: number; left: Int16Array; right: Int16Array }

export interface SamplerVoices {
  /** A recording arrived: keys play it from now on. */
  add(z: Zone): void;
  /** Zones held. */
  readonly size: number;
  noteOn(key: number, vel: number): void;
  noteOff(key: number): void;
  allOff(): void;
  /** Adds frames `start`..`end` of every sounding voice into `l` and `r`. */
  render(l: Float32Array, r: Float32Array, start: number, end: number): void;
  /** Voices sounding. */
  readonly playing: number;
}

/**
 * The voices at output rate `rate`. `tops` is each layer's hardest velocity (0..1), softest layer first. A key plays the
 * nearest root that has anything yet, at the nearest layer it has (so a page still fetching sounds from the first file).
 * `gain` lifts a library recorded with headroom to the level of the bank's other sounds.
 */
export const samplerCore = (rate: number, tops: number[], gain = 1): SamplerVoices => {
  const MAX = 48;           // voices at once: the oldest goes first
  const RELEASE = 0.25;     // a key let go: the damper's fall, in seconds to -60 dB
  const RESTRIKE = 0.04;    // the same key struck again while ringing: the old note gets out of the way this fast
  const STEAL = 0.005;      // a voice taken for a new note
  const S = gain / 32768;   // 16-bit to -1..1, and the library's make-up gain
  const fall = (s: number) => Math.exp(Math.log(0.001) / Math.max(1, s * rate));
  const kRelease = fall(RELEASE), kRestrike = fall(RESTRIKE), kSteal = fall(STEAL);
  interface Voice { key: number; z: Zone; pos: number; step: number; gain: number; env: number; k: number; held: boolean }
  const byRoot = new Map<number, Zone[]>();
  const last = new Map<string, number>();
  let roots: number[] = [], count = 0, voices: Voice[] = [];
  const layerOf = (vel: number) => { const i = tops.findIndex((t) => vel <= t); return i < 0 ? tops.length - 1 : i; };

  function pick(key: number, layer: number): Zone | null {
    // nearest root, then nearest layer, then the take not played last time at that root and layer
    const near = roots.slice().sort((a, b) => Math.abs(a - key) - Math.abs(b - key) || a - b);
    for (const root of near) {
      const all = byRoot.get(root)!;
      const layers = [...new Set(all.map((z) => z.layer))].sort((a, b) => Math.abs(a - layer) - Math.abs(b - layer) || b - a);
      const at = layers[0];
      if (at === undefined) continue;
      const takes = all.filter((z) => z.layer === at).sort((a, b) => a.take - b.take);
      const id = `${root}:${at}`, prev = last.get(id) ?? -1;
      const z = takes.find((t) => t.take > prev) ?? takes[0]!;
      last.set(id, z.take);
      return z;
    }
    return null;
  }

  return {
    add(z) {
      const all = byRoot.get(z.root) ?? [];
      const i = all.findIndex((x) => x.layer === z.layer && x.take === z.take);
      if (i >= 0) all[i] = z; else { all.push(z); count++; }
      byRoot.set(z.root, all);
      roots = [...byRoot.keys()];
    },
    get size() { return count; },
    get playing() { return voices.length; },
    noteOn(key, vel) {
      const v = Math.max(0, Math.min(1, vel)), layer = layerOf(v), z = pick(key, layer);
      if (!z) return;
      for (const o of voices) if (o.key === key && o.held) { o.held = false; o.k = kRestrike; }
      if (voices.length >= MAX) {
        const old = voices.find((o) => !o.held) ?? voices[0]!;
        old.held = false; old.k = kSteal;
      }
      // within a layer the strength still counts: its softest hit at 55%, its hardest at full
      const lo = layer > 0 ? tops[layer - 1]! : 0, hi = tops[layer]!;
      const gain = 0.55 + 0.45 * (hi > lo ? Math.max(0, Math.min(1, (v - lo) / (hi - lo))) : 1);
      voices.push({ key, z, pos: 0, step: 2 ** ((key - z.root) / 12) * (z.rate / rate), gain, env: 1, k: 1, held: true });
    },
    noteOff(key) { for (const o of voices) if (o.key === key && o.held) { o.held = false; o.k = kRelease; } },
    allOff() { for (const o of voices) if (o.held) { o.held = false; o.k = kRelease; } },
    render(l, r, start, end) {
      for (const o of voices) {
        const L = o.z.left, R = o.z.right, n = L.length;
        for (let f = start; f < end; f++) {
          const i = o.pos | 0;
          if (i + 2 >= n || o.env < 1e-4) { o.env = 0; break; }
          const t = o.pos - i, g = o.gain * o.env * S;
          // 4-point Hermite between samples i and i+1: no zipper on a retuned note
          const a0 = i > 0 ? L[i - 1]! : L[i]!, a1 = L[i]!, a2 = L[i + 1]!, a3 = L[i + 2]!;
          const b0 = i > 0 ? R[i - 1]! : R[i]!, b1 = R[i]!, b2 = R[i + 1]!, b3 = R[i + 2]!;
          l[f] += g * (a1 + 0.5 * t * (a2 - a0 + t * (2 * a0 - 5 * a1 + 4 * a2 - a3 + t * (3 * (a1 - a2) + a3 - a0))));
          r[f] += g * (b1 + 0.5 * t * (b2 - b0 + t * (2 * b0 - 5 * b1 + 4 * b2 - b3 + t * (3 * (b1 - b2) + b3 - b0))));
          o.pos += o.step;
          o.env *= o.k;
        }
      }
      if (voices.some((o) => o.env === 0)) voices = voices.filter((o) => o.env > 0);
    },
  };
};
