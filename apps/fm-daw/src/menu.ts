// Qollab Studio's front door as a game's level select (#6879), on /door.html?menu=1 while the owner tries it (the door
// without it is src/front.ts, untouched). One calm night sky, the eqosys login's (apps/eqosys Sky.tsx, its look copied
// here in CSS), behind three levels: Learn, Studio and Event, one in front at a time as its diorama (menu-scene.ts), its
// name and one line. Left and right switch (arrow keys, a swipe, the two chevrons; it stops at the ends), Enter or a
// click on the diorama opens that level's landing: the diorama small, a big Enter, Settings and the level's things.
// Every link the old door's lane cards and flow table had is on one of the three landings. Without WebGL the dioramas
// are flat pictures, with the same controls. `qmenu` is the harness (test/front-door-menu.test.ts, `bun run probe`).
import "./brand.css";
import "./studio/fonts.css";
import "./menu.css";
import { mulberry32 } from "@rustybuns/util";
import { eqosys } from "@rustybuns/util/eqosys";
import { addCommands } from "@rustybuns/util/commands";
import { mountPalette } from "@rustybuns/util/palette";
import { APP, EQOSYS, SIGN_IN_FROM } from "./account.ts";
import { SKIN } from "./guest-list.ts";
import { DOOR_OPEN, FLOWS, HOW_IT_WORKS, iconSvg, LESSON_GROUPS, PATHS, pathLessons, pathOf, SECTORS, stepHref, TONES, type LearnPath, type Path, type Sector, type SectorId, type Subject } from "./paths.ts";
import { joinDialog } from "./join-dialog.ts";
import { followTheme, loadTheme, saveTheme, THEMES, type Theme } from "./ui/theme.ts";
import { FONTS, loadFont, wearFont } from "./studio/font-pick.ts";
import { hasWebGL, mountDioramas } from "./menu-scene.ts";

// lucide (ISC): chevron-left, chevron-right, settings, x, house, log-in, atom, zap
const CHEVRON_LEFT = '<path d="m15 18-6-6 6-6"/>';
const CHEVRON_RIGHT = '<path d="m9 18 6-6-6-6"/>';
const SETTINGS = '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>';
const CLOSE = '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>';
const HOUSE = '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>';
const LOG_IN = '<path d="m10 17 5-5-5-5"/><path d="M15 12H3"/><path d="M15 3h4a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2h-4"/>';
const ATOM = '<circle cx="12" cy="12" r="1"/><path d="M20.2 20.2c2.04-2.03.02-7.36-4.5-11.9-4.54-4.52-9.87-6.54-11.9-4.5-2.04 2.03-.02 7.36 4.5 11.9 4.54 4.52 9.87 6.54 11.9 4.5Z"/><path d="M15.7 15.7c4.52-4.54 6.54-9.87 4.5-11.9-2.03-2.04-7.36-.02-11.9 4.5-4.52 4.54-6.54 9.87-4.5 11.9 2.03 2.04 7.36.02 11.9-4.5Z"/>';
const ZAP = '<path d="M4 14a1 1 0 0 1-.78-1.63l9.9-10.2a.5.5 0 0 1 .86.46l-1.92 6.02A1 1 0 0 0 13 10h7a1 1 0 0 1 .78 1.63l-9.9 10.2a.5.5 0 0 1-.86-.46l1.92-6.02A1 1 0 0 0 11 14z"/>';
/** The picture a level is without WebGL: its plinth, flat, with its icon standing on it. */
const ICONS: Record<SectorId, string> = { learn: pathOf("learn").icon, studio: SECTORS[1]!.start.icon, event: pathOf("event").icon };

followTheme();
wearFont(loadFont(), false);
addEventListener("pageshow", () => wearFont(loadFont(), false));

const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = "", html = "") => { const e = document.createElement(tag); if (cls) e.className = cls; if (html) e.innerHTML = html; return e; };
const sectorOf = (id: SectorId) => SECTORS.find((s) => s.id === id)!;
const isSector = (v: string): v is SectorId => SECTORS.some((s) => s.id === v);

// the sky: eqosys's login at night, held still but for the stars' twinkle (Sky.tsx's look: the night gradient, three
// layers of stars on box-shadows, the milky way's haze, the last of the dusk on the horizon, two hills)
const rnd = mulberry32(7);
const dots = (n: number) => Array.from({ length: n }, () => `${(rnd() * 100).toFixed(1)}vw ${(rnd() * 70).toFixed(1)}vh #fff`).join(",");
const sky = el("div", "sky");
sky.setAttribute("aria-hidden", "true");
sky.innerHTML = `<i class="dusk"></i><i class="milk"></i><i class="stars far"></i><i class="stars mid"></i><i class="stars near"></i><i class="hill back"></i><i class="hill"></i>`;
for (const [cls, n] of [["far", 260], ["mid", 90], ["near", 24]] as const) sky.querySelector<HTMLElement>(`.${cls}`)!.style.boxShadow = dots(n);

const root = el("div");
root.id = "menu";
const account = el("div", "account");
const prev = el("button", "nav prev", iconSvg(CHEVRON_LEFT, 34)), next = el("button", "nav next", iconSvg(CHEVRON_RIGHT, 34));
prev.type = next.type = "button"; prev.setAttribute("aria-label", "Previous level"); next.setAttribute("aria-label", "Next level");
const track = el("div", "track");
const levels = el("section", "levels");
levels.setAttribute("aria-label", "Levels"); levels.setAttribute("aria-roledescription", "carousel");
const title = el("div", "title", `<h1 class="name"></h1><p class="subline"></p>`);
title.setAttribute("aria-live", "polite");
levels.append(prev, track, next);
const landing = el("section", "landing");
landing.id = "landing"; landing.hidden = true;
root.append(sky, account, levels, title, landing);
document.body.append(root);

/** A level's art: a canvas for the picture and one under it for its glow, or the flat picture without WebGL. */
function art(s: Sector, webgl: boolean, cls = "art") {
  const box = el("div", cls);
  box.style.setProperty("--tone", TONES[s.id]);
  if (!webgl) {
    box.classList.add("flat");
    box.innerHTML = `<svg viewBox="0 0 240 240" aria-hidden="true"><polygon points="120,118 222,168 120,218 18,168" fill="#22252e"/><polygon points="18,168 120,218 120,236 18,186" fill="#15171d"/><polygon points="222,168 120,218 120,236 222,186" fill="#0e1014"/><polyline points="18,180 120,230 222,180" fill="none" stroke="var(--tone)" stroke-width="3"/><g transform="translate(66 34) scale(4.5)" fill="none" stroke="var(--tone)" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round">${ICONS[s.id]}</g></svg>`;
    return { box, slot: null };
  }
  const glow = el("canvas", "glow"), pic = el("canvas", "pic");
  glow.setAttribute("aria-hidden", "true"); pic.setAttribute("aria-hidden", "true");
  box.append(glow, pic);
  return { box, slot: { id: s.id, tone: TONES[s.id], canvas: pic, glow } };
}

// `&flat=1` shows the pictures a browser without WebGL gets
const webgl = new URLSearchParams(location.search).get("flat") !== "1" && hasWebGL();
const scenes = webgl ? mountDioramas() : null;
const cards = SECTORS.map((s, i) => {
  const fig = el("button", "level");
  fig.type = "button"; fig.dataset.level = s.id; fig.style.setProperty("--tone", TONES[s.id]);
  fig.setAttribute("aria-label", `${s.word}: ${s.tag}`);
  const a = art(s, webgl);
  fig.append(a.box);
  fig.addEventListener("click", () => { if (i === at) open(); else go(i); });
  track.append(fig);
  return { s, fig, slot: a.slot };
});

let at = 0, open_: SectorId | null = null;
function show() {
  cards.forEach((c, i) => {
    c.fig.style.setProperty("--o", String(i - at));
    c.fig.classList.toggle("front", i === at);
    c.fig.classList.toggle("far", Math.abs(i - at) > 1);
    c.fig.tabIndex = i === at ? 0 : -1;
    c.fig.setAttribute("aria-hidden", String(i !== at));
  });
  const s = cards[at]!.s;
  root.style.setProperty("--tone", TONES[s.id]);
  title.querySelector(".name")!.textContent = s.word;
  title.querySelector(".subline")!.textContent = s.tag;
  prev.disabled = at === 0; next.disabled = at === cards.length - 1;
}
/** Brings level `i` to the front (it stops at the ends): it alone moves, the one that was in front is drawn still. */
function go(i: number) {
  const to = Math.max(0, Math.min(cards.length - 1, i));
  if (to === at) return;
  const was = cards[at]!;
  at = to; show();
  if (scenes && was.slot) scenes.still(was.slot);
  if (scenes) scenes.front(cards[at]!.slot);
}
prev.addEventListener("click", () => go(at - 1));
next.addEventListener("click", () => go(at + 1));

// a swipe across the levels: far enough sideways, and more sideways than down
let down: { x: number; y: number } | null = null, swiped = false;
levels.addEventListener("pointerdown", (e) => { down = { x: e.clientX, y: e.clientY }; });
levels.addEventListener("pointerup", (e) => {
  if (!down) return;
  const dx = e.clientX - down.x, dy = e.clientY - down.y;
  down = null;
  swiped = Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy);
  if (swiped) go(at + (dx < 0 ? 1 : -1));
});
// a swipe ends in a click on whatever it started on: that click must not open a level
levels.addEventListener("click", (e) => { if (swiped) { swiped = false; e.stopPropagation(); } }, true);

// --- the landings --------------------------------------------------------------------------------------------------

const eq = eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio", skin: SKIN });
const join = joinDialog();
const token = () => { const l = eq.login(); return l && eq.fresh(l, 5_000) ? l.token : null; };

/** A tile: an icon, a name and what it does, a link to it. */
function tile(href: string, icon: string, name: string, does: string, data: Record<string, string> = {}) {
  const li = el("li"), a = el("a", "", iconSvg(icon, 26));
  a.href = href; a.title = does;
  Object.assign(a.dataset, data);
  const b = el("b"), d = el("small");
  b.textContent = name; d.textContent = does;
  a.append(b, d); li.append(a);
  return li;
}
function group(say: string, tiles: HTMLElement[]) {
  const sec = el("section", "group"), h = el("h3"), ul = el("ul", "tiles");
  h.textContent = say; ul.append(...tiles); sec.append(h, ul);
  return sec;
}
const appTile = (p: Path) => tile(p.href, p.icon, p.name, p.features, { app: p.id });
/** A "How it works" path's picture: its subject's (the atom, a bolt, the board; the set-up course's cap). */
const SUBJECT_ICON: Record<Subject, string> = { physics: ATOM, ee: ZAP, boards: pathOf("builder").icon, setup: pathOf("learn").icon };
/** What a path is called on the landing and in Cmd+K: an Explore track says so. */
const pathName = (p: LearnPath) => (p.level === "explore" ? `Explore: ${p.name}` : p.name);
/** A path's tile: it opens on its first lesson, and says how many there are and why. */
function pathTile(p: LearnPath) {
  const all = pathLessons(p), first = all[0]!;
  return tile(first.href, SUBJECT_ICON[p.subject], p.name, `${all.length} lesson${all.length === 1 ? "" : "s"}. ${p.why}`, { path: p.id });
}
/** Learn's landing past the course: the "How it works" paths, the Explore tracks, and the walks' stops among them. */
function learnGroups(): HTMLElement[] {
  const out: HTMLElement[] = [], formal = HOW_IT_WORKS.filter((p) => p.level === "path"), explore = HOW_IT_WORKS.filter((p) => p.level === "explore"), stops = flowStops();
  if (formal.length) out.push(group("How it works", formal.map(pathTile)));
  if (explore.length) out.push(group("Explore", explore.map(pathTile)));
  if (stops.length) out.push(group("Stops on the walks", stops.map(({ p, l }) => tile(l.href, SUBJECT_ICON[p.subject], l.name, l.does, { lesson: l.id }))));
  return out;
}
/** The concept lessons a flow step opens that no path tile already does: on the landing too, so the walk's stop is. */
function flowStops() {
  const tiles = new Set(HOW_IT_WORKS.map((p) => pathLessons(p)[0]!.href)), hrefs = new Set(FLOWS.flatMap((f) => f.steps.map((s) => stepHref(s))));
  return HOW_IT_WORKS.flatMap((p) => pathLessons(p).filter((l) => hrefs.has(l.href) && !tiles.has(l.href)).map((l) => ({ p, l })));
}

/** What a level's landing holds below its Enter: Learn its lessons, Studio your rooms and the tools, Event its way in. */
async function things(id: SectorId): Promise<HTMLElement[]> {
  if (id === "learn") return [
    ...LESSON_GROUPS.map((g) => group(g.say, g.lessons.map((l) => tile(l.href, pathOf(l.on).icon, l.name, l.does, { lesson: l.id })))),
    group("The gear room", [appTile(pathOf("learn"))]),
    ...learnGroups(),
  ];
  if (id === "studio") {
    const out: HTMLElement[] = [];
    if (token()) {
      const { myDesigns } = await import("./studio/my-designs.ts");
      const mine = (await myDesigns(location.origin, token, localStorage).list()) ?? [];
      if (mine.length) out.push(group("Your rooms", mine.slice(0, 8).map((m) => tile(`/rooms.html?design=${encodeURIComponent(m.design.id)}`, HOUSE, m.design.name, "Open it in the Event Planner", { room: m.design.id }))));
    }
    out.push(group("Tools", PATHS.filter((p) => p.sector === "studio").map(appTile)));
    return out;
  }
  return [group("Tonight", PATHS.filter((p) => p.sector === "event").map(appTile))];
}

/** Opens the level in front's landing (or `id`'s): the diorama small, Enter, Settings, its things. */
async function open(id: SectorId = cards[at]!.s.id, push = true) {
  const i = cards.findIndex((c) => c.s.id === id);
  if (i !== at) go(i);
  const s = sectorOf(id);
  open_ = id;
  landing.dataset.level = id;
  landing.style.setProperty("--tone", TONES[id]);
  const a = art(s, webgl, "art small");
  const head = el("header", "head"), words = el("div", "words", `<h2></h2><p></p>`);
  words.querySelector("h2")!.textContent = s.word; words.querySelector("p")!.textContent = s.tag;
  const back = el("button", "back", iconSvg(CHEVRON_LEFT, 22));
  back.type = "button"; back.setAttribute("aria-label", "Back to the levels"); back.title = "Back to the levels (Esc)";
  back.addEventListener("click", () => close());
  head.append(back, a.box, words);
  const go_ = el("div", "go");
  const enter = el("a", "enter", iconSvg(DOOR_OPEN, 28));
  enter.href = s.start.href; enter.dataset.start = id; enter.title = s.start.fork?.host ?? s.start.say;
  enter.append("Enter");
  go_.append(enter);
  if (s.start.fork) {
    const j = el("button", "join", iconSvg(LOG_IN, 22));
    j.type = "button"; j.setAttribute("aria-haspopup", "dialog"); j.append(s.start.fork.join);
    j.addEventListener("click", () => join.ask());
    go_.append(j);
  }
  const set = el("button", "settings", iconSvg(SETTINGS, 22));
  set.type = "button"; set.setAttribute("aria-haspopup", "dialog"); set.append("Settings");
  set.addEventListener("click", () => settings.showModal());
  go_.append(set);
  const body = el("div", "things");
  landing.replaceChildren(head, go_, body);
  landing.hidden = false; root.classList.add("landed");
  if (push) history.pushState({ level: id }, "", `${location.pathname}${location.search}#${id}`);
  enter.focus({ preventScroll: true });
  if (scenes) { scenes.front(null); if (a.slot) scenes.still(a.slot); }
  const kids = await things(id);
  if (open_ === id) body.replaceChildren(...kids);
}
/** Back to the levels from a landing. */
function close(pop = false) {
  if (!open_) return;
  open_ = null;
  landing.hidden = true; root.classList.remove("landed");
  landing.replaceChildren();
  // the browser's Back closes a landing too; closed here, the address just loses the level's #
  if (!pop) history.replaceState(null, "", location.pathname + location.search);
  scenes?.front(cards[at]!.slot);
  cards[at]!.fig.focus({ preventScroll: true });
}
addEventListener("popstate", () => {
  const want = location.hash.slice(1);
  if (isSector(want)) void open(want, false); else close(true);
});

// Settings: how every Qollab page looks for you (light or dark, the headings' face), and your eqosys account
const settings = el("dialog", "menu-settings");
settings.setAttribute("aria-label", "Settings");
settings.innerHTML = `<header><h2>Settings</h2><button type="button" class="x" aria-label="Close">${iconSvg(CLOSE, 20)}</button></header>
<label>Look <span class="chips"></span></label>
<label>Headings <select name="font" aria-label="The face for headings and buttons"></select></label>
<div class="row"><span>Account</span><div class="account"></div></div>`;
for (const t of THEMES) {
  const b = el("button");
  b.type = "button"; b.dataset.theme = t; b.textContent = t[0]!.toUpperCase() + t.slice(1);
  b.addEventListener("click", () => { saveTheme(t); drawThemes(); });
  settings.querySelector(".chips")!.append(b);
}
const drawThemes = (now: Theme = loadTheme()) => { for (const b of settings.querySelectorAll<HTMLButtonElement>("[data-theme]")) b.setAttribute("aria-pressed", String(b.dataset.theme === now)); };
drawThemes();
const fontPick = settings.querySelector("select")!;
for (const f of FONTS) { const o = el("option"); o.value = o.textContent = f; fontPick.append(o); }
fontPick.value = loadFont();
fontPick.addEventListener("change", () => wearFont(fontPick.value));
settings.querySelector(".x")!.addEventListener("click", () => settings.close());
settings.addEventListener("click", (e) => { if (e.target === settings) settings.close(); });
document.body.append(settings);

// who you are, in the corner: the door's own eqosys client, so one sign-in is the same session everywhere
const chips = [account, settings.querySelector<HTMLElement>(".account")!];
const drawChips = (note?: string) => { for (const c of chips) eq.accountChip(c, { ...(note ? { note } : {}), onSignIn: () => drawChips(), onSignOut: () => drawChips() }); };
drawChips();
void eq.finishSignIn().then((back) => { if (back) drawChips(back.error); });

// keys: left and right switch, Enter opens, Esc goes back
document.addEventListener("keydown", (e) => {
  if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || document.querySelector("dialog[open]")) return;
  const t = e.target instanceof HTMLElement ? e.target : null;
  if (open_) { if (e.key === "Escape") { e.preventDefault(); close(); } return; }
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") { e.preventDefault(); go(at + (e.key === "ArrowLeft" ? -1 : 1)); cards[at]!.fig.focus({ preventScroll: true }); }
  else if (e.key === "Enter" && !(t && t.matches("a, input, select, textarea, button:not(.level)"))) { e.preventDefault(); void open(); }
});

addCommands(SECTORS.map((s) => ({ name: `qmenu_${s.id}`, title: s.word, group: "Levels", description: `${s.word}'s landing: ${s.tag}`, execute: () => { void open(s.id); return { ok: true, level: s.id }; } })));
addCommands(HOW_IT_WORKS.map((p) => ({ name: `qmenu_learn_${p.id.replace(/-/g, "_")}`, title: pathName(p), group: "How it works", description: `Opens ${pathName(p)}'s first lesson: ${p.why}`, answers: false, execute: () => { location.href = pathLessons(p)[0]!.href; return { ok: true, path: p.id }; } })));
mountPalette({ button: true, placeholder: "Learn, Studio, Event…" });

show();
if (scenes) {
  cards.forEach((c, i) => { if (c.slot && i !== at) scenes.still(c.slot); });
  scenes.front(cards[at]!.slot);
  // a new size draws them again at it
  let wait = 0;
  addEventListener("resize", () => { clearTimeout(wait); wait = window.setTimeout(() => { cards.forEach((c, i) => { if (c.slot && i !== at) scenes.still(c.slot); }); scenes.front(open_ ? null : cards[at]!.slot); }, 150); });
}
const asked = location.hash.slice(1);
if (isSector(asked)) void open(asked, false);

declare global { interface Window { qmenu: typeof harness } }
const harness = {
  /** The level in front, the levels in order, the landing that is open (or null) and its links, whether the ends'
   *  chevrons are off, WebGL or flat pictures, what the dioramas have drawn, who is signed in, and the page's overflow. */
  state: () => ({
    level: cards[at]!.s.id,
    levels: cards.map((c) => c.s.id),
    landing: open_,
    links: open_ ? [...landing.querySelectorAll<HTMLAnchorElement>("a[href]")].map((a) => a.getAttribute("href")!) : [],
    ends: { prev: prev.disabled, next: next.disabled },
    webgl,
    scenes: scenes?.state() ?? null,
    account: account.textContent?.trim() ?? "",
    overflowX: document.documentElement.scrollWidth > innerWidth,
  }),
  /** Brings a level to the front, as the chevrons do. */
  go: (id: SectorId) => go(cards.findIndex((c) => c.s.id === id)),
  /** Opens the front level's landing (or `id`'s), as Enter does; resolves once its things are in. */
  open: (id?: SectorId) => open(id),
  /** Back to the levels, as Esc does. */
  close: () => close(),
};
window.qmenu = harness;
