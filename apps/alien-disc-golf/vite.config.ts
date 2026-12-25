import { defineConfig } from "vite";

export default defineConfig({
  // Libraries in their own file: after a deploy, a returning visitor downloads only the app code that changed.
  build: { outDir: "dist/ui", emptyOutDir: true, target: "esnext", chunkSizeWarningLimit: 1200, rolldownOptions: { output: { codeSplitting: { groups: [{ name: "vendor", test: /node_modules/ }] } } } },
  // Real wind: run `bunx wrangler dev` beside `bun run dev`, and the page's /api/wind reaches it.
  // Without it the page plays on a synthetic wind field and says so.
  server: { proxy: { "/api": "http://localhost:8787" } },
});
