// The room card's tabs (jam.html #door-room): icon buttons on top, their panes side by side on one track. A press, the
// arrow keys, a pad's bumpers (step), a sideways wheel or a drag with mouse or finger all turn it. Their window is as
// tall as the pane showing (up to what the card has room for, then the pane scrolls), and the panes out of view are inert, so focus never lands there.
const DRAG_FROM = 8, TURN_AT = 50, WHEEL_AT = 40, WHEEL_REST = 140;

export interface CardTabs {
  /** Show the tab whose button has this id; a hidden one is left alone. */
  go(id: string): void;
  /** One along, -1 left or 1 right, stopping at the ends. */
  step(by: number): void;
  /** The tabs' own buttons changed (one hid, one came back): off a hidden one, onto the first. */
  sync(): void;
  at(): string;
}

/** `tabs` holds a button per pane (aria-controls its id); `track` holds the panes, each with one child, its content. */
export function cardTabs(tabs: HTMLElement, track: HTMLElement, onChange: (id: string) => void): CardTabs {
  const all = [...tabs.querySelectorAll<HTMLElement>("[role=tab]")].flatMap((tab) => {
    const pane = document.getElementById(tab.getAttribute("aria-controls") ?? "");
    return pane ? [{ tab, pane }] : [];
  });
  const box = track.parentElement ?? track; // the window the panes slide past
  const on = () => all.filter((x) => !x.tab.hidden);
  let cur = all[0]?.tab.id ?? "";
  const place = (px = 0) => { track.style.transform = `translateX(calc(${-100 * Math.max(0, on().findIndex((x) => x.tab.id === cur))}% + ${px}px))`; };
  const fit = () => {
    const kid = all.find((x) => x.tab.id === cur)?.pane.firstElementChild;
    if (kid instanceof HTMLElement && kid.offsetHeight) box.style.height = `${kid.offsetHeight}px`;
  };
  function sync() {
    if (!on().some((x) => x.tab.id === cur)) cur = on()[0]?.tab.id ?? "";
    for (const { tab, pane } of all) {
      const here = tab.id === cur;
      tab.setAttribute("aria-selected", String(here));
      tab.tabIndex = here ? 0 : -1;
      pane.hidden = tab.hidden;
      pane.inert = !here;
    }
    place(); fit();
  }
  function go(id: string) {
    if (id === cur || !on().some((x) => x.tab.id === id)) return;
    cur = id;
    sync();
    onChange(id);
    fit();
  }
  function step(by: number) {
    const list = on(), to = list[list.findIndex((x) => x.tab.id === cur) + by];
    if (to) go(to.tab.id);
  }
  for (const { tab } of all) tab.addEventListener("click", () => go(tab.id));
  tabs.addEventListener("keydown", (e) => {
    const by = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    step(by);
    document.getElementById(cur)?.focus();
  });
  const size = new ResizeObserver(fit);
  for (const { pane } of all) if (pane.firstElementChild) size.observe(pane.firstElementChild);

  // a drag: the panes follow the pointer, and past TURN_AT px it turns. Up and down stays the pane's own scroll (touch-action: pan-y)
  let drag: { id: number; x: number; dx: number; moved: boolean } | null = null;
  for (const host of [tabs, box]) {
    host.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 || (e.target instanceof Element && e.target.closest("input"))) return;
      drag = { id: e.pointerId, x: e.clientX, dx: 0, moved: false };
    });
    host.addEventListener("pointermove", (e) => {
      if (!drag || drag.id !== e.pointerId) return;
      drag.dx = e.clientX - drag.x;
      if (!drag.moved && Math.abs(drag.dx) > DRAG_FROM) { drag.moved = true; host.setPointerCapture(e.pointerId); track.classList.add("dragging"); }
      if (drag.moved) place(drag.dx);
    });
    const drop = (e: PointerEvent) => {
      if (!drag || drag.id !== e.pointerId) return;
      const { dx, moved } = drag;
      drag = null;
      if (!moved) return;
      track.classList.remove("dragging");
      place();
      if (e.type === "pointercancel") return;
      // the click that ends a drag lands on a button: swallow it, if one comes
      const eat = (c: Event) => { c.stopPropagation(); c.preventDefault(); };
      addEventListener("click", eat, { capture: true, once: true });
      setTimeout(() => removeEventListener("click", eat, { capture: true }));
      if (Math.abs(dx) > TURN_AT) step(dx < 0 ? 1 : -1);
    };
    host.addEventListener("pointerup", drop);
    host.addEventListener("pointercancel", drop);
    // a wheel: sideways anywhere, or up and down over the tabs or a pane with nothing to scroll. One turn a gesture:
    // a trackpad's glide has to rest before the next
    let sum = 0, last = 0, spent = false;
    host.addEventListener("wheel", (e) => {
      const side = Math.abs(e.deltaX) > Math.abs(e.deltaY), pane = all.find((x) => x.tab.id === cur)?.pane;
      if (!side && host === box && pane && pane.scrollHeight > pane.clientHeight + 1) return;
      e.preventDefault();
      if (e.timeStamp - last > WHEEL_REST) { sum = 0; spent = false; }
      last = e.timeStamp;
      sum += side ? e.deltaX : e.deltaY;
      if (spent || Math.abs(sum) < WHEEL_AT) return;
      spent = true;
      step(Math.sign(sum));
    }, { passive: false });
  }
  sync();
  return { go, step, sync, at: () => cur };
}
