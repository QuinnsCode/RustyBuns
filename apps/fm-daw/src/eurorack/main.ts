// The Eurorack builder (/eurorack.html, WALL.md "Planning a rack"): plan a rack at true size and hear it. Pick a case
// and a supply, put the sound wall's modules on its rows (snapped to the HP grid), cable them, turn their knobs, and
// the side says what it costs the case: HP on each row, each rail's draw against the supply with a fifth spare, the
// bus's headers and the depth. Hear plays the plan on the sound wall's own engine (src/wall/wall.ts, its worklet), so
// a patch here sounds as it does in the gear room. The demo wall hangs ready-patched cases to try, as a shop's wall
// does, and three lessons (lessons.ts) teach planning, patching and power. window.qrack drives it (scripts/probe.ts).
import "../brand.css";
import "./eurorack.css";
import { addCommands } from "@rustybuns/util/commands";
import { check as guard, str } from "@rustybuns/util/guard";
import { PANELS } from "../../circuits/wall-panels.ts";
import { h } from "../amp/dom.ts";
import { icon } from "../amp/icons.ts";
import { WallLine } from "../room/wall-page.ts";
import { mountShell } from "../shell.ts";
import { mountLessonCard } from "../studio/lesson-card.ts";
import { PageLesson, oneAtATime } from "../studio/page-lesson.ts";
import {
  CASES, CHIP_DRAW, HEADER_10, HEADER_16, HEADROOM, HP, MODULES, PANEL_H, PSUS, RAIL_NAME, ROW_PITCH, Rack, SCREW_SPAN, U,
  addCable, addModule, caseDef, check, emptyRack, fits, jackDir, moduleDef, panelWidth, planCsv, psuDef, removeModule, toSpec, unplug,
} from "../wall/eurorack.ts";
import { DEMOS, demo } from "../wall/eurorack-demos.ts";
import { CABLE_COLORS, CHEEK, FRAME, jackAt, partAt, rackBox, rackCanvas } from "./face.ts";
import { mountKeyMode } from "../key-mode.ts";
import { QWERTY } from "../ui/input.ts";
import { RACK_KEY } from "../visits.ts";
import { RACK_LESSONS, type RackAt, lessonStart } from "./lessons.ts";

const shell = mountShell({ name: "Eurorack builder", search: "Add a module, try a demo…" });
const SVG = "http://www.w3.org/2000/svg";

// ---- the plan: from the link, else this browser, else the first demo ----
function fromText(text: string | null): Rack | null {
  if (!text) return null;
  try { return guard(Rack, JSON.parse(text)); } catch { return null; }
}
const fromHash = () => { const m = /[#&]rack=([^&]+)/.exec(location.hash); if (!m) return null; try { return fromText(decodeURIComponent(atob(m[1]))); } catch { return null; } };
let rack: Rack = fromHash() ?? fromText(localStorage.getItem(RACK_KEY)) ?? structuredClone(DEMOS[0].rack);
let held: [string, string] | null = null;
let selected: string | null = null;
let hearing = false;
let line: WallLine | null = null, ctx: AudioContext | null = null;
let said = "";

function setRack(r: Rack, why?: string) {
  rack = r;
  if (selected && !r.modules.some((m) => m.id === selected)) selected = null;
  if (held && !r.modules.some((m) => m.id === held?.[0])) held = null;
  localStorage.setItem(RACK_KEY, JSON.stringify(r));
  line?.set(toSpec(r));
  if (why !== undefined) say(why);
  render();
}
const say = (text: string) => { said = text; msg.textContent = text; };

// ---- layout ----
const app = h("main", "rk");
const left = h("aside", "rk-left"), mid = h("section", "rk-mid"), side = h("aside", "rk-side");
const msg = h("p", "rk-msg"); msg.id = "rk-msg"; msg.setAttribute("aria-live", "polite");
const svg = document.createElementNS(SVG, "svg");
svg.classList.add("rk-svg"); svg.setAttribute("role", "img");
const tools = h("div", "rk-tools");
const btn = (id: string, ic: string, text: string, run: () => void, cls = "rk-btn") => { const b = h("button", cls, icon(ic), text); b.id = id; b.type = "button"; b.addEventListener("click", run); return b; };
const hearBtn = btn("rk-hear", "play", "Hear", () => void hear(!hearing), "rk-btn main");
tools.append(
  hearBtn,
  btn("rk-clear", "rotate-ccw", "Empty case", () => setRack({ ...emptyRack(rack.case), psu: rack.psu }, "The case is empty")),
  btn("rk-share", "upload", "Copy link", () => void share()),
  btn("rk-csv", "download", "Plan as CSV", () => download()),
);
mid.append(tools, h("div", "rk-scroll", svg), msg);
const caseSel = h("select", "rk-select"); caseSel.id = "rk-case";
for (const c of CASES) caseSel.append(new Option(c.name, c.id));
caseSel.addEventListener("change", () => setRack({ ...rack, case: caseSel.value, psu: caseDef(caseSel.value).psu }, `${caseDef(caseSel.value).name}, with its usual supply`));
const psuSel = h("select", "rk-select"); psuSel.id = "rk-psu";
for (const p of PSUS) psuSel.append(new Option(p.name, p.id));
psuSel.addEventListener("change", () => setRack({ ...rack, psu: psuSel.value }));
const meters = h("div", "rk-meters"), facts = h("dl", "rk-facts"), problems = h("ul", "rk-problems"), picked = h("div", "rk-picked");
side.append(
  h("label", "rk-field", h("span", "", "Case"), caseSel), h("label", "rk-field", h("span", "", "Supply"), psuSel),
  h("h2", "rk-h", "Power, planned on each chip's most"), meters, facts, problems, picked, notes(),
);
const catalog = h("div", "rk-catalog"), wall = h("div", "rk-demos");
left.append(h("h2", "rk-h", "Modules"), catalog, h("h2", "rk-h", "The demo wall"), wall);
app.append(left, mid, side);
document.body.append(app);

for (const m of MODULES) {
  const b = h("button", "rk-mod", h("b", "", m.name), h("span", "", `${m.what} · ${m.hp} HP${m.chips.length ? ` · ${m.max.p12} mA` : ""}`));
  b.type = "button"; b.dataset.add = m.kind; b.title = `Put ${m.name} in the nearest gap`;
  b.addEventListener("click", () => add(m.kind));
  catalog.append(b);
}
for (const d of DEMOS) {
  const card = h("button", "rk-demo"); card.type = "button"; card.dataset.demo = d.id;
  const pic = rackCanvas(d.rack, 1.2); pic.className = "rk-demo-pic";
  card.append(pic, h("b", "", d.name), h("span", "", `${caseDef(d.rack.case).name}. ${d.what}`));
  card.addEventListener("click", () => tryDemo(d.id));
  wall.append(card);
}

function add(kind: string, row?: number, at?: number): string | null {
  const got = addModule(rack, kind, row ?? (selected ? rack.modules.find((m) => m.id === selected)?.row : undefined), at);
  if (typeof got === "string") { say(got); return got; }
  selected = got.id;
  setRack(got.rack, `${moduleDef(kind)?.name} is in`);
  return null;
}
function tryDemo(id: string) {
  const d = demo(id);
  if (!d) return say(`No demo called ${id}`);
  setRack(structuredClone(d.rack), `${d.name}: ${d.what}`);
  void hear(true);
}

// ---- the rack, drawn in millimetres ----
const el = <K extends keyof SVGElementTagNameMap>(tag: K, attrs: Record<string, string | number>, ...kids: (SVGElement | string)[]) => {
  const e = document.createElementNS(SVG, tag);
  for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, String(v));
  for (const k of kids) e.append(k);
  return e;
};
let drag: { id: string; dx: number; dy: number; moved: boolean; x: number; y: number } | null = null;
let turn: { id: string; knob: string; y: number; v: number } | null = null;

function render() {
  const b = rackBox(rack), k = check(rack);
  caseSel.value = rack.case; psuSel.value = rack.psu;
  svg.setAttribute("viewBox", `0 0 ${b.w} ${b.h}`);
  svg.style.aspectRatio = `${b.w} / ${b.h}`;
  svg.setAttribute("aria-label", `${b.c.name}: ${rack.modules.length} modules, ${rack.cables.length} cables`);
  const kids: SVGElement[] = [el("rect", { x: 0, y: 0, width: b.w, height: b.h, rx: 3, class: "rk-case" }), el("rect", { x: CHEEK, y: FRAME, width: b.w - 2 * CHEEK, height: b.h - 2 * FRAME, class: "rk-well" })];
  for (let row = 0; row < b.c.rows; row++) {
    const top = b.rowTop(row);
    for (const y of [top - 1, top + PANEL_H - 9]) kids.push(el("rect", { x: CHEEK, y, width: b.w - 2 * CHEEK, height: 10, class: "rk-rail" }));
    for (let hp = 0; hp <= b.c.hp; hp++) kids.push(el("rect", { x: CHEEK + hp * HP - 0.15, y: top + 1, width: 0.3, height: hp % 4 ? 1.5 : 3, class: "rk-tick" }));
    kids.push(el("text", { x: CHEEK / 2, y: top + PANEL_H / 2, class: "rk-rowno" }, String(row + 1)));
  }
  for (const m of rack.modules) {
    const d = moduleDef(m.kind);
    if (!d) continue;
    const p = PANELS.find((q) => q.id === m.kind), w = panelWidth(d.hp);
    const moving = drag?.id === m.id && drag.moved;
    const x0 = moving && drag ? drag.x : b.left(m.at), y0 = moving && drag ? drag.y : b.rowTop(m.row);
    const ok = !moving || !drag || landing(drag) !== null;
    const g = el("g", { class: `rk-module${p ? "" : " blank"}${selected === m.id ? " sel" : ""}${moving ? " moving" : ""}${ok ? "" : " bad"}`, transform: `translate(${x0} ${y0})`, "data-module": m.id });
    g.append(el("rect", { x: 0, y: 0, width: w, height: PANEL_H, class: "rk-panel" }));
    for (const sx of [7.5, ...(d.hp >= 10 ? [7.5 + (d.hp - 3) * HP] : [])]) for (const sy of [3, PANEL_H - 3]) if (sx < w) g.append(el("circle", { cx: sx, cy: sy, r: 1.4, class: "rk-screw" }));
    if (p) {
      g.append(el("text", { x: w / 2, y: 9, class: "rk-name" }, p.name));
      const cx = (x: number) => w / 2 + x, cy = (y: number) => PANEL_H / 2 - y;
      for (const kn of p.knobs) {
        const v = m.knobs[kn.name] ?? kn.dflt, a = -135 + 270 * v;
        g.append(el("g", { class: "rk-knob", "data-knob": `${m.id}:${kn.name}`, transform: `translate(${cx(kn.x)} ${cy(kn.y)})` },
          el("title", {}, `${kn.label}: ${Math.round(v * 100)}%. Drag up or down, or scroll`),
          el("circle", { r: 5, class: "rk-cap" }), el("line", { x1: 0, y1: 0, x2: 0, y2: -4.2, transform: `rotate(${a})`, class: "rk-pointer" }),
          el("text", { y: 7.4, class: "rk-label" }, kn.label)));
      }
      for (const j of p.jacks) {
        const key = `${m.id}:${j.name}`, plugged = rack.cables.some((c) => (c.to[0] === m.id && c.to[1] === j.name) || (c.from[0] === m.id && c.from[1] === j.name));
        const jg = el("g", { class: `rk-jack ${j.dir}${held && held[0] === m.id && held[1] === j.name ? " held" : ""}${plugged ? " plugged" : ""}`, "data-jack": key, transform: `translate(${cx(j.x)} ${cy(j.y)})` },
          el("title", {}, `${j.label} (${j.dir === "out" ? "output" : "input"})${plugged ? ": click to pull its cable" : ": click, then click a jack to cable it"}`));
        if (j.dir === "out") jg.append(el("rect", { x: -5, y: -8.6, width: 10, height: 13.4, rx: 1, class: "rk-outbox" }));
        jg.append(el("circle", { r: 3.6, class: "rk-nut" }), el("circle", { r: 1.9, class: "rk-hole" }), el("text", { y: -6, class: "rk-label" }, j.label));
        g.append(jg);
      }
    }
    kids.push(g);
  }
  rack.cables.forEach((c, i) => {
    const a = jackAt(rack, c.from[0], c.from[1]), z = jackAt(rack, c.to[0], c.to[1]);
    if (!a || !z) return;
    const sag = Math.max(a[1], z[1]) + 12 + Math.abs(a[0] - z[0]) * 0.15, color = CABLE_COLORS[i % CABLE_COLORS.length];
    kids.push(el("path", { d: `M${a[0]} ${a[1]} Q${(a[0] + z[0]) / 2} ${sag} ${z[0]} ${z[1]}`, class: "rk-cable", stroke: color }));
    for (const [x, y] of [a, z]) kids.push(el("circle", { cx: x, cy: y, r: 2.4, class: "rk-plug", fill: color }));
  });
  svg.replaceChildren(...kids);

  // the side: each rail against its supply, the rows, the bus, the depth, what's wrong
  meters.replaceChildren(...k.power.map((p) => {
    const share = p.cap ? Math.min(1, p.max / p.cap) : p.max ? 1 : 0, over = p.max > p.cap, warn = !over && p.share > HEADROOM;
    const fill = h("i"), line80 = h("u"), bar = h("div", "rk-bar", fill, line80);
    fill.style.width = `${(share * 100).toFixed(1)}%`;
    line80.style.left = `${HEADROOM * 100}%`;
    const row = h("div", `rk-meter${over ? " over" : warn ? " warn" : ""}`, h("b", "", RAIL_NAME[p.rail]), bar, h("span", "", p.cap ? `${p.max} of ${p.cap} mA (typ. ${p.typ})` : p.max ? `${p.max} mA, and no ${RAIL_NAME[p.rail]} on this supply` : "not used"));
    row.dataset.rail = p.rail;
    return row;
  }));
  facts.replaceChildren(
    ...k.rows.flatMap((r, i) => [h("dt", "", `Row ${i + 1}`), h("dd", "", `${r.used} of ${b.c.hp} HP used`)]),
    h("dt", "", "Bus"), h("dd", "", `${k.headers.used} of ${k.headers.cap} headers`),
    h("dt", "", "Depth"), h("dd", "", `deepest ${k.depth.deepest} mm, case ${k.depth.cap} mm`),
  );
  problems.replaceChildren(...k.problems.map((p) => h("li", "bad", icon("circle-alert", 16), p)), ...k.tips.map((p) => h("li", "tip", icon("circle-help", 16), p)));
  if (!k.problems.length) problems.prepend(h("li", "good", icon("circle-check", 16), k.playing ? "It fits, its supply holds it, and Q Out has a cable in" : "It fits and its supply holds it. Cable something into Q Out to hear it"));
  drawPicked();
  hearBtn.replaceChildren(icon(hearing ? "square" : "play"), hearing ? "Stop" : "Hear");
  hearBtn.classList.toggle("on", hearing);
  for (const b2 of catalog.querySelectorAll<HTMLButtonElement>(".rk-mod")) { const d = moduleDef(b2.dataset.add ?? ""); b2.classList.toggle("nofit", !!d && !addFits(d.hp)); }
  lessonCard.frame();
}
const addFits = (hp: number) => { for (let row = 0; row < caseDef(rack.case).rows; row++) for (let at = 0; at + hp <= caseDef(rack.case).hp; at++) if (fits(rack, row, at, hp)) return true; return false; };

function drawPicked() {
  const m = rack.modules.find((x) => x.id === selected), d = m && moduleDef(m.kind);
  if (!m || !d) { picked.replaceChildren(h("p", "rk-hint", "Click a module to read what it needs. Drag it to move it, Delete takes it out.")); return; }
  const out = h("button", "rk-btn", icon("trash-2"), "Take out"); out.type = "button"; out.id = "rk-remove";
  out.addEventListener("click", () => setRack(removeModule(rack, m.id), `${d.name} is out`));
  const chips = h("ul", "rk-chips", ...d.chips.map((c) => { const li = h("li", "", c); li.title = CHIP_DRAW[c]?.src ?? ""; return li; }));
  picked.replaceChildren(
    h("h3", "", d.name), h("p", "", `${d.what}: ${d.hp} HP, ${panelWidth(d.hp).toFixed(1)} mm wide, ${d.depth} mm deep`),
    h("p", "", d.chips.length ? `Most: ${d.max.p12} mA on +12 V, ${d.max.n12} mA on −12 V, none on +5 V (typical ${d.typ.p12} and ${d.typ.n12})` : "No power: a blank panel"),
    ...(d.chips.length ? [h("p", "rk-small", "Its chips (hover one for where its number comes from):"), chips] : []),
    ...(d.plays ? [Object.assign(h("a", "rk-link", icon("circuit-board"), "Its board, Gerbers and parts list: the gear room's build sheet (B)"), { href: "/studio.html" })] : []),
    out,
  );
}

function notes(): HTMLElement {
  const box = h("div", "rk-notes");
  const m = h("details", "", h("summary", "", "The measurements"),
    h("p", "", `1 U is ${U} mm and a row is 3 U, ${ROW_PITCH.toFixed(2)} mm; a panel is ${PANEL_H} mm tall, its rail screws ${SCREW_SPAN} mm apart and 7.5 mm in from its left edge; 1 HP is ${HP} mm and a panel is about 0.3 mm under its HP's width. From Doepfer's A-100 construction details.`),
    h("p", "", `The 10-pin power header, pin 1 on the ribbon's red stripe: ${HEADER_10.join(", ")}. The 16-pin adds ${HEADER_16.slice(10).join(", ")}. Every module here takes the 10-pin and makes its own 5 V or 9 V.`),
    h("p", "", "Power is each chip's datasheet supply current at ±12 V, typical and most, plus 1 mA a rail for dividers and bias; a rack is planned on the most, with a fifth of the supply spare. Depth is worked out from the parts' drawings. None of it is measured on a built module yet."));
  const l = h("details", "", h("summary", "", "Open source and licences"),
    h("p", "", "The twelve modules are our own boards (WALL.md), drawn from datasheet application circuits, textbook topologies and the expired US patent 3,475,623, never copied from a kit. The jack and pot footprints use only pad positions from KiCad's library."),
    h("p", "", "Open-hardware Eurorack designs we read but did not copy, with their licences as their repos list them: Erica Synths' DIY kits (CC-BY-SA 3.0), jhbruhn/eurorack (hardware CC-BY-SA 3.0, code MIT), CATs-Eurosynth (public domain), apfelaudio/eurorack-pmod (CERN-OHL-S). Copy a share-alike board and the copy must be shared alike too; MIT code needs only its notice kept."),
    h("p", "", "Mutable Instruments' modules are open too: their firmware is MIT, so its DSP could be ported with the notice kept, and their hardware is CC-BY-SA 3.0. Their makers ask that a derived module not carry the original's name. None of it is in this rack yet."));
  box.append(m, l);
  return box;
}

// ---- pointer: drag a module, turn a knob, click a jack ----
const toMm = (e: PointerEvent | WheelEvent): [number, number] => { const m = svg.getScreenCTM(); if (!m) return [0, 0]; const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(m.inverse()); return [p.x, p.y]; };
/** Where a dragged module would land: its row and left HP, or null when it doesn't fit there. */
function landing(d: NonNullable<typeof drag>): { row: number; at: number } | null {
  const m = rack.modules.find((x) => x.id === d.id), md = m && moduleDef(m.kind);
  if (!m || !md) return null;
  const row = Math.floor((d.y + PANEL_H / 2 - FRAME) / ROW_PITCH), at = Math.round((d.x - CHEEK) / HP);
  return fits(rack, row, at, md.hp, m.id) ? { row, at } : null;
}
svg.addEventListener("pointerdown", (e) => {
  const t = e.target instanceof Element ? e.target : null;
  const knob = t?.closest<SVGGElement>("[data-knob]"), jack = t?.closest<SVGGElement>("[data-jack]"), mod = t?.closest<SVGGElement>("[data-module]");
  if (knob) {
    const [id, name] = (knob.dataset.knob ?? "").split(":");
    const m = rack.modules.find((x) => x.id === id);
    turn = { id, knob: name, y: e.clientY, v: m?.knobs[name] ?? 0.5 };
    svg.setPointerCapture(e.pointerId); e.preventDefault(); return;
  }
  if (jack) { const [id, name] = (jack.dataset.jack ?? "").split(":"); clickJack(id, name); e.preventDefault(); return; }
  if (mod) {
    const id = mod.dataset.module ?? "", m = rack.modules.find((x) => x.id === id);
    if (!m) return;
    const b = rackBox(rack), [x, y] = toMm(e);
    drag = { id, dx: x - b.left(m.at), dy: y - b.rowTop(m.row), moved: false, x: b.left(m.at), y: b.rowTop(m.row) };
    selected = id;
    svg.setPointerCapture(e.pointerId); render(); e.preventDefault(); return;
  }
  if (held) { held = null; say("Let go of the cable"); render(); }
});
svg.addEventListener("pointermove", (e) => {
  if (turn) { setKnob(turn.id, turn.knob, turn.v + (turn.y - e.clientY) / 160, false); return; }
  if (!drag) return;
  const [x, y] = toMm(e), nx = x - drag.dx, ny = y - drag.dy;
  if (!drag.moved && Math.hypot(nx - drag.x, ny - drag.y) < 2) return;
  drag.moved = true; drag.x = nx; drag.y = ny;
  render();
});
const endPointer = () => {
  if (turn) { turn = null; setRack(rack); return; }
  if (!drag) return;
  const d = drag, to = d.moved ? landing(d) : null;
  drag = null;
  if (d.moved && to) setRack({ ...rack, modules: rack.modules.map((m) => (m.id === d.id ? { ...m, row: to.row, at: to.at } : m)) }, `Moved to row ${to.row + 1}, HP ${to.at + 1}`);
  else { if (d.moved) say("It doesn't fit there: it went back"); render(); }
};
svg.addEventListener("pointerup", endPointer);
svg.addEventListener("pointercancel", endPointer);
svg.addEventListener("wheel", (e) => {
  const knob = e.target instanceof Element ? e.target.closest<SVGGElement>("[data-knob]") : null;
  if (!knob) return;
  e.preventDefault();
  const [id, name] = (knob.dataset.knob ?? "").split(":"), m = rack.modules.find((x) => x.id === id);
  setKnob(id, name, (m?.knobs[name] ?? 0.5) - Math.sign(e.deltaY) * 0.02);
}, { passive: false });

function setKnob(id: string, name: string, v: number, keep = true): string | null {
  const m = rack.modules.find((x) => x.id === id);
  if (!m || !PANELS.find((p) => p.id === m.kind)?.knobs.some((k) => k.name === name)) return `No knob ${name} on ${id}`;
  const val = Math.max(0, Math.min(1, v));
  const r = { ...rack, modules: rack.modules.map((x) => (x.id === id ? { ...x, knobs: { ...x.knobs, [name]: val } } : x)) };
  if (keep) setRack(r); else { rack = r; line?.set(toSpec(r)); render(); }
  return null;
}

function clickJack(id: string, name: string): string | null {
  const dir = jackDir(rack, id, name);
  if (!dir) return `No jack ${name} on ${id}`;
  if (!held) {
    if (dir === "in" && rack.cables.some((c) => c.to[0] === id && c.to[1] === name)) { setRack(unplug(rack, id, name), "Pulled the cable out"); return null; }
    held = [id, name]; say(`Holding a cable from ${label(id, name)}: click a jack to plug it in, or the case to let go`); render(); return null;
  }
  const from = held;
  held = null;
  if (from[0] === id && from[1] === name) { say("Let go of the cable"); render(); return null; }
  const r = addCable(rack, from, [id, name]);
  if (typeof r === "string") { say(r); render(); return r; }
  setRack(r, `Cabled ${label(from[0], from[1])} to ${label(id, name)}`);
  return null;
}
const label = (id: string, jack: string) => { const m = rack.modules.find((x) => x.id === id), p = m && PANELS.find((q) => q.id === m.kind); return `${p?.name ?? id} ${p?.jacks.find((j) => j.name === jack)?.label ?? jack}`; };

// ---- keys: Delete takes the picked module out, Escape lets go, the letter row plays Q Keys while you hear ----
const down = new Set<number>();
/** The note A plays: C3, until Z or X moves it an octave. */
let keysC = 48;
/** A note on Q Keys, down or up. Nothing can play until you hear the rack, and it says so. */
function key(midi: number, on: boolean) {
  if (on === down.has(midi)) return;
  if (on) down.add(midi); else down.delete(midi);
  if (line) line.note(midi, on ? 0.8 : 0); else if (on) say("Press Hear to play the keys");
  letters.render(down);
}
const letters = mountKeyMode({
  into: shell.slot("faces"), keep: true, changed: () => { for (const m of [...down]) key(m, false); },
  strip: { dock: true, base: () => keysC, note: key },
});
window.addEventListener("keydown", (e) => {
  if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement || e.metaKey || e.ctrlKey) return;
  if ((e.key === "Delete" || e.key === "Backspace") && selected) { const n = moduleDef(rack.modules.find((m) => m.id === selected)?.kind ?? "")?.name; setRack(removeModule(rack, selected), `${n} is out`); e.preventDefault(); return; }
  if (e.key === "Escape") { held = null; selected = null; render(); return; }
  if (letters.mode() === "notes" && (e.code === "KeyZ" || e.code === "KeyX")) {
    for (const m of [...down]) key(m, false);
    keysC = Math.max(12, Math.min(96, keysC + (e.code === "KeyX" ? 12 : -12)));
    return letters.render(down);
  }
  const semi = QWERTY[e.code];
  if (!e.repeat && semi !== undefined && letters.mode() === "notes") key(keysC + semi, true);
});
window.addEventListener("keyup", (e) => { const semi = QWERTY[e.code]; if (semi !== undefined) key(keysC + semi, false); });

// ---- hear it, share it, take it away ----
async function hear(on: boolean) {
  if (on === hearing) return;
  hearing = on;
  render();
  if (!on) { const c = ctx; ctx = null; line = null; await c?.close(); return; }
  const c = new AudioContext();
  ctx = c;
  try {
    const l = await WallLine.start(c, c.destination);
    if (ctx !== c) return;
    l.place(0, 0, -1);
    l.tempo(120, null);
    l.set(toSpec(rack));
    line = l;
    if (!check(rack).playing) say("Hearing: cable something into Q Out's In L to hear it");
  } catch (err) { hearing = false; ctx = null; void c.close(); say(`Can't play here: ${err instanceof Error ? err.message : String(err)}`); render(); }
}
const link = () => `${location.origin}${location.pathname}#rack=${btoa(encodeURIComponent(JSON.stringify(rack)))}`;
async function share() {
  try { await navigator.clipboard.writeText(link()); say("Copied a link to this rack"); } catch { say(link()); }
}
function download() {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([planCsv(rack)], { type: "text/csv" }));
  a.download = `eurorack-${rack.case}.csv`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ---- lessons ----
const lessonList = RACK_LESSONS.map((def) => new PageLesson<RackAt>(def, () => ({ rack, hearing }), () => { selected = null; held = null; setRack(lessonStart(def.id)); }));
const lessons = oneAtATime(lessonList);
const lessonCard = mountLessonCard(document.body, lessons, { float: true, offer: lessonList.map((l) => ({ title: l.def.title, start: () => { lessons.start(l.def.id); render(); } })) });

// ---- Cmd+K and agents ----
const KIND = str(16);
addCommands([
  { name: "rack_state", group: "Eurorack", title: "What the rack needs", description: "The rack as planned: its case, supply, modules, cables, and the check (each row's HP, each rail's draw against the supply, headers, depth, problems).", annotations: { readOnlyHint: true }, execute: () => ({ rack, check: check(rack) }) },
  { name: "rack_add", group: "Eurorack", title: "Add a module", ask: "Module (vco, vcf, seq, blank-4…)", description: "Put a module of this kind in the nearest gap.", inputSchema: { type: "object", properties: { kind: { type: "string", enum: MODULES.map((m) => m.kind) } }, required: ["kind"] }, execute: (a) => { const kind = guard(KIND, typeof a === "object" && a && "kind" in a ? a.kind : a); return kind ? add(kind) ?? "added" : "Say which module"; } },
  ...DEMOS.map((d) => ({ name: `rack_demo_${d.id.replace(/-/g, "_")}`, group: "The demo wall", title: `Try ${d.name}`, description: d.what, execute: () => tryDemo(d.id) })),
  { name: "rack_hear", group: "Eurorack", title: "Hear it or stop", description: "Play the rack on the sound wall's engine, or stop.", execute: () => void hear(!hearing) },
  { name: "rack_empty", group: "Eurorack", title: "Empty the case", description: "Take every module out.", annotations: { destructiveHint: true }, execute: () => setRack({ ...emptyRack(rack.case), psu: rack.psu }, "The case is empty") },
  ...lessonList.map((l) => ({ name: `rack_lesson_${l.def.id}`, group: "Lessons", title: `Lesson: ${l.def.title}`, description: l.def.blurb, execute: () => { lessons.start(l.def.id); render(); } })),
]);

// ---- probes (scripts/probe.ts) ----
Object.assign(window, {
  qrack: {
    state: () => ({ rack, check: check(rack), hearing, held, selected, said, lesson: lessons.state(), demos: DEMOS.map((d) => d.id), modules: MODULES.map((m) => m.kind), cases: CASES.map((c) => c.id), psus: PSUS.map((p) => p.id) }),
    load: (id: string) => tryDemo(id),
    add: (kind: string, row?: number, at?: number) => add(kind, row, at),
    remove: (id: string) => setRack(removeModule(rack, id)),
    cable: (a: string, ja: string, b: string, jb: string) => { const r = addCable(rack, [a, ja], [b, jb]); if (typeof r === "string") return r; setRack(r); return null; },
    jack: (id: string, name: string) => clickJack(id, name),
    knob: (id: string, name: string, v: number) => setKnob(id, name, v),
    setCase: (id: string) => setRack({ ...rack, case: caseDef(id).id, psu: caseDef(id).psu }),
    setPsu: (id: string) => setRack({ ...rack, psu: psuDef(id).id }),
    hear: (on = true) => hear(on),
    /** What the sound wall's thread is doing (each module's outputs and reads), while hearing. */
    wall: async () => (line ? await line.state() : null),
    /** A jack's or knob's middle on the page, px: where to press. */
    where: (id: string, name: string) => {
      const m = rack.modules.find((x) => x.id === id), p = m && PANELS.find((q) => q.id === m.kind), part = p?.jacks.find((j) => j.name === name) ?? p?.knobs.find((k) => k.name === name);
      const at = part && partAt(rack, id, part.x, part.y), ctm = svg.getScreenCTM();
      if (!at || !ctm) return null;
      const q = new DOMPoint(at[0], at[1]).matrixTransform(ctm);
      return [Math.round(q.x), Math.round(q.y)];
    },
    lesson: (id: string) => { const ok = lessons.start(id); render(); return ok; },
  },
});

{
  const asked = lessons.asked(location.search);
  if (asked) lessons.start(asked);
  const d = demo(new URLSearchParams(location.search).get("demo") ?? "");
  if (d) setRack(structuredClone(d.rack), d.what);
}
render();
