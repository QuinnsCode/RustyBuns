// Generates the desktop package from inference + boundary analysis.
// Nothing here edits src/. Everything lands in packages/desktop (yours to keep)
// or .rustybuns (regenerated every build).

import { mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join, relative, dirname } from "node:path";

import type { Inferred } from "./infer.ts";
import { plan, type ModuleInfo } from "./boundary.ts";

/** Vite reports module ids with forward slashes on every OS; Windows join() uses backslashes. */
const posix = (p: string) => p.replace(/\\/g, "/");

export interface ScaffoldOut { written: string[]; skipped: string[] }

async function writeOnce(path: string, text: string, out: ScaffoldOut, force = false) {
  if (!force && existsSync(path)) { out.skipped.push(path); return; }
  await mkdir(dirname(path), { recursive: true });
  await Bun.write(path, text);
  out.written.push(path);
}

/** Regenerated every build: stubs, action proxies, host action table, aliases. */
/** Minimal glob: ** = any path, * = within a segment. Enough for module paths. */
export function globToRegExp(g: string): RegExp {
  const re = g
    .replace(/[.+^${}()|[\]\\]/g, "\\$&")
    .replace(/\*\*\//g, "\u0000")      // **/  -> any dirs (or none)
    .replace(/\*\*/g, "\u0001")         // **   -> anything
    .replace(/\*/g, "[^/]*")            // *    -> within a segment
    .replace(/\u0000/g, "(?:.*/)?")
    .replace(/\u0001/g, ".*");
  return new RegExp(`^${re}$`);
}

export function selectActions(actions: ModuleInfo[], sel?: { include?: string[]; exclude?: string[] }) {
  const inc = sel?.include?.map(globToRegExp);
  const exc = sel?.exclude?.map(globToRegExp) ?? [];
  const on: ModuleInfo[] = [], off: ModuleInfo[] = [];
  for (const m of actions) {
    const ok = (!inc || inc.some((r) => r.test(m.file))) && !exc.some((r) => r.test(m.file));
    (ok ? on : off).push(m);
  }
  return { on, off };
}

export async function generateBoundaryFiles(root: string, inf: Inferred, modules: ModuleInfo[], opts: { actions?: { include?: string[]; exclude?: string[] } } = {}): Promise<ScaffoldOut> {
  const out: ScaffoldOut = { written: [], skipped: [] };
  const p = plan(modules);
  const { on: hostActions, off: offActions } = selectActions(p.actions, opts.actions);
  const gen = join(root, ".rustybuns");

  // 1. server-only specifiers -> one stub module. Everything is a Proxy that
  //    returns undefined/noop, so an accidental call is visible, not a crash.
  await writeOnce(join(gen, "stubs.ts"), `// GENERATED: server-only modules aliased away in the desktop client bundle.
// A server component that reaches one of these on the desktop gets undefined.
// If you need the real thing, make it a "use server" action: those run on the host.
const noop = new Proxy(function () {}, {
  get: (_t, k) => (k === "then" ? undefined : k === Symbol.toPrimitive ? () => "" : noop),
  apply: () => undefined,
  construct: () => noop,
}) as any;
export default noop;
export const db = noop, prisma = noop, auth = noop, requestInfo = { ctx: { user: { id: "local", name: "local" } }, request: null, headers: new Headers() };
export const env = new Proxy({}, { get: () => noop });
export class DurableObject { constructor(public ctx: any, public env: any) {} }
`, out, true);

  // 2. action proxies: same export names. Included -> POST to the host.
  //    Excluded -> reject locally; the host never imports the module.
  for (const m of p.actions) {
    const id = m.file.replace(/[^\w]+/g, "_");
    const on = hostActions.includes(m);
    const body = [`// GENERATED proxy for ${m.file}: ${on ? '"use server" runs on the Bun host.' : "excluded on desktop (rustybuns.config.ts -> desktop.actions)."}`,
      `import { callAction, unavailable } from "@rustybuns/shell-bun/client";`,
      ...m.exports.map((fn) => on
        ? `export const ${fn} = (...args: unknown[]) => callAction(${JSON.stringify(m.file)}, ${JSON.stringify(fn)}, args);`
        : `export const ${fn} = (..._args: unknown[]) => unavailable(${JSON.stringify(m.file)}, ${JSON.stringify(fn)});`)].join("\n") + "\n";
    await writeOnce(join(gen, "actions", id + ".ts"), body, out, true);
  }

  // 3. host action table: imports the REAL modules, keyed by file#fn.
  const tbl = [`// GENERATED: the host's action table. Real modules, real sqlite underneath.`,
    ...(offActions.length ? [`// excluded on desktop: ${offActions.map((m) => m.file).join(", ")}`] : []),
    ...hostActions.map((m, i) => `import * as a${i} from ${JSON.stringify(relative(gen, join(root, m.file)).replace(/\\/g, "/").replace(/^(?!\.)/, "./"))};`),
    `export const actions: Record<string, Record<string, (...a: any[]) => unknown>> = {`,
    ...hostActions.map((m, i) => `  ${JSON.stringify(m.file)}: a${i} as any,`),
    `};`].join("\n") + "\n";
  await writeOnce(join(gen, "actions.ts"), tbl, out, true);

  // 4. one stub module per server-only specifier, exporting exactly the names
  //    the app imports from it (ESM can't fake arbitrary named exports).
  const stubFiles: Record<string, string> = {};
  const known: Record<string, string[]> = { "rwsdk/worker": ["requestInfo", "env", "waitUntil", "defineApp", "route", "render", "prefix"], "cloudflare:workers": ["env", "DurableObject", "WorkerEntrypoint"] };
  const specs = new Set([...p.stubSpecifiers, "rwsdk/worker", "cloudflare:workers"]);
  for (const spec of specs) {
    const names = new Set([...(p.stubNames[spec] ?? []), ...(known[spec] ?? [])]);
    const file = `stubs/${spec.replace(/[^\w]+/g, "_")}.ts`;
    stubFiles[spec] = "./.rustybuns/" + file;
    await writeOnce(join(gen, file), [`// GENERATED stub for ${JSON.stringify(spec)} in the desktop client bundle.`,
      `import noop, * as base from "../stubs.ts";`, `export default noop;`,
      ...[...names].map((n) => `export const ${n} = (base as any)[${JSON.stringify(n)}] ?? noop;`)].join("\n") + "\n", out, true);
  }

  // 5. the vite plugin: stub specifiers, and swap action modules for proxies by RESOLVED path
  const actionMap = Object.fromEntries(p.actions.map((m) => [posix(join(root, m.file)), posix(join(gen, "actions", m.file.replace(/[^\w]+/g, "_") + ".ts"))]));
  await writeOnce(join(gen, "vite.ts"), `// GENERATED vite plugin: the desktop client's view of the server boundary.
import type { Plugin } from "vite";
const stubs: Record<string, string> = ${JSON.stringify(Object.fromEntries(Object.entries(stubFiles).map(([k, v]) => [k, posix(join(root, v.replace("./", "")))])), null, 2)};
const actions: Record<string, string> = ${JSON.stringify(actionMap, null, 2)};
export function rustybuns(): Plugin {
  return {
    name: "rustybuns-boundary",
    enforce: "pre",
    async resolveId(source, importer, opts) {
      if (stubs[source]) return stubs[source];
      const r = await this.resolve(source, importer, { ...opts, skipSelf: true });
      const id = r?.id.replace(/\\\\/g, "/");
      if (id && actions[id]) return actions[id];
      return r;
    },
  };
}
`, out, true);
  return out;
}

/**
 * A client-only SPA's vite config with the boundary plugin first in `plugins` (#4815), so a page that imports a
 * "use server" module gets the host proxy, not the module and its node:fs. `from` is the import path to
 * .rustybuns/vite.ts from the config. The same text when it already loads it; null when there is no
 * `defineConfig({` or `plugins: [` to put it in (init then prints the two lines to add).
 */
export function wireBoundaryPlugin(src: string, from: string): string | null {
  if (/\.rustybuns\/vite(\.ts)?["']/.test(src)) return src;
  const body = /plugins\s*:\s*\[/.test(src) ? src.replace(/plugins\s*:\s*\[/, (m) => `${m}rustybuns(), `)
    : /defineConfig\(\s*\{/.test(src) ? src.replace(/defineConfig\(\s*\{/, (m) => `${m} plugins: [rustybuns()],`) : null;
  if (body === null) return null;
  const line = `import { rustybuns } from ${JSON.stringify(from)};\n`;
  // After the last top-level import, so it reads with the others.
  const imports = [...body.matchAll(/^import[^;]*?from\s*["'][^"']+["'];?[^\n]*\n/gm)];
  const last = imports.at(-1);
  if (!last) return line + body;
  const at = last.index! + last[0].length;
  return body.slice(0, at) + line + body.slice(at);
}

/** "--entry ./src/App.tsx#App": the part after # is a named export; without it, the default export. */
export function entryName(entry: string): string { return entry.split("#")[1] || "App"; }

/** The import line for main.tsx, which lives in `dir`, so the path is made relative to it. */
export function entryImport(root: string, dir: string, entry: string): string {
  const [file, named] = entry.split("#");
  let spec = file;
  if (file.startsWith(".")) {
    spec = relative(dir, join(root, file)).split("\\").join("/");
    if (!spec.startsWith(".")) spec = "./" + spec;
  }
  return named ? `import { ${named} } from ${JSON.stringify(spec)};` : `import App from ${JSON.stringify(spec)};`;
}

/** Written once: the developer owns these afterwards. */
export async function scaffoldDesktopPackage(root: string, inf: Inferred, opts: { dir?: string; entryComponent?: string; aliases?: Record<string, string> } = {}): Promise<ScaffoldOut> {
  const out: ScaffoldOut = { written: [], skipped: [] };
  const dir = join(root, opts.dir ?? "packages/desktop");
  const appAliases = opts.aliases ?? { "@": inf.srcDir, ...inf.aliases };
  const hasApp = !!opts.entryComponent;

  await writeOnce(join(dir, "package.json"), JSON.stringify({
    name: "@app/desktop", private: true, type: "module",
    // declared here so strict package managers (pnpm) resolve one React; world.ts imports util/room
    dependencies: { "@rustybuns/util": "^0.1.12", react: "^19.0.0", "react-dom": "^19.0.0" },
  }, null, 2) + "\n", out);

  await writeOnce(join(dir, "index.html"), `<!doctype html>
<html lang="en"><head><meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<title>${inf.name}</title>
<style>html,body,#root{margin:0;height:100%;background:#0b0e0c}</style>
</head><body><div id="root"></div><script type="module" src="./main.tsx"></script></body></html>
`, out);

  await writeOnce(join(dir, "main.tsx"), hasApp ? `// Desktop entry. Mounts below the RSC boundary; the host vouches identity at /ws.
// StrictMode omitted on purpose: its double-mount opens two sockets in a shipped binary.
import { createRoot } from "react-dom/client";
import { Suspense } from "react";
${entryImport(root, dir, opts.entryComponent!)}

createRoot(document.getElementById("root")!).render(
  <Suspense fallback={null}><${entryName(opts.entryComponent!)} netPath="/ws" /></Suspense>,
);
` : `// Desktop entry. No app component was pointed at yet, so this renders the
// Rusty Buns intro page: it proves the host, the world socket, storage and
// version. Replace the import with your own component when ready.
import { createRoot } from "react-dom/client";
import { Intro } from "@rustybuns/shell-bun/intro";
createRoot(document.getElementById("root")!).render(<Intro />);
`, out);

  await writeOnce(join(dir, "world.ts"), `// The world: a class with a Durable Object's shape and no base class.
// The host binds it in-process with sqlite storage and alarms; the same class
// (plus \`extends DurableObject\`) is your Cloudflare shell.
import { Sockets, type RoomCtx, type RoomSocket } from "@rustybuns/util/room";

/** The part of a DurableObjectState this world uses. */
interface Ctx extends RoomCtx {
  blockConcurrencyWhile(f: () => Promise<void>): Promise<void>;
  storage: { get<T>(key: string): Promise<T | undefined>; put(key: string, value: unknown): Promise<void> };
}
/** What each socket carries through hibernation. */
interface Who { userId: string; name: string | null }
type Out = { t: "hello"; userId: string; boots: number; sockets: number } | { t: "echo"; m: string };

export default class World {
  private boots = 0;
  private sockets: Sockets<Who, Out>;
  constructor(private ctx: Ctx, private env: unknown) {
    this.sockets = new Sockets(ctx);
    ctx.blockConcurrencyWhile(async () => {
      this.boots = ((await ctx.storage.get<number>("boots")) ?? 0) + 1;
      await ctx.storage.put("boots", this.boots);
    });
  }
  async fetch(request: Request): Promise<Response> {
    if (request.headers.get("Upgrade") !== "websocket") return new Response("websocket only", { status: 400 });
    const userId = request.headers.get("X-User-Id");
    if (!userId) return new Response("Unauthenticated", { status: 401 });
    const { server, response } = this.sockets.upgrade({ userId, name: request.headers.get("X-User-Name") });
    this.sockets.send(server, { t: "hello", userId, boots: this.boots, sockets: this.ctx.getWebSockets().length });
    return response;
  }
  webSocketMessage(_ws: RoomSocket, m: string | ArrayBuffer) {
    if (typeof m === "string") this.sockets.broadcast({ t: "echo", m });
    else for (const s of this.sockets.open()) s.send(m);
  }
  webSocketClose() {}
}
`, out);

  await writeOnce(join(root, "vite.desktop.config.ts"), `// GENERATED ONCE by rustybuns; yours now. A plain SPA build of the desktop entry:
// no rwsdk/cloudflare plugins (they emit a Worker, not an index.html).
// Server-only modules become stubs and "use server" actions become host proxies
// via the .rustybuns/vite plugin, regenerated on every \`rustybuns build desktop\`.
import { defineConfig } from "vite";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { rustybuns } from "./.rustybuns/vite.ts";

const req = createRequire(resolve(import.meta.dirname, ${JSON.stringify((opts.dir ?? "packages/desktop") + "/package.json")}));
const reactAlias = {
  react: resolve(req.resolve("react"), ".."),
  "react-dom": resolve(req.resolve("react-dom"), ".."),
  "react/jsx-runtime": req.resolve("react/jsx-runtime"),
};
export default defineConfig({
  plugins: [rustybuns()],
  root: resolve(import.meta.dirname, ${JSON.stringify(opts.dir ?? "packages/desktop")}),
  publicDir: resolve(import.meta.dirname, "public"),
  resolve: {
    alias: {
${Object.entries(appAliases).map(([a, d]) => `      ${JSON.stringify(a)}: resolve(import.meta.dirname, ${JSON.stringify(d)}),`).join("\n")}
      ...reactAlias,
    },
    dedupe: ["react", "react-dom"${inf.hasThree ? ', "three"' : ""}],
  },
  esbuild: { jsx: "automatic" },
  build: {
    outDir: resolve(import.meta.dirname, "dist/desktop"),
    emptyOutDir: true,
    sourcemap: true,
    target: "esnext",
    rollupOptions: { onwarn(w, warn) { if (w.code === "MODULE_LEVEL_DIRECTIVE") return; warn(w); } },
  },
});
`, out);
  return out;
}
