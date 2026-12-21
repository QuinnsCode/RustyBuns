// The Green Room: where a signed-in person lands on /door.html instead of the three-lane front door (src/front.ts,
// still there signed out and as "Full map", ?map=1). On the left every app in a narrow column, each its rune
// (src/runes.ts): Favorites (star any app), Recent (the last ten opened), then Learn, Studio and Event; the slider on top
// switches it between words and icons alone. Each section folds; Arrange (the column's foot) lets them move (drag a head,
// or its arrows), and Done locks them again. Along the top one row of tabs. Everything you can open is a block on a plate
// (`plate`), one shape everywhere. Tours comes first: things to try, each ticked once you've done it (src/tours.ts). News
// has a plate per lane and one for what's yours, with what to carry on with under them; Learn, Studio and Event open on their journeys (FLOWS in src/paths.ts), each a plate of numbered steps, then the
// course, every tool, or tonight; Build is your saved things on shelves. Any tab can be the one you land on. All of it is
// kept on the account (/layout, src/green-room-layout.ts), so it follows the person to any device. `qgreen` is the
// harness (test/green-room.test.ts).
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
import { COURSE_PAGE, DOOR, FLOWS, LESSONS, type LearnPath, type Lesson, PATHS, pathOf, savedHref, SECTORS, stepHref, STUDIO_START, type PathId, type SectorId } from "./paths.ts";
import { appsIn, folded, isPinned, Layout, layoutOf, moved, opened, pinned, starred, TABS, type Place, type SectionId, type TabId } from "./green-room-layout.ts";
import { runeButton, RUNES, type RuneId } from "./runes.ts";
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
import { TOURS, toursDone, type Facts } from "./tours.ts";
import { BENCH_KEY, visits } from "./visits.ts";
import { PARTIES, PartiesReply, stored } from "./studio/party.ts";

followTheme();
wearFont(loadFont(), false);

const eq = eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio", skin: SKIN });
const token = () => { const l = eq.login(); return l && eq.fresh(l, 5_000) ? l.token : null; };
/** The full map: the three-lane front door, signed in or not. */
const MAP = `${DOOR}?map=1`;
/** The studio a new account walks into (src/studio/door.ts FIRST_STUDIO), and the picture of "My studio". */
const HOME_STUDIO = "desert-gathering";

// lucide (ISC): grip-vertical, chevron-down, chevron-up, star, layout-grid, pin, plus, sliders-horizontal, flag, x, palette
const svg = (inner: string, size = 14) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const GRIP = '<circle cx="9" cy="6" r="1"/><circle cx="9" cy="12" r="1"/><circle cx="9" cy="18" r="1"/><circle cx="15" cy="6" r="1"/><circle cx="15" cy="12" r="1"/><circle cx="15" cy="18" r="1"/>';
const DOWN = '<path d="m6 9 6 6 6-6"/>', UP = '<path d="m18 15-6-6-6 6"/>';
const STAR = '<path d="M11.5 2.3a.5.5 0 0 1 1 0l2.3 4.7a2 2 0 0 0 1.5 1.1l5.2.8a.5.5 0 0 1 .3.9l-3.8 3.7a2 2 0 0 0-.6 1.8l.9 5.2a.5.5 0 0 1-.8.6l-4.6-2.5a2 2 0 0 0-1.9 0l-4.6 2.5a.5.5 0 0 1-.8-.6l.9-5.2a2 2 0 0 0-.6-1.8L1.2 9.8a.5.5 0 0 1 .3-.9l5.2-.8a2 2 0 0 0 1.5-1.1z"/>';
const GRID = '<rect width="7" height="7" x="3" y="3" rx="1"/><rect width="7" height="7" x="14" y="3" rx="1"/><rect width="7" height="7" x="14" y="14" rx="1"/><rect width="7" height="7" x="3" y="14" rx="1"/>';
const PIN = '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>';
const PLUS = '<path d="M5 12h14"/><path d="M12 5v14"/>';
const SLIDERS = '<path d="M21 4h-7"/><path d="M10 4H3"/><path d="M21 12h-9"/><path d="M8 12H3"/><path d="M21 20h-5"/><path d="M12 20H3"/><path d="M14 2v4"/><path d="M8 10v4"/><path d="M16 18v4"/>';
const FLAG = '<path d="M4 22V4a1 1 0 0 1 .4-.8A6 6 0 0 1 8 2c3 0 5 2 7.333 2q2 0 3.067-.8A1 1 0 0 1 20 4v10a1 1 0 0 1-.4.8A6 6 0 0 1 16 16c-3 0-5-2-8-2a6 6 0 0 0-4 1.528"/>';
const X = '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';
const SORT = '<path d="m21 16-4 4-4-4"/><path d="M17 20V4"/><path d="m3 8 4-4 4 4"/><path d="M7 4v16"/>', CHECK = '<path d="M20 6 9 17l-5-5"/>';
const PALETTE = '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>';

/** Each tab: its word, its rune, and the one line on what you do there (its tip). */
const TAB_SAY: Record<TabId, { word: string; rune: RuneId; line: string }> = {
  tours: { word: "Tours", rune: "favorites", line: "Things to try, ticked once you've done them." },
  news: { word: "News", rune: "recent", line: "Your feed, and everything you can open." },
  learn: { word: SECTORS[0]!.word, rune: "learn", line: SECTORS[0]!.tag },
  studio: { word: SECTORS[1]!.word, rune: "studio", line: SECTORS[1]!.tag },
  build: { word: "Build", rune: "builder", line: "Everything you've made, on shelves." },
  event: { word: SECTORS[2]!.word, rune: "event", line: SECTORS[2]!.tag },
};

const root = document.createElement("div");
root.id = "green";
root.innerHTML = `
<nav class="gr-nav" aria-label="Apps">
  <div class="gr-view" role="group" aria-label="The column shows"><button type="button" data-view="icons" aria-label="Icons" title="Just icons">${svg(GRID, 13)}</button><button type="button" data-view="words" aria-label="Words" title="Icons and names">Aa</button></div>
  <div class="gr-sections"></div>
  <div class="gr-foot"><button class="gr-arrange" type="button" aria-pressed="false"></button><button class="gr-colours" type="button" aria-haspopup="dialog" aria-label="Colours" title="Colours">${svg(PALETTE, 16)}</button></div>
</nav>
<main class="gr-main">
  <div class="gr-body">
    <div class="gr-top"><div class="gr-tabs" role="tablist" aria-label="Where to go"></div><button class="gr-land" type="button">${svg(FLAG, 14)}<span></span></button><button class="gr-custom" type="button" aria-haspopup="dialog" title="Customize your Green Room">${svg(SLIDERS, 15)}<span>Customize your Green Room</span></button></div>
    <div class="gr-panels">
      <section class="gr-panel" id="gr-tours" role="tabpanel" data-tab="tours"><div class="gr-trail-head"><div class="bar"><i></i></div><span></span></div><ol class="gr-asks"></ol></section>
      <section class="gr-panel" id="gr-news" role="tabpanel" data-tab="news" hidden>
        <div class="gr-map"></div>
        <h2 class="gr-h">Carry on</h2>
        <div class="gr-cont"><div class="gr-hero"><div class="gr-mine"></div><div class="gr-back" hidden></div></div><div class="gr-list"></div></div>
        <section class="gr-card gr-on" aria-labelledby="gr-on" hidden><h3 id="gr-on">On now</h3><ul></ul></section>
      </section>
      <section class="gr-panel" id="gr-learn" role="tabpanel" data-tab="learn" hidden><div class="gr-map" data-lane="learn"></div><div class="gr-trail"></div></section>
      <section class="gr-panel" id="gr-studio" role="tabpanel" data-tab="studio" hidden><div class="gr-map" data-lane="studio"></div><div class="gr-kit"></div></section>
      <section class="gr-panel" id="gr-build" role="tabpanel" data-tab="build" hidden><div class="gr-shelves"></div></section>
      <section class="gr-panel" id="gr-event" role="tabpanel" data-tab="event" hidden>
        <form class="gr-join" novalidate><label for="gr-code">Got a code?</label><input id="gr-code" type="text" placeholder="Code or link" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="go"><button type="submit">Join</button><p class="why" role="alert"></p></form>
        <div class="gr-map" data-lane="event"></div>
        <div class="gr-flyers"></div>
      </section>
    </div>
  </div>
</main>
<dialog class="gr-pick" aria-labelledby="gr-pick-h"><header><h2 id="gr-pick-h">Customize your Green Room</h2><button class="x" type="button" aria-label="Close">${svg(X, 18)}</button></header><p class="say">Pin what you want on your News tab.</p><div class="lists"></div></dialog>
<dialog class="gr-scheme" aria-labelledby="gr-scheme-h"><header><h2 id="gr-scheme-h">Colours</h2><button class="x" type="button" aria-label="Close">${svg(X, 18)}</button></header><div class="body"></div></dialog>`;
document.body.append(root);
// the shared bar (shell.ts) over the column and the middle: the page's name in its name slot, Where to? its search, the account at its right
const shell = mountShell({ into: root, search: "Where to?", account: false, eq });
shell.slot("name").innerHTML = `<div class="hi"><h1>Green Room</h1><p class="gr-sub"></p></div>`;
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
shell.you.add("look", { name: "Full map", line: () => "Every place on one map", href: MAP }, { name: "Icons or words", line: () => layout.icons ? "The column shows icons" : "The column shows words", run: () => arrange({ ...layout, icons: !layout.icons }) });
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
  layout = layoutOf(kept); pulled = true;
  try { localStorage.setItem(KEEP, JSON.stringify(layout)); } catch { /* as above */ }
  if (!location.hash) tab = layout.land;
  draw();
}

const SAY: Record<SectionId, { word: string; rune: RuneId }> = {
  favorites: { word: "Favorites", rune: "favorites" }, recent: { word: "Recent", rune: "recent" },
  learn: { word: SECTORS[0]!.word, rune: "learn" }, studio: { word: SECTORS[1]!.word, rune: "studio" },
  event: { word: SECTORS[2]!.word, rune: "event" },
};
/** An app by what it is ("Music DAW"); its own name ("QDAW") goes small under it. */
const shortName = (id: PathId) => pathOf(id).is;
/** Opening an app from the Green Room puts it first in Recent. */
const opening = (id: PathId) => () => arrange(opened(layout, id), true);

/** One app's row: its button and name, and its star. */
function appRow(id: PathId): HTMLLIElement {
  const p = pathOf(id), fav = layout.favorites.includes(id), li = document.createElement("li");
  li.innerHTML = `<a class="app" href="${p.href}">${runeButton(id)}<span class="nm"></span></a><button class="star" type="button" aria-pressed="${fav}">${svg(STAR, 16)}</button>`;
  const a = li.querySelector<HTMLAnchorElement>("a")!, star = li.querySelector<HTMLButtonElement>(".star")!;
  a.dataset.app = id; a.title = `${shortName(id)} (${p.name}): ${p.does}`; a.querySelector(".nm")!.textContent = shortName(id);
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

// ---- the column: sections of apps, with their names or as icons alone ----
let dragging: SectionId | null = null;
/** The column stands still until you press Arrange: then each head shows its grip and arrows, and Done puts them away.
 *  Each visit opens locked. */
let arranging = false;
function drawColumn() {
  root.classList.toggle("icons", layout.icons);
  root.classList.toggle("arranging", arranging);
  const arr = $<HTMLButtonElement>(".gr-arrange");
  arr.setAttribute("aria-pressed", String(arranging));
  arr.title = arranging ? "Done arranging" : "Arrange the column"; arr.setAttribute("aria-label", arr.title);
  arr.innerHTML = svg(arranging ? CHECK : SORT, 16);
  for (const b of root.querySelectorAll<HTMLElement>(".gr-view button")) b.setAttribute("aria-pressed", String((b.dataset.view === "icons") === layout.icons));
  const box = $(".gr-sections");
  box.replaceChildren();
  for (const s of layout.order) {
    const ids = listed(s);
    if (!arranging && !ids.length && (s === "favorites" || s === "recent")) continue; // an empty Favorites or Recent stays out of the way until Arrange
    box.append(section(s, ids));
  }
}
/** A section's apps as the column lists them: Recent leaves out an app its own section already shows below it (open, or
 *  as icons, where none is folded), so nothing is listed twice. */
function listed(s: SectionId): PathId[] {
  const ids = appsIn(layout, s);
  if (s !== "recent") return ids;
  const below = layout.order.slice(layout.order.indexOf("recent") + 1).filter((b) => layout.icons || !layout.folded.includes(b));
  return ids.filter((id) => !below.some((b) => appsIn(layout, b).includes(id)));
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
for (const b of root.querySelectorAll<HTMLElement>(".gr-view button")) b.addEventListener("click", () => { arranging = false; arrange({ ...layout, icons: b.dataset.view === "icons" }); });
// Arrange from icons first brings the names back, since only the named column moves
$(".gr-arrange").addEventListener("click", () => {
  arranging = !arranging;
  if (layout.icons) arrange({ ...layout, icons: false }); else drawColumn();
});

{
  const d = $<HTMLDialogElement>(".gr-pick");
  d.addEventListener("click", (e) => { if (e.target === d) d.close(); }); // the dark around it
  d.querySelector(".x")!.addEventListener("click", () => d.close());
}

// ---- plates: everything you can open, one shape (a coloured plate, small blocks, a word under each) ----
interface Block { rune: RuneId; word: string; also?: string; href: string; tip: string; opens: PathId | null }
/** A plate in its lane's colour. `steps` numbers the blocks and joins them up: a journey, done left to right. */
function plate(title: string, lane: SectorId | "yours", blocks: readonly Block[], steps = false): HTMLElement {
  const el = document.createElement("section"), h = document.createElement("h3"), ol = document.createElement(steps ? "ol" : "ul");
  el.className = `gr-plate${steps ? " walk" : ""}`; el.dataset.plate = lane; h.textContent = title;
  ol.append(...blocks.map((b, i) => {
    const li = document.createElement("li"), a = document.createElement("a");
    a.href = b.href; a.title = b.tip;
    a.innerHTML = `<span class="blk"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${RUNES[b.rune].d}"/></svg></span><span class="w"></span>`;
    a.querySelector(".w")!.textContent = steps ? `${i + 1}. ${b.word}` : b.word;
    if (b.also) { const own = document.createElement("small"); own.textContent = b.also; a.append(own); }
    if (b.opens) a.addEventListener("click", opening(b.opens));
    li.append(a);
    return li;
  }));
  el.append(h, ol);
  return el;
}
const appBlock = (id: PathId): Block => ({ rune: id, word: shortName(id), also: pathOf(id).name, href: pathOf(id).href, tip: pathOf(id).does, opens: id });
/** Each lane's journeys (FLOWS), on its own tab. */
function drawJourneys() {
  for (const box of root.querySelectorAll<HTMLElement>(".gr-map[data-lane]")) box.replaceChildren(...FLOWS.filter((x) => x.lane === box.dataset.lane)
    .map((x) => plate(x.who, x.lane, x.steps.map((st) => ({ rune: st.path, word: st.say, href: stepHref(st), tip: st.does, opens: st.path })), !x.any)));
}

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
  return { href: pathOf(p.path).href, pic: APP_PIC[p.path] ?? null, rune: p.path, kind: pathOf(p.path).name, name: shortName(p.path), place: p, opens: p.path };
}
const appPlace = (id: PathId): Place => ({ kind: "app", id, path: id, studio: "", name: "" });
const MY_STUDIO: Card = { href: STUDIO_START, pic: HOME_STUDIO, rune: "studio", kind: "YOUR STUDIO", name: "My studio", place: null, opens: null };

/** A place card: the picture (the rune in its colour until it loads, or if it's missing), what it is, and Load in. */
function placeCard(c: Card, o: { big?: boolean } = {}): HTMLElement {
  const wrap = document.createElement("div");
  wrap.className = `gr-place${o.big ? " big" : ""}`;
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
  b.setAttribute("aria-label", on ? `Unpin ${name} from News` : `Pin ${name} to News`); b.title = on ? "Unpin from News" : "Pin to News";
  b.innerHTML = svg(PIN, 16);
  b.addEventListener("click", () => arrange(pinned(layout, p)));
  return b;
}

// ---- News: a plate per lane and one for yours, then what to carry on with ----
function drawNews() {
  const yours = plate("Yours", "yours", [{ rune: "studio", word: MY_STUDIO.name, href: MY_STUDIO.href, tip: "Walk back into your studio, at the keys", opens: null },
    ...layout.places.map(cardOf).map((c): Block => ({ rune: c.rune, word: c.name, href: c.href, tip: `${c.name}, ${c.kind.toLowerCase()}`, opens: c.opens }))]);
  $("#gr-news .gr-map").replaceChildren(...SECTORS.map((x) => plate(x.word, x.id, PATHS.filter((p) => p.sector === x.id).map((p) => appBlock(p.id)))), yours);
  $(".gr-mine").replaceChildren(placeCard(MY_STUDIO, { big: true }));
  drawNext();
}
/** Three small things to do next: your next lesson, your last app, a night to host. */
function drawNext() {
  const done = lessonsDone(), next = LESSONS.find((l) => !done.includes(l.id)), last = layout.recent.find((id) => id !== "learn" && id !== "event") ?? "daw";
  const items: { id: string; say: string; name: string; href: string; pic: string | undefined; opens: PathId }[] = [
    { id: "lesson", say: `Next lesson, ${done.length} of ${LESSONS.length} done`, name: next ? next.name : "See the whole course", href: next ? next.href : COURSE_PAGE, pic: APP_PIC.learn, opens: "learn" },
    { id: "app", say: layout.recent.includes(last) ? "Last open" : "Make a beat", name: shortName(last), href: pathOf(last).href, pic: APP_PIC[last], opens: last },
    { id: "host", say: "Take a planned party live", name: "Host a night", href: pathOf("event").href, pic: APP_PIC.event, opens: "event" },
  ];
  $(".gr-list").replaceChildren(...items.map((x) => {
    const a = document.createElement("a");
    a.href = x.href; a.dataset.next = x.id;
    a.innerHTML = `<span class="shot">${x.pic ? `<img src="/places/${x.pic}.jpg" alt="" width="360" height="225" decoding="async">` : ""}</span><span class="txt"><b></b><span></span></span>`;
    a.querySelector("b")!.textContent = x.name; a.querySelector(".txt span")!.textContent = x.say;
    a.addEventListener("click", opening(x.opens));
    return a;
  }));
}

// ---- Studio: every tool in the studio lane, with what it has in it, and your studio first ----
function drawStudio() {
  $(".gr-kit").replaceChildren(placeCard(MY_STUDIO, { big: true }), ...PATHS.filter((p) => p.sector === "studio" && p.id !== "playground")
    .map((p) => placeCard({ ...cardOf(appPlace(p.id)), kind: p.features.toUpperCase() })));
}

$(".gr-custom").addEventListener("click", () => void openPicker());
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
  drawNews(); drawEvent(); drawBack();
}
const roomsIn = loadRooms();
interface Saved { kind: string; path: PathId; id: string; name: string; at: number }
let saved: Saved[] = [];
/** Whether something you built has a 3D model of your own in it. */
let ownModel = false;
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
  ownModel = !!lists[0]?.some((d) => d.def.models?.length);
  drawBuild(); drawTours();
  if (pick.open) drawPicker();
}

// ---- Tours: things to try, each ticked from what you've really done (src/tours.ts) ----
/** Your parties: this browser's, then the account's once it answers. */
let parties = (() => { try { return stored(localStorage.getItem(PARTIES)); } catch { return stored(null); } })();
/** Whether the account's layout is in: until then a tick is only shown, so this browser's copy never overwrites it. */
let pulled = false;
async function loadParties() {
  await eq.ready;
  const t = token(), got = t ? await getJson(`${location.origin}/parties?token=${encodeURIComponent(t)}`, PartiesReply).catch(() => null) : null;
  if (got) { parties = got.store; drawTours(); }
}
function facts(): Facts {
  const done = lessonsDone(), next = LESSONS.find((l) => !done.includes(l.id));
  let board = false;
  try { board = !!localStorage.getItem(BENCH_KEY); } catch { /* no storage: no board */ }
  return { apps: [...visits(), ...layout.recent], saved: saved.map((s) => s.path), jammed: !!loadYou().last, board, model: ownModel,
    lessons: { done: done.length, of: LESSONS.length, next: next ? next.href : COURSE_PAGE },
    hosted: !!parties.live || parties.parties.some((p) => p.when !== null && p.when < Date.now()) };
}
function drawTours() {
  const f = facts(), done = toursDone(f, layout.tours), open = TOURS.filter((t) => !t.soon), next = open.find((t) => !done.includes(t.id));
  if (pulled && done.some((id) => !layout.tours.includes(id))) return arrange({ ...layout, tours: done }); // which draws again
  $<HTMLElement>("#gr-tours .bar i").style.width = `${Math.round((done.length / open.length) * 100)}%`;
  $("#gr-tours .gr-trail-head span").textContent = `${done.length} of ${open.length} done`;
  $(".gr-asks").replaceChildren(...TOURS.map((t) => {
    const li = document.createElement("li"), a = document.createElement(t.soon ? "div" : "a"), p = t.at(f);
    const state = t.soon ? "soon" : done.includes(t.id) ? "done" : t === next ? "next" : "todo";
    a.className = `ask ${state}`; a.dataset.tour = t.id;
    a.innerHTML = `<span class="shot"><img src="/places/${t.pic}.jpg" alt="" width="360" height="225" loading="lazy" decoding="async"></span><span class="txt"><b></b><span></span></span><span class="mark"></span>`;
    a.querySelector("b")!.textContent = t.ask; a.querySelector(".txt span")!.textContent = t.does;
    const mark = a.querySelector(".mark")!;
    if (state === "done") mark.innerHTML = svg(CHECK, 16);
    mark.append({ soon: "Soon", done: "Done", next: "Start here", todo: "Not yet" }[state]);
    if (state !== "done" && p.of > 1 && p.at) mark.append(` · ${p.at} of ${p.of}`);
    if (a instanceof HTMLAnchorElement) { a.href = t.href(f); a.addEventListener("click", opening(t.opens)); }
    li.append(a);
    return li;
  }));
  drawSub();
}
/** The line under the page's name: what this tab is. */
function drawSub() {
  $(".gr-sub").textContent = tab === "news" ? "Qollab Studio News + Your Feed" : tab === "tours" ? `Your tours: ${$("#gr-tours .gr-trail-head span").textContent}` : TAB_SAY[tab].line;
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

// ---- who's on, under News ----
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

// ---- back to where you were (#7532): a returning account's News opens on the last room it was in, and what's new since ----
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
  $(".gr-mine").hidden = !box.hidden; // one big card: the room you were in, else your studio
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
onYou(() => { drawBack(); drawTours(); });

// ---- the tab rail: the tab in the address (#learn), else the one you land on; "Land here" makes this one it ----
const fromHash = () => check(oneOf(TABS), location.hash.slice(1));
let tab: TabId = fromHash() ?? layout.land;
function show(t: TabId) {
  tab = t;
  history.replaceState(null, "", t === layout.land ? location.pathname + location.search : `#${t}`);
  drawTabs();
}
function drawTabs() {
  $(".gr-tabs").replaceChildren(...TABS.map((t) => {
    const say = TAB_SAY[t], b = document.createElement("button"), on = t === tab;
    b.type = "button"; b.className = "gr-tab"; b.id = `gr-tab-${t}`; b.dataset.tab = t; b.title = say.line;
    b.setAttribute("role", "tab"); b.setAttribute("aria-selected", String(on)); b.setAttribute("aria-controls", `gr-${t}`); b.tabIndex = on ? 0 : -1;
    b.innerHTML = `<svg width="16" height="16" viewBox="0 0 24 24" aria-hidden="true"><path d="${RUNES[say.rune].d}"/></svg><span></span>`;
    b.querySelector("span")!.textContent = say.word;
    b.addEventListener("click", () => show(t));
    return b;
  }));
  for (const p of root.querySelectorAll<HTMLElement>(".gr-panel")) { p.hidden = p.dataset.tab !== tab; p.setAttribute("aria-labelledby", `gr-tab-${p.dataset.tab}`); }
  const land = $<HTMLButtonElement>(".gr-land"), here = tab === layout.land;
  land.setAttribute("aria-pressed", String(here)); land.disabled = here;
  land.querySelector("span")!.textContent = here ? "Opens here" : "Open here";
  drawSub();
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
addEventListener("hashchange", () => { const t = fromHash(); if (t && t !== tab) { tab = t; drawTabs(); } });

function draw() { drawColumn(); drawTabs(); drawTours(); drawNews(); drawStudio(); drawBuild(); if (pick.open) drawPicker(); }

// ---- Cmd+K, and the account chip (signing out goes back to the front door) ----
const Pick = obj({ id: str(40) });
addCommands([
  { name: "qgreen_open", title: "Open an app…", group: "Qollab Studio", ask: "an app", description: `Open an app by its id: ${PATHS.map((p) => p.id).join(", ")}.`, inputSchema: { type: "object", properties: { id: { type: "string" } }, required: ["id"] },
    execute: (args: unknown) => { const p = PATHS.find((x) => x.id === check(Pick, args)?.id); if (!p) return { ok: false, ids: PATHS.map((x) => x.id) }; arrange(opened(layout, p.id), true); location.assign(p.href); return { ok: true, href: p.href }; } },
  { name: "qgreen_studio", title: "My studio", group: "Start", description: "Walk back into your studio, at the keys.", execute: () => { location.assign(STUDIO_START); return { ok: true }; } },
  ...TABS.map((t) => ({ name: `qgreen_tab_${t}`, title: `${TAB_SAY[t].word} tab`, group: "Green Room", description: `Show the Green Room's ${TAB_SAY[t].word} tab.`, execute: () => { show(t); return { ok: true }; } })),
  { name: "qgreen_pin", title: "Customize your Green Room…", group: "Green Room", description: "Pin an app, a room or something you saved to News.", agent: false, execute: () => void openPicker() },
  { name: "qgreen_map", title: "Full map", group: "Qollab Studio", description: "The three-lane front door: every lane, app, lesson and demo.", execute: () => { location.assign(MAP); return { ok: true }; } },
  ...PATHS.map((p) => ({ name: `qgreen_${p.id}`, title: shortName(p.id), group: "Apps", description: p.does, agent: false, execute: () => { arrange(opened(layout, p.id), true); location.assign(p.href); } })),
]);
const chip = shell.slot("account");
const drawChip = () => eq.accountChip(chip, { onSignIn: () => void pull(), onSignOut: () => location.replace(DOOR) });

draw(); drawJourneys(); drawLearn(); drawEvent(); drawChip();
void eq.ready.then(() => { if (!eq.login()) location.replace(MAP); });
void pull(); void loadSaved(); void loadParties(); void drawOnNow(); void loadBack();
// a new account is asked what it's into, and walked into a room that fits, once (src/join-flow.ts)
void joinOnce({ token, ready: eq.ready });

// ---- the harness: what the page shows, in words, for the journey test and `bun run probe` ----
const harness = {
  state: () => ({
    icons: layout.icons, arranging: root.classList.contains("arranging"),
    column: [...root.querySelectorAll<HTMLElement>(".gr-sections > [data-sec]")].map((el) => el.dataset.sec ?? ""),
    sections: layout.order.map((s) => ({ id: s, folded: layout.folded.includes(s), apps: [...root.querySelectorAll<HTMLElement>(`.gr-sec[data-sec="${s}"] .app`)].map((a) => a.dataset.app ?? "") })),
    favorites: [...layout.favorites], recent: [...layout.recent],
    destinations: TABS.map((t) => ({ id: t, word: TAB_SAY[t].word, line: TAB_SAY[t].line })),
    here: root.querySelector<HTMLElement>('.gr-tab[aria-selected="true"]')?.dataset.tab ?? null,
    plates: [...root.querySelectorAll<HTMLElement>(".gr-panel:not([hidden]) .gr-plate")].map((el) => ({ title: el.querySelector("h3")?.textContent ?? "", steps: el.classList.contains("walk"), blocks: [...el.querySelectorAll("a")].map((a) => ({ name: a.querySelector(".w")?.textContent ?? "", href: a.getAttribute("href") ?? "" })) })),
    tools: [...root.querySelectorAll<HTMLElement>(".gr-kit .gr-place a")].map((a) => a.getAttribute("href") ?? ""),
    tours: [...root.querySelectorAll<HTMLElement>(".ask")].map((a) => ({ id: a.dataset.tour ?? "", state: a.className.replace("ask ", ""), href: a.getAttribute("href") })), sub: $(".gr-sub").textContent,
    tab, land: layout.land, shown: [...root.querySelectorAll<HTMLElement>(".gr-panel")].flatMap((p) => (p.hidden ? [] : [p.dataset.tab])),
    places: layout.places.map((p) => ({ kind: p.kind, id: p.id, name: p.name })),
    shelves: [...root.querySelectorAll<HTMLElement>(".shelf")].map((s) => ({ name: s.querySelector("h3 .lb")?.textContent ?? "", items: s.querySelectorAll(".gr-place").length })),
    trail: [...root.querySelectorAll<HTMLElement>(".stop")].map((a) => a.className.replace("stop", "").trim() || "todo"),
    lesson: root.querySelector<HTMLAnchorElement>('.gr-list [data-next="lesson"]')?.getAttribute("href") ?? null,
    backReady, homeStudio: homeStudio(), back: $(".gr-back").hidden ? null : { name: root.querySelector(".gr-back .gr-place b")?.textContent ?? "", href: root.querySelector(".gr-back a")?.getAttribute("href") ?? "", picture: !!root.querySelector(".gr-back img"), since: [...root.querySelectorAll(".gr-since li")].map((li) => li.textContent ?? "") },
  }),
  tab: (t: TabId) => { show(t); return tab; },
  /** Opens the picker: what it lists, by group. */
  picker: async () => { await openPicker(); return [...pick.querySelectorAll("section")].map((s) => ({ group: s.querySelector("h3")?.textContent ?? "", rows: s.querySelectorAll("li").length, names: [...s.querySelectorAll("li b")].map((b) => b.textContent ?? ""), home: [...s.querySelectorAll<HTMLElement>('.home-star[aria-pressed="true"]')].map((b) => b.dataset.home ?? "") })); },
};
declare global { interface Window { qgreen: typeof harness } }
window.qgreen = harness;
