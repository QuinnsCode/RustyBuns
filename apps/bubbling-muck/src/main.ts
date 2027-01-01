// The page: reads the muck, gives each waiting decision a cell in its quest's stream, and lets the Blood physics move them.
// On `bun run dev` the muck is the file on your disk. A built page (or ?sample) has a made-up one and saves nothing.
import { addCommands, buttonCommand, type Command, type Via } from "@rustybuns/util/commands";
import { arr, obj, str } from "@rustybuns/util/guard";
import { esc } from "@rustybuns/util";
import { getJson } from "@rustybuns/util/http";
import { mountPalette } from "@rustybuns/util/palette";
import { Steps } from "@rustybuns/util/steps";
import { el, openCard, openLog } from "./card.ts";
import { FONTS, savedFont, useFont } from "./fonts.ts";
import { along, place, sphere, type Eye, type Look, type Sphere, type Want } from "./lay.ts";
import { happened, inWords, LEVELS, read, type Act, type Happened, type Item, type Level, type Muck } from "./muck.ts";
import { sample } from "./sample.ts";
import { loadSim, MOST, WIDE } from "./sim.ts";
import { picture, sketch } from "./draw.ts";
import { storm, type Puff } from "./storm.ts";
import wasmUrl from "./sim.wasm?url";

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T;
const pool = $("pool"), dock = $("dock"), card = $<HTMLDialogElement>("card"), logBox = $<HTMLDialogElement>("log");
/** A build carries the physics inside itself, and a page that may not fetch can still read it. */
const wasm = wasmUrl.startsWith("data:") ? Uint8Array.from(atob(wasmUrl.slice(wasmUrl.indexOf(",") + 1)), (c) => c.charCodeAt(0)) : await (await fetch(wasmUrl)).arrayBuffer();
const sim = await loadSim(wasm), sky = storm($<HTMLCanvasElement>("storm"));
document.body.classList.toggle("flat", !sky);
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

const view: { high: boolean; rows: boolean; area: string | null; level: Level | null } = { high: false, rows: false, area: null, level: null };
let font = savedFont();
/** The one the strip at the bottom tells you about. */
let picked: string | null = null, on: Sphere = { cells: new Map(), lanes: [], titles: [], round: 1, tall: 0 }, gone: { x: number; y: number } | null = null, radius = 600, eye: Eye = { w: 700, h: 300, radius: 600 }, swirl = 0;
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

interface Bubble { key: string; slot: number; el: HTMLButtonElement; item: Item | null; cold: boolean; near: number; full: number; see: { x: number; y: number; size: number }; heat: number; seed: number; tall: number; lane: string; at: number; r: number; x: number; y: number; home: number; label: string }
const bubbles = new Map<string, Bubble>();
const free = Array.from({ length: MOST }, (_, i) => MOST - 1 - i);
let settled = false, W = innerWidth, H = innerHeight, mid = 300, head = 60, floor = 600, even = false, hidden = 0;

const waiting = () => muck.items.filter((i) => i.state === "waiting");
const areas = () => [...new Set(log.flatMap((h) => (h.do === "add" ? [h.d.area] : [])))];
const shown = () => waiting().filter((i) => (!view.area || i.d.area === view.area) && (!view.level || i.d.level === view.level));

/** Looks another way: every button, key and command that changes the view comes through here. */
const see = (next: Partial<typeof view>) => { Object.assign(view, next); lay(); };

/** Half the width a question needs to stand in two or three lines. A long one makes a long cloud, a short one a small puff. */
const span = (q: string, fork: boolean, answers: number) => Math.max(66, answers * 33 + 10, Math.min(112, (Math.max(11, q.length / 2.5) * 7.4) / 2 + 24)) * (fork ? 1.22 : 1);

interface Shown extends Want { label: string; item: Item | null; sub?: string }
function wants(): Shown[] {
  if (view.high) return areas().flatMap((a): Shown[] => {
    const its = waiting().filter((i) => i.d.area === a && (!view.level || i.d.level === view.level));
    return its[0] ? [{ key: `quest:${a}`, label: `${a} ${its.length}`, item: null, half: 170, fork: its.some((i) => i.fork), press: its.reduce((n, i) => n + i.press, 0), cold: false, row: "", sub: its[0].d.short }] : [];
  });
  const one = (i: Item, cold: boolean): Shown => ({ key: i.d.id, label: i.d.q, item: i, half: span(i.d.q, i.fork && !cold, i.d.options.length), fork: i.fork && !cold, press: cold ? 0 : i.press, cold, row: view.area ? i.d.level : i.d.area, ...(cold && i.d.after ? { after: i.d.after.id } : {}) });
  return [...shown().map((i) => one(i, false)), ...muck.items.filter((i) => i.state === "behind").map((i) => one(i, true))];
}
/** The rows from the top: the levels of one quest, or the quests, hardest pressing first when you open the page. After that
 * each keeps its height, so you can find it again. */
let order: string[] = [];
const rowsOf = (all: Shown[]) => { if (view.area) return LEVELS; order = [...new Set([...order, ...all.flatMap((w) => (w.cold ? [] : [w.row]))])]; return order; };
/** Turns you back to the front: the top of the wall, where what presses most is. */
let facing = "", measured = false;
function face() { flow.clear(); to.yaw = Math.round(look.yaw / (2 * Math.PI)) * 2 * Math.PI; to.pitch = 0; turn(0, -Math.max(0, on.tall / 2 - (mid - head) * .78) / radius); }

/** Gives every card a size and a place to want. The physics takes it from there. */
function lay() {
  W = innerWidth; H = innerHeight;
  head = document.querySelector("header")!.getBoundingClientRect().bottom;
  floor = H - dock.offsetHeight;
  const all = wants();
  radius = Math.max(1000, Math.min(1400, W * .56));
  mid = (head + floor) / 2;
  pool.style.setProperty("--mid", `${mid}px`);
  eye = { w: Math.max(400, W * .8), h: (floor - head) * .95, radius };
  on = sphere(all, rowsOf(all), { radius, tall: Math.max(700, H * 1.15), line: view.high ? 130 : 100, columns: !view.rows && !view.high });
  const now = JSON.stringify(view);
  if (now !== facing) { facing = now; face(); }
  const list = all.filter((w) => on.cells.has(w.key)).slice(0, MOST), keep = new Set(list.map((w) => w.key)), most = Math.max(.01, ...all.map((w) => w.press));
  hidden = all.filter((w) => !w.cold && !keep.has(w.key)).length;
  for (const b of [...bubbles.values()]) if (!keep.has(b.key)) drop(b);
  for (const w of list) {
    const { lane: row, at, y: home, r } = on.cells.get(w.key)!, slid = lane(row).drift, x = along(at, on.columns ? 0 : slid, on.round), y = home + (on.columns ? slid : 0);
    let b = bubbles.get(w.key);
    if (!b) {
      const slot = free.pop();
      if (slot === undefined) break;
      b = { key: w.key, slot, el: el("button", { type: "button", className: "b" }), item: null, cold: false, near: 0, full: 0, see: { x: 0, y: 0, size: 0 }, heat: 0, seed: Math.random(), tall: 35, lane: row, at, r, x, y, home: y, label: "" };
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
    Object.assign(b, { item: w.item, cold: w.cold, lane: row, at, r, x, y, home, label: w.label });
    b.el.replaceChildren(el("span", {}, w.label), ...(w.sub ? [el("span", { className: "sub" }, w.sub)] : []), ...(w.item ? [minis(w.item), ...(w.item.because[0] && !w.cold ? [el("small", { className: "due" }, w.item.because[0])] : [])] : []));
    b.el.classList.toggle("cold", w.cold);
    b.el.classList.toggle("fork", w.fork);
    b.el.classList.toggle("quest", !w.item);
    // What presses hard glows, and forks always do.
    b.heat = w.cold ? 0 : Math.max(w.fork ? .55 : 0, Math.min(1, (w.press / most - .5) / .5));
    b.tall = view.high ? 62 : w.fork ? 54 : 48;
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
  // Each quest's name is over its column, or over its band wherever you look.
  titles = on.titles.map((t) => ({ el: el("span", { className: "title" }, t.name), x: t.x, y: t.y }));
  for (const o of titles) { o.el.ariaHidden = "true"; pool.append(o.el); }
  words(); peek();
  for (const o of bubbles.values()) o.el.classList.toggle("on", o.key === picked);
  // The strip along the bottom is empty until now, so the first time the room was measured too tall: once more.
  if (!measured) { measured = true; facing = ""; lay(); }
}
let titles: { el: HTMLElement; x: number | undefined; y: number }[] = [];
let rest: ReturnType<typeof setTimeout> | undefined;
function choose(key: string) {
  const b = bubbles.get(key);
  if (!b) return;
  picked = key; mind.card = true; peek();
  for (const o of bubbles.values()) o.el.classList.toggle("on", o === b);
  // One that is off to the side: turn until it is in front of you.
  const away = along(b.x - to.yaw * radius, 0, on.round) / radius, up = b.y / radius - to.pitch;
  if (Math.abs(away) * radius > eye.w * .6 || Math.abs(up) * radius > eye.h * .5) turn(away, up);
}
/** The strip along the bottom: what you point at, told in full. Click it, tap it or press Enter to dive in. */
function peek() {
  const b = picked ? bubbles.get(picked) : undefined, i = b?.item, box = $("peek");
  box.hidden = !b;
  if (!b) return;
  const its = i ? [] : waiting().filter((x) => b.key === `quest:${x.d.area}`), up = b.cold ? muck.items.find((x) => x.d.id === i?.d.after?.id) : undefined;
  box.replaceChildren(
    el("span", { className: "what" }, el("small", {}, i ? [i.d.area, i.d.level, up ? `opens after "${up.d.short}"` : i.because[0]].filter(Boolean).join(" / ") : `${its.length} waiting`), el("b", {}, i ? i.d.q : b.key.slice(6)), ...(i?.d.why ? [el("small", { className: "more" }, i.d.why)] : [])),
    el("span", { className: "picks" }, ...(i ? [minis(i)] : its.slice(0, 6).map((x) => el("span", { className: x.fork ? "lean" : "" }, x.d.short)))),
    el("span", { className: "dive" }, "Dive in", el("kbd", {}, "Enter")));
}
/** What you will see when you dive in, in little: every answer as its picture or its words, the one the agent leans to in amber. */
const minis = (i: Item) => el("i", { className: "minis" }, ...i.d.options.map((o) => {
  const drawn = o.draw ?? sketch(o.s);
  return el("i", { className: o.k === i.d.pick ? "mini lean" : "mini" }, o.img ? el("img", { src: o.img, alt: "", loading: "lazy", referrerPolicy: "no-referrer" }) : drawn ? picture(drawn) : null, el("small", {}, o.s));
}));
/** Gives `b` its size. */
function aim(b: Bubble) {
  const s = b.el.style;
  s.width = `${b.r * 2 * WIDE}px`; s.height = `${b.tall * 2}px`; s.margin = `${-b.tall}px 0 0 ${-b.r * WIDE}px`;
}
/** Carries every lane along, and turns your head. */
function drift(dt: number, now: number) {
  const k = 1 - Math.exp(-dt * 7);
  look.yaw += (to.yaw - look.yaw) * k; look.pitch += (to.pitch - look.pitch) * k;
  on.lanes.forEach((l, i) => {
    const f = lane(l.name), pace = 9 + (i * 7) % 13, go = card.open || logBox.open || calm.matches || still === l.name ? 0 : l.full ? -pace : (on.columns ? .45 : 1) * pace * Math.cos(now / 9000 + i);
    f.v += (go - f.v) * Math.min(1, dt * 2.5); f.drift += f.v * dt;
    for (const b of bubbles.values()) {
      if (b.lane !== l.name) continue;
      // A column goes slowly up and down, a lane from side to side.
      const x = along(b.at, on.columns ? 0 : f.drift, on.round);
      b.y = b.home + (on.columns ? f.drift : 0);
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
const css = (p: { x: number; y: number; size: number }) => `translate(${p.x}px, ${p.y}px) scale(${p.size})`;
/** Puts `e` where you see it. Its words fade out before they are too small to read. */
function show(e: HTMLElement, p: { x: number; y: number; size: number }, near: number, under = 1) {
  const clear = Math.max(0, Math.min(1, (p.size - .3) * 4)) * under;
  e.style.visibility = clear ? "" : "hidden";
  if (!clear) return;
  e.style.transform = css(p);
  e.style.opacity = String(clear * (.62 + .38 * near));
  e.style.zIndex = String(Math.round(p.size * 100));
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
const bursts: { b: Bubble; born: number }[] = [];
/** The pop: the cloud blows apart and is gone, and the ones beside it give a little before they close in. */
function pop(b: Bubble) {
  if (calm.matches) return;
  const ghost = b.el.cloneNode(true);
  bursts.push({ b, born: performance.now() });
  if (!(ghost instanceof HTMLElement)) return;
  const seen = b.see, big = (k: number) => css({ ...seen, size: seen.size * k });
  ghost.inert = true;
  pool.append(ghost);
  ghost.animate([{ transform: big(1), opacity: 1 }, { transform: big(1.18), opacity: 0 }], { duration: 260, easing: "ease-out" }).onfinish = () => ghost.remove();
  for (const o of bubbles.values()) if (o.lane === b.lane) { const dx = o.x - b.x, dy = on.columns ? o.y - b.y : 0, far = Math.hypot(dx, dy) || 1, hard = 260 * Math.exp(-far / 260); sim.kick(o.slot, (dx / far) * hard, (dy / far) * hard); }
}
function open(i: Item, from?: { x: number; y: number }) {
  openCard(card, i, { muck, act, say: made ? "Sample decisions. Nothing here is saved or sent." : "Saved on this computer. Agents hear it from `bun run muck wait` or `answers`.", ...(from ? { from } : {}) });
}
function press(b: Bubble) {
  if (!b.item) return see({ high: false, area: b.key.slice(6) });
  choose(b.key);
  enter(b.item, sim.at(b.slot));
}
/** Opens a decision, or the one it waits behind. */
function enter(i: Item, from?: { x: number; y: number }) {
  const up = i.state === "behind" ? muck.items.find((x) => x.d.id === i.d.after?.id) : i;
  if (up) open(up, from);
}
function dive() { const b = picked && bubbles.get(picked); if (b) press(b); }
const undo = (id: string) => void act({ do: "undo", id, at: Date.now() });
let toastT: ReturnType<typeof setTimeout> | undefined;
function toast(words: string, id: string | null) {
  const t = $("toast");
  t.replaceChildren(words, ...(id ? [el("button", { type: "button", textContent: "Undo", onclick: () => undo(id) })] : []));
  t.hidden = false;
  clearTimeout(toastT);
  toastT = setTimeout(() => { t.hidden = true; }, 7000);
}

const capital = (s: string) => `${s[0]!.toUpperCase()}${s.slice(1)}`;
/** A command for each quest. They come and go with the quests. */
let questsNow = "", dropQuests = () => {};
function questCommands() {
  const all = areas(), now = JSON.stringify(all);
  if (now === questsNow) return;
  questsNow = now;
  dropQuests();
  const used = new Set<string>();
  dropQuests = addCommands([{ name: "muck_quest_all", title: "Quest: all of them", group: "Quests", description: "Shows every quest.", execute: () => see({ area: null }) }, ...all.map((area, i) => {
    let slug = area.toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_|_$/g, "");
    // Two quests may come out the same, or as nothing at all.
    if (!slug || slug === "all" || used.has(slug)) slug = `${slug || "quest"}_${i + 1}`;
    used.add(slug);
    return { name: `muck_quest_${slug}`, title: `Quest: ${area}`, group: "Quests", description: `Goes down through the quest "${area}", from direction to detail.`, execute: () => see({ area, high: false }) };
  })]);
}

function words() {
  const n = waiting().length, forks = waiting().filter((i) => i.fork).length;
  $("count").textContent = !n ? "" : forks ? `${forks} ${forks === 1 ? "fork" : "forks"} in the road. ${n - forks} small ones trickle after.` : `${n} small ones. No fork in the road.`;
  const row = (id: string, items: [string, boolean, Partial<typeof view>][]) => $(id).replaceChildren(...items.map(([textContent, on, next]) => { const b = el("button", { type: "button", textContent, onclick: () => see(next) }); b.setAttribute("aria-pressed", String(on)); return b; }));
  const inLevel = (l: Level | null) => waiting().filter((i) => (!view.area || i.d.area === view.area) && (!l || i.d.level === l)).length;
  row("height", [["Every decision", !view.high, { high: false }], ["Big picture", view.high, { high: !view.high, area: null }]]);
  $("rows").textContent = view.rows ? "Columns" : "Rows";
  $("rows").title = view.rows ? "Stand each quest up as a column" : "Lay each quest down as a row";
  row("levels", [["All levels", !view.level, { level: null }], ...LEVELS.map((l): [string, boolean, Partial<typeof view>] => [`${capital(l)} ${inLevel(l)}`, view.level === l, { level: view.level === l ? null : l }])]);
  row("areas", [["All quests", !view.area, { area: null }], ...areas().map((a): [string, boolean, Partial<typeof view>] => [a, view.area === a, { area: view.area === a ? null : a, high: false }])]);
  questCommands();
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
  attend(dt);
  while (steps.next()) sim.step();
  const t = calm.matches ? 40 : now / 1000;
  swirl = .3 + .16 * Math.sin(t * .07);
  for (const b of bubbles.values()) {
    const p = sim.at(b.slot);
    b.near += (clear(b) - b.near) * (1 - Math.exp(-dt * 5));
    // The one you are on gathers into a whole cloud, and comes apart again when you move on.
    b.full += ((b.key === picked ? 1 : 0) - b.full) * (1 - Math.exp(-dt * 6));
    // Each one floats by itself, a little nearer and a little further, like breath.
    const s = place(p.x + 7 * Math.sin(t * .31 + b.seed * 40), p.y + 5 * Math.sin(t * .23 + b.seed * 70), look, eye, swirl), breath = 1 + .045 * Math.sin(t * .4 + b.seed * 90);
    b.see = { ...s, size: (s.size * breath * Math.min(1, p.r / b.r)) / (1.16 - .16 * b.near) * (1 + .1 * b.full) };
    // Among columns it goes out of sight under the column's name, and always before the strip along the bottom.
    const y = b.see.y + mid, some = (v: number) => Math.max(0, Math.min(1, v));
    show(b.el, b.see, b.near, (on.columns ? some((y - head - 54) / 34) : 1) * some((floor + 6 - y) / 44));
  }
  for (const o of titles) {
    // A column's name stays at the top of the screen while its cards go by underneath.
    const p = place(o.x ?? look.yaw * radius, o.x === undefined ? o.y : Math.max(o.y + lane(o.el.textContent).drift, look.pitch * radius - (mid - head - 26) * 1.1), look, eye, o.x === undefined ? swirl : 0);
    show(o.el, o.x === undefined ? p : { ...p, size: Math.min(1, p.size * 1.7) }, 1);
    o.el.style.zIndex = "200";
  }
  // Smoke is slow: every second picture is enough.
  if (!sky || !(even = !even)) return;
  while (bursts[0] && now - bursts[0].born > 900) bursts.shift();
  const puff = (b: Bubble, burst: number): Puff => ({ x: b.see.x + W / 2, y: b.see.y + mid, w: b.r * WIDE * b.see.size, h: b.tall * b.see.size, heat: b.heat, near: b.near, full: b.full, cold: b.cold, seed: b.seed, burst });
  const puffs = [...bursts.map((o) => puff(o.b, Math.min(1, (now - o.born) / 900))), ...[...bubbles.values()].filter((b) => b.see.size > .06).map((b) => puff(b, 0))];
  sky.draw({ w: W, h: H, mid, radius, band: on.tall / 2 / radius, look, t, puffs });
}

// ---- starting up

const pick = $<HTMLSelectElement>("font");
for (const kind of new Set(FONTS.map((f) => f.kind))) pick.append(el("optgroup", { label: kind }, ...FONTS.filter((f) => f.kind === kind).map((f) => el("option", { value: f.name }, f.name))));
pick.value = font.name;
const fontCalled = (words: string) => { const w = words.trim().toLowerCase(); return FONTS.find((f) => f.name.toLowerCase() === w) ?? FONTS.find((f) => f.name.toLowerCase().includes(w)); };
async function wear(words: string) {
  const f = fontCalled(words);
  if (!f) throw new Error(`No font "${words}". There are: ${FONTS.map((x) => x.name).join(", ")}`);
  font = f; pick.value = f.name;
  await useFont(f);
  lay();
}
pick.onchange = () => void wear(pick.value);
$("peek").onclick = dive;
const full = () => void (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()).catch(() => toast("This browser keeps the page in its window.", null));
$("full").onclick = full;
const flip = () => see({ rows: !view.rows, high: false });
$("rows").onclick = flip;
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
  // Among columns: the nearest one that way.
  if (on.columns) {
    const off = (b: Bubble) => { const x = along(b.x - here.x, 0, on.round), y = b.y - here.y, ahead = x * dx + y * dy; return ahead > 20 ? ahead + 3 * Math.abs(x * dy + y * dx) : Infinity; };
    const to = [...bubbles.values()].filter((b) => off(b) < Infinity).sort((a, b) => off(a) - off(b))[0];
    if (to) { hold(to.lane, 6000); choose(to.key); }
    return;
  }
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
  if (e.key === "v") flip();
  if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) { e.preventDefault(); dive(); }
  if (e.key === "Escape" && (view.area || view.level || view.high)) see({ high: false, area: null, level: null });
});
const state = () => ({ sample: made, view: { ...view }, font: font.name, picked, look: { ...look }, lanes: on.lanes.map((l) => ({ name: l.name, drift: Math.round(lane(l.name).drift), held: still === l.name })), waiting: shown().map((i) => ({ id: i.d.id, area: i.d.area, level: i.d.level, press: Number(i.press.toFixed(3)), because: i.because })), bubbles: [...bubbles.values()].map((b) => { const p = sim.at(b.slot); return { key: b.key, x: Math.round(p.x), y: Math.round(p.y), r: Math.round(p.r) }; }) });

// ---- the menu (Cmd+K), which is also what an agent in the browser may call
//
// An agent may read the muck and move the view. Only a person's own press settles anything, or touches the card they have open.

/** For a person only. `agent: false` keeps it from WebMCP, but window.__commands reaches every command, so it also asks who pressed. */
const person = (c: Command): Command => ({
  ...c, agent: false,
  get title() { return c.title; },
  get palette() { return c.palette !== false; },
  execute: (args, via) => { if (via !== "palette") throw new Error("Only the person at the page can do this. Open the decision with muck_open, and they answer it."); return c.execute(args, via); },
});
/** An agent doesn't pull a card away from the person who is answering it. */
const unlessOpen = (via: Via) => { if (via === "agent" && card.open) throw new Error("The person has a decision open. Try again when they have closed it."); };
/** Presses a button of the open card, so it is in the menu only while that button can be pressed. */
const inCard = (name: string, title: string, button: string, description: string, keys?: string) => person(buttonCommand(`#card[open] ${button}`, { name, title, group: "This decision", description, ...(keys ? { keys } : {}) }));
const answer = (n: number) => {
  const tile = `.tile:nth-child(${n})`, c = inCard(`muck_answer_${n}`, `Answer ${n}`, `${tile}[aria-pressed=false]`, "Picks this answer. Nothing is settled until you steer.", String(n));
  return Object.defineProperty(c, "title", { get: () => [`Answer ${n}`, document.querySelector(`#card ${tile} b`)?.textContent].filter(Boolean).join(": ") });
};

/** The one you steered last. */
const lastSteered = () => muck.items.flatMap((i) => (i.steer ? [{ id: i.d.id, at: i.steer.at }] : [])).sort((a, b) => b.at - a.at)[0];
/** A waiting decision by its id, or the most pressing one with all these words in it. */
function called(words: string): Item | undefined {
  const all = muck.items.filter((i) => i.state === "waiting" || i.state === "behind"), parts = words.toLowerCase().split(/\s+/).filter(Boolean);
  return all.find((i) => i.d.id === words.trim()) ?? all.find((i) => { const has = `${i.d.id} ${i.d.area} ${i.d.short} ${i.d.q}`.toLowerCase(); return parts.length > 0 && parts.every((p) => has.includes(p)); });
}
const Which = obj({ decision: str(200, { min: 1 }) }), Face = obj({ font: str(60, { min: 1 }) });
const step = (dx: number, dy: number) => () => { walk(dx, dy); return { picked }; };

addCommands([
  ...[1, 2, 3, 4].map(answer),
  inCard("muck_steer_now", "Steer now", ".go:not(.rule)", "Settles this decision with your answer, this once.", "N"),
  inCard("muck_make_rule", "Make it a rule", ".go.rule", "Settles it, and tells agents not to ask again about ones like it.", "R"),
  inCard("muck_sink", "Sink it", ".acts .quiet", "Pushes this decision down for later.", "S"),
  inCard("muck_close", "Close the decision", ".x", "Closes it. What you wrote is kept.", "Esc"),

  { name: "muck_state", title: "What is in the muck", group: "Muck", description: "What waits for the person, most pressing first, and where each cell is.", annotations: { readOnlyHint: true }, execute: state },
  { name: "muck_open", title: "Open a decision", group: "Muck", ask: "Its id, or words from the question", description: "Opens one waiting decision for the person to answer, by its id or by words from it.",
    inputSchema: { type: "object", properties: { decision: { type: "string", description: "An id from muck_state, or words from the question" } }, required: ["decision"] },
    preview: (line) => { const i = called(line); return i ? { html: esc(i.d.q) } : { html: "Nothing waiting has those words", bad: true }; },
    execute: (args, via) => {
      unlessOpen(via);
      const { decision } = Which(args), i = called(decision), b = i && bubbles.get(i.d.id);
      if (!i) throw new Error(`Nothing waiting matches "${decision}". muck_state lists what waits.`);
      if (b) press(b); else enter(i);
      return { opened: i.d.id };
    } },
  { name: "muck_dive", title: "Dive into the one picked", group: "Muck", keys: "Enter", description: "Opens the picked decision for the person to answer.", execute: (_args, via) => { unlessOpen(via); dive(); } },
  { name: "muck_next", title: "Next card, down", group: "Muck", keys: "↓", description: "Picks the next card down. Answers with the one picked.", execute: step(0, 1) },
  { name: "muck_previous", title: "Previous card, up", group: "Muck", keys: "↑", description: "Picks the card above. Answers with the one picked.", execute: step(0, -1) },
  { name: "muck_right", title: "Card to the right", group: "Muck", keys: "→", description: "Picks the card to the right. Answers with the one picked.", execute: step(1, 0) },
  { name: "muck_left", title: "Card to the left", group: "Muck", keys: "←", description: "Picks the card to the left. Answers with the one picked.", execute: step(-1, 0) },
  { name: "muck_log", title: "What I steered", group: "Muck", description: "Opens the list of answers and rules, each with Undo.", execute: (_args, via) => { unlessOpen(via); if (!logBox.open) openLog(logBox, muck, act); } },
  person({ name: "muck_undo", title: "Undo the last one I steered", group: "Muck", description: "Takes back your last answer or rule. It waits on you again.", get palette() { return !!lastSteered(); }, execute: () => { const last = lastSteered(); logBox.close(); if (last) undo(last.id); } }),
  ...(made ? [] : [{ name: "muck_sample", title: "See one full of made-up decisions", group: "Muck", description: "Loads the sample muck. Nothing in it is saved or sent.", execute: (_args: unknown, via: Via) => { unlessOpen(via); location.assign("?sample"); } }]),

  { name: "muck_full", title: "Full screen", group: "Look", keys: "F", description: "Fills the screen, or goes back to the window.", execute: full },
  { name: "muck_rows", title: "Columns or rows", group: "Look", keys: "V", description: "Stands each quest up as a column, or lays it down as a row.", execute: flip },
  { name: "muck_high", title: "Big picture: one cell for each quest", group: "Look", description: "Shows one cell for each quest.", execute: () => see({ high: true, area: null }) },
  { name: "muck_all", title: "Every decision", group: "Look", keys: "Esc", description: "Shows every decision, across all quests and levels.", execute: () => see({ high: false, area: null, level: null }) },
  { name: "muck_font", title: "Change the font", group: "Look", ask: "A font's name, such as JetBrains Mono", description: "Sets the page in another open-license font.",
    inputSchema: { type: "object", properties: { font: { type: "string", enum: FONTS.map((f) => f.name) } }, required: ["font"] },
    preview: (line) => { const f = fontCalled(line); return f ? { html: esc(f.name) } : { html: "No font by that name", bad: true }; },
    execute: (args) => wear(Face(args).font) },
  { name: "muck_level_all", title: "Level: all of them", group: "Look", description: "Shows decisions of every level.", execute: () => see({ level: null }) },
  ...LEVELS.map((level) => ({ name: `muck_level_${level}`, title: `Level: ${capital(level)}`, group: "Look", description: `Shows only the ${level} decisions, across every quest in view.`, execute: () => see({ level }) })),
]);
mountPalette({ button: true, foot: "An agent in the browser can look and move the view. Only you can answer." });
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
