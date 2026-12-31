// The amp page's audio thread: whatever comes in (the riff or a guitar) through
// the rig (src/amp/live.ts), out to both speakers (two sides after a stereo slot) through a limiter at −1 dBFS,
// with a meter report to the page 30 times a second. Split across threads (ring.ts),
// it plays the rig's first part and the speakers get the last part's blocks back.
import { chainLoads } from "./live.ts";
import { Head, REPORT_EVERY } from "./ring.ts";
import type { FromAmp, ToAmp } from "./messages.ts";

declare const sampleRate: number;
declare class AudioWorkletProcessor { readonly port: MessagePort }
declare function registerProcessor(name: string, ctor: unknown): void;

class AmpProcessor extends AudioWorkletProcessor {
  private head = new Head(sampleRate);
  private input = new Float32Array(128);
  private inputR = new Float32Array(128);
  private done = false;
  private busyMs = 0;
  private frames = 0;
  private peak = 0;
  /** The settings version `peak` was played with: a new one starts the peak afresh, so no report mixes two. */
  private peakV = 0;

  constructor() {
    super();
    // Knob drags send many; only the newest is applied, at the start of the next block.
    this.port.onmessage = (e: MessageEvent<ToAmp>) => {
      const m = e.data;
      if (m.t === "stop") this.done = true; else if (m.t === "set") this.head.set(m); else if (m.t === "scope") this.head.scope.aim(m.at); else this.head.connect(m.rings);
    };
  }

  process(inputs: Float32Array[][], outputs: Float32Array[][]): boolean {
    if (this.done) return false;
    const t0 = Date.now();
    const [left, right] = outputs[0];
    const n = left.length;
    if (this.input.length < n) { this.input = new Float32Array(n); this.inputR = new Float32Array(n); }
    const src = inputs[0]?.[0], srcR = inputs[0]?.[1];
    if (src) this.input.set(src.subarray(0, n)); else this.input.fill(0, 0, n);
    if (srcR) this.inputR.set(srcR.subarray(0, n));
    const blockPeak = this.head.play(this.input, left, right, n, srcR && this.inputR);
    if (this.head.heard !== this.peakV) { this.peakV = this.head.heard; this.peak = blockPeak; } else this.peak = Math.max(this.peak, blockPeak);
    // Date.now() ticks in whole milliseconds, but summed over a report it averages out.
    this.busyMs += Date.now() - t0;
    this.frames += n;
    if (this.frames >= REPORT_EVERY * sampleRate) {
      const rig = this.head.wet > 0 ? this.head.live?.rig : null, ms = (this.frames / sampleRate) * 1000;
      // Each board slot's share, while the rig is all on this thread (split, the threads' loads say it).
      const where = this.head.cuts.length ? undefined : this.head.live?.where, loads = rig?.loads();
      const msg: FromAmp = {
        t: "meter",
        levels: rig ? rig.levels() : [],
        out: this.peak,
        v: this.peakV,
        load: this.busyMs / ms,
        ...(loads && where ? { slots: chainLoads(loads, where, ms) } : {}),
        misses: this.head.live?.rig.misses ?? 0,
        work: rig ? rig.work() : [],
        late: this.head.late,
        ...this.head.scope.report(rig),
      };
      this.port.postMessage(msg);
      this.frames = 0; this.busyMs = 0; this.peak = 0;
    }
    return true;
  }
}

registerProcessor("q-amp", AmpProcessor);
