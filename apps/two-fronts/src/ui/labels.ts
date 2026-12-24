// Where the labels that follow things in a battle go on a big screen: inside the safe edge, and never one over another.

/** The window that gets the big-screen layout: the same query as big.css's. */
export const BIG_SCREEN = "(min-width: 1100px) and (min-height: 600px)";
/** The share of the screen kept clear on each side: big.css's --edge-x and --edge-y. */
const EDGE = 0.05;

/** A label's box in pixels, and how far off the thing it names is. */
export interface Label { x: number; y: number; w: number; h: number; dist: number }

/** Each label's top left corner, moved inside the safe edge of a W by H screen, or null where a nearer label is in the way. */
export function placeLabels(labels: readonly Label[], W: number, H: number): ({ x: number; y: number } | null)[] {
  const inside = (v: number, size: number, full: number) => Math.max(full * EDGE, Math.min(full * (1 - EDGE) - size, v));
  const boxes = labels.map((l) => ({ ...l, x: inside(l.x, l.w, W), y: inside(l.y, l.h, H) }));
  const kept: Label[] = [];
  for (const a of [...boxes].sort((p, q) => p.dist - q.dist))
    if (!kept.some((k) => a.x < k.x + k.w && k.x < a.x + a.w && a.y < k.y + k.h && k.y < a.y + a.h)) kept.push(a);
  return boxes.map((l) => (kept.includes(l) ? { x: l.x, y: l.y } : null));
}
