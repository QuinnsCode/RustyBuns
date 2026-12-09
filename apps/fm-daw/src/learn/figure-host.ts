// A box a Learn figure draws into, loaded when it comes on screen and freed once it is well off it, so three.js is
// fetched only for a 3D figure that is showing. The lesson page (page.ts) and the Tour pages (src/tour/) both place
// figures this way.
import { FIGURES, type FigureId } from "./figures/index.ts";

/** prefers-reduced-motion: each figure draws one still frame. */
export const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

export interface FigureHosts {
  /** A new figure box: `cls` is added to `lc-figure`; `presets` become its data attributes (each figure file's top says which it reads). */
  figure(id: FigureId, cls: string, presets?: Readonly<Record<string, string>>): HTMLElement;
  /** Every box made, with its figure's id and whether it is mounted now. */
  live: ReadonlyMap<HTMLElement, { id: FigureId; dispose: (() => void) | null }>;
}

/**
 * A figure mounts within NEAR of the screen and is freed only past FAR. A box grows when its figure mounts (a phone's
 * 260 px stand-in becomes the figure's own height), so the figures around the one you scrolled to push it about; with
 * one edge for both, that push freed the figure you were looking at, and nothing brought it back until you scrolled
 * again (#7639). Half a screen of slack outlasts that push.
 */
const NEAR = "120px", FAR = "50% 0px";

export function figureHosts(): FigureHosts {
  const live = new Map<HTMLElement, { id: FigureId; dispose: (() => void) | null; keep: boolean }>();
  const each = (seen: IntersectionObserverEntry[], fn: (host: HTMLElement, f: { id: FigureId; dispose: (() => void) | null; keep: boolean }, on: boolean) => void) => {
    for (const e of seen) {
      const host = e.target instanceof HTMLElement ? e.target : null, f = host && live.get(host);
      if (host && f) fn(host, f, e.isIntersecting);
    }
  };
  // made first, so its word on a box comes before `near`'s in the same frame
  const far = new IntersectionObserver((seen) => each(seen, (host, f, on) => {
    f.keep = on;
    if (!on && f.dispose) { f.dispose(); f.dispose = null; host.dataset.figure = "off"; }
  }), { rootMargin: FAR });
  const near = new IntersectionObserver((seen) => each(seen, (host, f, on) => {
    if (on && !f.dispose) void FIGURES[f.id]().then((m) => { if (f.keep && !f.dispose) f.dispose = m.mount(host, { still }); });
  }), { rootMargin: NEAR });
  function figure(id: FigureId, cls: string, presets: Readonly<Record<string, string>> = {}): HTMLElement {
    const host = document.createElement("div");
    host.className = `lc-figure ${cls}`;
    for (const [k, v] of Object.entries(presets)) host.dataset[k] = v;
    host.dataset.figureId = id; host.dataset.figure = "off";
    live.set(host, { id, dispose: null, keep: false });
    far.observe(host); near.observe(host);
    return host;
  }
  return { figure, live };
}
