import { defineConfig } from "vite";
import { firstScreen } from "@rustybuns/util/copy";

export default defineConfig({
  // index.html's words come from content/first-screen.json (`bun run screens` edits them).
  plugins: [firstScreen()],
  // Libraries in their own file: after a deploy, a returning visitor downloads only the app code that changed.
  build: { outDir: "dist/ui", emptyOutDir: true, target: "esnext", chunkSizeWarningLimit: 1500, rolldownOptions: { output: { codeSplitting: { groups: [{ name: "vendor", test: /node_modules/ }] } } } },
  // A battle in dev: `bun run battle` serves the world here.
  server: { proxy: { "/ws": { target: "ws://127.0.0.1:4180", ws: true } } },
});
