// The page's controls are symbols: an icon button with its hotkey on a small keycap, and its name and what it does in
// a tooltip (hover, keyboard focus, or a finger held down). Anything with `data-tip` has one; `data-more` is the longer
// line under the name and `data-key` the keycap beside it. A control in the battle HUD also has a short word under
// its symbol (`word`), so it reads without hovering.
import { createElement, type IconNode } from "lucide";
import { esc } from "@rustybuns/util";

export const icon = (n: IconNode, size = 18, attrs: Record<string, string | number> = {}) => {
  const e = createElement(n);
  for (const [k, v] of Object.entries({ width: size, height: size, ...attrs })) e.setAttribute(k, String(v));
  return e.outerHTML;
};

/** The tooltip's attributes: the name, the longer line, the hotkey. The name is also what a screen reader says. */
export const tip = (name: string, more = "", key = "") => `data-tip="${esc(name)}" data-more="${esc(more)}" data-key="${esc(key)}" aria-label="${esc(name)}"`;

export const keycap = (key: string) => (key ? `<kbd aria-hidden="true">${esc(key)}</kbd>` : "");

export interface Control { glyph: IconNode; name: string; more?: string; key?: string; attrs?: string; cls?: string; size?: number; word?: string }
export const control = ({ glyph, name, more = "", key = "", attrs = "", cls = "ib", size = 20, word = "" }: Control) =>
  `<button type="button" class="${cls}${word ? " worded" : ""}" ${attrs} ${tip(name, more, key)}>${icon(glyph, size)}${label(word)}${keycap(key)}</button>`;
/** The short word under a symbol. */
export const label = (word: string) => (word ? `<span class="word" aria-hidden="true">${esc(word)}</span>` : "");

/** Set a button that is already in the markup. */
export function dress(el: HTMLElement, c: Omit<Control, "attrs" | "cls">) {
  el.innerHTML = icon(c.glyph, c.size ?? 20) + label(c.word ?? "") + keycap(c.key ?? "");
  el.classList.toggle("worded", !!c.word);
  retip(el, c.name, c.more, c.key);
}
export function retip(el: HTMLElement, name: string, more = "", key = "") {
  Object.assign(el.dataset, { tip: name, more, key });
  el.setAttribute("aria-label", name);
}

/** Only rewrite a panel when it changes, so a button isn't swapped out from under the pointer every HUD tick. */
const drawn = new WeakMap<HTMLElement, string>();
export function put(el: HTMLElement, html: string) {
  if (drawn.get(el) === html) return;
  drawn.set(el, html);
  el.innerHTML = html;
}

/** A finger held this long reads the tooltip, and the tap that ends it does nothing. */
const HOLD_MS = 450;

export function mountTips() {
  const box = document.createElement("div");
  box.className = "tip";
  box.setAttribute("role", "tooltip");
  box.hidden = true;
  document.body.append(box);
  let owner: HTMLElement | null = null, timer = 0, held = false;
  const over = (e: Event) => (e.target instanceof Element ? e.target.closest<HTMLElement>("[data-tip]") : null);
  const hide = () => { clearTimeout(timer); owner = null; box.hidden = true; };
  const show = (el: HTMLElement) => {
    if (!el.isConnected) return;
    const { tip: name = "", more = "", key = "" } = el.dataset;
    box.innerHTML = `<b>${esc(name)}</b>${keycap(key)}${more ? `<p>${esc(more)}</p>` : ""}`;
    box.hidden = false;
    const at = el.getBoundingClientRect(), r = box.getBoundingClientRect();
    const above = at.top - r.height - 8;
    box.style.left = `${Math.max(6, Math.min(innerWidth - r.width - 6, at.left + at.width / 2 - r.width / 2))}px`;
    box.style.top = `${above >= 6 ? above : Math.min(innerHeight - r.height - 6, at.bottom + 8)}px`;
  };
  const soon = (el: HTMLElement, ms: number, then = () => {}) => { clearTimeout(timer); owner = el; timer = window.setTimeout(() => { show(el); then(); }, ms); };
  document.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch") return;
    const el = over(e);
    if (!el) hide(); else if (el !== owner) { box.hidden = true; soon(el, 250); }
  });
  document.addEventListener("pointerdown", (e) => { held = false; hide(); const el = e.pointerType === "touch" ? over(e) : null; if (el) soon(el, HOLD_MS, () => { held = true; }); }, true);
  for (const type of ["pointerup", "pointercancel"] as const) document.addEventListener(type, (e) => { if (e.pointerType === "touch") clearTimeout(timer); }, true);
  document.addEventListener("click", (e) => {
    if (held) { held = false; e.preventDefault(); e.stopPropagation(); return; }
    // A button that is only its tooltip (the menu's "?") opens it on a tap or click.
    const el = over(e);
    if (el?.dataset.press !== undefined) { owner = el; show(el); }
  }, true);
  document.addEventListener("focusin", (e) => { const el = over(e); if (el?.matches(":focus-visible")) soon(el, 0); });
  document.addEventListener("focusout", hide);
  document.addEventListener("keydown", hide, true);
}
