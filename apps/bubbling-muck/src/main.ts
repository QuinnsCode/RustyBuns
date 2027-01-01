// The page: reads the muck, gives each waiting decision a cell in its quest's stream, and lets the Blood physics move them.
// On `bun run dev` the muck is the file on your disk. A built page (or ?sample) has a made-up one and saves nothing.
import { addCommands } from "@rustybuns/util/commands";
import { arr, obj } from "@rustybuns/util/guard";
import { getJson } from "@rustybuns/util/http";
import { mountPalette } from "@rustybuns/util/palette";
import { Steps } from "@rustybuns/util/steps";
import { el, openCard, openLog } from "./card.ts";
import { FONTS, savedFont, useFont } from "./fonts.ts";
import { along, place, sphere, type Look, type Sphere, type Want } from "./lay.ts";
import { happened, inWords, LEVELS, read, type Act, type Happened, type Item, type Level, type Muck } from "./muck.ts";
import { sample } from "./sample.ts";
import { loadSim, MOST, WIDE } from "./sim.ts";
import { storm } from "./storm.ts";
import wasmUrl from "./sim.wasm?url";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const pool = $("pool"), dock = $("dock"), card = $<HTMLDialogElement>("card"), logBox = $<HTMLDialogElement>("log");
/** A build carries the physics inside itself, and a page that may not fetch can still read it. */
const wasm = wasmUrl.startsWith("data:") ? Uint8Array.from(atob(wasmUrl.slice(wasmUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0)) : await (await fetch(wasmUrl)).arrayBuffer();
const sim = await loadSim(wasm), sky = storm($<HTMLCanvasElement>("storm"));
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
let font = savedFont();
/** The one the strip at the bottom tells you about. */
let picked: string | null = null, on: Sphere = { cells: new Map(), lanes: [], titles: [], round: 1, tall: 0 }, gone: { x: number; y: number } | null = null, radius = 600;
/** Which way you look, and which way you are turning to. */
const look: Look = { yaw: 0, pitch: 0 }, to: Look = { yaw: 0, pitch: 0 };
/** Turns your head. Round and round is free; up and down stops a little past the last lane. */
function turn(yaw: number, pitch: number) { const most = Math.min(1.1, on.tall / 2 / radius); to.yaw += yaw; to.pitch = Math.max(-most, Math.min(most, to.pitch + pitch)); }
/** How far each lane has drifted and how fast it goes. The one in `still` holds, so you can read it and hit it. */
const flow = new Map<string, { drift: number; v: number }>();
let still: string | null = null, letGo: ReturnType<typeof setTimeout> | undefined;
const lane = (name: string) => { let l = flow.get(name); if (!l) flow.set(name, l = { drift: 0, v: 0 }); return l; };
/** Holds one lane. A finger or a key has no "leaving", so those let go by themselves. */
const hold = (name: string | null, ms = 0) => { still = name; clearTimeout(letGo); if (ms) letGo = setTimeout(() => { still = null; }, ms); };

interface Bubble { key: string; slot: number; el: HTMLButtonElement; item: Item | null; cold: boolean; near: number; lane: string; at: number; r: number; x: number; y: number; label: string }
const bubbles = new Map<string, Bubble>();
const free = Array.from({ length: MOST }, (_, i) => MOST - 1 - i);
let settled = false, W = innerWidth, H = innerHeight, mid = 300, even = false, hidden = 0;

const waiting = () => muck.items.filter((i) => i.state === "waiting");
const areas = () => [...new Set(log.flatMap((h) => (h.do === "add" ? [h.d.area] : [])))];
const shown = () => waiting().filter((i) => (!view.area || i.d.area === view.area) && (!view.level || i.d.level === view.level));

interface Shown extends Want { label: string; item: Item | null; sub?: string }
function wants(): Shown[] {
  if (view.high) return areas().flatMap((a): Shown[] => {
    const its = waiting().filter((i) => i.d.area === a && (!view.level || i.d.level === view.level));
    return its[0] ? [{ key: `quest:${a}`, label: `${a} ${its.length}`, item: null, fork: its.some((i) => i.fork), press: its.reduce((n, i) => n + i.press, 0), cold: false, row: "", sub: its[0].d.short }] : [];
  });
  const one = (i: Item, cold: boolean): Shown => ({ key: i.d.id, label: i.d.q, item: i, fork: i.fork && !cold, press: cold ? 0 : i.press, cold, row: view.area ? i.d.level : i.d.area, ...(cold && i.d.after ? { after: i.d.after.id } : {}) });
  return [...shown().map((i) => one(i, false)), ...muck.items.filter((i) => i.state === "behind").map((i) => one(i, true))];
}
/** The rows from the top: the levels of one quest, or the quests, hardest pressing first when you open the page. After that
 * each keeps its height, so you can find it again. */
let order: string[] = [];
const rowsOf = (all: Shown[]) => { if (view.area) return LEVELS; order = [...new Set([...order, ...all.flatMap((w) => (w.cold ? [] : [w.row]))])]; return order; };
/** Turns you back to the front: the top of the wall, where what presses most is. */
let facing = "";
function face() { flow.clear(); to.yaw = Math.round(look.yaw / (2 * Math.PI)) * 2 * Math.PI; to.pitch = 0; turn(0, -Math.max(0, on.tall / 2 - H * .3) / radius); }

/** Gives every card a size and a place to want. The physics takes it from there. */
function lay() {
  W = innerWidth; H = innerHeight;
  const head = document.querySelector("header")!.getBoundingClientRect().bottom, floor = H - dock.offsetHeight, all = wants();
  radius = Math.max(620, Math.min(1400, W * .56));
  // You look at the middle of the free part of the screen, and the wall goes on past it every way.
  pool.style.perspective = `${radius}px`;
  mid = (head + floor) / 2;
  pool.style.setProperty("--mid", `${mid}px`);
  on = sphere(all, rowsOf(all), { radius, tall: Math.max(620, H * 1.1), line: view.high ? 130 : 70 });
  const now = JSON.stringify(view);
  if (now !== facing) { facing = now; face(); }
  const list = all.filter((w) => on.cells.has(w.key)).slice(0, MOST), keep = new Set(list.map((w) => w.key)), most = Math.max(.01, ...all.map((w) => w.press));
  hidden = all.filter((w) => !w.cold && !keep.has(w.key)).length;
  for (const b of [...bubbles.values()]) if (!keep.has(b.key)) drop(b);
  for (const w of list) {
    const { lane: row, at, y, r } = on.cells.get(w.key)!, x = along(at, lane(row).drift, on.round);
    let b = bubbles.get(w.key);
    if (!b) {
      const slot = free.pop();
      if (slot === undefined) break;
      b = { key: w.key, slot, el: el("button", { type: "button", className: "b" }), item: null, cold: false, near: 0, lane: row, at, r, x, y, label: "" };
      const me = b;
      // A mouse points, then clicks. A finger has no pointing: its first tap picks, its second opens.
      let first = false;
      b.el.onpointerdown = (e) => { first = e.pointerType !== "mouse" && picked !== me.key; };
      b.el.onclick = () => { if (first) choose(me.key); else press(me); first = false; };
      // A short rest before it counts, so the pointer can cross other cells on its way to the strip.
      b.el.onpointerenter = (e) => { clearTimeout(rest); if (e.pointerType === "mouse") rest = setTimeout(() => choose(me.key), 90); };
      b.el.onpointerleave = () => clearTimeout(rest);
      b.el.onfocus = () => { if (b!.el.matches(":focus-visible")) choose(me.key); };
      bubbles.set(w.key, b);
      // It streams in along the wall from the right.
      sim.birth(slot, x + (settled ? 500 : 1400), y);
    }
    Object.assign(b, { item: w.item, cold: w.cold, lane: row, at, r, x, y, label: w.label });
    const lean = w.sub ?? w.item?.d.options.find((o) => o.k === w.item?.d.pick)?.s;
    b.el.replaceChildren(el("span", {}, w.label), ...(lean ? [el("span", { className: w.sub ? "sub" : "sub lean" }, lean)] : []));
    b.el.classList.toggle("cold", w.cold);
    b.el.classList.toggle("fork", w.fork);
    b.el.classList.toggle("quest", !w.item);
    // What presses hard glows, and forks always do.
    b.el.style.setProperty("--heat", (w.cold ? 0 : Math.max(w.fork ? .55 : 0, Math.min(1, (w.press / most - .5) / .5))).toFixed(2));
    b.el.setAttribute("aria-label", w.cold ? `${w.label}: opens with another answer` : w.item ? `${w.item.d.area}, ${w.item.d.level}: ${w.item.d.q}` : `${w.label} waiting`);
    pool.append(b.el);
    aim(b);
  }
  // The one you had is gone: take its nearest neighbour, so you can keep popping. At first, the biggest fork.
  if (!picked || !bubbles.has(picked)) {
    const live = list.filter((w) => !w.cold), far = (w: Shown) => { const b = bubbles.get(w.key)!; return gone ? Math.hypot(b.x - gone.x, (b.y - gone.y) * 3) : 0; };
    picked = (gone ? live.toSorted((a, b) => far(a) - far(b))[0] : live.find((w) => w.fork) ?? live[0])?.key ?? null;
  }
  for (const o of titles) o.el.remove();
  // Each quest's name runs round with its band, six times, so one is always in sight.
  titles = on.titles.flatMap((t) => Array.from({ length: 6 }, (_, k) => ({ el: el("span", { className: "title" }, t.name), x: along((k * on.round) / 6, 0, on.round), y: t.y })));
  for (const o of titles) { o.el.ariaHidden = "true"; pool.append(o.el); }
  words(); peek();
  for (const o of bubbles.values()) o.el.classList.toggle("on", o.key === picked);
}
let titles: { el: HTMLElement; x: number; y: number }[] = [];
let rest: ReturnType<typeof setTimeout> | undefined;
function choose(key: string) {
  const b = bubbles.get(key);
  if (!b) return;
  picked = key; mind.card = true; peek();
  for (const o of bubbles.values()) o.el.classList.toggle("on", o === b);
  // One that is off to the side: turn until it is in front of you.
  const away = along(b.x - to.yaw * radius, 0, on.round) / radius, up = b.y / radius - to.pitch;
  if (Math.abs(away) > .5 || Math.abs(up) > .32) turn(away, up);
}
/** The strip along the bottom: what you point at, told in full. Click it, tap it or press Enter to dive in. */
function peek() {
  const b = picked ? bubbles.get(picked) : undefined, i = b?.item, box = $("peek");
  box.hidden = !b;
  if (!b) return;
  const its = i ? [] : waiting().filter((x) => b.key === `quest:${x.d.area}`), up = b.cold ? muck.items.find((x) => x.d.id === i?.d.after?.id) : undefined;
  box.replaceChildren(
    el("span", { className: "what" }, el("small", {}, i ? [i.d.area, i.d.level, up ? `opens after "${up.d.short}"` : i.because[0]].filter(Boolean).join(" / ") : `${its.length} waiting`), el("b", {}, i ? i.d.q : b.key.slice(6)), ...(i?.d.why ? [el("small", { className: "more" }, i.d.why)] : [])),
    el("span", { className: "picks" }, ...(i ? i.d.options.map((o) => el("span", { className: o.k === i.d.pick ? "lean" : "" }, o.s)) : its.slice(0, 6).map((x) => el("span", { className: x.fork ? "lean" : "" }, x.d.short)))),
    el("span", { className: "dive" }, "Dive in", el("kbd", {}, "Enter")));
}
/** Gives `b` its size. */
function aim(b: Bubble) {
  const s = b.el.style;
  s.width = `${b.r * 2 * WIDE}px`; s.height = `${b.r * 2}px`; s.margin = `${-b.r}px 0 0 ${-b.r * WIDE}px`;
}
/** Carries every lane along, and turns your head. */
function drift(dt: number, now: number) {
  const k = 1 - Math.exp(-dt * 7);
  look.yaw += (to.yaw - look.yaw) * k; look.pitch += (to.pitch - look.pitch) * k;
  on.lanes.forEach((l, i) => {
    const f = lane(l.name), pace = 9 + (i * 7) % 13, go = card.open || logBox.open || calm.matches || still === l.name ? 0 : l.full ? -pace : pace * Math.cos(now / 9000 + i);
    f.v += (go - f.v) * Math.min(1, dt * 2.5); f.drift += f.v * dt;
    for (const b of bubbles.values()) {
      if (b.lane !== l.name) continue;
      const x = along(b.at, f.drift, on.round);
      sim.carry(b.slot, x - b.x);
      b.x = x;
      sim.want(b.slot, x, b.y, b.r);
    }
  });
}
/** What your mind is on: the card you picked, or wherever you look once you turn away from it. It moves there, it doesn't jump. */
const mind = { x: 0, y: 0, card: true };
function attend(dt: number) {
  const b = mind.card && picked ? bubbles.get(picked) : undefined, k = 1 - Math.exp(-dt * 4);
  mind.x += along((b ? b.x : look.yaw * radius) - mind.x, 0, on.round) * k;
  mind.y += ((b ? b.y : look.pitch * radius) - mind.y) * k;
}
/** 0 to 1: how clear a card is to you. What your mind is on is near and clear, the rest sinks back into the dark. Forks
 * never sink far, and the picked card's own kind (its quest at its level, and what it opens) comes up with it. */
function clear(b: Bubble): number {
  const far = Math.hypot(along(b.x - mind.x, 0, on.round), (b.y - mind.y) * 1.5) / radius, i = b.item?.d, p = mind.card && picked ? bubbles.get(picked)?.item?.d : undefined;
  const kin = !!i && !!p && ((i.area === p.area && i.level === p.level) || i.after?.id === p.id || p.after?.id === i.id);
  return Math.max(Math.exp(-((far / .42) ** 2)), kin ? .62 : b.item?.fork ? .5 : 0);
}
/** Puts `e` on the wall, and hides it when it is beside or behind you. */
function show(e: HTMLElement, x: number, y: number, size = 1, near = 1) {
  const p = place(x, y, look, radius, 1.16 - .16 * near), seen = Math.max(0, Math.min(1, (p.ahead - .3) * 4));
  e.style.visibility = seen ? "" : "hidden";
  if (!seen) return;
  e.style.transform = `${p.css} scale(${size})`;
  e.style.opacity = String(seen * (.62 + .38 * near));
}
function drop(b: Bubble) {
  if (picked === b.key) gone = { x: b.x, y: b.y };
  sim.gone(b.slot); free.push(b.slot); b.el.remove(); bubbles.delete(b.key);
}

// ---- pressing things

const act = async (a: Act) => {
  const b = bubbles.get(a.id);
  if (!await add(a)) return false;
  const i = muck.items.find((x) => x.d.id === a.id);
  if (a.do === "steer" && !i?.steer) { toast("The question changed while you had it open. Nothing was settled.", null); return true; }
  if (b && a.do === "steer") pop(b);
  toast(a.do === "undo" ? "It waits on you again" : a.do === "sink" ? "Put off, for now" : a.reach === "rule" ? `Rule: ${i ? inWords(i) : ""}` : i && a.answer !== "seen" ? `Steered: ${inWords(i)}` : "Seen", a.do === "undo" ? null : a.id);
  return true;
};
/** The pop: the cell opens up and is gone, and the ones beside it give a little before they close in. */
function pop(b: Bubble) {
  if (calm.matches) return;
  const ghost = b.el.cloneNode(true), at = last.get(b.key) ?? b;
  if (!(ghost instanceof HTMLElement)) return;
  const on = (k: number) => `${place(at.x, at.y, look, radius).css} scale(${k})`;
  ghost.inert = true;
  pool.append(ghost);
  ghost.animate([{ transform: on(1), opacity: 1 }, { transform: on(1.18), opacity: 0 }], { duration: 260, easing: "ease-out" }).onfinish = () => ghost.remove();
  for (const o of bubbles.values()) if (o.lane === b.lane) { const dx = o.x - b.x; sim.kick(o.slot, Math.sign(dx) * 260 * Math.exp(-Math.abs(dx) / 260), 0); }
}
const last = new Map<string, { x: number; y: number }>();
function open(i: Item, from?: { x: number; y: number }) {
  openCard(card, i, { muck, act, say: made ? "Sample decisions. Nothing here is saved or sent." : "Saved on this computer. Agents hear it from `bun run muck wait` or `answers`.", ...(from ? { from } : {}) });
}
function press(b: Bubble) {
  if (!b.item) { Object.assign(view, { high: false, area: b.key.slice(6) }); return lay(); }
  choose(b.key);
  const up = b.cold ? muck.items.find((i) => i.d.id === b.item?.d.after?.id) : b.item;
  if (up) open(up, sim.at(b.slot));
}
function dive() { const b = picked && bubbles.get(picked); if (b) press(b); }
let toastT: ReturnType<typeof setTimeout> | undefined;
function toast(words: string, undo: string | null) {
  const t = $("toast");
  t.replaceChildren(words, ...(undo ? [el("button", { type: "button", textContent: "Undo", onclick: () => void act({ do: "undo", id: undo, at: Date.now() }) })] : []));
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, 7000);
}

function words() {
  const n = waiting().length, forks = waiting().filter((i) => i.fork).length;
  $("count").textContent = !n ? "" : forks ? `${forks} ${forks === 1 ? "fork" : "forks"} in the road. ${n - forks} small ones trickle after.` : `${n} small ones. No fork in the road.`;
  const row = (id: string, items: [string, boolean, () => void][]) => $(id).replaceChildren(...items.map(([textContent, on, go]) => { const b = el("button", { type: "button", textContent, onclick: () => { go(); lay(); } }); b.setAttribute("aria-pressed", String(on)); return b; }));
  const inLevel = (l: Level | null) => waiting().filter((i) => (!view.area || i.d.area === view.area) && (!l || i.d.level === l)).length;
  row("height", [["Every decision", !view.high, () => { view.high = false; }], ["Big picture", view.high, () => { view.high = !view.high; view.area = null; }]]);
  row("levels", [["All levels", !view.level, () => { view.level = null; }], ...LEVELS.map((l): [string, boolean, () => void] => [`${l[0]!.toUpperCase()}${l.slice(1)} ${inLevel(l)}`, view.level === l, () => { view.level = view.level === l ? null : l; }])]);
  row("areas", [["All quests", !view.area, () => { view.area = null; }], ...areas().map((a): [string, boolean, () => void] => [a, view.area === a, () => { view.area = view.area === a ? null : a; view.high = false; }])]);
  $("where").textContent = [hidden > 0 ? `${hidden} more don't fit: pick a quest.` : "", made ? "Sample decisions: nothing is saved or sent." : ""].filter(Boolean).join(" ");
  $("log-b").textContent = `Steered ${muck.items.filter((i) => i.steer).length}`;
  document.getElementById("empty")?.remove();
  if (!bubbles.size) pool.append(el("div", { id: "empty" }, el("h2", {}, log.length ? "Nothing here waits on you" : "No decisions yet"),
    ...(log.length ? [] : [el("p", {}, "Agents put decisions in it from a shell:"), el("code", {}, "bun run muck add '{…}'"), el("a", { href: "?sample", textContent: "See one full of made-up decisions" })])));
}

// ---- moving

const steps = new Steps(1 / 60, .1);
let was = performance.now();
function frame(now: number) {
  requestAnimationFrame(frame);
  // 60 pictures a second is plenty for a slow drift, and kinder to a battery.
  if (now - was < 14) return;
  const dt = Math.min(.1, Math.max(0, now - was) / 1000);
  steps.add(dt); was = now;
  sim.size(W, -5000, 5000, calm.matches ? 0 : .25);
  drift(dt, now);
  // Smoke is slow: every second picture is enough.
  if ((even = !even)) sky?.draw({ w: W, h: H, mid, radius, band: on.tall / 2 / radius, look, t: calm.matches ? 40 : now / 1000 });
  attend(dt);
  while (steps.next()) sim.step();
  for (const b of bubbles.values()) {
    const p = sim.at(b.slot);
    last.set(b.key, p);
    b.near += (clear(b) - b.near) * (1 - Math.exp(-dt * 5));
    show(b.el, p.x, p.y, Math.min(1, p.r / b.r), b.near);
  }
  for (const o of titles) show(o.el, o.x, o.y);
}

// ---- starting up

const pick = $<HTMLSelectElement>("font");
for (const kind of new Set(FONTS.map((f) => f.kind))) pick.append(el("optgroup", { label: kind }, ...FONTS.filter((f) => f.kind === kind).map((f) => el("option", { value: f.name }, f.name))));
pick.value = font.name;
pick.onchange = () => { font = FONTS.find((f) => f.name === pick.value) ?? FONTS[0]; void useFont(font).then(lay); };
$("peek").onclick = dive;
const full = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => toast("This browser keeps the page in its window.", null));
$("full").onclick = full;
$("full").hidden = !document.fullscreenEnabled;
/** Scrolling turns your head. So does taking hold of the wall and pulling it. */
pool.addEventListener("wheel", (e) => { e.preventDefault(); mind.card = false; const k = e.deltaMode ? 24 : 1; turn((e.deltaX * k) / radius, (e.deltaY * k) / radius); }, { passive: false });
let grab: { x: number; y: number; t: number; vx: number; vy: number; moved: boolean } | null = null;
pool.addEventListener("pointerdown", (e) => { if (e.button === 0) grab = { x: e.clientX, y: e.clientY, t: e.timeStamp, vx: 0, vy: 0, moved: false }; });
const under = (e: Event) => { const at = e.target instanceof Element ? e.target.closest(".b") : null; return at ? [...bubbles.values()].find((b) => b.el === at)?.lane ?? null : null; };
window.addEventListener("pointermove", (e) => {
  if (!grab) { if (e.pointerType === "mouse") hold(under(e)); return; }
  const dx = e.clientX - grab.x, dy = e.clientY - grab.y, dt = Math.max(1, e.timeStamp - grab.t) / 1000;
  if (!grab.moved && Math.hypot(dx, dy) < 7) return;
  clearTimeout(rest);
  mind.card = false;
  turn(-dx / radius, -dy / radius);
  grab = { x: e.clientX, y: e.clientY, t: e.timeStamp, vx: grab.vx * .5 + (dx / dt) * .5, vy: grab.vy * .5 + (dy / dt) * .5, moved: true };
});
let flung = 0;
for (const end of ["pointerup", "pointercancel"] as const) window.addEventListener(end, (e) => {
  // Let go while it moves, and it spins on a while.
  if (grab?.moved) { flung = e.timeStamp; if (e.timeStamp - grab.t < 90) { const spin = (v: number) => Math.max(-.9, Math.min(.9, (-v * .3) / radius)); turn(spin(grab.vx), spin(grab.vy) / 2); } }
  if (grab && e.pointerType !== "mouse") hold(under(e), 6000);
  grab = null;
});
pool.addEventListener("click", (e) => { if (flung && e.timeStamp - flung < 60) { e.stopPropagation(); e.preventDefault(); } }, { capture: true });
/** Arrow keys: along the lane, or to the nearest cell in the one above or below. */
function walk(dx: number, dy: number) {
  const here = picked ? bubbles.get(picked) : undefined;
  if (!here) return;
  const next = on.lanes[on.lanes.findIndex((l) => l.name === here.lane) + dy];
  if (!next) return;
  // Along a lane it goes round, as the lane does.
  const ahead = (b: Bubble) => (dy ? Math.abs(along(b.x - here.x, 0, on.round)) : (((b.x - here.x) * dx) % on.round + on.round) % on.round);
  const best = [...bubbles.values()].filter((b) => b !== here && b.lane === next.name).sort((a, b) => ahead(a) - ahead(b))[0];
  if (best) { hold(next.name, 6000); choose(best.key); }
}
addEventListener("resize", lay);
window.addEventListener("keydown", (e) => {
  if (e.metaKey || e.ctrlKey || e.altKey || card.open || logBox.open || (e.target instanceof Element && e.target.closest("input, select, textarea, .rb-pal"))) return;
  const go = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
  if (go) { e.preventDefault(); if (e.target instanceof HTMLElement) e.target.blur(); walk(go[0]!, go[1]!); }
  if (e.key === "f") full();
  if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); dive(); }
  if (e.key === "Escape" && (view.area || view.level || view.high)) { Object.assign(view, { high: false, area: null, level: null }); lay(); }
});
const state = () => ({ sample: made, view: { ...view }, font: font.name, picked, look: { ...look }, lanes: on.lanes.map((l) => ({ name: l.name, drift: Math.round(lane(l.name).drift), held: still === l.name })), waiting: shown().map((i) => ({ id: i.d.id, area: i.d.area, level: i.d.level, press: Number(i.press.toFixed(3)), because: i.because })), bubbles: [...bubbles.values()].map((b) => { const p = sim.at(b.slot); return { key: b.key, x: Math.round(p.x), y: Math.round(p.y), r: Math.round(p.r) }; }) });
// An agent may read the muck and move the view. Only a person's own hands steer.
addCommands([
  { name: "muck_state", title: "What is in the muck", group: "Muck", description: "What waits for the person, most pressing first, and where each cell is.", annotations: { readOnlyHint: true }, execute: state },
  { name: "muck_dive", title: "Dive into the one picked", group: "Muck", keys: "Enter", description: "Opens the picked decision for the person to answer.", execute: dive },
  { name: "muck_log", title: "What I steered", group: "Muck", description: "Opens the list of answers and rules, each with Undo.", execute: () => openLog(logBox, muck, act) },
  { name: "muck_full", title: "Full screen", group: "Look", keys: "F", description: "Fills the screen, or goes back to the window.", execute: full },
  { name: "muck_high", title: "Big picture: one cell for each quest", group: "Look", description: "Shows one cell for each quest.", execute: () => { Object.assign(view, { high: true, area: null }); lay(); } },
  { name: "muck_all", title: "Every decision", group: "Look", keys: "Esc", description: "Shows every decision, across all quests and levels.", execute: () => { Object.assign(view, { high: false, area: null, level: null }); lay(); } },
]);
mountPalette();
declare global { interface Window { bubblingMuck: { state: typeof state } } }
window.bubblingMuck = { state };

await useFont(font);
if (!made) { await look_again(); setInterval(() => void look_again(), 1500); }
setInterval(() => { muck = read(log, Date.now()); if (!card.open) lay(); }, 60_000);
lay();
settled = true;
Object.assign(look, to);
new ResizeObserver(lay).observe(dock);
requestAnimationFrame(frame);
