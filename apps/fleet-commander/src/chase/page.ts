// The campaign's screen and its strip over the battle: the chain of systems to the Core, the three phases of the one
// you're at, the two clocks, and between systems the race (your refit against their rally) with the mark to jump by.
import { Clock, Info, Menu, Play, Radio, RotateCcw, Swords, Wrench, createElement, type IconNode } from "lucide";
import { flagship, type Brain, type World } from "../sim/world.ts";
import type { Overlay } from "../view/scene.ts";
import { CHAIN, CORE, PHASES, WAIT_MAX, finishPhase, jump, mark, newChase, next, rallyAt, refitAt, retreat, type Chase } from "./campaign.ts";
import { PATCH_EVERY, PHASE, chaseBrains, phaseOf, phaseWorld, report, waveAt } from "./phases.ts";
import "./chase.css";

const icon = (n: IconNode, size = 18) => { const e = createElement(n); e.setAttribute("width", String(size)); e.setAttribute("height", String(size)); return e.outerHTML; };
const button = (act: string, i: IconNode, title: string, label = "", cls = "") => `<button type="button" data-chase="${act}" class="${cls}" title="${title}" aria-label="${title}">${icon(i)}${label ? `<span>${label}</span>` : ""}</button>`;
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;
const craft = (c: Chase) => c.fleet.wings.reduce((a, g) => a + g.craft, 0);

/** The brains of a chase battle, or nothing when `w` isn't one. */
export const brainsFor = (w: World): Brain[] | undefined => (phaseOf(w) ? chaseBrains : undefined);

/** The mines and the redoubt, on the table. */
export function drawOver(w: World, o: Overlay) {
  const p = phaseOf(w);
  if (!p) return;
  for (const m of p.mines) for (const r of [46, 14]) o.rings.push({ x: m.x, z: m.z, r, color: 0xff9443 });
  if (p.id === "anchorage") o.rings.push({ x: p.redoubt.x, z: p.redoubt.z, r: 220, color: 0x7a4a24 });
}

function chain(c: Chase) {
  const x = (i: number) => 70 + i * 215;
  const nodes = CHAIN.map((name, i) => {
    const here = i === c.system, ahead = c.between && i === next(c);
    return `<g class="node${i === CORE ? " core" : ""}${i < c.system ? " past" : ""}${here ? " here" : ""}${ahead ? " ahead" : ""}">`
      + `<circle cx="${x(i)}" cy="62" r="${i === CORE ? 30 : 20}"/><circle class="dot" cx="${x(i)}" cy="62" r="${i === CORE ? 10 : 6}"/>`
      + `<text x="${x(i)}" y="20">${name}</text>${here ? `<path class="fleet" d="M${x(i) - 9} 112 L${x(i)} 94 L${x(i) + 9} 112 Z"/>` : ""}</g>`;
  }).join("");
  return `<svg class="chase-chain" viewBox="0 0 1000 124" role="img" aria-label="The chase: ${CHAIN.join(", ")}. The fleet is at ${CHAIN[c.system]}."><path d="M70 62 H930"/>${nodes}</svg>`;
}

/** Your refit against their rally over the wait, with the mark to jump by and where the slider stands. */
function race(c: Chase, wait: number) {
  const x = (t: number) => 20 + (t / WAIT_MAX) * 560, y = (v: number) => 170 - v * 140;
  const line = (f: (t: number) => number) => Array.from({ length: 41 }, (_, i) => `${i ? "L" : "M"}${x((i / 40) * WAIT_MAX).toFixed(1)} ${y(f((i / 40) * WAIT_MAX)).toFixed(1)}`).join("");
  const m = x(mark(c));
  return `<svg class="chase-race" viewBox="0 0 600 190" role="img" aria-label="Your refit rises fast then slows; their rally rises without limit. Jump in before ${mark(c).toFixed(1)} watches.">`
    + `<path class="axis" d="M20 170 H580"/><path class="you" d="${line((t) => refitAt(c, t))}"/><path class="them" d="${line(rallyAt)}"/>`
    + `<path class="mark" d="M${m} 24 V170"/><text class="mark" x="${m + 6}" y="34">jump in before here</text>`
    + `<path class="now" d="M${x(wait)} 40 V170"/><text class="you" x="26" y="22">YOU: refit</text><text class="them" x="574" y="${y(rallyAt(WAIT_MAX)) + 22}">THEM: rally</text></svg>`;
}

const OUTCOME = { caught: "They were caught: the chase is shorter.", crippled: "They jumped hurt, and repair as you wait.", escaped: "They jumped whole: rally forces, dug in." };

export interface Chasing {
  /** A new chase, on its screen. */
  open(seed?: number): void;
  /** Redraw the screen between battles. */
  draw(): void;
  /** Fight the phase the chase is at. */
  engage(): void;
  /** Between systems: wait `t` watches (the mark, if none), then jump after them. */
  wait(t?: number): void;
  /** A battle of the chase is over: file it, and give the report its title. */
  ended(w: World): string;
  /** The strip over the battle: the phases and the two clocks. */
  hud(w: World): void;
  state(): Chase | null;
}

export function mountChase(screen: HTMLElement, hud: HTMLElement, deps: { fight: (w: World, line: string) => void; menu: () => void; show: () => void }): Chasing {
  let c: Chase | null = null, picked: number | null = null;
  const strip = Object.assign(document.createElement("div"), { id: "chase-hud", hidden: true });
  hud.append(strip);
  screen.classList.add("chase");

  const draw = () => {
    if (!c) return;
    const wait = picked ?? Math.round(mark(c) * 7) / 10;
    const phases = PHASES.map((id, i) => `<li class="${i < c!.phase || c!.between ? "done" : i === c!.phase ? "now" : ""}" title="${PHASE[id].goal}">${PHASE[id].name}</li>`).join("");
    const fleet = `<p class="chase-fleet num" title="What the fleet has left">Hull ${Math.round(c.fleet.hull * 100)}% · Craft ${craft(c)} + ${c.fleet.reserve} spare · Their rally ${c.rally.toFixed(1)}</p>`;
    const body = c.outcome
      ? `<h3>${c.outcome === "won" ? "The Core is yours" : "The chase is over"}</h3><div class="chase-acts">${button("new", RotateCcw, "Start a new chase", "New chase", "primary")}</div>`
      : c.between
        ? `<h3 class="${c.last}">${c.last!.toUpperCase()}</h3><p>${OUTCOME[c.last!]}</p>${race(c, wait)}${fleet}`
          + `<div class="chase-acts"><input id="chase-wait" type="range" min="0" max="${WAIT_MAX}" step="0.1" value="${wait}" aria-label="Watches to wait before jumping" title="Watches to wait before jumping">`
          + `<output class="num">${wait.toFixed(1)} watches · refit ${Math.round(refitAt(c, wait) * 100)}%</output>${button("jump", Play, `Jump to ${CHAIN[next(c)]}`, "Jump", "primary")}</div>`
        : `<ol class="chase-phases">${phases}</ol><p>${PHASE[PHASES[c.phase]].goal}</p>${fleet}`
          + `<div class="chase-acts">${button("engage", Swords, `Fight the ${PHASE[PHASES[c.phase]].name.toLowerCase()}`, "Engage", "primary")}</div>`;
    screen.innerHTML = `<header><h2>Chase to the Core</h2>${button("menu", Menu, "Back to the menu", "", "icon")}</header>${chain(c)}<div class="chase-card">${body}</div><p class="chase-log">${c.log[0]}</p>`;
  };

  const self: Chasing = {
    open(seed = Date.now() >>> 0) { c = newChase(seed); picked = null; deps.show(); },
    draw,
    engage() { if (c && !c.between && !c.outcome) deps.fight(phaseWorld(c), PHASE[PHASES[c.phase]].goal); },
    wait(t) { if (!c?.between) return; jump(c, t ?? picked ?? Math.round(mark(c) * 7) / 10); picked = null; draw(); },
    ended(w) {
      if (!c) return "";
      const r = report(w, c.fleet), name = PHASE[PHASES[c.phase]].name;
      // Leaving a battle with the ship still yours is a retreat: they have all the time they need.
      if (w.outcome === "loss" && flagship(w)) retreat(c, r); else finishPhase(c, r);
      return c.outcome === "won" ? "Caught at the Core" : c.outcome === "lost" ? "The chase is over" : c.between ? c.last!.toUpperCase() : r.inWindow ? `${name}: broken fast` : r.cleared ? `${name}: broken` : `${name}: forced`;
    },
    hud(w) {
      const p = phaseOf(w);
      strip.hidden = !p;
      if (!p) return;
      const spec = PHASE[p.id], sys = p.from + w.t;
      const patch = PATCH_EVERY - (sys % PATCH_EVERY);
      const due = w.waves.find((v) => !v.done)?.at;
      const time = (i: IconNode, value: string, title: string, cls = "") => `<span class="t ${cls}" title="${title}">${icon(i, 14)}<b>${value}</b></span>`;
      const html = PHASES.map((id) => `<i class="${id === p.id ? "now" : PHASES.indexOf(id) < PHASES.indexOf(p.id) ? "done" : ""}" title="${PHASE[id].name}"></i>`).join("")
        + `<strong>${spec.name}</strong>`
        + (spec.window ? time(Clock, clock(spec.window - w.t), `Break it before this runs out for a reward`, w.t > spec.window ? "gone" : "good") : "")
        + time(Wrench, clock(patch), "Patch: their damage parties put shields back, then hull and engines, the drive last")
        + time(Radio, due === undefined ? "--" : clock(due - w.t), `Reinforce: the next wave up the lane (the first is ${clock(waveAt(0))} into the system)`)
        + `<span class="t" title="${spec.goal}">${icon(Info, 14)}</span>`;
      if (strip.innerHTML !== html) strip.innerHTML = html;
    },
    state: () => c,
  };

  screen.addEventListener("click", (e) => {
    const act = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-chase]")?.dataset.chase : undefined;
    if (act === "menu") deps.menu();
    else if (act === "engage") self.engage();
    else if (act === "jump") self.wait();
    else if (act === "new") { self.open(); draw(); }
  });
  screen.addEventListener("input", (e) => {
    if (!c || !(e.target instanceof HTMLInputElement) || e.target.id !== "chase-wait") return;
    picked = Number(e.target.value);
    // Redraw the curves and the readout, not the slider under the pointer.
    screen.querySelector(".chase-race")!.outerHTML = race(c, picked);
    screen.querySelector("output")!.textContent = `${picked.toFixed(1)} watches · refit ${Math.round(refitAt(c, picked) * 100)}%`;
  });
  return self;
}
