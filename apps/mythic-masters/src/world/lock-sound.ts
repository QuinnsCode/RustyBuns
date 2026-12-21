// What a lair's dungeon sounds like (locks.ts, #8228): the knocks in the dark tube, the singing cave's notes, doors and
// chains, and the thing at the end of it moving about before you see it. Plain Web Audio, made on first use (after a key
// or a tap, so the browser lets it play), silent where there is no AudioContext. Everything heard is also said or shown.
export function lockSounds(loudness: () => number) {
  let ctx: AudioContext | null = null, out: GainNode | null = null;
  function wake(): AudioContext | null {
    if (loudness() <= 0 || typeof AudioContext === "undefined") return null;
    if (!ctx) { ctx = new AudioContext(); out = new GainNode(ctx); out.connect(ctx.destination); }
    if (ctx.state === "suspended") void ctx.resume();
    out!.gain.value = loudness();
    return ctx;
  }
  /** One tone that starts at `f0` hertz, slides to `f1` and dies away over `len` seconds, `at` seconds from now, `pan` from -1 (left) to 1. */
  function tone(type: OscillatorType, f0: number, f1: number, at: number, len: number, vol: number, pan = 0) {
    const c = wake();
    if (!c) return;
    const t = c.currentTime + at, o = new OscillatorNode(c, { type, frequency: f0 }), g = new GainNode(c, { gain: 0 });
    o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(new StereoPannerNode(c, { pan })).connect(out!);
    o.start(t); o.stop(t + len + 0.05);
  }
  return {
    /** `n` knocks on hollow wood, `at` seconds from now, from `pan`. */
    knock(n: number, at = 0, pan = 0, vol = 0.5) { for (let i = 0; i < n; i++) { tone("sine", 210, 70, at + i * 0.42, 0.16, vol, pan); tone("triangle", 640, 180, at + i * 0.42, 0.05, vol * 0.4, pan); } },
    /** A stone's note: 0 low, 1 middle, 2 high; 3 is a howl. */
    note(k: number, at = 0) {
      if (k === 3) { tone("sawtooth", 260, 430, at, 0.5, 0.1); tone("sawtooth", 430, 180, at + 0.45, 0.9, 0.12); return; }
      const f = [196, 261.6, 349.2][k] ?? 196;
      tone("sine", f, f, at, 1.1, 0.3); tone("sine", f * 2.76, f * 2.76, at, 0.5, 0.07);
    },
    /** Something worked: a wheel, a chain, a stone in a bucket. */
    clunk() { tone("triangle", 150, 60, 0, 0.18, 0.35); tone("square", 90, 50, 0.07, 0.12, 0.08); },
    /** A way opens. */
    grind() { for (let i = 0; i < 6; i++) tone("sawtooth", 60 + i * 5, 44, i * 0.11, 0.2, 0.09); },
    /** You call down the tunnel on a horn, and it comes back twice, fainter. */
    call() { for (let i = 0; i < 3; i++) { tone("triangle", 196, 233, i * 0.9, 0.8, 0.34 / (1 + i * 2)); tone("sine", 392, 466, i * 0.9, 0.8, 0.1 / (1 + i * 2)); } },
    /** Something that sounds like a child, a long way in. */
    cry() { for (let i = 0; i < 3; i++) tone("sine", 700 - i * 40, 430, i * 0.75, 0.62, 0.09, 0.3); },
    /** The mythic, somewhere past the wall: low enough to feel. */
    omen() { tone("sine", 58, 31, 0, 2.4, 0.5); tone("sawtooth", 74, 40, 0.15, 1.8, 0.05); },
  };
}
