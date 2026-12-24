// The page flow.ts serves: the stage (this screen in front, where its buttons lead behind), its words, and the map.
import type { FlowData, Kind, Saved, StopData, Word } from "./flow.ts";

type Attrs = Record<string, string | number | boolean | ((e: Event) => void)>;
function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Attrs = {}, ...kids: (Node | string)[]): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (typeof v === "function") e.addEventListener(k, v);
    else if (typeof v === "boolean") e.toggleAttribute(k, v);
    else e.setAttribute(k, String(v));
  }
  e.append(...kids);
  return e;
}
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;
const post = (url: string, body: unknown = {}) => fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });

const flow: FlowData = await (await fetch("/flow.json")).json();
const { stops } = flow, byId = new Map(stops.map((s) => [s.id, s]));
document.title = flow.title;

// what you ticked, where you were and the size you look at, for the next visit
const KEY = `flow:${flow.title}`;
interface Kept { done: string[]; at: string; kind: Kind }
const isKept = (v: unknown): v is Kept => typeof v === "object" && v !== null && "done" in v && Array.isArray(v.done) && "at" in v && typeof v.at === "string" && "kind" in v && (v.kind === "phone" || v.kind === "desktop");
const old: unknown = (() => { try { return JSON.parse(localStorage.getItem(KEY) ?? "null"); } catch { return null; } })();
const kept: Kept = isKept(old) ? old : { done: [], at: "", kind: "desktop" };
const done = new Set(kept.done);
const keep = () => localStorage.setItem(KEY, JSON.stringify({ done: [...done], at: at.id, kind }));

const asked = byId.get(location.hash.slice(1));
let kind: Kind = kept.kind, at: StopData = asked ?? byId.get(kept.at) ?? stops[0]!, trail: string[] = [];

const src = (s: StopData) => { const p = s.pics[kind]; return p ? `/shot/${s.id}-${kind}.jpg?t=${p.at}` : null; };
const picture = (s: StopData, lazy = true) => { const u = src(s); return u ? el("img", { src: u, alt: "", ...(lazy && { loading: "lazy" }) }) : el("span", { class: "none" }, s.canShoot ? "No picture yet" : "No picture: words only"); };

// ---- the squint: a picture shrunk until only its shapes, colours and crowding are left ----
interface Squint { small: HTMLCanvasElement; colours: string[]; busy: number }
const squints = new Map<string, Promise<Squint>>();
function squint(url: string): Promise<Squint> {
  const had = squints.get(url);
  if (had) return had;
  const made = (async () => {
    const pic = await createImageBitmap(await (await fetch(url)).blob());
    const draw = (w: number) => { const c = el("canvas", { width: w, height: Math.round(w * pic.height / pic.width) }), g = c.getContext("2d", { willReadFrequently: true })!; g.imageSmoothingQuality = "high"; g.drawImage(pic, 0, 0, c.width, c.height); return { c, px: g.getImageData(0, 0, c.width, c.height).data }; };
    const small = draw(kind === "phone" ? 18 : 36), { c, px } = draw(160), w = c.width;
    const light = (i: number) => 0.3 * px[i]! + 0.59 * px[i + 1]! + 0.11 * px[i + 2]!;
    let edges = 0, n = 0;
    const seen = new Map<number, [number, number, number, number]>();
    for (let i = 0; i < px.length; i += 4) {
      const x = i / 4 % w;
      if (x < w - 1 && i + w * 4 < px.length) { edges += Math.abs(light(i) - light(i + 4)) + Math.abs(light(i) - light(i + w * 4)); n++; }
      const k = (px[i]! >> 5) << 6 | (px[i + 1]! >> 5) << 3 | px[i + 2]! >> 5, s = seen.get(k) ?? [0, 0, 0, 0];
      seen.set(k, [s[0] + 1, s[1] + px[i]!, s[2] + px[i + 1]!, s[3] + px[i + 2]!]);
    }
    const colours = [...seen.values()].sort((a, b) => b[0] - a[0]).slice(0, 6).map(([m, r, g, b]) => `rgb(${Math.round(r / m)},${Math.round(g / m)},${Math.round(b / m)})`);
    pic.close();
    return { small: small.c, colours, busy: edges / Math.max(1, n) };
  })();
  squints.set(url, made);
  return made;
}
/** The share of the app's other screens this one is busier than, 0 to 100. */
async function busier(s: StopData): Promise<number> {
  const all = await Promise.all(stops.flatMap((o) => src(o) ?? []).map(async (u) => ({ u, b: (await squint(u)).busy })));
  const mine = all.find((a) => a.u === src(s))?.b ?? 0;
  return Math.round(100 * all.filter((a) => a.b < mine).length / Math.max(1, all.length - 1));
}

// ---- the stage ----
const crumbs = el("nav", { class: "crumbs", "aria-label": "How you got here" }), stack = el("div", { class: "stack" }), read = el("div", { class: "read" });
function drawStage() {
  crumbs.replaceChildren(...trail.slice(-4).flatMap((id, i, all) => [el("button", { click: () => { trail = trail.slice(0, trail.length - all.length + i); go(id, false); } }, byId.get(id)?.name ?? id), "›"]), el("strong", {}, at.name));
  const W = stack.clientWidth, H = stack.clientHeight, exits = (at.to ?? []).flatMap((t) => { const s = byId.get(t.id); return s ? [{ ...t, s }] : []; });
  const phone = kind === "phone", ratio = phone ? 390 / 844 : 16 / 9;
  // in front: as big as fits, leaving the right side for the windows behind
  const fw = Math.min(W * (exits.length ? 0.66 : 0.96), (H - 27) * ratio), fh = fw / ratio + 27;
  const front = el("a", { class: "win front", ...(src(at) && { href: src(at)!, target: "_blank" }), title: "Open the picture full size", style: `left:0;bottom:0;width:${fw}px;height:${fh}px;color:inherit;text-decoration:none` }, el("span", { class: "bar" }, at.name), picture(at, false));
  // behind: every button's screen, each offset so its title bar shows
  const tw = phone ? Math.min(W * 0.3, 250) : W * 0.42, n = exits.length, step = n > 1 ? Math.min(phone ? 70 : 92, Math.max(29, (H - 150) / (n - 1))) : 0;
  const left = Math.min(W - tw - 12, fw + (phone ? 26 : -W * 0.07)), th = Math.max(130, Math.min(tw / ratio + 27, H - 12));
  const tiles = exits.map((t, i) => {
    const top = 12 + i * step, slide = n > 1 ? (W - tw - 12 - left) * i / (n - 1) : 0;
    return el("button", { class: `win tile${t.s.to?.length ? " deeper" : ""}`, title: t.s.why, click: () => go(t.id), style: `left:${left + slide}px;top:${top}px;width:${tw}px;height:${Math.min(th, H - top)}px;z-index:${i + 1}` },
      el("span", { class: "bar", style: `padding-left:${Math.max(10, fw - left - slide + 10)}px` }, t.say, ...(t.say === t.s.name ? [] : [el("small", {}, t.s.name)])), picture(t.s));
  });
  stack.replaceChildren(...tiles, front);
  void drawRead(at);
}
async function drawRead(s: StopData) {
  const url = src(s), seen = s.pics[kind]?.seen;
  const again = el("button", { hidden: !s.canShoot, click: () => void retake(s, again) }, url ? "Take new pictures" : "Take pictures");
  read.replaceChildren(again);
  if (!url) return;
  const [q, more] = await Promise.all([squint(url), busier(s)]);
  if (at !== s) return;
  q.small.title = "The squint: what is left when you can't read it";
  read.replaceChildren(q.small, el("span", { class: "sw", title: "Its main colours" }, ...q.colours.map((c) => el("i", { style: `background:${c}` }))),
    el("span", {}, el("strong", {}, `Busier than ${more}%`), el("span", { class: "muted" }, " of the screens here")), ...(seen ? [el("span", { class: "muted" }, `${count(seen.words, "word")} and ${count(seen.buttons, "button")} in view`)] : []), again);
}
async function retake(s: StopData, b: HTMLButtonElement) {
  b.disabled = true; b.textContent = "Looking (about 30 s)";
  const got: { no: string } | { stop: StopData } = await (await post(`/shoot/${s.id}`)).json().catch(() => ({ no: "The editor stopped answering" }));
  if ("no" in got) { b.disabled = false; b.textContent = `Didn't work: ${got.no}. Try again`; return; }
  s.pics = got.stop.pics;
  if (at === s) drawStage();
}

// ---- the words ----
const words = el("main", { class: "words" }), sections = new Map<string, HTMLElement>(), filled = new Map<string, Promise<void>>();
const left = el("span", { class: "done" });
const drawDone = () => { left.textContent = `${done.size} of ${stops.length} screens done`; };

function lineBox(w: Word): HTMLElement {
  let saved = w.text, timer = 0;
  const first = w.text, id = `w-${w.key}`, note = el("div", { class: "note", role: "status" });
  const all = el("input", { type: "checkbox" }), box = el("textarea", { id, rows: 1, spellcheck: "true" });
  box.value = w.text;
  const row = el("div", { class: `line${w.inside ? " in" : ""}`, "data-key": w.key }, el("label", { class: "l", for: id }, w.label), box, note);
  const twins = () => (w.twins ? [el("label", {}, all, `Change the same words in ${count(w.twins, "other place")} too`)] : []);
  const save = async () => {
    clearTimeout(timer);
    const now = box.value;
    if (now === saved) return;
    const got: Saved = await (await post("/save", { key: w.key, was: saved, now, everywhere: all.checked })).json().catch((): Saved => ({ ok: false, no: "Not saved: the editor stopped answering. Your words are still here." }));
    if (!got.ok) { note.replaceChildren(el("span", { class: "no" }, got.no)); return; }
    saved = now.trim();
    row.classList.toggle("edited", saved !== first);
    note.replaceChildren(got.places > 1 ? `Saved in ${got.places} places` : "Saved", ...(saved === first ? [] : [el("button", { click: () => { box.value = first; void save(); } }, "Put back")]), ...twins());
  };
  box.addEventListener("focus", () => { if (!note.childNodes.length) note.replaceChildren(...twins()); });
  box.addEventListener("input", () => { clearTimeout(timer); timer = window.setTimeout(save, 900); });
  box.addEventListener("blur", () => void save());
  return row;
}
function fill(s: StopData): Promise<void> {
  const had = filled.get(s.id);
  if (had) return had;
  const made = (async () => {
    const list: Word[] = await (await fetch(`/words/${s.id}`)).json(), body = sections.get(s.id)!.querySelector<HTMLElement>(".lines")!;
    body.replaceChildren(...(list.length ? list.map(lineBox) : [el("p", { class: "muted" }, "No words of its own.")]));
    body.style.minHeight = "";
  })();
  filled.set(s.id, made);
  made.catch(() => filled.delete(s.id));
  return made;
}
let part = "";
for (const s of stops) {
  const tick = el("input", { type: "checkbox", checked: done.has(s.id), change: () => { if (tick.checked) done.add(s.id); else done.delete(s.id); drawDone(); keep(); } });
  const sec = el("section", { "data-id": s.id }, ...(s.part !== part ? [el("p", { class: "part" }, s.part)] : []),
    el("div", { class: "head" }, el("h2", {}, s.name), el("label", { class: "tick" }, tick, "Done")), el("p", { class: "why" }, `${s.why} ${count(s.lines, "line")}.`), el("div", { class: "lines", style: `min-height:${s.lines * 72}px` }));
  part = s.part;
  sections.set(s.id, sec);
  words.append(sec);
}

let going = false;
/** Stands on a screen: its picture in front, its words at the top. */
async function go(id: string, step = true, key?: string) {
  const s = byId.get(id);
  if (!s) return;
  if (step && s !== at) trail.push(at.id);
  at = s; going = true;
  show("walk"); drawStage(); keep();
  history.replaceState(null, "", `#${id}`);
  await fill(s);
  const row = key ? [...sections.get(id)!.querySelectorAll<HTMLElement>(".line")].find((l) => l.dataset.key === key) : undefined;
  (row ?? sections.get(id)!).scrollIntoView({ block: row ? "center" : "start" });
  if (row) { row.classList.add("hit"); setTimeout(() => row.classList.remove("hit"), 2500); }
  setTimeout(() => { going = false; }, 250);
}
words.addEventListener("scroll", () => {
  if (going) return;
  const line = words.getBoundingClientRect().top + words.clientHeight * 0.3;
  const now = stops.findLast((s) => sections.get(s.id)!.getBoundingClientRect().top <= line);
  if (now && now !== at) { at = now; trail = []; drawStage(); keep(); history.replaceState(null, "", `#${now.id}`); }
}, { passive: true });

// ---- the map ----
const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg"), cols = el("div", { class: "cols" }), map = el("div", { class: "map", hidden: true }, cols);
function drawMap() {
  map.classList.toggle("phone", kind === "phone");
  const deep = [...new Set(stops.map((s) => s.depth))].sort((a, b) => (a ?? 99) - (b ?? 99)), nodes = new Map<string, HTMLElement>();
  cols.replaceChildren(svg, ...deep.map((d) => el("div", { class: "col" }, el("h2", {}, d === null ? "No button leads here" : d === 0 ? "The front" : `${count(d, "press").replace("presss", "presses")} in`),
    ...stops.filter((s) => s.depth === d).map((s) => {
      const b = el("button", { class: "node", title: s.why, click: () => { trail = []; void go(s.id, false); }, mouseenter: () => light(s), mouseleave: () => light(null), focus: () => light(s) }, picture(s), el("b", {}, s.name), el("small", {}, `${count(s.lines, "line")}, ${count(s.to?.length ?? 0, "way")} on`));
      nodes.set(s.id, b);
      return b;
    }))));
  svg.setAttribute("width", String(cols.scrollWidth)); svg.setAttribute("height", String(cols.scrollHeight));
  const box = cols.getBoundingClientRect();
  const lines = stops.flatMap((s) => (s.to ?? []).flatMap((t) => {
    const a = nodes.get(s.id)?.getBoundingClientRect(), b = nodes.get(t.id)?.getBoundingClientRect();
    if (!a || !b) return [];
    const back = b.left <= a.left, x1 = (back ? a.left : a.right) - box.left, x2 = (back ? b.right : b.left) - box.left, y1 = a.top - box.top + 40, y2 = b.top - box.top + 40, bend = back ? -40 : 40;
    const p = document.createElementNS("http://www.w3.org/2000/svg", "path");
    p.setAttribute("d", `M${x1} ${y1}C${x1 + bend} ${y1} ${x2 - bend} ${y2} ${x2} ${y2}`);
    p.style.opacity = back ? "0" : "1"; // the ways back only show for the screen you point at
    return [{ from: s.id, to: t.id, p, back }];
  }));
  svg.replaceChildren(...lines.map((l) => l.p));
  const light = (s: StopData | null) => {
    const near = new Set(s ? [s.id, ...(s.to ?? []).map((t) => t.id)] : []);
    for (const [id, n] of nodes) { n.classList.toggle("lit", near.has(id)); n.classList.toggle("off", !!s && !near.has(id)); }
    for (const l of lines) { const on = l.from === s?.id; l.p.classList.toggle("lit", on); l.p.style.opacity = on ? "1" : s || l.back ? "0" : "1"; }
  };
}

// ---- the bar on top ----
const walk = el("div", { class: "walk" }, el("div", { class: "stage" }, crumbs, stack, read), words);
const views = { walk: el("button", { click: () => show("walk") }, "Walk"), map: el("button", { click: () => show("map") }, "Map") };
const sizes = { desktop: el("button", { click: () => size("desktop") }, "Computer"), phone: el("button", { click: () => size("phone") }, "Phone") };
function show(v: "walk" | "map") {
  walk.hidden = v !== "walk"; map.hidden = v !== "map";
  for (const [k, b] of Object.entries(views)) b.setAttribute("aria-pressed", String(k === v));
  if (v === "map") drawMap();
}
function size(k: Kind) {
  kind = k;
  for (const [n, b] of Object.entries(sizes)) b.setAttribute("aria-pressed", String(n === k));
  drawStage(); keep();
  if (!map.hidden) drawMap();
}
const hits = el("div", { class: "hits", hidden: true });
const find = el("input", { type: "search", placeholder: "Find words", "aria-label": "Find words", input: async () => {
  const q = find.value, got: { total: number; hits: { stop: string; key: string; text: string }[] } = await (await fetch(`/find?q=${encodeURIComponent(q)}`)).json();
  if (q !== find.value) return;
  hits.hidden = q.length < 2;
  hits.replaceChildren(el("small", {}, got.total > got.hits.length ? `The first ${got.hits.length} of ${got.total}` : count(got.total, "line")),
    ...got.hits.map((h) => el("button", { click: () => { hits.hidden = true; trail = []; void go(h.stop, false, h.key); } }, h.text.slice(0, 120), el("small", {}, byId.get(h.stop)?.name ?? ""))));
} });
document.addEventListener("keydown", (e) => { if (e.key === "Escape") hits.hidden = true; });
document.addEventListener("click", (e) => { if (e.target instanceof Node && !hits.contains(e.target) && e.target !== find) hits.hidden = true; });
document.querySelector("#app")!.append(el("header", { class: "top" }, el("h1", {}, flow.title), el("div", { class: "set" }, views.walk, views.map), el("div", { class: "set" }, sizes.desktop, sizes.phone), el("div", { class: "find" }, find, hits), left), walk, map);
drawDone(); show("walk"); size(kind);
new ResizeObserver(() => drawStage()).observe(stack);
const near = new IntersectionObserver((seen) => { for (const e of seen) if (e.isIntersecting && e.target instanceof HTMLElement) { const s = byId.get(e.target.dataset.id ?? ""); if (s) void fill(s); } }, { root: words, rootMargin: "1200px" });
for (const s of sections.values()) near.observe(s);
void go(at.id, false);
