// Every default instrument plays the same line, to judge them side by side: short notes down the octaves, long notes
// down the octaves, the long notes again sliding (GLIDE), then a run up the scale. Each is played as a track in the
// desk is, through the mix chain and Space. Writes <out>/<slug>.wav and prints what each measures, one JSON a line.
// bun apps/fm-daw/scripts/audition.ts <out dir> [--shard i/n] [sound name...]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { P } from "../src/engine/params.ts";
import { renderProject } from "../src/engine/offline.ts";
import { TsEngine } from "../src/engine/engine.ts";
import { WARMTH } from "../src/engine/warmth.ts";
import { encodeWav } from "../src/engine/wav.ts";
import { demoProject } from "../src/presets.ts";
import type { Note, Project } from "../src/project.ts";
import { SOUNDS, type Sound } from "../src/sounds.ts";

const SR = 48000, MASTER = 0.5, TRACK = 6;
const args = process.argv.slice(2), sh = args.indexOf("--shard");
const [shard, shards] = sh >= 0 ? args.splice(sh, 2)[1].split("/").map(Number) : [0, 1];
const [out, ...only] = args;
if (!out) { console.error("usage: audition.ts <out dir> [--shard i/n] [sound name...]"); process.exit(1); }
mkdirSync(out, { recursive: true });

/** The highest of the three octaves each plays: its own range, not a middle C for all. */
const TOP: Partial<Record<string, number>> = { "French horns": 72, "Low brass": 60, Glockenspiel: 96, "Nylon guitar": 76, "Steel guitar": 76 };
const topOf = (s: Sound) => TOP[s.name] ?? (s.group === "Bass" ? 60 : 84);
const SLIDE = 0.09;
/** The line, in beats at 120 (half a second each), and where each part starts. */
export const PARTS = { short: 0, long: 4.5, slide: 12.5, run: 20.5 } as const;
function line(top: number): Note[] {
  const n = (s: number, l: number, m: number, v: number): Note => ({ s, l, m, v }), octaves = [top, top - 12, top - 24], low = top - 24;
  return [
    ...octaves.flatMap((m, o) => [0.65, 0.8, 1].map((v, i) => n(PARTS.short + o * 1.25 + i * 0.375, 0.2, m, v))),
    ...octaves.map((m, o) => n(PARTS.long + o * 2.5, 2.3, m, [0.75, 0.85, 1][o])),
    ...octaves.map((m, o) => n(PARTS.slide + o * 2.5, 2.45, m, [0.75, 0.85, 1][o])),
    ...[0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23].map((k, i) => n(PARTS.run + i * 0.1875, 0.2, low + k, 0.6 + i * 0.025)),
    n(PARTS.run + 14 * 0.1875, 3, top, 1),
  ];
}
function alone(s: Sound): Project {
  const p = demoProject(), own = s.params[P.GLIDE];
  const track = { params: s.params.map((v, i) => (i === P.PAN ? 0 : v)), notes: line(topOf(s)), solo: true, mute: false,
    auto: [{ i: P.GLIDE, pts: [[0, own], [PARTS.slide + 0.5, own], [PARTS.slide + 0.51, Math.max(own, SLIDE)], [PARTS.run - 0.02, Math.max(own, SLIDE)], [PARTS.run - 0.01, own]] as [number, number][] }] };
  return { ...p, bars: 8, bpm: 120, swing: 0, warmth: WARMTH, tracks: p.tracks.map((t, i) => (i === TRACK ? { ...t, ...track } : { ...t, solo: false, notes: [] })) };
}
const db = (x: number) => Math.round(20 * Math.log10(x + 1e-9) * 10) / 10;
const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");

const wanted = SOUNDS.filter((s) => !only.length || only.includes(s.name)).filter((_, i) => i % shards === shard);
for (const s of wanted) {
  const a = renderProject(new TsEngine(SR), alone(s), SR, 14.5, MASTER);
  await Bun.write(join(out, `${slug(s.name)}.wav`), encodeWav(a, SR));
  const wave: number[] = []; // the shape to draw: 240 peaks
  const step = Math.floor(a.length / 240);
  let peak = 0, e = 0;
  for (let k = 0; k < 240; k++) { let m = 0; for (let i = k * step; i < (k + 1) * step; i++) { m = Math.max(m, Math.abs(a[i])); e += a[i] * a[i]; } wave.push(Math.round(m * 100) / 100); peak = Math.max(peak, m); }
  console.log(JSON.stringify({ name: s.name, group: s.group, file: slug(s.name), top: topOf(s), peak: db(peak), rms: db(Math.sqrt(e / a.length)), wave }));
}
