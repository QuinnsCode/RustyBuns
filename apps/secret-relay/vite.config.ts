import { defineConfig, type Plugin } from "vite";
import { makeApp } from "./src/app.ts";

// In dev, the Worker's own routes answer inside Vite, so the page and `bun run probe secret-relay` need one server.
function worker(): Plugin {
  const app = makeApp();
  return {
    name: "secret-relay-worker",
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!/^\/(api\/|board\.json)/.test(req.url ?? "")) return next();
        const url = `http://${req.headers.host ?? "localhost"}${req.url ?? "/"}`;
        const out = await app(new Request(url, { method: req.method })).catch((e: unknown) => new Response(String(e), { status: 500 }));
        if (!out) return next();
        res.statusCode = out.status;
        out.headers.forEach((v, k) => res.setHeader(k, v));
        res.end(await out.text());
      });
    },
  };
}

export default defineConfig({
  plugins: [worker()],
  build: { outDir: "dist/ui", emptyOutDir: true, target: "esnext" },
});
