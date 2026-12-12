// The recorded instruments the sampler plays (#7998), and the shape their files come in. A library is a set of zones:
// one recording per root note, loudness layer and take. The files are not in the repo or the bundle: they sit in the
// `fm-daw-samples` bucket and the Worker serves them at /samples/<library>/<file> (src/worker.ts), so a page fetches
// only what it plays. scripts/grand-samples.ts makes them from the source recordings; SAMPLES.md says whose they are
// and under what licence.
import { Bad } from "@rustybuns/util/guard";

/** One loudness layer: the hardest velocity (0..1) it plays, and the source take of each of its alternates. */
export interface Layer { top: number; takes: string[] }

export interface Library {
  id: string;
  name: string;
  /** The recorded notes (MIDI). A key plays the nearest one, retuned. */
  roots: number[];
  layers: Layer[];
  /** Seconds kept of each root's recording: the lowest root's, then the highest's, straight between (the last half second fades). */
  keep: [number, number];
  /** Make-up gain: the recordings keep headroom, so this brings them up to the bank's other sounds. */
  gain: number;
  /** Who made it, under what licence, and where it came from (what SAMPLES.md also says). */
  credit: string;
}

const NAMES = ["C", "C#", "D", "D#", "E", "F", "F#", "G", "G#", "A", "A#", "B"];
/** A MIDI note as the source library spells it: 21 is A0, 60 is C4, 63 is D#4. */
export const noteName = (m: number) => `${NAMES[m % 12]}${Math.floor(m / 12) - 1}`;

/**
 * The Salamander Grand Piano V3 (Alexander Holm, CC BY 3.0): a grand piano recorded in minor thirds from A0 to C8 at 16
 * loudnesses. Three of them are kept as layers, each with two neighbouring loudnesses as alternate takes, so a key hit
 * twice at the same strength doesn't play the same recording twice.
 */
export const GRAND: Library = {
  id: "grand",
  name: "Grand piano",
  roots: Array.from({ length: 30 }, (_, i) => 21 + 3 * i),
  layers: [
    { top: 0.45, takes: ["v4", "v5"] },
    { top: 0.78, takes: ["v10", "v11"] },
    { top: 1, takes: ["v15", "v16"] },
  ],
  keep: [6, 1.5],
  gain: 2,
  credit: "Salamander Grand Piano V3 by Alexander Holm, CC BY 3.0 (creativecommons.org/licenses/by/3.0), from github.com/sfzinstruments/SalamanderGrandPiano, trimmed and converted to 16-bit WAV",
};

export const LIBRARIES: Record<string, Library> = { grand: GRAND };

/** One zone of a library: which recording, as the bucket names it. */
export interface ZoneRef { root: number; layer: number; take: number; file: string }

/** Seconds kept of `root`'s recording. */
export function keepSeconds(lib: Library, root: number): number {
  const lo = lib.roots[0] ?? root, hi = lib.roots[lib.roots.length - 1] ?? root;
  const x = hi > lo ? (root - lo) / (hi - lo) : 0;
  return lib.keep[0] + (lib.keep[1] - lib.keep[0]) * x;
}

/**
 * Every zone, in the order a page fetches them: the first take of the middle layer across the keyboard first (so
 * every key sounds soonest), then the loud and soft layers, then the alternates.
 */
export function zones(lib: Library): ZoneRef[] {
  const mid = Math.floor(lib.layers.length / 2);
  const order = [mid, ...lib.layers.map((_, i) => i).filter((i) => i !== mid).reverse()];
  const takes = Math.max(...lib.layers.map((l) => l.takes.length));
  const out: ZoneRef[] = [];
  for (let take = 0; take < takes; take++)
    for (const layer of order)
      for (const root of lib.roots)
        if (lib.layers[layer]!.takes[take]) out.push({ root, layer, take, file: `${noteName(root).replace("#", "s")}-${layer}-${take}.wav` });
  return out;
}

/** The localStorage key that points this browser at another address for the files (a check, or dev without the bucket). */
export const SAMPLES_AT = "fm-daw:samples";

/** Where the Worker serves a zone's file. */
export const zoneUrl = (lib: Library, z: ZoneRef) => `/samples/${lib.id}/${z.file}`;

/** A zone's recording: 16-bit samples, one array per side (a mono file has the same array twice). */
export interface Pcm { rate: number; left: Int16Array; right: Int16Array }

/** A 16-bit PCM WAV (mono or stereo, what scripts/grand-samples.ts writes), or Bad. */
export function parseWav(bytes: ArrayBufferLike): Pcm {
  const v = new DataView(bytes);
  const tag = (o: number) => (o + 4 <= bytes.byteLength ? String.fromCharCode(v.getUint8(o), v.getUint8(o + 1), v.getUint8(o + 2), v.getUint8(o + 3)) : "");
  if (tag(0) !== "RIFF" || tag(8) !== "WAVE") throw new Bad("a WAV file");
  let at = 12, rate = 0, channels = 0;
  while (at + 8 <= bytes.byteLength) {
    const id = tag(at), size = v.getUint32(at + 4, true), body = at + 8;
    if (id === "fmt ") {
      if (size < 16 || v.getUint16(body, true) !== 1 || v.getUint16(body + 14, true) !== 16) throw new Bad("16-bit PCM");
      channels = v.getUint16(body + 2, true);
      rate = v.getUint32(body + 4, true);
      if (channels < 1 || channels > 2 || rate < 8000 || rate > 192000) throw new Bad("mono or stereo at a usual rate");
    } else if (id === "data") {
      if (!channels) throw new Bad("a format before the samples");
      const frames = Math.floor(Math.min(size, bytes.byteLength - body) / (2 * channels));
      const left = new Int16Array(frames), right = channels === 2 ? new Int16Array(frames) : left;
      for (let f = 0; f < frames; f++) {
        left[f] = v.getInt16(body + f * 2 * channels, true);
        if (channels === 2) right[f] = v.getInt16(body + f * 4 + 2, true);
      }
      return { rate, left, right };
    }
    at = body + size + (size & 1);
  }
  throw new Bad("samples in the file");
}
