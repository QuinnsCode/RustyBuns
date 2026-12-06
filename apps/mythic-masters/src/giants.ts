// The gigantic ones (#7206): a few regions' mythics fight in their lair as a boss many times your size, not a ring
// fight between equals. `giant` is a size the sim reads (roster.ts `body` grows height and radius by it, so the
// hurtbox, reach and the drawn model all follow, and sim.wasm gets the same body), and only the lair fight sets it:
// the same beast met wild, bound or in versus is its own size. Each giant's cosmic moves are two of its own slots,
// renamed and drawn as sky-scale light (cosmic.ts); the sim plays them as the moves they are.
import type { Creature, Slot } from "./roster.ts";

/** How a cosmic move fills the sky: aurora curtains, or stars falling in streaks. */
export type Look = "aurora" | "stars";
export interface Cosmic { slot: Slot; name: string; look: Look; /** The sky's colour while it charges. */ sky: number }
export interface Giant { scale: number; cosmic: Cosmic[] }

export const GIANTS: Readonly<Record<string, Giant>> = {
  // Leeds Point: the devil of the pines, a cosmic shriek under green curtains, then the stars come down.
  "jersey-devil": {
    scale: 4,
    cosmic: [
      { slot: "ultimate", name: "Aurora Shriek", look: "aurora", sky: 0x1f6b58 },
      { slot: "beam", name: "Starfall", look: "stars", sky: 0x2b1d5e },
    ],
  },
  // The river town's omen: red eyes over a violet sky.
  mothman: {
    scale: 3,
    cosmic: [
      { slot: "beam", name: "Omen Lights", look: "aurora", sky: 0x5a1838 },
      { slot: "ultimate", name: "Falling Omen", look: "stars", sky: 0x3a1250 },
    ],
  },
};

/** The giant `c` is in its lair, or `c` as it was when it has none. */
export function giantOf(c: Creature): Creature {
  const g = GIANTS[c.id];
  if (!g) return c;
  const named = new Map(g.cosmic.map((k) => [k.slot, k.name]));
  return { ...c, giant: g.scale, moves: c.moves.map((m) => (named.has(m.slot) ? { ...m, name: named.get(m.slot)! } : m)) };
}

/** The cosmic move fighter `c` is winding up or playing with `slot`, if it is a giant's. */
export const cosmicOf = (c: Creature, slot: Slot | undefined): Cosmic | undefined =>
  c.giant ? GIANTS[c.id]?.cosmic.find((k) => k.slot === slot) : undefined;
