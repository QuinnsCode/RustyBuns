// The deck face drawn from a layout (surface.ts), and its Edit layout mode: each signal's control sits in a slot at its
// x, y, w, h in deck px, the whole deck scaled to the room it has. Edit layout lays a grip over every control (so a
// press moves it instead of playing): drag to move, the corner to resize, × to take it off; the tray holds the signals
// not on the deck, to drag (or press) back on; Reset brings back the owner's default. `keepDeckLayout` keeps the
// layout in this browser at once and on the account a moment later (/deck-layout, src/layout-store.ts), as the Green
// Room keeps its column. Both decks share one layout: a change on either redraws both.
import "./surface-face.css";
import { getJson, parseJson } from "@rustybuns/util/http";
import { button, el, svg } from "./dom.ts";
import { DECK_H, DECK_W, DEFAULT_DECK_LAYOUT, defaultSlot, DeckLayout, deckLayoutOf, offDeck, place, remove, signalName, type SignalId, type Slot } from "./surface.ts";

const ICON = {
  edit: svg('<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>', 16),
  reset: svg('<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>', 16),
  x: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 12),
};

/** The layout kept for this person: here at once, the account's once it answers. */
export type LayoutKeeper = { now(): DeckLayout; set(next: DeckLayout): void; on(f: (l: DeckLayout) => void): () => void };

const KEEP = "qdj.deck-layout";

/** `key`: where this browser keeps it (a phone's remote surface keeps its own); `fallback`: the layout before any edit. */
export function keepDeckLayout(o: { token?: () => string | null; ready?: Promise<unknown>; key?: string; fallback?: DeckLayout } = {}): LayoutKeeper {
  const key = o.key ?? KEEP, of = (v: unknown) => deckLayoutOf(v, o.fallback);
  let layout = (() => { try { return of(parseJson(localStorage.getItem(key))); } catch { return of(null); } })();
  const told = new Set<(l: DeckLayout) => void>();
  const at = (t: string) => `${location.origin}/deck-layout?token=${encodeURIComponent(t)}`;
  let pushing = 0;
  const take = (next: DeckLayout) => {
    layout = of(next);
    try { localStorage.setItem(key, JSON.stringify(layout)); } catch { /* private mode: this visit only */ }
    for (const f of told) f(layout);
  };
  void (async () => {
    await o.ready;
    const t = o.token?.();
    const kept = t ? await getJson(at(t), DeckLayout) : null;
    if (kept) take(kept);
  })();
  return {
    now: () => layout,
    set(next) {
      take(next);
      clearTimeout(pushing);
      pushing = window.setTimeout(() => { const t = o.token?.(); if (t) void fetch(at(t), { method: "PUT", body: JSON.stringify(layout), keepalive: true }).catch(() => null); }, 400);
    },
    on(f) { told.add(f); return () => { told.delete(f); }; },
  };
}

/**
 * Deck `letter`'s face in `box`: `controls` is what goes in each signal's slot. A signal with no control here (a
 * remote surface has fewer) is never drawn nor offered in the tray. `fallback` is what Reset brings back.
 */
export function mountSurface(o: { box: HTMLElement; letter: string; controls: ReadonlyMap<SignalId, HTMLElement>; keeper: LayoutKeeper; fallback?: DeckLayout }) {
  const { box, controls, keeper } = o, fallback = o.fallback ?? DEFAULT_DECK_LAYOUT;
  const bar = el("div", { class: "dj-face-bar" });
  const editB = button(ICON.edit, `Edit layout: move, resize, take off and put back deck ${o.letter}'s controls (both decks share it)`, "dj-edit");
  const resetB = button(`${ICON.reset}<span>Reset</span>`, "Reset the layout to the default deck", "dj-edit-reset");
  const tray = el("div", { class: "dj-tray", role: "list", "aria-label": "Controls not on the deck: drag one on, or press it" });
  bar.append(editB, tray, resetB);
  const stage = el("div", { class: "dj-stage" });
  const face = el("div", { class: "dj-face" });
  face.style.width = `${DECK_W}px`; face.style.height = `${DECK_H}px`;
  stage.append(face);
  const slots = new Map<SignalId, HTMLElement>();
  for (const [id, node] of controls) {
    const s = el("div", { class: "dj-slot", "data-signal": id });
    s.append(node);
    slots.set(id, s);
  }

  // ---- scale: the deck as big as its room allows (on a phone, its width; the page scrolls)
  let k = 1;
  const narrow = matchMedia("(max-width: 899px)");
  const fit = () => {
    const w = stage.clientWidth;
    if (!w) return;
    if (narrow.matches) { k = w / DECK_W; stage.style.height = `${Math.round(DECK_H * k)}px`; }
    else { stage.style.height = ""; k = Math.min(w / DECK_W, Math.max(1, stage.clientHeight) / DECK_H); }
    face.style.transform = `translate(${Math.max(0, (w - DECK_W * k) / 2)}px, 0) scale(${k})`;
  };
  new ResizeObserver(fit).observe(stage);
  narrow.addEventListener("change", fit);

  // ---- the layout onto the face
  const put = (s: HTMLElement, at: Pick<Slot, "x" | "y" | "w" | "h">) => Object.assign(s.style, { left: `${at.x}px`, top: `${at.y}px`, width: `${at.w}px`, height: `${at.h}px` });
  function apply(l: DeckLayout) {
    const on = new Set(l.map((s) => s.signal));
    for (const slot of l) { const s = slots.get(slot.signal); if (!s) continue; put(s, slot); if (s.parentElement !== face) face.append(s); }
    for (const [id, s] of slots) if (!on.has(id)) s.remove();
    drawTray(l);
  }
  function drawTray(l: DeckLayout) {
    tray.replaceChildren(...offDeck(l).filter((id) => slots.has(id)).map((id) => {
      const chip = button(signalName(id), `${signalName(id)}: drag it onto the deck, or press to put it back where it was`, "dj-chip");
      chip.dataset.signal = id;
      chip.setAttribute("role", "listitem");
      chip.addEventListener("pointerdown", (e) => fromTray(e, id, chip));
      return chip;
    }));
  }

  // ---- edit mode: a grip over each control
  let editing = false;
  const grips = new Map<SignalId, HTMLElement>();
  for (const [id, s] of slots) {
    const g = el("div", { class: "dj-grip", title: `${signalName(id)}: drag to move, the corner to resize` });
    const x = button(ICON.x, `Take ${signalName(id)} off the deck`, "dj-grip-x");
    const size = el("i", { class: "dj-grip-size", "aria-hidden": "true" });
    g.append(x, size);
    x.addEventListener("pointerdown", (e) => e.stopPropagation());
    x.addEventListener("click", () => keeper.set(remove(keeper.now(), id)));
    g.addEventListener("pointerdown", (e) => drag(e, id, s, g, e.target === size ? "size" : "move"));
    grips.set(id, g);
  }
  function edit(on: boolean) {
    editing = on;
    box.classList.toggle("editing", on);
    editB.classList.toggle("on", on);
    editB.setAttribute("aria-pressed", String(on));
    for (const [id, g] of grips) if (on) slots.get(id)!.append(g); else g.remove();
  }
  editB.addEventListener("click", () => edit(!editing));
  resetB.addEventListener("click", () => keeper.set(fallback));

  /** A grip dragged: the slot follows the hand (deck px), and the layout takes it on letting go. */
  function drag(e: PointerEvent, id: SignalId, s: HTMLElement, g: HTMLElement, how: "move" | "size") {
    const from = keeper.now().find((x) => x.signal === id);
    if (!from) return;
    e.preventDefault();
    try { g.setPointerCapture(e.pointerId); } catch { /* gone */ }
    const x0 = e.clientX, y0 = e.clientY;
    let to = { ...from };
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      const dx = (m.clientX - x0) / k, dy = (m.clientY - y0) / k;
      to = how === "move" ? { ...from, x: from.x + dx, y: from.y + dy } : { ...from, w: from.w + dx, h: from.h + dy };
      const l = place(keeper.now(), id, to).find((x) => x.signal === id)!;
      put(s, l);
    };
    const up = (u: PointerEvent) => {
      if (u.pointerId !== e.pointerId) return;
      g.removeEventListener("pointermove", move); g.removeEventListener("pointerup", up); g.removeEventListener("pointercancel", up);
      keeper.set(place(keeper.now(), id, to));
    };
    g.addEventListener("pointermove", move); g.addEventListener("pointerup", up); g.addEventListener("pointercancel", up);
  }

  /** A chip from the tray: dragged onto the deck it lands under the hand; pressed and let go, it goes back where the default has it. */
  function fromTray(e: PointerEvent, id: SignalId, chip: HTMLElement) {
    e.preventDefault();
    try { chip.setPointerCapture(e.pointerId); } catch { /* gone */ }
    const x0 = e.clientX, y0 = e.clientY;
    const ghost = el("div", { class: "dj-ghost" }, signalName(id));
    let moved = false;
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      if (!moved && Math.hypot(m.clientX - x0, m.clientY - y0) < 4) return;
      if (!moved) { moved = true; document.body.append(ghost); }
      ghost.style.transform = `translate(${m.clientX}px, ${m.clientY}px)`;
    };
    const up = (u: PointerEvent) => {
      if (u.pointerId !== e.pointerId) return;
      chip.removeEventListener("pointermove", move); chip.removeEventListener("pointerup", up); chip.removeEventListener("pointercancel", up);
      ghost.remove();
      if (u.type === "pointercancel") return;
      const back = defaultSlot(id, fallback), { w, h } = back;
      if (!moved) { keeper.set(place(keeper.now(), id, back)); return; }
      const r = face.getBoundingClientRect();
      if (u.clientX < r.left || u.clientX > r.right || u.clientY < r.top || u.clientY > r.bottom) return;
      keeper.set(place(keeper.now(), id, { x: (u.clientX - r.left) / k - w / 2, y: (u.clientY - r.top) / k - h / 2, w, h }));
    };
    chip.addEventListener("pointermove", move); chip.addEventListener("pointerup", up); chip.addEventListener("pointercancel", up);
  }

  apply(keeper.now());
  keeper.on(apply);
  return { bar, stage, edit, editing: () => editing };
}
