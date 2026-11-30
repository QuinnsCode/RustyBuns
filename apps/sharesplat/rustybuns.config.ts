import { defineConfig } from "@rustybuns/cli/config";

export default defineConfig({
  name: "sharesplat",
  source: { dir: "src", aliases: {} },
  // eqosys's public keys over a service binding when it is deployed beside this app, else over the internet.
  bindings: { EQOSYS: { type: "service", app: "eqosys", optional: true } },
  targets: {
    desktop: { mode: "spa", clientBuild: "bun run build", clientDir: "dist/ui", world: false, window: "app" },
  },
});
