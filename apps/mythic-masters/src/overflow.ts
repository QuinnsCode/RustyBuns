// Ink can't write off the page (#7210): the Book is the wrapper of every menu out of play, and no title, line or picture
// on one of its pages may sit past the paper. `inkOff()` (mythicMasters.overflow() in the probe) walks every page open
// now and reports each piece of ink whose box goes past its page's box; zero is the only right answer.

/** What counts as a page: the Book's paper (the tome, a loose sheet, a note, the field chart) and the Settings card. */
const PAGES = ".paper, body > .gc-dialog .gc-card";
/** What counts as ink: words and pictures. Markers and tabs hang off the edge on purpose; a decoration is aria-hidden. */
const INK = "h1, h2, h3, h4, p, li, dt, dd, label, output, button, a, img, svg, canvas, figure, table";
const NOT_INK = ".marker, .marker *, .gc-tab, [aria-hidden='true'], [aria-hidden='true'] *";
/** Half-pixel rounding and a pen's swash are not a spill. */
const SLACK = 1.5;

export interface Spill { page: string; ink: string; text: string; side: "left" | "right" | "top" | "bottom"; by: number }

type Box = { left: number; top: number; right: number; bottom: number };

const shown = (el: Element) => !el.closest("[hidden], dialog:not([open])") && getComputedStyle(el).visibility !== "hidden";
const area = (b: Box) => Math.max(0, b.right - b.left) * Math.max(0, b.bottom - b.top);
const cut = (a: Box, b: Box): Box => ({ left: Math.max(a.left, b.left), top: Math.max(a.top, b.top), right: Math.min(a.right, b.right), bottom: Math.min(a.bottom, b.bottom) });

/** The pages open now: outermost only (a sheet inside the tome is the tome's). */
export function openPages(doc: Document = document): HTMLElement[] {
  const all = [...doc.querySelectorAll<HTMLElement>(PAGES)].filter((el) => shown(el) && area(el.getBoundingClientRect()) > 0);
  return all.filter((el) => !all.some((o) => o !== el && o.contains(el)));
}

/** Where `el`'s ink really lies: a text block's words (a long word runs past its own box), else its box. */
function inkBox(el: Element): Box {
  if (el.matches("img, svg, canvas, figure, table")) return el.getBoundingClientRect();
  const r = document.createRange();
  r.selectNodeContents(el);
  const b = r.getBoundingClientRect();
  return area(b) > 0 ? b : el.getBoundingClientRect();
}

const SCROLLS = /auto|scroll/;
/** The part of `box` on the page now: a block that scrolls (the page itself too) keeps the rest a scroll away, still
 * on the paper. A block that only hides its overflow doesn't count: ink cut off at an edge is ink lost. */
function seen(el: Element, page: Element, box: Box): Box {
  let b = box;
  for (let a = el.parentElement; a; a = a.parentElement) {
    const s = getComputedStyle(a);
    if (SCROLLS.test(s.overflowX) || SCROLLS.test(s.overflowY)) b = cut(b, a.getBoundingClientRect());
    if (a === page) break;
  }
  return b;
}

function nameOf(el: Element): string {
  const id = el.id ? `#${el.id}` : "", cls = [...el.classList].slice(0, 2).map((c) => `.${c}`).join("");
  return `${el.tagName.toLowerCase()}${id}${cls}`;
}

/** Every piece of ink past the edge of `page`, and the page itself where it is wider than the screen. */
export function spills(page: HTMLElement): Spill[] {
  const out: Spill[] = [], pb = page.getBoundingClientRect(), where = nameOf(page.closest("section, dialog") ?? page);
  const add = (el: Element, b: Box, edge: Box) => {
    const over = { left: edge.left - b.left, right: b.right - edge.right, top: edge.top - b.top, bottom: b.bottom - edge.bottom };
    const [side, by] = (Object.entries(over) as [Spill["side"], number][]).reduce((m, e) => (e[1] > m[1] ? e : m));
    if (by > SLACK) out.push({ page: where, ink: nameOf(el), text: (el.textContent ?? "").trim().slice(0, 40), side, by: Math.round(by) });
  };
  add(page, pb, { left: 0, top: -Infinity, right: innerWidth, bottom: Infinity });
  for (const el of page.querySelectorAll(INK)) {
    if (el.matches(NOT_INK) || !shown(el)) continue;
    const b = seen(el, page, inkBox(el));
    if (area(b) > 0) add(el, b, pb);
  }
  return out;
}

/** Every spill on every page open now. */
export const inkOff = (doc: Document = document): Spill[] => openPages(doc).flatMap(spills);
