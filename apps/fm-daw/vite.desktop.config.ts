// The desktop app's client: every page the web has (pages.ts), built from the same HTML, so the desktop gets Learn, the
// builders, the gear room and the studio as well as the DAW. No rwsdk/cloudflare plugins (they emit a Worker, not pages).
// Server-only modules become stubs and "use server" actions become host proxies via the .rustybuns/vite plugin,
// regenerated on every `rustybuns build desktop`. What needs the internet (sign-in, friends, a live set) says so there.
import { defineConfig, type Plugin } from "vite";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { rustybuns } from "./.rustybuns/vite";
import { DESKTOP_REDIRECTS, pageInputs, titled } from "./pages";
import { versioned } from "./version";

const req = createRequire(resolve(__dirname, "packages/desktop/package.json"));
const reactAlias = {
  react: resolve(req.resolve("react"), ".."),
  "react-dom": resolve(req.resolve("react-dom"), ".."),
  "react/jsx-runtime": req.resolve("react/jsx-runtime"),
};
// /desk and /sesh/<name> are the DAW here too (pages.ts). Written only into the desktop build: on the edge the Worker
// answers those paths itself, handing out a new sesh.
const desktopRoutes: Plugin = {
  name: "desktop-routes",
  generateBundle() { this.emitFile({ type: "asset", fileName: "_redirects", source: DESKTOP_REDIRECTS }); },
};
export default defineConfig({
  plugins: [rustybuns(), desktopRoutes, versioned("desktop"), titled()],
  root: __dirname,
  publicDir: resolve(__dirname, "public"),
  resolve: {
    alias: {
      "@": resolve(__dirname, "src"),
      ...reactAlias,
    },
    dedupe: ["react", "react-dom"],
  },
  esbuild: { jsx: "automatic" },
  // The WAM SDK sends its audio-thread classes over as text (src/ui/wam.ts). Pre-bundled, their static fields become
  // helper calls that text doesn't carry, and a web plugin never starts: it's served as it is.
  optimizeDeps: { exclude: ["@webaudiomodules/sdk"] },
  build: {
    outDir: resolve(__dirname, "dist/desktop"),
    emptyOutDir: true,
    sourcemap: true,
    target: "esnext",
    rollupOptions: { input: pageInputs(__dirname), onwarn(w, warn) { if (w.code === "MODULE_LEVEL_DIRECTIVE") return; warn(w); } },
  },
});
