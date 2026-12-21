// The studio screen, curated (#7512): one thing at a time over the 3D room. Walking, only the logo menu (shell.ts), the
// faces of who's here with your You chip, and one prompt show. The logo menu holds the rest: the apps as candy bars,
// this room's tools first, then this jam's Keep that and Record, then the apps (they leave the room), the room line, and Sound, Settings, Keys. Sat at an instrument
// (or with your mic or guitar in), a dock rises at the bottom centre: QDAW's own Play, Rec, BPM and your track
// (daw-strip.tsx), the seat's buttons, the instrument's own main button, Keep that, and Stand up, the way back to walking. The room clock waits for the last 15 minutes; status lines fade after 4 s.
// It moves the page's own elements into place; main.ts keeps doing the work behind each one.
import "./curate.css";
import { candyBar, candyOf } from "../candy-bar.ts";
import type { PathId } from "../paths.ts";
import type { Shell } from "../shell.ts";
import { doors, type Here } from "../way.ts";
import { icon } from "../amp/icons.ts";

/** The apps in the logo menu, in its two columns' order. */
export const MENU_APPS: readonly PathId[] = ["amps", "builder", "daw", "instruments", "speakers", "planner"];
/** The apps' heading in the logo menu: they open their own page, after the room's tools and this jam. */
export const APPS_HEAD = "Open an app";
/** The pages that carry this room along (?room, ?studio), so their Back comes here. */
const CARRY: Partial<Record<PathId, Here>> = { amps: "amp", builder: "builder", speakers: "speakers", daw: "desk" };
/** The room clock shows from this long before the room closes. */
export const CLOCK_FROM_MS = 15 * 60_000;
/** A status line stays this long after it changes, then fades. */
export const STATUS_MS = 4_000;

/** An app's page, carrying this room along when it's one of the pages that do (its Back comes here). */
export function appLink(id: PathId, href: string): string {
  const to = CARRY[id];
  return (to && doors("jam", location.search).find((d) => d.to === to)?.href) || href;
}

export interface CurateParts {
  shell: Shell;
  /** This room's tools for "In this room": Sources, the mixer, the decks, Pause (their own buttons, moved in). */
  room: HTMLElement[];
  /** Plug in (or pull out) your mic or guitar: the menu's tiles while there's no dock. */
  plug: (input: "mic" | "guitar") => void;
  /** Open the Add panel (add-panel.ts): the one Add entry, first in "In this room". */
  add: () => void;
  /** Keep that and Record (jam-take-bar.ts). */
  take: HTMLElement;
  /** The seat's buttons (seat-bar.ts) and the instrument's own main button (source-apps.ts' near button). */
  seat: HTMLElement;
  main: HTMLElement;
  /** QDAW's strip for the seat (daw-strip.tsx), and getting up from it. */
  strip: HTMLElement;
  stand: () => void;
  /** The people button (social.ts): the faces ride on it. */
  people: HTMLElement;
  /** The status line under the prompt. */
  heard: HTMLElement;
}

export interface Now {
  playing: boolean;
  /** The instrument you sit at, in words, or null walking. */
  seat: string | null;
  /** Your mic or guitar is in (the dock stays up to pull it out, and for the pedals), or a seat panel is open (the Design desk). */
  busy: boolean;
}

export function curateStudio(p: CurateParts) {
  const menu = p.shell.menu!;
  // ---- the logo menu ----
  const roomSec = menu.section("In this room");
  const tiles = document.createElement("div"); tiles.className = "qs-tiles";
  const tile = (id: string, label: string, ic: string, run: () => void) => {
    const b = document.createElement("button");
    b.type = "button"; b.className = "qs-tile"; b.dataset.tile = id; b.title = label;
    b.append(icon(ic), Object.assign(document.createElement("span"), { textContent: label }));
    b.addEventListener("click", () => { menu.open(false); run(); });
    return b;
  };
  const addTile = tile("add", "Add", "plus", p.add);
  const mic = tile("mic", "Mic", "mic", () => p.plug("mic")), guitar = tile("guitar", "Guitar", "guitar", () => p.plug("guitar"));
  // an icon-only button (the pause button) gets its name under the icon, like the rest
  for (const e of p.room) if (!e.textContent?.trim()) e.append(Object.assign(document.createElement("span"), { textContent: e.getAttribute("aria-label") ?? "" }));
  for (const e of p.room) { e.classList.add("qs-tile"); e.addEventListener("click", () => menu.open(false)); }
  tiles.append(addTile, ...p.room, mic, guitar);
  roomSec.append(tiles);
  const jamSec = menu.section("This jam", "qs-pm-jam");
  jamSec.append(p.take);
  // the apps come last: each one leaves the room for its own page
  const apps = menu.section(APPS_HEAD, "qs-pm-apps");
  const grid = document.createElement("div"); grid.className = "qs-candies";
  const carry = doors("jam", location.search);
  for (const id of MENU_APPS) { const to = CARRY[id]; grid.append(candyBar(candyOf(id, to ? carry.find((d) => d.to === to)?.href : undefined))); }
  apps.append(grid);

  // ---- the faces of who's here, on the people button, top right by your You chip ----
  const faceRow = document.createElement("span"); faceRow.className = "qs-face-row"; faceRow.setAttribute("aria-hidden", "true");
  p.people.prepend(faceRow);
  p.people.classList.add("qs-faces-btn");
  p.shell.slot("faces").append(p.people);

  // ---- the dock ----
  const dock = document.createElement("div"); dock.id = "qs-dock"; dock.hidden = true;
  const label = document.createElement("p"); label.className = "dock-label";
  const row = document.createElement("div"); row.className = "dock-row";
  dock.append(label, row);
  // the one thing the desk hasn't got: back on your feet, to walk the room
  const up = document.createElement("button");
  up.type = "button"; up.className = "dock-stand"; up.title = "Stand up and walk about (Space)";
  up.append(icon("footprints"), Object.assign(document.createElement("span"), { textContent: "Stand up" }), Object.assign(document.createElement("kbd"), { textContent: "Space" }));
  up.addEventListener("click", () => { up.blur(); p.stand(); });
  // two rows: the desk's controls, then the room's
  const room = document.createElement("div"); room.className = "dock-room";
  room.append(p.seat, p.main, up);
  row.append(p.strip, room);
  document.body.append(dock);
  // the see-through keys stand on the dock while it is up (help.css): its height, as it changes
  new ResizeObserver(() => document.documentElement.style.setProperty("--qs-dock-h", `${dock.offsetHeight + 8}px`)).observe(dock);

  let docked = false, heardText = "", heardAt = 0, faceKey = "";
  return {
    /** Each frame: the dock up or down, Keep that / Record in the dock or the menu, the status line's fade. */
    frame(n: Now, now = performance.now()) {
      const want = n.playing && (!!n.seat || n.busy);
      if (want !== docked) {
        docked = want; dock.hidden = !want;
        document.documentElement.classList.toggle("qs-docked", want);
        if (want) up.before(p.take); else jamSec.append(p.take);
      }
      if (want) label.textContent = n.seat ?? "";
      label.hidden = up.hidden = !n.seat;
      mic.hidden = guitar.hidden = want;
      jamSec.hidden = want;
      const t = p.heard.textContent ?? "";
      if (t !== heardText) { heardText = t; heardAt = now; }
      p.heard.classList.toggle("qs-faded", now - heardAt > STATUS_MS);
    },
    /** Who's here besides you: their initials on the people button (three, then +N). */
    faces(names: string[]) {
      const key = names.join("\n");
      if (key === faceKey) return;
      faceKey = key;
      faceRow.replaceChildren(...names.slice(0, 3).map((n) => Object.assign(document.createElement("i"), { textContent: ([...n.trim()][0] ?? "?").toUpperCase(), title: n })));
      if (names.length > 3) faceRow.append(Object.assign(document.createElement("i"), { className: "more", textContent: `+${names.length - 3}` }));
      p.people.classList.toggle("has-faces", names.length > 0);
    },
    state: () => ({ menu: menu.isOpen(), sections: [...menu.panel.querySelectorAll<HTMLElement>(":scope > .qs-pm-sec > h3")].map((h) => h.textContent ?? ""), docked, apps: [...grid.querySelectorAll<HTMLElement>(".candy")].map((a) => a.dataset.app ?? ""), label: label.textContent, faces: faceRow.childElementCount, heardFaded: p.heard.classList.contains("qs-faded") }),
  };
}

/** Whether the room clock shows: in the play phase, in the last 15 minutes of the room. */
export const clockShows = (playing: boolean, leftMs: number | null) => playing && leftMs !== null && leftMs <= CLOCK_FROM_MS;
