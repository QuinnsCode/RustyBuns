// The moments of a battle worth a camera: a capital ship lost (theirs or yours), a hull on a mine, a big ship cut to
// a third, a sapper's charge going off. `Watch` looks at the battle after each tick and says when one happens; no DOM
// and no three.js. `setpiece.ts` turns one into a short film of the battle as it stands.
import type { ShipKind } from "../names.ts";
import type { Ship, World } from "../sim/world.ts";

export const MOMENTS = ["lost", "mine", "charge", "crippled"] as const;
export type MomentKind = (typeof MOMENTS)[number];
export interface Moment { kind: MomentKind; ship: number }

/** Ships big enough to stop for. A corvette is not. */
const BIG: ReadonlySet<ShipKind> = new Set(["dreadnought", "destroyer", "carrier", "cruiser", "bulwark", "station", "frigate", "sensor", "tender", "minelayer"]);
/** Battle seconds between two set pieces, by what the next one is: a loss is worth breaking in for sooner. */
export const REST: Record<MomentKind, number> = { lost: 14, charge: 8, mine: 40, crippled: 45 };
/** A ship is crippled under this share of its hull. */
export const CRIPPLED = 0.35;

type Mark = { dead: boolean; mined: number; charged: number; low: boolean };
const markOf = (s: Ship): Mark => ({ dead: s.dead, mined: s.strikes ?? 0, charged: s.charged ?? 0, low: s.hull < s.hullMax * CRIPPLED });

export class Watch {
  private was = new Map<number, Mark>();
  private last = -Infinity;
  /** Kinds shown once each a battle, past the losses: the second mine is not news. */
  private shown = new Set<string>();

  constructor(w: World) { for (const s of w.ships) this.was.set(s.id, markOf(s)); }

  /** After a tick: the best moment in it, or null. `seen` says whether you can see a ship (the theater's fog). */
  see(w: World, seen: (s: Ship) => boolean = () => true): Moment | null {
    let best: Moment | null = null;
    for (const s of w.ships) {
      const was = this.was.get(s.id) ?? { dead: false, mined: 0, charged: 0, low: false }, now = markOf(s);
      this.was.set(s.id, now);
      // A ship that jumped is gone but not lost.
      if (!BIG.has(s.kind) || s.core?.jumped || (s.side === "rim" && !seen(s))) continue;
      const kind: MomentKind | null = !was.dead && now.dead ? "lost" : s.dead ? null : now.charged > was.charged ? "charge" : now.mined > was.mined ? "mine" : !was.low && now.low ? "crippled" : null;
      if (!kind || (kind !== "lost" && this.shown.has(`${kind} ${s.side}`))) continue;
      if (!best || MOMENTS.indexOf(kind) < MOMENTS.indexOf(best.kind)) best = { kind, ship: s.id };
    }
    // The flagship going is always shown: nothing comes after it.
    if (!best || (w.t - this.last < REST[best.kind] && !(best.kind === "lost" && best.ship === w.flagship))) return null;
    return best;
  }

  /** `m` went up on the screen: rest before the next. */
  show(w: World, m: Moment) {
    this.last = w.t;
    const s = w.ships.find((o) => o.id === m.ship);
    if (s && m.kind !== "lost") this.shown.add(`${m.kind} ${s.side}`);
  }
}
