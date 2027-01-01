// What Git Recon sounds like, all synthesized: a voice per weapon, and a few for the field (a blast, a crate, getting hit).
// Each is a line of numbers; the shared player (@rustybuns/util/sound) turns it into sound, and is woken early
// because opening the sound card is a hitch if the first shot does it.
import { type Effect, effects } from "@rustybuns/util/sound";
import type { WeaponId } from "../sim/weapons.ts";

export const VOICES: Record<WeaponId, Effect> = {
  commit: { noise: 1800, seconds: 0.06, volume: 0.25 },
  add: { noise: 700, tone: { wave: "sawtooth", from: 140, to: 45 }, seconds: 0.22, volume: 0.42 },
  fetch: { noise: 1300, tone: { wave: "square", from: 220, to: 120 }, seconds: 0.05, volume: 0.2 },
  clean: { noise: 450, seconds: 0.1, volume: 0.06 },
  push: { noise: 300, tone: { wave: "sawtooth", from: 180, to: 60 }, seconds: 0.4, volume: 0.35 },
  merge: { tone: { wave: "triangle", from: 520, to: 300 }, seconds: 0.15, volume: 0.2 },
  rebase: { noise: 900, tone: { wave: "square", from: 1400, to: 200 }, seconds: 0.25, volume: 0.3 },
  cherry: { tone: { wave: "sine", from: 600, to: 1300 }, seconds: 0.3, volume: 0.2 },
  revert: { tone: { wave: "sine", from: 1200, to: 300 }, seconds: 0.35, volume: 0.22 },
  stash: { noise: 600, tone: { wave: "triangle", from: 220, to: 160 }, seconds: 0.2, volume: 0.22 },
  blame: { tone: { wave: "square", from: 880, to: 880 }, seconds: 0.08, volume: 0.12 },
  amend: { noise: 2200, tone: { wave: "square", from: 700, to: 250 }, seconds: 0.08, volume: 0.22 },
  squash: { tone: { wave: "sine", from: 300, to: 900 }, seconds: 0.25, volume: 0.2 },
  reset: { noise: 120, tone: { wave: "sawtooth", from: 90, to: 30 }, seconds: 1.2, volume: 0.45 },
};

export const FIELD = {
  boom: { noise: 150, tone: { wave: "sine", from: 110, to: 40 }, seconds: 0.7, volume: 0.4 },
  pickup: { tone: { wave: "triangle", from: 660, to: 990 }, seconds: 0.18, volume: 0.18 },
  hurt: { noise: 400, seconds: 0.12, volume: 0.25 },
  /** You hit something: a dry tick, and a higher one when it goes down. */
  hitmark: { tone: { wave: "square", from: 1900, to: 1600 }, seconds: 0.04, volume: 0.08 },
  kill: { tone: { wave: "triangle", from: 900, to: 1800 }, seconds: 0.12, volume: 0.14 },
  /** A file coming down. */
  raze: { noise: 220, tone: { wave: "triangle", from: 160, to: 50 }, seconds: 0.55, volume: 0.32 },
  down: { tone: { wave: "sawtooth", from: 400, to: 90 }, seconds: 0.5, volume: 0.2 },
  /** Your shield: a hit fizzing off it, it popping, and the rising hum as it refills. */
  shieldHit: { noise: 3200, tone: { wave: "sine", from: 1400, to: 900 }, seconds: 0.09, volume: 0.14 },
  shieldBroke: { noise: 2400, tone: { wave: "square", from: 900, to: 120 }, seconds: 0.35, volume: 0.22 },
  shieldCharge: { tone: { wave: "triangle", from: 220, to: 880 }, seconds: 0.9, volume: 0.1 },
  shieldFull: { tone: { wave: "sine", from: 880, to: 1320 }, seconds: 0.15, volume: 0.1 },
  /** Set pieces (director.ts): a round whistling in, ringing ears after it lands, time slowing down. */
  whistle: { tone: { wave: "sine", from: 2600, to: 700 }, seconds: 0.8, volume: 0.14 },
  ring: { tone: { wave: "sine", from: 3900, to: 3700 }, seconds: 2.6, volume: 0.06 },
  slow: { noise: 180, tone: { wave: "sawtooth", from: 260, to: 50 }, seconds: 1.3, volume: 0.3 },
} satisfies Record<string, Effect>;

export const { wake, muffle, play } = effects();
