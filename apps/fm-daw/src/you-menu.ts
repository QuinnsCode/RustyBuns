// The You menu (#7385): one chip in the top-right corner of every Qollab Studio page, your initial and your show name,
// which opens your own settings in five sections, each titled by its own name: Sound, Controls, Look, Character and
// Plug in. What is the same on every page is drawn here (light or dark, the font, your show name); a page adds its own
// (the jam room's levels and people, its keys card, its graphics, its instrument) with `add`. The room's setup is not
// yours alone, so it stays in the room's own Room box. Your choices are kept by you-keep.ts, on your account when
// signed in. Drawn once a page: mountWay puts the chip beside the room pill.
import { eqosys } from "@rustybuns/util/eqosys";
import { APP, EQOSYS, SIGN_IN_FROM } from "./account.ts";
import { localMe } from "./ui/me.ts";
import { scopeLine } from "./scope-line.ts";
import { saveTheme } from "./ui/theme.ts";
import { wearFont } from "./studio/font-pick.ts";
import { loadYou, onYou, setYou, youOnAccount } from "./you-keep.ts";
import { INTERESTS, INTEREST_WORDS, WHO, WHO_WORDS } from "./join-picks.ts";
import { addCommands } from "@rustybuns/util/commands";
import { POWERS, POWER_WORDS } from "./power.ts";
import { FONTS, showName, SHOW_MAX, SHOW_MIN, THEMES, typedShow, type Theme } from "./you.ts";

export const SECTIONS = ["sound", "controls", "look", "character", "interests", "plug"] as const;
export type Section = (typeof SECTIONS)[number];
const NAMES: Record<Section, string> = { sound: "Sound", controls: "Controls", look: "Look", character: "Character", interests: "Interests", plug: "Plug in" };
// lucide (ISC): volume-2, gamepad-2, sun-moon, user-round, heart, plug
const ICONS: Record<Section, string> = {
  sound: '<path d="M11 4.7a.7.7 0 0 0-1.2-.5L6.4 7.6A1.4 1.4 0 0 1 5.4 8H3a1 1 0 0 0-1 1v6a1 1 0 0 0 1 1h2.4a1.4 1.4 0 0 1 1 .4l3.4 3.4a.7.7 0 0 0 1.2-.5z"/><path d="M16 9a5 5 0 0 1 0 6"/><path d="M19.4 18.4a9 9 0 0 0 0-12.8"/>',
  controls: '<path d="M6 11h4M8 9v4M15 12h.01M18 10h.01"/><path d="M17.3 5H6.7a4 4 0 0 0-4 3.6l-.7 6.4a3 3 0 0 0 5.4 2.1L9 15h6l1.6 2.1a3 3 0 0 0 5.4-2.1l-.7-6.4A4 4 0 0 0 17.3 5z"/>',
  look: '<path d="M12 8a2.8 2.8 0 0 0 4 4 4 4 0 1 1-4-4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M6.3 17.7l-1.4 1.4M19.1 4.9l-1.4 1.4"/>',
  character: '<circle cx="12" cy="8" r="5"/><path d="M20 21a8 8 0 0 0-16 0"/>',
  interests: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  plug: '<path d="M12 22v-5M9 8V2M15 8V2M18 8v5a4 4 0 0 1-4 4h-4a4 4 0 0 1-4-4V8z"/>',
};
/** What a section says while the page has added nothing to it. */
const EMPTY: Record<Section, string> = {
  sound: "Your music and crowd levels, and each person's, are set inside a room. They are kept for you.",
  controls: "Each room shows its keys, mouse and gamepad controls with ?.",
  look: "",
  character: "",
  interests: "",
  plug: "Plug in a guitar, a mic or a keyboard inside a room.",
};
const THEME_WORDS: Record<Theme, string> = { system: "System", light: "Light", dark: "Dark" };
const CHEVRON = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>`;
const CLOSE = `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12"/></svg>`;
const icon = (s: Section, size = 18) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[s]}</svg>`;

// the chip wears the room pill's colours (way.ts WAY_CSS); the panel is Qollab's graphite and gold
const CSS = `#qs-you,#qs-way>#qs-you{display:inline-flex;width:auto;height:auto;flex:none;align-items:center;gap:6px;max-width:160px;padding:3px 10px 3px 3px;border-radius:999px;border:1px solid var(--w-line,rgba(244,241,234,.14));background:var(--w-bg,rgba(21,23,27,.82));color:var(--w-ink,#f4f1ea);font:600 13px/1 system-ui,sans-serif;white-space:nowrap;cursor:pointer;box-shadow:0 2px 8px rgba(0,0,0,.35)}
#qs-you:hover,#qs-you:focus-visible,#qs-you[aria-expanded="true"],#qs-way>#qs-you:hover,#qs-way>#qs-you:focus-visible{background:var(--qs-main,#ffb000);border-color:var(--qs-main,#ffb000);color:var(--qs-on-main,#111315);outline:none}
#qs-you[aria-expanded="true"]>svg{transform:rotate(180deg)}
#qs-you:hover .ini,#qs-you:focus-visible .ini,#qs-you[aria-expanded="true"] .ini{background:#fff;color:#8f5a33}
/* in the shared bar: as tall as its other controls, the initial's circle 5px in all round, so it sits concentric in the pill's end */
/* its own font even inside a page that sets every button to inherit (the Green Room's #green button), and the bar's shipped one, not system-ui (a Linux browser drew it 2 px off on one page, #7606), so it is one width everywhere */
.qs-right>#qs-you{font:600 13px/1 var(--qs-body,system-ui),system-ui,sans-serif;height:var(--qs-ctl,44px);padding:4px 12px 4px 4px;background:var(--qs-panel,#1e2124);border-color:var(--qs-line,#2d3134);color:var(--qs-text,#ece8e3);box-shadow:none}
.qs-right>#qs-you .ini{width:34px;height:34px;font-size:15px}
#qs-you .ini{flex:none;width:26px;height:26px;border-radius:50%;display:grid;place-items:center;background:var(--qs-main,#ffb000);color:var(--qs-on-main,#111315);font:700 13px/1 var(--qs-head,system-ui),sans-serif}
#qs-you .nm{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
@media (max-width:600px){#qs-you,#qs-way>#qs-you,.qs-right>#qs-you{padding:3px}.qs-right>#qs-you{padding:4px}#qs-you .nm,#qs-you>svg{display:none}}
#qs-you-panel{--y-bg:#1e2124;--y-rail:#191b1d;--y-ink:#ece8e3;--y-mute:#a5a09a;--y-line:#2d3134;--y-hover:#26292c;--y-on:color-mix(in srgb,var(--qs-main,#ffb000) 20%,#1e2124);--y-on-ink:color-mix(in srgb,var(--qs-main,#ffb000) 65%,#fff);--y-gold:var(--qs-main,#ffb000);position:fixed;z-index:70;top:calc(56px + env(safe-area-inset-top,0px));right:calc(8px + env(safe-area-inset-right,0px));width:min(560px,calc(100vw - 16px));max-height:calc(100dvh - 72px);display:grid;grid-template-columns:auto minmax(0,1fr);border-radius:16px;overflow:hidden;background:var(--y-bg);color:var(--y-ink);box-shadow:0 0 0 1px var(--y-line),0 24px 50px -10px rgba(0,0,0,.6);font:14px/1.45 system-ui,sans-serif}
:root[data-theme="light"] #qs-you-panel{--y-bg:#fbfaf8;--y-rail:#f1eee9;--y-ink:#1f2326;--y-mute:#5d646a;--y-line:#ddd6ce;--y-hover:#e9e4dd;--y-on:color-mix(in srgb,var(--qs-main,#ffb000) 18%,#fbfaf8);--y-on-ink:color-mix(in srgb,var(--qs-main,#ffb000) 40%,#1f2326)}
#qs-you-panel[hidden]{display:none}
#qs-you-panel .rail{display:flex;flex-direction:column;gap:2px;padding:8px;background:var(--y-rail);overflow-y:auto}
#qs-you-panel .who{display:flex;align-items:center;gap:8px;padding:6px 6px 10px;margin-bottom:4px;border-bottom:1px solid var(--y-line);font-weight:600}
#qs-you-panel .who .ini{width:30px;height:30px;border-radius:50%;display:grid;place-items:center;background:var(--y-gold);color:var(--qs-on-main,#111315);font:700 14px/1 var(--qs-head,system-ui),sans-serif}
#qs-you-panel .tab{display:flex;align-items:center;gap:8px;min-height:40px;padding:8px 10px;border:0;border-radius:10px;background:none;color:var(--y-ink);font:500 14px system-ui,sans-serif;text-align:left;cursor:pointer}
#qs-you-panel .tab:hover{background:var(--y-hover)}
#qs-you-panel .tab[aria-selected="true"]{background:var(--y-on);color:var(--y-on-ink)}
#qs-you-panel button:focus-visible,#qs-you-panel input:focus-visible,#qs-you-panel select:focus-visible{outline:2px solid var(--qs-main-text,#ffc94d);outline-offset:2px}
#qs-you-panel .pane{position:relative;padding:14px 16px 18px;overflow-y:auto;min-height:260px}
#qs-you-panel .pane h3{margin:0 40px 12px 0;font:400 22px/1.1 var(--qs-head,system-ui),sans-serif}
#qs-you-panel .x{position:absolute;top:10px;right:10px;width:36px;height:36px;display:grid;place-items:center;border:0;border-radius:50%;background:none;color:var(--y-mute);cursor:pointer}
#qs-you-panel .x:hover{background:var(--y-hover);color:var(--y-ink)}
#qs-you-panel .note{margin:0 0 10px;color:var(--y-mute)}
#qs-you-panel h4{margin:14px 0 6px;font-size:13px;font-weight:600;color:var(--y-mute)}
#qs-you-panel .seg{display:inline-flex;gap:2px;padding:3px;border-radius:10px;background:var(--y-hover)}
#qs-you-panel .seg button{min-height:34px;padding:4px 14px;border:0;border-radius:8px;background:none;color:var(--y-ink);font:500 14px system-ui,sans-serif;cursor:pointer}
#qs-you-panel .seg button[aria-checked="true"]{background:var(--y-gold);color:var(--qs-on-main,#111315)}
#qs-you-panel .fonts{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:4px;max-height:240px;overflow-y:auto}
#qs-you-panel .fonts button{min-height:38px;padding:6px 10px;border:0;border-radius:8px;background:var(--y-hover);color:var(--y-ink);font-size:15px;text-align:left;cursor:pointer;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#qs-you-panel .fonts button[aria-pressed="true"]{background:var(--y-gold);color:var(--qs-on-main,#111315)}
#qs-you-panel .chips{display:flex;flex-wrap:wrap;gap:6px}
#qs-you-panel .chips button{min-height:38px;padding:6px 12px;border:0;border-radius:999px;background:var(--y-hover);color:var(--y-ink);font:500 14px system-ui,sans-serif;cursor:pointer}
#qs-you-panel .chips button[aria-pressed="true"]{background:var(--y-gold);color:var(--qs-on-main,#111315)}
#qs-you-panel .row{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap}
#qs-you-panel input.show{width:9em;min-height:38px;padding:6px 10px;border:1px solid var(--y-line);border-radius:8px;background:var(--y-rail);color:var(--y-ink);font:600 16px system-ui,sans-serif}
#qs-you-panel .count{color:var(--y-mute);font-size:13px}
#qs-you-panel .act{display:flex;flex-direction:column;align-items:flex-start;width:100%;min-height:44px;margin-top:6px;padding:8px 12px;border:0;border-radius:10px;background:var(--y-hover);color:var(--y-ink);font:600 14px system-ui,sans-serif;text-align:left;cursor:pointer;text-decoration:none}
#qs-you-panel .act small{font-weight:400;color:var(--y-mute)}
#qs-you-panel .saved{margin-top:14px;font-size:12px;color:var(--y-mute)}
@media (max-width:600px){#qs-you-panel{top:calc(60px + env(safe-area-inset-top,0px));left:8px;right:8px;width:auto;grid-template-columns:minmax(0,1fr);grid-template-rows:auto minmax(0,1fr)}
#qs-you-panel .rail{flex-direction:row;overflow-x:auto;padding:6px}#qs-you-panel .who{display:none}
#qs-you-panel .tab{flex:none;padding:8px}#qs-you-panel .tab span{display:none}#qs-you-panel .tab[aria-selected="true"] span{display:inline}}`;

/** A row a page adds: a button that does something, with a line under its name (or a link). */
export interface Act { name: string; line?: () => string; run?: () => void; href?: string }
export interface You {
  /** The chip, for mountWay to set beside the room pill. */
  chip: HTMLButtonElement;
  open(section?: Section): void;
  close(): void;
  isOpen(): boolean;
  /** Put an element of the page's own, or a row, in a section (after what is drawn there). */
  add(section: Section, ...kids: (HTMLElement | Act)[]): void;
  /** Called with true on opening, false on closing (the jam room lets go of the mouse). */
  onToggle(f: (open: boolean) => void): void;
  /** Redraw the rows' lines (Plug in's says Unplug once plugged). */
  render(): void;
  /** For the harness: open, the section, the sections there are, your show name and the choices as they stand. */
  state(): { open: boolean; section: Section; show: string; theme: Theme; font: string; music: number; crowd: number };
}

let made: You | null = null;
/** Who the chip names, from whichever caller knows: the room pill (way.ts) can make the menu before the shell that
 *  holds the sign-in, and the desk's chip then said "You" where every other page said your name (#7606). */
let nameOf: (() => string) | undefined;
let redraw = () => {};

/** The shared sign-in on a page that brings none of its own (as kept-page.ts does). */
function signIn() {
  const eq = eqosys({ app: APP, url: EQOSYS, from: SIGN_IN_FROM, prefix: "qollab-studio" });
  return { ready: eq.ready, token: () => { const l = eq.login(); return l && eq.fresh(l, 5_000) ? l.token : null; } };
}

/** The You menu on this page, made once. A page with its own eqosys sign-in passes its `token` and `ready`, and
 *  the `name` it knows you by (else your chat name). */
export function mountYou(o: { token?: () => string | null; ready?: Promise<unknown>; name?: () => string } = {}): You {
  if (made) {
    if (o.name && !nameOf) { nameOf = o.name; redraw(); void o.ready?.then(redraw, () => {}); }
    return made;
  }
  nameOf = o.name;
  const style = document.createElement("style");
  style.textContent = CSS;
  document.head.append(style);
  const acct = o.token ? { token: o.token, ready: o.ready } : signIn();
  void youOnAccount(acct.token, acct.ready);
  wearFont(loadYou().font, false);

  const fullName = () => nameOf?.() || localMe().name;
  const shown = () => showName(loadYou(), fullName());
  const initial = () => ([...shown()][0] ?? "Y").toUpperCase();
  const chip = document.createElement("button");
  chip.type = "button"; chip.id = "qs-you";
  chip.setAttribute("aria-haspopup", "dialog"); chip.setAttribute("aria-expanded", "false");
  const ini = document.createElement("span"); ini.className = "ini"; ini.setAttribute("aria-hidden", "true");
  const nm = document.createElement("span"); nm.className = "nm";
  chip.append(ini, nm); chip.insertAdjacentHTML("beforeend", CHEVRON);

  const panel = document.createElement("section");
  panel.id = "qs-you-panel"; panel.hidden = true;
  panel.setAttribute("role", "dialog"); panel.setAttribute("aria-label", "You");
  const rail = document.createElement("div"); rail.className = "rail"; rail.setAttribute("role", "tablist"); rail.setAttribute("aria-orientation", "vertical");
  const who = document.createElement("div"); who.className = "who";
  const whoIni = document.createElement("span"); whoIni.className = "ini"; whoIni.setAttribute("aria-hidden", "true");
  const whoName = document.createElement("span");
  who.append(whoIni, whoName);
  rail.append(who);
  const pane = document.createElement("div"); pane.className = "pane"; pane.setAttribute("role", "tabpanel");
  const x = document.createElement("button"); x.type = "button"; x.className = "x"; x.setAttribute("aria-label", "Close"); x.innerHTML = CLOSE;
  const title = document.createElement("h3");
  const bodies = {} as Record<Section, HTMLElement>;
  const tabs = {} as Record<Section, HTMLButtonElement>;
  const empties = {} as Record<Section, HTMLElement>;
  const acts: { el: HTMLElement; act: Act }[] = [];
  for (const s of SECTIONS) {
    const t = document.createElement("button");
    t.type = "button"; t.className = "tab"; t.id = `qs-you-${s}`; t.dataset.section = s;
    t.setAttribute("role", "tab"); t.title = NAMES[s];
    t.innerHTML = icon(s);
    const w = document.createElement("span"); w.textContent = NAMES[s]; t.append(w);
    t.addEventListener("click", () => show(s));
    rail.append(t); tabs[s] = t;
    const b = document.createElement("div"); b.dataset.section = s; b.hidden = true;
    const e = document.createElement("p"); e.className = "note"; e.textContent = EMPTY[s]; e.hidden = !EMPTY[s];
    b.append(e); empties[s] = e; bodies[s] = b;
  }
  const saved = document.createElement("p"); saved.className = "saved";
  pane.append(x, title, scopeLine("you"), ...SECTIONS.map((s) => bodies[s]), saved);
  panel.append(rail, pane);
  document.body.append(panel);

  // ---- Look: light or dark, the font ----
  const lookH = document.createElement("h4"); lookH.textContent = "Light or dark";
  const seg = document.createElement("div"); seg.className = "seg"; seg.setAttribute("role", "radiogroup"); seg.setAttribute("aria-label", "Light or dark");
  for (const t of THEMES) {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.theme = t; b.setAttribute("role", "radio"); b.textContent = THEME_WORDS[t];
    b.addEventListener("click", () => saveTheme(t));
    seg.append(b);
  }
  const fontH = document.createElement("h4"); fontH.textContent = "Headings and buttons";
  const fonts = document.createElement("div"); fonts.className = "fonts"; fonts.setAttribute("aria-label", "Font");
  for (const f of FONTS) {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.font = f; b.textContent = f; b.style.fontFamily = `"${f}", sans-serif`;
    b.addEventListener("click", () => wearFont(f));
    fonts.append(b);
  }
  // Battery (power.ts): how hard the 3D rooms draw. The music never waits on it.
  const powerH = document.createElement("h4"); powerH.textContent = "Battery";
  const powerSeg = document.createElement("div"); powerSeg.className = "seg"; powerSeg.setAttribute("role", "radiogroup"); powerSeg.setAttribute("aria-label", "Battery");
  for (const p of POWERS) {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.power = p; b.setAttribute("role", "radio"); b.textContent = POWER_WORDS[p];
    b.addEventListener("click", () => setYou({ power: p }));
    powerSeg.append(b);
  }
  const powerNote = document.createElement("p"); powerNote.className = "note";
  powerNote.textContent = "Auto draws the 3D rooms less often while you are still or on battery. Saver always does. The music is never slowed.";
  bodies.look.append(lookH, seg, fontH, fonts, powerH, powerSeg, powerNote);

  // ---- Character: the show name, and how you look ----
  const showH = document.createElement("h4"); showH.textContent = "Show name";
  const showRow = document.createElement("div"); showRow.className = "row";
  const input = document.createElement("input");
  input.className = "show"; input.type = "text"; input.maxLength = SHOW_MAX; input.autocomplete = "off"; input.spellcheck = false;
  input.setAttribute("aria-label", `Show name, ${SHOW_MIN} to ${SHOW_MAX} letters`);
  const count = document.createElement("span"); count.className = "count";
  showRow.append(input, count);
  const showNote = document.createElement("p"); showNote.className = "note";
  showNote.textContent = `${SHOW_MIN} to ${SHOW_MAX} letters, on your chip in the corner. Your full name still shows in the chat.`;
  input.addEventListener("input", () => {
    const v = typedShow(input.value);
    count.textContent = `${[...input.value.trim()].length} of ${SHOW_MAX}`;
    if (v !== null) setYou({ show: v });
  });
  const look = document.createElement("a");
  look.className = "act"; look.href = `${EQOSYS}/?tab=account`;
  look.innerHTML = "How you look<small>Your character, on eqosys</small>";
  bodies.character.append(showH, showRow, showNote, look);

  // ---- Interests: what you said you're into and who with, on the first-visit join (join-flow.ts), changed here ----
  const intoH = document.createElement("h4"); intoH.textContent = "Your interests";
  const into = document.createElement("div"); into.className = "chips"; into.setAttribute("aria-label", "Your interests");
  for (const i of INTERESTS) {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.interest = i; b.textContent = INTEREST_WORDS[i];
    b.addEventListener("click", () => { const now = loadYou().interests; setYou({ interests: INTERESTS.filter((x) => x === i ? !now.includes(i) : now.includes(x)) }); });
    into.append(b);
  }
  const withH = document.createElement("h4"); withH.textContent = "Who is playing with you?";
  const withSeg = document.createElement("div"); withSeg.className = "seg"; withSeg.setAttribute("role", "radiogroup"); withSeg.setAttribute("aria-label", "Who is playing with you?");
  for (const w of WHO) {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.who = w; b.setAttribute("role", "radio"); b.textContent = WHO_WORDS[w];
    b.addEventListener("click", () => setYou({ who: w }));
    withSeg.append(b);
  }
  const intoNote = document.createElement("p"); intoNote.className = "note";
  intoNote.textContent = "The rooms and gear Qollab Studio offers you follow these.";
  bodies.interests.append(intoH, into, withH, withSeg, intoNote);
  addCommands([{ name: "you_interests", title: "Change my interests", group: "You", description: "What you're into and who you play with: the rooms and gear offered to you follow them.", execute: () => { open("interests"); return { ok: true }; } }]);

  let section: Section = "sound";
  const toggles = new Set<(open: boolean) => void>();
  function draw() {
    const y = loadYou(), name = shown();
    ini.textContent = whoIni.textContent = initial();
    nm.textContent = whoName.textContent = name;
    chip.title = `You: ${name}`; chip.setAttribute("aria-label", `You: ${name}`);
    for (const b of seg.querySelectorAll<HTMLButtonElement>("button")) b.setAttribute("aria-checked", String(b.dataset.theme === y.theme));
    for (const b of fonts.querySelectorAll<HTMLButtonElement>("button")) b.setAttribute("aria-pressed", String(b.dataset.font === y.font));
    for (const b of powerSeg.querySelectorAll<HTMLButtonElement>("button")) b.setAttribute("aria-checked", String(b.dataset.power === y.power));
    for (const b of into.querySelectorAll<HTMLButtonElement>("button")) b.setAttribute("aria-pressed", String(y.interests.some((x) => x === b.dataset.interest)));
    for (const b of withSeg.querySelectorAll<HTMLButtonElement>("button")) b.setAttribute("aria-checked", String(b.dataset.who === y.who));
    if (document.activeElement !== input) { input.value = y.show; input.placeholder = name; count.textContent = `${[...y.show].length} of ${SHOW_MAX}`; }
    for (const a of acts) { const sm = a.el.querySelector("small"); if (sm && a.act.line) sm.textContent = a.act.line(); }
    saved.textContent = acct.token() ? "Kept on your account" : "Kept in this browser. Sign in to keep it on your account.";
  }
  function show(s: Section) {
    section = s;
    for (const k of SECTIONS) { bodies[k].hidden = k !== s; tabs[k].setAttribute("aria-selected", String(k === s)); tabs[k].tabIndex = k === s ? 0 : -1; }
    title.textContent = NAMES[s];
    draw();
  }
  const isOpen = () => !panel.hidden;
  function open(s: Section = section) {
    panel.hidden = false; chip.setAttribute("aria-expanded", "true");
    show(s);
    tabs[s].focus();
    for (const f of toggles) f(true);
  }
  function close() {
    if (!isOpen()) return;
    panel.hidden = true; chip.setAttribute("aria-expanded", "false");
    for (const f of toggles) f(false);
  }
  chip.addEventListener("click", (e) => { e.stopPropagation(); if (isOpen()) close(); else open(); });
  x.addEventListener("click", close);
  // a click outside, or Esc, closes it
  document.addEventListener("pointerdown", (e) => { const t = e.target instanceof Node ? e.target : null; if (isOpen() && t && !panel.contains(t) && !chip.contains(t)) close(); });
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && isOpen()) { e.stopPropagation(); close(); chip.focus(); } }, true);
  rail.addEventListener("keydown", (e) => {
    const step = e.key === "ArrowDown" || e.key === "ArrowRight" ? 1 : e.key === "ArrowUp" || e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const next = SECTIONS[(SECTIONS.indexOf(section) + step + SECTIONS.length) % SECTIONS.length] ?? "sound";
    show(next); tabs[next].focus();
  });
  onYou(draw);
  redraw = draw;
  draw();
  // the sign-in comes back from IndexedDB after this: draw your name again then, or the chip's width (and every
  // control left of it) differs from page to page
  void acct.ready?.then(draw, () => {});
  show(section);

  made = {
    chip, open, close, isOpen,
    add(s, ...kids) {
      for (const k of kids) {
        if (k instanceof HTMLElement) { k.hidden = false; bodies[s].append(k); continue; }
        const el = document.createElement(k.href ? "a" : "button");
        el.className = "act";
        if (el instanceof HTMLAnchorElement && k.href) el.href = k.href;
        if (el instanceof HTMLButtonElement) el.type = "button";
        el.textContent = k.name;
        const sm = document.createElement("small"); el.append(sm);
        const run = k.run;
        if (run) el.addEventListener("click", (e) => { e.preventDefault(); run(); draw(); });
        acts.push({ el, act: k });
        bodies[s].append(el);
      }
      empties[s].hidden = true;
      // a page's own character opens over it, in place of the link to eqosys
      if (s === "character" && kids.some((k) => !(k instanceof HTMLElement) && k.name === "How you look")) look.remove();
      draw();
    },
    onToggle(f) { toggles.add(f); },
    render: draw,
    state() { const y = loadYou(); return { open: isOpen(), section, show: shown(), theme: y.theme, font: y.font, music: y.music, crowd: y.crowd }; },
  };
  return made;
}
