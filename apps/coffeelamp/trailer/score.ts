// The trailer's score, made from code: slow lush pads that glide from chord to chord through a filter that breathes open and
// shut, a shimmer an octave up once the cream blooms, and a heartbeat of bass under it all. Writes out/score.wav (48 kHz
// stereo). Its timeline is timeline.ts, shared with the film, so the picture and the music change together.
import { mkdirSync, writeFileSync } from "node:fs";
import { TIMELINE as T } from "./timeline.ts";

const SR = 48000, N = Math.ceil(T.length * SR);
const L = new Float32Array(N), R = new Float32Array(N); // the dry mix
const sendL = new Float32Array(N), sendR = new Float32Array(N); // what goes to the reverb
const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** One band-limited saw (polyBLEP): no harsh aliasing on the high partials. */
const blep = (p: number, dt: number) => p < dt ? (p /= dt, p + p - p * p - 1) : p > 1 - dt ? (p = (p - 1) / dt, p * p + p + p + 1) : 0;
/** A two-pole lowpass (the trapezoidal state-variable filter): stays stable while its cutoff moves every block. */
class Lowpass {
  ic1 = 0; ic2 = 0; a1 = 0; a2 = 0; a3 = 0;
  set(fc: number, q: number) { const g = Math.tan(Math.PI * Math.min(fc, SR * .45) / SR), k = 1 / q; this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2; }
  run(x: number) { const v3 = x - this.ic2, v1 = this.a1 * this.ic1 + this.a2 * v3, v2 = this.ic2 + this.a2 * this.ic1 + this.a3 * v3; this.ic1 = 2 * v1 - this.ic1; this.ic2 = 2 * v2 - this.ic2; return v2; }
}

// The beats: the heart starts after the fade-in and stops as the title lands; the pads breathe in under each beat.
const beat = 60 / T.bpm;
const beats: number[] = [];
for (let b = T.heartIn; b < T.heartOut; b += beat) beats.push(b);
const chordAt = (t: number) => T.chords[Math.min(T.chords.length - 1, Math.floor(t / (beat * T.beatsPerChord)))]!;
const bassAt = (t: number) => { const bar = beat * T.beatsPerChord, c = chordAt(t), half = (t % bar) >= bar / 2 ? 1 : 0; return c.bass[Math.min(half, c.bass.length - 1)]!; };

// --- Pads: four voices, five detuned saws each spread across the stereo field, gliding to each new chord's notes.
{
  const detune = [-12, -5, 0, 6, 11], pan = [-.85, -.4, 0, .45, .85];
  const phase = Array.from({ length: 4 }, () => detune.map(() => Math.random()));
  const freq = chordAt(0).pad.map(hz);
  const fl = new Lowpass(), fr = new Lowpass();
  const glide = 1 - Math.exp(-1 / (SR * .9)); // about a second to slide into the next chord
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    if (i % 64 === 0) {
      // The filter breathes: shut and dark to open, wide open as the cream blooms, half closed for the title; a slow wave on top.
      const open = 260 + 500 * smooth(0, 7, t) + 1500 * smooth(T.bloom[0], T.bloom[1], t) - 1100 * smooth(T.bloom[1] + 2, T.title, t);
      const lfo = 1 + .28 * Math.sin(t * 2 * Math.PI / 7.3) + .12 * Math.sin(t * 2 * Math.PI / 2.9 + 1);
      fl.set(open * lfo, .95); fr.set(open * lfo * 1.06, .95);
    }
    const want = chordAt(t).pad;
    let l = 0, r = 0;
    for (let v = 0; v < 4; v++) {
      freq[v]! += (hz(want[v]!) - freq[v]!) * glide;
      for (let d = 0; d < 5; d++) {
        const f = freq[v]! * 2 ** (detune[d]! / 1200), dt = f / SR;
        let p = phase[v]![d]! + dt; if (p >= 1) p -= 1; phase[v]![d] = p;
        const s = 2 * p - 1 - blep(p, dt), w = .5 + .5 * pan[d]!;
        l += s * (1 - w); r += s * w;
      }
    }
    // Under each heartbeat the pads dip a little and swell back: the pulse moves through the whole sound.
    let duck = 0; for (const b of beats) if (t >= b && t < b + 1) { duck = Math.max(duck, Math.exp(-(t - b) * 3.5)); }
    const amp = .055 * smooth(0, 6, t) * (1 - smooth(T.length - 5, T.length, t)) * (1 - .3 * duck);
    const yl = fl.run(l) * amp, yr = fr.run(r) * amp;
    L[i]! += yl * .7; R[i]! += yr * .7; sendL[i]! += yl * .8; sendR[i]! += yr * .8;
  }
}

// --- Shimmer: soft sines an octave above the top two pad notes, in once the cream blooms, trembling slowly, mostly reverb.
{
  const ph = [0, 0, 0, 0];
  for (let i = 0; i < N; i++) {
    const t = i / SR, c = chordAt(t).pad;
    const amp = .02 * smooth(T.bloom[0], T.bloom[0] + 6, t) * (1 - smooth(T.length - 6, T.length, t));
    if (amp === 0) continue;
    const notes = [c[2]! + 12, c[3]! + 12, c[3]! + 19, c[1]! + 24];
    let l = 0, r = 0;
    notes.forEach((m, k) => {
      ph[k] = (ph[k]! + hz(m) / SR) % 1;
      const s = Math.sin(2 * Math.PI * ph[k]!) * (.6 + .4 * Math.sin(t * (1.1 + k * .37) + k * 2)) * (k > 1 ? .5 : 1);
      if (k % 2) r += s; else l += s;
    });
    L[i]! += l * amp * .3; R[i]! += r * amp * .3; sendL[i]! += l * amp; sendR[i]! += r * amp;
  }
}

// --- Steam: breathy filtered noise, barely there, rising and falling like slow breathing.
{
  const bl = new Lowpass(), br = new Lowpass(); let hl = 0, hr = 0;
  for (let i = 0; i < N; i++) {
    const t = i / SR;
    if (i % 64 === 0) { const f = 900 + 500 * Math.sin(t * .4); bl.set(f, 1.4); br.set(f * 1.1, 1.4); }
    const nl = Math.random() * 2 - 1, nr = Math.random() * 2 - 1;
    const ll = bl.run(nl), rr = br.run(nr); const yl = ll - hl, yr = rr - hr; hl += (ll - hl) * .02; hr += (rr - hr) * .02;
    const amp = .012 * (.5 + .5 * Math.sin(t * 2 * Math.PI / 9)) * smooth(2, 10, t) * (1 - smooth(T.length - 6, T.length, t));
    L[i]! += yl * amp; R[i]! += yr * amp; sendL[i]! += yl * amp * 1.5; sendR[i]! += yr * amp * 1.5;
  }
}

// --- The heartbeat: lub, then a softer dub. A low sine that drops in pitch onto the chord's root, warmed by a little drive.
for (const b of beats) {
  const root = hz(bassAt(b));
  for (const [at, gain] of [[b, 1], [b + .29, .6]] as const) {
    let ph = 0;
    for (let i = Math.floor(at * SR), end = Math.min(N, i + SR * .9); i < end; i++) {
      const tt = i / SR - at;
      ph += root * (1 + 1.2 * Math.exp(-tt * 28)) / SR;
      const env = (1 - Math.exp(-tt * 260)) * Math.exp(-tt * 5.2);
      const s = Math.tanh(1.8 * (Math.sin(2 * Math.PI * ph) + .25 * Math.sin(4 * Math.PI * ph))) * env * gain * .32;
      L[i]! += s; R[i]! += s; sendL[i]! += s * .12; sendR[i]! += s * .12;
    }
  }
}

// --- The room: an eight-line feedback delay network, about seven seconds to die away, darker as it goes.
{
  const lens = [2333, 2801, 3203, 3739, 4127, 4703, 5281, 5857].map((n) => Math.round(n * 1.35));
  const lines = lens.map((n) => new Float32Array(n)), pos = lens.map(() => 0), damp = lens.map(() => 0);
  const gain = lens.map((n) => 10 ** (-3 * n / (SR * 7)));
  const pre = Math.round(SR * .045); const out = new Float32Array(8);
  for (let i = 0; i < N; i++) {
    const inL = i >= pre ? sendL[i - pre]! : 0, inR = i >= pre ? sendR[i - pre]! : 0;
    for (let k = 0; k < 8; k++) { const y = lines[k]![pos[k]!]!; damp[k] = damp[k]! + (y - damp[k]!) * .45; out[k] = damp[k]! * gain[k]!; }
    // A fast Hadamard mix: every line feeds every other.
    for (let h = 1; h < 8; h <<= 1) for (let k = 0; k < 8; k += h << 1) for (let j = k; j < k + h; j++) { const a = out[j]!, c = out[j + h]!; out[j] = a + c; out[j + h] = a - c; }
    let wl = 0, wr = 0;
    for (let k = 0; k < 8; k++) {
      const v = out[k]! / Math.SQRT2 / 2 + (k % 2 ? inR : inL) * (k < 4 ? 1 : -1);
      lines[k]![pos[k]!] = v; pos[k] = (pos[k]! + 1) % lens[k]!;
      if (k % 2) wr += damp[k]!; else wl += damp[k]!;
    }
    L[i]! += wl * .35; R[i]! += wr * .35;
  }
}

// --- Master: a soft clip, the peak to -1 dB, and 16-bit WAV out.
let peak = 0;
for (let i = 0; i < N; i++) { L[i] = Math.tanh(L[i]! * 1.2); R[i] = Math.tanh(R[i]! * 1.2); peak = Math.max(peak, Math.abs(L[i]!), Math.abs(R[i]!)); }
const norm = .89 / peak, buf = Buffer.alloc(44 + N * 4);
buf.write("RIFF", 0); buf.writeUInt32LE(36 + N * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
buf.writeUInt32LE(SR, 24); buf.writeUInt32LE(SR * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(N * 4, 40);
for (let i = 0; i < N; i++) { buf.writeInt16LE(Math.round(L[i]! * norm * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(R[i]! * norm * 32767), 46 + i * 4); }
mkdirSync(`${import.meta.dir}/out`, { recursive: true });
writeFileSync(`${import.meta.dir}/out/score.wav`, buf);
console.log(`score.wav: ${T.length}s, peak before normalising ${peak.toFixed(2)}`);
