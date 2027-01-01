// The app shell: one top bar that every Qollab Studio page wears, so going from page to page nothing in the
// corners moves. 64px tall; every control in it is a 44px square with one radius and border (shell.css). Its slots
// stand in fixed places: the logo at the top left, always this app's menu (home, the Green Room, is in it), the page's own controls beside it,
// search in the middle, then at the right the page's own tools, sound and your You menu, the one menu of the corner (the account is in its Character, #7936). A page puts its
// own controls into the slots (`slot`); an empty slot takes no room, and the ones right of it stay put. Over a 3D
// room the bar is see-through (`see`) and only the controls show. The left nav and right rail under it line up on
// --qs-under (the bar's bottom) and --qs-content (16px under it).
import "./brand.css";
import "./studio/fonts.css";
import "./shell.css";
import { eqosys } from "@rustybuns/util/eqosys";
import { mountPalette, type Palette } from "@rustybuns/util/palette";
import { APP, EQOSYS, SIGN_IN_FROM } from "./account.ts";
import { buildLine } from "./build.ts";
import { SKIN } from "./guest-list.ts";
import { icon as glyph } from "./amp/icons.ts";
import { appPlates, appsList } from "./menu-apps.ts";
import { DOOR, PAGE, setTitle, type PageId } from "./paths.ts";
import { mountSoundCard, openSoundCard } from "./sound-card-panel.ts";
import { followTheme } from "./ui/theme.ts";
import { markVisit } from "./visits.ts";
import { mountYou, type You } from "./you-menu.ts";

export const SLOTS = ["name", "search", "tools", "sound", "settings", "account", "faces"] as const;
export type Slot = (typeof SLOTS)[number];

export interface Shell {
  bar: HTMLElement;
  /** The slot's element, to put a page's own control in. */
  slot: (s: Slot) => HTMLElement;
  palette: Palette;
  /** The You menu top right, where a page puts its own settings (`you.add`). */
  you: You;
  /** The logo menu, where a page puts its own tools (`menu.section`). */
  menu: LogoMenu;
}

/** The logo as a menu button (#7512): the page's one panel under the logo, the app's own tools and the other apps. */
export interface LogoMenu {
  /** The bar's middle, for the one thing the page keeps in reach (QDAW's transport); empty, it takes no room. */
  mid: HTMLElement;
  /** The panel's body, where the page adds its own sections (`section`) in the app's own tab. */
  panel: HTMLElement;
  /** A titled section in the panel, in order of calls. */
  section(title: string, cls?: string): HTMLElement;
  /** Over a 3D room: puts these in the row for this room, above the tabs, with their names under them. A press closes the menu. */
  row(...tiles: HTMLElement[]): void;
  /** A tile for the row or a section: a lucide icon (amp/icons.ts) over its name. */
  tile(id: string, label: string, icon: string, run: () => void): HTMLButtonElement;
  open(on?: boolean): void;
  isOpen(): boolean;
  /** The room's name under the menu's word, beside the logo. */
  room(name: string): void;
  onToggle(f: (open: boolean) => void): void;
}

// lucide (ISC): search, volume-2
const icon = (inner: string, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const SEARCH = '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>';
const SOUND = '<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.8"/>';

/** The page's own eqosys sign-in, as the bar reads it. */
type SignIn = Pick<ReturnType<typeof eqosys>, "login" | "fresh" | "ready" | "accountChip">;

/**
 * Draws the bar once, at the top of `into` (the body unless given). `page` is which page this is (page-names.ts): its name goes on the logo
 * menu's button and in the tab's title, `menu` folds the bar into that menu (`plates`: a 3D room, where it opens on Home's plates over the room), `search` the search's words, which open Cmd+K (`slim`: a 44px search button by the right corner, not the field). The account slot
 * sits in You > Character and holds the eqosys chip unless `account` is false (a page that draws its own there). A page with its own eqosys
 * sign-in passes it as `eq`, so the page has one.
 */
export function mountShell(o: { page: PageId; search?: string; slim?: boolean; see?: boolean; into?: HTMLElement; account?: false; eq?: SignIn; menu?: { room?: string; plates?: boolean; keys?: () => void } }): Shell {
  markVisit(location.pathname);
  followTheme();
  const words = o.search ?? "Search Qollab Studio";
  const bar = document.createElement("header");
  bar.className = `qs-shell${o.see ? " see" : ""}${o.slim ? " slim" : ""}${o.menu ? " has-menu" : ""}`;
  bar.innerHTML = `
  <div class="qs-left"><button class="qs-logo-menu" type="button" title="Menu" aria-haspopup="dialog" aria-expanded="false"><span class="qs-logo qs-ctl"><img src="/brand/qollab-mark.svg" alt="" width="34" height="34"></span>${icon(CHEVRON, 16)}</button><div class="qs-slot qs-name"></div></div>
  <div class="qs-slot qs-search"><button class="qs-where" type="button" aria-label="${words}">${icon(SEARCH, 18)}<span></span><kbd>⌘K</kbd></button></div>
  <div class="qs-right"><div class="qs-slot qs-faces"></div><button class="qs-ctl qs-sound-btn" type="button" aria-label="Sound" title="Sound" aria-expanded="false">${icon(SOUND)}</button><div class="qs-drop"><div class="qs-slot qs-tools"></div><div class="qs-slot qs-sound"></div><div class="qs-card-at"></div></div><div class="qs-slot qs-settings"></div><div class="qs-slot qs-account"></div></div>`;
  // kept by name: the account slot moves into the You menu, and the logo menu takes others into its panel
  const slots = new Map(SLOTS.map((s) => [s, bar.querySelector<HTMLElement>(`.qs-${s}`)!]));
  const slot = (s: Slot) => slots.get(s)!;
  bar.querySelector(".qs-where span")!.textContent = words;
  const palette = mountPalette({ placeholder: words });
  bar.querySelector(".qs-where")!.addEventListener("click", () => palette.open());
  // a phone: tools and sound fold into one sound menu under the sound button (shell.css)
  const right = bar.querySelector<HTMLElement>(".qs-right")!, more = bar.querySelector<HTMLElement>(".qs-sound-btn")!;
  const drop = (on: boolean) => { right.classList.toggle("open", on); more.setAttribute("aria-expanded", String(on)); };
  more.addEventListener("click", (e) => { e.stopPropagation(); drop(!right.classList.contains("open")); });
  document.addEventListener("click", (e) => { if (!right.contains(e.target instanceof Node ? e.target : null)) drop(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") drop(false); });
  // its own spot after the sound slot, so a page's own sound controls stay first in theirs
  const cardButton = mountSoundCard(bar.querySelector<HTMLElement>(".qs-card-at")!);
  (o.into ?? document.body).prepend(bar);
  // one sign-in a page: a page that makes its own passes it, or the two race for the login kept in localStorage
  const eq = o.eq ?? eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio", skin: SKIN });
  if (o.account !== false) eq.accountChip(slot("account"));
  // your own settings (you-menu.ts, #7385): the one menu top right, standing where the account slot was; the account
  // (signed in: your name and Sign out, else Sign in) folds into You > Character, so your name shows once (#7936)
  const you = mountYou({ token: () => { const l = eq.login(); return l && eq.fresh(l, 5_000) ? l.token : null; }, ready: eq.ready, name: () => eq.login()?.name ?? "" });
  const acct = slot("account");
  acct.replaceWith(you.chip);
  acct.classList.add("qs-you-account");
  you.add("character", acct);
  // a folded bar has no room for the sound card's button: it is a setting of yours, so a row in You > Sound
  if (o.menu) { cardButton.remove(); you.add("sound", { name: "Sound card", line: () => "Your input, and where the sound comes out", run: () => { you.close(); openSoundCard(); } }); }
  const { name } = PAGE[o.page], room = o.menu?.room;
  if (room) setTitle(o.page, room);
  const menu = logoMenu(bar, slot, palette, { ...o.menu, word: room ? name : "Qollab Studio", room: room ?? (o.page === "landing" ? "" : name), fold: !!o.menu });
  return { bar, slot, palette, you, menu };
}

// lucide (ISC): chevron-down, keyboard, house
const CHEVRON = '<path d="m6 9 6 6 6-6"/>';
const KEYS = '<path d="M10 8h.01M12 12h.01M14 8h.01M16 12h.01M18 8h.01M6 8h.01M7 16h10M8 12h.01"/><rect width="20" height="16" x="2" y="4" rx="2"/>';
const HOME = '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .7-1.5l7-6a2 2 0 0 1 2.6 0l7 6A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>';

/** The logo is this app's menu, never a link (owner, 2026-12-20): a button (the logo, the app's word over its name or the
 * room's, a chevron) that opens one panel. Its first tab is the app's own tools, the second the other apps; the Green
 * Room (home), Search and Keys stay along its foot. What is yours (settings, your sound) is in You, top right. `fold`
 * takes the bar's search, tools and sound into the panel too. `plates` (a 3D room) opens it on the apps, as Home's plates
 * (#8174), under a short row for this room. Esc or a click outside closes it. */
function logoMenu(bar: HTMLElement, slot: (s: Slot) => HTMLElement, palette: Palette, o: { word: string; room: string; plates?: boolean; keys?: () => void; fold: boolean }): LogoMenu {
  const left = bar.querySelector<HTMLElement>(".qs-left")!, button = bar.querySelector<HTMLButtonElement>(".qs-logo-menu")!;
  const words = document.createElement("span"), word = document.createElement("small"), room = document.createElement("b");
  words.className = "qs-lm-words"; word.textContent = o.word;
  words.append(word, room);
  button.querySelector(".qs-logo")!.after(words);
  const name = (n: string) => { room.textContent = n; words.hidden = !n; button.setAttribute("aria-label", n ? `Menu: ${o.word}, ${n}` : "Menu"); };
  name(o.room);

  const panel = document.createElement("div");
  panel.className = `qs-panel qs-lock${o.plates ? " plates" : ""}`; panel.hidden = true;
  panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Menu");
  // the two tabs: the app's own page (only when it has something in it), and the apps
  const tabs = document.createElement("div"); tabs.className = "qs-pm-tabs"; tabs.setAttribute("role", "tablist");
  const own = document.createElement("div"), apps = document.createElement("div"), body = document.createElement("div"), extra = document.createElement("div");
  body.className = "qs-pm-body"; extra.className = "qs-pm-extra";
  const here = document.createElement("section"), tiles = document.createElement("div");
  here.className = "qs-pm-here"; here.setAttribute("aria-label", "This room"); tiles.className = "qs-tiles"; here.append(tiles);
  own.append(body);
  if (o.plates) { here.append(extra); apps.append(appPlates()); } else { own.append(extra); apps.append(appsList()); }
  const pages = [[own, o.word, "app"], [apps, "Apps", "apps"]] as const;
  const buttons = pages.map(([page, label, id]) => {
    page.className = "qs-pm-page"; page.id = `qs-pm-${id}`; page.setAttribute("role", "tabpanel"); page.setAttribute("aria-label", label);
    const t = Object.assign(document.createElement("button"), { type: "button", textContent: label });
    t.setAttribute("role", "tab"); t.setAttribute("aria-controls", page.id);
    t.addEventListener("click", () => pick(page));
    tabs.append(t);
    return t;
  });
  tabs.addEventListener("keydown", (e) => {
    if (e.key !== "ArrowLeft" && e.key !== "ArrowRight") return;
    e.preventDefault(); e.stopPropagation();
    pick(own.hidden ? own : apps);
    buttons.find((b) => b.tabIndex === 0)?.focus();
  });
  const pick = (page: HTMLElement) => pages.forEach(([p], i) => {
    p.hidden = p !== page;
    buttons[i]!.setAttribute("aria-selected", String(p === page)); buttons[i]!.tabIndex = p === page ? 0 : -1;
  });
  const hasOwn = () => [...body.children].some((c) => c instanceof HTMLElement && !c.hidden) || (!o.plates && !!extra.querySelector(".qs-slot:not(:empty)"));

  const toggles = new Set<(open: boolean) => void>();
  // the foot: home, Cmd+K, the keys
  const foot = document.createElement("div"); foot.className = "qs-pm-foot";
  const act = (e: HTMLElement, cls: string, ic: string, label: string) => { e.className = cls; e.innerHTML = `${icon(ic, 16)}<span>${label}</span>`; foot.append(e); return e; };
  act(Object.assign(document.createElement("a"), { href: DOOR }), "qs-pm-green", HOME, PAGE.green.name);
  act(Object.assign(document.createElement("button"), { type: "button" }), "qs-pm-find", SEARCH, "Search").addEventListener("click", () => { show(false); palette.open(); });
  const run = o.keys;
  if (run) act(Object.assign(document.createElement("button"), { type: "button" }), "qs-pm-keys", KEYS, "Keys").addEventListener("click", () => { show(false); run(); });
  if (o.fold) {
    extra.append(slot("name"), slot("tools"), slot("sound"), slot("settings"));
    for (const q of [".qs-drop", ".qs-search", ".qs-sound-btn"]) bar.querySelector(q)?.remove();
  }
  if (o.plates) panel.append(here);
  panel.append(tabs, own, apps, foot, buildLine((f) => toggles.add(f)));
  left.append(panel);
  const mid = document.createElement("div"); mid.className = "qs-slot qs-mid";
  left.after(mid);

  const show = (on: boolean) => {
    if (on === !panel.hidden) return;
    if (on) { const has = hasOwn(); tabs.hidden = !has; pick(has && !o.plates ? own : apps); }
    panel.hidden = !on; button.setAttribute("aria-expanded", String(on));
    for (const f of toggles) f(on);
  };
  button.addEventListener("click", (e) => { e.stopPropagation(); show(!!panel.hidden); });
  // a click on the room (or anywhere else) closes it; a link or button inside that leaves for elsewhere closes it too
  document.addEventListener("pointerdown", (e) => { const t = e.target instanceof Node ? e.target : null; if (!panel.hidden && t && !panel.contains(t) && !button.contains(t)) show(false); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) { e.stopPropagation(); show(false); button.focus(); } }, true);
  return {
    mid,
    panel: body,
    section(title, cls) {
      const s = document.createElement("section");
      s.className = `qs-pm-sec${cls ? ` ${cls}` : ""}`;
      const h = document.createElement("h3"); h.textContent = title;
      s.append(h);
      body.append(s);
      return s;
    },
    row(...add) {
      for (const e of add) if (!e.classList.contains("qs-tile")) { e.classList.add("qs-tile"); e.addEventListener("click", () => show(false)); }
      tiles.append(...add);
    },
    tile(id, label, ic, run) {
      const b = document.createElement("button");
      b.type = "button"; b.className = "qs-tile"; b.dataset.tile = id; b.title = label;
      b.append(glyph(ic), Object.assign(document.createElement("span"), { textContent: label }));
      b.addEventListener("click", () => { show(false); run(); });
      return b;
    },
    open: (on = true) => show(on),
    isOpen: () => !panel.hidden,
    room: name,
    onToggle(f) { toggles.add(f); },
  };
}
