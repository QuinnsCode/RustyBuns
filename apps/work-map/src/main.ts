// bun run map [--out file.json] [--no-issues]: map the repo's notes, app READMEs and open issues into work items.
// Everything runs on this machine: the model downloads once (23 MB) and no API is called, so a run costs nothing.
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { arr, check, int, obj, or, rec, str } from "@rustybuns/util/guard";
import { cacheDir, embedder, type Embedder } from "./embed.ts";
import { mapWork } from "./map.ts";
import { hash, type Doc } from "./static.ts";

const ROOT = resolve(import.meta.dir, "../../..");
const args = process.argv.slice(2);
const out = args.includes("--out") ? resolve(args[args.indexOf("--out") + 1] ?? "work-map.json") : resolve("work-map.json");

const Issue = obj({ number: int(1, 1e7), title: str(500), body: or(str(Infinity, { min: 0 }), ""), url: str(300) });
const Issues = arr(Issue, 1000);

function issues(): Doc[] {
  const raw: unknown = JSON.parse(execFileSync("gh", ["issue", "list", "--state", "open", "--limit", "300", "--json", "number,title,body,url"], { cwd: ROOT, encoding: "utf8", maxBuffer: 64 << 20 }));
  const list = check(Issues, raw);
  if (!list) throw new Error("gh issue list gave an unexpected shape");
  return list.map(i => ({ source: "issue", path: `#${i.number}`, title: i.title, text: i.body, url: i.url }));
}

const md = (path: string, source: Doc["source"]): Doc => {
  const text = readFileSync(path, "utf8");
  return { source, path: relative(ROOT, path), title: /^#\s+(.+)/m.exec(text)?.[1] ?? relative(ROOT, path), text };
};

const appDirs = readdirSync(join(ROOT, "apps")).filter(a => existsSync(join(ROOT, "apps", a, "README.md")));
const notes = readdirSync(join(ROOT, "notes")).filter(f => f.endsWith(".md")).map(f => md(join(ROOT, "notes", f), "note"));
const readmes = appDirs.map(a => md(join(ROOT, "apps", a, "README.md"), "readme"));
const docs = [...notes, ...readmes, ...(args.includes("--no-issues") ? [] : issues())];

// An app's topic is its README's first lines: the "what it is" every README opens with.
const topics: [string, string][] = readmes.map(r => [r.path.split("/")[1] ?? r.path, r.text.replace(/^#.*$/m, "").slice(0, 600)]);

// Vectors keyed by a hash of their text: a rerun embeds only chunks that changed.
const CACHE = join(cacheDir(), "vectors.json");
const Cache = rec(str(4000), 100_000);
const stored = existsSync(CACHE) ? check(Cache, JSON.parse(readFileSync(CACHE, "utf8"))) ?? {} : {};
const seen = new Map<string, string>();
let fresh = 0;
function cached(embed: Embedder): Embedder {
  return async texts => {
    const out: Float32Array[] = [];
    for (const t of texts) {
      const k = hash(t), hit = stored[k];
      const v = hit ? new Float32Array(new Uint8Array(Buffer.from(hit, "base64")).buffer) : (fresh++, (await embed([t]))[0] ?? new Float32Array());
      seen.set(k, Buffer.from(v.buffer).toString("base64"));
      out.push(v);
    }
    return out;
  };
}

const t0 = performance.now();
const map = await mapWork(docs, cached(await embedder()), topics);
writeFileSync(CACHE, JSON.stringify(Object.fromEntries(seen)));
writeFileSync(out, JSON.stringify(map, null, 1));
const c = map.counts;
console.log(`${c.docs} docs → ${c.chunks} chunks in ${((performance.now() - t0) / 1000).toFixed(1)} s, on this machine, $0 (${fresh} embedded, the rest from cache)`);
console.log(`labels: ${c.byFacts} from plain facts, ${c.byModel} by the small model, ${c.unsure} unsure (would go to a larger model)`);
console.log(`work items: ${c.items}, ${c.forPeople} for a person, ${c.overlapping} overlap other work`);
for (const it of map.items.slice(0, 10)) console.log(`  [${it.needs}] ${it.topic}: ${it.title.slice(0, 70)} (${it.path})${it.overlaps.length ? `, overlaps ${it.overlaps.length}` : ""}`);
console.log(`wrote ${out}`);
