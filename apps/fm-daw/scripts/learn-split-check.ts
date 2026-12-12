// Checks a production build keeps Learn split (#7441, #7456): each lesson's text in a chunk of its own, loaded only when
// /learn.html asks for it, and none of it in what any page loads up front or in the Worker. `bun run build` runs it last.
//   bun scripts/learn-split-check.ts             check dist/client and a bundle of src/worker.ts
//   bun scripts/learn-split-check.ts <dir>       check another vite outDir
//   bun scripts/learn-split-check.ts --no-worker skip the Worker bundle
// A lesson is found by one sentence of its own text (a long plain string in its file that src/learn/heads.ts doesn't
// carry). Up front means each page's entry script and its modulepreload links, as the built HTML lists them.
// Fails (exit 1) when a lesson has no chunk of its own, shares one with another lesson, or its text is up front or in
// the Worker. If it does, see #7456 for what each failure means and when to revert #7451.
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { help } from "../../../scripts/help.ts";

const APP = join(import.meta.dir, "..");
const HEADS = join(APP, "src/learn/heads.ts");

/** Each lesson body file heads.ts loads, with one sentence that only its text has. */
export function lessonMarks(heads = readFileSync(HEADS, "utf8")): { file: string; mark: string }[] {
  const files = [...heads.matchAll(/import\("\.\/([^"]+\.ts)"\)/g)].map((m) => m[1]);
  return files.map((file) => {
    // Transpiled first, so a quote in a comment is never the mark: the minifier drops comments.
    const src = new Bun.Transpiler({ loader: "ts" }).transformSync(readFileSync(join(APP, "src/learn", file), "utf8"));
    // Plain words only: a minifier may change quotes and escapes, never letters, spaces, commas or full stops.
    const strings = [...src.matchAll(/"((?:\\.|[^"\\\n])*)"|`((?:\\.|[^`\\])*)`/g)].map((m) => m[1] ?? m[2]);
    const runs = strings.flatMap((s) => s.match(/[A-Za-z][A-Za-z ,.]{39,}/g) ?? []).map((r) => r.trim());
    const mark = runs.find((r) => r.length >= 40 && !heads.includes(r));
    if (!mark) throw new Error(`src/learn/${file}: no long plain sentence to look for`);
    return { file, mark };
  });
}

/** What each built page loads up front: its module scripts and modulepreload links, as asset paths. */
export function upFront(html: string): string[] {
  const tags = [...html.matchAll(/<(script|link)\b[^>]*>/g)].map((m) => m[0]);
  return tags.flatMap((t) => {
    const wanted = t.startsWith("<script") ? /type="module"/.test(t) : /rel="modulepreload"/.test(t);
    const p = wanted ? /(?:src|href)="\/?([^"]+\.js)"/.exec(t)?.[1] : undefined;
    return p ? [p] : [];
  });
}

export interface Found { problems: string[]; chunks: number }

/** The problems in a built client folder (and, given, a Worker bundle's text). */
export function check(dist: string, marks: { file: string; mark: string }[], worker?: string): Found {
  const js = new Map<string, string>();
  const walk = (dir: string): void => {
    for (const e of readdirSync(dir, { withFileTypes: true })) {
      const p = join(dir, e.name);
      if (e.isDirectory()) walk(p);
      else if (e.name.endsWith(".js")) js.set(relative(dist, p), readFileSync(p, "utf8"));
    }
  };
  walk(dist);
  const pages = readdirSync(dist).filter((f) => f.endsWith(".html"));
  const eager = new Map<string, string[]>();
  for (const page of pages) for (const a of upFront(readFileSync(join(dist, page), "utf8"))) eager.set(a, [...(eager.get(a) ?? []), page]);

  const problems: string[] = [];
  if (!pages.length) problems.push(`${dist}: no built pages`);
  const owner = new Map<string, string>();
  for (const { file, mark } of marks) {
    const holders = [...js].flatMap(([p, text]) => (text.includes(mark) ? [p] : []));
    if (!holders.length) problems.push(`${file}: its text is in no chunk ("${mark.slice(0, 40)}...")`);
    for (const h of holders) {
      const pagesOf = eager.get(h);
      if (pagesOf) problems.push(`${file}: its text is in ${h}, which ${pagesOf.join(", ")} load${pagesOf.length > 1 ? "" : "s"} up front`);
      const other = owner.get(h);
      if (other) problems.push(`${file}: shares ${h} with ${other}, not a chunk of its own`);
      else owner.set(h, file);
    }
    if (worker?.includes(mark)) problems.push(`${file}: its text is in the Worker bundle`);
  }
  return { problems, chunks: owner.size };
}

/** src/worker.ts bundled as the deploy bundles it (the Worker's own imports, Cloudflare's and Node's left out). */
export async function workerText(): Promise<string> {
  const out = await Bun.build({ entrypoints: [join(APP, "src/worker.ts")], target: "browser", format: "esm", external: ["cloudflare:*", "node:*"] });
  if (!out.success) throw new Error(`src/worker.ts did not bundle:\n${out.logs.join("\n")}`);
  return (await Promise.all(out.outputs.map((o) => o.text()))).join("\n");
}

if (import.meta.main) {
  help(import.meta.path);
  const args = process.argv.slice(2);
  const dist = resolve(APP, args.find((a) => !a.startsWith("--")) ?? "dist/client");
  const marks = lessonMarks();
  const worker = args.includes("--no-worker") ? undefined : await workerText();
  const { problems, chunks } = check(dist, marks, worker);
  if (problems.length) {
    console.error(`Learn split broken in the production build (#7456):\n  ${problems.join("\n  ")}`);
    process.exit(1);
  }
  console.log(`Learn split holds: ${marks.length} lessons in ${chunks} chunks of their own, none up front${worker === undefined ? "" : " or in the Worker"}.`);
}
