// What the mythics' films sound like (#8258): each cue on the cutting list (script.ts) as its second goes by, made from
// oscillators and noise like the rest of the game's sound. Made on first use, silent where there is no AudioContext.
import { cutsOf, type Rolling, type Sound } from "./script.ts";

/** Something with a cutting list, at second `t` of it. */
export interface Heard { key: string; t: number; sounds: readonly (readonly [at: number, what: Sound])[] }
export const heardIn = (r: Rolling): Heard => ({ key: `${r.id} ${r.part}`, t: r.t, sounds: cutsOf(r.id, r.part).sounds });

export function filmSound(loudness: () => number) {
  let ctx: AudioContext | null = null, out: GainNode | null = null, hiss: AudioBuffer | null = null, was: Heard | null = null;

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
  /** A voice: a buzz sliding through `notes` in a throat at `at` hertz, rough by `rasp` (0 to 1) of breath. */
  function voice(c: AudioContext, notes: readonly (readonly [after: number, hz: number])[], len: number, at: number, vol: number, rasp = 0.3, late = 0, Q = 2) {
    const f = new BiquadFilterNode(c, { type: "bandpass", frequency: at, Q }); f.connect(swell(c, c.currentTime + late, vol, len * 0.12, len));
    tone(c, "sawtooth", notes, len, f, late); tone(c, "square", notes.map(([t, hz]): [number, number] => [t, hz * 0.505]), len, f, late);
    if (rasp && !late) noise(c, "bandpass", at, at * 0.7, len, vol * rasp, len * 0.12, 1);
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
    rustle: (c) => { for (let i = 0; i < 9; i++) setTimeout(() => noise(c, "highpass", 1500 + (i % 4) * 500, 2600, 0.12, 0.22, 0.03, 0.7), i * 70 + (i % 3) * 25); },
    yowl: (c) => voice(c, [[0, 330], [0.35, 620], [0.8, 540], [1.2, 260]], 1.25, 1250, 0.7, 0.15),
    growl: (c) => { voice(c, [[0, 62], [0.3, 78], [1, 54]], 1.1, 420, 1, 0.8); voice(c, [[0, 71], [1, 60]], 1.1, 240, 0.8, 0); },
    crack: (c) => { noise(c, "bandpass", 1500, 350, 0.18, 1, 0.001, 1); noise(c, "highpass", 2600, 1200, 0.32, 0.4, 0.01); tone(c, "sine", [[0, 160], [0.12, 50]], 0.2, swell(c, c.currentTime, 0.8, 0.003, 0.2)); },
    hiss: (c) => noise(c, "highpass", 3200, 4600, 1.1, 0.4, 0.12, 0.8),
    rattle: (c) => { for (let i = 0; i < 16; i++) setTimeout(() => noise(c, "bandpass", 4200, 3300, 0.035, 0.45, 0.002, 4), i * 48); },
    sob: (c) => { for (const [i, hz] of [430, 400, 360].entries()) voice(c, [[0, hz], [0.12, hz * 1.22], [0.34, hz * 0.8]], 0.36, 900, 0.45, 0.2, i * 0.42); },
    yodel: (c) => { for (const [i, hz] of [262, 392, 330, 523].entries()) tone(c, "triangle", [[0, hz]], 0.24, swell(c, c.currentTime + i * 0.2, 0.3, 0.02, 0.24), i * 0.2); },
    squeak: (c) => { for (const i of [0, 1]) tone(c, "triangle", [[0, 1500], [0.07, 2300], [0.16, 1700]], 0.17, swell(c, c.currentTime + i * 0.2, 0.22, 0.01, 0.17), i * 0.2); },
    whistle: (c) => { tone(c, "sine", [[0, 900], [0.5, 1950], [1.3, 2050]], 1.4, swell(c, c.currentTime, 0.2, 0.4, 1.4)); noise(c, "bandpass", 1500, 2100, 1.3, 0.16, 0.4, 5); },
    croak: (c) => { for (const i of [0, 1]) voice(c, [[0, 92], [0.1, 128], [0.3, 84]], 0.32, 620, 0.9, 0.2, i * 0.38, 3); },
    chain: (c) => { for (let i = 0; i < 8; i++) setTimeout(() => { for (const hz of [2100 + (i % 3) * 330, 3470 + (i % 4) * 210]) tone(c, "square", [[0, hz]], 0.07, swell(c, c.currentTime, 0.05, 0.002, 0.07)); }, i * 85 + (i % 2) * 30); },
    crackle: (c) => { noise(c, "lowpass", 300, 900, 1.2, 0.4, 0.2); for (let i = 0; i < 14; i++) setTimeout(() => noise(c, "highpass", 2400, 1800, 0.025, 0.5, 0.001), i * 71 + (i % 5) * 19); },
    purr: (c) => { for (let i = 0; i < 22; i++) setTimeout(() => noise(c, "lowpass", 210, 90, 0.05, 0.55, 0.012), i * 50); },
    whinny: (c) => voice(c, [[0, 980], [0.12, 700], [0.2, 900], [0.32, 620], [0.42, 780], [0.56, 520], [0.66, 640], [1, 330]], 1.05, 1400, 0.55, 0.25),
    laugh: (c) => { for (let i = 0; i < 5; i++) voice(c, [[0, 175 - i * 12], [0.12, 128 - i * 9]], 0.15, 640, 0.75, 0, i * 0.19); },
    caw: (c) => { for (const i of [0, 1]) voice(c, [[0, 520], [0.08, 610], [0.32, 430]], 0.34, 1500, 0.65, 0.5, i * 0.42); },
    drum: (c) => { for (const [late, hz] of [[0, 86], [0.24, 86], [0.4, 108], [0.72, 74]] as const) tone(c, "sine", [[0, hz * 1.7], [0.05, hz], [0.3, hz * 0.8]], 0.36, swell(c, c.currentTime + late, 0.9, 0.004, 0.36), late); },
    // three beats to the bar on a tired squeezebox
    waltz: (c) => { [57, 64, 64, 62, 65, 65, 60, 64, 64, 57, 60, 60, 56, 62, 62, 57, 64, 64].forEach((midi, i) => { const late = i * 0.45, bass = i % 3 === 0; tone(c, "square", [[0, 440 * 2 ** ((midi - 69 + (bass ? 0 : 12)) / 12)]], 0.38, swell(c, c.currentTime + late, bass ? 0.09 : 0.045, 0.04, 0.38), late); }); },
  };

  return {
    /** Each frame: sounds whatever the cutting list has between the last second and this one. */
    update(roll: Heard | null) {
      const from = was && roll && was.key === roll.key && roll.t >= was.t ? was.t : roll ? roll.t - 0.02 : 0;
      was = roll && { ...roll };
      const vol = loudness();
      if (out && ctx) out.gain.setTargetAtTime(roll ? vol * 0.6 : 0, ctx.currentTime, roll ? 0.02 : 0.12); // a skipped film goes quiet with its picture
      if (!roll || vol <= 0) return;
      for (const [at, what] of roll.sounds) if (at >= from && at < roll.t) {
        const c = wake();
        if (!c) return;
        if (c.state === "suspended") void c.resume();
        PLAY[what](c);
      }
    },
  };
}
