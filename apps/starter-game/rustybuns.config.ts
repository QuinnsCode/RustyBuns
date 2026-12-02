import { defineConfig } from "@rustybuns/cli/config";

export default defineConfig({
  name: "starter-game",
  source: { dir: "src", aliases: {} },
  // On the web the game is its built page as static assets, no Worker code: an edge target is what a codeSplitter
  // preview deploy (and `rustybuns deploy`) ships, so a new game previews from its first commit (#6816).
  worker: { assets: "dist/ui", build: "bun run build", notFoundHandling: "single-page-application", compatibilityDate: "2026-09-01", compatibilityFlags: [] },
  bindings: {},
  targets: {
    edge: { provider: "cloudflare" },
    desktop: { mode: "spa", clientBuild: "bun run build", clientDir: "dist/ui", world: false, window: "app" },
  },
});
