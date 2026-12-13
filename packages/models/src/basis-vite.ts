// A Vite plugin that serves three's Basis transcoder at /basis/ (TRANSCODER in ./glb.ts), which KTX2Loader fetches to
// read baked GLBs' KTX2 textures (`bun run bake`). The dev server answers from three's own copy and a build writes it into
// the output, so no app keeps a copy in public/. Typed by shape, not by Vite's types, so this package needs no Vite.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const FILES = { "basis_transcoder.js": "text/javascript", "basis_transcoder.wasm": "application/wasm" } as const;
type Name = keyof typeof FILES;
const isName = (n: string): n is Name => n in FILES;
const read = (name: Name) => readFileSync(fileURLToPath(import.meta.resolve(`three/examples/jsm/libs/basis/${name}`)));

type Res = { setHeader(k: string, v: string): void; end(b: Uint8Array): void };
type Server = { middlewares: { use(fn: (req: { url?: string }, res: Res, next: () => void) => void): void } };
type Emit = { emitFile(f: { type: "asset"; fileName: string; source: Uint8Array }): string };

export function basisTranscoder(dir = "basis") {
  return {
    name: "basis-transcoder",
    configureServer(server: Server) {
      server.middlewares.use((req, res, next) => {
        const name = req.url?.split("?")[0]?.match(new RegExp(`^/${dir}/([\\w.]+)$`))?.[1];
        if (!name || !isName(name)) return next();
        res.setHeader("Content-Type", FILES[name]);
        res.end(read(name));
      });
    },
    generateBundle(this: Emit) {
      for (const name of Object.keys(FILES).filter(isName)) this.emitFile({ type: "asset", fileName: `${dir}/${name}`, source: read(name) });
    },
  };
}
