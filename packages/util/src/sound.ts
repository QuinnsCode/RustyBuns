// Game sound effects as plain data: a swept tone, a burst of noise, or both. No files to load and nothing to license.
// `effects()` is one game's player: it opens the sound card once, and can go half deaf after a blast. `place` turns
// where a sound is into how loud it is and which side it is on. Lifted from Git Recon, which still plays all of its
// guns and blasts through it. The card: ../pieces/sound.md.
import { clamp } from "./index.ts";

export interface Effect {
  /** A tone sweeping from one pitch to another, in Hz. */
  tone?: { wave: OscillatorType; from: number; to: number };
  /** A burst of noise through a band-pass at this frequency, in Hz. */
  noise?: number;
  seconds: number;
  /** 0 to 1, before distance. */
  volume: number;
}

/** Quieter than this isn't worth a voice. */
export const SILENT = 0.02;
const OPEN = 20000, DEAF = 350;

export interface Effects {
  /** Opens the sound card before it is wanted: it holds the page up for 80 to 100 ms, a hitch if the first shot asks. */
  wake(): void;
  /** Plays one: `vol` 0..1 scales it (by distance), `pan` -1..1 puts it left or right. `inHead` (ringing ears) is not muffled. */
  play(e: Effect, vol?: number, pan?: number, inHead?: boolean): void;
  /** 0: hearing fine. 1: half deaf, everything dull and far away. */
  muffle(k: number): void;
}

/** One game's effects. Nothing opens until `wake` or the first `play`, which a browser allows only after a press. */
export function effects(): Effects {
  let ctx: AudioContext | null = null, out: BiquadFilterNode | null = null;
  const ac = () => (ctx ??= new AudioContext());
  /** Everything plays through one low-pass, wide open until a blast leaves you deaf. */
  const master = () => {
    if (!out) out = ac().createBiquadFilter(), out.type = "lowpass", out.frequency.value = OPEN, out.connect(ac().destination);
    return out;
  };
  return {
    wake() { if (typeof AudioContext !== "undefined") master(); },
    muffle(k) { if (out) out.frequency.value = OPEN * (1 - k) + DEAF * k; },
    play(e, vol = 1, pan = 0, inHead = false) {
      if (vol <= SILENT || typeof AudioContext === "undefined") return;
      const a = ac(), t = a.currentTime;
      if (a.state === "suspended") void a.resume();
      const g = a.createGain(), p = a.createStereoPanner();
      g.gain.setValueAtTime(e.volume * vol, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + e.seconds);
      p.pan.value = clamp(pan, -1, 1);
      g.connect(p).connect(inHead ? a.destination : master());
      if (e.tone) {
        const o = a.createOscillator();
        o.type = e.tone.wave;
        o.frequency.setValueAtTime(e.tone.from, t);
        o.frequency.exponentialRampToValueAtTime(e.tone.to, t + e.seconds);
        o.connect(g);
        o.start(t), o.stop(t + e.seconds);
      }
      if (e.noise) {
        const len = Math.floor(a.sampleRate * e.seconds), buf = a.createBuffer(1, len, a.sampleRate), d = buf.getChannelData(0);
        for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len) ** 2;
        const src = a.createBufferSource(), f = a.createBiquadFilter();
        src.buffer = buf;
        f.type = "bandpass", f.frequency.value = e.noise, f.Q.value = 0.8;
        src.connect(f).connect(g);
        src.start(t);
      }
    },
  };
}

/** Volume and pan for a sound at (dx, dz) from a listener facing yaw (forward is -z at yaw 0). Silent at `reach` and past it. */
export function place(dx: number, dz: number, yaw: number, reach = 80): { vol: number; pan: number } {
  const d = Math.hypot(dx, dz), right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  return { vol: Math.max(0, 1 - d / reach), pan: d > 0 ? right / d : 0 };
}
