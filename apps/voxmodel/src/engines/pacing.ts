// Pacing sketch: a free engine with no model, so the web demo works for anyone. Each syllable is a soft hum and each
// punctuation mark is a pause of the length a reader would give it, so "in, and out..." and "in... and out." sound
// as different as they read. It's a ruler for the rhythm, not a voice. Pure TypeScript: runs in the Worker and on Bun.
import { EngineError, type Audio, type VoxEngine } from "./types.ts";

const RATE = 16000;

/** Pause after each mark, in ms. Longest match first, so "..." isn't read as three full stops. */
const MARKS: [string, number][] = [["...", 900], ["…", 900], [" - ", 400], ["—", 400], ["–", 400], [".", 550], ["?", 550], ["!", 550], [":", 400], [";", 350], [",", 250]];

const VOICES = [
  { id: "slow", label: "Slow and low (trance)", syllable: 240, gap: 40, hz: 150, stretch: 1.35 },
  { id: "even", label: "Even (reading)", syllable: 170, gap: 30, hz: 190, stretch: 1 },
];

type Step = { hum: number; hz: number } | { rest: number };

/** The text as hums and rests, in ms. */
function steps(text: string, v: (typeof VOICES)[number]): Step[] {
  const out: Step[] = [];
  let i = 0, sentence = 0;
  while (i < text.length) {
    const mark = MARKS.find(([m]) => text.startsWith(m, i));
    if (mark) {
      out.push({ rest: mark[1] * v.stretch });
      if (".?!…".includes(mark[0][0]!)) sentence = 0;
      i += mark[0].length;
      continue;
    }
    const word = /^[\p{L}\p{N}']+/u.exec(text.slice(i))?.[0];
    if (!word) { i++; continue; }
    const syllables = Math.max(1, word.toLowerCase().match(/[aeiouy]+/g)?.length ?? 1);
    for (let s = 0; s < syllables; s++) {
      // A sentence falls gently as it goes, like a voice settling.
      out.push({ hum: v.syllable, hz: v.hz * Math.max(0.8, 1 - sentence * 0.012) }, { rest: v.gap });
      sentence++;
    }
    out.push({ rest: v.gap * 2 });
    i += word.length;
  }
  return out;
}

/** 16-bit mono PCM in a WAV file. */
export function wav(samples: Float32Array, rate = RATE): Uint8Array<ArrayBuffer> {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const d = new DataView(buf);
  const ascii = (at: number, s: string) => { for (let k = 0; k < s.length; k++) d.setUint8(at + k, s.charCodeAt(k)); };
  ascii(0, "RIFF"); d.setUint32(4, 36 + samples.length * 2, true); ascii(8, "WAVE");
  ascii(12, "fmt "); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 1, true);
  d.setUint32(24, rate, true); d.setUint32(28, rate * 2, true); d.setUint16(32, 2, true); d.setUint16(34, 16, true);
  ascii(36, "data"); d.setUint32(40, samples.length * 2, true);
  for (let k = 0; k < samples.length; k++) d.setInt16(44 + k * 2, Math.round(Math.max(-1, Math.min(1, samples[k]!)) * 32767), true);
  return new Uint8Array(buf);
}

export const pacing: VoxEngine = {
  id: "pacing",
  label: "Pacing sketch (no model)",
  async info() {
    return { id: pacing.id, label: pacing.label, ready: true, voices: VOICES.map(({ id, label }) => ({ id, label })) };
  },
  async render(text, voice) {
    const v = VOICES.find((x) => x.id === voice);
    if (!v) throw new EngineError(`Pacing sketch has no voice "${voice}".`, 400);
    const plan = steps(text, v);
    const total = plan.reduce((n, s) => n + Math.round((("hum" in s ? s.hum : s.rest) * RATE) / 1000), 0);
    const out = new Float32Array(total);
    let at = 0;
    for (const s of plan) {
      const n = Math.round((("hum" in s ? s.hum : s.rest) * RATE) / 1000);
      if ("hum" in s) {
        for (let k = 0; k < n; k++) {
          const env = Math.sin((Math.PI * k) / n); // soft in, soft out: no clicks
          const t = k / RATE;
          out[at + k] = 0.35 * env * (Math.sin(2 * Math.PI * s.hz * t) + 0.3 * Math.sin(4 * Math.PI * s.hz * t));
        }
      }
      at += n;
    }
    return { bytes: wav(out), type: "audio/wav" } satisfies Audio;
  },
};
