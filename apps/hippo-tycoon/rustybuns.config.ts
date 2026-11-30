import { defineConfig } from "@rustybuns/cli/config";
import { LAN_VERSION } from "./src/engine/wire.ts";

export default defineConfig({
  name: "hippo-tycoon",
  worker: {
    main: "src/edge.ts",             // alchemy bundles this itself (worker.ts + the bundled hippo_sim.wasm), no node deps
    assets: "dist/client",
    compatibilityDate: "2026-09-01",
    compatibilityFlags: [],
    build: "bun scripts/build-native.ts --optional && bunx vite build --outDir dist/client",
  },
  // The edge's World. The desktop runs the very same class in-process (desktop.world).
  bindings: {
    WORLD: { type: "durable_object", className: "World" },
    // eqosys's public keys over a service binding when it is deployed beside this app, else over the internet.
    EQOSYS: { type: "service", app: "eqosys", optional: true },
  },
  targets: {
    // The URL is hippo-tycoon.<subdomain>.workers.dev, the play link apps/playground/public/apps.json gets.
    edge: { provider: "cloudflare", adopt: true, workerName: "hippo-tycoon" },
    desktop: {
      mode: "spa",
      clientBuild: "bun scripts/build-native.ts --optional && bunx vite build --config vite.desktop.config.ts",
      clientDir: "dist/desktop",
      world: "packages/desktop/world.ts",
      worldPath: "/ws",
      window: "app",
      // LAN party: the host's page opens the lobby at runtime. Three guests + the host = four seats.
      // Guests must speak the same wire protocol (a browser page cannot know the host's build string).
      guests: { max: 3, version: LAN_VERSION },
    },
    // rustybuns build steam: this desktop host in an Electron window, one depot per OS (#2877).
    // 480 is Valve's Spacewar test app until Steamworks gives Hippo Tycoon its own (#2885).
    steam: { appId: 480, title: "Hippo Tycoon" },
  },
  source: { dir: "src", aliases: {} },
});
