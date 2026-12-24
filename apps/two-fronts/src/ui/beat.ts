// The turn's beats: one short, clear move (200 to 400 ms) for a phase change, a card played and a fight settled, so
// the turn reads without the banner's words. All of it is off under reduced motion; nothing waits on a beat.
import { icon } from "./icons.ts";

const still = () => matchMedia("(prefers-reduced-motion: reduce)").matches;
const EASE = "cubic-bezier(0.2, 0.9, 0.3, 1)";

/** Puts `html` on the stage over the map, plays `frames` on it once and takes it away. A new beat replaces the last. */
let now: HTMLElement | null = null;
function play(cls: string, html: string, frames: Keyframe[], ms: number) {
  now?.remove();
  const el = Object.assign(document.createElement("div"), { className: `beat ${cls}`, innerHTML: html });
  el.setAttribute("aria-hidden", "true");
  document.body.append(now = el);
  if (still()) { el.remove(); return; }
  void el.animate(frames, { duration: ms, easing: EASE }).finished.then(() => el.remove(), () => el.remove());
}

/** The new phase sweeps across the map. */
export const phaseBeat = (ic: string, name: string) => play("sweep", `${icon(ic, 40)}<b>${name}</b>`,
  [{ transform: "translateX(-40%)", opacity: 0 }, { transform: "none", opacity: 1, offset: 0.35 }, { transform: "none", opacity: 1, offset: 0.75 }, { transform: "translateX(30%)", opacity: 0 }], 400);

/** A card comes down on the table like a stamp. */
export const cardBeat = (ic: string, name: string) => play("stamp", `${icon(ic, 56)}<b>${name}</b>`,
  [{ transform: "scale(2.2) rotate(-10deg)", opacity: 0 }, { transform: "scale(1) rotate(-4deg)", opacity: 1, offset: 0.4 }, { transform: "scale(1) rotate(-4deg)", opacity: 1, offset: 0.8 }, { transform: "scale(0.9) rotate(-4deg)", opacity: 0 }], 380);

/** A fight's result: the word stamps down and each `[data-count]` in the panel counts up to its number. */
export function resultBeat(root: HTMLElement) {
  if (still()) return;
  root.querySelector(".outcome")?.animate([{ transform: "scale(2) rotate(-6deg)", opacity: 0 }, { transform: "none", opacity: 1 }], { duration: 260, easing: EASE });
  const counts = [...root.querySelectorAll<HTMLElement>("[data-count]")], t0 = performance.now();
  const step = (t: number) => {
    const k = Math.min(1, Math.max(0, t - t0) / 400);
    for (const el of counts) el.textContent = String(Math.round(Number(el.dataset.count) * k));
    if (k < 1 && root.isConnected) requestAnimationFrame(step);
  };
  if (counts.length) requestAnimationFrame(step);
}
