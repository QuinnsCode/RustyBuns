import { defineConfig } from "@rustybuns/cli/config";

// Solo runs in the page. Friends play together online by room code on the edge
// build (src/edge/worker.ts); the desktop world is the same match, run in-process.
export default defineConfig({
  name: "splat-spray",
  source: { dir: "src", aliases: {} },
  // eqosys's public keys over a service binding when it is deployed beside this app, else over the internet.
  bindings: { EQOSYS: { type: "service", app: "eqosys", optional: true } },
  targets: {
    desktop: {
      mode: "spa",
      clientBuild: "bun run build",
      clientDir: "dist/ui",
      world: "packages/desktop/world.ts",
      worldPath: "/ws",
      window: "app",
      // Scanned rooms live on the player's disk (the same folder Splat Rooms read), served where they are and never embedded.
      mounts: { "/scenes": "~/Documents/SplatRooms" },
    },
  },
});
