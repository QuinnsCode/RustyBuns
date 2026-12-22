// A face drawn from a layout (surface.ts), and its Edit layout mode: each signal's control sits in a slot at its x, y,
// w, h in face px, the whole face scaled to the room it has. Edit layout lays a grip over every control (so a press
// moves it instead of playing): drag to move, the corner to resize, × to take it off; the tray holds the signals not on
// the face, to drag (or press) back on; Reset brings back the default. `keepLayout` keeps a layout in this browser at
// once and on the account a moment later (/deck-layout or /mixer-layout, src/layout-store.ts), as the Green Room keeps
// its column. The two decks share one layout (a change on either redraws both); the mixer has its own.
import "./surface-face.css";
import { getJson, parseJson } from "@rustybuns/util/http";
import { button, el, svg } from "./dom.ts";
import type { Layout, Slot, Surface } from "./surface.ts";

/** Where the decks are a phone's: narrow, or a phone on its side. panel.css and mixer.css ask the same. */
export const PHONE = "(max-width: 899px), (max-height: 500px)";

/** The shortest a face drawn to its layout gets, face px: a layout with nearly everything off still has room to drop on. */
const MIN_FACE = 120;

const ICON = {
  edit: svg('<path d="M12 3H5a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/><path d="M18.375 2.625a1 1 0 0 1 3 3l-9.013 9.014a2 2 0 0 1-.853.505l-2.873.84a.5.5 0 0 1-.62-.62l.84-2.873a2 2 0 0 1 .506-.852z"/>', 16),
  reset: svg('<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>', 16),
  x: svg('<path d="M18 6 6 18"/><path d="m6 6 12 12"/>', 12),
};

/** The layout kept for this person: here at once, the account's once it answers. */
export type LayoutKeeper<Id extends string> = { surface: Surface<Id>; fallback: Layout<Id>; now(): Layout<Id>; set(next: Layout<Id>): void; on(f: (l: Layout<Id>) => void): () => void };

/**
 * `s`'s layout, kept in this browser under `key` (`qdj.<surface>-layout`) and, signed in, on the account. `fallback`
 * is what Reset and a fresh browser get (the surface's default).
 */
export function keepLayout<Id extends string>(s: Surface<Id>, o: { token?: () => string | null; ready?: Promise<unknown>; key?: string; fallback?: Layout<Id> } = {}): LayoutKeeper<Id> {
  const key = o.key ?? `qdj.${s.key}-layout`, fallback = o.fallback ?? s.defaults;
  let layout = (() => { try { return s.layoutOf(parseJson(localStorage.getItem(key)), fallback); } catch { return s.layoutOf(null, fallback); } })();
  const told = new Set<(l: Layout<Id>) => void>();
  const at = (t: string) => `${location.origin}/${s.key}-layout?token=${encodeURIComponent(t)}`;
  let pushing = 0;
  const take = (next: Layout<Id>) => {
    layout = s.layoutOf(next, fallback);
    try { localStorage.setItem(key, JSON.stringify(layout)); } catch { /* private mode: this visit only */ }
    for (const f of told) f(layout);
  };
  void (async () => {
    await o.ready;
    const t = o.token?.();
    const kept = t ? await getJson(at(t), s.Layout) : null;
    if (kept) take(kept);
  })();
  return {
    surface: s, fallback,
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
 * A face in `box`: `controls` is what goes in each signal's slot (a signal with no control here never shows, on the
 * face or in the tray). `what` names the controls in Edit layout's tooltip ("deck A's controls").
 */
export function mountSurface<Id extends string>(o: {
  box: HTMLElement; what: string; controls: ReadonlyMap<Id, HTMLElement>; keeper: LayoutKeeper<Id>;
  /** A second default for a short, wide room (the mixer's, #7470): shown in place of the kept default when it draws bigger. */
  short?: Layout<Id>;
  /** The default on a phone: fewer controls, each big enough for a fingertip, the rest in Edit layout's tray. */
  phone?: Layout<Id>;
}) {
  const { box, controls, keeper, short, phone } = o, s = keeper.surface, noun = s.key, W = s.w, H = s.h;
  const has = (l: Layout<Id>) => l.filter((x) => controls.has(x.signal));
  box.classList.add("dj-surface");
  const bar = el("div", { class: "dj-face-bar" });
  const editB = button(ICON.edit, `Edit layout: move, resize, take off and put back ${o.what}`, "dj-edit");
  const resetB = button(`${ICON.reset}<span>Reset</span>`, `Reset the layout to the default ${noun}`, "dj-edit-reset");
  const tray = el("div", { class: "dj-tray", role: "list", "aria-label": `Controls not on the ${noun}: drag one on, or press it` });
  bar.append(editB, tray, resetB);
  const stage = el("div", { class: "dj-stage" });
  const face = el("div", { class: "dj-face" });
  face.style.width = `${W}px`;
  stage.append(face);
  const slots = new Map<Id, HTMLElement>();
  for (const [id, node] of controls) {
    const slot = el("div", { class: "dj-slot", "data-signal": id, "data-kind": s.kind(id) });
    slot.append(node);
    slots.set(id, slot);
  }

  // ---- what the face shows: the kept layout, but while that is still a default (never moved, or Reset), the phone's
  // on a phone, else whichever of the default and the short one draws bigger in this room (#7470). An edit starts from what's shown.
  const same = (a: Layout<Id>, b: Layout<Id>) => a.length === b.length && a.every((x) => b.some((y) => y.signal === x.signal && y.x === x.x && y.y === x.y && y.w === x.w && y.h === x.h));
  let want: Layout<Id> | undefined;
  const isDefault = (l: Layout<Id>) => [keeper.fallback, short, phone].some((d) => !!d && same(l, d));
  /** The other default this room asks for, or undefined: the kept layout. */
  const other = () => (want && isDefault(keeper.now()) ? want : undefined);
  const shown = () => other() ?? keeper.now();
  const home = (id: Id) => s.home(id, other() ?? keeper.fallback);
  /** The face's height, face px: with a second default, down to its lowest control (a layout made from the short one stays short); else the surface's. */
  const tall = (l: Layout<Id>) => (short || phone ? Math.min(H, Math.max(MIN_FACE, ...l.map((x) => x.y + x.h))) : H);
  let fh = H;

  // ---- scale: the face as big as its room allows (on a phone, its width; the page scrolls)
  let k = 1;
  const narrow = matchMedia(PHONE);
  const fit = () => {
    const w = stage.clientWidth;
    if (!w) return;
    const room = Math.max(1, stage.clientHeight);
    // the short default only where it is clearly bigger: by width alone (a phone, a tall room) the two tie
    const wants = narrow.matches ? phone : short && Math.min(w / W, room / tall(short)) > Math.min(w / W, room / tall(keeper.fallback)) * 1.05 ? short : undefined;
    if (wants !== want) { want = wants; apply(); }
    if (narrow.matches) { k = w / W; stage.style.height = `${Math.round(fh * k)}px`; }
    else { stage.style.height = ""; k = Math.min(w / W, room / fh); }
    face.style.transform = `translate(${Math.max(0, (w - W * k) / 2)}px, 0) scale(${k})`;
  };
  new ResizeObserver(fit).observe(stage);
  narrow.addEventListener("change", fit);

  // ---- the layout onto the face
  const put = (el: HTMLElement, at: Pick<Slot, "x" | "y" | "w" | "h">) => Object.assign(el.style, { left: `${at.x}px`, top: `${at.y}px`, width: `${at.w}px`, height: `${at.h}px` });
  // a control stacks by its place in the layout (the one moved last on top, #7507), plates always under the controls
  const lift = (id: Id, z: number) => { slots.get(id)!.style.zIndex = s.kind(id) === "plate" ? "" : String(z); };
  function apply() {
    const l = shown();
    fh = tall(l);
    face.style.height = `${fh}px`;
    box.classList.toggle("phone-face", !!phone && same(l, phone));
    const on = new Set(l.map((x) => x.signal));
    for (const [i, slot] of has(l).entries()) { const e = slots.get(slot.signal)!; put(e, slot); lift(slot.signal, i + 1); if (e.parentElement !== face) face.append(e); }
    for (const [id, e] of slots) if (!on.has(id)) e.remove();
    drawTray(l);
    fit();
  }
  function drawTray(l: Layout<Id>) {
    tray.replaceChildren(...s.off(l).filter((id) => controls.has(id)).map((id) => {
      const chip = button(s.name(id), `${s.name(id)}: drag it onto the ${noun}, or press to put it back where it was`, "dj-chip");
      chip.dataset.signal = id;
      chip.setAttribute("role", "listitem");
      chip.addEventListener("pointerdown", (e) => fromTray(e, id, chip));
      return chip;
    }));
  }

  // ---- edit mode: a grip over each control
  let editing = false;
  const grips = new Map<Id, HTMLElement>();
  for (const [id, slot] of slots) {
    const g = el("div", { class: "dj-grip", title: `${s.name(id)}: drag to move, the corner to resize` });
    const x = button(ICON.x, `Take ${s.name(id)} off the ${noun}`, "dj-grip-x");
    const size = el("i", { class: "dj-grip-size", "aria-hidden": "true" });
    g.append(x, size);
    x.addEventListener("pointerdown", (e) => e.stopPropagation());
    x.addEventListener("click", () => keeper.set(s.remove(shown(), id)));
    g.addEventListener("pointerdown", (e) => drag(e, id, slot, g, e.target === size ? "size" : "move"));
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
  resetB.addEventListener("click", () => keeper.set(keeper.fallback));

  /** A grip dragged: the slot follows the hand (face px), and the layout takes it on letting go. */
  function drag(e: PointerEvent, id: Id, slot: HTMLElement, g: HTMLElement, how: "move" | "size") {
    const from = shown().find((x) => x.signal === id);
    if (!from) return;
    e.preventDefault();
    try { g.setPointerCapture(e.pointerId); } catch { /* gone */ }
    lift(id, slots.size + 1); // over the rest while it moves; letting go puts it last in the layout, so it stays on top
    const x0 = e.clientX, y0 = e.clientY;
    let to = { ...from };
    const move = (m: PointerEvent) => {
      if (m.pointerId !== e.pointerId) return;
      const dx = (m.clientX - x0) / k, dy = (m.clientY - y0) / k;
      to = how === "move" ? { ...from, x: from.x + dx, y: from.y + dy } : { ...from, w: from.w + dx, h: from.h + dy };
      put(slot, s.place(shown(), id, to).find((x) => x.signal === id)!);
    };
    const up = (u: PointerEvent) => {
      if (u.pointerId !== e.pointerId) return;
      g.removeEventListener("pointermove", move); g.removeEventListener("pointerup", up); g.removeEventListener("pointercancel", up);
      keeper.set(s.place(shown(), id, to));
    };
    g.addEventListener("pointermove", move); g.addEventListener("pointerup", up); g.addEventListener("pointercancel", up);
  }

  /** A chip from the tray: dragged onto the face it lands under the hand; pressed and let go, it goes back where the default has it. */
  function fromTray(e: PointerEvent, id: Id, chip: HTMLElement) {
    e.preventDefault();
    try { chip.setPointerCapture(e.pointerId); } catch { /* gone */ }
    const x0 = e.clientX, y0 = e.clientY;
    const ghost = el("div", { class: "dj-ghost" }, s.name(id));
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
      const at = home(id), l = shown();
      if (!moved) { keeper.set(s.place(l, id, at)); return; }
      const r = face.getBoundingClientRect();
      if (u.clientX < r.left || u.clientX > r.right || u.clientY < r.top || u.clientY > r.bottom) return;
      keeper.set(s.place(l, id, { x: (u.clientX - r.left) / k - at.w / 2, y: (u.clientY - r.top) / k - at.h / 2, w: at.w, h: at.h }));
    };
    chip.addEventListener("pointermove", move); chip.addEventListener("pointerup", up); chip.addEventListener("pointercancel", up);
  }

  apply();
  keeper.on(() => apply());
  return { bar, stage, edit, editing: () => editing };
}
