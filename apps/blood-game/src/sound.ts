// The bells, a knock and a lit buoy, made on the spot. A bell comes from its side of the boat, softer from far off.
const KEY = "blood-game.muted";
let ctx: AudioContext | null = null, muted = false;
try { muted = localStorage.getItem(KEY) === "1"; } catch { /* no storage: sound is on */ }

export const isMuted = () => muted;
export function setMuted(on: boolean) { muted = on; try { localStorage.setItem(KEY, on ? "1" : "0"); } catch { /* not kept */ } }
/** Browsers start sound only from a press. */
export function wake() { ctx ??= new AudioContext(); void ctx.resume(); }

function tone(hz: number, seconds: number, loud: number, pan = 0, type: OscillatorType = "sine") {
  if (!ctx || muted) return;
  const o = ctx.createOscillator(), g = ctx.createGain(), p = ctx.createStereoPanner(), t = ctx.currentTime;
  o.type = type; o.frequency.value = hz; p.pan.value = pan;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(loud, t + .008); g.gain.exponentialRampToValueAtTime(.0001, t + seconds);
  o.connect(g).connect(p).connect(ctx.destination); o.start(t); o.stop(t + seconds);
}
export function bell(which: number, dx: number, dy: number) {
  const base = [392, 440, 523, 587, 659][which] ?? 440, loud = .14 / (1 + Math.hypot(dx, dy) / 35), pan = Math.max(-1, Math.min(1, dx / 50));
  tone(base, 1.4, loud, pan); tone(base * 2.76, .7, loud * .35, pan);
}
export const chime = () => [523, 659, 784].forEach((hz, i) => setTimeout(() => tone(hz, .9, .1), i * 90));
export const knock = () => { tone(70, .3, .4, 0, "triangle"); tone(150, .12, .2, 0, "square"); };
