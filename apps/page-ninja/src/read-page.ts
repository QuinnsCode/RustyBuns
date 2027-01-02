// What is on screen right now, as solid boxes: each line of text, each button and field, each picture, where the
// browser drew it. Only what a person can see counts.
import type { Solid } from "./level.ts";

/** A box on the page. `words` is the text it stands for, `img` its picture. */
export interface Thing extends Solid { words?: Range; img?: HTMLImageElement }

const BUTTON = "button, [role=button], input:not([type=hidden]), select, textarea, summary, a[class*=btn i], a[class*=button i]";
const PICTURE = "img, svg, video, canvas, picture";
interface Rect { left: number; top: number; right: number; bottom: number }

const cut = (a: Rect, b: Rect): Rect => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });

export function readPage(w: number, h: number): Thing[] {
  const screen: Rect = { left: 0, top: 0, right: w, bottom: h }, windows = new Map<Element, Rect>(), out: Thing[] = [];
  /** The part of the screen an element's content can show in: the page cut by every box around it that hides overflow. */
  const windowOf = (el: Element | null): Rect => {
    if (!el || el === document.documentElement || el === document.body) return screen;
    const known = windows.get(el);
    if (known) return known;
    const s = getComputedStyle(el), around = windowOf(el.parentElement);
    const r = s.overflow === "visible" && s.clip === "auto" && s.clipPath === "none" ? around : cut(around, el.getBoundingClientRect());
    windows.set(el, r);
    return r;
  };
  const shown = (el: Element) => el.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  /** On top at its middle, not under a menu or a banner. */
  const onTop = (el: Element, r: Rect) => {
    const hit = document.elementFromPoint((r.left + r.right) / 2, (r.top + r.bottom) / 2);
    return !hit || hit.contains(el) || el.contains(hit);
  };
  const add = (el: Element, rect: Rect, kind: Solid["kind"], more: Partial<Thing> = {}) => {
    const r = cut(rect, windowOf(el)), x = Math.round(r.left), y = Math.round(r.top), bw = Math.round(r.right) - x, bh = Math.round(r.bottom) - y;
    // A hairline is no floor, and a box as big as the screen is a backdrop.
    if (bw < 5 || bh < 5 || (bw > w * 0.6 && bh > h * 0.4) || !onTop(el, r)) return;
    out.push({ x, y, w: bw, h: bh, kind, hook: kind !== "text" || !!el.closest("a"), ...more });
  };

  const walk = (el: Element) => {
    if (el.matches("script, style, noscript, template, iframe") || !shown(el)) return;
    const r = el.getBoundingClientRect();
    if (el.matches(BUTTON) && r.width < w * 0.6 && r.height < 90 && r.width > 0) return add(el, r, "button");
    if (el.matches(PICTURE)) return add(el, r, "image", el instanceof HTMLImageElement ? { img: el } : {});
    // A plain coloured bar: a divider, a chart, or the grey stand-in for words still loading.
    if (!el.hasChildNodes() && r.height < 60) { const s = getComputedStyle(el); if (s.backgroundImage !== "none" || !/, 0\)$|transparent/.test(s.backgroundColor)) return add(el, r, "text"); }
    for (const node of (el.shadowRoot ?? el).childNodes) {
      if (node instanceof Element) walk(node);
      else if (node instanceof Text && node.data.trim()) lines(el, node);
    }
  };
  const lines = (el: Element, node: Text) => {
    const whole = document.createRange();
    whole.selectNodeContents(node);
    const all = whole.getBoundingClientRect();
    if (all.bottom < 0 || all.top > h || all.right < 0 || all.left > w) return;
    let line: { range: Range; r: Rect } | null = null;
    const done = () => {
      if (!line) return;
      // From the top of the capitals to the baseline: the box a font reserves is taller than its letters.
      const tall = line.r.bottom - line.r.top;
      add(el, { ...line.r, top: line.r.top + tall * 0.18, bottom: line.r.bottom - tall * 0.14 }, "text", { words: line.range });
      line = null;
    };
    for (const m of node.data.matchAll(/\S+/g)) {
      const range = document.createRange();
      range.setStart(node, m.index);
      range.setEnd(node, m.index + m[0].length);
      const r = range.getClientRects()[0];
      if (!r) continue;
      if (line && Math.abs(line.r.top - r.top) < 3) { line.range.setEnd(node, m.index + m[0].length); line.r = { ...line.r, right: r.right }; }
      else { done(); line = { range, r: { left: r.left, top: r.top, right: r.right, bottom: r.bottom } }; }
    }
    done();
  };
  if (document.body) walk(document.body);
  return out;
}
