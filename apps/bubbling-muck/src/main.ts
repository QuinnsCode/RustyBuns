// The page: reads the muck, gives each waiting decision a bubble, and lets the Blood physics and the shader do the rest.
// On `bun run dev` the muck is the file on your disk. A built page (or ?sample) has a made-up one and saves nothing.
import { addCommands } from "@rustybuns/util/commands";
import { arr, obj } from "@rustybuns/util/guard";
import { getJson } from "@rustybuns/util/http";
import { mountPalette } from "@rustybuns/util/palette";
import { Steps } from "@rustybuns/util/steps";
import { el, openCard, openLog } from "./card.ts";
import { FONTS, savedFont, useFont } from "./fonts.ts";
import { look, wave, type Seen } from "./gl.ts";
import { happened, inWords, LEVELS, read, type Act, type Happened, type Item, type Level, type Muck } from "./muck.ts";
import { sample } from "./sample.ts";
import { loadSim, MOST } from "./sim.ts";
import wasmUrl from "./sim.wasm?url";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const over = $<HTMLCanvasElement>("over"), ink = over.getContext("2d")!, pool = $("pool"), dock = $("dock"), card = $<HTMLDialogElement>("card"), logBox = $<HTMLDialogElement>("log");
/** A build carries the physics inside itself, and a page that may not fetch can still read it. */
const wasm = wasmUrl.startsWith("data:") ? Uint8Array.from(atob(wasmUrl.slice(wasmUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0)) : await (await fetch(wasmUrl)).arrayBuffer();
const sim = await loadSim(wasm), paint = look($<HTMLCanvasElement>("muck"));
document.body.classList.toggle("flat", !paint);
const calm = matchMedia("(prefers-reduced-motion: reduce)");

// ---- the muck: on disk, or made up

const made = !import.meta.env.DEV || new URLSearchParams(location.search).has("sample");
const Log = obj({ log: arr(happened, 100_000, { drop: true }) });
let log: Happened[] = made ? sample(Date.now()) : [], muck: Muck = read(log, Date.now());
const take = (next: Happened[]) => { log = next; muck = read(log, Date.now()); lay(); };
async function add(a: Act): Promise<boolean> {
  if (made) { take([...log, a]); return true; }
  const r = await getJson("/api/muck", Log, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(a) }).catch(() => null);
  if (r) take(r.log);
  return !!r;
}
async function look_again() {
  const r = await getJson("/api/muck", Log).catch(() => null);
  if (r && r.log.length !== log.length) take(r.log);
}

// ---- what you look at: all of it, one quest down, one level across, or only the quests

const view: { high: boolean; area: string | null; level: Level | null } = { high: false, area: null, level: null };
let font = savedFont(), trip = .12, hot: string | null = null;

interface Bubble { key: string; slot: number; el: HTMLButtonElement; item: Item | null; heat: number; cold: boolean; r: number; x: number; y: number; label: string }
const bubbles = new Map<string, Bubble>();
const free = Array.from({ length: MOST }, (_, i) => MOST - 1 - i);
let settled = false, W = innerWidth, H = innerHeight, top = 120, floor = 600, surface = 120, hidden = 0;

const waiting = () => muck.items.filter((i) => i.state === "waiting");
const areas = () => [...new Set(log.flatMap((h) => (h.do === "add" ? [h.d.area] : [])))];
const shown = () => waiting().filter((i) => (!view.area || i.d.area === view.area) && (!view.level || i.d.level === view.level));

/** The biggest letters that fit `words` in a bubble of radius `r`, or 0 when none are big enough to read. */
function fit(words: string, r: number): number {
  for (let size = Math.min(26, Math.floor(r * .3)); size >= 13; size--) {
    const per = Math.floor((r * 1.5) / (size * font.em));
    let lines = 1, at = 0;
    for (const w of words.split(" ")) { if (w.length > per) { lines = 99; break; } if (at && at + 1 + w.length > per) { lines++; at = w.length; } else at += (at ? 1 : 0) + w.length; }
    if ((lines * 1.14 + .9) * size <= r * 1.42) return size;
  }
  return 0;
}

interface Want { key: string; label: string; item: Item | null; press: number; cold: boolean; col: number; band: number; near?: string; sub?: string }
function wants(): Want[] {
  const all = areas();
  if (view.high) return all.flatMap((a): Want[] => {
    const its = waiting().filter((i) => i.d.area === a && (!view.level || i.d.level === view.level));
    return its.length ? [{ key: `quest:${a}`, label: `${a} ${its.length}`, item: null, press: its.reduce((n, i) => n + i.press, 0), cold: false, col: all.indexOf(a), band: 0, ...(its[0] ? { sub: its[0].d.short } : {}) }] : [];
  });
  const w = shown().map((i): Want => ({ key: i.d.id, label: i.d.short, item: i, press: i.press, cold: false, col: all.indexOf(i.d.area), band: LEVELS.indexOf(i.d.level) }));
  const here = new Set(w.map((x) => x.key));
  const ghosts = muck.items.filter((i) => i.state === "behind" && i.d.after && here.has(i.d.after.id));
  return [...w, ...ghosts.map((i): Want => ({ key: i.d.id, label: i.d.short, item: i, press: 0, cold: true, col: all.indexOf(i.d.area), band: LEVELS.indexOf(i.d.level), near: i.d.after!.id }))];
}

/** Gives every bubble a size and a place to want. The physics takes it from there. */
function lay() {
  W = innerWidth; H = innerHeight;
  const wide = W >= 720, head = document.querySelector("header")!.getBoundingClientRect().bottom;
  const load = waiting().reduce((n, i) => n + i.press, 0);
  // The more that waits, the higher the muck stands.
  top = head + 34 + H * .1 * (1 - load / (load + 2.5)); floor = H - dock.offsetHeight - (wide && !view.area ? 30 : 6);
  const space = W * Math.max(120, floor - top), all = wants(), room = Math.min(MOST, Math.max(6, Math.floor(space / 9000)));
  const list = all.slice(0, room), live = list.filter((w) => !w.cold), most = Math.max(.01, ...live.map((w) => w.press));
  hidden = all.filter((w) => !w.cold).length - live.length;
  const share = live.map((w) => .3 + .7 * (w.press / most) ** 1.1), sum = share.reduce((n, s) => n + Math.PI * s * s, 0);
  const unit = Math.min(view.high ? 190 : 138, (floor - top) * .36, W * .3, Math.sqrt((space * .5) / Math.max(sum, .1)));
  const cols = Math.max(1, areas().length), bands = LEVELS.map((_, b) => live.filter((w) => w.band === b)), left = view.area && wide ? 110 : 0;
  const keep = new Set(list.map((w) => w.key)), spot = new Map<string, { x: number; y: number; r: number }>();
  for (const b of [...bubbles.values()]) if (!keep.has(b.key)) drop(b);
  list.forEach((w, n) => {
    const r = w.cold ? 17 : Math.max(20, unit * (share[n] ?? .3)), tall = Math.max(0, floor - top - r * 2), up = w.near ? spot.get(w.near) : undefined;
    let x: number, y: number;
    if (up) { x = up.x + (up.x > W / 2 ? -1 : 1) * (up.r + 24); y = up.y + up.r * .8; }
    else if (view.area) { const mates = bands[w.band] ?? [], i = mates.indexOf(w); x = left + ((W - left) * (i + .5)) / Math.max(1, mates.length); y = top + ((floor - top) * (w.band + .5)) / 3; }
    else { x = wide || view.high ? (W * (w.col + .5)) / cols + ((n % 3) - 1) * 26 : W * ((n * .618 + .3) % 1); y = top + r + tall * (.5 * (1 - w.press / most) + .5 * (n / Math.max(1, live.length - 1))); }
    spot.set(w.key, { x, y, r });
    let b = bubbles.get(w.key);
    if (!b) {
      const slot = free.pop();
      if (slot === undefined) return;
      b = { key: w.key, slot, el: el("button", { type: "button", className: "b" }), item: null, heat: 0, cold: false, r, x, y, label: "" };
      const me = b;
      b.el.onclick = () => press(me);
      b.el.onpointerenter = b.el.onfocus = () => { hot = me.key; aim(me); };
      b.el.onpointerleave = b.el.onblur = () => { if (hot === me.key) hot = null; aim(me); };
      bubbles.set(w.key, b);
      // The first ones swell where they belong, so the order reads. Later ones come up from the floor.
      sim.birth(slot, x, settled ? floor - 20 : y);
    }
    Object.assign(b, { item: w.item, cold: w.cold, r, x, y, label: w.label });
    b.heat = w.cold ? 0 : w.press / Math.max(most, .35);
    const dots = w.item?.d.options.map((o) => el("i", { className: o.k === w.item?.d.pick ? "lean" : "" })) ?? [];
    b.el.replaceChildren(el("span", {}, w.label), w.sub ? el("span", { className: "sub" }, w.sub) : el("span", { className: "dots" }, ...dots));
    b.el.classList.toggle("cold", w.cold);
    b.el.setAttribute("aria-label", w.cold ? `${w.label}: opens with another answer` : w.item ? `${w.item.d.area}, ${w.item.d.level}: ${w.item.d.q}` : `${w.label} waiting`);
    pool.append(b.el);
    aim(b);
  });
  words();
}
/** Tells the physics what `b` wants now. One you point at swells until it can be read, and shoves the rest aside. */
function aim(b: Bubble) {
  const r = hot === b.key ? Math.max(b.r * 1.08, 82) : b.r, size = fit(b.label, r);
  sim.want(b.slot, b.x, b.y, r);
  b.el.style.width = b.el.style.height = `${r * 2}px`;
  b.el.style.margin = `${-r}px 0 0 ${-r}px`;
  b.el.style.fontSize = `${size || 13}px`;
  b.el.style.zIndex = hot === b.key ? "1" : "";
  b.el.classList.toggle("tiny", !size);
}
const drops: { x: number; y: number; vx: number; vy: number; r: number; born: number }[] = [];
function drop(b: Bubble) {
  sim.gone(b.slot); free.push(b.slot); b.el.remove(); bubbles.delete(b.key);
  if (hot === b.key) hot = null;
}

// ---- pressing things

const act = async (a: Act) => {
  const b = bubbles.get(a.id);
  if (!await add(a)) return false;
  const i = muck.items.find((x) => x.d.id === a.id);
  if (a.do === "steer" && !i?.steer) { toast("The question changed while you had it open. Nothing was settled.", null); return true; }
  if (b && a.do === "steer") splash(b);
  toast(a.do === "undo" ? "Back in the muck" : a.do === "sink" ? "Sunk, for now" : a.reach === "rule" ? `Rule: ${i ? inWords(i) : ""}` : i && a.answer !== "seen" ? `Steered: ${inWords(i)}` : "Seen", a.do === "undo" ? null : a.id);
  return true;
};
/** `lay` has already taken the bubble out, so this is only the burst, where it last was. */
function splash(b: Bubble) {
  const r = b.r;
  if (!calm.matches) for (let i = 0; i < 46; i++) { const a = (i / 46) * 6.283, v = 50 + 170 * Math.random(); drops.push({ x: last.get(b.key)?.x ?? b.x, y: last.get(b.key)?.y ?? b.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v - 120, r: 2 + Math.random() * r * .09, born: performance.now() }); }
}
const last = new Map<string, { x: number; y: number }>();
function open(i: Item, from?: { x: number; y: number }) {
  openCard(card, i, { muck, act, say: made ? "Sample decisions. Nothing here is saved or sent." : "Saved on this computer. Agents hear it from `bun run muck wait` or `answers`.", ...(from ? { from } : {}) });
}
function press(b: Bubble) {
  if (!b.item) { Object.assign(view, { high: false, area: b.key.slice(6) }); return lay(); }
  const up = b.cold ? muck.items.find((i) => i.d.id === b.item?.d.after?.id) : b.item;
  if (up) open(up, sim.at(b.slot));
}
function takeTop() { const i = shown()[0]; if (i) { const b = bubbles.get(i.d.id); open(i, b && sim.at(b.slot)); } }
let toastT: ReturnType<typeof setTimeout> | undefined;
function toast(words: string, undo: string | null) {
  const t = $("toast");
  t.replaceChildren(words, ...(undo ? [el("button", { type: "button", textContent: "Undo", onclick: () => void act({ do: "undo", id: undo, at: Date.now() }) })] : []));
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, 7000);
}

function words() {
  const n = waiting().length, stuck = waiting().reduce((s, i) => s + i.d.stuck, 0);
  $("count").textContent = n ? `${n} waiting on you. ${stuck} things are stuck behind them.` : "";
  const row = (id: string, items: [string, boolean, () => void][]) => $(id).replaceChildren(...items.map(([textContent, on, go]) => { const b = el("button", { type: "button", textContent, onclick: () => { go(); lay(); } }); b.setAttribute("aria-pressed", String(on)); return b; }));
  const inLevel = (l: Level | null) => waiting().filter((i) => (!view.area || i.d.area === view.area) && (!l || i.d.level === l)).length;
  row("height", [["Every decision", !view.high, () => { view.high = false; }], ["Big picture", view.high, () => { view.high = !view.high; view.area = null; }]]);
  row("levels", [["All levels", !view.level, () => { view.level = null; }], ...LEVELS.map((l): [string, boolean, () => void] => [`${l[0]!.toUpperCase()}${l.slice(1)} ${inLevel(l)}`, view.level === l, () => { view.level = view.level === l ? null : l; }])]);
  row("areas", [["All quests", !view.area, () => { view.area = null; }], ...areas().map((a): [string, boolean, () => void] => [a, view.area === a, () => { view.area = view.area === a ? null : a; view.high = false; }])]);
  $("where").textContent = [view.high ? "One bubble for each quest. Tap one to go down into it." : view.area && view.level ? `${view.area}, only ${view.level}.` : view.area ? `Down through ${view.area}: direction at the top, detail at the bottom.` : view.level ? `Across every quest, only ${view.level}.` : "Everything. The higher and bigger it is, the more it presses.", hidden > 0 ? `${hidden} more are deeper down.` : "", made ? "Sample decisions: nothing is saved or sent." : ""].filter(Boolean).join(" ");
  $<HTMLButtonElement>("top-b").disabled = !shown().length;
  $("log-b").textContent = `Steered ${muck.items.filter((i) => i.steer).length}`;
  document.getElementById("empty")?.remove();
  if (!bubbles.size) pool.append(el("div", { id: "empty" }, el("h2", {}, log.length ? "Nothing here presses on you" : "The muck is still"),
    ...(log.length ? [] : [el("p", {}, "Agents put decisions in it from a shell:"), el("code", {}, "bun run muck add '{…}'"), el("a", { href: "?sample", textContent: "See one full of made-up decisions" })])));
}

// ---- the picture

const widths = new Map<string, number>();
/** The stream: what agents last brought up and what you said, riding on the blood. */
function stream(t: number) {
  const said = [...muck.items].filter((i) => i.state !== "moot").sort((a, b) => (b.steer?.at ?? b.at) - (a.steer?.at ?? a.at)).slice(0, 14)
    .map((i) => (i.steer ? `you: ${i.d.short} ${inWords(i) || "seen"}` : `${i.d.by ?? "agent"}: ${i.d.short}`)).join("   ~   ");
  if (!said) return;
  ink.font = `700 14px "${font.name}", monospace`;
  ink.fillStyle = "#3b332c";
  const line = [...`${said}   ~   `], wide = line.map((c) => { const k = font.name + c; let w = widths.get(k); if (w === undefined) { w = ink.measureText(c).width; widths.set(k, w); } return w; }), long = wide.reduce((a, b) => a + b, 0);
  let x = -((t * 26) % long);
  while (x < W) for (const [i, c] of line.entries()) { if (x > -20 && x < W) ink.fillText(c, x, surface + wave(x, t) - 11); x += wide[i] ?? 8; }
}
function overlay(t: number, now: number) {
  const d = Math.min(2, devicePixelRatio || 1);
  if (over.width !== Math.round(W * d) || over.height !== Math.round(H * d)) { over.width = Math.round(W * d); over.height = Math.round(H * d); }
  ink.setTransform(d, 0, 0, d, 0, 0);
  ink.clearRect(0, 0, W, H);
  ink.lineCap = "round";
  for (const b of bubbles.values()) {
    const up = b.cold && b.item?.d.after ? bubbles.get(b.item.d.after.id) : undefined;
    if (!up) continue;
    const a = sim.at(up.slot), c = sim.at(b.slot), dx = c.x - a.x, dy = c.y - a.y, l = Math.hypot(dx, dy) || 1, x = a.x + (dx / l) * a.r, y = a.y + (dy / l) * a.r, mx = (x + c.x) / 2 - dy * .2, my = (y + c.y) / 2 + dx * .2;
    ink.strokeStyle = "#7d6c5d"; ink.lineWidth = 3; ink.beginPath(); ink.moveTo(x, y); ink.quadraticCurveTo(mx, my, c.x, c.y); ink.stroke();
    const k = (t * .6) % 1, j = 1 - k;
    ink.fillStyle = "#ece5d8"; ink.beginPath(); ink.arc(j * j * x + 2 * j * k * mx + k * k * c.x, j * j * y + 2 * j * k * my + k * k * c.y, 3.5, 0, 7); ink.fill();
  }
  if (W >= 720 && !view.high) {
    ink.font = `700 14px "${font.name}", monospace`; ink.fillStyle = "#b3a797";
    const all = areas();
    if (view.area) LEVELS.forEach((l, i) => { ink.textAlign = "left"; ink.fillText(l, 18, top + ((floor - top) * (i + .5)) / 3 + 5); });
    else all.forEach((a, i) => { ink.textAlign = "center"; ink.fillText(a, (W * (i + .5)) / all.length, floor + 20); });
    ink.textAlign = "left";
  }
  for (let i = drops.length - 1; i >= 0; i--) {
    const p = drops[i]!, s = (now - p.born) / 1000;
    if (s > 1.3) { drops.splice(i, 1); continue; }
    // Tar thrown from a burst: black, with a wet glint.
    const x = p.x + p.vx * s, y = p.y + p.vy * s + 420 * s * s, r = p.r * (1 - s / 1.3);
    ink.fillStyle = "#1c1613"; ink.beginPath(); ink.arc(x, y, r, 0, 7); ink.fill();
    ink.fillStyle = "#d9d3c7"; ink.beginPath(); ink.arc(x - r * .3, y - r * .35, r * .25, 0, 7); ink.fill();
  }
  stream(t);
}
const steps = new Steps(1 / 60, .1);
let was = performance.now();
function frame(now: number) {
  const t = calm.matches ? 20 : now / 1000;
  steps.add(Math.max(0, now - was) / 1000); was = now;
  surface += (top - surface) * .05;
  sim.size(W, top + 14, floor, calm.matches ? 0 : 1);
  while (steps.next()) sim.step();
  const seen: Seen[] = [];
  for (const b of bubbles.values()) {
    const p = sim.at(b.slot);
    last.set(b.key, p);
    b.el.style.transform = `translate(${p.x}px, ${p.y}px)`;
    seen.push({ ...p, heat: b.heat, cold: b.cold ? 1 : 0 });
  }
  paint?.draw({ w: W, h: H, top: surface, t, trip, seen });
  overlay(t, now);
  requestAnimationFrame(frame);
}

// ---- starting up

const pick = $<HTMLSelectElement>("font");
for (const kind of new Set(FONTS.map((f) => f.kind))) pick.append(el("optgroup", { label: kind }, ...FONTS.filter((f) => f.kind === kind).map((f) => el("option", { value: f.name }, f.name))));
pick.value = font.name;
pick.onchange = () => { font = FONTS.find((f) => f.name === pick.value) ?? FONTS[0]; void useFont(font).then(lay); };
const tripIn = $<HTMLInputElement>("trip");
tripIn.oninput = () => { trip = Number(tripIn.value) / 100; };
if (calm.matches) { tripIn.value = "0"; trip = 0; }
$("top-b").onclick = takeTop;
$("log-b").onclick = () => openLog(logBox, muck, act);
addEventListener("resize", lay);
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || card.open || logBox.open || (e.target instanceof Element && e.target.closest("input, select, textarea, .rb-pal"))) return;
  if (e.key === " " && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); takeTop(); }
  if (e.key === "Escape" && (view.area || view.level || view.high)) { Object.assign(view, { high: false, area: null, level: null }); lay(); }
});
const state = () => ({ sample: made, view: { ...view }, trip, font: font.name, waiting: shown().map((i) => ({ id: i.d.id, area: i.d.area, level: i.d.level, press: Number(i.press.toFixed(3)), because: i.because })), bubbles: [...bubbles.values()].map((b) => { const p = sim.at(b.slot); return { key: b.key, x: Math.round(p.x), y: Math.round(p.y), r: Math.round(p.r), words: !b.el.classList.contains("tiny") }; }) });
// An agent may read the muck and move the view. Only a person's own hands steer.
addCommands([
  { name: "muck_state", title: "What is in the muck", group: "Muck", description: "What waits for the person, most pressing first, and where each bubble is.", annotations: { readOnlyHint: true }, execute: state },
  { name: "muck_top", title: "Take the top one", group: "Muck", keys: "Space", description: "Opens the most pressing decision for the person to answer.", execute: takeTop },
  { name: "muck_log", title: "What I steered", group: "Muck", description: "Opens the list of answers and rules, each with Undo.", execute: () => openLog(logBox, muck, act) },
  { name: "muck_high", title: "Big picture: one bubble for each quest", group: "Look", description: "Shows one bubble for each quest.", execute: () => { Object.assign(view, { high: true, area: null }); lay(); } },
  { name: "muck_all", title: "Every decision", group: "Look", keys: "Esc", description: "Shows every decision, across all quests and levels.", execute: () => { Object.assign(view, { high: false, area: null, level: null }); lay(); } },
]);
mountPalette();
declare global { interface Window { bubblingMuck: { state: typeof state } } }
window.bubblingMuck = { state };

await useFont(font);
if (!made) { await look_again(); setInterval(() => void look_again(), 1500); }
setInterval(() => { muck = read(log, Date.now()); if (!card.open) lay(); }, 60_000);
lay();
surface = top; settled = true;
new ResizeObserver(lay).observe(dock);
requestAnimationFrame(frame);
