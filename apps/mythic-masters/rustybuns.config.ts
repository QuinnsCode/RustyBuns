import { defineConfig } from "@rustybuns/cli/config";

// The whole game runs in the page: fights, the world, the save. On the web the Worker serves the built page and, for a
// party walking the world together (#3663), routes /ws to one Region Durable Object per occupied region of a party
// (src/edge/worker.ts): it relays poses from memory, no storage and no timer, so it hibernates when nobody moves. A fight
// with a friend routes /duel to one Duel Durable Object per fight (src/edge/duel.ts), which relays the two players' inputs.
// The URL is mythic-masters.<subdomain>.workers.dev, the origin eqosys signs players in from (#2994).
export default defineConfig({
  name: "mythic-masters",
  source: { dir: "src", aliases: {} },
  worker: { main: "src/edge/worker.ts", assets: "dist/ui", compatibilityDate: "2026-09-01", compatibilityFlags: [], build: "bun run build" },
  bindings: {
    REGION: { type: "durable_object", className: "Region" },
    DUEL: { type: "durable_object", className: "Duel" },
    // The one event the whole game shares (src/edge/event.ts), and who may call it: eqosys account ids, commas between.
    // Read from OWNERS in the environment of the deploy; without it, nobody may.
    EVENT: { type: "durable_object", className: "LegendCall" },
    OWNERS: { type: "secret", optional: true },
    // eqosys's public keys over a service binding when it is deployed beside this app, else over the internet.
    EQOSYS: { type: "service", app: "eqosys", optional: true },
  },
  targets: {
    edge: { provider: "cloudflare", adopt: true, workerName: "mythic-masters" },
    desktop: { mode: "spa", clientBuild: "bun run build", clientDir: "dist/ui", world: false, window: "app" },
  },
});
