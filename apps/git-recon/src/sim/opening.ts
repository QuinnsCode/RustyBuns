// The opening film (`?scene=opening&t=<seconds>`): somebody commits the launch codes to main, every folder notices, and
// you are flown in low, asked about your parachute, and helped out of the door. When each shot starts, what is said
// (content/opening.json, the owner's words) and how you come down. The pictures are src/ui/opening.ts. No DOM, no three.js.
import type { Scene } from "@rustybuns/util/director";
import WORDS from "../../content/opening.json";
import { DT, idle, mark } from "./credits.ts";
import type { Game, Input } from "./game.ts";

/** The second each shot starts. `land` is the level itself: its last frame is your first. */
export const AT = { blink: 0, commit: 5, noticed: 11, low: 16, cabin: 22, stop: 29, fall: 34, land: 41 } as const;
export const OPENING = 47;
export type ShotId = keyof typeof AT;
const ORDER = Object.keys(AT) as ShotId[];
/** The shot on at second `t`, and the seconds into it. */
export function shotAt(t: number): { id: ShotId; s: number } {
  const id = ORDER.findLast((k) => t >= AT[k]) ?? "blink";
  return { id, s: t - AT[id] };
}

const lines: [number, string][] = [
  [1.6, WORDS.blink],
  [8.9, WORDS.commit1], [10, WORDS.commit2],
  [11.5, WORDS.noticed1], [13, WORDS.noticed2],
  [16.3, WORDS.low1], [18.8, WORDS.low2],
  [22.5, WORDS.cabin1], [25.4, WORDS.cabin2], [27.2, WORDS.cabin3],
  [29.2, WORDS.stop1], [31.9, WORDS.stop2],
  [34.8, WORDS.fall1], [36.6, WORDS.fall2], [38.4, WORDS.fall3],
  [42.2, WORDS.land1], [43.9, WORDS.land2],
];
export function opening(): Scene {
  return { id: "opening", seconds: OPENING, skip: true, hold: true, lines, cards: [[44.3, OPENING, { kind: "title", text: WORDS.title }]] };
}

/** How the landing goes: the canopy cut above the ground, down on one knee till `up`. */
const CUT = 0.3, KNEE = [0.5, 2.6] as const;
/** What you do `s` seconds into the landing. */
const drive = (s: number): Partial<Input> => ({ crouch: s > KNEE[0] && s < KNEE[1] });
/** Hangs you over HEAD, the canopy open, `s` = 0 of the landing. */
export function stageLanding(game: Game) {
  const you = game.you(), sp = game.map.spawn;
  mark(game, you, sp.x, sp.z, sp.yaw);
  Object.assign(you, { y: you.y + 4.2, vy: -7, grounded: false, air: 2, chute: true });
}
/** Rolls the landing on from `done` to `to` seconds; answers the seconds now done. */
export function rollLanding(game: Game, done: number, to: number): number {
  for (; done + DT <= to + 1e-6; done += DT) {
    const you = game.you();
    if (done >= CUT && you.chute) you.chute = false;
    game.step(DT, { ...idle, yaw: game.map.spawn.yaw, ...drive(done) });
  }
  return done;
}
