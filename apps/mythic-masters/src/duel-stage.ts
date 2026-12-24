// Moments of a fight, set up the same way every time (#8261), so two looks at it can be laid side by side:
// `mythicMasters.shoot({ moment: "jab" })` stands the two, plays them to the moment and holds it there.
import { type Fighter, IDLE, poise, swingOf, type Input, type Match } from "./sim.ts";

export interface Moment {
  a: string; b: string;
  /** Metres apart at the start, and what you hold (action ids, src/binds.ts), all along or as the fight stands. */
  gap: number; hold: string[] | ((m: Match) => string[]);
  /** The foe's hands each tick, `n` ticks in. */
  foe?: (m: Match, n: number) => Partial<Input>;
  /** Hold here. Without it the fight plays `ticks` and holds. */
  until?: (m: Match) => boolean;
  ticks: number;
}
const swinging = (f: Fighter, at: number) => f.state === "attack" && f.t >= at;
const landed = (m: Match, by: number) => m.f[by === 0 ? 1 : 0].stun > 0 && m.f[by === 0 ? 1 : 0].hurt >= 3;
/** How far through its wind-up the foe is, 0 to 1 (over 1 once it is live); -1 when it isn't swinging. */
const wound = (m: Match) => (m.f[1].act ? m.f[1].t / swingOf(m.f[1]).startup : -1);

export const MOMENTS: Readonly<Record<string, Moment>> = {
  idle: { a: "sasquatch", b: "rougarou", gap: 5, hold: [], ticks: 70 },
  circling: { a: "wampus-cat", b: "black-shuck", gap: 5, hold: ["right"], ticks: 55 },
  jab: { a: "rougarou", b: "sasquatch", gap: 2.1, hold: ["light"], ticks: 60, until: (m) => landed(m, 0) },
  heavy: { a: "sasquatch", b: "hodag", gap: 2.4, hold: ["heavy"], ticks: 90, until: (m) => landed(m, 0) },
  dodge: { a: "jackalope", b: "minotaur", gap: 2.6, hold: (m) => (swinging(m.f[1], 8) ? ["dash", "right"] : []), foe: (_m, n) => ({ heavy: n > 4 }), ticks: 90, until: (m) => m.f[0].state === "dash" && m.f[0].t >= 5 },
  knockdown: { a: "black-shuck", b: "rougarou", gap: 2.2, hold: [], ticks: 60, foe: (_m, n) => ({ heavy: n > 2 }), until: (m) => landed(m, 1) },
  flyer: { a: "hodag", b: "mothman", gap: 5, hold: [], ticks: 45, foe: (_m, n) => ({ up: n % 20 < 14 }) },
  "small-tall": { a: "squonk", b: "sasquatch", gap: 3, hold: [], ticks: 60 },
  // what a jab is worth (#8255): a swing it glances off, two wind-ups it stops, a foe thrown open, a big swing spent
  armoured: { a: "rougarou", b: "hodag", gap: 3, hold: [], foe: (_m, n) => ({ heavy: n > 2 && n < 6 }), ticks: 90, until: (m) => poise(m.f[1]) === "armour" && wound(m) > 0.85 },
  stoppable: { a: "rougarou", b: "jackalope", gap: 3, hold: [], foe: (_m, n) => ({ heavy: n > 2 && n < 6 }), ticks: 90, until: (m) => wound(m) > 0.5 },
  throwing: { a: "rougarou", b: "black-shuck", gap: 4, hold: [], foe: (_m, n) => ({ special: n > 2 && n < 6 }), ticks: 90, until: (m) => wound(m) > 0.7 },
  opened: { a: "rougarou", b: "sasquatch", gap: 2.4, hold: (m) => (wound(m) > 0.88 ? ["guard"] : []), foe: (_m, n) => ({ heavy: n > 2 && n < 6 }), ticks: 120, until: (m) => m.f[1].open > 0 && m.f[1].t > 9 },
  spent: { a: "rougarou", b: "minotaur", gap: 6, hold: [], foe: (_m, n) => ({ heavy: n > 2 && n < 6 }), ticks: 140, until: (m) => { const f = m.f[1], s = f.act && swingOf(f); return !!s && f.t > s.startup + s.active + s.recovery * 0.45; } },
};

/** Stands the two `gap` apart across the ring's middle, facing. */
export function stand(m: Match, gap: number) {
  for (const [i, f] of ([m.f[0], m.f[1]] as const).entries()) {
    Object.assign(f.pos, { x: 0, y: 0, z: (i ? 0.5 : -0.5) * gap });
    Object.assign(f.vel, { x: 0, y: 0, z: 0 });
    f.yaw = i ? -Math.PI / 2 : Math.PI / 2;
  }
}
export const handsOf = (mo: Moment, m: Match, n: number): Input => ({ ...IDLE, ...mo.foe?.(m, n) });
