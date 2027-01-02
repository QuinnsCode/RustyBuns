// Sounds, all synthesized: footsteps, rustling bushes, and the ranger's call
// (a radio squelch, then a recorded line from public/voices, quieter the farther
// away it is; the browser's speech synthesis if the clip can't load). The music is a low dread bed that tightens as rangers
// close in (@rustybuns/util/dread).

import { DEFAULTS, type Settings, volumeOf } from "@rustybuns/game-controls";
import { Dread, hiss } from "@rustybuns/util/dread";

/** The cog's loudness, on/off and per-piece mutes. Defaults leave every sound as shipped. */
let mix: Settings = { ...DEFAULTS };
export function setMix(s: Settings) { mix = s; }
const sfx = (piece: string) => volumeOf(mix, "sfx", piece);
/** The sound pieces the cog lists, so a player can switch each off. */
export const SOUND_PIECES: [string, string][] = [
  ["steps", "Footsteps"], ["bushes", "Rustling bushes"], ["thuds", "Thuds"], ["calls", "Ranger calls"],
  ["howl", "Bigfoot howl"], ["caught", "Caught sound"], ["heartbeat", "Heartbeat"], ["crickets", "Crickets"], ["stingers", "Scare stingers"],
];

let ctx: AudioContext | null = null;
const ac = () => (ctx ??= new AudioContext());

const noise = (seconds: number, volume: number, pan: number, filter: number, q?: number) => hiss(ac(), seconds, volume, pan, filter, q);

/** Volume and pan for a sound at (dx, dy) metres from a listener facing yaw. */
export function place(dx: number, dy: number, yaw: number, reach: number): { vol: number; pan: number } {
  const d = Math.hypot(dx, dy);
  const ang = Math.atan2(dx, dy) - yaw;
  return { vol: Math.max(0, 1 - d / reach), pan: Math.sin(ang) };
}

export const sounds = {
  rustle(vol: number, pan: number) { vol *= sfx("bushes"); if (vol > 0.02) { noise(0.35, vol * 0.5, pan, 3200, 0.5); setTimeout(() => noise(0.25, vol * 0.35, pan, 2400, 0.6), 120); } },
  thud(vol: number, pan: number) { vol *= sfx("thuds"); if (vol > 0.02) { noise(0.3, vol * 1.2, pan, 220, 0.8); setTimeout(() => noise(0.15, vol * 0.5, pan, 700, 0.6), 90); } },
  step(vol: number, pan: number) { vol *= sfx("steps"); if (vol > 0.02) noise(0.08, vol * 0.6, pan, 500, 1.2); },
  caught() { const k = sfx("caught"); if (k <= 0) return; const a = ac(), o = a.createOscillator(), g = a.createGain(); o.frequency.setValueAtTime(660, a.currentTime); o.frequency.exponentialRampToValueAtTime(220, a.currentTime + 0.4); g.gain.setValueAtTime(0.15 * k, a.currentTime); g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 0.5); o.connect(g).connect(a.destination); o.start(); o.stop(a.currentTime + 0.5); },
  call(vol: number, line: string) {
    vol *= sfx("calls");
    if (vol <= 0.03) return;
    squelch(vol);
    const i = CALLS.indexOf(line);
    void (i < 0 ? Promise.resolve(null) : clip(i)).then((buf) => {
      if (!buf) return speak(line, vol);
      const a = ac(), src = a.createBufferSource(), g = a.createGain();
      src.buffer = buf; g.gain.value = Math.min(1, vol);
      src.connect(g).connect(a.destination);
      src.start(a.currentTime + 0.18);
    });
  },
  /** Bigfoot: a long, low whoop that rises and falls. */
  howl(vol: number, pan: number) {
    vol *= sfx("howl");
    if (vol <= 0.02) return;
    const a = ac(), t = a.currentTime;
    if (a.state === "suspended") void a.resume();
    const o = a.createOscillator(), f = a.createBiquadFilter(), g = a.createGain(), p = a.createStereoPanner();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(170, t);
    o.frequency.exponentialRampToValueAtTime(330, t + 0.5);
    o.frequency.setValueAtTime(330, t + 0.9);
    o.frequency.exponentialRampToValueAtTime(140, t + 1.8);
    f.type = "lowpass"; f.frequency.value = 900;
    g.gain.setValueAtTime(0.001, t);
    g.gain.exponentialRampToValueAtTime(0.25 * vol, t + 0.25);
    g.gain.setValueAtTime(0.25 * vol, t + 1.3);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.9);
    p.pan.value = Math.max(-1, Math.min(1, pan));
    o.connect(f).connect(g).connect(p).connect(a.destination);
    o.start(t); o.stop(t + 2);
  },
  unlock() { const a = ac(); if (a.state === "suspended") void a.resume(); },
};

const clips = new Map<number, Promise<AudioBuffer | null>>();
/** The recorded line for CALLS[i], fetched and decoded once. null if it can't load. */
function clip(i: number): Promise<AudioBuffer | null> {
  let p = clips.get(i);
  if (!p) {
    p = fetch(`/voices/ranger-${i}.ogg`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(String(r.status))))).then((b) => ac().decodeAudioData(b)).catch(() => null);
    clips.set(i, p);
  }
  return p;
}

/** The fallback voice. Slow and low: a voice in the dark trees, not a friendly hello. */
function speak(line: string, vol: number) {
  if (!("speechSynthesis" in window)) return;
  const u = new SpeechSynthesisUtterance(line);
  u.volume = Math.min(1, vol); u.rate = 0.88; u.pitch = 0.55;
  setTimeout(() => speechSynthesis.speak(u), 180);
}

/** A radio keying up: a click, a burst of static, a short tone. */
function squelch(vol: number) {
  const a = ac(), t = a.currentTime;
  noise(0.16, vol * 0.25, 0, 1800, 0.4);
  const o = a.createOscillator(), g = a.createGain();
  o.type = "square"; o.frequency.value = 1150;
  g.gain.setValueAtTime(0.0001, t + 0.12);
  g.gain.exponentialRampToValueAtTime(0.03 * vol, t + 0.13);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 0.2);
  o.connect(g).connect(a.destination);
  o.start(t + 0.12); o.stop(t + 0.22);
}

/** The music: the shared dread bed, on the cog's music volume and switches. */
export const makeScore = () => new Dread({ card: ac, volume: () => volumeOf(mix, "music"), plays: (part) => volumeOf(mix, "music", part) > 0 });

export const CALLS = ["Anybody out there?", "Park ranger! Come on out!", "I know you're out here!", "Hello? Campers?", "Campsite's closed, folks!", "I can hear you breathing.", "Lights out was an hour ago.", "Nobody stays out past dark."];
