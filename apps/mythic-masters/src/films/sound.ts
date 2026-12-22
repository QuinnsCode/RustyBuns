// What the mythics' films sound like (#8258): each cue on the cutting list (script.ts) as its second goes by, made from
// oscillators and noise like the rest of the game's sound. Made on first use, silent where there is no AudioContext.
import { cutsOf, type Rolling, type Sound } from "./script.ts";

export function filmSound(loudness: () => number) {
  let ctx: AudioContext | null = null, out: GainNode | null = null, hiss: AudioBuffer | null = null, was: Rolling | null = null;

  function wake() {
    if (ctx || typeof AudioContext === "undefined") return ctx;
    ctx = new AudioContext(); out = new GainNode(ctx, { gain: 0 }); out.connect(ctx.destination);
    hiss = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return ctx;
  }
  /** A gain that swells to `vol` over `up` seconds and is gone at `len`. */
  function swell(c: AudioContext, at: number, vol: number, up: number, len: number) {
    const g = new GainNode(c, { gain: 0 }); g.gain.setValueAtTime(0.0001, at); g.gain.linearRampToValueAtTime(vol, at + up); g.gain.exponentialRampToValueAtTime(0.0001, at + len); g.connect(out!); return g;
  }
  function tone(c: AudioContext, type: OscillatorType, notes: readonly (readonly [after: number, hz: number])[], len: number, to: AudioNode, late = 0) {
    const t = c.currentTime + late, o = new OscillatorNode(c, { type, frequency: notes[0]![1] });
    o.frequency.setValueAtTime(notes[0]![1], t); for (const [after, hz] of notes.slice(1)) o.frequency.linearRampToValueAtTime(hz, t + after);
    o.connect(to); o.start(t); o.stop(t + len + 0.1); return o;
  }
  function noise(c: AudioContext, type: BiquadFilterType, from: number, to: number, len: number, vol: number, up = 0.005, Q = 1) {
    const t = c.currentTime, f = new BiquadFilterNode(c, { type, frequency: from, Q }), n = new AudioBufferSourceNode(c, { buffer: hiss, loop: true });
    f.frequency.exponentialRampToValueAtTime(to, t + len); n.connect(f).connect(swell(c, t, vol, up, len)); n.start(t, Math.random()); n.stop(t + len + 0.05);
  }
  /** A long howl: it climbs, breaks, holds, and sags, through a throat. */
  function howl(c: AudioContext, len: number, vol: number, low: number) {
    const throat = new BiquadFilterNode(c, { type: "bandpass", frequency: low * 3.2, Q: 1.6 }), g = swell(c, c.currentTime, vol, len * 0.2, len);
    throat.connect(g);
    const notes = [[0, low], [len * 0.16, low * 1.9], [len * 0.22, low * 2.25], [len * 0.62, low * 2.1], [len, low * 1.05]] as const;
    for (const [type, by] of [["sawtooth", 1], ["triangle", 1.004], ["sawtooth", 0.5]] as const) {
      const o = tone(c, type, notes.map(([t, hz]): [number, number] => [t, hz * by]), len, throat), shake = new OscillatorNode(c, { frequency: 5.4 }), depth = new GainNode(c, { gain: low * 0.035 });
      shake.connect(depth).connect(o.frequency); shake.start(); shake.stop(c.currentTime + len);
    }
  }
  const PLAY: Record<Sound, (c: AudioContext) => void> = {
    hoof: (c) => { noise(c, "lowpass", 900, 180, 0.12, 0.9); tone(c, "sine", [[0, 150], [0.08, 60]], 0.12, swell(c, c.currentTime, 0.7, 0.004, 0.12)); },
    tap: (c) => { noise(c, "bandpass", 1900, 900, 0.06, 0.6, 0.002, 3); tone(c, "sine", [[0, 210], [0.05, 110]], 0.08, swell(c, c.currentTime, 0.4, 0.003, 0.08)); },
    thump: (c) => { noise(c, "lowpass", 260, 50, 0.5, 1); tone(c, "sine", [[0, 70], [0.3, 28]], 0.55, swell(c, c.currentTime, 1, 0.006, 0.55)); },
    clap: (c) => { noise(c, "lowpass", 2600, 300, 0.22, 1); tone(c, "sine", [[0, 120], [0.15, 45]], 0.3, swell(c, c.currentTime, 0.9, 0.004, 0.3)); },
    wing: (c) => noise(c, "lowpass", 160, 700, 0.5, 0.8, 0.22),
    snap: (c) => { noise(c, "bandpass", 2400, 1200, 0.05, 0.9, 0.001, 2); setTimeout(() => noise(c, "bandpass", 1500, 700, 0.07, 0.5, 0.001, 2), 70); },
    splash: (c) => noise(c, "bandpass", 500, 1700, 1.1, 0.7, 0.12, 0.6),
    breath: (c) => { noise(c, "bandpass", 340, 620, 1, 0.55, 0.5, 1.3); setTimeout(() => noise(c, "bandpass", 480, 180, 1.1, 0.6, 0.2, 1.1), 950); },
    wind: (c) => noise(c, "bandpass", 300, 460, 5, 0.22, 1.5, 0.8),
    hum: (c) => { const g = swell(c, c.currentTime, 0.12, 1.8, 6); tone(c, "sawtooth", [[0, 55], [6, 58]], 6, g); tone(c, "sine", [[0, 110.8], [6, 117]], 6, g); },
    bell: (c) => { for (const [hz, v] of [[720, 0.16], [1130, 0.1], [1890, 0.05]] as const) tone(c, "sine", [[0, hz]], 0.7, swell(c, c.currentTime, v, 0.002, 0.7)); },
    shriek: (c) => { const g = swell(c, c.currentTime, 0.2, 0.06, 1.2); tone(c, "sawtooth", [[0, 520], [0.2, 1500], [0.5, 1180], [1.2, 420]], 1.2, g); tone(c, "square", [[0, 533], [0.2, 1560], [0.5, 1130], [1.2, 400]], 1.2, g); noise(c, "bandpass", 1600, 2600, 1, 0.25, 0.05, 1); },
    howl: (c) => howl(c, 4.9, 0.7, 150),
    "howl-far": (c) => howl(c, 2.8, 0.2, 170),
    // the ground, not a sound: a hoof the size of a barn, somewhere under your feet, and what it shakes loose
    step: (c) => { noise(c, "lowpass", 130, 32, 1.5, 1, 0.012); tone(c, "sine", [[0, 46], [0.5, 24], [1.6, 19]], 1.7, swell(c, c.currentTime, 1, 0.02, 1.7)); tone(c, "sine", [[0, 92], [0.4, 40]], 0.6, swell(c, c.currentTime, 0.5, 0.01, 0.6)); setTimeout(() => noise(c, "bandpass", 1400, 500, 0.7, 0.07, 0.15, 0.7), 180); },
    // every bird in the wood at once
    flock: (c) => { for (let i = 0; i < 26; i++) setTimeout(() => noise(c, "bandpass", 700 + (i % 7) * 160, 1500, 0.09, 0.3 * (1 - i / 34), 0.02, 0.9), i * 62 + (i % 3) * 21); noise(c, "highpass", 1800, 2600, 1.9, 0.14, 0.35); },
    pour: (c) => { noise(c, "bandpass", 900, 420, 2.6, 0.6, 0.25, 0.5); noise(c, "highpass", 2400, 1700, 2.2, 0.16, 0.4); },
    // iron that has not turned in a hundred years
    creak: (c) => { const g = swell(c, c.currentTime, 0.16, 0.08, 0.75), f = new BiquadFilterNode(c, { type: "bandpass", frequency: 900, Q: 5 }); f.connect(g); tone(c, "sawtooth", [[0, 92], [0.2, 148], [0.35, 120], [0.7, 176]], 0.75, f); tone(c, "sawtooth", [[0, 231], [0.3, 310], [0.7, 262]], 0.75, f); noise(c, "bandpass", 700, 1500, 0.6, 0.12, 0.1, 4); },
    // a swamp going down one hole
    drain: (c) => { noise(c, "lowpass", 240, 620, 4.4, 0.75, 1.1); noise(c, "bandpass", 520, 260, 4, 0.35, 0.8, 2.4); for (let i = 0; i < 7; i++) tone(c, "sine", [[0, 74 + i * 9], [0.22, 130 + i * 11]], 0.24, swell(c, c.currentTime + 0.6 + i * 0.43, 0.16, 0.05, 0.24), 0.6 + i * 0.43); },
    // a gas lamp catching
    catch: (c) => { noise(c, "lowpass", 240, 1300, 0.42, 0.55, 0.05); tone(c, "sine", [[0, 88], [0.3, 62]], 0.4, swell(c, c.currentTime, 0.4, 0.03, 0.4)); },
    // two doors ten metres high
    doors: (c) => { noise(c, "lowpass", 170, 90, 3, 0.9, 0.3); tone(c, "sine", [[0, 41], [2.8, 33]], 3, swell(c, c.currentTime, 0.5, 0.3, 3)); const f = new BiquadFilterNode(c, { type: "bandpass", frequency: 420, Q: 3 }); f.connect(swell(c, c.currentTime, 0.2, 0.5, 2.6)); tone(c, "sawtooth", [[0, 61], [0.9, 83], [1.7, 58], [2.6, 71]], 2.6, f); },
    // lower than a ship, and in no hurry
    bellow: (c) => { const throat = new BiquadFilterNode(c, { type: "lowpass", frequency: 260, Q: 2 }); throat.connect(swell(c, c.currentTime, 0.75, 0.9, 4)); for (const [type, by] of [["sawtooth", 1], ["sawtooth", 1.012], ["triangle", 0.5]] as const) tone(c, type, [[0, 44 * by], [0.9, 58 * by], [2.4, 54 * by], [4, 36 * by]], 4, throat); },
    // three beats to the bar on a tired squeezebox
    waltz: (c) => { [57, 64, 64, 62, 65, 65, 60, 64, 64, 57, 60, 60, 56, 62, 62, 57, 64, 64].forEach((midi, i) => { const late = i * 0.45, bass = i % 3 === 0; tone(c, "square", [[0, 440 * 2 ** ((midi - 69 + (bass ? 0 : 12)) / 12)]], 0.38, swell(c, c.currentTime + late, bass ? 0.09 : 0.045, 0.04, 0.38), late); }); },
  };

  return {
    /** Each frame: sounds whatever the cutting list has between the last second and this one. */
    update(roll: Rolling | null) {
      const from = was && roll && was.id === roll.id && was.part === roll.part && roll.t >= was.t ? was.t : roll ? roll.t - 0.02 : 0;
      was = roll && { ...roll };
      const vol = loudness();
      if (out && ctx) out.gain.setTargetAtTime(roll ? vol * 0.6 : 0, ctx.currentTime, roll ? 0.02 : 0.12); // a skipped film goes quiet with its picture
      if (!roll || vol <= 0) return;
      for (const [at, what] of cutsOf(roll.id, roll.part).sounds) if (at >= from && at < roll.t) {
        const c = wake();
        if (!c) return;
        if (c.state === "suspended") void c.resume();
        PLAY[what](c);
      }
    },
  };
}
