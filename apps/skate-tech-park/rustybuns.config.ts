import { defineConfig } from "@rustybuns/cli/config";

// The whole ride runs in the page, so the desktop build is the page in a window.
export default defineConfig({
  name: "skate-tech-park",
  source: { dir: "src", aliases: {} },
  // eqosys's public keys over a service binding when it is deployed beside this app, else over the internet.
  bindings: { EQOSYS: { type: "service", app: "eqosys", optional: true } },
  targets: {
    desktop: {
      mode: "spa",
      clientBuild: "bun run build",
      clientDir: "dist/ui",
      world: false,
      window: "app",
    },
  },
});
