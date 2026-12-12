// Before-and-after renders for #7985: every sound in the bank plays a short phrase for its kind (bass line, chords,
// melody, stabs) alone, and the demo groove plays whole, once dry (Warmth 0, as before) and once through the mix
// chain (Warmth at its default). Writes <out>/<name>--dry.wav and --warm.wav and prints what each measures.
// bun apps/fm-daw/scripts/instrument-renders.ts <out dir> [sound name...]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { SOUNDS, type Sound } from "../src/sounds.ts";
import { demoProject } from "../src/presets.ts";
import type { Note, Project } from "../src/project.ts";
import { TsEngine } from "../src/engine/engine.ts";
import { renderProject } from "../src/engine/offline.ts";
import { WARMTH } from "../src/engine/warmth.ts";
import { encodeWav } from "../src/engine/wav.ts";

const SR = 48000, MASTER = 0.5; // the level a bounce from the desk renders at
const [out, ...only] = process.argv.slice(2);
if (!out) { console.error("usage: instrument-renders.ts <out dir> [sound name...]"); process.exit(1); }
mkdirSync(out, { recursive: true });

const n = (s: number, l: number, m: number, v: number): Note => ({ s, l, m, v });
const chord = (s: number, l: number, ms: number[], v: number) => ms.map((m) => n(s, l, m, v));
/** Two bars a kind, velocities spread so velocity-to-tone is heard. */
function phrase(group: Sound["group"]): Note[] {
  switch (group) {
    case "Bass": return [[0, 36, 1], [0.75, 36, 0.5], [1.5, 43, 0.8], [2, 41, 0.6], [3, 39, 0.9], [4, 36, 1], [5, 48, 0.55], [5.5, 46, 0.7], [6, 43, 0.85], [7, 41, 0.6]]
      .map(([s, m, v]) => n(s, 0.45, m, v));
    case "Lead": return [[0, 72, 0.9, 0.5], [0.5, 74, 0.6, 0.5], [1, 76, 1, 1], [2, 79, 0.7, 0.5], [2.5, 76, 0.5, 0.5], [3, 74, 0.8, 1], [4, 72, 1, 1.5], [6, 67, 0.6, 1.5]]
      .map(([s, m, v, l]) => n(s, l, m, v));
    case "Minimal": return [0, 0.75, 1.5, 2.5, 3, 4, 4.75, 5.5, 6.5, 7].map((s, i) => chord(s, 0.2, [60, 63, 67], i % 3 ? 0.55 : 1)).flat();
    default: return [...chord(0, 1.9, [60, 64, 67], 0.9), ...chord(2, 1.9, [57, 60, 64], 0.55), ...chord(4, 1.9, [53, 57, 60], 1), ...chord(6, 1.9, [55, 59, 62], 0.45)];
  }
}

const SYNTH = 6; // the demo's chord track
function alone(s: Sound): Project {
  const p = demoProject();
  return { ...p, bars: 2, swing: 0, tracks: p.tracks.map((t, i) => (i === SYNTH ? { ...t, params: s.params.slice(), notes: phrase(s.group), solo: true, mute: false, auto: [] } : { ...t, solo: false })) };
}

function measure(st: Float32Array) {
  let peak = 0, e = 0, side = 0;
  for (let i = 0; i < st.length; i += 2) {
    const l = st[i], r = st[i + 1];
    peak = Math.max(peak, Math.abs(l), Math.abs(r)); e += (l * l + r * r) / 2; side += ((l - r) / 2) ** 2;
  }
  const db = (x: number) => (20 * Math.log10(Math.sqrt(x / (st.length / 2)) + 1e-9)).toFixed(1);
  return { peak: peak.toFixed(2), rms: `${db(e)} dB`, side: `${db(side)} dB` };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
const jobs: [string, Project][] = [["Demo groove", { ...demoProject(), swing: 0 }], ...SOUNDS.map((s): [string, Project] => [s.name, alone(s)])];
for (const [name, p] of jobs) {
  if (only.length && !only.includes(name)) continue;
  const seconds = (p.bars * 4 * 60) / p.bpm + 2;
  for (const [tag, warmth] of [["dry", 0], ["warm", WARMTH]] as const) {
    const a = renderProject(new TsEngine(SR), { ...p, warmth }, SR, seconds, MASTER);
    await Bun.write(join(out, `${slug(name)}--${tag}.wav`), encodeWav(a, SR));
    console.log(name.padEnd(18), tag.padEnd(5), JSON.stringify(measure(a)));
  }
}
