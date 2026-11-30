// The console, once your agent is connected, is a window you drag by its title bar, or move with the arrow keys while
// the bar has the focus. Where you put it is kept for this tab (sessionStorage) and it stays on screen when the window
// or the console changes size. On a phone it stays docked (style.css only moves it on a wider screen).
export interface Spot { readonly x: number; readonly y: number }

/** `at`, pushed back so a `w` by `h` window stays inside a `vw` by `vh` screen with a small margin. */
export const clampSpot = (at: Spot, w: number, h: number, vw: number, vh: number, gap = 8): Spot => ({
  x: Math.round(Math.max(gap, Math.min(at.x, vw - w - gap))),
  y: Math.round(Math.max(gap, Math.min(at.y, vh - h - gap))),
});

const STEP = 24;
const ARROWS: Record<string, readonly [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
const read = (key: string): Spot | null => {
  const [x, y] = (sessionStorage.getItem(key) ?? "").split(",").map(Number);
  return Number.isFinite(x) && Number.isFinite(y) ? { x: x!, y: y! } : null;
};

/** Make `bar`'s console draggable by it; returns the way to take that away. */
export function draggable(bar: HTMLElement, key = "agentworld:console") {
  const win = bar.closest<HTMLElement>(".dock");
  if (!win) return () => {};
  const docked = matchMedia("(max-width: 640px)");
  const shell = win.closest(".shell");
  /** Where the person put it; what is on screen is this, clamped, so a window made wide again gets it back. */
  let want = read(key);
  const show = () => {
    // Docked on a phone, or filling the screen: style.css ignores the spot, and there is nothing to measure.
    if (!want || docked.matches || win.classList.contains("terminal")) return;
    const at = clampSpot(want, win.offsetWidth, win.offsetHeight, innerWidth, innerHeight);
    win.style.setProperty("--win-x", `${at.x}px`);
    win.style.setProperty("--win-y", `${at.y}px`);
    win.classList.add("moved");
  };
  const here = (): Spot => { const r = win.getBoundingClientRect(); return { x: r.left, y: r.top }; };
  const put = (at: Spot) => {
    if (docked.matches || win.classList.contains("terminal")) return;
    want = clampSpot(at, win.offsetWidth, win.offsetHeight, innerWidth, innerHeight);
    sessionStorage.setItem(key, `${want.x},${want.y}`);
    show();
  };
  const down = (e: PointerEvent) => {
    if (e.button !== 0 || (e.target instanceof Element && e.target.closest("button"))) return;
    const from = here(), dx = e.clientX - from.x, dy = e.clientY - from.y;
    const move = (m: PointerEvent) => put({ x: m.clientX - dx, y: m.clientY - dy });
    const up = () => { shell?.classList.remove("dragging"); bar.removeEventListener("pointermove", move); bar.removeEventListener("pointerup", up); bar.removeEventListener("pointercancel", up); };
    // Captured, and the world's frame lets the pointer through meanwhile, so the drag goes on over it.
    shell?.classList.add("dragging");
    bar.setPointerCapture(e.pointerId);
    bar.addEventListener("pointermove", move);
    bar.addEventListener("pointerup", up);
    bar.addEventListener("pointercancel", up);
    e.preventDefault();
    bar.focus();
  };
  const press = (e: KeyboardEvent) => {
    const way = e.target === bar ? ARROWS[e.key] : undefined;
    if (!way) return;
    e.preventDefault();
    const at = here();
    put({ x: at.x + way[0] * STEP, y: at.y + way[1] * STEP });
  };
  bar.addEventListener("pointerdown", down);
  bar.addEventListener("keydown", press);
  addEventListener("resize", show);
  const grown = new ResizeObserver(show);
  grown.observe(win);
  show();
  return () => {
    grown.disconnect();
    removeEventListener("resize", show);
    bar.removeEventListener("pointerdown", down);
    bar.removeEventListener("keydown", press);
    win.classList.remove("moved");
  };
}
