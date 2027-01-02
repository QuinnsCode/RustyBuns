// Plain browser build: `bun run dev` for hot reload, and the Cloudflare assets.
// No desktop host here, so "use server" actions become proxies that fail, and
// the page falls back (bounce downloads, host lanes say "desktop only").
// .rustybuns/vite.ts is written by `bunx rustybuns build desktop` (not `generate`):
// run `bun run desktop:dev` once before `bun run dev`.
import { defineConfig, type Plugin } from "vite";
import { rustybuns } from "./.rustybuns/vite";
import { pageInputs, titled } from "./pages";
import { HOME_FILE, MOVED, PAGE } from "./src/page-names.ts";
import { versioned } from "./version";

const isolation = { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" };
// Every page is isolated in dev but the jam room and the decks, as public/_headers has it live: a deck plays a YouTube
// video in YouTube's own player (src/dj/youtube.ts), and an isolated page refuses that frame.
const open = /^\/(jam|decks)(\.html)?(\?|$)/;
const headers = (s: { middlewares: { use(f: (req: { url?: string }, res: { setHeader(k: string, v: string): void }, next: () => void) => void): void } }) =>
  void s.middlewares.use((req, res, next) => { if (!open.test(req.url ?? "")) for (const [k, v] of Object.entries(isolation)) res.setHeader(k, v); next(); });
const isolate: Plugin = { name: "isolate-but-the-decks", configureServer: headers, configurePreviewServer: headers };
// As the Worker does live (src/worker.ts): / and /green-room are one page (door.html), /home and /paths go there; /desk is the DAW (the
// SPA fallback serves index.html for it, as for /sesh/<name>).
type Res = { statusCode: number; setHeader(k: string, v: string): void; end(): void };
const door = (s: { middlewares: { use(f: (req: { url?: string }, res: Res, next: () => void) => void): void } }) =>
  void s.middlewares.use((req, res, next) => {
    const [path = "", ...q] = (req.url ?? "").split("?"), search = q.length ? `?${q.join("?")}` : "";
    if (MOVED.some((m) => m === path)) { res.statusCode = 302; res.setHeader("Location", PAGE.green.at + search); res.end(); return; }
    if (path === PAGE.green.at || (path === PAGE.landing.at && !/[?&]room=/.test(search))) req.url = `${HOME_FILE}.html${search}`;
    next();
  });
const frontDoor: Plugin = { name: "land-on-the-door", configureServer: door, configurePreviewServer: door };
export default defineConfig({
  plugins: [rustybuns(), isolate, frontDoor, versioned("web"), titled()],
  esbuild: { jsx: "automatic" },
  // The WAM SDK sends its audio-thread classes over as text (src/ui/wam.ts). Pre-bundled, their static fields become
  // helper calls that text doesn't carry, and a web plugin never starts: it's served as it is.
  // react/jsx-dev-runtime is found late otherwise (the scan reads JSX for production), and the page reloads a few
  // seconds in: named here, a fresh server never reloads a page under someone.
  // the model exporters (@rustybuns/models/glb, loaded on Export) are bundled up front, so the first Export never reloads the page
  optimizeDeps: { exclude: ["@webaudiomodules/sdk"], include: ["react/jsx-dev-runtime", "three/examples/jsm/exporters/GLTFExporter.js", "three/examples/jsm/exporters/STLExporter.js", "three/examples/jsm/exporters/OBJExporter.js"] },
  // Every page (pages.ts says which), the same list the desktop app builds.
  build: { target: "esnext", sourcemap: true, rollupOptions: { input: pageInputs(__dirname) } },
});
