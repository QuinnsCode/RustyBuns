// Alkatra's call panel: the cover their fighters fly, the three calls as drawn plays, and how many wings stay home.
// It draws `World.call` (src/sim/alkatra.ts) and hands a press back to the page.
import { BEATS, CALLS, HOME_MAX, racked, strikers, type CallId, type CoverId } from "../sim/alkatra.ts";
import type { World } from "../sim/world.ts";

export const CALL_NAME: Record<CallId, string> = { hammer: "Hammer", apart: "Pull apart", flood: "Flood and slip" };
export const COVER_NAME: Record<CoverId, string> = { ground: "Hold ground", shadow: "Shadow", handoff: "Hand-off" };
const COVER_SAYS: Record<CoverId, string> = { ground: "Each guards its own space", shadow: "One on each of ours", handoff: "All jump the crowded side, or the first bombers" };

const HEAD = `<path d="M94 32l8-7 8 7-8 7z" class="prey"/>`;
const fly = (d: string, bombs = false) => `<path d="${d}" class="${bombs ? "bombs" : "fly"}"/>`;
const guard = (x: number, y: number) => `<circle cx="${x}" cy="${y}" r="3.500" class="guard"/>`;
const pic = (body: string) => `<svg viewBox="0 0 120 64" aria-hidden="true">${HEAD}${body}</svg>`;
const CALL_PIC: Record<CallId, string> = {
  hammer: pic(fly("M8 26H84") + fly("M8 38H84") + fly("M4 32H90", true)),
  apart: pic(fly("M8 28C34 26 44 8 92 6") + fly("M8 36C34 38 44 56 92 58") + fly("M8 32H34M46 32H90", true)),
  flood: pic(fly("M8 26C40 22 60 14 92 24") + fly("M8 31C40 28 60 20 90 28") + fly("M8 38C30 60 86 66 112 50L106 40", true)),
};
const COVER_PIC: Record<CoverId, string> = {
  ground: pic(guard(66, 32) + guard(78, 10) + guard(78, 54) + guard(84, 32) + `<path d="M66 22v20M72 4q-8 6 0 14M72 46q-8 8 0 14" class="zone"/>`),
  shadow: pic([12, 26, 40, 54].map((y) => guard(62, y) + `<circle cx="40" cy="${y}" r="3" class="ours"/><path d="M57 ${y}H46" class="zone"/>`).join("")),
  handoff: pic(guard(60, 14) + guard(66, 22) + guard(60, 30) + guard(70, 12) + `<circle cx="38" cy="20" r="4.500" class="ours"/><path d="M54 20H46" class="zone"/>`),
};

export function mountCallPanel(el: HTMLElement, send: (id: CallId, home: number) => void) {
  let home = 1, was = "";
  el.innerHTML = `<div class="cover" role="status" aria-live="polite"></div><div class="calls">${CALLS.map((id, i) => `<button type="button" data-side="${id}">${CALL_PIC[id]}<b>${CALL_NAME[id]}</b><span>Beats ${COVER_NAME[BEATS[id]]}</span><kbd aria-hidden="true">${i + 1}</kbd></button>`).join("")}</div><div class="stay"><span id="stay-word">Wings kept home</span><div role="group" aria-labelledby="stay-word">${Array.from({ length: HOME_MAX + 1 }, (_, n) => `<button type="button" data-home="${n}">${n}</button>`).join("")}</div><output class="num"></output></div>`;
  const cover = el.querySelector<HTMLElement>(".cover")!, out = el.querySelector("output")!, cards = [...el.querySelectorAll<HTMLButtonElement>("[data-side]")], homes = [...el.querySelectorAll<HTMLButtonElement>("[data-home]")];
  const can = (w: World) => racked(w).some((g) => g.role === "bomber");
  const press = (w: World | null, i: number) => { if (w?.call && CALLS[i] && can(w)) send(CALLS[i], home); };
  const setHome = (n: number) => { home = n; was = ""; };
  return {
    press,
    /** 4 on the keyboard: none, one, two, none. */
    cycleHome: () => setHome((home + 1) % (HOME_MAX + 1)),
    get home() { return home; },
    click(w: World | null, t: EventTarget | null) {
      const b = t instanceof Element ? t.closest("button") : null;
      if (b?.dataset.home) setHome(Number(b.dataset.home));
      else if (b?.dataset.side) press(w, cards.indexOf(b));
    },
    draw(w: World | null) {
      const c = w?.call;
      el.hidden = !c || !!w?.outcome;
      if (!w || !c) return;
      const all = strikers(w).length, n = racked(w).length, read = w.t >= c.readAt, go = can(w);
      const now = `${read ? c.cover : ""}|${n}/${all}|${go}|${home}|${c.last}`;
      if (now === was) return;
      was = now;
      cover.innerHTML = read ? `${COVER_PIC[c.cover]}<div><b>${COVER_NAME[c.cover]}</b><span>${COVER_SAYS[c.cover]}</span></div>` : `<div><b>Reading their cover</b><span>Hold on</span></div>`;
      cards.forEach((b, i) => { b.disabled = !go; b.classList.toggle("out", !go && c.last === CALLS[i]); });
      homes.forEach((b, i) => b.setAttribute("aria-pressed", String(i === home)));
      out.textContent = n === all ? "All wings ready" : `${n} of ${all} ready`;
    },
  };
}
