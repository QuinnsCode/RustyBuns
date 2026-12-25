// The Sound and mixing figures' song (#8185): the desk's own demo beat, two bars, each part rendered on its own by the
// desk's engine (the bounce path), so what a lesson mixes is what /desk opens on. Runs in mix-worker.ts.
import { TsEngine } from "../../engine/engine.ts";
import { renderProject } from "../../engine/offline.ts";
import { P } from "../../engine/params.ts";
import { demoProject } from "../../presets.ts";
import { loopBeats } from "../../project.ts";
import { PARTS, RATE, type PartId, type Stems } from "./mix-maths.ts";

/** Frames blended at the seam. */
const SEAM = 960;
/**
 * One part, one loop. It plays twice and the second time round is kept, so the first beat has the last one's tails; the
 * loop's first few milliseconds blend from what would have come next, so it joins without a click. The bass, keys and
 * pad sit in the middle (a lesson pans them); the drums keep the song's own places. No reverb.
 */
export function bakePart(id: PartId): Float32Array<ArrayBuffer> {
  const base = demoProject(), part = PARTS.find((p) => p.id === id)!, mine: readonly number[] = part.tracks;
  const tracks = base.tracks.map((t, i) => ({ ...t, solo: false, mute: !mine.includes(i), params: id === "drums" ? t.params : t.params.map((v, k) => (k === P.PAN ? 0 : v)) }));
  const frames = Math.round((loopBeats(base) * 60 * RATE) / base.bpm);
  const twice = renderProject(new TsEngine(RATE), { ...base, space: 0, tracks }, RATE, (frames * 2 + SEAM) / RATE, 0.5);
  const out = new Float32Array(twice.subarray(frames * 2, frames * 4));
  for (let i = 0; i < SEAM * 2; i++) { const w = Math.floor(i / 2) / SEAM; out[i] = out[i]! * w + (twice[frames * 4 + i] ?? 0) * (1 - w); }
  return out;
}
export const bakeSong = (): Stems => ({ drums: bakePart("drums"), bass: bakePart("bass"), keys: bakePart("keys"), pad: bakePart("pad") });
