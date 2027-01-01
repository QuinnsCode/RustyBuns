import { defineConfig, type Plugin } from "vite";
import { PORTS } from "../../packages/util/src/ports.ts";
import { api } from "./src/disk.ts";

/** The dev server serves the page and the muck on your disk. A build has no disk, so its page shows the sample muck. */
const muck = (): Plugin => ({
  name: "muck",
  configureServer(server) {
    server.middlewares.use((req, res, next) => {
      if (!req.url?.startsWith("/api/")) return next();
      const chunks: Buffer[] = [];
      let size = 0;
      req.on("data", (c: Buffer) => { size += c.length; if (size > 64_000) req.destroy(); else chunks.push(c); });
      req.on("end", () => {
        const headers = new Headers();
        for (const k of ["host", "origin", "content-type"]) { const v = req.headers[k]; if (typeof v === "string") headers.set(k, v); }
        const body = req.method === "POST" ? { body: Buffer.concat(chunks) } : {};
        api(new Request(`http://muck.local${req.url}`, { method: req.method ?? "GET", headers, ...body })).then(async (out) => {
          if (!out) return next();
          res.statusCode = out.status;
          out.headers.forEach((v, k) => res.setHeader(k, v));
          res.end(await out.text());
        }, next);
      });
    });
  },
});

export default defineConfig({
  plugins: [muck()],
  base: "./",
  server: { host: "127.0.0.1", port: PORTS.muck },
  build: { outDir: "dist/ui", emptyOutDir: true, target: "esnext", assetsInlineLimit: 100_000 },
});
