import { defineConfig } from "vite";
import { firstScreen } from "@rustybuns/util/copy";

export default defineConfig({
  // index.html's words come from content/first-screen.json (`bun run screens` edits them).
  plugins: [firstScreen()],
  // Libraries in their own file: after a deploy, a returning visitor downloads only the app code that changed.
  build: { outDir: "dist/ui", emptyOutDir: true, target: "esnext", rolldownOptions: { output: { codeSplitting: { groups: [{ name: "vendor", test: /node_modules/ }] } } } },
  worker: { format: "es" },
});
