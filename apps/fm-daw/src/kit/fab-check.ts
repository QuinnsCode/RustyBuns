// What scripts/pcb.ts found when it last routed a shipped board (a q-*.tsx pedal or a wall-*.tsx module), kept beside
// its fab files as circuits/<board>/checks.json, so a test can say a board still routes and passes DRC without
// spending minutes routing it. `inputs` hashes the board's file and every local file it imports (q-box.tsx,
// wall-kit.tsx, wall-panels.ts ...); `core` is the tscircuit that routed it. Change either and the record is stale
// until `bun scripts/pcb.ts <board>` runs again, and that exits 1 on any routing, DRC, via or decoupling error.
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { arr, int, obj, str, type Of } from "@rustybuns/util/guard";

export const FabCheck = obj({
  inputs: str(64, { re: /^[0-9a-f]{64}$/ }),
  core: str(40),
  errors: arr(str(2000), 1000),
  parts: int(0, 10_000),
  traces: int(0, 100_000),
  vias: int(0, 100_000),
});
export type FabCheck = Of<typeof FabCheck>;

const APP = join(import.meta.dir, "..", "..");
export const CIRCUITS = join(APP, "circuits");

/** The shipped boards: every q-*.tsx and wall-*.tsx but the shared box, kit and panel. */
export function shippedBoards(names: readonly string[]): string[] {
  const shared = new Set(["q-box", "wall-kit", "wall-panel"]);
  return names.flatMap((f) => {
    const id = f.slice(0, -4);
    return /^(q|wall)-.*\.tsx$/.test(f) && !shared.has(id) ? [id] : [];
  }).sort();
}

/** The tscircuit core that routes the boards (its package.json version). */
export function coreVersion(): string {
  const json: unknown = JSON.parse(readFileSync(join(APP, "node_modules", "@tscircuit", "core", "package.json"), "utf8"));
  return obj({ version: str(40) })(json).version;
}

/** A board's file and every relative import under it (and a module's front panel board), read in a fixed order and hashed. */
export function boardInputs(id: string): string {
  const queue = [join(CIRCUITS, `${id}.tsx`), ...(id.startsWith("wall-") ? [join(CIRCUITS, "wall-panel.tsx")] : [])];
  const seen = new Set<string>(), t = new Bun.Transpiler({ loader: "tsx" });
  while (queue.length) {
    const file = queue.shift()!;
    if (seen.has(file)) continue;
    seen.add(file);
    for (const i of t.scanImports(readFileSync(file, "utf8"))) {
      if (!i.path.startsWith(".")) continue;
      const to = resolve(dirname(file), i.path);
      if (existsSync(to)) queue.push(to);
    }
  }
  return hashFiles([...seen].map((f) => [f.slice(APP.length), readFileSync(f, "utf8")]));
}

/** One hash of source files (their path in the app, their text), the same on every OS: Windows' backslashes and CRLF count as / and LF. */
export function hashFiles(files: readonly (readonly [path: string, text: string])[]): string {
  const h = createHash("sha256"), text = new Map(files.map(([p, t]) => [p.replaceAll("\\", "/"), t.replaceAll("\r\n", "\n")]));
  for (const p of [...text.keys()].sort()) h.update(`${p}\n`).update(text.get(p)!).update("\n");
  return h.digest("hex");
}
