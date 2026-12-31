// Where a name tag goes on the screen (#8607). It stands centred over its spot, its bottom edge on it. Near an edge
// of the screen it slides in until the whole of it shows; the mark over a person's head stays on the person. Where
// that would cover more of the map card or a round button than before, it goes to the nearest height clear of them.
import { clamp } from "@rustybuns/util";

export interface Size { w: number; h: number }
export interface Box { left: number; top: number; right: number; bottom: number }
/** Pixels kept between a tag and the edge, or what it steps clear of. */
export const EDGE = 8;
/** How much of the way to where it belongs a tag stepping clear goes each frame. */
const EASE = 0.25;

/** The bottom middle of a tag of `size` whose spot is at (x, y), on a `screen` with `cards` it may not slide over. */
export function tagAt(x: number, y: number, size: Size, screen: Size, cards: readonly Box[]): { x: number; y: number } {
  const half = size.w / 2, inX = size.w + EDGE * 2 > screen.w ? screen.w / 2 : clamp(x, half + EDGE, screen.w - half - EDGE), low = Math.max(EDGE, screen.h - size.h - EDGE);
  const covers = (cx: number, top: number) => cards.reduce((sum, c) => sum + Math.max(0, Math.min(cx + half, c.right) - Math.max(cx - half, c.left)) * Math.max(0, Math.min(top + size.h, c.bottom) - Math.max(top, c.top)), 0);
  let top = clamp(y - size.h, EDGE, low);
  if (covers(inX, top) > covers(x, y - size.h)) {
    const from = top;
    let best = Infinity;
    for (const c of cards) for (const v of [c.top - EDGE - size.h, c.bottom + EDGE]) if (v >= EDGE && v <= low && Math.abs(v - from) < best && !covers(inX, v)) { best = Math.abs(v - from); top = v; }
  }
  return { x: inX, y: top + size.h };
}

// A tag's size comes from an observer, not from asking the page each frame: that would lay it out again for every tag.
const sizes = new WeakMap<Element, Size>();
let watch: ResizeObserver | undefined;
function sizeOf(el: HTMLElement): Size {
  const had = sizes.get(el);
  if (had) return had;
  const now = { w: el.offsetWidth, h: el.offsetHeight };
  sizes.set(el, now);
  (watch ??= new ResizeObserver((all) => { for (const e of all) { const b = e.borderBoxSize[0]; if (b?.inlineSize) sizes.set(e.target, { w: b.inlineSize, h: b.blockSize }); } })).observe(el, { box: "border-box" });
  return now;
}
let cards: Box[] = [], cardsAt = -1e9;
/** The map card and the round buttons, looked up again twice a second: they come, go and grow. */
function cardsNow(): readonly Box[] {
  if (performance.now() - cardsAt < 500) return cards;
  cardsAt = performance.now();
  return (cards = [...document.querySelectorAll("#worldHud .place, #openJournal, #buttons button, .gc-cog")].flatMap((e) => { const r = e.getBoundingClientRect(); return r.width ? [r] : []; }));
}
/** How far each tag now stands above or below its spot, so that stepping clear is a glide and not a jump. */
const lifts = new WeakMap<Element, number>();
/** Puts a tag that shows over a spot, given where the camera sees it (-1 to 1 across and up, as `project` gives). */
export function placeTag(el: HTMLElement, at: { x: number; y: number }) {
  const y = ((1 - at.y) / 2) * innerHeight, p = tagAt(((at.x + 1) / 2) * innerWidth, y, sizeOf(el), { w: innerWidth, h: innerHeight }, cardsNow());
  const want = p.y - y, had = lifts.get(el) ?? want, lift = Math.abs(want - had) < 1 ? want : had + (want - had) * EASE;
  lifts.set(el, lift);
  el.style.left = `${p.x}px`; el.style.top = `${y + lift}px`;
}
