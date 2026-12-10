// The app shell: one top bar that every Qollab Studio page wears, so going from page to page nothing in the
// corners moves. 64px tall; every control in it is a 44px square with one radius and border (shell.css). Its slots
// stand in fixed places: the logo (home, the Green Room) at the top left, the page's or room's name beside it,
// search in the middle, then at the right the page's own tools, sound, settings, your You menu and the account. A page puts its
// own controls into the slots (`slot`); an empty slot takes no room, and the ones right of it stay put. Over a 3D
// room the bar is see-through (`see`) and only the controls show. The left nav and right rail under it line up on
// --qs-under (the bar's bottom) and --qs-content (16px under it).
import "./brand.css";
import "./studio/fonts.css";
import "./shell.css";
import { eqosys } from "@rustybuns/util/eqosys";
import { mountPalette, type Palette } from "@rustybuns/util/palette";
import { APP, EQOSYS, SIGN_IN_FROM } from "./account.ts";
import { SKIN } from "./guest-list.ts";
import { DOOR } from "./paths.ts";
import { mountSoundCard } from "./sound-card-panel.ts";
import { mountYou } from "./you-menu.ts";

export const SLOTS = ["name", "search", "tools", "sound", "settings", "account", "faces"] as const;
export type Slot = (typeof SLOTS)[number];

export interface Shell {
  bar: HTMLElement;
  /** The slot's element, to put a page's own control in. */
  slot: (s: Slot) => HTMLElement;
  palette: Palette;
  /** The logo menu, on a page that asked for one (`menu`), else null. */
  menu: LogoMenu | null;
}

/** The logo as a menu button (#7512): the page's one panel under the logo, holding every menu. */
export interface LogoMenu {
  /** The panel's body, where the page adds its own sections (`section`) before the room line and the foot. */
  panel: HTMLElement;
  /** A titled section in the panel, in order of calls. */
  section(title: string, cls?: string): HTMLElement;
  open(on?: boolean): void;
  isOpen(): boolean;
  /** The room's name under the menu's word, beside the logo. */
  room(name: string): void;
  onToggle(f: (open: boolean) => void): void;
}

// lucide (ISC): search, settings, volume-2
const icon = (inner: string, size = 20) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;
const SEARCH = '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>';
const SOUND = '<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.8"/>';
export const COG = '<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>';

/** The page's own eqosys sign-in, as the bar reads it. */
type SignIn = Pick<ReturnType<typeof eqosys>, "login" | "fresh" | "ready" | "accountChip">;

/**
 * Draws the bar once, at the top of `into` (the body unless given). `name` is the page's name in words (a page can
 * put its own element in the name slot instead), `search` the search's words, which open Cmd+K (`slim`: a 44px search button by the right corner, not the field). The account slot
 * holds the eqosys chip unless `account` is false (a page that draws its own there). A page with its own eqosys
 * sign-in passes it as `eq`, so the page has one.
 */
export function mountShell(o: { name?: string; search?: string; slim?: boolean; see?: boolean; into?: HTMLElement; account?: false; eq?: SignIn; menu?: { word: string; room: string; keys?: () => void } } = {}): Shell {
  const words = o.search ?? "Search Qollab Studio";
  const bar = document.createElement("header");
  bar.className = `qs-shell${o.see ? " see" : ""}${o.slim ? " slim" : ""}${o.menu ? " has-menu" : ""}`;
  bar.innerHTML = `
  <div class="qs-left"><a class="qs-logo qs-ctl" href="${DOOR}" title="Green Room" aria-label="Green Room"><img src="/brand/qollab-mark.svg" alt="" width="34" height="34"></a><div class="qs-slot qs-name"></div></div>
  <div class="qs-slot qs-search"><button class="qs-where" type="button" aria-label="${words}">${icon(SEARCH, 18)}<span></span><kbd>⌘K</kbd></button></div>
  <div class="qs-right"><div class="qs-slot qs-faces"></div><button class="qs-ctl qs-sound-btn" type="button" aria-label="Sound" title="Sound" aria-expanded="false">${icon(SOUND)}</button><div class="qs-drop"><div class="qs-slot qs-tools"></div><div class="qs-slot qs-sound"></div><div class="qs-card-at"></div></div><div class="qs-slot qs-settings"></div><div class="qs-slot qs-account"></div></div>`;
  const slot = (s: Slot) => bar.querySelector<HTMLElement>(`.qs-${s}`)!;
  if (o.name) slot("name").textContent = o.name;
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
  mountSoundCard(bar.querySelector<HTMLElement>(".qs-card-at")!);
  (o.into ?? document.body).prepend(bar);
  // one sign-in a page: a page that makes its own passes it, or the two race for the login kept in localStorage
  const eq = o.eq ?? eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio", skin: SKIN });
  if (o.account !== false) eq.accountChip(slot("account"));
  // your own settings (you-menu.ts, #7385), top right just before the account (whose chip redraws its own slot)
  const you = mountYou({ token: () => { const l = eq.login(); return l && eq.fresh(l, 5_000) ? l.token : null; }, ready: eq.ready, name: () => eq.login()?.name ?? "" });
  slot("account").before(you.chip);
  const menu = o.menu ? logoMenu(bar, slot, palette, o.menu) : null;
  // with a logo menu the account folds into You > Character (sign-out there too), so your name shows once
  if (menu) { const acct = slot("account"); acct.classList.add("qs-you-account"); you.add("character", acct); }
  return { bar, slot, palette, menu };
}

// lucide (ISC): chevron-down, keyboard
const CHEVRON = '<path d="m6 9 6 6 6-6"/>';
const KEYS = '<path d="M10 8h.01M12 12h.01M14 8h.01M16 12h.01M18 8h.01M6 8h.01M7 16h10M8 12h.01"/><rect width="20" height="16" x="2" y="4" rx="2"/>';

/** The logo becomes the menu's button (the logo, the menu's word over the room's name, a chevron) and the bar's
 * search, sound and settings move into the panel's foot; Esc or a click outside closes it. */
function logoMenu(bar: HTMLElement, slot: (s: Slot) => HTMLElement, palette: Palette, o: { word: string; room: string; keys?: () => void }): LogoMenu {
  const left = bar.querySelector<HTMLElement>(".qs-left")!, logo = bar.querySelector<HTMLElement>(".qs-logo")!;
  const button = document.createElement("button");
  button.type = "button"; button.className = "qs-logo-menu";
  button.setAttribute("aria-haspopup", "dialog"); button.setAttribute("aria-expanded", "false"); button.title = "Menu";
  const tile = document.createElement("span");
  tile.className = "qs-logo qs-ctl"; tile.innerHTML = logo.innerHTML;
  const words = document.createElement("span"), word = document.createElement("small"), room = document.createElement("b");
  words.className = "qs-lm-words"; word.textContent = o.word; room.textContent = o.room;
  words.append(word, room);
  button.append(tile, words);
  button.insertAdjacentHTML("beforeend", icon(CHEVRON, 16));
  logo.replaceWith(button);
  button.setAttribute("aria-label", `Menu: ${o.word}, ${o.room}`);

  const panel = document.createElement("div");
  panel.className = "qs-panel qs-lock"; panel.hidden = true;
  panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "Menu");
  const body = document.createElement("div"); body.className = "qs-pm-body";
  // the room line: the room switch (the name slot, where way.ts docks), the Green Room, then Cmd+K
  const line = document.createElement("div"); line.className = "qs-pm-room";
  const green = Object.assign(document.createElement("a"), { href: DOOR, className: "qs-pm-green", textContent: "Green Room" });
  const find = document.createElement("button");
  find.type = "button"; find.className = "qs-pm-find"; find.innerHTML = `${icon(SEARCH, 16)}<span>Search</span><kbd>⌘K</kbd>`;
  find.addEventListener("click", () => { show(false); palette.open(); });
  line.append(slot("name"), green, find);
  // the foot: Sound, Settings, Keys
  const foot = document.createElement("div"); foot.className = "qs-pm-foot";
  foot.append(bar.querySelector(".qs-drop")!, slot("settings"));
  if (o.keys) {
    const keys = document.createElement("button");
    keys.type = "button"; keys.className = "qs-ctl qs-pm-keys"; keys.title = "Keys"; keys.setAttribute("aria-label", "Keys");
    keys.innerHTML = icon(KEYS);
    const run = o.keys;
    keys.addEventListener("click", () => { show(false); run(); });
    foot.append(keys);
  }
  slot("search").remove();
  bar.querySelector(".qs-sound-btn")?.remove();
  panel.append(body, line, foot);
  left.append(panel);

  const toggles = new Set<(open: boolean) => void>();
  const show = (on: boolean) => {
    if (on === !panel.hidden) return;
    panel.hidden = !on; button.setAttribute("aria-expanded", String(on));
    for (const f of toggles) f(on);
  };
  button.addEventListener("click", (e) => { e.stopPropagation(); show(!!panel.hidden); });
  // a click on the room (or anywhere else) closes it; a link or button inside that leaves for elsewhere closes it too
  document.addEventListener("pointerdown", (e) => { const t = e.target instanceof Node ? e.target : null; if (!panel.hidden && t && !panel.contains(t) && !button.contains(t)) show(false); }, true);
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) { e.stopPropagation(); show(false); } }, true);
  return {
    panel: body,
    section(title, cls) {
      const s = document.createElement("section");
      s.className = `qs-pm-sec${cls ? ` ${cls}` : ""}`;
      const h = document.createElement("h3"); h.textContent = title;
      s.append(h);
      body.append(s);
      return s;
    },
    open: (on = true) => show(on),
    isOpen: () => !panel.hidden,
    room(name) { room.textContent = name; button.setAttribute("aria-label", `Menu: ${o.word}, ${name}`); },
    onToggle(f) { toggles.add(f); },
  };
}

/** A settings button for the settings slot that drops a short list down under it: links, or buttons that run. */
export function settingsMenu(shell: Shell, items: { label: string; href?: string; run?: () => void }[]): HTMLElement {
  const host = shell.slot("settings");
  const b = document.createElement("button");
  b.type = "button"; b.className = "qs-ctl qs-cog"; b.title = "Settings"; b.setAttribute("aria-label", "Settings"); b.setAttribute("aria-expanded", "false");
  b.innerHTML = icon(COG);
  const list = document.createElement("div");
  list.className = "qs-menu"; list.hidden = true;
  for (const it of items) {
    const e = it.href ? Object.assign(document.createElement("a"), { href: it.href }) : Object.assign(document.createElement("button"), { type: "button" });
    e.textContent = it.label;
    e.addEventListener("click", () => { show(false); it.run?.(); });
    list.append(e);
  }
  let open = false;
  const show = (on: boolean) => { open = on; list.hidden = !on; b.setAttribute("aria-expanded", String(on)); };
  b.addEventListener("click", (e) => { e.stopPropagation(); show(!open); });
  document.addEventListener("click", (e) => { if (!host.contains(e.target instanceof Node ? e.target : null)) show(false); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") show(false); });
  host.append(b, list);
  return b;
}
