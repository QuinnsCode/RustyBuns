// The campaign's screen and its strip over the battle: the chain of systems to the Core, the three phases of the one
// you're at, the two clocks, and between systems the race (your refit against their rally) with the mark to jump by.
import { Ban, CircleAlert, Clock, Crosshair, Crown, Flame, Gavel, Hourglass, Info, LifeBuoy, Menu, Package, Play, Radio, Rocket, RotateCcw, Shield, Ship, SkipForward, Sun, Swords, TrendingUp, Wrench, type IconNode } from "lucide";
import { REACH, flagship, type Brain, type World } from "../sim/world.ts";
import { control, icon, keycap, tip } from "../view/hud.ts";
import type { Overlay } from "../view/scene.ts";
import { CHAIN, CORE, MISSIONS, PASSES, WAIT_MAX, buyReach, finishPhase, reachTier, refitHulls, phasesAt, jump, mark, newChase, next, offered, rallyAt, refitAt, retreat, skipMission, takeMission, type Chase, type MissionId } from "./campaign.ts";
import { PATCH_EVERY, PHASE, chaseBrains, phaseOf, phaseSpec, phaseWorld, report, waveAt } from "./phases.ts";
import { COVER, COVER_AT, SHEAR, STAR, asking, choose, endingCard, type Mark } from "./core.ts";
import { STRAY } from "./mission.ts";
import "./chase.css";

const button = (act: string, glyph: IconNode, name: string, key: string, more = "", cls = "ib primary") => control({ glyph, name, more, key, cls, attrs: `data-chase="${act}"`, size: 24 });
/** A number behind its symbol; the words are in its tooltip. */
const stat = (glyph: IconNode, value: string, name: string, more = "") => `<li tabindex="0" data-tip="${name}" data-more="${more}" aria-label="${name}: ${value}">${icon(glyph)}<b class="num">${value}</b></li>`;
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(Math.max(0, t) % 60)).padStart(2, "0")}`;
const craft = (c: Chase) => c.fleet.wings.reduce((a, g) => a + g.craft, 0);

/** The brains of a chase battle, or nothing when `w` isn't one. */
export const brainsFor = (w: World): Brain[] | undefined => (phaseOf(w) ? chaseBrains : undefined);

/** The mines and the redoubt, on the table. */
export function drawOver(w: World, o: Overlay) {
  const p = phaseOf(w);
  if (!p) return;
  for (const m of p.mines) for (const r of [46, 14]) o.rings.push({ x: m.x, z: m.z, r: r * w.scale.spread, color: 0xff9443 });
  if (p.id === "anchorage") o.rings.push({ x: p.redoubt.x, z: p.redoubt.z, r: 220 * w.scale.spread, color: 0x7a4a24 });
  // The Core's star: its heat shear, and the star-side zone a cover keeps.
  if (p.core) {
    o.rings.push({ x: STAR.x, z: STAR.z, r: SHEAR.r, color: 0xff7a2e }, { x: STAR.x, z: STAR.z, r: STAR.core * 1.15, color: 0xffd27a });
    if (p.core.pass === "cover" && !p.core.lostAt) o.rings.push({ x: COVER_AT.x, z: COVER_AT.z, r: COVER.r, color: 0x7dd3ff });
  }
}

/** The Director's order, answered on the strip (and keys 1 2 3 while it waits). */
const PASS_BUTTON = {
  obey: [Sun, "Obey", "Fly the pass at the Director's side, through the heat shear."],
  cover: [Shield, "Cover it", "Keep a ship or a wing in the star-side zone for the pass."],
  refuse: [Ban, "Refuse", "The Director flies it alone."],
} as const;
const MARK: Record<Mark, IconNode> = { sun: Sun, shield: Shield, ban: Ban, flame: Flame, command: Crown, blame: Gavel, slip: CircleAlert };
/** The ending card: short lines behind their symbols. */
function ending(c: Chase) {
  const card = endingCard(c.ending!);
  return `<h3 class="ending ${card.mark}">${icon(MARK[card.mark], 28)} ${card.title}</h3><ul class="chase-ending">${card.lines.map(([m, text]) => `<li class="${m}">${icon(MARK[m], 16)}<span>${text}</span></li>`).join("")}</ul>`;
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

/** The wait on the slider: how long, and the share of your losses it makes good. */
const readout = (c: Chase, wait: number) => `<ul class="chase-stats">${stat(Hourglass, wait.toFixed(1), "Watches to wait")}${stat(Wrench, `${Math.round(refitAt(c, wait) * 100)}%`, "Refit", "The share of your losses made good by then.")}</ul>`;

/** The bonus mission's two cards and the skip: a symbol each, the words in the tooltip (keys 1 2, and 0 to skip). */
const MISSION_CARD: Record<MissionId, [IconNode, string]> = {
  convoy: [Package, "Raid their convoy"],
  rescue: [LifeBuoy, `Rescue the ${STRAY.name}`],
};
function missions() {
  const cards = MISSIONS.map((id, i) => { const [glyph, name] = MISSION_CARD[id]; return control({ glyph, name, more: `${PHASE[id].goal} Costs a watch: they rally while you're at it.`, key: String(i + 1), cls: "ib mission", attrs: `data-chase="${id}"`, size: 30 }); });
  return `<div class="chase-missions" role="group" aria-label="Bonus mission">${cards.join("")}${control({ glyph: SkipForward, name: "Skip it", more: "Jump with no detour: no extra watch for them.", key: "0", cls: "ib", attrs: 'data-chase="skip"', size: 22 })}</div>`;
}

/** Reach, the refit path (#7704): a sight per hull with its tiers as pips; pressing it buys the next tier. */
function reachRefit(c: Chase) {
  const hulls = refitHulls(c).map((h, i) => {
    const tier = reachTier(c, h.name), top = tier >= REACH.top;
    const pips = Array.from({ length: REACH.top }, (_, k) => `<i class="${k < tier ? "on" : ""}"></i>`).join("");
    const more = top ? "Her guns reach as far as a refit takes them." : `Her guns reach ${Math.round(REACH.step * 100)}% further next battle. Costs a watch: they rally.`;
    return `<span class="hull">${control({ glyph: Crosshair, name: `${h.name}: reach ${"I".repeat(tier) || "0"}`, more, cls: "ib", attrs: `data-chase="reach" data-hull="${i}"${top ? " disabled" : ""}`, size: 22 })}<span class="pips" aria-hidden="true">${pips}</span></span>`;
  });
  return `<div class="chase-reach" role="group" aria-label="Reach refit">${hulls.join("")}</div>`;
}

const OUTCOME = { caught: "They were caught: the chase is shorter.", crippled: "They jumped hurt, and repair as you wait.", escaped: "They jumped whole: rally forces, dug in." };

export interface Chasing {
  /** A new chase, on its screen. */
  open(seed?: number): void;
  /** Redraw the screen between battles. */
  draw(): void;
  /** Fight the phase the chase is at. */
  engage(): void;
  /** Between systems, when it is offered: take a bonus mission and fight it, or skip it (null). */
  mission(id: MissionId | null): void;
  /** Between systems: wait `t` watches (the mark, if none), then jump after them. */
  wait(t?: number): void;
  /** A battle of the chase is over: file it, and give the report its title. */
  ended(w: World): string;
  /** The strip over the battle: the phases and the two clocks. */
  hud(w: World): void;
  state(): Chase | null;
  /** The Director's order is waiting on you: the battle holds. */
  holding(w: World): boolean;
  /** Answer the Director in the battle on the strip. False if nothing is asked. */
  pass(choice: (typeof PASSES)[number]): boolean;
}

export function mountChase(screen: HTMLElement, hud: HTMLElement, deps: { fight: (w: World, line: string) => void; menu: () => void; show: () => void; opened?: () => void; jumped?: (from: number, to: number) => void }): Chasing {
  let c: Chase | null = null, picked: number | null = null;
  const strip = Object.assign(document.createElement("div"), { id: "chase-hud", hidden: true });
  const pass = Object.assign(document.createElement("div"), { id: "chase-pass", hidden: true });
  pass.innerHTML = `<strong>The Director orders a close pass by the star.</strong>` + PASSES.map((id, i) => { const [glyph, name, more] = PASS_BUTTON[id]; return control({ glyph, name, more, key: String(i + 1), cls: "ib", attrs: `data-pass="${id}"`, size: 22 }); }).join("");
  let on: World | null = null;
  hud.append(strip, pass);
  screen.classList.add("chase");

  const draw = () => {
    if (!c) return;
    const wait = picked ?? Math.round(mark(c) * 7) / 10;
    const list = phasesAt(c.system), spec = phaseSpec(c.system, list[c.phase]);
    const phases = list.map((id, i) => { const s = phaseSpec(c!.system, id); return `<li tabindex="0" class="${i < c!.phase || c!.between ? "done" : i === c!.phase ? "now" : ""}" ${tip(s.name, s.goal)}>${s.name}</li>`; }).join("");
    const fleet = `<ul class="chase-stats chase-fleet">${stat(Ship, `${Math.round(c.fleet.hull * 100)}%`, "Hull", "What your flagship has left.")}`
      + `${stat(Rocket, `${craft(c)} +${c.fleet.reserve}`, "Craft", "Flying, and spares.")}${stat(TrendingUp, c.rally.toFixed(1), "Their rally", "It adds hulls, mines and shields to every system ahead.")}</ul>`;
    const body = c.outcome
      ? `${c.ending ? ending(c) : `<h3>${c.outcome === "won" ? "The Core is yours" : "The chase is over"}</h3>`}<div class="chase-acts">${button("new", RotateCcw, "New chase", "↵")}</div>`
      : c.between
        ? `<h3 class="${c.last}">${c.last!.toUpperCase()}</h3><p>${OUTCOME[c.last!]}</p>${offered(c) ? missions() : ""}${race(c, wait)}${fleet}${reachRefit(c)}`
          + `<div class="chase-acts"><span class="chase-wait" ${tip("Wait", "Watches before jumping.", "← →")}>${keycap("←")}<input id="chase-wait" type="range" min="0" max="${WAIT_MAX}" step="0.1" value="${wait}" aria-label="Watches to wait before jumping">${keycap("→")}</span>`
          + `<output>${readout(c, wait)}</output>${button("jump", Play, "Jump", "↵", `After them, to ${CHAIN[next(c)]}.`)}</div>`
        : `<ol class="chase-phases">${phases}</ol><p>${spec.goal}</p>${fleet}`
          + `<div class="chase-acts">${button("engage", Swords, "Engage", "↵", `Fight: ${spec.name}.`)}</div>`;
    screen.innerHTML = `<header><h2>Chase to the Core</h2>${button("menu", Menu, "Menu", "Esc", "", "ib")}</header>${chain(c)}<div class="chase-card">${body}</div><p class="chase-log">${c.log[0]}</p>`;
  };

  const self: Chasing = {
    open(seed = Date.now() >>> 0) { c = newChase(seed); picked = null; deps.show(); deps.opened?.(); },
    draw,
    engage() { if (c && !c.between && !c.outcome) deps.fight(phaseWorld(c), phaseSpec(c.system, phasesAt(c.system)[c.phase]).goal); },
    mission(id) {
      if (!c || !offered(c)) return;
      if (!id) { skipMission(c); draw(); return; }
      if (takeMission(c, id)) deps.fight(phaseWorld(c), PHASE[id].goal);
    },
    wait(t) { if (!c?.between) return; const from = c.system; jump(c, t ?? picked ?? Math.round(mark(c) * 7) / 10); picked = null; draw(); deps.jumped?.(from, c.system); },
    ended(w) {
      if (!c) return "";
      const r = report(w, c.fleet), side = c.mission, name = side ? PHASE[side].name : phaseSpec(c.system, phasesAt(c.system)[c.phase]).name;
      // Leaving a battle with the ship still yours is a retreat: they have all the time they need.
      if (w.outcome === "loss" && flagship(w)) retreat(c, r); else finishPhase(c, r);
      if (c.ending) return endingCard(c.ending).title;
      if (side && !c.outcome) return side === "convoy" ? `Convoy: ${r.mission?.kills ?? 0} of 3 caught` : r.mission?.saved ? "Rescued" : "The stray is lost";
      return c.outcome === "won" ? "Caught at the Core" : c.outcome === "lost" ? "The chase is over" : c.between ? c.last!.toUpperCase() : r.inWindow ? `${name}: broken fast` : r.cleared ? `${name}: broken` : `${name}: forced`;
    },
    hud(w) {
      const p = phaseOf(w);
      strip.hidden = !p;
      if (!p) return;
      const spec = phaseSpec(p.system, p.id), sys = p.from + w.t, list = p.mission ? [p.id] : phasesAt(p.system);
      on = w;
      const ask = asking(p.core);
      if (pass.hidden === ask) pass.hidden = !ask;
      // Built once a phase and then only its numbers change, so a tooltip stays up while the clocks tick.
      if (strip.dataset.phase !== p.id) {
        strip.dataset.phase = p.id;
        const time = (i: IconNode, id: string, name: string, more: string) => `<span class="t" data-t="${id}" ${tip(name, more)}>${icon(i, 14)}<b></b></span>`;
        strip.innerHTML = list.map((id) => `<i class="${id === p.id ? "now" : list.indexOf(id) < list.indexOf(p.id) ? "done" : ""}" ${tip(phaseSpec(p.system, id).name)}></i>`).join("")
          + `<strong>${spec.name}</strong>`
          + (spec.window ? time(Clock, "window", "Window", "Break it before this runs out for a reward.") : "")
          + (p.mission ? "" : time(Wrench, "patch", "Patch", "Their damage parties put shields back, then hull and engines, the drive last.")
          + time(Radio, "wave", "Reinforce", `The next wave up the lane. The first is ${clock(waveAt(0))} into the system.`))
          + `<span class="t" ${tip(spec.name, spec.goal)}>${icon(Info, 14)}</span>`;
      }
      const set = (id: string, value: string, cls = "") => {
        const el = strip.querySelector<HTMLElement>(`[data-t="${id}"]`);
        if (!el || (el.lastElementChild!.textContent === value && el.className === `t ${cls}`)) return;
        el.className = `t ${cls}`;
        el.lastElementChild!.textContent = value;
        el.setAttribute("aria-label", `${el.dataset.tip}: ${value}`);
      };
      const due = w.waves.find((v) => !v.done)?.at;
      set("window", clock(spec.window - w.t), w.t > spec.window ? "gone" : "good");
      set("patch", clock(PATCH_EVERY - (sys % PATCH_EVERY)));
      set("wave", due === undefined ? "--" : clock(due - w.t));
    },
    state: () => c,
    holding: (w) => asking(phaseOf(w)?.core),
    pass(choice) { const k = on && phaseOf(on)?.core; if (!on || !k || !choose(on, k, choice)) return false; pass.hidden = true; return true; },
  };
  pass.addEventListener("click", (e) => {
    const act = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-pass]")?.dataset.pass : undefined;
    const choice = PASSES.find((p) => p === act);
    if (choice) self.pass(choice);
  });
  // While the Director waits, 1 2 3 answer and the battle's own keys hear nothing.
  window.addEventListener("keydown", (e) => {
    const i = ["1", "2", "3"].indexOf(e.key);
    if (pass.hidden || i < 0 || e.metaKey || e.ctrlKey || e.altKey) return;
    e.stopImmediatePropagation(); e.preventDefault();
    self.pass(PASSES[i]);
  }, { capture: true });

  screen.addEventListener("click", (e) => {
    const act = e.target instanceof Element ? e.target.closest<HTMLElement>("[data-chase]")?.dataset.chase : undefined;
    if (act === "menu") deps.menu();
    else if (act === "engage") self.engage();
    else if (act === "jump") self.wait();
    else if (act === "new") { self.open(); draw(); }
    else if (act === "skip") self.mission(null);
    else if (act === "reach") { const h = c && refitHulls(c)[Number(e.target instanceof Element ? e.target.closest<HTMLElement>("[data-hull]")?.dataset.hull : -1)]; if (c && h && buyReach(c, h.name)) draw(); }
    else { const id = MISSIONS.find((m) => m === act); if (id) self.mission(id); }
  });
  screen.addEventListener("input", (e) => {
    if (!c || !(e.target instanceof HTMLInputElement) || e.target.id !== "chase-wait") return;
    picked = Number(e.target.value);
    // Redraw the curves and the readout, not the slider under the pointer.
    screen.querySelector(".chase-race")!.outerHTML = race(c, picked);
    screen.querySelector("output")!.innerHTML = readout(c, picked);
  });
  // The screen's keys: Enter is its one big button, Esc the menu, the arrows move the wait.
  document.addEventListener("keydown", (e) => {
    const on = e.target instanceof Element ? e.target : null;
    if (screen.hidden || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || on?.closest(".rb-pal")) return;
    const press = (sel: string) => { const el = screen.querySelector<HTMLElement>(sel); if (el) { e.preventDefault(); el.click(); } };
    const slider = screen.querySelector<HTMLInputElement>("#chase-wait");
    if (e.key === "Escape" && !e.repeat) press('[data-chase="menu"]');
    else if (["0", "1", "2"].includes(e.key) && !e.repeat) press(`.chase-missions [data-chase="${e.key === "0" ? "skip" : MISSIONS[Number(e.key) - 1]}"]`);
    // A focused button already takes Enter itself.
    else if (e.key === "Enter" && !e.repeat && !(on instanceof HTMLButtonElement)) press(".primary");
    else if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && slider && on !== slider) {
      e.preventDefault();
      if (e.key === "ArrowLeft") slider.stepDown(5); else slider.stepUp(5);
      slider.dispatchEvent(new Event("input", { bubbles: true }));
    }
  });
  return self;
}
