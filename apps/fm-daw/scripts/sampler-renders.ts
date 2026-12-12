// Before-and-after renders for #7998: the same piano parts played by the bank's FM keys (before) and by the sampled
// grand piano (after), each alone on the demo's chord track, down the same strip and the same mix chain (Warmth on).
// The piano's files come from scripts/grand-samples.ts. Writes <out>/<part>--<voice>.wav and prints what each measures.
// bun apps/fm-daw/scripts/sampler-renders.ts <samples dir (holding grand/)> <out dir>
import { mkdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { SOUNDS } from "../src/sounds.ts";
import { demoProject } from "../src/presets.ts";
import type { Note, Project } from "../src/project.ts";
import { TsEngine } from "../src/engine/engine.ts";
import { pluginScore, renderProject } from "../src/engine/offline.ts";
import { encodeWav } from "../src/engine/wav.ts";
import { GRAND, parseWav, zones } from "../src/sampler/library.ts";
import { samplerCore } from "../src/sampler/core.ts";
import type { TrackPlugin } from "../src/plugin-track.ts";

const SR = 48000, MASTER = 0.5, LEVEL = 0.7;   // the desk's bounce level; the sampler's Level as it starts
const [dir, out] = process.argv.slice(2);
if (!dir || !out) { console.error("usage: sampler-renders.ts <samples dir> <out dir>"); process.exit(1); }
mkdirSync(out, { recursive: true });

const n = (s: number, l: number, m: number, v: number): Note => ({ s, l, m, v });
const CHORDS: [number, number[]][] = [[0, [60, 64, 67]], [4, [57, 60, 64]], [8, [53, 57, 60]], [12, [55, 59, 62]]];
const PARTS: Record<string, { bpm: number; bars: number; notes: Note[] }> = {
  // a ballad: left-hand octaves and chords, a right-hand tune with repeated notes (the alternate takes) and a soft-to-hard swell
  ballad: { bpm: 76, bars: 4, notes: [
    ...[[0, 36], [4, 33], [8, 29], [12, 31]].flatMap(([s, m]) => [n(s!, 3.8, m!, 0.7), n(s!, 3.8, m! + 12, 0.55)]),
    ...CHORDS.flatMap(([s, ms]) => ms.map((m) => n(s + 1, 2.8, m, 0.4))),
    ...[[0, 76, 0.5], [1, 76, 0.55], [1.5, 77, 0.6], [2, 79, 0.75], [4, 81, 0.8], [5, 79, 0.6], [6, 76, 0.5], [8, 77, 0.45], [9, 77, 0.5], [9.5, 76, 0.55], [10, 74, 0.6], [12, 74, 0.7], [13, 79, 0.85], [14, 83, 0.95], [15, 84, 1]]
      .map(([s, m, v]) => n(s!, 0.95, m!, v!)),
  ] },
  // one key, C4, from a whisper to as hard as it goes: the three loudness layers, each hit twice (both takes)
  loudness: { bpm: 120, bars: 3, notes: [0.15, 0.15, 0.35, 0.35, 0.55, 0.55, 0.7, 0.7, 0.85, 0.85, 1, 1].map((v, i) => n(i, 0.9, 60, v)) },
  // the range: a C in every octave, bottom to top
  range: { bpm: 100, bars: 2, notes: [24, 36, 48, 60, 72, 84, 96, 108].map((m, i) => n(i, 0.9, m, 0.7)) },
};

const SYNTH = 6;   // the demo's chord track
const GRAND_PLUG: TrackPlugin = { path: "builtin:grand", web: true, index: 0, name: "Grand piano (sampled)", values: [] };
function project(part: (typeof PARTS)[string], params: number[], plugin?: TrackPlugin): Project {
  const p = demoProject();
  return { ...p, bpm: part.bpm, bars: part.bars, swing: 0, tracks: p.tracks.map((t, i) => (i === SYNTH ? { ...t, params: params.slice(), notes: part.notes, solo: true, mute: false, auto: [], ...(plugin ? { plugin } : {}) } : { ...t, solo: false })) };
}

const loaded = zones(GRAND).map((z) => ({ z, pcm: parseWav(new Uint8Array(readFileSync(join(dir, GRAND.id, z.file))).buffer) }));
/** The piano playing a plugin track's score, as the web plugin does: interleaved stereo, `frames` long. */
function grand(events: ReturnType<typeof pluginScore> extends Map<number, infer E> ? E : never, frames: number): Float32Array {
  const v = samplerCore(SR, GRAND.layers.map((l) => l.top), GRAND.gain);
  for (const { z, pcm } of loaded) v.add({ root: z.root, layer: z.layer, take: z.take, rate: pcm.rate, left: pcm.left, right: pcm.right });
  const l = new Float32Array(frames), r = new Float32Array(frames), out = new Float32Array(2 * frames);
  let at = 0;
  const upTo = (f: number) => { if (f > at) { v.render(l, r, at, f); at = f; } };
  for (const e of events) {
    upTo(Math.min(frames, e.at ?? 0));
    if (e.t === "on") v.noteOn(e.key, e.vel); else if (e.t === "off") v.noteOff(e.key);
  }
  upTo(frames);
  for (let f = 0; f < frames; f++) { out[2 * f] = l[f]! * LEVEL; out[2 * f + 1] = r[f]! * LEVEL; }
  return out;
}

function measure(st: Float32Array) {
  let peak = 0, e = 0;
  for (let i = 0; i < st.length; i++) { peak = Math.max(peak, Math.abs(st[i]!)); e += st[i]! ** 2; }
  return { peak: peak.toFixed(2), rms: `${(10 * Math.log10(e / st.length + 1e-18)).toFixed(1)} dB` };
}

const before = ["FM electric piano", "Tine piano"].map((name) => SOUNDS.find((s) => s.name === name)!);
for (const [name, part] of Object.entries(PARTS)) {
  const seconds = (part.bars * 4 * 60) / part.bpm + 2.5, frames = Math.round(seconds * SR);
  for (const s of before) {
    const a = renderProject(new TsEngine(SR), project(part, s.params), SR, seconds, MASTER);
    await Bun.write(join(out, `${name}--${s.name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.wav`), encodeWav(a, SR));
    console.log(name.padEnd(9), s.name.padEnd(18), JSON.stringify(measure(a)));
  }
  // the sampled piano on the same track: its strip is the bank's piano's (level, pan, send)
  const p = project(part, before[0]!.params, GRAND_PLUG), score = pluginScore(p, SR, frames);
  const a = renderProject(new TsEngine(SR), p, SR, seconds, MASTER, undefined, (t) => grand(score.get(t) ?? [], frames));
  await Bun.write(join(out, `${name}--grand-piano.wav`), encodeWav(a, SR));
  console.log(name.padEnd(9), "Grand piano".padEnd(18), JSON.stringify(measure(a)));
}
