import { defineConfig } from "@rustybuns/cli/config";

// One Worker, two places. On Cloudflare it's the editor plus the free Pacing sketch engine. In the desktop app
// it's the same Worker on Bun, so it can also reach a voice model running on this computer (VoxCPM2 through
// scripts/voxcpm_bridge.py). The page never talks to a model: it asks /api/engines what there is and sends
// text to /api/render. A new model is one file in src/engines and a line in src/engines/index.ts.
//
// No secrets and no storage: nothing needs varlock or 1Password. Scripts and takes stay in the page.
export default defineConfig({
  name: "voxmodel",
  worker: {
    main: "src/worker.tsx",
    builtMain: "dist/worker/index.js",
    assets: "dist/client",
    compatibilityDate: "2026-09-01",
    compatibilityFlags: ["nodejs_compat"],
    build: "bun run build",
  },
  bindings: {
    // Where the VoxCPM2 bridge listens. Empty means http://127.0.0.1:8808, which only the desktop app can reach.
    VOXCPM_URL: { type: "var", value: "" },
  },
  targets: {
    edge: { provider: "cloudflare", adopt: true, workerName: "voxmodel" },
    desktop: { mode: "worker", window: "app", dataDir: "~/.voxmodel" },
  },
});
