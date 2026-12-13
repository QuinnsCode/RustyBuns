// `cargo metadata --format-version 1` as a desktop app's licenses script reads it: one guard for
// the shape, and the third-party crates the native engine links. A reply of another shape lists none.
import { dirname } from "node:path";
import { arr, check, maybe, nul, obj, str, type Of } from "@rustybuns/shell-bun/guard";

const text = str(10_000, { min: 0 });
const many = <T>(g: (v: unknown) => T) => arr(g, 100_000, { drop: true });

const Pkg = obj({
  id: text, name: text, version: text, manifest_path: text,
  license: maybe(nul(text)), repository: maybe(nul(text)),
  targets: many(obj({ kind: many(text) })),
});
const Node = obj({ id: text, deps: many(obj({ pkg: text, dep_kinds: many(obj({ kind: nul(text) })) })) });

export const CargoMeta = obj({ packages: many(Pkg), workspace_members: many(text), resolve: obj({ nodes: many(Node) }) });
export type CargoMeta = Of<typeof CargoMeta>;

export interface Crate { name: string; version: string; license: string; source: string; dir: string }

/** The crates the workspace links at run time: proc-macros, their deps and build/dev-only deps left out, the workspace's own too. */
export function linkedCrates(json: unknown): Crate[] {
  const meta = check(CargoMeta, json);
  if (!meta) return [];
  const byId = new Map(meta.packages.map((p) => [p.id, p]));
  const nodes = new Map(meta.resolve.nodes.map((n) => [n.id, n]));
  const own = new Set(meta.workspace_members);
  const out: Crate[] = [];
  const queue = [...meta.workspace_members];
  const visited = new Set<string>();
  while (queue.length) {
    const id = queue.shift()!;
    if (visited.has(id)) continue;
    visited.add(id);
    const pkg = byId.get(id);
    if (!pkg || pkg.targets.some((t) => t.kind.includes("proc-macro"))) continue;
    if (!own.has(id)) out.push({ name: pkg.name, version: pkg.version, license: pkg.license ?? "UNKNOWN", source: pkg.repository ?? "", dir: dirname(pkg.manifest_path) });
    for (const dep of nodes.get(id)?.deps ?? []) if (dep.dep_kinds.some((k) => k.kind === null)) queue.push(dep.pkg);
  }
  return out;
}
