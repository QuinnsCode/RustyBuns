// What your computer's letter keys do, said in one place on every page that plays notes: a two-way switch in the shared
// bar, Piano (the letters are notes) or Shortcuts (they pick tools, record, open panels), or Walk in the gear room.
// Option/Alt+K flips it. Turning Piano on brings up the on-screen keys; pressing it again puts them away. The page owns
// what its keys do: it reads `mode()` in its own keydown. QDAW, the jam room, the gear room and the Eurorack builder
// each had a rule of their own before (the pointer's place, a seat, Z, Hear), and nothing on screen said which was on.
import { addCommands } from "@rustybuns/util/commands";
import { KEY_LABEL } from "./ui/input.ts";
import "./key-mode.css";

export type KeysDo = "notes" | "shortcuts" | "walk";

/** The on-screen keys: the lowest key's MIDI note now, and a key pressed or let go with the pointer. */
export interface Strip { base: () => number; note: (midi: number, down: boolean) => void }
export interface KeyModeOpts {
  /** Where the switch goes: the bar's slot beside You (`shell.slot("faces")`). */
  into: HTMLElement;
  /** The mode to start in (Piano unless given). `keep` remembers the last one in this browser instead. */
  start?: KeysDo;
  keep?: boolean;
  /** The other side of the switch: Shortcuts, or Walk in a room you walk through. */
  other?: "shortcuts" | "walk";
  /** After each change: let go of held notes, redraw. */
  changed?: (now: KeysDo) => void;
  /** The shared on-screen keys. `dock` keeps room for them under the page; otherwise they float over it. */
  strip?: Strip & { dock?: boolean };
  /** A page with on-screen keys of its own shows or hides those instead. */
  keys?: () => void;
}
export interface KeyModeSwitch {
  mode(): KeysDo;
  put(to: KeysDo): void;
  /** Shown or not, its keys too: a room has nothing to switch behind its menu, or where the letters only walk. */
  show(on: boolean): void;
  /** The on-screen keys again (the octave moved), with these notes lit. */
  render(held?: Iterable<number>): void;
}

/** The page's mode, for a part that isn't the one that mounted the switch (the piano roll, on the desk and in a studio). */
let current: KeysDo = "notes";
const watching = new Set<() => void>();
export const keysDoNow = () => current;
export const onKeysDo = (f: () => void) => { watching.add(f); return () => { watching.delete(f); }; };

const KEEP = "qollab-studio:key-mode";
const SPAN = 18, BLACK = [1, 3, 6, 8, 10];
// lucide (ISC): keyboard-music, command, footprints
const ICON: Record<KeysDo, string> = {
  notes: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="M6 8h4"/><path d="M14 8h.01"/><path d="M18 8h.01"/><path d="M2 12h20"/><path d="M6 12v4"/><path d="M10 12v4"/><path d="M14 12v4"/><path d="M18 12v4"/>',
  shortcuts: '<path d="M15 6v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3"/>',
  walk: '<path d="M4 16v-2.38C4 11.5 2.97 10.5 3 8c.03-2.72 1.49-6 4.5-6C9.37 2 10 3.8 10 5.5c0 3.11-2 5.66-2 8.68V16a2 2 0 1 1-4 0Z"/><path d="M20 20v-2.38c0-2.12 1.03-3.12 1-5.62-.03-2.72-1.49-6-4.5-6C14.63 6 14 7.8 14 9.5c0 3.11 2 5.66 2 8.68V20a2 2 0 1 0 4 0Z"/><path d="M16 17h4"/><path d="M4 13h4"/>',
};
const WORD: Record<KeysDo, string> = { notes: "Piano", shortcuts: "Shortcuts", walk: "Walk" };
const SAY: Record<KeysDo, string> = {
  notes: "Letter keys play notes. Press again to show or hide the keys",
  shortcuts: "Letter keys are shortcuts: they pick tools and don't play",
  walk: "Letter keys walk you around",
};
const FLIP = /Mac|iPhone|iPad/.test(navigator.platform) ? "⌥K" : "Alt+K";
const svg = (inner: string) => `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${inner}</svg>`;

/** A key typed into a field is the field's, whatever the mode. */
const inField = (t: EventTarget | null) => t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement
  || (t instanceof HTMLElement && t.isContentEditable) || (t instanceof HTMLInputElement && t.type !== "range" && t.type !== "checkbox");

/** The shared keys: 18 notes, each with the letter that plays it, as QDAW's own are. */
function drawStrip(o: Strip) {
  const el = document.createElement("div");
  el.id = "km-keys"; el.hidden = true; el.setAttribute("role", "group"); el.setAttribute("aria-label", "On-screen keys");
  let whites = 0;
  const keys = Array.from({ length: SPAN }, (_, s) => {
    const b = document.createElement("button"), black = BLACK.includes(s % 12);
    b.type = "button"; b.tabIndex = -1; b.className = black ? "black" : "white"; b.textContent = KEY_LABEL[s] ?? "";
    b.style.setProperty("--i", String(whites));
    if (!black) whites++;
    let down: number | null = null;
    const up = () => { if (down !== null) o.note(down, false); down = null; };
    b.addEventListener("pointerdown", (e) => { e.preventDefault(); b.setPointerCapture(e.pointerId); down = o.base() + s; o.note(down, true); });
    for (const t of ["pointerup", "pointercancel"]) b.addEventListener(t, up);
    el.append(b);
    return b;
  });
  document.body.append(el);
  return { el, light(held: ReadonlySet<number>) { const base = o.base(); keys.forEach((b, s) => b.classList.toggle("on", held.has(base + s))); } };
}

/** The switch, once a page. */
export function mountKeyMode(o: KeyModeOpts): KeyModeSwitch {
  const other = o.other ?? "shortcuts";
  const kept = o.keep ? localStorage.getItem(KEEP) : null;
  let now: KeysDo = kept === "notes" || kept === "shortcuts" ? kept : o.start ?? "notes", up = false;
  const box = document.createElement("div");
  box.id = "key-mode"; box.setAttribute("role", "group"); box.setAttribute("aria-label", "What the letter keys do");
  const sides = (["notes", other] as const).map((id) => {
    const b = document.createElement("button");
    b.type = "button"; b.dataset.keys = id; b.title = `${SAY[id]} (${FLIP})`; b.setAttribute("aria-label", WORD[id]);
    b.innerHTML = `${svg(ICON[id])}<span>${WORD[id]}</span>`;
    // focus stays on the page, or Space would press this again instead of playing
    b.addEventListener("mousedown", (e) => e.preventDefault());
    b.addEventListener("click", (e) => { e.stopPropagation(); if (id === "notes" && now === "notes") keys(); else put(id); });
    box.append(b);
    return b;
  });
  o.into.prepend(box);
  const strip = o.strip ? drawStrip(o.strip) : null;
  function draw() {
    for (const b of sides) b.setAttribute("aria-pressed", String(b.dataset.keys === now));
    if (current !== now) { current = now; for (const f of watching) f(); }
    if (!strip) return;
    strip.el.hidden = box.hidden || !up || now !== "notes";
    document.documentElement.classList.toggle("km-docked", !strip.el.hidden && !!o.strip?.dock);
  }
  function keys() { if (o.keys) return o.keys(); up = !up; draw(); }
  function put(to: KeysDo) {
    if (to === now) return;
    now = to; up = to === "notes";
    if (o.keep) localStorage.setItem(KEEP, to);
    draw();
    o.changed?.(to);
  }
  const flip = () => put(now === "notes" ? other : "notes");
  window.addEventListener("keydown", (e) => {
    if (box.hidden || e.code !== "KeyK" || !e.altKey || e.metaKey || e.ctrlKey || inField(e.target)) return;
    e.preventDefault(); e.stopImmediatePropagation();
    if (!e.repeat) flip();
  }, true);
  addCommands([
    { name: "keys_flip", title: `Letter keys: piano or ${WORD[other].toLowerCase()}`, group: "Keys", description: `Switch what the computer's letter keys do here: play notes, or ${other === "walk" ? "walk" : "shortcuts"}. Answers with the mode now.`, execute: () => { flip(); return { mode: now }; } },
    { name: "keys_show", title: "On-screen keys: show or hide", group: "Keys", description: "Bring up the on-screen piano keys, or put them away. Turns Piano on when it's off.", execute: () => { if (now === "notes") keys(); else put("notes"); return { mode: now }; } },
  ]);
  draw();
  return { mode: () => now, put, show(on) { if (box.hidden === on) { box.hidden = !on; draw(); } }, render: (held = []) => strip?.light(new Set(held)) };
}
