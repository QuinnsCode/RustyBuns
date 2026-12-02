// The roster at the top left: drag a row to reorder it (kept for the battle; the number keys follow the order shown),
// press a row to pick that wing. One pointer path for a mouse and a finger (#6865).

/** The order you dragged the rows into, per battle. */
const orders = new WeakMap<object, number[]>();

/** `ids` in the order dragged for this battle; ids never dragged keep their place after the ones that were. */
export function arranged<T extends { id: number }>(battle: object, list: T[]): T[] {
  const order = orders.get(battle);
  if (!order) return list;
  const at = (id: number) => { const i = order.indexOf(id); return i < 0 ? order.length : i; };
  return list.map((it, i) => ({ it, i })).sort((a, b) => at(a.it.id) - at(b.it.id) || a.i - b.i).map((x) => x.it);
}

/** Move `id` to where `onto` is in the shown order. */
export function moveRow(battle: object, shown: number[], id: number, onto: number) {
  const from = shown.indexOf(id), to = shown.indexOf(onto);
  if (from < 0 || to < 0 || from === to) return;
  const next = shown.filter((x) => x !== id);
  next.splice(to, 0, id);
  orders.set(battle, next);
}

/** How far a press moves before it is a drag and not a tap. */
const SLOP = 6;

/** The row being dragged, for the HUD to light (0: none). */
export let lifted = 0;

/**
 * Rows are `[data-slot]` buttons with `data-pick` ids. The roster is redrawn under the pointer, so the press is held
 * on `el` itself, which stays. A tap picks: a click alone, Shift or a finger adds (a second tap on a picked row with a
 * finger lets it go). A drag over another row moves this one there.
 */
export function mountRoster(el: HTMLElement, does: { pick: (id: number, add: boolean) => void; move: (id: number, onto: number) => void }) {
  let press: { id: number; x: number; y: number; pointer: number; add: boolean; dragged: boolean } | null = null;
  const rowAt = (x: number, y: number) => {
    const r = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-slot]");
    return r && el.contains(r) ? Number(r.dataset.pick) : 0;
  };
  el.addEventListener("pointerdown", (e) => {
    const r = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-pick]") : null;
    if (!r || e.button !== 0) return;
    e.preventDefault();
    press = { id: Number(r.dataset.pick), x: e.clientX, y: e.clientY, pointer: e.pointerId, add: e.shiftKey || e.pointerType !== "mouse", dragged: false };
    el.setPointerCapture(e.pointerId);
  });
  el.addEventListener("pointermove", (e) => {
    if (!press || e.pointerId !== press.pointer) return;
    if (!press.dragged && Math.hypot(e.clientX - press.x, e.clientY - press.y) < SLOP) return;
    if (!press.dragged && !el.querySelector(`[data-slot][data-pick="${press.id}"]`)) return;
    press.dragged = true;
    lifted = press.id;
    const onto = rowAt(e.clientX, e.clientY);
    if (onto && onto !== press.id) does.move(press.id, onto);
  });
  const end = (e: PointerEvent, cancelled: boolean) => {
    if (!press || e.pointerId !== press.pointer) return;
    const p = press;
    press = null; lifted = 0;
    if (!cancelled && !p.dragged) does.pick(p.id, p.add);
  };
  el.addEventListener("pointerup", (e) => end(e, false));
  el.addEventListener("pointercancel", (e) => end(e, true));
  // The keyboard (Enter or Space on a row) gives a click with no pointer behind it.
  el.addEventListener("click", (e) => {
    const r = e.detail === 0 && e.target instanceof Element ? e.target.closest<HTMLElement>("[data-pick]") : null;
    if (r) does.pick(Number(r.dataset.pick), e.shiftKey);
  });
}
