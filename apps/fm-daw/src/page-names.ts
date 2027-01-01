// The one name and address of every Qollab Studio page (#8293, the owner's list). Titles (pages.ts fills each <title>),
// the bar (shell.ts), the menus, search and links all read it, so a page can't make up its own name. Pure and small:
// the Worker reads it too, so it stays out of paths.ts, which can load every lesson (#7456).

/** `at` opens the page. The landing page and the Green Room are one file (door.html), as are the Lobby and a Studio
 *  (jam.html: ?room= is a Studio), and Stage Builder and Live Show (rooms.html). */
export const PAGE = {
  landing: { name: "Landing page", at: "/" },
  green: { name: "Green Room", at: "/green-room" },
  lobby: { name: "Lobby", at: "/jam.html" },
  studio: { name: "Studio", at: "/jam.html" },
  gear: { name: "Gear Room", at: "/studio.html" },
  stage: { name: "Stage Builder", at: "/rooms.html" },
  show: { name: "Live Show", at: "/rooms.html#party" },
  daw: { name: "QDAW", at: "/desk" },
  decks: { name: "Q2Decks", at: "/decks.html" },
  amps: { name: "Amps & Pedals", at: "/amp.html" },
  circuits: { name: "Circuit Lab", at: "/builder.html" },
  speakers: { name: "Speaker Builder", at: "/speakers.html" },
  eurorack: { name: "Eurorack Builder", at: "/eurorack.html" },
  learn: { name: "Learn", at: "/learn.html" },
  course: { name: "Course", at: "/course.html" },
  showcase: { name: "Showcase", at: "/tour.html" },
  remote: { name: "QDAW Remote", at: "/remote.html" },
  surface: { name: "Decks Remote", at: "/surface.html" },
  listen: { name: "Listen Live", at: "/listen" },
  trailer: { name: "Trailer", at: "/trailer.html" },
} as const satisfies Record<string, { name: string; at: string }>;
export type PageId = keyof typeof PAGE;

/** A page's title: what it shows now, if anything (a lesson, a set), its name, then the product. The landing page is the product. */
export const titleOf = (id: PageId, showing = "") =>
  [showing, id === "landing" ? "" : PAGE[id].name, "Qollab Studio"].filter(Boolean).join(" · ");
/** The one place a page's title is set while it runs. */
export const setTitle = (id: PageId, showing = "") => { document.title = titleOf(id, showing); };

/** Addresses people still have, sent on to the Green Room, which shows the landing page to someone signed out. */
export const MOVED = ["/home", "/paths"] as const;
/** The file behind `/` and /green-room. Its own old addresses, /door and /door.html, still open it (door-page.ts puts the address right). */
export const HOME_FILE = "/door";
