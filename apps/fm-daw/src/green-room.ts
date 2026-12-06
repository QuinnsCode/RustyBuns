// The Green Room: where a signed-in person lands on /door.html instead of the three-lane front door (src/front.ts,
// still there signed out and as "Full map", ?map=1). Every app in a column on the left, each a black button with its
// rune (src/runes.ts): Favorites (star any app), Recent (the last ten opened), then Learn, Studio and Event. Each
// section folds and moves (drag its head, or its arrows), and the column folds down to its buttons. That arrangement
// is kept on the account (/layout, src/green-room-layout.ts), so it follows the person to any device. In the middle:
// a way straight back into your studio and your last apps, Your realms (everything you've saved, as a crate of records
// you flick through), your next lesson, and friends who are on now. `qgreen` is the harness (test/green-room.test.ts).
import "./brand.css";
import "./studio/fonts.css";
import "./green-room.css";
import { eqosys, hub, type HubFriend } from "@rustybuns/util/eqosys";
import { getJson } from "@rustybuns/util/http";
import { addCommands } from "@rustybuns/util/commands";
import { mountPalette } from "@rustybuns/util/palette";
import { check, obj, str } from "@rustybuns/util/guard";
import { APP, EQOSYS, SIGN_IN_FROM } from "./account.ts";
import { SKIN } from "./guest-list.ts";
import { lessonsDone } from "./lessons-done.ts";
import { COURSE_PAGE, DOOR, LESSONS, PATHS, pathOf, savedHref, SECTORS, STUDIO_START, type PathId } from "./paths.ts";
import { appsIn, folded, Layout, layoutOf, moved, opened, starred, type SectionId } from "./green-room-layout.ts";
import { RUNES, runeButton } from "./runes.ts";
import { myDesigns } from "./studio/my-designs.ts";
import { keptClient } from "./kept-client.ts";
import { PedalsReply, SetsReply, StacksReply } from "./kept.ts";
import { followTheme } from "./ui/theme.ts";
import { loadFont, wearFont } from "./studio/font-pick.ts";

followTheme();
wearFont(loadFont(), false);

const eq = eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio", skin: SKIN });
const token = () => { const l = eq.login(); return l && eq.fresh(l, 5_000) ? l.token : null; };
/** The full map: the three-lane front door, signed in or not. */
const MAP = `${DOOR}?map=1`;

// lucide (ISC): grip-vertical, chevron-down, chevron-up, star, cloud, panel-left, search
const svg = (inner: string, size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const GRIP = '<circle cx="9" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="18" r="1"/>';
const DOWN = '<path d="m6 9 6 6 6-6"/>', UP = '<path d="m18 15-6-6-6 6"/>';
const STAR = '<path d="M11.5 2.3a.5.5 0 0 1 1 0l2.3 4.7a2 2 0 0 0 1.5 1.1l5.2.8a.5.5 0 0 1 .3.9l-3.8 3.7a2 2 0 0 0-.6 1.8l.9 5.2a.5.5 0 0 1-.8.6l-4.6-2.5a2 2 0 0 0-1.9 0l-4.6 2.5a.5.5 0 0 1-.8-.6l.9-5.2a2 2 0 0 0-.6-1.8L1.2 9.8a.5.5 0 0 1 .3-.9l5.2-.8a2 2 0 0 0 1.5-1.1z"/>';
const CLOUD = '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>';
const PANEL = '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>';
const SEARCH = '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>';

const root = document.createElement("div");
root.id = "green";
root.innerHTML = `
<nav class="gr-nav" aria-label="Apps">
  <a class="gr-logo" href="${DOOR}" title="Green Room"><span class="q" aria-hidden="true">Q</span><b>Qollab <span>Studio</span></b></a>
  <div class="gr-sections"></div>
  <div class="gr-foot">
    <span class="gr-saved">${svg(CLOUD)}<span>Saved to your account</span></span>
    <button class="gr-icons" type="button">${svg(PANEL, 18)}<span>Just icons</span></button>
  </div>
</nav>
<main class="gr-main">
  <header class="gr-top">
    <div class="hi"><p class="gr-eyebrow">GREEN ROOM</p><h1>Hey <span class="gr-name"></span></h1></div>
    <button class="gr-where" type="button">${svg(SEARCH, 18)}<span>Where to?</span><kbd>⌘K</kbd></button>
    <a class="gr-map" href="${MAP}">Full map</a>
    <div class="account"></div>
  </header>
  <section aria-labelledby="gr-jump"><h2 id="gr-jump">Jump straight in</h2><div class="gr-tiles"></div></section>
  <section aria-labelledby="gr-realms"><h2 id="gr-realms">Your realms<small>everything you've made, and what's left to try</small></h2>
    <div class="crate"><div class="track" role="list"></div></div></section>
  <div class="gr-row">
    <section class="gr-card gr-lesson" style="--tone:${RUNES.learn.tone}" aria-labelledby="gr-lesson"><h2 id="gr-lesson">Next lesson</h2></section>
    <section class="gr-card gr-on" style="--tone:#86efac" aria-labelledby="gr-on" hidden><h2 id="gr-on">On now</h2><ul></ul></section>
  </div>
</main>`;
document.body.append(root);
const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;

// ---- the column, as this person arranged it: this browser's copy at once, the account's once it answers ----
const KEEP = "qollab-studio:green-room";
const layoutAt = (t: string) => `${location.origin}/layout?token=${encodeURIComponent(t)}`;
let layout: Layout = (() => { try { return layoutOf(JSON.parse(localStorage.getItem(KEEP) ?? "null")); } catch { return layoutOf(null); } })();
let pushing = 0;
/** Keeps `next` here at once and on the account a moment later (a link that leaves the page sends it on the way out). */
function arrange(next: Layout, leaving = false) {
  layout = next;
  try { localStorage.setItem(KEEP, JSON.stringify(layout)); } catch { /* private mode: this visit only */ }
  drawColumn();
  clearTimeout(pushing);
  const send = () => { const t = token(); if (t) void fetch(layoutAt(t), { method: "PUT", body: JSON.stringify(layout), keepalive: true }).catch(() => null); };
  if (leaving) send(); else pushing = window.setTimeout(send, 400);
}
async function pull() {
  await eq.ready;
  const t = token();
  const kept = t ? await getJson(layoutAt(t), Layout) : null;
  if (!kept) return;
  layout = layoutOf(kept);
  try { localStorage.setItem(KEEP, JSON.stringify(layout)); } catch { /* as above */ }
  drawColumn(); drawJump();
}

const SAY: Record<SectionId, { word: string; tone: string }> = {
  favorites: { word: "Favorites", tone: "#fbbf24" }, recent: { word: "Recent", tone: "#bfb3c4" },
  learn: { word: SECTORS[0]!.word, tone: RUNES.learn.tone }, studio: { word: SECTORS[1]!.word, tone: RUNES.daw.tone }, event: { word: SECTORS[2]!.word, tone: RUNES.event.tone },
};
const shortName = (id: PathId) => (id === "learn" ? "Lessons" : pathOf(id).name);
/** Opening an app from the Green Room puts it first in Recent. */
const opening = (id: PathId) => () => arrange(opened(layout, id), true);

let dragging: SectionId | null = null;
function drawColumn() {
  root.classList.toggle("icons", layout.icons);
  const icons = $<HTMLButtonElement>(".gr-icons");
  icons.setAttribute("aria-pressed", String(layout.icons));
  icons.title = layout.icons ? "Show names" : "Just icons";
  icons.querySelector("span")!.textContent = layout.icons ? "Show names" : "Just icons";
  const box = $(".gr-sections");
  box.replaceChildren();
  for (const s of layout.order) {
    const say = SAY[s], ids = appsIn(layout, s), shut = layout.folded.includes(s);
    const sec = document.createElement("section");
    sec.className = `gr-sec${shut ? " shut" : ""}`; sec.dataset.sec = s; sec.style.setProperty("--tone", say.tone);
    sec.innerHTML = `<div class="gr-head" draggable="true"><span class="grip">${svg(GRIP)}</span>
      <button class="fold" type="button" aria-expanded="${!shut}"><b></b><small></small>${svg(DOWN)}</button>
      <button class="mv" type="button" data-by="-1">${svg(UP)}</button><button class="mv" type="button" data-by="1">${svg(DOWN)}</button></div><ul></ul>`;
    const fold = sec.querySelector<HTMLButtonElement>(".fold")!;
    fold.querySelector("b")!.textContent = say.word;
    fold.querySelector("small")!.textContent = s === "recent" ? "last 10" : String(ids.length);
    fold.title = `${shut ? "Open" : "Fold"} ${say.word}`;
    fold.addEventListener("click", () => arrange(folded(layout, s)));
    for (const mv of sec.querySelectorAll<HTMLButtonElement>(".mv")) {
      const by = Number(mv.dataset.by);
      mv.setAttribute("aria-label", `Move ${say.word} ${by < 0 ? "up" : "down"}`);
      mv.addEventListener("click", () => arrange(moved(layout, s, by)));
    }
    const head = sec.querySelector<HTMLElement>(".gr-head")!;
    head.addEventListener("dragstart", (e) => { dragging = s; sec.classList.add("dragging"); e.dataTransfer?.setData("text/plain", s); });
    head.addEventListener("dragend", () => { dragging = null; drawColumn(); });
    sec.addEventListener("dragover", (e) => {
      if (!dragging || dragging === s) return;
      e.preventDefault();
      const r = sec.getBoundingClientRect(), after = e.clientY > r.top + r.height / 2;
      sec.classList.toggle("drop-after", after); sec.classList.toggle("drop-before", !after);
    });
    sec.addEventListener("dragleave", () => sec.classList.remove("drop-after", "drop-before"));
    sec.addEventListener("drop", (e) => {
      if (!dragging || dragging === s) return;
      e.preventDefault();
      const d = dragging, rest = layout.order.filter((o) => o !== d);
      const before = sec.classList.contains("drop-after") ? (rest[rest.indexOf(s) + 1] ?? null) : s;
      dragging = null;
      arrange(moved(layout, d, { before }));
    });
    const ul = sec.querySelector("ul")!;
    if (!ids.length) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = s === "favorites" ? "Star an app to keep it here" : "Apps you open show up here";
      ul.append(li);
    }
    for (const id of ids) {
      const p = pathOf(id), fav = layout.favorites.includes(id), li = document.createElement("li");
      li.innerHTML = `<a class="app" href="${p.href}">${runeButton(id)}<span class="nm"></span></a><button class="star" type="button" aria-pressed="${fav}">${svg(STAR, 16)}</button>`;
      const a = li.querySelector<HTMLAnchorElement>("a")!, star = li.querySelector<HTMLButtonElement>(".star")!;
      a.dataset.app = id; a.title = `${shortName(id)}: ${p.does}`; a.querySelector(".nm")!.textContent = shortName(id);
      a.addEventListener("click", opening(id));
      star.setAttribute("aria-label", fav ? `Take ${shortName(id)} out of favorites` : `Add ${shortName(id)} to favorites`);
      star.addEventListener("click", () => arrange(starred(layout, id)));
      ul.append(li);
    }
    box.append(sec);
  }
}
$(".gr-icons").addEventListener("click", () => arrange({ ...layout, icons: !layout.icons }));

// ---- jump straight in: your studio, then the apps you opened last (QDAW, the decks and the amps before you've opened any) ----
function jumpApps(): PathId[] {
  const out = layout.recent.filter((id) => id !== "learn");
  for (const id of ["daw", "instruments", "amps"] as const) if (!out.includes(id)) out.push(id);
  return out.slice(0, 3);
}
function drawJump() {
  const tiles = $(".gr-tiles");
  tiles.replaceChildren();
  const tile = (href: string, rune: Parameters<typeof runeButton>[0], name: string, sub: string, home = false) => {
    const a = document.createElement("a");
    a.className = `tile${home ? " home" : ""}`; a.href = href;
    a.innerHTML = `${runeButton(rune, 50)}<span><b></b><span class="sub"></span></span>`;
    a.querySelector("b")!.textContent = name; a.querySelector(".sub")!.textContent = sub;
    tiles.append(a);
    return a;
  };
  tile(STUDIO_START, "studio", "My studio", "walk back in, at the keys", true);
  for (const id of jumpApps()) tile(pathOf(id).href, id, shortName(id), pathOf(id).features.split(" · ").slice(0, 2).join(" · ").toLowerCase()).addEventListener("click", opening(id));
}

// ---- your realms: every saved thing as a record in a crate, newest first; a kind you've never made stands as a dare ----
interface Cover { kind: string; path: PathId; name: string; at: number | null; href: string; try: boolean }
const REALMS: { kind: string; path: PathId; dare: string }[] = [
  { kind: "Room", path: "planner", dare: "Plan a room" },
  { kind: "Board", path: "amps", dare: "Build a pedal board" },
  { kind: "Stack", path: "speakers", dare: "Build your first stack" },
  { kind: "Set", path: "instruments", dare: "Pick a set" },
];
let covers: Cover[] = REALMS.map((r) => ({ kind: r.kind, path: r.path, name: r.dare, at: null, href: pathOf(r.path).href, try: true }));
let focus = 0;
const ago = (at: number) => { const d = Math.floor((Date.now() - at) / 86_400_000); return d < 1 ? "today" : d === 1 ? "yesterday" : d < 30 ? `${d} days ago` : new Date(at).toLocaleDateString(); };
async function loadRealms() {
  await eq.ready;
  const [rooms, boards, stacks, sets] = await Promise.all([
    token() ? myDesigns(location.origin, token, localStorage).list().then((l) => l?.map((m) => m.design) ?? null) : Promise.resolve(null),
    keptClient("pedals", PedalsReply, location.origin, token).list(),
    keptClient("stacks", StacksReply, location.origin, token).list(),
    keptClient("sets", SetsReply, location.origin, token).list(),
  ]);
  const lists = [rooms, boards, stacks, sets];
  const mine = REALMS.flatMap((r, i) => (lists[i] ?? []).map((it): Cover => ({ kind: r.kind, path: r.path, name: it.name, at: it.at, href: savedHref(r.path, it.id), try: false })));
  mine.sort((a, b) => (b.at ?? 0) - (a.at ?? 0));
  const dares = REALMS.filter((_, i) => !lists[i]?.length).map((r): Cover => ({ kind: r.kind, path: r.path, name: r.dare, at: null, href: pathOf(r.path).href, try: true }));
  covers = [...mine, ...dares];
  focus = 0;
  drawCrate();
}
const crate = $(".crate"), track = $(".track");
/** How open a cover stands by how far it is from the one in front: flat, then less and less, then a spine. */
const widths = () => (crate.clientWidth < 600 ? [190, 70, 50, 34] : [250, 100, 66, 44]);
const GAP = 6;
const records = () => [...track.querySelectorAll<HTMLElement>(".cover")];
function drawCrate() {
  track.replaceChildren();
  for (const c of covers) {
    const a = document.createElement("a");
    a.className = `cover${c.try ? " try" : ""}`; a.href = c.href; a.setAttribute("role", "listitem");
    a.style.setProperty("--tone", RUNES[c.path].tone);
    a.innerHTML = `<span class="disc"></span><span class="spine"></span><span class="face"><span class="kind"></span><b class="title"></b><span class="when"></span>${runeButton(c.path, 40)}<span class="go"></span></span>`;
    a.querySelector(".spine")!.textContent = c.name;
    a.querySelector(".kind")!.textContent = c.try ? `TRY ${c.kind.toUpperCase()}S` : c.kind.toUpperCase();
    a.querySelector(".title")!.textContent = c.name;
    a.querySelector(".when")!.textContent = c.at === null ? pathOf(c.path).name : `${pathOf(c.path).name} · ${ago(c.at)}`;
    a.querySelector(".go")!.textContent = c.try ? "Start" : "Open";
    a.setAttribute("aria-label", c.try ? `${c.name}, in ${pathOf(c.path).name}` : `${c.kind}: ${c.name}, in ${pathOf(c.path).name}`);
    a.addEventListener("click", (e) => { if (dragged) { e.preventDefault(); return; } arrange(opened(layout, c.path), true); });
    a.addEventListener("focus", () => aim(covers.indexOf(c)));
    track.append(a);
  }
  aim(focus);
}
/** Brings cover `i` to the front: it opens flat, the rest stand off to its sides, and the crate slides to keep it in view. */
function aim(i: number) {
  focus = Math.max(0, Math.min(covers.length - 1, i));
  const w = widths(), view = crate.clientWidth;
  let total = 0, at = 0;
  records().forEach((c, j) => {
    const d = Math.abs(j - focus), width = w[Math.min(d, 3)]!;
    c.dataset.d = String(Math.min(d, 3)); c.dataset.side = j < focus ? "l" : j > focus ? "r" : "";
    c.style.setProperty("--w", `${width}px`);
    total += j ? GAP : 0;
    if (j === focus) at = total + width / 2;
    total += width;
  });
  const left = total <= view ? (view - total) / 2 : Math.max(view - total, Math.min(0, view / 2 - at));
  track.style.transform = `translateX(${left}px)`;
}
// the pointer across the crate picks the record under it; a press and drag flicks through; arrows step
let dragged = false, downX: number | null = null, downFocus = 0;
const slot = (x: number) => Math.floor(((x - crate.getBoundingClientRect().left) / crate.clientWidth) * covers.length);
crate.addEventListener("pointermove", (e) => {
  if (downX !== null) {
    const step = Math.round((downX - e.clientX) / 36);
    if (Math.abs(downX - e.clientX) > 6) dragged = true;
    if (focus !== downFocus + step) aim(downFocus + step);
  } else if (e.pointerType === "mouse") { const s = slot(e.clientX); if (s !== focus) aim(s); }
});
crate.addEventListener("pointerdown", (e) => { downX = e.clientX; downFocus = focus; dragged = false; });
const up = () => { downX = null; setTimeout(() => { dragged = false; }, 0); };
crate.addEventListener("pointerup", up); crate.addEventListener("pointercancel", up); crate.addEventListener("pointerleave", () => { downX = null; });
crate.addEventListener("keydown", (e) => {
  if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
  e.preventDefault();
  aim(focus + (e.key === "ArrowLeft" ? -1 : 1));
  records()[focus]?.focus();
});
addEventListener("resize", () => aim(focus));

// ---- next lesson, from the lessons this browser has seen you finish ----
function drawLesson() {
  const card = $(".gr-lesson"), done = lessonsDone(), next = LESSONS.find((l) => !done.includes(l.id));
  card.querySelectorAll(":scope > :not(h2)").forEach((n) => n.remove());
  const name = document.createElement("b"), bar = document.createElement("div"), soft = document.createElement("span"), act = document.createElement("a");
  name.style.fontSize = "18px"; name.textContent = next ? next.name : "You've done the whole course";
  bar.className = "bar"; bar.innerHTML = `<i style="width:${Math.round((done.length / LESSONS.length) * 100)}%"></i>`;
  soft.className = "soft"; soft.textContent = `${done.length} of ${LESSONS.length} done`;
  act.className = "act"; act.href = next ? next.href : COURSE_PAGE; act.textContent = next ? (done.length ? "Carry on" : "Start") : "See the course";
  card.append(name, bar, soft, act);
}

// ---- friends who are on now (eqosys's hub): hidden until one is ----
async function drawOnNow() {
  await eq.ready;
  if (!token()) return;
  const view = await hub({ url: eq.eqosysUrl, token, app: APP }).state();
  const on = [...(view?.friends ?? []), ...(view?.coworkers ?? [])].filter((f: HubFriend) => f.presence.length);
  if (!on.length) return;
  const ul = $(".gr-on ul");
  for (const f of on.slice(0, 6)) {
    const li = document.createElement("li"), dot = document.createElement("span"), who = document.createElement("span");
    dot.className = "dot"; dot.textContent = (f.name || "?").slice(0, 1).toUpperCase();
    who.innerHTML = "<b></b><br><span class=\"soft\"></span>";
    who.querySelector("b")!.textContent = f.name || "A friend";
    who.querySelector(".soft")!.textContent = f.presence.map((p) => p.doing || p.app).join(", ");
    li.append(dot, who); ul.append(li);
  }
  $(".gr-on").hidden = false;
}

// ---- who you are, Cmd+K, and the account chip (signing out goes back to the front door) ----
function drawName() { $(".gr-name").textContent = eq.login()?.name || "there"; }
const palette = mountPalette({ placeholder: "Where to?" });
$(".gr-where").addEventListener("click", () => palette.open());
const Pick = obj({ id: str(40) });
addCommands([
  { name: "qgreen_open", title: "Open an app…", group: "Qollab Studio", ask: "an app", description: `Open an app by its id: ${PATHS.map((p) => p.id).join(", ")}.`, inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    execute: (args: unknown) => { const p = PATHS.find((x) => x.id === check(Pick, args)?.id); if (!p) return { ok: false, ids: PATHS.map((x) => x.id) }; arrange(opened(layout, p.id), true); location.assign(p.href); return { ok: true, href: p.href }; } },
  { name: "qgreen_studio", title: "My studio", group: "Start", description: "Walk back into your studio, at the keys.", execute: () => { location.assign(STUDIO_START); return { ok: true }; } },
  { name: "qgreen_map", title: "Full map", group: "Qollab Studio", description: "The three-lane front door: every lane, app, lesson and demo.", execute: () => { location.assign(MAP); return { ok: true }; } },
  ...PATHS.map((p) => ({ name: `qgreen_${p.id}`, title: shortName(p.id), group: "Apps", description: p.does, agent: false, execute: () => { arrange(opened(layout, p.id), true); location.assign(p.href); } })),
]);
const chip = $(".account");
const drawChip = () => eq.accountChip(chip, { onSignIn: () => { drawName(); void pull(); }, onSignOut: () => location.replace(DOOR) });

drawName(); drawColumn(); drawJump(); drawCrate(); drawLesson(); drawChip();
void eq.ready.then(() => { drawName(); if (!eq.login()) location.replace(MAP); });
void pull(); void loadRealms(); void drawOnNow();

// ---- the harness: what the page shows, in words, for the journey test and `bun run probe` ----
const harness = {
  state: () => ({
    sections: layout.order.map((s) => ({ id: s, folded: layout.folded.includes(s), apps: [...root.querySelectorAll<HTMLElement>(`[data-sec="${s}"] .app`)].map((a) => a.dataset.app ?? "") })),
    favorites: [...layout.favorites], recent: [...layout.recent], icons: layout.icons,
    jump: [...root.querySelectorAll<HTMLAnchorElement>(".tile")].map((a) => a.getAttribute("href")),
    covers: covers.map((c) => ({ kind: c.kind, name: c.name, href: c.href, try: c.try })), focus,
    open: records().map((el) => el.dataset.d === "0"),
    lesson: root.querySelector<HTMLAnchorElement>(".gr-lesson .act")?.getAttribute("href") ?? null,
  }),
  aim: (i: number) => { aim(i); return focus; },
  /** Fills the crate with made-up records (a probe's look at a full crate): `n` of them, cycling the four kinds. */
  stock: (n: number) => { covers = Array.from({ length: n }, (_, i) => { const r = REALMS[i % REALMS.length]!; return { kind: r.kind, path: r.path, name: `${r.kind} ${i + 1}`, at: Date.now() - i * 86_400_000, href: pathOf(r.path).href, try: false }; }); focus = 0; drawCrate(); return covers.length; },
};
declare global { interface Window { qgreen: typeof harness } }
window.qgreen = harness;
