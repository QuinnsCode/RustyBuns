// The Quantum to stage trailer's score (#7534) as a WAV: `bun apps/fm-daw/scripts/trailer-score.ts <out|in> <file.wav>`.
// The cut's project (src/tour/trailer/score.ts) played offline by fm-daw's own TS engine (renderProject), brought up to
// -1 dB at its loudest and faded out over its last 2 s. scripts/zoom-trailer.ts runs it before it shoots the picture.
import { writeFileSync } from "node:fs";
import { TsEngine } from "../src/engine/engine.ts";
import { renderProject } from "../src/engine/offline.ts";
import { encodeWav } from "../src/engine/wav.ts";
import { CUTS, cutSeconds } from "../src/tour/trailer/scenes.ts";
import { score } from "../src/tour/trailer/score.ts";

const SR = 48000, id = process.argv[2], file = process.argv[3];
const cut = id === "out" || id === "in" ? CUTS[id] : undefined;
if (!cut || !file) { console.error("usage: bun apps/fm-daw/scripts/trailer-score.ts <out|in> <file.wav>"); process.exit(2); }
const secs = cutSeconds(cut), out = renderProject(new TsEngine(SR), score(cut), SR, secs, 0.5);
let peak = 0;
for (const x of out) peak = Math.max(peak, Math.abs(x));
const k = peak > 0 ? 0.89 / peak : 1, frames = out.length >> 1, fade = 2 * SR;
for (let f = 0; f < frames; f++) {
  const g = k * Math.min(1, (frames - f) / fade);
  out[f * 2]! *= g; out[f * 2 + 1]! *= g;
}
writeFileSync(file, encodeWav(out, SR));
console.log(`score ${cut.id}: ${secs.toFixed(1)} s, engine peak ${peak.toFixed(2)} → ${file}`);
