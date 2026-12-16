// Every page the app builds, for the web (vite.config.ts) and the desktop app (vite.desktop.config.ts) alike, so a new
// page reaches both. The DAW (index.html); the front door naming LEARN, STUDIO and EVENT (door.html); a concept lesson of
// Learn (learn.html) and the course for teachers (course.html); Q Amp, the circuit amp live (amp.html); Q Builder, a pedal's
// board to scope and remake (builder.html); Qollab Studio's gear room (studio.html), its lobby and jam room (jam.html), its
// studio builder (rooms.html), its remote (remote.html, one screen for a phone); the decks on their own (decks.html) and their
// remote (surface.html, a phone as a control surface); a set's listen link (listen.html, served at /listen/<id>); the speaker
// plans (speakers.html); the Eurorack builder (eurorack.html); the Tour (tour.html: marketing pages, one per offering).
import { resolve } from "node:path";

export const PAGES = [
  "index", "door", "learn", "course", "amp", "builder", "studio", "jam", "rooms", "remote",
  "decks", "surface", "listen", "speakers", "eurorack", "tour",
] as const;

/** Vite's multi-page input: index is named main, as it always was, so its chunk names stay put. */
export const pageInputs = (dir: string): Record<string, string> =>
  Object.fromEntries(PAGES.map((p) => [p === "index" ? "main" : p, resolve(dir, `${p}.html`)]));

/**
 * The desktop host reads `_redirects` like Cloudflare (packages/shell-bun/src/serve.ts). The Worker hands the DAW out at
 * /desk and /sesh/<name>; the desktop has one sesh and no Worker, so both are the DAW here. A 200 only fills in for a
 * missing file, so the assets are never swallowed. / stays the DAW (the window opens there, and the jam room's Open in
 * QDAW links to /?room=), so the front door is /paths or /door.html.
 */
export const DESKTOP_REDIRECTS = [
  "/paths /door.html 302",
  "/desk /index.html 200",
  "/sesh/* /index.html 200",
].join("\n") + "\n";
