// Menus on a gamepad (and the arrow keys): focus moves the way the screen is laid out, A presses, B goes back, Start is
// the game's. `pickNext` is pure; `createPadMenu` reads the pad once a frame and moves the page's own focus, so a menu
// stays plain buttons, sliders and links. While the pad was the last input, <html data-pad> is set: draw the focus ring
// from that (`html[data-pad] :focus`), since a browser doesn't count focus moved by a script as :focus-visible.
import { type PadSnapshot, deadZone, firstPad } from "./gamepad.ts";

export type Dir = "up" | "down" | "left" | "right";
export interface Box { x: number; y: number; w: number; h: number }

/** The box to move to from `from`, as an index into `boxes`, or -1 when nothing lies that way. Near beats far; in line beats beside. */
export function pickNext(from: Box, boxes: readonly Box[], dir: Dir): number {
  const across = dir === "left" || dir === "right", sign = dir === "right" || dir === "down" ? 1 : -1;
  // Along the way you pressed, and across it: each box as a start, a length and a middle.
  const span = (b: Box) => across ? { a: b.x, al: b.w, c: b.y, cl: b.h } : { a: b.y, al: b.h, c: b.x, cl: b.w };
  const f = span(from);
  let best = -1, least = Infinity;
  boxes.forEach((b, i) => {
    const t = span(b);
    // Its middle must be past yours, and its near edge past your middle, or it is beside you and not that way.
    const ahead = (t.a + t.al / 2 - f.a - f.al / 2) * sign;
    const near = sign > 0 ? t.a - (f.a + f.al / 2) : f.a + f.al / 2 - (t.a + t.al);
    if (ahead <= 1 || near < -1) return;
    const gap = Math.max(0, sign > 0 ? t.a - f.a - f.al : f.a - t.a - t.al);
    const off = Math.max(0, t.c - f.c - f.cl, f.c - t.c - t.cl);
    // Left and right stay in the row: a box that shares none of it is not beside you.
    if (across && off > 0) return;
    const score = gap + off * 3 + Math.abs(t.c + t.cl / 2 - f.c - f.cl / 2) * 0.2;
    if (score < least) least = score, best = i;
  });
  return best;
}

const FOCUSABLE = "button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex='-1'])";
type Focusable = HTMLElement | SVGElement;
const isFocusable = (el: Element | null): el is Focusable => el instanceof HTMLElement || el instanceof SVGElement;
const boxOf = (el: Element): Box => { const r = el.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };

/** What the pad can land on inside these roots now: not disabled, not hidden, not empty. */
export function focusables(roots: readonly Element[]): Focusable[] {
  const out = new Set<Focusable>();
  for (const root of roots) for (const el of root.querySelectorAll(FOCUSABLE)) {
    if (!isFocusable(el) || el.matches(":disabled, [aria-disabled='true'], [aria-hidden='true'] *")) continue;
    const b = boxOf(el);
    if (b.w > 0 && b.h > 0 && el.checkVisibility({ visibilityProperty: true })) out.add(el);
  }
  return [...out];
}

/** The bar pinned over a scrolling list that `el` sits in (a sticky head or foot), if any. */
function pinned(el: Element, root: Element): Element | null {
  for (let p: Element | null = el; p && p !== root; p = p.parentElement) if (getComputedStyle(p).position === "sticky") return p;
  return null;
}

/** Left or right on a slider or a list moves its value, as the arrow keys would; true when it took the press. */
function nudge(el: Element, by: 1 | -1): boolean {
  if (el instanceof HTMLInputElement && el.type === "range") by > 0 ? el.stepUp() : el.stepDown();
  else if (el instanceof HTMLSelectElement) el.selectedIndex = Math.max(0, Math.min(el.options.length - 1, el.selectedIndex + by));
  else return false;
  for (const type of ["input", "change"]) el.dispatchEvent(new Event(type, { bubbles: true }));
  return true;
}

export interface PadMenuOpts {
  /** What focus may be in now (the dialog over the menu, not both), read again every frame; null or none means no menu is up. */
  scope: () => Element | readonly Element[] | null;
  /** False while something else owns the pad (a battle, a key being rebound). */
  enabled?: () => boolean;
  /** Where focus starts on a screen; the first focusable if left out. */
  first?: (root: Element) => Element | null;
  /** A name for an element that survives a redraw, to land on the same one after the menu rebuilds itself. */
  key?: (el: Element) => string | null;
  /** A, before the press; return true to take it. */
  onA?: (el: Element) => boolean | void;
  onB?: () => void;
  /** Start, menu or no menu: pause and resume. */
  onStart?: () => void;
  onShoulder?: (dir: -1 | 1) => void;
  onTrigger?: (dir: -1 | 1) => void;
  /** Focus moved by the pad or the arrows (a tick sound). */
  onMove?: (el: Element) => void;
  /** The arrow keys move focus the same way; true if left out. */
  arrows?: boolean;
  /** The pads, for a test. */
  read?: () => ArrayLike<PadSnapshot | null>;
}

/** Held, the stick or the d-pad moves again after this many ms, then every `EVERY`. */
const WAIT = 380, EVERY = 110;
const ARROWS: Record<string, Dir> = { ArrowUp: "up", ArrowDown: "down", ArrowLeft: "left", ArrowRight: "right" };

/** Drives the menus with a pad. Call `step(now)` once a frame; it answers whether a menu has the pad, so the game can sit that frame out. */
export function createPadMenu(o: PadMenuOpts) {
  let prev = new Set<number>(), held: Dir | null = null, again = 0;
  let last: Box | null = null, lastKey: string | null = null, lastRoot: Element | undefined;
  const html = document.documentElement;
  const roots = (): readonly Element[] => { const s = o.scope(); return s === null ? [] : s instanceof Element ? [s] : s; };
  const note = (el: Element) => { last = boxOf(el), lastKey = o.key?.(el) ?? null; };

  function focus(el: Focusable) {
    el.focus({ preventScroll: true });
    el.scrollIntoView({ block: "nearest", inline: "nearest" });
    note(el);
  }
  /** What has focus in the menu now; after a redraw or on a new screen, the one it should have. */
  function here(): { el: Focusable | null; landed: boolean } {
    const rs = roots(), at = document.activeElement;
    const fresh = rs[0] !== lastRoot;
    lastRoot = rs[0];
    if (isFocusable(at) && rs.some((r) => r.contains(at)) && at.checkVisibility({ visibilityProperty: true })) return note(at), { el: at, landed: false };
    const all = focusables(rs);
    let to: Element | null | undefined;
    if (!fresh && lastKey) to = all.find((e) => o.key?.(e) === lastKey);
    if (!to && !fresh && last) {
      const from = last, mid = (b: Box) => Math.hypot(b.x + b.w / 2 - from.x - from.w / 2, b.y + b.h / 2 - from.y - from.h / 2);
      to = all.reduce<Focusable | null>((a, b) => (!a || mid(boxOf(b)) < mid(boxOf(a)) ? b : a), null);
    }
    if (!to && rs[0]) to = o.first?.(rs[0]);
    const el = all.find((e) => e === to) ?? all[0] ?? null;
    if (el) focus(el);
    return { el, landed: true };
  }
  function move(dir: Dir) {
    const { el, landed } = here();
    if (!el || landed) return;
    if ((dir === "left" || dir === "right") && nudge(el, dir === "right" ? 1 : -1)) return;
    const rs = roots(), from = boxOf(el), pick = (els: Focusable[]) => els[pickNext(from, els.map(boxOf), dir)];
    const all = focusables(rs).filter((e) => e !== el);
    let next = pick(all);
    // A pinned bar covers the rows that scroll under it: they come first, the bar once the list has run out that way.
    const bar = next && rs.map((r) => pinned(next!, r)).find(Boolean), list = bar?.parentElement;
    if (bar && list?.contains(el) && !bar.contains(el)) next = pick(all.filter((e) => list.contains(e) && !bar.contains(e))) ?? next;
    if (next) focus(next), o.onMove?.(next);
  }
  function press() {
    const { el, landed } = here();
    if (!el || landed || o.onA?.(el) === true) return;
    // A real button's click() also submits its form; an SVG one has only the event.
    if (el instanceof HTMLElement) el.click();
    else el.dispatchEvent(new MouseEvent("click", { bubbles: true, cancelable: true }));
  }

  const onKey = (e: KeyboardEvent) => {
    const dir = ARROWS[e.key];
    delete html.dataset.pad;
    if (!dir || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || o.arrows === false || o.enabled?.() === false || !roots().length) return;
    // A field keeps its own arrows: the caret in text, the value of a slider or a list.
    const at = document.activeElement;
    if (at instanceof HTMLSelectElement || at instanceof HTMLTextAreaElement) return;
    if (at instanceof HTMLInputElement && (dir === "left" || dir === "right")) return;
    e.preventDefault();
    html.dataset.pad = "";
    move(dir);
  };
  const onPointer = () => { delete html.dataset.pad; };
  window.addEventListener("keydown", onKey);
  window.addEventListener("pointerdown", onPointer);
  window.addEventListener("pointermove", onPointer);

  return {
    move, press,
    step(now: number): boolean {
      const pad = firstPad(o.read?.());
      const down = new Set<number>();
      pad?.buttons.forEach((b, i) => { if (b.pressed || (b.value ?? 0) > 0.5) down.add(i); });
      const hit = (i: number) => down.has(i) && !prev.has(i);
      const s = deadZone(pad?.axes[0] ?? 0, pad?.axes[1] ?? 0, 0.4);
      const dir: Dir | null = down.has(12) ? "up" : down.has(13) ? "down" : down.has(14) ? "left" : down.has(15) ? "right"
        : !s.x && !s.y ? null : Math.abs(s.x) > Math.abs(s.y) ? (s.x > 0 ? "right" : "left") : s.y > 0 ? "down" : "up";
      const used = [...down].some((i) => !prev.has(i)) || (dir !== null && dir !== held);
      const on = o.enabled?.() !== false, menu = on && roots().length > 0;
      if (used && on) html.dataset.pad = "";
      const turned = dir !== held, start = hit(9), a = hit(0), b = hit(1), lb = hit(4), rb = hit(5), lt = hit(6), rt = hit(7);
      // Remembered before anything is called: a callback may open another screen, or throw.
      prev = down, held = dir;
      if (dir && turned) again = now + WAIT;
      if (!on) return false;
      if (start) { o.onStart?.(); return menu; }
      if (!menu) { lastRoot = undefined; return false; }
      if ("pad" in html.dataset) here();
      if (dir && (turned || now >= again)) { if (!turned) again = now + EVERY; move(dir); }
      if (a) press();
      else if (b) o.onB?.();
      else if (lb || rb) o.onShoulder?.(rb ? 1 : -1);
      else if (lt || rt) o.onTrigger?.(rt ? 1 : -1);
      return true;
    },
    destroy() {
      window.removeEventListener("keydown", onKey);
      window.removeEventListener("pointerdown", onPointer);
      window.removeEventListener("pointermove", onPointer);
      delete html.dataset.pad;
    },
  };
}
export type PadMenu = ReturnType<typeof createPadMenu>;
