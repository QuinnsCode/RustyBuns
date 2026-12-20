// CUE and PLAY as a hand presses them, on every face that has the pair (the deck, player-panel.ts; the phone remote,
// remote/surface-main.ts). Both act as the press lands, never on the click after it: a click needs the same element
// under the pointer down and up, so an icon redrawn in between loses it, and a second finger never makes one at all.
// What each press does to the track is the deck's (engine.ts for a file, youtube.ts for a video), the same for both.
import type { Press } from "./booth.ts";

/**
 * `cue` is held until it's let go, wherever the pointer is by then; slid onto `play`, the track plays on. `press` sends
 * it; false says nothing was pressed (not your deck), so nothing is held.
 */
export function cuePlay(cue: HTMLElement, play: HTMLElement, press: (p: Press) => boolean | void) {
  let held: number | null = null;
  const onPlay = (e: PointerEvent) => {
    const r = play.getBoundingClientRect();
    return r.width > 0 && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom;
  };
  const letGo = (p: Press) => { held = null; cue.classList.remove("down"); press(p); };

  cue.addEventListener("pointerdown", (e) => {
    if (e.button !== 0 || held !== null || press("cueDown") === false) return;
    held = e.pointerId; cue.classList.add("down");
    try { cue.setPointerCapture(e.pointerId); } catch { /* a controller's press (midi.ts), or a pointer already gone */ }
  });
  cue.addEventListener("pointermove", (e) => { if (e.pointerId === held && onPlay(e)) letGo("play"); });
  cue.addEventListener("pointerup", (e) => { if (e.pointerId === held) letGo(onPlay(e) ? "play" : "cueUp"); });
  for (const ev of ["pointercancel", "lostpointercapture"] as const) cue.addEventListener(ev, (e) => { if (e.pointerId === held) letGo("cueUp"); });

  play.addEventListener("pointerdown", (e) => { if (e.button === 0 && press("play") !== false) play.classList.add("down"); });
  for (const ev of ["pointerup", "pointercancel", "pointerleave"] as const) play.addEventListener(ev, () => play.classList.remove("down"));

  // Enter or Space on the button: a click with no pointer behind it (detail 0)
  play.addEventListener("click", (e) => { if (e.detail === 0) press("play"); });
  cue.addEventListener("click", (e) => { if (e.detail === 0 && press("cueDown") !== false) press("cueUp"); });
}
