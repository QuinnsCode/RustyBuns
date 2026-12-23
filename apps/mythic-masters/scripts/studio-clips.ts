// Every move the animation studio plays (scripts/studio.ts): each is a script of button presses for the real sim, so what
// you scrub is what a fight shows. The creature starts at the ring's middle facing +x, toward its foe.
import type { Legs, Paces } from "../src/beasts.ts";
import { IDLE, step, type Fighter, type Input, type Match } from "../src/sim.ts";

export interface Clip {
  id: string; name: string; group: string;
  /** Frames recorded, and frames played first and thrown away (a walk settling into its stride). */
  length: number; lead?: number;
  /** How far off the foe stands, in metres. Default 6: out of reach. "touch" stands it inside a strike's reach. */
  gap?: number | "touch";
  /** Sets the fighter up before the first frame. */
  set?: (me: Fighter, foe: Fighter) => void;
  /** Its buttons on frame `t` (0 is the first recorded frame; the lead runs from -lead). */
  keys?: (t: number, me: Fighter, foe: Fighter) => Partial<Input>;
  foeKeys?: (t: number, me: Fighter, foe: Fighter) => Partial<Input>;
  only?: (me: Fighter) => boolean;
  /** Legs to try on, for the owner to judge, that the game doesn't wear yet: this creature's, and at which paces. */
  draft?: { id: string; legs: Paces };
}

const tap = (k: keyof Input, at = 6, long = 3) => (t: number): Partial<Input> => (t >= at && t < at + long ? { [k]: true } : {});
const full = (f: Fighter) => { f.energy = 100; };
const flies = (f: Fighter) => f.b.air === "flight";
/** Out over the ring's edge, falling past the lip, holding back toward it: how a fighter really gets to the ledge. */
const overEdge = (f: Fighter) => { f.pos = { x: -16.35, y: -0.5, z: 0 }; f.vel = { x: 0, y: -2, z: 0 }; f.onGround = false; f.yaw = 0; };
const ledge = (then: (t: number) => Partial<Input>) => (t: number, me: Fighter): Partial<Input> => (me.state === "ledge" ? then(t) : t < 20 ? { mx: 1 } : {});

/** The hodag giving ground: short low steps on diagonal pairs, the hinds reaching back, its face and weight on the foe. */
const BACK_DRAFT: Legs = { square: 0, roll: 0.03, bend: 0.08, shift: 0.03, tip: 0.05, turn: 0.4, nod: 0.2, back: 0.04, narrow: 0.85, wide: 1.05, out: 0.03, liftF: 0.4, liftH: 0.4, toeF: 0.4, toeH: 0.4, slow: 1.1, lean: -0.4 };
/** And going round one: less side-on than the plain stance, so no leg has to cross under it. */
const SIDE_DRAFT: Legs = { square: 0.3, roll: 0.03, bend: 0.05, shift: 0.03, tip: 0.05, turn: 0.4, nod: 0.2, back: 0.04, narrow: 0.95, wide: 1.05, out: 0, liftF: 0.4, liftH: 0.4, toeF: 0.4, toeH: 0.4, slow: 1.15, lean: 0 };
const GROUND_DRAFT = { id: "hodag", legs: { back: BACK_DRAFT, side: SIDE_DRAFT } };

export const CLIPS: Clip[] = [
  { id: "idle", name: "Stand", group: "On its feet", length: 180, lead: 60 },
  { id: "walk", name: "Walk", group: "On its feet", length: 190, lead: 90, gap: 14, set: (f) => { f.pos.x = -8; }, keys: () => ({ mx: 0.2 }) },
  { id: "trot", name: "Trot", group: "On its feet", length: 120, lead: 60, gap: 14, set: (f) => { f.pos.x = -8; }, keys: () => ({ mx: 0.4 }) },
  { id: "run", name: "Run", group: "On its feet", length: 100, lead: 50, gap: 22, set: (f) => { f.pos.x = -11; }, keys: () => ({ mx: 1 }) },
  { id: "back", name: "Back away", group: "On its feet", length: 100, lead: 40, gap: 4, set: (f) => { f.pos.x = 8; }, keys: () => ({ mx: -1 }) },
  { id: "back-draft", name: "Back away, proposed", group: "On its feet", length: 100, lead: 40, gap: 4, set: (f) => { f.pos.x = 8; }, keys: () => ({ mx: -1 }), draft: GROUND_DRAFT },
  { id: "circle", name: "Circle the foe", group: "On its feet", length: 120, lead: 40, gap: 5, keys: (_, me, foe) => { const a = Math.atan2(foe.pos.z - me.pos.z, foe.pos.x - me.pos.x); return { mx: -Math.sin(a), mz: Math.cos(a) }; } },
  { id: "circle-draft", name: "Circle the foe, proposed", group: "On its feet", length: 120, lead: 40, gap: 5, keys: (_, me, foe) => { const a = Math.atan2(foe.pos.z - me.pos.z, foe.pos.x - me.pos.x); return { mx: -Math.sin(a), mz: Math.cos(a) }; }, draft: GROUND_DRAFT },
  { id: "stop", name: "Start and stop", group: "On its feet", length: 120, gap: 14, set: (f) => { f.pos.x = -8; }, keys: (t) => (t > 10 && t < 60 ? { mx: 1 } : {}) },
  { id: "turn", name: "Turn about", group: "On its feet", length: 110, lead: 20, gap: 5, foeKeys: () => ({}), set: (f) => { f.yaw = Math.PI; } },
  { id: "dash", name: "Dash in", group: "On its feet", length: 60, gap: 14, set: (f) => { f.pos.x = -6; }, keys: (t) => ({ ...tap("dash")(t), ...(t >= 5 && t < 20 ? { mx: 1 } : {}) }) },
  { id: "sidestep", name: "Dash aside", group: "On its feet", length: 60, keys: (t) => ({ ...tap("dash")(t), ...(t >= 5 && t < 20 ? { mz: 1 } : {}) }) },
  { id: "guard", name: "Guard", group: "On its feet", length: 80, keys: (t) => ({ guard: t > 10 && t < 60 }) },

  { id: "hop", name: "Short hop", group: "In the air", length: 70, keys: tap("up", 6, 2) },
  { id: "jump", name: "Jump and land", group: "In the air", length: 90, keys: tap("up", 6, 30) },
  { id: "double", name: "Jump twice", group: "In the air", length: 120, keys: (t) => ({ up: (t >= 6 && t < 26) || (t >= 32 && t < 50) }), only: (f) => !flies(f) },
  { id: "fly", name: "Fly", group: "In the air", length: 120, lead: 70, gap: 14, set: (f) => { f.pos.x = -8; }, keys: (t) => ({ up: (t >= -68 && t < -50) || (t >= -44 && t < -20), mx: 0.7 }), only: flies },

  { id: "light", name: "Light", group: "Attacks", length: 60, gap: "touch", keys: tap("light") },
  { id: "heavy", name: "Strong", group: "Attacks", length: 100, gap: "touch", keys: tap("heavy") },
  { id: "charged", name: "Strong, held", group: "Attacks", length: 150, gap: "touch", keys: tap("heavy", 6, 60) },
  { id: "launcher", name: "Launcher", group: "Attacks", length: 100, gap: "touch", keys: (t) => ({ ...tap("heavy", 8)(t), up: t >= 8 && t < 11 }) },
  { id: "special", name: "Special", group: "Attacks", length: 90, keys: tap("special"), set: full },
  { id: "beam", name: "Big", group: "Attacks", length: 130, gap: 4, keys: tap("big", 6, 40), set: full },
  { id: "ultimate", name: "Signature", group: "Attacks", length: 150, gap: "touch", keys: tap("ultimate"), set: full },
  { id: "whiff", name: "Strong that misses", group: "Attacks", length: 100, keys: tap("heavy") },

  { id: "jabbed", name: "Takes a light", group: "Taking a blow", length: 70, gap: "touch", foeKeys: tap("light") },
  { id: "struck", name: "Takes a strong", group: "Taking a blow", length: 130, gap: "touch", foeKeys: tap("heavy") },
  { id: "launched", name: "Is launched", group: "Taking a blow", length: 150, gap: "touch", foeKeys: (t) => ({ ...tap("heavy", 8)(t), up: t >= 8 && t < 11 }) },
  { id: "blocks", name: "Blocks a strong", group: "Taking a blow", length: 100, gap: "touch", keys: (t) => ({ guard: t > 2 && t < 70 }), foeKeys: tap("heavy") },

  { id: "hang", name: "Hang", group: "At the ledge", length: 80, set: overEdge, keys: ledge(() => ({})) },
  { id: "climb", name: "Climb up", group: "At the ledge", length: 90, set: overEdge, keys: ledge((t) => (t > 40 ? { mx: 1 } : {})) },
  { id: "ledge-jump", name: "Jump up", group: "At the ledge", length: 100, set: overEdge, keys: ledge((t) => (t > 40 ? { up: true } : {})) },
];

/** Stands the two fighters where the clip wants them. */
export function place(m: Match, clip: Clip) {
  const [me, foe] = m.f;
  me.pos = { x: 0, y: 0, z: 0 }; me.vel = { x: 0, y: 0, z: 0 }; me.yaw = 0; me.onGround = true;
  clip.set?.(me, foe);
  const gap = clip.gap === "touch" ? me.b.radius + foe.b.radius + 0.35 : clip.gap ?? 6;
  foe.pos = { x: Math.min(15, Math.max(me.pos.x, -15) + gap), y: 0, z: 0 }; foe.vel = { x: 0, y: 0, z: 0 }; foe.yaw = Math.PI; foe.onGround = true;
}

/** One frame of the clip in the real sim. */
export function play(m: Match, clip: Clip, t: number) {
  const [me, foe] = m.f;
  step(m, [{ ...IDLE, ...clip.keys?.(t, me, foe) }, { ...IDLE, ...clip.foeKeys?.(t, me, foe) }]);
}
