import { readFileSync, existsSync, statSync } from "node:fs";
import { extname, join, normalize, resolve } from "node:path";
import { defineConfig, type Plugin, type ViteDevServer } from "vite";
import type { SceneStage } from "@rustybuns/util/lab/shotlist";
import { api } from "./src/server.ts";

const APPS = resolve(import.meta.dirname, "..");
const TYPES: Record<string, string> = { ".glb": "model/gltf-binary", ".woff2": "font/woff2", ".png": "image/png", ".jpg": "image/jpeg", ".ktx2": "image/ktx2", ".json": "application/json" };

/** A file under `root` for `rel`, never above it. */
const under = (root: string, rel: string): string | null => {
  const file = normalize(join(root, decodeURIComponent(rel)));
  return file.startsWith(root + "/") && existsSync(file) && statSync(file).isFile() ? file : null;
};

/** Stage's dev server: the scene files (src/server.ts), each game's public/ at /game/<app>/ (its GLBs) and the house
 *  fonts from fm-daw. Stage edits files on your disk, so it runs on the dev server only. */
function studio(): Plugin {
  return {
    name: "stage-studio",
    configureServer(server: ViteDevServer) {
      const story = async (app: string): Promise<SceneStage | null> => {
        const file = join(APPS, app, "src/story/anchors.ts");
        if (!existsSync(file)) return null;
        const mod: { STORY?: SceneStage } = await server.ssrLoadModule(file);
        return mod.STORY ?? null;
      };
      server.middlewares.use((req, res, next) => {
        const url = req.url ?? "/";
        const path = url.split("?")[0] ?? "/";
        const asset = path.startsWith("/game/") ? (() => { const [, , app = "", ...rest] = path.split("/"); return /^[a-z0-9-]+$/.test(app) ? under(join(APPS, app, "public"), rest.join("/")) : null; })()
          : path.startsWith("/fonts/") ? under(join(APPS, "fm-daw/public/fonts"), path.slice(7)) : null;
        if (asset) { res.setHeader("content-type", TYPES[extname(asset)] ?? "application/octet-stream"); res.end(readFileSync(asset)); return; }
        if (path.startsWith("/game/")) { res.statusCode = 404; res.end(); return; }
        if (!path.startsWith("/api/")) return next();
        const chunks: Buffer[] = [];
        req.on("data", (c: Buffer) => chunks.push(c));
        req.on("end", () => {
          const body = chunks.length ? Buffer.concat(chunks) : undefined;
          const request = new Request(`http://stage.local${url}`, { method: req.method ?? "GET", ...(body && req.method !== "GET" ? { body } : {}) });
          api(request, { apps: APPS, story }).then(async (out) => {
            if (!out) return next();
            res.statusCode = out.status;
            out.headers.forEach((v, k) => res.setHeader(k, v));
            res.end(Buffer.from(await out.arrayBuffer()));
          }, next);
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [studio()],
  // Each game's story files are read from its own folder (src/games.ts).
  server: { fs: { allow: [APPS, resolve(import.meta.dirname, "../../packages"), resolve(import.meta.dirname, "../../node_modules")] } },
  build: { outDir: "dist/ui", emptyOutDir: true, target: "esnext" },
});
