import { defineConfig } from "vite";
import { redwood } from "rwsdk/vite";
import { cloudflare } from "@cloudflare/vite-plugin";

export default defineConfig({
  plugins: [cloudflare({ viteEnvironment: { name: "worker" } }), redwood()],
  // Server-rendered pages and forms. rwsdk's client build still needs src/client.tsx (a stub, never loaded by the pages).
});
