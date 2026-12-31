// Three phone layouts for the battle, to choose from (#8588). A study: nothing in the game loads this file. On the dev
// server, in a battle at phone size, run in the console: (await import("/study/phone-hud.ts")).wear("sheet")
//   sheet  tap a ship and her own orders rise from the bottom
//   ring   tap a ship and her orders open round her
//   row    one row of drawers along the bottom
// Every button here stands for one of the game's own and presses it, so the orders, words and symbols are the game's.
import { Ellipsis, Gauge, type IconNode, MoveVertical, Rocket, Sparkles, Swords, Target, Timer, Triangle } from "lucide";
import { esc } from "@rustybuns/util";
import { icon, put } from "../src/view/hud.ts";

export const LAYOUTS = ["sheet", "ring", "row"] as const;
export type Layout = (typeof LAYOUTS)[number];

const CSS = `
#hud > :is(#top, #aim, #roster, #theirs, #deck, #reveal, #comms) { display: none !important; }
#ph { position: fixed; inset: 0; pointer-events: none; font-family: var(--face); --row: 8px; }
#ph button { pointer-events: auto; position: relative; display: grid; place-items: center; align-content: center; gap: 1px; min-width: 44px; height: 48px; padding: 0 2px; border-radius: 12px; border: 1px solid var(--edge); background: rgba(8, 18, 30, 0.82); touch-action: manipulation; }
#ph button span { font-size: 11px; line-height: 12px; font-weight: 600; white-space: nowrap; }
#ph button small { position: absolute; top: 1px; right: 4px; font: 10px var(--mono); color: var(--gold); }
#ph button.on { background: rgba(80, 150, 255, 0.42); border-color: rgba(170, 220, 255, 0.85); }
#ph button:disabled { opacity: 0.38; }
#ph .line { position: absolute; left: 8px; right: 8px; display: grid; grid-auto-flow: column; grid-auto-columns: minmax(44px, 1fr); gap: 2px; }
#ph .bars { display: grid; gap: 2px; width: 100%; }
#ph .bars i { display: block; height: 3px; border-radius: 2px; background: linear-gradient(90deg, var(--c) var(--p), rgba(255, 255, 255, 0.14) var(--p)); }
#ph .head { top: 8px; display: flex; justify-content: space-between; }
#ph .head .goal { grid-template-columns: auto 92px auto auto; gap: 7px; padding: 0 12px; color: var(--rim); }
#ph .head .goal b { font: 16px var(--mono); }
#ph .pop { top: 60px; }
#ph .pop p { margin: 0; padding: 8px 12px; border-radius: 12px; border: 1px solid var(--edge); background: rgba(8, 18, 30, 0.9); font-size: 15px; font-weight: 600; }
#ph .unit { padding: 0 3px; }
#ph .unit span { font-size: 10px; }
#ph .unit.dead { opacity: 0.3; }
#ph .fleet { bottom: var(--row); }
#ph .orders { display: grid; grid-auto-flow: row; grid-template-columns: repeat(8, minmax(44px, 1fr)); gap: 2px; bottom: calc(var(--row) + 54px); padding: 4px; left: 4px; right: 4px; border-radius: 16px; background: rgba(6, 14, 24, 0.7); border: 1px solid var(--edge); animation: rise 0.16s ease-out; }
#ph.ring .around button, #ph.ring .edge { position: absolute; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 50%; }
#ph.ring .around button { animation: open 0.14s ease-out; }
#ph.ring .around button span { font-size: 9.5px; line-height: 10px; }
#ph.ring .edge svg { color: var(--navy); }
#ph.row .fleet { bottom: auto; top: 60px; }
#ph.row .drawers { bottom: var(--row); }
#ph.row .orders { grid-auto-flow: column; grid-template-columns: none; grid-auto-columns: minmax(44px, 1fr); }
@keyframes rise { from { transform: translateY(24px); opacity: 0; } }
@keyframes open { from { transform: scale(0.4); opacity: 0; } }
body.ph.mapped #minimap { width: 104px; height: 66px; left: auto; right: 8px; top: 60px; bottom: auto; }
body.ph:has(#ph.row).mapped #minimap { top: 114px; }
body.ph.mapped #banner { top: 62px; left: 8px; right: 120px; bottom: auto; width: auto; max-width: none; transform: none; font-size: 14px; text-align: left; max-height: 66px; overflow: hidden; }
body.ph:has(#ph.row).mapped #banner { top: 116px; }
body.ph:has(#ph .pop) :is(#minimap, #banner) { visibility: hidden; }
body.ph #huddle { grid-template-columns: repeat(3, 1fr); width: auto; left: 8px; right: 8px; bottom: 64px; transform: none; padding: 4px; gap: 4px; }
body.ph #huddle :is(.why, .call span, kbd) { display: none; }
body.ph #huddle .call { display: grid; grid-template-columns: auto auto; place-content: center; align-items: center; gap: 6px; height: 48px; padding: 0; }
body.ph #huddle .call svg { width: 20px; height: 20px; }
body.ph:has(#ph :is(.orders, .around)) #huddle { display: none; }
`;

const ORDERS = "#plays button, #hand button, #orders button, #focus .power, #roster .ya";
const VIEW = "#view-btns button";
/** Which of the game's buttons this is: the same name for the same order, however often the game draws it again. */
const nameOf = (b: HTMLElement) => b.id || (["play", "card", "push", "form", "layer", "line", "ship", "act", "buy", "yard"] as const).flatMap((k) => (b.dataset[k] ? [`${k}:${b.dataset[k]}`] : []))[0] || "sound";
const real = (sel: string) => [...document.querySelectorAll<HTMLButtonElement>(sel)].filter((b) => !b.hidden);

/** The game's button in this layout's shape. */
const copy = (b: HTMLButtonElement, style = "") => {
  const word = b.querySelector(".word")?.textContent ?? "", cost = b.querySelector("small")?.textContent ?? "";
  const face = nameOf(b) === "speed" ? `<b class="num">${esc(b.firstChild?.textContent ?? "")}</b>` : [...b.querySelectorAll("svg")].at(-1)?.outerHTML ?? "";
  return `<button type="button" data-order="${esc(nameOf(b))}" aria-label="${esc(b.dataset.tip ?? word)}" class="${b.matches(".on, .live") ? "on" : ""}"${b.disabled ? " disabled" : ""}${style ? ` style="${style}"` : ""}>${face}<span>${esc(nameOf(b).startsWith("yard") ? "Build" : word)}</span>${cost && cost !== "0" ? `<small>${esc(cost)}</small>` : ""}</button>`;
};

/** The orders that make sense for a ship, by the game's own buttons, in the order they are read. */
const FOR: Record<string, string[]> = {
  wing: ["play", "card", "act:launch", "pen", "layer", "push", "form", "line"],
  flagship: ["ship:broadside", "ship:rake", "ship:board", "act:tender", "yard", "foresight", "trance", "voice", "buy"],
  frigate: ["ship:lane"],
  sensor: ["act:ping", "buy"],
  other: ["push"],
};
const DRAWERS: { word: string; glyph: IconNode; has: string[] }[] = [
  { word: "Plays", glyph: Swords, has: ["play", "card", "act:launch", "pen"] },
  { word: "Effort", glyph: Gauge, has: ["push"] },
  { word: "Shape", glyph: Triangle, has: ["form"] },
  { word: "Move", glyph: MoveVertical, has: ["layer", "line"] },
  { word: "Ship", glyph: Rocket, has: ["ship", "act:tender", "act:ping", "yard", "buy"] },
  { word: "Focus", glyph: Sparkles, has: ["foresight", "trance", "voice"] },
];
const these = (has: string[]) => { const all = real(ORDERS); return has.flatMap((h) => all.filter((b) => nameOf(b) === h || nameOf(b).startsWith(`${h}:`))); };

type Battle = NonNullable<ReturnType<Window["fleetCommander"]["state"]>["battle"]>;
/** Our own, in the roster's order: what each is, and whether it is still in the hangar (so there is nothing to tap). */
const units = (b: Battle) => [...document.querySelectorAll<HTMLElement>("#roster [data-pick]")].map((card) => {
  const id = Number(card.dataset.pick), s = b.ships.find((x) => x.id === id), g = b.wings.find((x) => x.id === id);
  const flag = !!s && s.id === b.ships.find((x) => x.side === "navy")?.id;
  const bars = g ? [["#7dffb0", g.craft / g.of]] : [...card.querySelectorAll<HTMLElement>(".meter i")].map((i, n) => [n ? "#7dffb0" : "#5fb4ff", parseFloat(i.style.width) / 100]);
  return { id, name: g?.name ?? s?.name ?? "", dead: card.classList.contains("dead"), docked: g?.state === "launching", x: (s ?? g)?.x ?? 0, z: (s ?? g)?.z ?? 0, glyph: card.querySelector(".ri svg")?.outerHTML ?? "", kind: g ? "wing" : flag ? "flagship" : s && s.kind in FOR ? s.kind : "other",
    bars: `<span class="bars">${bars.map(([c, p]) => `<i style="--c:${c};--p:${Math.round(Number(p) * 100)}%"></i>`).join("")}</span>` };
});

const STAGE = "#stage";
let layout: Layout = "sheet", picked = 0, drawer = -1, pop: "" | "goal" | "view" = "";

function head(b: Battle) {
  const foe = b.ships.find((s) => s.side === "rim" && s.kind === "carrier") ?? b.ships.find((s) => s.side === "rim");
  const bars = [...document.querySelectorAll<HTMLElement>("#theirs .card.foe")].find((c) => c.dataset.tip === foe?.name);
  const left = /\d+:\d\d/.exec(document.querySelector("#jump")?.textContent ?? "")?.[0] ?? /\d+:\d\d/.exec(document.querySelector("#clock")?.textContent ?? "")?.[0] ?? "";
  const at = [...bars?.querySelectorAll<HTMLElement>(".meter i") ?? []].slice(0, 2).map((i, n) => `<i style="--c:${n ? "#ffb36b" : "#5fb4ff"};--p:${i.style.width}"></i>`).join("");
  return `<div class="line head"><button type="button" class="goal" data-do="goal" aria-label="The goal">${icon(Target, 18)}<span class="bars">${at}</span>${icon(Timer, 16)}<b>${left}</b></button><button type="button" data-do="view" aria-label="View, sound, speed, leave">${icon(Ellipsis, 20)}</button></div>`
    + (pop === "goal" ? `<div class="line pop"><p>${esc(document.querySelector("#goal-line")?.textContent ?? "")}</p></div>` : pop === "view" ? `<div class="line pop">${real(VIEW).map((x) => copy(x)).join("")}</div>` : "");
}

/** Buttons round a ship: up to ten in one ring. More, and it is eight close in with the rest in the gaps outside them. */
function around(buttons: HTMLButtonElement[], x: number, y: number) {
  const inner = buttons.length > 10 ? 8 : buttons.length, near = inner < 9 ? 64 : 84, far = inner < buttons.length ? 136 : near + 24;
  const cx = Math.max(far, Math.min(innerWidth - far, x)), cy = Math.max(60 + far, Math.min(innerHeight - far, y));
  return `<div class="around">${buttons.map((b, i) => {
    const out = i >= inner, n = out ? buttons.length - inner : inner, a = -Math.PI / 2 + ((out ? i - inner + 0.5 : i) / Math.max(n, out ? 8 : 6)) * Math.PI * 2, r = out ? 112 : near;
    return copy(b, `left:${Math.round(cx + Math.cos(a) * r)}px;top:${Math.round(cy + Math.sin(a) * r)}px`);
  }).join("")}</div>`;
}

/** Our ships you can't touch, on the ring layout: past the edge of the screen, or wings still in the hangar. */
function edges(list: ReturnType<typeof units>) {
  const taken: { x: number; y: number }[] = [];
  return list.filter((u) => !u.dead).map((u) => {
    const p = window.fleetCommander.screen(u.x, u.z), inside = p.x > 0 && p.x < innerWidth && p.y > 60 && p.y < innerHeight;
    if (inside && !u.docked) return "";
    const at = { x: Math.max(28, Math.min(innerWidth - 28, p.x + (u.docked ? -44 : 0))), y: Math.max(154, Math.min(innerHeight - 145, p.y + (u.docked ? 44 : 0))) };
    // Two in one place: the next one slides along until there is room for a finger.
    while (taken.some((t) => Math.hypot(t.x - at.x, t.y - at.y) < 48)) { if (at.x < innerWidth - 76) at.x += 48; else at.y += at.y < innerHeight - 193 ? 48 : -200; }
    taken.push(at);
    return `<button type="button" class="edge" data-unit="${u.id}" aria-label="${esc(u.name)}" style="left:${Math.round(at.x)}px;top:${Math.round(at.y)}px">${u.glyph}${u.bars}</button>`;
  }).join("");
}

function draw() {
  const el = document.getElementById("ph"), b = window.fleetCommander.state().battle;
  if (!el || !b) return;
  const list = units(b), u = list.find((x) => x.id === picked && !x.dead);
  const chips = `<div class="line fleet">${list.map((x) => `<button type="button" class="unit${b.selected.includes(x.id) ? " on" : ""}${x.dead ? " dead" : ""}" data-unit="${x.id}" aria-label="${esc(x.name)}">${x.glyph}<span>${esc(x.name)}</span>${x.bars}</button>`).join("")}</div>`;
  const orders = (all: HTMLButtonElement[]) => `<div class="line orders">${all.map((x) => copy(x)).join("")}</div>`;
  let html = head(b);
  if (layout === "sheet") html += (u ? orders(these(FOR[u.kind] ?? [])) : "") + chips;
  if (layout === "ring") { const p = u && window.fleetCommander.screen(u.x, u.z); html += u && p ? around(these(FOR[u.kind] ?? []), p.x, p.y) : edges(list); }
  if (layout === "row") html += (pop ? "" : chips) + (DRAWERS[drawer] ? orders(these(DRAWERS[drawer].has)) : "") + `<div class="line drawers">${DRAWERS.map((d, i) => `<button type="button" data-drawer="${i}" class="${i === drawer ? "on" : ""}" aria-label="${d.word}">${icon(d.glyph, 20)}<span>${d.word}</span></button>`).join("")}</div>`;
  put(el, html);
}

/** Pick one of ours: the game picks it too, and the ring brings it into view if it was past the edge. */
function pick(id: number, bring = false) {
  picked = id;
  window.fleetCommander.select(id);
  const u = window.fleetCommander.state().battle, s = u?.ships.find((x) => x.id === id) ?? u?.wings.find((x) => x.id === id);
  if (bring && s) { const p = window.fleetCommander.screen(s.x, s.z); if (p.x < 40 || p.x > innerWidth - 40 || p.y < 100 || p.y > innerHeight - 40) window.fleetCommander.camera(s.x, s.z); }
}

function press(e: MouseEvent) {
  const b = e.target instanceof Element ? e.target.closest<HTMLElement>("#ph button") : null;
  if (!b) return;
  const { order, unit, do: what } = b.dataset;
  if (b.dataset.drawer) drawer = drawer === Number(b.dataset.drawer) ? -1 : Number(b.dataset.drawer);
  if (unit) { if (layout === "sheet" && picked === Number(unit)) picked = 0; else pick(Number(unit), layout === "ring"); }
  if (what === "goal" || what === "view") pop = pop === what ? "" : what;
  else pop = "";
  if (order) {
    real(`${ORDERS}, ${VIEW}`).find((x) => nameOf(x) === order)?.click();
    if (layout === "ring") picked = 0;
    drawer = -1;
  }
  // The roster draws a yard's build buttons a moment after its ship is picked.
  draw(); setTimeout(draw, 160);
}

/** A tap on the battle: on one of ours it opens her orders, anywhere else it closes them. The game does its own part. */
function tapped(e: PointerEvent) {
  if (!(e.target instanceof Element) || !e.target.matches(STAGE)) return;
  setTimeout(() => {
    const b = window.fleetCommander.state().battle, one = b?.selected.length === 1 ? b.selected[0] : 0, s = b?.ships.find((x) => x.id === one) ?? b?.wings.find((x) => x.id === one);
    const p = s && window.fleetCommander.screen(s.x, s.z);
    picked = s && p && Math.hypot(p.x - e.clientX, p.y - e.clientY) < 40 ? s.id : 0; drawer = -1; pop = "";
    draw(); setTimeout(draw, 160);
  }, 30);
}

/** Put a layout on over the running battle (phone sizes only: a wide screen keeps the game's own). */
export function wear(next: Layout) {
  if (innerWidth > 820) return `${innerWidth} px wide: the desktop keeps its own layout`;
  layout = next; picked = 0; drawer = -1; pop = "";
  document.body.classList.add("ph");
  let el = document.getElementById("ph");
  if (!el) {
    document.head.insertAdjacentHTML("beforeend", `<style>${CSS}</style>`);
    el = document.createElement("div"); el.id = "ph"; document.getElementById("hud")?.append(el);
    document.addEventListener("click", press);
    document.addEventListener("pointerup", tapped);
    window.setInterval(draw, 250);
  }
  el.className = next;
  draw();
  return next;
}
