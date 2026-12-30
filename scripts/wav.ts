// A trailer score's last step (apps/*/trailer/score.ts): a 16-bit stereo WAV.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

/** The mix softly clipped and its peak brought to -1 dB, then saved. Answers the peak before that, to see how hard the mix was driven. */
export function writeWav(file: string, L: Float32Array, R: Float32Array, rate = 48000): number {
  const n = L.length;
  let peak = 0;
  for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i]! * 1.2); R[i] = Math.tanh(R[i]! * 1.2); peak = Math.max(peak, Math.abs(L[i]!), Math.abs(R[i]!)); }
  const norm = 0.89 / (peak || 1);
  saveWav(file, L.map((x) => x * norm), R.map((x) => x * norm), rate);
  return peak;
}

/** The mix as it is, for one that is already mastered (studio.ts). */
export function saveWav(file: string, L: Float32Array, R: Float32Array, rate = 48000): void {
  const n = L.length, buf = Buffer.alloc(44 + n * 4), whole = (x: number) => Math.round(Math.max(-1, Math.min(1, x)) * 32767);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(whole(L[i]!), 44 + i * 4); buf.writeInt16LE(whole(R[i]!), 46 + i * 4); }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, buf);
}
