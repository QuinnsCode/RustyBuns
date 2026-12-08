// The jam room's door before main.ts knows who you are. The card shows the panel that is coming, as itself, from the
// first frame: its own headings and buttons (inert), and a block only where something isn't known yet (your name, your
// character, your rooms, who's in). A room's link gets the room's entry panel, named from the link; the bare door gets
// what this browser saw last time (sign in, or the lobby with as many room cards). door() in main.ts ends the wait.
// Kept tiny and import-free: jam.html runs it ahead of main.ts so the first frame is already the right shape.

/** A room's id in a link (door.ts fromLink reads links with it too). */
export const ROOM_ID = /^[a-z0-9-]{1,64}$/;

/** The room a link points at and the name it carries; null on the bare door. */
export function linkRoom(search: string): { room: string; name: string } | null {
  const q = new URLSearchParams(search);
  const room = q.get("room");
  if (!room || !ROOM_ID.test(room)) return null;
  return { room, name: (q.get("name") ?? "").replace(/\p{C}/gu, "").trim().slice(0, 60) };
}

/** What the bare door showed last time: the sign-in card, or the lobby signed in or as a guest. */
export type DoorSeen = "out" | "lobby" | "guest";
export interface Wait { panel: "out" | "lobby" | "room"; guest: boolean; rooms: number; title: string }

/** The lobby's line when you have no rooms yet. */
export const NO_ROOMS = "Rooms you make or join show up here.";

const KEPT = "qollab-studio:door";
const SEEN = /^(out|lobby|guest) ([0-6])$/;

/** The panel to draw while waiting: the link's room, else last visit's door, else the sign-in card (a first visit). */
export function waitFor(search: string, kept: string | null): Wait {
  const here = linkRoom(search);
  if (here) return { panel: "room", guest: false, rooms: 0, title: here.name || here.room };
  const m = SEEN.exec(kept ?? "");
  if (!m || m[1] === "out") return { panel: "out", guest: false, rooms: 0, title: "" };
  return { panel: "lobby", guest: m[1] === "guest", rooms: Number(m[2]), title: "" };
}

/** door() keeps what it showed on the bare door, for the next visit's wait. */
export function keepDoor(seen: DoorSeen, rooms: number) {
  try { localStorage.setItem(KEPT, `${seen} ${Math.max(0, Math.min(6, rooms))}`); } catch { /* private window */ }
}

const menu = () => document.getElementById("menu");

/** jam.html calls it before main.ts loads: shows the coming panel, inert, with blocks where the unknowns go. */
export function startWait() {
  const m = menu();
  if (!m?.hasAttribute("data-wait")) return;
  let kept: string | null = null;
  try { kept = localStorage.getItem(KEPT); } catch { /* private window */ }
  const w = waitFor(location.search, kept);
  m.inert = true;
  const panel = document.getElementById(`door-${w.panel}`);
  if (panel) panel.hidden = false;
  const title = document.getElementById("room-title");
  if (w.panel === "room" && title) title.textContent = w.title;
  const out = document.getElementById("sign-out");
  if (w.guest && out) out.hidden = true;
  const rooms = document.getElementById("rooms");
  if (w.panel === "lobby" && rooms) {
    rooms.classList.add("cards"); // as main.ts makes it, so the cards sit in the same row
    if (!w.rooms) { const li = document.createElement("li"); li.className = "none"; li.textContent = NO_ROOMS; rooms.append(li); }
    for (let i = 0; i < w.rooms; i++) {
      const li = document.createElement("li"), a = document.createElement("a"), t = document.createElement("span"), s = document.createElement("small");
      t.textContent = s.textContent = " ";
      a.style.setProperty("--i", String(i + 3));
      a.append(t, s); li.append(a); rooms.append(li);
    }
  }
  m.dataset.for = w.panel; // the card shows from here (door.css hides a wait with no panel picked)
}

/** Still waiting: the panels are drawn but not live. */
export const waiting = () => !!menu()?.hasAttribute("data-wait");

/** door() calls it the first time it runs: the real panel takes over. */
export function endWait() {
  const m = menu();
  if (!m?.hasAttribute("data-wait")) return;
  m.removeAttribute("data-wait");
  m.removeAttribute("aria-busy");
  delete m.dataset.for;
  m.inert = false;
}
