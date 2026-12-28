// Alkatra on screen: a thin strip (her clock, her strength, your wings) always, and the three plays as drawings only while
// one of your carriers is picked. Their cover and the play under the pointer are lines on the table, not words.
import { Shield, Timer } from "lucide";
import { icon, tip } from "./hud.ts";
import { ALKATRA, BEATS, CALLS, HOME_MAX, SPARE, racked, strikers, type CallId, type CoverId } from "../sim/alkatra.ts";
import type { World } from "../sim/world.ts";

export const CALL_NAME: Record<CallId, string> = { hammer: "Hammer", apart: "Pull apart", flood: "Flood and slip" };
export const COVER_NAME: Record<CoverId, string> = { ground: "Hold ground", shadow: "Shadow", handoff: "Hand-off" };
const HEAD = `<path d="M94 32l8-7 8 7-8 7z" class="prey"/>`;
const fly = (d: string, bombs = false) => `<path d="${d}" class="${bombs ? "bombs" : "fly"}"/>`;
const pic = (body: string) => `<svg viewBox="0 0 120 64" aria-hidden="true">${HEAD}${body}</svg>`;
const CALL_PIC: Record<CallId, string> = {
  hammer: pic(fly("M8 26H84") + fly("M8 38H84") + fly("M4 32H90", true)),
  apart: pic(fly("M8 28C34 26 44 8 92 6") + fly("M8 36C34 38 44 56 92 58") + fly("M8 32H34M46 32H90", true)),
  flood: pic(fly("M8 26C40 22 60 14 92 24") + fly("M8 31C40 28 60 20 90 28") + fly("M8 38C30 60 86 66 112 50L106 40", true)),
};

/** The play as lines on the table, from your carriers to her: shown while a card is under the pointer. */
export function callRoutes(w: World, id: CallId): { x: number; z: number }[][] {
  const c = w.call!, her = w.ships.find((s) => s.id === c.prey), decks = w.ships.filter((s) => c.decks.includes(s.id) && !s.dead);
  if (!her) return [];
  return decks.map((d, i) => {
    const side = Math.sign(d.z - her.z) || (i ? -1 : 1), out = id === "hammer" ? 0 : id === "apart" ? side * ALKATRA.wide : (i ? 1 : -1) * ALKATRA.slip;
    return Array.from({ length: 13 }, (_, n) => { const t = n / 12; return { x: d.x + (her.x - d.x) * t, z: d.z + (her.z - d.z) * t + out * Math.sin(Math.PI * t) }; });
  });
}

/** Their cover, drawn on their fighters: a fence round each (Hold ground), a line to the wing it marks (Shadow), or one
 *  chain through them all (Hand-off). */
export function coverLines(w: World): { rings: { x: number; z: number; r: number }[]; lines: [{ x: number; z: number }, { x: number; z: number }][] } {
  const c = w.call!, none = { rings: [], lines: [] };
  if (w.t < c.readAt) return none;
  const theirs = w.wings.filter((g) => g.side === "rim" && g.role !== "bomber" && g.state === "out" && g.craft.some((x) => !x.dead)).sort((a, b) => a.z - b.z);
  if (c.cover === "ground") return { rings: theirs.map((g) => ({ x: g.x, z: g.z, r: 620 })), lines: [] };
  if (c.cover === "handoff") return { rings: [], lines: theirs.slice(1).map((g, i) => [theirs[i], g]) };
  const out = strikers(w).filter((g) => g.state === "out"), marks = out.length ? out : w.ships.filter((s) => c.decks.includes(s.id));
  return { rings: [], lines: theirs.map((g, i) => [g, [...marks].sort((a, b) => Math.abs(a.z - g.z) - Math.abs(b.z - g.z))[out.length ? 0 : i % marks.length % 2]]) };
}

export function mountCallPanel(el: HTMLElement, send: (id: CallId, home: number) => void) {
  let home = 1, was = "";
  el.innerHTML = `<div class="strip"><span class="clock num" ${tip("She jumps away")}>${icon(Timer, 20)}<b></b></span><span class="her" ${tip("The Open Hand", "Her shield and hull.")}><i></i></span><span class="wings" ${tip("Your wings", "Bright: on deck and armed.")}></span></div><div class="plays" hidden>${CALLS.map((id, i) => `<button type="button" data-side="${id}" ${tip(CALL_NAME[id], `Beats ${COVER_NAME[BEATS[id]]}.${SPARE[id] < HOME_MAX ? ` Keeps ${SPARE[id]} wing home at most.` : ""}`, String(i + 1))}>${CALL_PIC[id]}</button>`).join("")}<button type="button" class="stay" ${tip("Wings kept home", "They guard your carriers.", "4")}>${icon(Shield, 26)}<span>${"<i></i>".repeat(HOME_MAX)}</span></button></div>`;
  const $ = <T extends HTMLElement>(s: string) => el.querySelector<T>(s)!;
  const clock = $(".clock b"), her = $(".her i"), wings = $(".wings"), plays = $(".plays"), stay = $(".stay"), cards = [...el.querySelectorAll<HTMLButtonElement>("[data-side]")];
  const can = (w: World) => racked(w).some((g) => g.role === "bomber");
  const press = (w: World | null, i: number) => { if (w?.call && CALLS[i] && can(w)) send(CALLS[i], home); };
  const cycleHome = () => { home = (home + 1) % (HOME_MAX + 1); was = ""; };
  return {
    press, cycleHome,
    /** The play under the pointer or the keyboard's focus, if any. */
    over(): CallId | undefined { const i = cards.findIndex((b) => b.matches(":hover, :focus-visible") && !b.disabled); return plays.hidden ? undefined : CALLS[i]; },
    click(w: World | null, t: EventTarget | null) {
      const b = t instanceof Element ? t.closest("button") : null;
      if (b === stay) cycleHome();
      else if (b?.dataset.side) press(w, cards.indexOf(b as HTMLButtonElement));
    },
    /** `open`: a carrier of yours is picked, so the plays show. */
    draw(w: World | null, open: boolean) {
      const c = w?.call;
      el.hidden = !c || !!w?.outcome;
      if (!w || !c) return;
      const all = strikers(w), on = new Set(racked(w)), go = can(w), prey = w.ships.find((s) => s.id === c.prey);
      const left = Math.max(0, Math.ceil(ALKATRA.jump - w.t)), hp = prey && !prey.dead ? Math.round(((prey.hull + prey.shield) / (prey.hullMax + prey.shieldMax)) * 100) : 0;
      const now = `${left}|${hp}|${all.map((g) => Number(on.has(g))).join("")}|${go}|${home}|${open}`;
      if (now === was) return;
      was = now;
      clock.textContent = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`;
      her.style.width = `${hp}%`;
      wings.innerHTML = all.map((g) => `<i class="${on.has(g) ? "on" : ""}"></i>`).join("");
      plays.hidden = !open;
      for (const b of cards) b.disabled = !go;
      stay.setAttribute("aria-label", `Wings kept home: ${home}`);
      stay.querySelectorAll("i").forEach((d, i) => d.classList.toggle("on", i < home));
    },
  };
}
