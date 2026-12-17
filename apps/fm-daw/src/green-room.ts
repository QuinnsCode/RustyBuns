// The Green Room: where a signed-in person lands on /door.html instead of the three-lane front door (src/front.ts,
// still there signed out and as "Full map", ?map=1). On the left every app in a column, each a black button with its
// rune (src/runes.ts): Favorites (star any app), Recent (the last ten opened), then Learn, Studio and Event. Each
// section folds; Arrange (top of the column) lets them move (drag a head, or its arrows), and Done locks them again. Folded down to icons, the column is one coloured button per
// section that opens that section's apps. In the middle, the whole world as big destinations along the top, each with a
// line on what you do there and "You are here" on the one you're in: Home (Featured first, then your feed: back to,
// your studio and pinned places, next lesson, who's on), Learn (the course as a trail), Studio (every tool), Build (your
// saved things on shelves) and Event (host a night or join one). Where next, under every tab, points at the others. Any
// tab can be the one you land on. All of it is kept on the account (/layout, src/green-room-layout.ts), so it follows the
// person to any device. `qgreen` is the harness (test/green-room.test.ts).
import "./brand.css";
import "./studio/fonts.css";
import "./green-room.css";
import { eqosys, hub, type HubFriend } from "@rustybuns/util/eqosys";
import { getJson, parseJson } from "@rustybuns/util/http";
import { addCommands } from "@rustybuns/util/commands";
import { check, obj, oneOf, str } from "@rustybuns/util/guard";
import { APP, EQOSYS, SIGN_IN_FROM } from "./account.ts";
import { SKIN } from "./guest-list.ts";
import { learnDone, lessonsDone } from "./lessons-done.ts";
import { mountLearnBoard } from "./learn-board.ts";
import { COURSE_PAGE, DOOR, LESSONS, type LearnPath, type Lesson, PATHS, pathOf, savedHref, SECTORS, STUDIO_START, type PathId } from "./paths.ts";
import { appsIn, folded, isPinned, Layout, layoutOf, moved, opened, pinned, starred, TABS, type Place, type SectionId, type TabId } from "./green-room-layout.ts";
import { runeButton, type RuneId } from "./runes.ts";
import { myDesigns } from "./studio/my-designs.ts";
import { keptClient } from "./kept-client.ts";
import { PedalsReply, SetsReply, StacksReply } from "./kept.ts";
import { joinTarget } from "./join.ts";
import { mountShell } from "./shell.ts";
import { followTheme } from "./ui/theme.ts";
import { loadFont, wearFont } from "./studio/font-pick.ts";
import { keepScheme } from "./scheme-client.ts";
import { schemePicker } from "./scheme-picker.ts";
import { joinOnce } from "./join-flow.ts";
import { loadYou, onYou, youOnAccount } from "./you-keep.ts";
import { sinceLines } from "./since.ts";
import { homeFirst } from "./you.ts";
import { homeStar, homeStudio } from "./home-star.ts";

followTheme();
wearFont(loadFont(), false);

const eq = eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio", skin: SKIN });
const token = () => { const l = eq.login(); return l && eq.fresh(l, 5_000) ? l.token : null; };
/** The full map: the three-lane front door, signed in or not. */
const MAP = `${DOOR}?map=1`;
/** The studio a new account walks into (src/studio/door.ts FIRST_STUDIO), and the picture of "My studio". */
const HOME_STUDIO = "desert-gathering";

// lucide (ISC): grip-vertical, chevron-down, chevron-up, star, cloud, panel-left, pin, plus, flag, x, palette, map-pin, arrow-right
const svg = (inner: string, size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const GRIP = '<circle cx="9" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="18" r="1"/>';
const DOWN = '<path d="m6 9 6 6 6-6"/>', UP = '<path d="m18 15-6-6-6 6"/>';
const STAR = '<path d="M11.5 2.3a.5.5 0 0 1 1 0l2.3 4.7a2 2 0 0 0 1.5 1.1l5.2.8a.5.5 0 0 1 .3.9l-3.8 3.7a2 2 0 0 0-.6 1.8l.9 5.2a.5.5 0 0 1-.8.6l-4.6-2.5a2 2 0 0 0-1.9 0l-4.6 2.5a.5.5 0 0 1-.8-.6l.9-5.2a2 2 0 0 0-.6-1.8L1.2 9.8a.5.5 0 0 1 .3-.9l5.2-.8a2 2 0 0 0 1.5-1.1z"/>';
const CLOUD = '<path d="M17.5 19H9a7 7 0 1 1 6.7-9h1.8a4.5 4.5 0 1 1 0 9Z"/>';
const PANEL = '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M9 3v18"/>';
const PIN = '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>';
const PLUS = '<path d="M5 12h14"/><path d="M12 5v14"/>';
const FLAG = '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>';
const X = '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';
const SORT = '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>', CHECK = '<path d="M20 6 9 17l-5-5"/>';
const HERE = '<path d="M20 10c0 4.993-5.539 10.193-7.399 11.799a1 1 0 0 1-1.202 0C9.539 20.193 4 14.993 4 10a8 8 0 0 1 16 0"/><circle cx="12" cy="10" r="3"/>';
const ARROW = '<path d="M5 12h14"/><path d="m12 5 7 7-7 7"/>';
const PALETTE = '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>';

/** Each destination: its word, rune, the panel's title, and the one line on what you do there. */
const TAB_SAY: Record<TabId, { word: string; rune: RuneId; title: string; line: string }> = {
  home: { word: "Home", rune: "favorites", title: "Featured and yours", line: "What's new, and your places." },
  learn: { word: SECTORS[0]!.word, rune: "learn", title: "The course", line: SECTORS[0]!.tag },
  studio: { word: SECTORS[1]!.word, rune: "studio", title: "Your tools", line: "Decks, amps, a DAW, speakers: play them all." },
  build: { word: "Build", rune: "builder", title: "Your workbench", line: "Everything you've made, on shelves." },
  event: { word: SECTORS[2]!.word, rune: "event", title: "Tonight", line: SECTORS[2]!.tag },
};

const root = document.createElement("div");
root.id = "green";
root.innerHTML = `
<nav class="gr-nav" aria-label="Apps">
  <div class="gr-tools"><button class="gr-arrange" type="button" aria-pressed="false"></button></div>
  <div class="gr-sections"></div>
  <div class="gr-foot">
    <span class="gr-saved">${svg(CLOUD)}<span>Saved to your account</span></span>
    <button class="gr-icons" type="button">${svg(PANEL, 18)}<span>Just icons</span></button>
    <button class="gr-colours" type="button" aria-haspopup="dialog">${svg(PALETTE, 18)}<span>Colours</span></button>
  </div>
</nav>
<main class="gr-main">
  <div class="gr-body">
    <div class="gr-tabs" role="tablist" aria-label="Where to go"></div>
    <div class="gr-panels">
      <div class="gr-panel-head qs-ruler"><div class="gr-where"><p class="gr-crumb">GREEN ROOM <span>/</span> <b></b></p><h2 class="gr-title"></h2></div><time class="qs-readout gr-clock"></time><button class="gr-land" type="button">${svg(FLAG, 16)}<span></span></button></div>
      <section class="gr-panel" id="gr-home" role="tabpanel" data-tab="home">
        <h3 class="gr-feed-h">Featured</h3>
        <div class="gr-featured"></div>
        <h3 class="gr-feed-h">Your feed</h3>
        <div class="gr-back" hidden></div>
        <div class="gr-places"></div>
        <div class="gr-row">
          <section class="gr-card gr-lesson" aria-labelledby="gr-lesson"><h3 id="gr-lesson">Next lesson</h3></section>
          <section class="gr-card gr-on" aria-labelledby="gr-on" hidden><h3 id="gr-on">On now</h3><ul></ul></section>
        </div>
      </section>
      <section class="gr-panel" id="gr-learn" role="tabpanel" data-tab="learn" hidden><div class="gr-trail"></div></section>
      <section class="gr-panel" id="gr-studio" role="tabpanel" data-tab="studio" hidden><div class="gr-kit"></div></section>
      <section class="gr-panel" id="gr-build" role="tabpanel" data-tab="build" hidden><div class="gr-shelves"></div></section>
      <section class="gr-panel" id="gr-event" role="tabpanel" data-tab="event" hidden>
        <form class="gr-join" novalidate><label for="gr-code">Got a code?</label><input id="gr-code" type="text" placeholder="Code or link" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"><button type="submit">Join</button><p class="why" role="alert"></p></form>
        <div class="gr-flyers"></div>
      </section>
      <nav class="gr-next" aria-label="Where next"><h3 class="gr-feed-h">Where next</h3><div class="row"></div></nav>
    </div>
  </div>
</main>
<dialog class="gr-fly" aria-labelledby="gr-fly-h"><header><h2 id="gr-fly-h"></h2><button class="x" type="button" aria-label="Close">${svg(X, 18)}</button></header><ul></ul></dialog>
<dialog class="gr-pick" aria-labelledby="gr-pick-h"><header><h2 id="gr-pick-h">Pin a place</h2><button class="x" type="button" aria-label="Close">${svg(X, 18)}</button></header><div class="lists"></div></dialog>
<dialog class="gr-scheme" aria-labelledby="gr-scheme-h"><header><h2 id="gr-scheme-h">Colours</h2><button class="x" type="button" aria-label="Close">${svg(X, 18)}</button></header><div class="body"></div></dialog>`;
document.body.append(root);
// the shared bar (shell.ts) over the column and the middle: the greeting in its name slot, Where to? its search, the account at its right
const shell = mountShell({ into: root, search: "Where to?", account: false, eq });
shell.slot("name").innerHTML = `<div class="hi"><p class="gr-eyebrow">GREEN ROOM</p><h1>Hey <span class="gr-name"></span></h1></div>`;
const $ = <T extends HTMLElement>(sel: string) => root.querySelector<T>(sel)!;

// ---- your colour scheme (src/scheme.ts): presets, your main colour; kept on the account like the column ----
const scheme = keepScheme({ token, ready: eq.ready });
{
  const d = $<HTMLDialogElement>(".gr-scheme");
  d.querySelector(".body")!.append(schemePicker(scheme).el);
  d.querySelector(".x")!.addEventListener("click", () => d.close());
  $(".gr-colours").addEventListener("click", () => d.showModal());
}

// ---- the arrangement: this browser's copy at once, the account's once it answers ----
const KEEP = "qollab-studio:green-room";
const layoutAt = (t: string) => `${location.origin}/layout?token=${encodeURIComponent(t)}`;
let layout = (() => { try { return layoutOf(parseJson(localStorage.getItem(KEEP))); } catch { return layoutOf(null); } })(); // no storage: a fresh one
// the Green Room's own view choices, in You > Look (#7936): after `layout`, as add() draws the rows at once
shell.you.add("look", { name: "Full map", line: () => "Every place on one map", href: MAP }, { name: "Just icons or names", line: () => layout.icons ? "Showing icons" : "Showing names", run: () => arrange({ ...layout, icons: !layout.icons }) });
let pushing = 0;
/** Keeps `next` here at once and on the account a moment later (a link that leaves the page sends it on the way out). */
function arrange(next: Layout, leaving = false) {
  layout = next;
  try { localStorage.setItem(KEEP, JSON.stringify(layout)); } catch { /* private mode: this visit only */ }
  if (!leaving) draw();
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
  if (!location.hash) tab = layout.land;
  draw();
}

const SAY: Record<SectionId, { word: string; rune: RuneId }> = {
  favorites: { word: "Favorites", rune: "favorites" }, recent: { word: "Recent", rune: "recent" },
  learn: { word: SECTORS[0]!.word, rune: "learn" }, studio: { word: SECTORS[1]!.word, rune: "studio" },
  event: { word: SECTORS[2]!.word, rune: "event" },
};
// "Gear setup", not "Lessons": it opens the gear room (/studio.html), and the Book's lessons live under Learn (/learn.html)
const shortName = (id: PathId) => (id === "learn" ? "Gear setup" : pathOf(id).name);
/** Opening an app from the Green Room puts it first in Recent. */
const opening = (id: PathId) => () => arrange(opened(layout, id), true);

/** One app's row: its button and name, and its star. */
function appRow(id: PathId): HTMLLIElement {
  const p = pathOf(id), fav = layout.favorites.includes(id), li = document.createElement("li");
  li.innerHTML = `<a class="app" href="${p.href}">${runeButton(id)}<span class="nm"></span></a><button class="star" type="button" aria-pressed="${fav}">${svg(STAR, 16)}</button>`;
  const a = li.querySelector<HTMLAnchorElement>("a")!, star = li.querySelector<HTMLButtonElement>(".star")!;
  a.dataset.app = id; a.title = `${shortName(id)}: ${p.does}`; a.querySelector(".nm")!.textContent = shortName(id);
  a.addEventListener("click", opening(id));
  star.setAttribute("aria-label", fav ? `Take ${shortName(id)} out of favorites` : `Add ${shortName(id)} to favorites`);
  star.addEventListener("click", () => arrange(starred(layout, id)));
  return li;
}
const emptyRow = (s: SectionId) => {
  const li = document.createElement("li");
  li.className = "empty";
  li.textContent = s === "favorites" ? "Star an app to keep it here" : "Apps you open show up here";
  return li;
};

// ---- the column: sections with names, or folded down to one coloured button per section ----
const narrow = matchMedia("(max-width: 720px)");
const iconsNow = () => layout.icons || narrow.matches;
narrow.addEventListener("change", () => drawColumn());
let dragging: SectionId | null = null;
/** The column stands still until you press Arrange: then each head shows its grip and arrows, and Done puts them away.
 *  Each visit opens locked. */
let arranging = false;
function drawColumn() {
  const icons = iconsNow();
  root.classList.toggle("icons", icons);
  root.classList.toggle("arranging", arranging && !icons);
  const arr = $<HTMLButtonElement>(".gr-arrange"), on = arranging && !icons;
  arr.setAttribute("aria-pressed", String(on));
  arr.title = on ? "Done arranging" : "Arrange the column";
  arr.innerHTML = `${svg(on ? CHECK : SORT, 16)}<span>${on ? "Done" : "Arrange"}</span>`;
  const toggle = $<HTMLButtonElement>(".gr-icons");
  toggle.setAttribute("aria-pressed", String(layout.icons));
  toggle.title = layout.icons ? "Show names" : "Just icons";
  toggle.querySelector("span")!.textContent = layout.icons ? "Show names" : "Just icons";
  const box = $(".gr-sections");
  box.replaceChildren();
  for (const s of layout.order) {
    const ids = listed(s, icons);
    if (!arranging && !ids.length && (s === "favorites" || s === "recent")) continue; // an empty Favorites or Recent stays out of the way until Arrange
    box.append(icons ? master(s) : section(s, ids));
  }
  if (fly.open && flying) drawFly(flying);
}
/** A section's apps as the column lists them. Named, Recent leaves out an app its own section already shows below it
 *  (open, not folded), so nothing is listed twice; as icons each section is one button, so Recent keeps them all. */
function listed(s: SectionId, icons: boolean): PathId[] {
  const ids = appsIn(layout, s);
  if (s !== "recent" || icons) return ids;
  const below = layout.order.slice(layout.order.indexOf("recent") + 1).filter((b) => !layout.folded.includes(b));
  return ids.filter((id) => !below.some((b) => appsIn(layout, b).includes(id)));
}
/** A whole section as one button, turned over (in its colour, the rune cut black): it opens the section's apps. */
function master(s: SectionId): HTMLButtonElement {
  const say = SAY[s], b = document.createElement("button");
  b.type = "button"; b.className = "gr-master"; b.dataset.sec = s;
  b.setAttribute("aria-haspopup", "dialog"); b.setAttribute("aria-label", say.word); b.title = say.word;
  b.innerHTML = runeButton(say.rune, 32, true);
  b.addEventListener("click", () => { drawFly(s); fly.showModal(); });
  return b;
}
function section(s: SectionId, ids: PathId[]): HTMLElement {
  const say = SAY[s], shut = layout.folded.includes(s);
  const sec = document.createElement("section");
  sec.className = `gr-sec${shut ? " shut" : ""}`; sec.dataset.sec = s;
  sec.innerHTML = arranging
    ? `<div class="gr-head" draggable="true"><span class="grip">${svg(GRIP)}</span>
    <button class="fold" type="button" aria-expanded="${!shut}"><b></b>${svg(DOWN)}</button>
    <button class="mv" type="button" data-by="-1">${svg(UP)}</button><button class="mv" type="button" data-by="1">${svg(DOWN)}</button></div><ul></ul>`
    : `<div class="gr-head"><button class="fold" type="button" aria-expanded="${!shut}"><b></b>${svg(DOWN)}</button></div><ul></ul>`;
  const fold = sec.querySelector<HTMLButtonElement>(".fold")!;
  fold.querySelector("b")!.textContent = say.word;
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
  ul.append(...(ids.length ? ids.map(appRow) : [emptyRow(s)]));
  return sec;
}
$(".gr-icons").addEventListener("click", () => arrange({ ...layout, icons: !layout.icons }));
// Arrange from icons first brings the names back, since only the named column moves
$(".gr-arrange").addEventListener("click", () => {
  if (iconsNow()) { arranging = true; if (layout.icons) return arrange({ ...layout, icons: false }); }
  else arranging = !arranging;
  drawColumn();
});

// the section's apps over the page, from its button in icons mode
const fly = $<HTMLDialogElement>(".gr-fly");
let flying: SectionId | null = null;
function drawFly(s: SectionId) {
  flying = s;
  const say = SAY[s], ids = listed(s, true);
  fly.querySelector("h2")!.innerHTML = `${runeButton(say.rune, 30, true)}<span class="lb"></span>`;
  fly.querySelector("h2 .lb")!.textContent = say.word;
  fly.querySelector("ul")!.replaceChildren(...(ids.length ? ids.map(appRow) : [emptyRow(s)]));
}
for (const d of [fly, $<HTMLDialogElement>(".gr-pick")]) {
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); // the dark around it
  d.querySelector(".x")!.addEventListener("click", () => d.close());
}
fly.addEventListener("close", () => { flying = null; });

// ---- places: a card with a small picture of where it goes (public/places, scripts/place-pictures.ts) ----
/** Each app's picture: its own page, or the studio it opens into. Q Builder has none yet: its rune stands in. */
const APP_PIC: Partial<Record<PathId, string>> = {
  amps: "tool-amps", instruments: "tool-decks", speakers: "tool-speakers", planner: "tool-planner", daw: "tool-daw",
  playground: HOME_STUDIO, learn: "console-room", event: "sound-stage",
};
/** The kinds of thing you save, the app that makes each, and the dare when you've made none. */
const KINDS: { kind: string; many: string; path: PathId; dare: string }[] = [
  { kind: "Room", many: "Rooms", path: "planner", dare: "Plan a room" },
  { kind: "Board", many: "Pedal boards", path: "amps", dare: "Build a pedal board" },
  { kind: "Stack", many: "Speaker stacks", path: "speakers", dare: "Build your first stack" },
  { kind: "Set", many: "Sets", path: "instruments", dare: "Pick a set" },
];
const kindOf = (path: PathId) => KINDS.find((k) => k.path === path)?.kind ?? "Saved";
const words = (id: string) => id.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
/** A room's link in the jam room (src/studio/door.ts inviteLink, kept light here: that module carries every studio). */
const roomHref = (room: string, studio: string, name: string) => `/jam.html?${new URLSearchParams({ room, studio, ...(name ? { name } : {}) })}`;

interface Card { href: string; pic: string | null; rune: RuneId; kind: string; name: string; place: Place | null; opens: PathId | null }
function cardOf(p: Place): Card {
  if (p.kind === "room") return { href: roomHref(p.id, p.studio, p.name), pic: p.studio || HOME_STUDIO, rune: "playground", kind: `ROOM · ${words(p.studio)}`, name: p.name || words(p.id), place: p, opens: "playground" };
  if (p.kind === "saved") return { href: savedHref(p.path, p.id), pic: APP_PIC[p.path] ?? null, rune: p.path, kind: `${kindOf(p.path).toUpperCase()} · ${shortName(p.path)}`, name: p.name || kindOf(p.path), place: p, opens: p.path };
  return { href: pathOf(p.path).href, pic: APP_PIC[p.path] ?? null, rune: p.path, kind: "APP", name: shortName(p.path), place: p, opens: p.path };
}
const appPlace = (id: PathId): Place => ({ kind: "app", id, path: id, studio: "", name: "" });
const MY_STUDIO: Card = { href: STUDIO_START, pic: HOME_STUDIO, rune: "studio", kind: "YOUR STUDIO", name: "My studio", place: null, opens: null };

/** A place card: the picture (the rune in its colour until it loads, or if it's missing), what it is, and Load in. */
function placeCard(c: Card, o: { suggest?: boolean; big?: boolean } = {}): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = `gr-place${o.suggest ? " suggest" : ""}${o.big ? " big" : ""}`;
  wrap.innerHTML = `<a href="${c.href}"><span class="shot">${runeButton(c.rune, 46, true)}</span><span class="info"><span class="kind"></span><b></b></span><span class="load">LOAD IN</span></a>`;
  const a = wrap.querySelector("a")!;
  a.querySelector(".kind")!.textContent = c.kind; a.querySelector("b")!.textContent = c.name;
  a.setAttribute("aria-label", `${c.name}, ${c.kind.toLowerCase()}: load in`);
  if (c.pic) {
    const img = document.createElement("img");
    img.src = `/places/${c.pic}.jpg`; img.alt = ""; img.loading = "lazy"; img.decoding = "async"; img.width = 360; img.height = 225;
    img.addEventListener("error", () => img.remove());
    a.querySelector(".shot")!.append(img);
  }
  if (c.opens) a.addEventListener("click", opening(c.opens));
  if (c.place) wrap.append(pinButton(c.place, c.name));
  return wrap;
}
function pinButton(p: Place, name: string): HTMLButtonElement {
  const on = isPinned(layout, p), b = document.createElement("button");
  b.type = "button"; b.className = "pin"; b.setAttribute("aria-pressed", String(on));
  b.setAttribute("aria-label", on ? `Unpin ${name} from Home` : `Pin ${name} to Home`); b.title = on ? "Unpin from Home" : "Pin to Home";
  b.innerHTML = svg(PIN, 16);
  b.addEventListener("click", () => arrange(pinned(layout, p)));
  return b;
}

// ---- Home: your studio, your pinned places (or a few to pin, before you've pinned any), and a way to pin more ----
function homeCards(): { cards: Card[]; suggest: boolean } {
  if (layout.places.length) return { cards: layout.places.map(cardOf), suggest: false };
  const apps = layout.recent.filter((id) => id !== "playground");
  for (const id of ["daw", "instruments", "amps"] as const) if (!apps.includes(id)) apps.push(id);
  const r = rooms.slice(0, 2).map((x): Place => ({ kind: "room", id: x.room, path: "playground", studio: x.studio, name: x.name }));
  return { cards: [...r, ...apps.slice(0, 3).map(appPlace)].map(cardOf), suggest: true };
}
function drawHome() {
  const box = $(".gr-places"), { cards, suggest } = homeCards();
  box.replaceChildren(placeCard(MY_STUDIO, { big: true }), ...cards.map((c) => placeCard(c, { suggest })));
  const add = document.createElement("button");
  add.type = "button"; add.className = "gr-add";
  add.innerHTML = `${svg(PLUS, 26)}<b>Pin a place</b><span>${suggest ? "Pin these, or any app, room or thing you saved" : "An app, a room, or something you saved"}</span>`;
  add.addEventListener("click", () => void openPicker());
  box.append(add);
}

// ---- Featured, over your feed on Home: a night out first, then a few corners of the world worth a look ----
const FEATURED: { path: PathId; kind: string; name: string }[] = [
  { path: "event", kind: "FEATURED · THE EVENT", name: "Host a night: take a planned party live" },
  { path: "amps", kind: "FEATURED · Q AMPS", name: "Amps and pedals, solved as real circuits" },
  { path: "speakers", kind: "FEATURED · SPEAKERS", name: "Stack boxes from the makers' drawings" },
  { path: "instruments", kind: "FEATURED · Q INSTRUMENTS", name: "Two decks and a mixer, ready to spin" },
];
function drawFeatured() {
  $(".gr-featured").replaceChildren(...FEATURED.map((x, i) => placeCard({ ...cardOf(appPlace(x.path)), kind: x.kind, name: x.name, place: null }, { big: i === 0 })));
}

// ---- Studio: every tool in the studio lane, with what it has in it, and your studio first ----
function drawStudio() {
  $(".gr-kit").replaceChildren(placeCard(MY_STUDIO, { big: true }), ...PATHS.filter((p) => p.sector === "studio" && p.id !== "playground")
    .map((p) => placeCard({ ...cardOf(appPlace(p.id)), kind: p.features.toUpperCase() })));
}

// the picker: every place you could pin, by kind
const pick = $<HTMLDialogElement>(".gr-pick");
let studioList: { id: string; name: string }[] = [];
let newRoom: ((name: string) => string) | null = null;
async function openPicker() {
  drawPicker();
  pick.showModal();
  if (!newRoom) {
    const door = await import("./studio/door.ts");
    studioList = door.studios().filter((s) => s.id !== "yours").map((s) => ({ id: s.id, name: s.name }));
    newRoom = (name) => door.roomId(name);
    if (pick.open) drawPicker();
  }
}
function drawPicker() {
  const lists = pick.querySelector(".lists")!;
  lists.replaceChildren();
  const group = (title: string, rows: { place: Place; name: string; sub: string; rune: RuneId; pic: string | null; star?: string }[]) => {
    if (!rows.length) return;
    const sec = document.createElement("section"), h = document.createElement("h3"), ul = document.createElement("ul");
    h.textContent = title;
    for (const r of rows) {
      const li = document.createElement("li");
      li.innerHTML = `<span class="thumb">${runeButton(r.rune, 30)}</span><span class="txt"><b></b><span></span></span>`;
      if (r.pic) { const img = document.createElement("img"); img.src = `/places/${r.pic}.jpg`; img.alt = ""; img.loading = "lazy"; img.addEventListener("error", () => img.remove()); li.querySelector(".thumb")!.append(img); }
      li.querySelector("b")!.textContent = r.name; li.querySelector(".txt span")!.textContent = r.sub;
      const b = pinButton(r.place, r.name);
      b.addEventListener("click", () => queueMicrotask(drawPicker));
      if (r.star) li.append(homeStar(r.star, r.name, drawPicker));
      li.append(b); ul.append(li);
    }
    sec.append(h, ul); lists.append(sec);
  };
  const home = homeStudio();
  group("Your rooms", homeFirst(rooms, home, (r) => r.studio).map((r) => ({ place: { kind: "room", id: r.room, path: "playground", studio: r.studio, name: r.name }, name: r.name || words(r.room), sub: words(r.studio), rune: "playground", pic: r.studio })));
  group("Studios", homeFirst(studioList, home, (s) => s.id).map((s) => {
    const had = layout.places.find((p) => p.kind === "room" && p.studio === s.id && p.name === s.name);
    return { place: had ?? { kind: "room", id: newRoom ? newRoom(s.name) : s.id, path: "playground", studio: s.id, name: s.name }, name: s.name, sub: "A room of your own here", rune: "playground", pic: s.id, star: s.id };
  }));
  group("Saved", saved.map((s) => ({ place: { kind: "saved", id: s.id, path: s.path, studio: "", name: s.name }, name: s.name, sub: `${s.kind} · ${shortName(s.path)}`, rune: s.path, pic: APP_PIC[s.path] ?? null })));
  group("Apps", PATHS.map((p) => ({ place: appPlace(p.id), name: shortName(p.id), sub: p.features.split(" · ").slice(0, 2).join(" · "), rune: p.id, pic: APP_PIC[p.id] ?? null })));
}

// ---- your rooms (this browser's list, src/studio/door.ts) and your saved things (the account's) ----
let rooms: { room: string; studio: string; name: string }[] = [];
async function loadRooms() {
  const door = await import("./studio/door.ts");
  rooms = door.loadRecent().filter((r) => r.mine).map((r) => ({ room: r.room, studio: r.studio, name: r.name }));
  drawHome(); drawEvent(); drawBack();
}
const roomsIn = loadRooms();
interface Saved { kind: string; path: PathId; id: string; name: string; at: number }
let saved: Saved[] = [];
const ago = (at: number) => { const d = Math.floor((Date.now() - at) / 86_400_000); return d < 1 ? "today" : d === 1 ? "yesterday" : d < 30 ? `${d} days ago` : new Date(at).toLocaleDateString(); };
async function loadSaved() {
  await eq.ready;
  const lists = await Promise.all([
    token() ? myDesigns(location.origin, token, localStorage).list().then((l) => l?.map((m) => m.design) ?? null) : Promise.resolve(null),
    keptClient("pedals", PedalsReply, location.origin, token).list(),
    keptClient("stacks", StacksReply, location.origin, token).list(),
    keptClient("sets", SetsReply, location.origin, token).list(),
  ]);
  saved = KINDS.flatMap((k, i) => (lists[i] ?? []).map((it) => ({ kind: k.kind, path: k.path, id: it.id, name: it.name, at: it.at ?? 0 })));
  saved.sort((a, b) => b.at - a.at);
  drawBuild();
  if (pick.open) drawPicker();
}

// ---- Learn: the course as a trail, what you've done lit, the next stop marked ----
function drawLearn() {
  const done = lessonsDone(), next = LESSONS.find((l) => !done.includes(l.id)), box = $(".gr-trail");
  box.replaceChildren();
  const head = document.createElement("div");
  head.className = "gr-trail-head";
  head.innerHTML = `<div class="bar"><i style="width:${Math.round((done.length / LESSONS.length) * 100)}%"></i></div><span></span><a class="act"></a>`;
  head.querySelector("span")!.textContent = `${done.length} of ${LESSONS.length} done`;
  const act = head.querySelector("a")!;
  act.href = next ? next.href : COURSE_PAGE; act.textContent = next ? `${done.length ? "Carry on" : "Start"}: ${next.name}` : "See the course";
  box.append(head);
  // the paths under it, the tune-your-view quiz on a first visit (learn-board.ts); an open path is its trail of stops
  const board = document.createElement("div");
  board.className = "lb"; box.append(board);
  mountLearnBoard(board, { body: (p) => trail(p, learnDone(), next), who: () => eq.login()?.name ?? null });
}
/** A path's lessons as legs of stops, the done ones ticked and the next one marked. */
function trail(p: LearnPath, done: readonly string[], next: Lesson | undefined) {
  const legs = document.createElement("div");
  legs.className = "lb-lessons";
  let n = 0;
  for (const g of p.groups) {
    const leg = document.createElement("section"), h = document.createElement("h3"), ol = document.createElement("ol");
    leg.className = "leg"; h.textContent = g.say;
    for (const l of g.lessons) {
      n++;
      const li = document.createElement("li"), a = document.createElement("a"), state = done.includes(l.id) ? "done" : l === next ? "next" : "";
      a.href = l.href; a.className = `stop ${state}`;
      a.innerHTML = `<span class="no"></span><span class="txt"><b></b><span></span></span>`;
      a.querySelector(".no")!.textContent = state === "done" ? "✓" : String(n);
      a.querySelector("b")!.textContent = l.name; a.querySelector(".txt span")!.textContent = `${l.minutes} min${state === "next" ? " · up next" : ""}`;
      li.append(a); ol.append(li);
    }
    leg.append(h, ol); legs.append(leg);
  }
  return legs;
}

// ---- Build: a shelf per kind of thing you make, yours on it newest first, a fresh one at the front ----
function drawBuild() {
  const box = $(".gr-shelves");
  box.replaceChildren();
  for (const k of KINDS) {
    const mine = saved.filter((s) => s.path === k.path);
    const shelf = document.createElement("section"), h = document.createElement("h3"), row = document.createElement("div");
    shelf.className = "shelf";
    h.innerHTML = `${runeButton(k.path, 26)}<span class="lb"></span><small></small>`;
    h.querySelector(".lb")!.textContent = k.many; h.querySelector("small")!.textContent = `in ${shortName(k.path)}`;
    row.className = "row";
    if (!mine.length) {
      // nothing on this shelf yet: the app's picture and the dare, not an empty box
      row.classList.add("bare");
      row.append(placeCard({ ...cardOf(appPlace(k.path)), kind: "NOTHING HERE YET", name: k.dare, place: null }));
      shelf.append(h, row); box.append(shelf);
      continue;
    }
    const fresh = document.createElement("a");
    fresh.className = "gr-new"; fresh.href = pathOf(k.path).href;
    fresh.innerHTML = `${svg(PLUS, 22)}<span></span>`;
    fresh.querySelector("span")!.textContent = `New ${k.kind.toLowerCase()}`;
    fresh.addEventListener("click", opening(k.path));
    row.append(fresh, ...mine.map((s) => {
      const c = cardOf({ kind: "saved", id: s.id, path: s.path, studio: "", name: s.name });
      const el = placeCard({ ...c, kind: ago(s.at).toUpperCase() });
      return el;
    }));
    shelf.append(h, row); box.append(shelf);
  }
}

// ---- Event: join with a code, host a night, open your rooms to friends ----
const join = $<HTMLFormElement>(".gr-join");
join.addEventListener("submit", (e) => {
  e.preventDefault();
  const to = joinTarget(join.querySelector("input")!.value, location.host);
  if (to.ok) location.assign(to.href);
  else join.querySelector(".why")!.textContent = to.why;
});
function drawEvent() {
  const box = $(".gr-flyers");
  box.replaceChildren(
    placeCard({ ...cardOf(appPlace("event")), kind: "HOST A NIGHT", name: "Take a planned party live" }, { big: true }),
    placeCard({ ...cardOf(appPlace("planner")), kind: "PLAN IT", name: "Draw the field, place the stacks" }),
    ...rooms.slice(0, 4).map((r) => placeCard({ ...cardOf({ kind: "room", id: r.room, path: "playground", studio: r.studio, name: r.name }), kind: `YOUR ROOM · ${words(r.studio)}` })),
  );
}

// ---- next lesson and who's on, under Home ----
function drawLesson() {
  const card = $(".gr-lesson"), done = lessonsDone(), next = LESSONS.find((l) => !done.includes(l.id));
  card.querySelectorAll(":scope > :not(h3)").forEach((n) => n.remove());
  const name = document.createElement("b"), bar = document.createElement("div"), soft = document.createElement("span"), act = document.createElement("a");
  name.style.fontSize = "18px"; name.textContent = next ? next.name : "You've done the whole course";
  bar.className = "bar"; bar.innerHTML = `<i style="width:${Math.round((done.length / LESSONS.length) * 100)}%"></i>`;
  soft.className = "soft"; soft.textContent = `${done.length} of ${LESSONS.length} done`;
  act.className = "act"; act.href = next ? next.href : COURSE_PAGE; act.textContent = next ? (done.length ? "Carry on" : "Start") : "See the course";
  card.append(name, bar, soft, act);
}
const hubView = eq.ready.then(() => token() ? hub({ url: eq.eqosysUrl, token, app: APP }).state() : null).catch(() => null);
async function drawOnNow() {
  const view = await hubView;
  if (!view) return;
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

// ---- back to where you were (#7532): a returning account's Home opens on the last room it was in, and what's new since ----
/** Whether the account has answered: a fresh browser on an old account shows the card once it has. */
let backReady = false;
let since: string[] = [];
/** A new room of your own in your home studio, when you have none there yet: made once a visit, so the card's link holds still. */
let homeRoom: { studio: string; room: string } | null = null;
/** Where "Back to" goes: your home studio when you've starred one (#8094), the last room you were in when it's there, else your newest room there, else a new one; no home, the last room. */
function backTo(home: string, last: { room: string; studio: string; name: string } | null): { room: string; studio: string; name: string } | null {
  if (!home || last?.studio === home) return last;
  const mine = rooms.find((r) => r.studio === home);
  if (mine) return mine;
  if (homeRoom?.studio !== home) homeRoom = { studio: home, room: `my-studio-${[...crypto.getRandomValues(new Uint8Array(4))].map((n) => "abcdefghijkmnpqrstuvwxyz23456789"[n % 32]).join("")}` };
  return { room: homeRoom.room, studio: home, name: "" };
}
function drawBack() {
  const box = $(".gr-back"), y = loadYou(), last = backTo(y.home, y.last);
  // a first visit hasn't joined yet (the join asks instead), so only someone coming back sees it
  box.hidden = !(y.joined && last);
  if (box.hidden || !last) { box.replaceChildren(); return; }
  const name = last.name || words(last.studio);
  const card = placeCard({ href: roomHref(last.room, last.studio, last.name), pic: last.studio || HOME_STUDIO, rune: "playground", kind: "BACK TO", name, place: null, opens: "playground" }, { big: true });
  card.querySelector("a")!.setAttribute("aria-label", `Back to ${name}: go in`);
  card.querySelector(".load")!.textContent = "GO IN";
  box.replaceChildren(card);
  if (!since.length) return;
  const sec = document.createElement("section"), h = document.createElement("h3"), ul = document.createElement("ul");
  sec.className = "gr-card gr-since"; sec.setAttribute("aria-labelledby", "gr-since"); h.id = "gr-since"; h.textContent = "Since you were here";
  for (const line of since) { const li = document.createElement("li"); li.textContent = line; ul.append(li); }
  sec.append(h, ul); box.append(sec);
}
async function loadBack() {
  drawBack();
  // ready once both the account and this browser's rooms are in, or the card points at a made-up room in your home studio (#8140)
  const [onAccount] = await Promise.all([youOnAccount(token, eq.ready), roomsIn]);
  backReady = onAccount;
  drawBack();
  const last = loadYou().last;
  if (!last) return;
  const [view, door] = await Promise.all([hubView, import("./studio/door.ts")]);
  since = sinceLines(last.at, door.invitesIn(view?.notes ?? [], APP, location.origin).filter((i) => i.room !== last.room));
  drawBack();
}
onYou(drawBack);

// ---- the tab rail: the tab in the address (#learn), else the one you land on; "Land here" makes this one it ----
const fromHash = () => check(oneOf(TABS), location.hash.slice(1));
let tab: TabId = fromHash() ?? layout.land;
function show(t: TabId) {
  tab = t;
  history.replaceState(null, "", t === layout.land ? location.pathname + location.search : `#${t}`);
  drawTabs();
}
// Each destination is a big tile: its rune, its word, its line; the one you're in says "You are here"
function drawTabs() {
  const rail = $(".gr-tabs");
  rail.replaceChildren(...TABS.map((t) => {
    const say = TAB_SAY[t], b = document.createElement("button"), on = t === tab;
    b.type = "button"; b.className = "gr-tab"; b.id = `gr-tab-${t}`; b.dataset.tab = t;
    b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(on)); b.setAttribute("aria-controls", `gr-${t}`); b.tabIndex = on ? 0 : -1;
    b.innerHTML = `${runeButton(say.rune, 40, true)}<span class="txt"><span class="lb"></span><span class="ln"></span></span>${on ? `<span class="here">${svg(HERE, 12)}You are here</span>` : ""}${t === layout.land ? `<i class="lands" title="You land here">${svg(FLAG, 11)}</i>` : ""}`;
    b.querySelector(".lb")!.textContent = say.word; b.querySelector(".ln")!.textContent = say.line;
    b.addEventListener("click", () => show(t));
    return b;
  }));
  for (const p of root.querySelectorAll<HTMLElement>(".gr-panel")) { p.hidden = p.dataset.tab !== tab; p.setAttribute("aria-labelledby", `gr-tab-${p.dataset.tab}`); }
  $(".gr-title").textContent = TAB_SAY[tab].title;
  $(".gr-crumb b").textContent = TAB_SAY[tab].word.toUpperCase();
  // Where next: every other destination, under whichever tab you're in
  $(".gr-next .row").replaceChildren(...TABS.filter((t) => t !== tab).map((t) => {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.tab = t;
    b.innerHTML = `${runeButton(TAB_SAY[t].rune, 28, true)}<span class="txt"><b></b><span></span></span>${svg(ARROW, 16)}`;
    b.querySelector("b")!.textContent = TAB_SAY[t].word; b.querySelector(".txt span")!.textContent = TAB_SAY[t].line;
    b.addEventListener("click", () => { show(t); scrollTo({ top: 0, behavior: "smooth" }); root.querySelector<HTMLButtonElement>(`#gr-tab-${t}`)?.focus({ preventScroll: true }); });
    return b;
  }));
  const land = $<HTMLButtonElement>(".gr-land"), here = tab === layout.land;
  land.setAttribute("aria-pressed", String(here)); land.disabled = here;
  land.querySelector("span")!.textContent = here ? "You land here" : "Land here";
  land.title = here ? "The Green Room opens on this tab" : `Open the Green Room on ${TAB_SAY[tab].word}`;
}
$(".gr-tabs").addEventListener("keydown", (e) => {
  const by = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
  if (!by) return;
  e.preventDefault();
  show(TABS[(TABS.indexOf(tab) + by + TABS.length) % TABS.length]!);
  root.querySelector<HTMLButtonElement>(`#gr-tab-${tab}`)?.focus();
});
$(".gr-land").addEventListener("click", () => { arrange({ ...layout, land: tab }); show(tab); });
// the lair's console clock (brand.css .qs-readout) in the panel head, to the minute
const clock = $<HTMLTimeElement>(".gr-clock");
const tick = () => { const d = new Date(), hm = d.toTimeString().slice(0, 5); clock.dateTime = hm; clock.textContent = `Local ${hm}`; };
tick(); setInterval(tick, 15_000);
addEventListener("hashchange", () => { const t = fromHash(); if (t && t !== tab) { tab = t; drawTabs(); } });

function draw() { drawColumn(); drawTabs(); drawHome(); drawStudio(); drawBuild(); if (pick.open) drawPicker(); }

// ---- who you are, Cmd+K, and the account chip (signing out goes back to the front door) ----
function drawName() { $(".gr-name").textContent = eq.login()?.name || "there"; }
const Pick = obj({ id: str(40) });
addCommands([
  { name: "qgreen_open", title: "Open an app…", group: "Qollab Studio", ask: "an app", description: `Open an app by its id: ${PATHS.map((p) => p.id).join(", ")}.`, inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    execute: (args: unknown) => { const p = PATHS.find((x) => x.id === check(Pick, args)?.id); if (!p) return { ok: false, ids: PATHS.map((x) => x.id) }; arrange(opened(layout, p.id), true); location.assign(p.href); return { ok: true, href: p.href }; } },
  { name: "qgreen_studio", title: "My studio", group: "Start", description: "Walk back into your studio, at the keys.", execute: () => { location.assign(STUDIO_START); return { ok: true }; } },
  ...TABS.map((t) => ({ name: `qgreen_tab_${t}`, title: `${TAB_SAY[t].word}: ${TAB_SAY[t].title.toLowerCase()}`, group: "Green Room", description: `Show the Green Room's ${TAB_SAY[t].word} tab.`, execute: () => { show(t); return { ok: true }; } })),
  { name: "qgreen_pin", title: "Pin a place…", group: "Green Room", description: "Pin an app, a room or something you saved to Home.", agent: false, execute: () => void openPicker() },
  { name: "qgreen_map", title: "Full map", group: "Qollab Studio", description: "The three-lane front door: every lane, app, lesson and demo.", execute: () => { location.assign(MAP); return { ok: true }; } },
  ...PATHS.map((p) => ({ name: `qgreen_${p.id}`, title: shortName(p.id), group: "Apps", description: p.does, agent: false, execute: () => { arrange(opened(layout, p.id), true); location.assign(p.href); } })),
]);
const chip = shell.slot("account");
const drawChip = () => eq.accountChip(chip, { onSignIn: () => { drawName(); void pull(); }, onSignOut: () => location.replace(DOOR) });

drawName(); draw(); drawFeatured(); drawLearn(); drawEvent(); drawLesson(); drawChip();
void eq.ready.then(() => { drawName(); if (!eq.login()) location.replace(MAP); });
void pull(); void loadSaved(); void drawOnNow(); void loadBack();
// a new account is asked what it's into, and walked into a room that fits, once (src/join-flow.ts)
void joinOnce({ token, ready: eq.ready });

// ---- the harness: what the page shows, in words, for the journey test and `bun run probe` ----
const harness = {
  state: () => ({
    icons: iconsNow(), arranging: root.classList.contains("arranging"),
    column: [...root.querySelectorAll<HTMLElement>(".gr-sections > [data-sec]")].map((el) => el.dataset.sec ?? ""),
    sections: layout.order.map((s) => ({ id: s, folded: layout.folded.includes(s), apps: [...root.querySelectorAll<HTMLElement>(`.gr-sec[data-sec="${s}"] .app`)].map((a) => a.dataset.app ?? "") })),
    masters: [...root.querySelectorAll<HTMLElement>(".gr-master")].map((b) => b.dataset.sec ?? ""),
    fly: fly.open ? { section: flying, apps: [...fly.querySelectorAll<HTMLElement>(".app")].map((a) => a.dataset.app ?? "") } : null,
    favorites: [...layout.favorites], recent: [...layout.recent],
    destinations: TABS.map((t) => ({ id: t, word: TAB_SAY[t].word, line: TAB_SAY[t].line })),
    here: root.querySelector<HTMLElement>(".gr-tab .here")?.closest<HTMLElement>(".gr-tab")?.dataset.tab ?? null,
    next: [...root.querySelectorAll<HTMLElement>(".gr-next [data-tab]")].map((b) => b.dataset.tab ?? ""),
    featured: [...root.querySelectorAll<HTMLElement>(".gr-featured .gr-place")].map((el) => el.querySelector("b")?.textContent ?? ""),
    tools: [...root.querySelectorAll<HTMLElement>(".gr-kit .gr-place a")].map((a) => a.getAttribute("href") ?? ""),
    tab, land: layout.land, shown: [...root.querySelectorAll<HTMLElement>(".gr-panel")].flatMap((p) => (p.hidden ? [] : [p.dataset.tab])),
    places: layout.places.map((p) => ({ kind: p.kind, id: p.id, name: p.name })),
    home: [...root.querySelectorAll<HTMLElement>(".gr-places .gr-place")].map((el) => ({ name: el.querySelector("b")?.textContent ?? "", href: el.querySelector("a")?.getAttribute("href") ?? "", suggest: el.classList.contains("suggest"), pinned: el.querySelector(".pin")?.getAttribute("aria-pressed") === "true", picture: !!el.querySelector("img") })),
    shelves: [...root.querySelectorAll<HTMLElement>(".shelf")].map((s) => ({ name: s.querySelector("h3 .lb")?.textContent ?? "", items: s.querySelectorAll(".gr-place").length })),
    trail: [...root.querySelectorAll<HTMLElement>(".stop")].map((a) => a.className.replace("stop", "").trim() || "todo"),
    lesson: root.querySelector<HTMLAnchorElement>(".gr-lesson .act")?.getAttribute("href") ?? null,
    backReady, homeStudio: homeStudio(), back: $(".gr-back").hidden ? null : { name: root.querySelector(".gr-back .gr-place b")?.textContent ?? "", href: root.querySelector(".gr-back a")?.getAttribute("href") ?? "", picture: !!root.querySelector(".gr-back img"), since: [...root.querySelectorAll(".gr-since li")].map((li) => li.textContent ?? "") },
  }),
  tab: (t: TabId) => { show(t); return tab; },
  /** Opens a section's apps from its button (icons mode). */
  fly: (s: SectionId) => { root.querySelector<HTMLButtonElement>(`.gr-master[data-sec="${s}"]`)?.click(); return harness.state().fly; },
  /** Opens the picker: what it lists, by group. */
  picker: async () => { await openPicker(); return [...pick.querySelectorAll("section")].map((s) => ({ group: s.querySelector("h3")?.textContent ?? "", rows: s.querySelectorAll("li").length, names: [...s.querySelectorAll("li b")].map((b) => b.textContent ?? ""), home: [...s.querySelectorAll<HTMLElement>('.home-star[aria-pressed="true"]')].map((b) => b.dataset.home ?? "") })); },
};
declare global { interface Window { qgreen: typeof harness } }
window.qgreen = harness;
