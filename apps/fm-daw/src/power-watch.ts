// power.ts's rule fed on the page: your Battery pick (You > Look), whether the computer runs on battery (the Battery
// Status API, where the browser has it; elsewhere Auto only saves while idle) and the last touch, key, mouse or pad.
// A 3D page asks `pacer()` each frame whether to draw; the studio's governed look (studio/look.ts) asks `powerNow()`.
import { due, powerCap, type Power, type PowerCap } from "./power.ts";
import { loadYou } from "./you-keep.ts";

interface Battery extends EventTarget { readonly charging: boolean }
declare global { interface Navigator { getBattery?: () => Promise<Battery> } }

let battery: boolean | null = null, lastInput = 0, started = false;

function start() {
  if (started) return;
  started = true;
  lastInput = performance.now();
  const poke = () => { lastInput = performance.now(); };
  for (const e of ["pointerdown", "pointermove", "keydown", "wheel", "touchstart"]) addEventListener(e, poke, { passive: true, capture: true });
  void navigator.getBattery?.().then((b) => {
    const read = () => { battery = !b.charging; };
    read();
    b.addEventListener("chargingchange", read);
  }, () => { /* not told: Auto saves only while idle */ });
}

/** A gamepad moved (pads send no events): counts as input. */
export function pokePower() { start(); lastInput = performance.now(); }

/** The cap and pixel ceiling right now, with `busy` saying something moves that you'd watch. */
export function powerNow(busy = false): PowerCap {
  start();
  return powerCap({ power: loadYou().power, battery, idleMs: performance.now() - lastInput, busy });
}

/** For the harness: your pick, what the browser said about the battery, and the cap now. */
export function powerState(busy = false): { power: Power; battery: boolean | null; idleMs: number } & PowerCap {
  start();
  return { power: loadYou().power, battery, idleMs: Math.round(performance.now() - lastInput), ...powerNow(busy) };
}

/**
 * A page's own draw loop: call the returned function every animation frame with its time; true means draw this one.
 * `ratio`, if given, keeps the renderer's pixel ratio at the screen's, at most `max`, and under the battery's ceiling.
 */
export function pacer(o: { busy?: () => boolean; ratio?: { max: number; set: (r: number) => void } } = {}) {
  let last = -Infinity, ratioNow = 0;
  return (now: number): boolean => {
    const p = powerNow(o.busy?.() ?? false);
    if (o.ratio) {
      const r = Math.min(o.ratio.max, devicePixelRatio, p.scale || Infinity);
      if (r !== ratioNow) { ratioNow = r; o.ratio.set(r); }
    }
    if (!due(now, last, p.cap)) return false;
    last = now;
    return true;
  };
}

/** Sets an element's text only when it changed: a loop that writes the same words every frame still costs the page a style and layout pass. */
export function setText(el: HTMLElement, s: string) { if (el.textContent !== s) el.textContent = s; }
