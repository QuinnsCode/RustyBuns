// Plain browser build for the Cloudflare assets. There is no desktop host at the
// edge, so the "use server" scene actions become proxies that fail and the page
// shows an empty room list. .rustybuns/vite.ts comes from `rustybuns boundary`.
import { defineConfig } from "vite";
import { rustybuns } from "./.rustybuns/vite.ts";

export default defineConfig({
  plugins: [rustybuns()],
  esbuild: { jsx: "automatic" },
  // Libraries in their own file: after a deploy, a returning visitor downloads only the app code that changed.
  build: { target: "esnext", sourcemap: true, rolldownOptions: { output: { codeSplitting: { groups: [{ name: "vendor", test: /node_modules/ }] } } } },
});
