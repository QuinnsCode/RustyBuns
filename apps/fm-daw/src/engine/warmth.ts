// Warmth: the mix chain on the master (#7985), so the desk's voices stop sounding dry and plain. One knob, four stages:
//
// 1. Room: a small room (a 4-line feedback delay network with damping, after two allpasses that blur the input) fed
//    by each track's SEND, so every instrument stands in the room as far as its own send puts it. Space, after this,
//    is the big hall and the echo on the same sends.
// 2. Tape: a soft, slightly lopsided saturator (tanh around a small bias, scaled to unity for quiet signals): even
//    and odd harmonics on loud notes, quiet ones go through as they were. A DC blocker takes off what the bias adds.
// 3. Width: the side signal above ~180 Hz comes up, below it goes towards mono, so the low end stays tight.
// 4. Glue: a gentle bus compressor (soft knee, ~2:1, slow attack so the hits keep their front) with a little makeup.
//
// It runs in TypeScript after either engine and before Squash and Space (worklet and bounce alike), so the Rust/TS
// parity of the engine itself is untouched, and ends in its own peak limiter and clamp at CEILING. 0 is off and
// costs nothing. No allocation in process().
import { CEILING } from "./params.ts";

/** The amount a new project (or a stored one from before Warmth) starts on. */
export const WARMTH = 0.5;

// room: delay lengths (ms), reverb time, wet level at amount 1
const FDN_MS = [29.7, 37.1, 41.9, 47.3];
const AP_MS = [[3.1, 7.9], [4.3, 6.7]];
const AP_G = 0.6;
const RT60 = 0.55;
const ROOM_DAMP = 0.4;
const ROOM_WET = 0.9;
const ROOM_HP_HZ = 120;
// tape: drive and blend at amount 1, the bias that makes it lopsided
const DRIVE = 2;
const BIAS = 0.12;
// width
const WIDTH_HZ = 180;
const WIDE = 0.5;
// glue: threshold (dBFS), ratio and makeup (dB) at amount 1, knee (dB), times (s)
const THRESHOLD = -24;
const RATIO = 2;
const KNEE = 8;
const MAKEUP = 3;
const ATTACK = 0.025;
const RELEASE = 0.3;
const DETECT = 0.005;

export class Warmth {
  private amount = 0;
  private amountNow = 0;
  private readonly lines: Float64Array[] = [];
  private readonly idx = new Int32Array(4);
  private readonly fb = new Float64Array(4);
  private readonly lp = new Float64Array(4);
  private readonly mix = new Float64Array(4);
  private readonly ap: Float64Array[] = [];
  private readonly apIdx = new Int32Array(4);
  private hpL = 0; private hpR = 0; private hpXL = 0; private hpXR = 0;
  private readonly hpA: number;
  private dcL = 0; private dcR = 0; private dcXL = 0; private dcXR = 0;
  private readonly dcA: number;
  private sideLp = 0;
  private readonly sideA: number;
  private env = 0; private gr = 0;
  private readonly detA: number; private readonly atkA: number; private readonly relA: number;
  private limEnv = 0; private readonly limRel: number;

  constructor(sampleRate: number) {
    for (const ms of FDN_MS) {
      const n = Math.max(1, Math.round((ms / 1000) * sampleRate));
      this.lines.push(new Float64Array(n));
    }
    this.lines.forEach((l, i) => { this.fb[i] = Math.pow(10, (-3 * l.length) / (RT60 * sampleRate)); });
    for (const side of AP_MS) for (const ms of side) this.ap.push(new Float64Array(Math.max(1, Math.round((ms / 1000) * sampleRate))));
    this.hpA = Math.exp((-2 * Math.PI * ROOM_HP_HZ) / sampleRate);
    this.dcA = Math.exp((-2 * Math.PI * 10) / sampleRate);
    this.sideA = 1 - Math.exp((-2 * Math.PI * WIDTH_HZ) / sampleRate);
    this.detA = 1 - Math.exp(-1 / (DETECT * sampleRate));
    this.atkA = 1 - Math.exp(-1 / (ATTACK * sampleRate));
    this.relA = 1 - Math.exp(-1 / (RELEASE * sampleRate));
    this.limRel = Math.exp(-1 / (0.1 * sampleRate));
  }

  /** 0 is off, 1 the most. */
  setAmount(a: number) { this.amount = Number.isFinite(a) ? Math.min(Math.max(a, 0), 1) : 0; }

  reset() {
    for (const l of this.lines) l.fill(0);
    for (const a of this.ap) a.fill(0);
    this.lp.fill(0);
    this.hpL = 0; this.hpR = 0; this.hpXL = 0; this.hpXR = 0;
    this.dcL = 0; this.dcR = 0; this.dcXL = 0; this.dcXR = 0;
    this.sideLp = 0; this.env = 0; this.gr = 0; this.limEnv = 0;
  }

  private allpass(i: number, v: number): number {
    const line = this.ap[i], j = this.apIdx[i], b = line[j];
    const y = b - AP_G * v;
    line[j] = v + AP_G * y;
    this.apIdx[i] = j + 1 === line.length ? 0 : j + 1;
    return y;
  }

  /** Warms interleaved stereo `buf` in place; `send` (interleaved stereo, the tracks' SEND bus) feeds the room. */
  process(buf: Float32Array, send: Float32Array, frames: number) {
    const n = Math.min(frames, buf.length >> 1, send.length >> 1);
    if (this.amount === 0 && this.amountNow < 1e-4) { this.amountNow = 0; return; }
    const lines = this.lines, idx = this.idx, lp = this.lp, fb = this.fb;
    for (let f = 0; f < n; f++) {
      this.amountNow += (this.amount - this.amountNow) * 0.0005;
      const a = this.amountNow;
      let l = buf[f * 2], r = buf[f * 2 + 1];
      // 1. room on the send
      const sl = send[f * 2], sr = send[f * 2 + 1];
      this.hpL = this.hpA * (this.hpL + sl - this.hpXL); this.hpXL = sl;
      this.hpR = this.hpA * (this.hpR + sr - this.hpXR); this.hpXR = sr;
      const il = this.allpass(1, this.allpass(0, this.hpL)), ir = this.allpass(3, this.allpass(2, this.hpR));
      const y0 = lines[0][idx[0]], y1 = lines[1][idx[1]], y2 = lines[2][idx[2]], y3 = lines[3][idx[3]];
      // Hadamard mix: energy kept, every line feeds every other
      const m0 = (y0 + y1 + y2 + y3) * 0.5, m1 = (y0 - y1 + y2 - y3) * 0.5;
      const m2 = (y0 + y1 - y2 - y3) * 0.5, m3 = (y0 - y1 - y2 + y3) * 0.5;
      const mix = this.mix; mix[0] = m0; mix[1] = m1; mix[2] = m2; mix[3] = m3;
      for (let k = 0; k < 4; k++) {
        lp[k] = mix[k] * (1 - ROOM_DAMP) + lp[k] * ROOM_DAMP;
        lines[k][idx[k]] = lp[k] * fb[k] + (k & 1 ? ir : il) * 0.5;
        idx[k] = idx[k] + 1 === lines[k].length ? 0 : idx[k] + 1;
      }
      const g = ROOM_WET * a;
      l += (y0 + y2) * g; r += (y1 + y3) * g;
      // 2. tape
      const k = 1 + (DRIVE - 1) * a, tk = Math.tanh(k * BIAS), slope = k * (1 - tk * tk);
      const tl = (Math.tanh(k * (l + BIAS)) - tk) / slope, tr = (Math.tanh(k * (r + BIAS)) - tk) / slope;
      l += (tl - l) * a; r += (tr - r) * a;
      this.dcL = this.dcA * (this.dcL + l - this.dcXL); this.dcXL = l; l = this.dcL;
      this.dcR = this.dcA * (this.dcR + r - this.dcXR); this.dcXR = r; r = this.dcR;
      // 3. width
      const mid = (l + r) * 0.5, side = (l - r) * 0.5;
      this.sideLp += (side - this.sideLp) * this.sideA;
      const s2 = this.sideLp * (1 - a) + (side - this.sideLp) * (1 + WIDE * a);
      l = mid + s2; r = mid - s2;
      // 4. glue
      const pk = Math.max(Math.abs(l), Math.abs(r));
      this.env += (pk - this.env) * this.detA;
      const db = 20 * Math.log10(this.env + 1e-9), over = db - THRESHOLD, ratio = 1 + (RATIO - 1) * a;
      let want = 0;
      if (over > KNEE / 2) want = over * (1 - 1 / ratio);
      else if (over > -KNEE / 2) want = ((over + KNEE / 2) ** 2 / (2 * KNEE)) * (1 - 1 / ratio);
      this.gr += (want - this.gr) * (want > this.gr ? this.atkA : this.relA);
      const gain = Math.pow(10, (MAKEUP * a - this.gr) / 20);
      l *= gain; r *= gain;
      if (!Number.isFinite(l) || !Number.isFinite(r)) { this.reset(); l = 0; r = 0; }
      const p2 = Math.max(Math.abs(l), Math.abs(r));
      this.limEnv = p2 > this.limEnv ? p2 : p2 + (this.limEnv - p2) * this.limRel;
      const lim = this.limEnv > CEILING ? CEILING / this.limEnv : 1;
      buf[f * 2] = Math.min(Math.max(l * lim, -CEILING), CEILING);
      buf[f * 2 + 1] = Math.min(Math.max(r * lim, -CEILING), CEILING);
    }
  }
}
