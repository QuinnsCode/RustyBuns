// A trailer score's last step (apps/*/trailer/score.ts): the mix softly clipped, its peak brought to -1 dB, and written as
// a 16-bit stereo WAV. Answers the peak before that, to see how hard the mix was driven.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname } from "node:path";

export function writeWav(file: string, L: Float32Array, R: Float32Array, rate = 48000): number {
  const n = L.length;
  let peak = 0;
  for (let i = 0; i < n; i++) { L[i] = Math.tanh(L[i]! * 1.2); R[i] = Math.tanh(R[i]! * 1.2); peak = Math.max(peak, Math.abs(L[i]!), Math.abs(R[i]!)); }
  const norm = 0.89 / (peak || 1), buf = Buffer.alloc(44 + n * 4);
  buf.write("RIFF", 0); buf.writeUInt32LE(36 + n * 4, 4); buf.write("WAVEfmt ", 8); buf.writeUInt32LE(16, 16); buf.writeUInt16LE(1, 20); buf.writeUInt16LE(2, 22);
  buf.writeUInt32LE(rate, 24); buf.writeUInt32LE(rate * 4, 28); buf.writeUInt16LE(4, 32); buf.writeUInt16LE(16, 34); buf.write("data", 36); buf.writeUInt32LE(n * 4, 40);
  for (let i = 0; i < n; i++) { buf.writeInt16LE(Math.round(L[i]! * norm * 32767), 44 + i * 4); buf.writeInt16LE(Math.round(R[i]! * norm * 32767), 46 + i * 4); }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, buf);
  return peak;
}
