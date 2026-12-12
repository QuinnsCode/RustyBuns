// Renders every drum kit's hits (and the 808 basses) to one-shot WAVs through the TS engine, and prints what each
// measures: its pitch once the hit settles, how long until it's 60 dB down, and where its brightness sits.
// bun apps/fm-daw/scripts/drum-samples.ts <out dir> [kit name...]
import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { KITS } from "../src/drums.ts";
import { SOUNDS } from "../src/sounds.ts";
import { TsEngine } from "../src/engine/engine.ts";
import { NPARAMS } from "../src/engine/params.ts";
import { encodeWav } from "../src/engine/wav.ts";

const SR = 48000, SECONDS = 2.5, HOLD = 0.125, BLOCK = 128;
const [out, ...only] = process.argv.slice(2);
if (!out) { console.error("usage: drum-samples.ts <out dir> [kit name...]"); process.exit(1); }
mkdirSync(out, { recursive: true });

function render(params: number[], midi: number, hold = HOLD): Float32Array {
  const e = new TsEngine(SR);
  for (let i = 0; i < NPARAMS; i++) e.setParam(0, i, params[i]);
  e.setParam(0, 32, 0); // centre: a one-shot is mono
  e.setParam(0, 47, 0); // and dry
  e.setMaster(1);
  const warm = new Float32Array(SR * 2); e.render(warm, SR / 4); // the track's gain glides up from 0 first
  const frames = SECONDS * SR, buf = new Float32Array(frames * 2), chunk = new Float32Array(BLOCK * 2);
  e.noteOn(0, 1, midi, 1);
  for (let f = 0; f < frames; f += BLOCK) {
    if (f <= hold * SR && f + BLOCK > hold * SR) e.noteOff(0, 1);
    e.render(chunk, BLOCK);
    buf.set(chunk.subarray(0, Math.min(BLOCK, frames - f) * 2), f * 2);
  }
  let end = frames; // trim the silence
  while (end > 0 && Math.abs(buf[end * 2 - 2]) < 1e-4) end--;
  return buf.slice(0, Math.min(frames, end + SR * 0.01) * 2);
}

function measure(st: Float32Array) {
  const n = st.length / 2, x = new Float32Array(n);
  for (let i = 0; i < n; i++) x[i] = st[i * 2];
  let peak = 0; for (const v of x) peak = Math.max(peak, Math.abs(v));
  let t60 = 0; for (let i = n - 1; i >= 0; i--) if (Math.abs(x[i]) > peak / 1000) { t60 = i / SR; break; }
  // pitch from rising zero crossings 40 to 140 ms in
  const a = Math.floor(0.04 * SR), b = Math.min(n, Math.floor(0.14 * SR));
  let first = -1, last = -1, count = 0;
  for (let i = a + 1; i < b; i++) if (x[i - 1] < 0 && x[i] >= 0) { if (first < 0) first = i; last = i; count++; }
  const f0 = count > 1 ? ((count - 1) * SR) / (last - first) : 0;
  // spectral centroid of the first 85 ms (Hann-windowed naive DFT, 4096 points)
  const N = 4096; let num = 0, den = 0;
  for (let k = 1; k < N / 2; k++) {
    let re = 0, im = 0;
    for (let i = 0; i < Math.min(N, n); i++) {
      const w = (2 * Math.PI * k * i) / N, h = x[i] * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / N));
      re += h * Math.cos(w); im -= h * Math.sin(w);
    }
    const m = Math.hypot(re, im); num += m * (k * SR) / N; den += m;
  }
  return { peak: peak.toFixed(2), t60: `${(t60 * 1000).toFixed(0)}ms`, f0: `${f0.toFixed(0)}Hz`, centroid: `${(num / den).toFixed(0)}Hz` };
}

const slug = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, "-");
for (const kit of KITS) {
  if (only.length && !only.includes(kit.name)) continue;
  for (const dr of kit.drums) {
    const a = render(dr.params, dr.root);
    await Bun.write(join(out, `${slug(kit.name)}--${slug(dr.name)}.wav`), encodeWav(a, SR));
    console.log(kit.name.padEnd(10), dr.name.padEnd(14), JSON.stringify(measure(a)));
  }
}
for (const s of SOUNDS.filter((s) => s.name.startsWith("808"))) {
  const a = render(s.params, 36, 0.6); // C2 held for a beat at 100 BPM
  await Bun.write(join(out, `sound--${slug(s.name)}.wav`), encodeWav(a, SR));
  console.log("sound".padEnd(10), s.name.padEnd(14), JSON.stringify(measure(a)));
}
