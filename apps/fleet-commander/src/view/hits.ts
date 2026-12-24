// Hits you can see: `Hits` looks at every ship once a frame and draws what changed since the last look. A shield hit is
// a pale blue flare on the shell where it landed; a hull hit is hot sparks off the plating. The rule for which is which
// (`hitOn`) is the one the sound uses, so what you see and what you hear are the same hit. It only reads the sim.
import { HULL, flagship, type Ship, type World } from "../sim/world.ts";
import type { Blasts } from "./blasts.ts";

/** What a look compares a ship with: its shield and hull at the look before. */
export interface Was { shield: number; hull: number }

/** The hit a ship has taken since `was`: on the hull (it thuds and sparks), on the shield (it rings and flares) or none
 *  worth showing. `share` is how much of the hull or shield it took. */
export function hitOn(s: Ship, was: Was): { on: "hull" | "shield"; share: number } | null {
  const hull = (was.hull - s.hull) / s.hullMax, shield = (was.shield - s.shield) / s.shieldMax;
  return hull > 0.002 ? { on: "hull", share: hull } : shield > 0.004 ? { on: "shield", share: shield } : null;
}

export type Part = "shield" | "drive" | "engine";
/** A ship with no drive and engine of its own in the sim shows them going at these shares of its hull. */
const WEAR = { drive: 0.6, engine: 0.3 };
/** A shield that fell counts as up again past this share, so one that flickers near nothing doesn't burst twice. */
const BACK = 0.15;
/** Sim seconds between two puffs of fire from a broken ship, and between two shakes of the flagship's view. */
const VENT = 0.35, REST = 0.3;

const down = (s: Ship, part: Part, was: boolean) =>
  part === "shield" ? s.shield <= (was ? s.shieldMax * BACK : 0)
  : s.core ? s.core[part] <= 0
  : s.hull < s.hullMax * WEAR[part];

interface Seen extends Was { down: Record<Part, boolean>; rang: number; vent: number }

export class Hits {
  private seen = new Map<number, Seen>();
  private shook = -Infinity;
  constructor(private blasts: Blasts) {}

  /** When a ship's shield last took a hit, on the view's clock. */
  rang(id: number) { return this.seen.get(id)?.rang ?? -9; }
  /** Whether a ship's engines are dead in the sim: its lights go out. */
  dark(s: Ship) { return !!s.core && s.core.engine <= 0; }

  /** `shake`: how much of a shake the view takes now (0 for reduced motion, or behind the menu). */
  look(w: World, now: number, shake: number, sees?: Set<number>) {
    for (const s of w.ships) {
      const was = this.seen.get(s.id);
      if (!was) {
        this.seen.set(s.id, { shield: s.shield, hull: s.hull, rang: -9, vent: w.t, down: { shield: down(s, "shield", false), drive: down(s, "drive", false), engine: down(s, "engine", false) } });
        continue;
      }
      const hit = s.dead ? null : hitOn(s, was), shown = !s.dead && (s.side === "navy" || !sees || sees.has(s.id));
      was.shield = s.shield; was.hull = s.hull;
      const r = HULL[s.kind].r, b = this.blasts.for(w.fxN * 64 + s.id);
      if (hit && shown) {
        // Where it came from: the sim keeps the bearings of the last hits, off the ship's bow.
        const from = s.hits.at(-1)?.b ?? 0;
        if (hit.on === "shield") { was.rang = now; b.shieldHit(s.x, s.z, s.a + from, r, hit.share, now); }
        else b.hullHit(s.x, s.z, s.a, from, r, hit.share, now);
        if (s === flagship(w) && shake > 0 && w.t - this.shook > REST) {
          this.shook = w.t;
          b.struck(now, shake * (hit.on === "hull" ? Math.min(0.8, 0.35 + hit.share * 8) : Math.min(0.35, 0.15 + hit.share * 2)));
        }
      }
      for (const part of ["shield", "drive", "engine"] as const) {
        const gone = down(s, part, was.down[part]);
        if (gone && !was.down[part] && shown) b.broke(part, s.x, s.z, s.a, r, now);
        was.down[part] = gone;
      }
      // A broken ship burns on, on the sim's clock: a battle that holds still doesn't.
      if (shown && (was.down.drive || was.down.engine) && w.t >= was.vent) {
        was.vent = w.t + VENT;
        b.burn(s.x, s.z, s.a, r, was.down.engine, now);
      }
    }
  }

  reset() { this.seen.clear(); this.shook = -Infinity; }
}
