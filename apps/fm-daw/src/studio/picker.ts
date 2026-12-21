// A list that scrolls sideways under a mouse wheel or drag (the lobby's rooms and invites).

const wired = new WeakSet<HTMLElement>();
/**
 * A row of cards scrolls sideways: a mouse wheel turns it, and a mouse drags it (touch already pans it); a drag is never
 * a click. The menu's lists (rooms, invites) are rows like this.
 */
export function sideways(host: HTMLElement) {
  if (wired.has(host)) return;
  wired.add(host);
  host.addEventListener("wheel", (e) => {
    if (Math.abs(e.deltaY) <= Math.abs(e.deltaX)) return;
    e.preventDefault();
    host.scrollBy({ left: e.deltaY });
  }, { passive: false });
  let drag: { x: number; left: number; moved: boolean } | null = null;
  host.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button === 0) drag = { x: e.clientX, left: host.scrollLeft, moved: false };
  });
  host.addEventListener("pointermove", (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (!drag.moved && Math.abs(dx) > 5) { drag.moved = true; host.classList.add("dragging"); }
    if (drag.moved) host.scrollLeft = drag.left - dx;
  });
  const stop = () => {
    if (!drag) return;
    const moved = drag.moved;
    drag = null;
    host.classList.remove("dragging");
    // the click that ends a drag lands on a card: swallow it
    if (moved) host.addEventListener("click", (e) => { e.stopPropagation(); e.preventDefault(); }, { capture: true, once: true });
  };
  host.addEventListener("pointerup", stop);
  host.addEventListener("pointerleave", stop);
}

