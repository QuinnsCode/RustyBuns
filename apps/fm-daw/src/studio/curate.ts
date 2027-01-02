// The studio screen, curated (#7512): one thing at a time over the 3D room. Walking, only the logo menu (shell.ts), the
// faces of who's here with your You chip, and one prompt show. The logo menu opens over the room with a row for it (Add, Decks, Mixer,
// Invite, Room setup) and Home's plates; its Studio tab holds the rest: Sources, Pause, Keep that and Record. Sat at an instrument
// (or with your mic or guitar in), a dock rises at the bottom centre: QDAW's own Play, Rec, BPM and your track
// (daw-strip.tsx), the seat's buttons, the instrument's own main button, Keep that, and Stand up, the way back to walking.
// On your feet while someone else plays, the dock has Record and Keep that alone (#7516). The room clock waits for the last 15 minutes; status lines fade after 4 s.
// It moves the page's own elements into place; main.ts keeps doing the work behind each one.
import "./curate.css";
import type { Shell } from "../shell.ts";
import { icon } from "../amp/icons.ts";

/** The room clock shows from this long before the room closes. */
export const CLOCK_FROM_MS = 15 * 60_000;
/** A status line stays this long after it changes, then fades. */
export const STATUS_MS = 4_000;

export interface CurateParts {
  shell: Shell;
  /** This room's tools for "In this room": Sources and Pause (their own buttons, moved in). */
  room: HTMLElement[];
  /** The mixer's and the decks' own buttons, for the row on top. */
  desks: HTMLElement[];
  /** Open the Add panel (add-panel.ts): the one Add entry, first in the row. */
  add: () => void;
  /** The people panel, with this room's link and your friends to invite. */
  invite: () => void;
  /** This room's setup, and whether it's yours to change. */
  setup: { yours: () => boolean; open: () => void };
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
  /** Someone else is playing: at an instrument, or with a mic or guitar in. */
  jam: boolean;
}

export function curateStudio(p: CurateParts) {
  const menu = p.shell.menu;
  // ---- the logo menu ----
  const roomSec = menu.section("In this room");
  const tiles = document.createElement("div"); tiles.className = "qs-tiles";
  // an icon-only button (the pause button) gets its name under the icon, like the rest
  for (const e of p.room) if (!e.textContent?.trim()) e.append(Object.assign(document.createElement("span"), { textContent: e.getAttribute("aria-label") ?? "" }));
  for (const e of p.room) { e.classList.add("qs-tile"); e.addEventListener("click", () => menu.open(false)); }
  tiles.append(...p.room);
  const setup = menu.tile("setup", "Room setup", "settings", p.setup.open);
  menu.row(menu.tile("add", "Add", "plus", p.add), ...p.desks, menu.tile("invite", "Invite", "user-plus", p.invite), setup);
  const showSetup = () => { setup.hidden = !p.setup.yours(); };
  menu.onToggle((open) => { if (open) showSetup(); });
  roomSec.append(tiles);
  const jamSec = menu.section("This jam", "qs-pm-jam");
  jamSec.append(p.take);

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
      if (menu.isOpen()) showSetup(); // the room can become yours with the menu open
      const mine = !!n.seat || n.busy, want = n.playing && (mine || n.jam);
      dock.classList.toggle("dock-jam", !mine);
      if (want !== docked) {
        docked = want; dock.hidden = !want;
        document.documentElement.classList.toggle("qs-docked", want);
        if (want) up.before(p.take); else jamSec.append(p.take);
      }
      if (want) label.textContent = n.seat ?? "";
      label.hidden = up.hidden = !n.seat;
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
    state: () => ({ menu: menu.isOpen(), sections: [...menu.panel.querySelectorAll<HTMLElement>(":scope > .qs-pm-sec > h3")].map((h) => h.textContent ?? ""), docked, apps: [...document.querySelectorAll<HTMLElement>(".qs-panel [data-app]")].map((a) => a.dataset.app ?? ""), label: label.textContent, faces: faceRow.childElementCount, heardFaded: p.heard.classList.contains("qs-faded") }),
  };
}

/** Whether the room clock shows: in the play phase, in the last 15 minutes of the room. */
export const clockShows = (playing: boolean, leftMs: number | null) => playing && leftMs !== null && leftMs <= CLOCK_FROM_MS;
