// A plain SPA build of the desktop entry (as auto-rig's): server-only modules become stubs and
// "use server" actions become host proxies via the .rustybuns/vite plugin.
import { defineConfig } from "vite";
import { resolve } from "node:path";
import { rustybuns } from "./.rustybuns/vite.ts";

export default defineConfig({
  plugins: [rustybuns()],
  root: resolve(import.meta.dirname, "packages/desktop"),
  publicDir: resolve(import.meta.dirname, "public"),
  // The face worker calls the host's face action itself (src/faces/face-worker.ts), so workers get the proxies too.
  worker: { format: "es", plugins: () => [rustybuns()] },
  build: { outDir: resolve(import.meta.dirname, "dist/desktop"), emptyOutDir: true, sourcemap: true, target: "esnext" },
});
