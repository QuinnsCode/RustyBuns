// The words of an app beside the screen each shows on, for `bun run flow`: which lines are a screen's, and a save that
// changes only those characters in the file they live in. A screen says where its words are written (`from`); lines.ts
// finds the lines.
import { statSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import ts from "typescript";
import type { AppFlow, Saved, Step, Word } from "../../packages/cms/src/flow-shapes.ts";
import { linesOf, written, type Line } from "./lines.ts";

/** The screen that holds every line no other screen asked for. */
export const UNPLACED = "unplaced";
interface At { file: string; line: Line; nth: number }

const glob = (g: string) => new RegExp(`^${g.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
/** `file` alone is all of it; `file#path` is that path and all under it, `file#path!` only itself (`*` for anything). */
const claims = (pattern: string) => {
  const res = pattern.endsWith("!") ? [glob(pattern.slice(0, -1))] : [glob(pattern), glob(`${pattern}${pattern.includes("#") ? "/" : "#"}*`)];
  return (a: At) => res.some((re) => re.test(`${a.file}#${a.line.path}`));
};

/** The words of the app in `root`: which screen each line is on, and a way to change one. */
export function script(root: string, steps: readonly Pick<Step, "id" | "from">[], { files: globs, skip = [] }: NonNullable<AppFlow["words"]> = { files: [] }) {
  const read = new Map<string, { at: number; lines: At[] }>();
  const files = () => [...new Set(globs.flatMap((g) => [...new Bun.Glob(g).scanSync(root)].sort()))];
  const linesIn = async (file: string): Promise<At[]> => {
    const at = statSync(join(root, file)).mtimeMs, had = read.get(file);
    if (had?.at === at) return had.lines;
    const nth = new Map<string, number>();
    const lines = linesOf(file, await Bun.file(join(root, file)).text()).map((line) => { const n = nth.get(line.path) ?? 0; nth.set(line.path, n + 1); return { file, line, nth: n }; });
    read.set(file, { at, lines });
    return lines;
  };
  const all = async () => (await Promise.all(files().map(linesIn))).flat();

  let known: { at: string; is: ReturnType<typeof place> } | undefined;
  /** `place`, once per change to the files: the page asks for many screens at a time. */
  const placed = () => {
    const at = files().map((f) => `${f} ${statSync(join(root, f)).mtimeMs}`).join("|");
    if (known?.at !== at) known = { at, is: place() };
    return known.is;
  };
  /** The lines on each screen, in the order its `from` asks for them; `rest` is what no screen asked for. */
  const place = async () => {
    const hidden = skip.flatMap((p) => (p.startsWith("rest:") ? [] : [claims(p)])), late = skip.flatMap((p) => (p.startsWith("rest:") ? [claims(p.slice(5))] : [])), free = new Set((await all()).filter((a) => !hidden.some((is) => is(a)))), out = new Map<string, At[]>();
    for (const s of steps) {
      const mine: At[] = [];
      for (const p of s.from ?? []) { const is = claims(p); for (const a of free) if (is(a)) { mine.push(a); free.delete(a); } }
      out.set(s.id, mine);
    }
    return { out, rest: [...free].filter((a) => !late.some((is) => is(a))) };
  };

  const label = (a: At) => {
    const p = a.line.path.split("/").filter((x) => x && !/^(?:content|says|lines|text|say)$/.test(x)).slice(-3).map((x) => (/^\d+$/.test(x) ? String(Number(x) + 1) : x.replace(/([a-z0-9])([A-Z])/g, "$1 $2").replace(/[_-]+/g, " ").toLowerCase()));
    const said = /(?:^|\/)(says|lines|text|say)(?:\/|$)/.exec(a.line.path)?.[1];
    return [a.file.replace(/^(?:content|src)\//, "").replace(/\.\w+$/, ""), ...p, ...(said === "say" ? ["you say"] : [])].join(" · ") + (a.line.inside ? " (fills a gap above)" : "");
  };
  const words = async (): Promise<Map<string, Word[]>> => {
    const { out, rest } = await placed(), same = new Map<string, number>();
    const shown = [...out.values(), rest];
    for (const a of shown.flat()) same.set(a.line.text, (same.get(a.line.text) ?? 0) + 1);
    const of = (list: At[]) => list.map((a): Word => ({ key: JSON.stringify([a.file, a.line.path, a.nth]), label: label(a), text: a.line.text, ...(a.line.inside && { inside: true }), twins: same.get(a.line.text)! - 1 }));
    return new Map([...[...out].map(([id, list]): [string, Word[]] => [id, of(list)]), [UNPLACED, of(rest)]]);
  };

  // one save at a time, so two never read the same file and write over each other
  let last: Promise<unknown> = Promise.resolve();
  const change = async (key: string, was: string, now: string, everywhere: boolean): Promise<Saved> => {
    const { out, rest } = await placed(), shown = [...out.values(), rest].flat();
    const one = shown.find((a) => JSON.stringify([a.file, a.line.path, a.nth]) === key);
    if (!one || one.line.text !== was) return { ok: false, no: "This line changed somewhere else since the page loaded. Copy your words and reload." };
    const next = new Map<string, string>(), edits = (everywhere ? shown.filter((a) => a.line.text === was) : [one]).sort((a, b) => b.line.start - a.line.start);
    for (const { file, line } of edits) {
      const w = written(line, now);
      if ("no" in w) return { ok: false, no: w.no };
      const src = next.get(file) ?? await Bun.file(join(root, file)).text();
      next.set(file, src.slice(0, line.start) + w.raw + src.slice(line.end));
    }
    for (const [file, src] of next) if (!sound(file, src)) return { ok: false, no: `Those words would break ${file}. Nothing was saved.` };
    for (const [file, src] of next) writeFileSync(join(root, file), src);
    return { ok: true, places: edits.length };
  };
  const save = (...edit: Parameters<typeof change>): Promise<Saved> => { const p = last.then(() => change(...edit)); last = p.catch(() => {}); return p; };
  return { words, save };
}

/** Whether the file still parses. */
function sound(file: string, src: string): boolean {
  if (file.endsWith(".html")) return true;
  if (file.endsWith(".json")) { try { JSON.parse(src); return true; } catch { return false; } }
  return !ts.transpileModule(src, { reportDiagnostics: true, compilerOptions: { target: ts.ScriptTarget.ESNext } }).diagnostics?.length;
}
