// Drag orders (#6822): the plain geometry under one gesture for a mouse and a finger alike. main.ts owns the pointer
// handlers and turns a release into an order; this says where a wing is heading and which wings a sweep crosses.
import { alive, ship, wing, zoneCentre, type Wing, type WingOrder, type World } from "../sim/world.ts";

export type Pt = { x: number; z: number };

/** Held this long on a wing before it moves, a drag draws a route instead of giving a straight order. */
export const HOLD_MS = 350;
/** Let go this close (screen pixels) to where the drag began and nothing is ordered. */
export const CANCEL_PX = 28;

/** Where an order sends a wing, if it says: the spot it patrols, or the ship or wing it goes for. */
export function endOf(w: World, o: WingOrder): Pt | undefined {
  if (o.k === "patrol") return o;
  if (o.k === "man") return wing(w, o.target);
  if (o.k === "attack" || o.k === "escort") return o.targetIs === "ship" ? ship(w, o.target) : wing(w, o.target);
  return undefined;
}

/** What a wing's order points at: as `endOf`, and its deck when it's going home, its zone's middle when zoning. */
export const orderGoal = (w: World, g: Wing): Pt | undefined =>
  g.order.k === "return" ? ship(w, g.home) : g.order.k === "zone" ? zoneCentre(w, g, g.order) : endOf(w, g.order);

/** Where a wing is heading next: its next route point, its flank, or what its order points at. */
export const wingGoal = (w: World, g: Wing): Pt | undefined => g.route[0] ?? g.waypoint ?? orderGoal(w, g);

/** Do segments a-b and c-d cross? */
export function crosses(a: Pt, b: Pt, c: Pt, d: Pt): boolean {
  const side = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.z - p.z) - (q.z - p.z) * (r.x - p.x));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

/** Your wings out on the table whose path (from where they are to where they're heading) the sweep a-b cuts. */
export function crossedWings(w: World, a: Pt, b: Pt): Wing[] {
  return w.wings.filter((g) => {
    if (g.side !== "navy" || g.state !== "out" || !alive(g).length) return false;
    const to = wingGoal(w, g);
    return !!to && crosses(a, b, g, to);
  });
}

/** Spots for `n` wings spread evenly along a-b: a battle line. */
export const alongLine = (a: Pt, b: Pt, n: number): Pt[] =>
  Array.from({ length: n }, (_, i) => { const t = (i + 0.5) / n; return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t }; });
