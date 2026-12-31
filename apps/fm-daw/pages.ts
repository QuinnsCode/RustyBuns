// Every page the app builds, for the web (vite.config.ts) and the desktop app (vite.desktop.config.ts) alike, so a new
// page reaches both. The DAW (index.html); the front door naming LEARN, STUDIO and EVENT (door.html); a concept lesson of
// Learn (learn.html) and the course for teachers (course.html); Q Amp, the circuit amp live (amp.html); Q Builder, a pedal's
// board to scope and remake (builder.html); Qollab Studio's gear room (studio.html), its lobby and jam room (jam.html), its
// studio builder (rooms.html), its remote (remote.html, one screen for a phone); the decks on their own (decks.html) and their
// remote (surface.html, a phone as a control surface); a set's listen link (listen.html, served at /listen/<id>); the speaker
// plans (speakers.html); the Eurorack builder (eurorack.html); the Tour (tour.html: marketing pages, one per offering).
import { basename, resolve } from "node:path";
import type { Plugin } from "vite";
import { type PageId, titleOf } from "./src/page-names.ts";

export const PAGES = [
  "index", "door", "learn", "course", "amp", "builder", "studio", "jam", "rooms", "remote",
  "decks", "surface", "listen", "speakers", "eurorack", "tour",
] as const;

/** What each file is called until it says more (page-names.ts). The trailer is built on its own. */
const NAMED: Record<(typeof PAGES)[number] | "trailer", PageId> = {
  index: "daw", door: "landing", learn: "learn", course: "course", amp: "amps", builder: "circuits", studio: "gear", jam: "lobby", rooms: "stage",
  remote: "remote", decks: "decks", surface: "surface", listen: "listen", speakers: "speakers", eurorack: "eurorack", tour: "showcase", trailer: "trailer",
};
const isNamed = (p: string): p is keyof typeof NAMED => Object.hasOwn(NAMED, p);

/** Writes each page's <title> from the list, and stops a build where a page wrote its own. */
export const titled = (): Plugin => ({
  name: "qollab-titles",
  transformIndexHtml(html, { filename }) {
    const page = basename(filename, ".html");
    if (!isNamed(page)) throw new Error(`${page}.html has no name: add it to NAMED in pages.ts`);
    if (/<title>/i.test(html.replace(/<svg[\s\S]*?<\/svg>/gi, ""))) throw new Error(`${page}.html writes its own <title>: its name is in src/page-names.ts`);
    return [{ tag: "title", children: titleOf(NAMED[page]).replace("&", "&amp;"), injectTo: "head" }];
  },
});

/** Vite's multi-page input: index is named main, as it always was, so its chunk names stay put. */
export const pageInputs = (dir: string): Record<string, string> =>
  Object.fromEntries(PAGES.map((p) => [p === "index" ? "main" : p, resolve(dir, `${p}.html`)]));

/**
 * The desktop host reads `_redirects` like Cloudflare (packages/shell-bun/src/serve.ts). The Worker hands the DAW out at
 * /desk and /sesh/<name>; the desktop has one sesh and no Worker, so both are the DAW here. A 200 only fills in for a
 * missing file, so the assets are never swallowed. / stays the DAW (the window opens there, and the jam room's Open in
 * QDAW links to /?room=), so home is /green-room, signed in or out.
 */
export const DESKTOP_REDIRECTS = [
  "/green-room /door.html 200",
  "/home /green-room 302",
  "/paths /green-room 302",
  "/desk /index.html 200",
  "/sesh/* /index.html 200",
].join("\n") + "\n";
