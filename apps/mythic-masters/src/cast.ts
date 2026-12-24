// Binding a beast: the Book opens at its middle, the beast on the left leaf and a sign to trace on the right. Trace each
// of its signs close enough (src/sigils.ts) before the well runs dry and it is bound. The mouse or a finger draws; so
// does the left stick with A held, or the move keys with Space held. The Binding chapter uses the same pad to practise.
import { ENOUGH, pathOf, pointsOf, trace, type SigilId } from "./sigils.ts";
import { stillPages } from "./page.ts";

/** What the pad hears each frame from the keys or a gamepad: a push (-1 to 1) and whether the nib is down. */
export interface Hand { x: number; y: number; down: boolean }
const SPEED = 62; // units a second at full push
const wait = (ms: number) => new Promise<void>((ok) => { setTimeout(ok, ms); });

/** A sign on `host` to trace. Resolves "held", "dry", or null when it is taken away first (`stop`). */
export function pad(host: HTMLElement, id: SigilId, o: { ease: number; boss: boolean; endless?: boolean; hand: () => Hand | null }) {
  const t = trace(id, o.ease, o.boss, o.endless), path = pathOf(id), start = pointsOf(id)[0]![0]!;
  host.innerHTML = `<svg class="sigil" viewBox="0 0 100 100" role="img" aria-label="The ${id} sign. Trace it."><circle class="round" cx="50" cy="50" r="48.5"/><circle class="round in" cx="50" cy="50" r="46.6"/>
    <path class="faint" d="${path}" pathLength="1"/><path class="wake" d=""/><path class="lit" d=""/><path class="true" d="${path}" pathLength="1"/><circle class="start" cx="${start[0]}" cy="${start[1]}" r="3"/><g class="nib" hidden><path d="M0 0l3.2 -8.4l5.4 -6.6l3 3l-6.4 5.6z"/></g></svg>
    ${o.endless ? "" : `<div class="well" role="meter" aria-label="Ink left" aria-valuemin="0" aria-valuemax="100"><b></b></div>`}`;
  const svg = host.querySelector<SVGSVGElement>("svg")!, wake = svg.querySelector<SVGPathElement>(".wake")!, lit = svg.querySelector<SVGPathElement>(".lit")!, nib = svg.querySelector<SVGGElement>(".nib")!;
  const well = host.querySelector<HTMLElement>(".well"), level = well?.querySelector<HTMLElement>("b");
  let drawn = "", at = { x: start[0], y: start[1] }, finger: number | null = null, byHand = false, last = performance.now(), raf = 0, settle: (v: "held" | "dry" | null) => void = () => {};
  const done = new Promise<"held" | "dry" | null>((ok) => { settle = ok; });
  const place = (e: PointerEvent) => { const m = svg.getScreenCTM(); if (!m) return at; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return { x: p.x, y: p.y }; };
  const down = () => { drawn += `M${at.x.toFixed(1)} ${at.y.toFixed(1)}`; t.down(at.x, at.y); host.classList.add("drawing"); };
  const move = () => { drawn += `L${at.x.toFixed(1)} ${at.y.toFixed(1)}`; t.move(at.x, at.y); };
  const up = () => { t.up(); host.classList.remove("drawing"); };
  const events: [keyof SVGElementEventMap, (e: PointerEvent) => void][] = [
    ["pointerdown", (e) => { if (finger !== null) return; e.preventDefault(); finger = e.pointerId; svg.setPointerCapture(e.pointerId); at = place(e); down(); }],
    ["pointermove", (e) => { if (finger === null) { if (e.pointerType === "mouse") at = place(e); return; } if (e.pointerId !== finger) return; for (const c of e.getCoalescedEvents?.().length ? e.getCoalescedEvents() : [e]) { at = place(c); move(); } }],
    ["pointerup", (e) => { if (e.pointerId === finger) { finger = null; up(); } }], ["pointercancel", (e) => { if (e.pointerId === finger) { finger = null; up(); } }],
  ];
  for (const [k, f] of events) svg.addEventListener(k, f as EventListener);
  function stop(v: "held" | "dry" | null = null) { cancelAnimationFrame(raf); for (const [k, f] of events) svg.removeEventListener(k, f as EventListener); settle(v); }
  function frame(now: number) {
    const dt = Math.min(0.1, (now - last) / 1000); last = now;
    const h = finger === null ? o.hand() : null;
    if (h) {
      const l = Math.max(1, Math.hypot(h.x, h.y));
      at = { x: Math.min(98, Math.max(2, at.x + (h.x / l) * SPEED * dt)), y: Math.min(98, Math.max(2, at.y + (h.y / l) * SPEED * dt)) };
      if (h.x || h.y || h.down) nib.removeAttribute("hidden");
      if (h.down && !byHand) { byHand = true; down(); } else if (h.down) move(); else if (byHand) { byHand = false; up(); }
    }
    t.tick(dt);
    const s = t.state;
    nib.setAttribute("transform", `translate(${at.x.toFixed(1)} ${at.y.toFixed(1)})`);
    wake.setAttribute("d", drawn);
    lit.setAttribute("d", pointsOf(id).map((pts, i) => pts.map(([x, y], k) => (s.lit[i]![k] ? `${k && s.lit[i]![k - 1] ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}` : "")).join("")).join(""));
    host.classList.toggle("off", s.off);
    host.style.setProperty("--cover", Math.min(1, s.cover / ENOUGH).toFixed(3));
    if (level && well) { level.style.height = `${(s.ink * 100).toFixed(1)}%`; well.setAttribute("aria-valuenow", String(Math.round(s.ink * 100))); }
    if (s.done) { host.classList.remove("off", "drawing"); host.classList.add(s.done); stop(s.done); return; }
    raf = requestAnimationFrame(frame);
  }
  host.classList.remove("held", "dry", "off", "drawing");
  raf = requestAnimationFrame(frame);
  return { done, stop: () => stop(null), state: t.state, get touched() { return drawn !== ""; } };
}

/** Every sign of `signs` in turn on `host`: true when all held, false when the ink ran dry, null when put away.
 *  `turned` runs before each next sign, for the leaf between them. */
export function rite(host: HTMLElement, signs: readonly SigilId[], o: { ease: number; boss: boolean; hand: () => Hand | null; on?: (i: number) => void }) {
  let cur: ReturnType<typeof pad> | null = null, gone = false, touched = false;
  const over = (async () => {
    for (let i = 0; i < signs.length; i++) {
      if (gone) return null;
      o.on?.(i); cur = pad(host, signs[i]!, o);
      const r = await cur.done;
      touched ||= cur.touched;
      if (r === null) return null;
      if (!stillPages()) await wait(r === "held" ? 520 : 620);
      if (r === "dry") return false;
    }
    return gone ? null : true;
  })();
  return { over, stop() { gone = true; touched ||= cur?.touched ?? false; cur?.stop(); }, get touched() { return touched || (cur?.touched ?? false); } };
}
