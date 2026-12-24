// The Book's dial: its five chapters round a wheel in the middle of the screen, up only while you choose. Hold the
// Book's key (or Start) and push the mouse or stick toward a chapter, let go and the Book opens there; or press the
// little wheel at the foot of the screen and click one. A tap of the key still opens the Book where you left it (main.ts).
import { esc } from "@rustybuns/util";
import { emblem, type Chapter } from "./ornaments.ts";

/** How long the key is held before it is the dial you want and not the Book. */
export const HOLD_MS = 180;
const OUT = 176, IN = 74, MID = 126, DEAD = 16, REACH = 70;
/** Which of `n` chapters lies toward (x, y) from the middle, the first at the top and round to the right; null in the middle. */
export function toward(x: number, y: number, n: number, dead = DEAD): number | null {
  if (Math.hypot(x, y) < dead) return null;
  return Math.round((((Math.atan2(x, -y) + Math.PI * 2) % (Math.PI * 2)) / (Math.PI * 2)) * n) % n;
}
const on = (r: number, deg: number) => { const a = ((deg - 90) * Math.PI) / 180; return [+(200 + r * Math.cos(a)).toFixed(1), +(200 + r * Math.sin(a)).toFixed(1)] as const; };
/** The little wheel at rest: the dial's five parts round an open book. */
export const dialRest = (n: number) => `<svg viewBox="0 0 64 64" aria-hidden="true"><circle class="disc" cx="32" cy="32" r="30"/>${Array.from({ length: n }, (_, i) => {
  const p = (d: number) => { const a = ((d - 90) * Math.PI) / 180; return `${(32 + 25 * Math.cos(a)).toFixed(1)} ${(32 + 25 * Math.sin(a)).toFixed(1)}`; }, turn = 360 / n;
  return `<path class="part" d="M${p(i * turn - turn / 2 + 5)}A25 25 0 0 1 ${p(i * turn + turn / 2 - 5)}"/>`;
}).join("")}<g transform="translate(18.8 18.8) scale(1.1)"><path d="M12 7v14M3 18V4h5a4 4 0 0 1 4 3 4 4 0 0 1 4-3h5v14h-6a3 3 0 0 0-3 3 3 3 0 0 0-3-3z"/></g></svg>`;

export function dial(chapters: readonly (readonly [Chapter, string])[], opened: (i: number) => void) {
  const n = chapters.length, turn = 360 / n;
  const el = Object.assign(document.createElement("div"), { id: "bookDial", className: "book-dial", hidden: true });
  el.setAttribute("role", "menu"); el.setAttribute("aria-label", "The Book's chapters");
  el.innerHTML = `<div class="wheel"><svg viewBox="0 0 400 400" aria-hidden="true"><circle class="disc" cx="200" cy="200" r="184"/>${chapters.map((_, i) => {
    const m = i * turn, a = on(OUT, m - turn / 2 + 0.8), b = on(OUT, m + turn / 2 - 0.8), c = on(IN, m + turn / 2 - 2), d = on(IN, m - turn / 2 + 2);
    return `<path class="part" d="M${a}A${OUT} ${OUT} 0 0 1 ${b}L${c}A${IN} ${IN} 0 0 0 ${d}z"/>`;
  }).join("")}<circle class="hub" cx="200" cy="200" r="62"/><circle class="rim" cx="200" cy="200" r="52"/><g class="stick"><circle class="knob" cx="200" cy="200" r="25"/><circle class="knob-ring" cx="200" cy="200" r="15"/></g></svg>`
    + chapters.map(([id, label], i) => { const [x, y] = on(MID, i * turn); return `<button type="button" role="menuitem" data-i="${i}" style="left:${x / 4}%;top:${y / 4}%">${emblem(id)}<span>${esc(label)}</span></button>`; }).join("")
    + `</div><p class="hint" aria-hidden="true"></p>`;
  document.body.append(el);
  const parts = [...el.querySelectorAll<SVGPathElement>(".part")], buttons = [...el.querySelectorAll<HTMLButtonElement>("button")];
  const stick = el.querySelector<SVGGElement>(".stick")!, hint = el.querySelector<HTMLElement>(".hint")!, wheel = el.querySelector<HTMLElement>(".wheel")!;
  let at = 0, held = false, pushed = { x: 0, y: 0 };
  function choose(i: number) {
    at = i;
    parts.forEach((p, k) => p.classList.toggle("on", k === i)); buttons.forEach((b, k) => b.classList.toggle("on", k === i));
    const a = (i * turn * Math.PI) / 180;
    stick.style.transform = `translate(${(22 * Math.sin(a)).toFixed(1)}px, ${(-22 * Math.cos(a)).toFixed(1)}px)`;
  }
  const close = () => { el.hidden = true; };
  const take = (i = at) => { close(); opened(i); };
  /** From the middle, in CSS px: a pointer over the wheel, or the stick's push. */
  const push = (x: number, y: number, dead = DEAD) => { const i = toward(x, y, n, dead); if (i !== null && i !== at) choose(i); };
  const from = (e: PointerEvent | MouseEvent) => { const b = wheel.getBoundingClientRect(); return { x: e.clientX - b.left - b.width / 2, y: e.clientY - b.top - b.height / 2, r: b.width / 2 }; };
  el.addEventListener("pointermove", (e) => {
    if (!held) { const p = from(e); push(p.x, p.y, p.r * 0.2); return; }
    // held open, the mouse is a stick: wherever it was, its push from there is what counts
    pushed.x += e.movementX; pushed.y += e.movementY;
    const r = Math.hypot(pushed.x, pushed.y);
    if (r > REACH) pushed = { x: (pushed.x / r) * REACH, y: (pushed.y / r) * REACH };
    push(pushed.x, pushed.y);
  });
  el.addEventListener("click", (e) => {
    const b = (e.target as Element).closest<HTMLButtonElement>("button");
    if (b) { take(Number(b.dataset.i)); return; }
    const p = from(e), r = Math.hypot(p.x, p.y);
    if (r > p.r) close(); else { const i = toward(p.x, p.y, n, p.r * 0.35); if (i !== null) take(i); }
  });
  // up by a click, the arrows go round it, Enter opens and Esc puts it away, and the walk hears none of it
  addEventListener("keydown", (e: KeyboardEvent) => {
    if (el.hidden) return;
    const step = e.code === "ArrowRight" || e.code === "ArrowDown" ? 1 : e.code === "ArrowLeft" || e.code === "ArrowUp" ? -1 : 0;
    if (step) choose((at + step + n) % n);
    else if (e.code === "Enter") take();
    else if (e.code === "Escape") close();
    else return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (step) buttons[at]?.focus({ preventScroll: true });
  }, true);
  addEventListener("blur", close);
  return {
    get shown() { return !el.hidden; },
    get at() { return at; },
    /** Up on chapter `i`; `hold` while a key or Start is down, and it goes when that is let go (`letGo`). */
    open(i: number, hold: boolean) {
      held = hold; pushed = { x: 0, y: 0 };
      hint.textContent = hold ? "Point to choose, let go to open" : "Choose a page";
      choose(Math.max(0, i)); el.hidden = false;
      if (!hold) buttons[at]?.focus({ preventScroll: true });
    },
    push, close,
    letGo() { if (!el.hidden && held) take(); },
  };
}
