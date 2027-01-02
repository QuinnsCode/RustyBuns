// The plates everything you can open stands on: Home's (green-room.ts) and the logo menu's over a 3D room (menu-apps.ts).
import "./plate.css";
import type { Place, SectionId } from "./green-room-layout.ts";
import { pathOf, savedHref, STUDIO_START, type PathId, type SectorId } from "./paths.ts";
import { RUNES, type RuneId } from "./runes.ts";

// ---- plates: everything you can open, one shape (a coloured plate, small blocks, a word under each) ----
/** One block: an app (`opens`), a place or a step. `here` marks the page you're on. Its picture is the app's rune, or `mark` (an svg's inside). */
export interface Block { rune?: RuneId; mark?: string; word: string; also?: string; href: string; tip: string; opens: PathId | null; here?: boolean }
export type Lane = SectorId | SectionId | "yours" | "remotes";
/** A plate in its lane's colour. `steps` numbers the blocks and joins them up: a journey, done left to right. `press` hears which app is opened. */
export function plate(title: string, lane: Lane, blocks: readonly Block[], { steps = false, press }: { steps?: boolean; press?: (id: PathId) => void } = {}): HTMLElement {
  const el = document.createElement("section"), h = document.createElement("h3"), ol = document.createElement(steps ? "ol" : "ul");
  el.className = `gr-plate${steps ? " walk" : ""}`; el.dataset.plate = lane; h.textContent = title;
  ol.append(...blocks.map((b, i) => {
    const li = document.createElement("li"), a = document.createElement("a");
    a.href = b.href; a.title = b.tip;
    a.innerHTML = `<span class="blk"><svg viewBox="0 0 24 24" aria-hidden="true">${b.rune ? `<path d="${RUNES[b.rune].d}"/>` : b.mark ?? ""}</svg></span><span class="w"></span>`;
    a.querySelector(".w")!.textContent = steps ? `${i + 1}. ${b.word}` : b.word;
    if (b.also) { const own = document.createElement("small"); own.textContent = b.also; a.append(own); }
    const id = b.opens;
    if (id) { a.dataset.app = id; if (press) a.addEventListener("click", () => press(id)); }
    if (b.here) a.setAttribute("aria-current", "page");
    li.append(a);
    return li;
  }));
  el.append(h, ol);
  return el;
}
export const appBlock = (id: PathId, href = pathOf(id).href): Block => ({ rune: id, word: pathOf(id).name, also: pathOf(id).is, href, tip: pathOf(id).does, opens: id });

/** The kinds of thing you save, the app that makes each, and the dare when you've made none. */
export const KINDS: { kind: string; many: string; path: PathId; dare: string }[] = [
  { kind: "Room", many: "Rooms", path: "planner", dare: "Plan a room" },
  { kind: "Board", many: "Pedal boards", path: "amps", dare: "Build a pedal board" },
  { kind: "Stack", many: "Speaker stacks", path: "speakers", dare: "Build your first stack" },
  { kind: "Set", many: "Sets", path: "instruments", dare: "Pick a set" },
  { kind: "Setup", many: "Pedalboards and amps", path: "daw", dare: "Save a pedalboard or an amp" },
];
export const kindOf = (path: PathId) => KINDS.find((k) => k.path === path)?.kind ?? "Saved";
export const words = (id: string) => id.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());
/** A room's link in the jam room (src/studio/door.ts inviteLink, kept light here: that module carries every studio). */
export const roomHref = (room: string, studio: string, name: string) => `/jam.html?${new URLSearchParams({ room, studio, ...(name ? { name } : {}) })}`;
/** Where a pinned place opens. */
export const placeHref = (p: Place) => (p.kind === "room" ? roomHref(p.id, p.studio, p.name) : p.kind === "saved" ? savedHref(p.path, p.id) : pathOf(p.path).href);
/** Yours: your studio, then each place you pinned to Home. */
export const yourBlocks = (places: readonly Place[]): Block[] => [
  { rune: "studio", word: "My studio", href: STUDIO_START, tip: "Walk back into your studio, at the keys", opens: null },
  ...places.map((p): Block => {
    const kind = p.kind === "app" ? pathOf(p.path).is : p.kind === "room" ? "Room" : kindOf(p.path), word = p.name || (p.kind === "app" ? pathOf(p.path).name : p.kind === "room" ? words(p.id) : kind);
    return { rune: p.path, word, href: placeHref(p), tip: `${word}, ${kind.toLowerCase()}`, opens: p.path };
  }),
];
