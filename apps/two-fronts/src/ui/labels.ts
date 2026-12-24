// Where the labels that follow things in a battle go on a big screen: inside the safe edge, and never over the mission card or each other.

/** The window that gets the big-screen layout: the same query as big.css's. */
export const BIG_SCREEN = "(min-width: 1100px) and (min-height: 600px)";
/** The share of the screen kept clear on each side: big.css's --edge-x and --edge-y. */
const EDGE = 0.05;

/** A place on the screen, in pixels. */
export interface Box { x: number; y: number; w: number; h: number }
/** A label's box, and how far off the thing it names is. A `minor` one (a grenade crate's) gives way to any that isn't. */
export interface Label extends Box { dist: number; minor?: boolean }

/** Each label's top left corner, moved inside the safe edge of a W by H screen, or null where `card` or a label that goes first is in the way. */
export function placeLabels(labels: readonly Label[], W: number, H: number, card: Box | null = null): ({ x: number; y: number } | null)[] {
  const inside = (v: number, size: number, full: number) => Math.max(full * EDGE, Math.min(full * (1 - EDGE) - size, v));
  const boxes = labels.map((l) => ({ ...l, x: inside(l.x, l.w, W), y: inside(l.y, l.h, H) }));
  const kept: Box[] = card ? [card] : [];
  for (const a of [...boxes].sort((p, q) => Number(!!p.minor) - Number(!!q.minor) || p.dist - q.dist))
    if (!kept.some((k) => a.x < k.x + k.w && k.x < a.x + a.w && a.y < k.y + k.h && k.y < a.y + a.h)) kept.push(a);
  return boxes.map((l) => (kept.includes(l) ? { x: l.x, y: l.y } : null));
}
