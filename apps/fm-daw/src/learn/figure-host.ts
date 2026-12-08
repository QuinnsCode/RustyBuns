// A box a Learn figure draws into, loaded when it comes on screen and freed when it goes off, so three.js is fetched
// only for a 3D figure that is showing. The lesson page (page.ts) and the Tour pages (src/tour/) both place figures this way.
import { FIGURES, type FigureId } from "./figures/index.ts";

/** prefers-reduced-motion: each figure draws one still frame. */
export const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface FigureHosts {
  /** A new figure box: `cls` is added to `lc-figure`; `presets` become its data attributes (each figure file's top says which it reads). */
  figure(id: FigureId, cls: string, presets?: Readonly<Record<string, string>>): HTMLElement;
  /** Every box made, with its figure's id and whether it is mounted now. */
  live: ReadonlyMap<HTMLElement, { id: FigureId; dispose: (() => void) | null }>;
}

export function figureHosts(): FigureHosts {
  const live = new Map<HTMLElement, { id: FigureId; dispose: (() => void) | null; want: boolean }>();
  const watch = new IntersectionObserver((seen) => {
    for (const e of seen) {
      const host = e.target instanceof HTMLElement ? e.target : null, f = host && live.get(host);
      if (!host || !f) continue;
      f.want = e.isIntersecting;
      if (f.want && !f.dispose) void FIGURES[f.id]().then((m) => { if (f.want && !f.dispose) f.dispose = m.mount(host, { still }); });
      else if (!f.want && f.dispose) { f.dispose(); f.dispose = null; host.dataset.figure = "off"; }
    }
  }, { rootMargin: "120px" });
  function figure(id: FigureId, cls: string, presets: Readonly<Record<string, string>> = {}): HTMLElement {
    const host = document.createElement("div");
    host.className = `lc-figure ${cls}`;
    for (const [k, v] of Object.entries(presets)) host.dataset[k] = v;
    host.dataset.figureId = id; host.dataset.figure = "off";
    live.set(host, { id, dispose: null, want: false });
    watch.observe(host);
    return host;
  }
  return { figure, live };
}
