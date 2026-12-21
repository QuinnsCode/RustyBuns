// Eight moments of a fight, set up the same way every time (#8261), so two looks at it can be laid side by side:
// `mythicMasters.shoot({ moment: "jab" })` stands the two, plays them to the moment and holds it there.
import { type Fighter, IDLE, type Input, type Match } from "./sim.ts";

export interface Moment {
  a: string; b: string;
  /** Metres apart at the start, and what you hold (action ids, src/binds.ts). */
  gap: number; hold: string[];
  /** The foe's hands each tick, `n` ticks in. */
  foe?: (m: Match, n: number) => Partial<Input>;
  /** Hold here. Without it the fight plays `ticks` and holds. */
  until?: (m: Match) => boolean;
  ticks: number;
}
const swinging = (f: Fighter, at: number) => f.state === "attack" && f.t >= at;
const landed = (m: Match, by: number) => m.f[by === 0 ? 1 : 0].stun > 0 && m.f[by === 0 ? 1 : 0].hurt >= 3;

export const MOMENTS: Readonly<Record<string, Moment>> = {
  idle: { a: "sasquatch", b: "rougarou", gap: 5, hold: [], ticks: 70 },
  circling: { a: "wampus-cat", b: "black-shuck", gap: 5, hold: ["right"], ticks: 55 },
  jab: { a: "rougarou", b: "sasquatch", gap: 2.1, hold: ["light"], ticks: 60, until: (m) => landed(m, 0) },
  heavy: { a: "sasquatch", b: "hodag", gap: 2.4, hold: ["heavy"], ticks: 90, until: (m) => landed(m, 0) },
  dodge: { a: "jackalope", b: "minotaur", gap: 2.6, hold: [], foe: (_m, n) => ({ heavy: n > 4 }), ticks: 90, until: (m) => m.f[0].state === "dash" && m.f[0].t >= 5 },
  knockdown: { a: "black-shuck", b: "rougarou", gap: 2.2, hold: [], ticks: 60, foe: (_m, n) => ({ heavy: n > 2 }), until: (m) => landed(m, 1) },
  flyer: { a: "hodag", b: "mothman", gap: 5, hold: [], ticks: 45, foe: (_m, n) => ({ up: n % 20 < 14 }) },
  "small-tall": { a: "squonk", b: "sasquatch", gap: 3, hold: [], ticks: 60 },
};

/** The dodge is pressed as the foe's swing comes, whatever its frames are. */
export const dodgeNow = (m: Match) => swinging(m.f[1], 8);

/** Stands the two `gap` apart across the ring's middle, facing. */
export function stand(m: Match, gap: number) {
  for (const [i, f] of ([m.f[0], m.f[1]] as const).entries()) {
    Object.assign(f.pos, { x: 0, y: 0, z: (i ? 0.5 : -0.5) * gap });
    Object.assign(f.vel, { x: 0, y: 0, z: 0 });
    f.yaw = i ? -Math.PI / 2 : Math.PI / 2;
  }
}
export const handsOf = (mo: Moment, m: Match, n: number): Input => ({ ...IDLE, ...mo.foe?.(m, n) });
