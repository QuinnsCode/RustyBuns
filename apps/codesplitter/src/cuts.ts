// Layout: cuts: picking lines and following what they use across files, the cut's branch, running its tests, the share page
// Cuts: select some lines, cut them out as a tiny repo, run its tests, share
// it, and merge a fix back. A cut is a branch, `cut-<id>`, whose copy of each
// file is forked from main with only the picked lines in it, each keeping its
// id and rev. So the cut's files are a branch's files like any other: edit
// them with ?branch=cut-<id>, and merging the branch is the same three-way
// merge by line id. Main's lines that were never in the cut aren't in its
// base, so the merge leaves them alone.
//
// What a cut pulls in: the picked ranges, plus what they use: each file's
// import statements that bind a name the picked lines use (or import for side
// effects), the file's own declarations they use, and, following each
// relative import into its file, the declarations it imports and what those
// use in turn. Packages aren't followed. Add more pieces for what the lines
// don't use but you want, like a test that covers them.
//
//   POST /api/repos/:o/:r/cuts      {pieces: [{path, from, to}], note?}  the crew; from/to are line numbers now
//   GET  /api/cuts/:id              its files, each line with where it came from on main, and the last run
//   POST /api/cuts/:id/run          bun test on the cut (the owner: on the desktop, or a container for admins)
//   GET  /api/cuts/:id/card.png     the social card: the code and its test result (?font=geist for Geist Mono)
//   GET  /api/cuts/:id/share        a page for link previews (og:image), sending people on to the cut

import { checkEnv, runDirs, sandboxUser, spawnAs } from "./check-env.ts";
import { fileDoc, materialize, notLanded, toFile } from "./archive.ts";
import { cardFont, renderCard, type CardLine } from "./card.ts";
import { fail, json, type Body, type Env, unread } from "./env.ts";
import { num, obj, opt, str, type Of } from "@rustybuns/util/guard";
import { readJson } from "@rustybuns/util/http";
import { isAdmin } from "./identity.ts";
import type { Doc, Line } from "./lines.ts";
import { parseJson, esc, keep, unkeep, type Kept } from "./util.ts";
import { liveRepo, branchOf } from "./repos.ts";

export type Mark = "pass" | "fail";
export interface CutRun { at: number; code: number; passed: number; failed: number; out: string; marks: Record<string, Record<string, Mark>>; note?: string }
/** Run `bun test` over these files (path → text) and say how it went. */
/** A test run's outcome: the exit code, what it printed, and its junit report. The sandbox's /test answers it too. */
const TestRun = obj({ code: num(-Infinity, Infinity), out: str(Infinity), report: opt(str(Infinity)) });
export type Tester = (files: Record<string, string>) => Promise<Of<typeof TestRun>>;
/** Where `bun test` writes its JUnit report, beside the cut's files. */
export const REPORT = ".cut-report.xml";

const MAX_LINES = 500, MAX_PIECES = 20, MAX_OUT = 20_000;

const IDENT = /^[A-Za-z_$][\w$]*$/;
const fromOf = (stmt: string) => /\bfrom\s*["']([^"']+)["']|^\s*import\s*["']([^"']+)["']/.exec(stmt)?.slice(1).find(Boolean) ?? "";

/** What `{ a, b as c, type d }` takes from its module, and binds here: [["a", "a"], ["b", "c"], ["d", "d"]]. */
const specifiers = (braces: string) => braces.split(",").map((s) => s.trim().replace(/^type\s+/, "").split(/\s+as\s+/).map((x) => x.trim()))
  .filter((p) => p.every((x) => IDENT.test(x))).map((p) => [p[0]!, p[p.length - 1]!] as const);

/**
 * Each import statement in a file: its line ids, the names it binds ([] for
 * `import "x"`), where it imports from, and which of that module's exports it
 * takes ("default", or "*" for a namespace or a side-effect import).
 */
export function imports(lines: { id: string; text: string }[]) {
  const out: { ids: string[]; names: string[]; from: string; takes: string[] }[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (!/^\s*import(\s|\{|\*|["'])/.test(lines[i]!.text)) continue;
    let j = i;
    while (j < lines.length - 1 && j - i < 60 && !/\bfrom\s*["']|^\s*import\s*["']/.test(lines[j]!.text)) j++;
    const stmt = lines.slice(i, j + 1).map((l) => l.text).join("\n");
    const clause = /^\s*import\s*["']/.test(stmt) ? "" : stmt.replace(/^\s*import\s+(type\s+)?/, "").replace(/\s*\bfrom\s*["'][\s\S]*$/, "");
    const names = clause.split(/[{},]/).map((s) => s.trim().replace(/^type\s+/, "").split(/\s+as\s+/).pop()!.trim()).filter((s) => IDENT.test(s));
    const braced = /\{([^}]*)\}/.exec(clause)?.[1], rest = clause.replace(/\{[^}]*\}/, "");
    const takes = !clause ? ["*"] : [...(/\*\s*as\s/.test(rest) ? ["*"] : /[A-Za-z_$]/.test(rest) ? ["default"] : []), ...specifiers(braced ?? "").map((p) => p[0])];
    out.push({ ids: lines.slice(i, j + 1).map((l) => l.id), names, from: fromOf(stmt), takes });
    i = j;
  }
  return out;
}

/** One top-level statement of a file, other than an import: what it declares, what it exports, and for `export … from`, what it takes from where. */
export interface Chunk { ids: string[]; names: string[]; exports: string[]; from?: string; takes?: string[] }

/**
 * A file's top-level statements, each with the comments right above it. A
 * statement starts on an unindented line outside any bracket, string or
 * comment, and runs to the next one. It's a light scan, not a parser: when it
 * gets lost (a regex with a bracket in it), statements come out bigger, which
 * only puts more in a cut.
 */
export function chunks(lines: { id: string; text: string }[]): Chunk[] {
  const out: Chunk[] = [], stack: string[] = [];
  let block = false, cur: { notes: string[]; lines: { id: string; text: string }[] } | null = null, notes: string[] = [];
  const close = () => {
    if (!cur) return;
    while (cur.lines.length > 1 && !cur.lines.at(-1)!.text.trim()) cur.lines.pop();
    const text = cur.lines.map((l) => l.text).join("\n");
    if (!/^import\b/.test(text)) out.push({ ids: [...cur.notes, ...cur.lines.map((l) => l.id)], ...declares(text) });
    cur = null;
  };
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]!, text = line.text, top = !stack.length;
    if (top && (block || /^(\/\/|\/\*)/.test(text))) { close(); notes.push(line.id); }
    else if (top && /^[^\s)\]}]/.test(text)) { close(); cur = { notes, lines: [line] }; notes = []; }
    else if (cur) cur.lines.push(line);
    else if (!text.trim()) notes = [];
    for (let k = 0; k < text.length; k++) {
      const c = text[k]!, inner = stack.at(-1);
      if (block) { if (c === "*" && text[k + 1] === "/") { block = false; k++; } continue; }
      if (inner === "`") {
        if (c === "\\") k++;
        else if (c === "`") stack.pop();
        else if (c === "$" && text[k + 1] === "{") { stack.push("${"); k++; }
        continue;
      }
      if (c === "'" || c === '"') { for (k++; k < text.length && text[k] !== c; k++) if (text[k] === "\\") k++; continue; }
      if (c === "/" && text[k + 1] === "/") break;
      if (c === "/" && text[k + 1] === "*") { block = true; k++; continue; }
      if ("`({[".includes(c)) stack.push(c);
      else if (")]}".includes(c) && stack.length) stack.pop();
    }
  }
  close();
  return out;
}

/** What a top-level statement declares and exports. */
function declares(text: string): Omit<Chunk, "ids"> {
  const exported = /^export\b/.test(text);
  if (exported && /^export\s+(type\s+)?(\*|\{)/.test(text)) {
    const from = /\bfrom\s*["']([^"']+)["']/.exec(text)?.[1], braced = /\{([^}]*)\}/.exec(text)?.[1];
    const pairs = braced === undefined ? [] : specifiers(braced);
    // `export * from "x"` takes whatever's asked of it; `export { a as b }` declares nothing, but uses a.
    return { names: [], exports: pairs.map((p) => p[1]), ...(from ? { from, takes: braced === undefined ? [] : pairs.map((p) => p[0]) } : {}) };
  }
  let head = text.replace(/^export\s+/, "");
  const deflt = /^default\b/.test(head);
  head = head.replace(/^default\s+/, "");
  while (/^(declare|async|abstract|const\s+enum)\s/.test(head)) head = head.replace(/^(declare|async|abstract|const(?=\s+enum))\s+/, "");
  let names: string[] = [];
  const named = /^(function\s*\*?|class|interface|type|enum|namespace|module)\s*([A-Za-z_$][\w$]*)/.exec(head);
  if (named) names = [named[2]!];
  else {
    const v = /^(const|let|var)\s+([\s\S]*)/.exec(head);
    if (v) {
      const lhs = /^[{[]/.test(v[2]!) ? v[2]!.slice(1, v[2]!.search(/[}\]]/)) : v[2]!.split(/[=:;\s]/)[0]!;
      names = lhs.split(",").map((s) => s.split(":").pop()!.replace(/^\s*\.\.\./, "").split("=")[0]!.trim()).filter((s) => IDENT.test(s));
    }
  }
  return { names, exports: deflt ? ["default", ...names] : exported ? names : [] };
}

/** The repo paths an import of `spec` from `path` could mean, most likely first; [] for a package. */
export function candidates(path: string, spec: string) {
  if (!/^\.\.?(\/|$)/.test(spec)) return [];
  const parts = path.split("/").slice(0, -1);
  for (const s of spec.split("/")) {
    if (s === "..") { if (!parts.length) return []; parts.pop(); }
    else if (s && s !== ".") parts.push(s);
  }
  const base = parts.join("/");
  if (!base) return [];
  const js = /\.[cm]?jsx?$/.test(base) ? [base.replace(/\.([cm]?)js(x?)$/, ".$1ts$2"), base.replace(/\.[cm]?jsx?$/, ".tsx")] : [];
  return [...new Set([...js, base, ...[".ts", ".tsx", ".js", ".jsx", ".mjs", "/index.ts", "/index.tsx", "/index.js"].map((x) => base + x)])];
}

const CODE = /\.[cm]?[jt]sx?$/, MAX_FILES = 30;
const words = (text: string) => new Set(text.replace(/(^|\s)\/\/.*$/gm, "").match(/[A-Za-z_$][\w$]*/g) ?? []);

/**
 * The picked lines of each file, and everything they need from the repo: the
 * imports they use, the declarations of that file they use, and, following
 * each relative import into its file, the declarations it imports and what
 * those use in turn. Files come back picked first, then in the order they
 * were reached; `load` gives a file of the repo, or null when there's none.
 */
export async function follow(picked: { path: string; doc: Doc; ranges: [number, number][] }[], load: (path: string) => Promise<Doc | null>) {
  interface F { path: string; doc: Doc; keep: Set<string>; wants: Set<string>; stmts: ReturnType<typeof imports>; chunks: Chunk[]; stars: Set<string>; pulled: boolean }
  const files = new Map<string, F>(), resolved = new Map<string, string | null>();
  const open = (path: string, doc: Doc, pulled: boolean): F => {
    const f: F = { path, doc, keep: new Set(), wants: new Set(), stmts: imports(doc.lines), chunks: CODE.test(path) ? chunks(doc.lines) : [], stars: new Set(), pulled };
    files.set(path, f);
    return f;
  };
  for (const p of picked) open(p.path, p.doc, false).keep = new Set(pick(p.doc.lines, p.ranges).map((l) => l.id));

  /** Keep what `name` of this file's exports needs: its statements, or the whole file when it can't tell. */
  const want = (f: F, name: string) => {
    const soft = name.startsWith("?"), n = name.replace(/^\?/, "");
    if (f.wants.has(name)) return;
    f.wants.add(name);
    const add = (c: Chunk) => c.ids.forEach((id) => f.keep.add(id));
    const has = n === "*" ? [] : f.chunks.filter((c) => c.exports.includes(n));
    has.forEach(add);
    if (has.length) return;
    const stars = f.chunks.filter((c) => c.from && !c.exports.length && !c.takes?.length);
    // `export * from` passes the name on, but only a file that has it gives anything up.
    if (n !== "*" && stars.length) { stars.forEach(add); f.stars.add("?" + n); }
    else if (!soft) f.doc.lines.forEach((l) => f.keep.add(l.id));
  };

  /** Grow a file's cut until it holds what its own lines use: its statements, and its imports (side-effect ones always). */
  const grow = (f: F) => {
    for (let before = -1; before !== f.keep.size;) {
      before = f.keep.size;
      const inImport = new Set(f.stmts.flatMap((s) => s.ids));
      const used = words(f.doc.lines.filter((l) => f.keep.has(l.id) && !inImport.has(l.id)).map((l) => l.text).join("\n"));
      for (const c of f.chunks) if (c.names.some((n) => used.has(n))) c.ids.forEach((id) => f.keep.add(id));
      for (const s of f.stmts) if (!s.names.length || s.names.some((n) => used.has(n))) s.ids.forEach((id) => f.keep.add(id));
    }
  };

  const resolve = async (from: string, spec: string) => {
    const key = from.replace(/[^/]*$/, "") + "\0" + spec;
    if (!resolved.has(key)) {
      let hit: string | null = null;
      for (const path of candidates(from, spec)) {
        if (files.has(path)) { hit = path; break; }
        if (files.size >= MAX_FILES) break;
        const doc = await load(path);
        if (doc) { open(path, doc, true); hit = path; break; }
      }
      resolved.set(key, hit);
    }
    return resolved.get(key) ?? null;
  };

  for (let changed = true; changed;) {
    changed = false;
    for (const f of files.values()) {
      const before = f.keep.size;
      grow(f);
      // Each kept import or re-export of another file of the repo asks that file for what it takes.
      const needs = [
        ...f.stmts.filter((s) => s.ids.some((id) => f.keep.has(id))).map((s) => ({ from: s.from, takes: s.takes })),
        ...f.chunks.filter((c) => c.from && c.ids.some((id) => f.keep.has(id))).map((c) => ({ from: c.from!, takes: c.takes!.length ? c.takes! : [...f.stars] })),
      ];
      for (const need of needs) {
        const at = await resolve(f.path, need.from);
        const t = at ? files.get(at)! : null;
        if (!t) continue;
        const size = t.keep.size, asked = t.wants.size;
        need.takes.forEach((n) => want(t, n));
        if (t.keep.size !== size || t.wants.size !== asked) changed = true;
      }
      if (f.keep.size !== before) changed = true;
    }
  }
  return files.values().filter((f) => f.keep.size).map((f) => ({ path: f.path, pulled: f.pulled, doc: { rev: f.doc.rev, nextId: f.doc.nextId, lines: f.doc.lines.filter((l) => f.keep.has(l.id)) } })).toArray();
}

/** The picked lines plus the imports they use, in file order, ids and revs intact. */
export function pick(lines: Line[], ranges: [number, number][]) {
  const want = new Set(ranges.flatMap(([a, b]) => lines.slice(a - 1, b).map((l) => l.id)));
  const stmts = imports(lines), inImport = new Set(stmts.flatMap((s) => s.ids));
  const body = lines.flatMap((l) => (want.has(l.id) && !inImport.has(l.id) ? [l.text] : [])).join("\n");
  const uses = (n: string) => new RegExp(`(^|[^\\w$])${n.replace(/\$/g, "\\$")}($|[^\\w$])`).test(body);
  for (const s of stmts) if (!s.names.length || s.names.some(uses)) s.ids.forEach((id) => want.add(id));
  return lines.filter((l) => want.has(l.id));
}

/**
 * Read a `bun test` run: its JUnit report marks each test pass or fail on the
 * line that declares it, and a stack frame in the output marks fail on the
 * cut line it points at.
 */
export function readRun(out: string, report: string, files: { path: string; lines: { id: string; text: string }[] }[]) {
  const marks: Record<string, Record<string, Mark>> = {};
  const fileOf = (p: string) => files.find((f) => p === f.path || p.endsWith("/" + f.path));
  const mark = (p: string, n: number, m: Mark) => {
    const f = fileOf(p), l = f?.lines[n - 1];
    if (!f || !l) return;
    const at = (marks[f.path] ??= {});
    if (at[l.id] !== "fail") at[l.id] = m;
  };
  let passed = 0, failed = 0;
  for (const t of report.matchAll(/<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/g)) {
    const attr = (k: string) => new RegExp(`\\b${k}="([^"]*)"`).exec(t[1]!)?.[1];
    if (/<skipped\b/.test(t[2] ?? "")) continue;
    const bad = /<(failure|error)\b/.test(t[2] ?? "");
    bad ? failed++ : passed++;
    mark(attr("file") ?? "", Number(attr("line")), bad ? "fail" : "pass");
  }
  for (const frame of out.replace(/\x1b\[[0-9;]*m/g, "").split("\n").filter((l) => /^\s*at\s/.test(l)))
    for (const m of frame.matchAll(/([\w@./-]+\.[cm]?[jt]sx?):(\d+)(?::\d+)?/g)) mark(m[1]!, Number(m[2]), "fail");
  return { marks, passed, failed };
}

/** A scratch directory on this machine: the cut's files, `bun test` (as CODESPLITTER_CHECKS_USER when set, #1570), then the directory is deleted. */
const localTester = (user = sandboxUser(process.env.CODESPLITTER_CHECKS_USER)): Tester => async (files) => {
  const { chmodSync, mkdtempSync, mkdirSync, rmSync, writeFileSync } = await import("node:fs");
  const { tmpdir } = await import("node:os");
  const { dirname, join, relative } = await import("node:path");
  // A sandbox user can't reach the owner's own temp dir: /tmp is everyone's.
  const base = mkdtempSync(join(user ? "/tmp" : tmpdir(), "codesplitter-cut-")), { repo: dir, home, tmp } = runDirs(base);
  const env = checkEnv(process.env, home, tmp, user);
  try {
    for (const d of [dir, home, tmp]) mkdirSync(d);
    if (user) { chmodSync(base, 0o755); for (const d of [dir, home, tmp]) chmodSync(d, 0o777); }
    for (const [path, text] of Object.entries(files)) {
      const at = join(dir, path);
      if (relative(dir, at).startsWith("..")) continue;
      mkdirSync(dirname(at), { recursive: true });
      writeFileSync(at, text);
      if (user) chmodSync(at, 0o666);
    }
    const as = spawnAs(["bun", "test", "--reporter=junit", `--reporter-outfile=${REPORT}`], env, user, process.env.HOME);
    const p = Bun.spawn(as.cmd, { cwd: dir, stdout: "pipe", stderr: "pipe", timeout: 120_000, env: as.env });
    const [o, e] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text()]);
    const code = await p.exited;
    return { code, out: o + e, report: await Bun.file(join(dir, REPORT)).text().catch(() => "") };
  } finally {
    // What the sandbox user left, as it: it may have taken its own files out of the owner's reach.
    if (user) await Bun.spawn(spawnAs(["rm", "-rf", dir, home, tmp], env, user).cmd, { stdout: "ignore", stderr: "ignore" }).exited.catch(() => null);
    rmSync(base, { recursive: true, force: true });
  }
};

/** The agent sandbox's container (sandbox.ts), one per run: its server's /test does the same as localTester. */
const containerTester = (ns: NonNullable<Env["AGENT_SANDBOX"]>): Tester => async (files) => {
  const res = await ns.get(ns.idFromName(crypto.randomUUID())).fetch(new Request("http://sandbox/test", { method: "POST", body: JSON.stringify({ files }) }));
  if (!res.ok) throw new Error(`sandbox: ${res.status} ${await res.text()}`);
  const run = await readJson(res, TestRun);
  if (!run) throw new Error("sandbox: its /test reply didn't read");
  return run;
};

/** Where a cut's tests can run for `user`: tests stand in; the desktop runs them itself; on Cloudflare, a container for admins (it bills the site). */
function testerFor(env: Env, user: string | null): Tester | null {
  if (env.CUT_TESTER) return env.CUT_TESTER as Tester;
  if (env.AGENT_SANDBOX) return env.ADMINS && isAdmin(env, user) ? containerTester(env.AGENT_SANDBOX) : null;
  return typeof Bun !== "undefined" && !env.BETTER_AUTH_SECRET ? localTester() : null;
}

const doc = (env: Env, owner: string, repo: string, path: string, branch?: string, crew?: boolean) =>
  fileDoc(env, owner, repo, path, "cut", "file", branch, crew);
const toDisk = (lines: { text: string }[]) => lines.length ? lines.map((l) => l.text).join("\n") + "\n" : "";

export async function createCut(env: Env, owner: string, repo: string, user: string | null, write: boolean, body: Body<"pieces" | "path" | "from" | "to" | "note">) {
  if (!user) return fail("SignInFirst", "sign in to cut lines");
  // A cut is a branch, and its fix merges into the repo: the crew's.
  if (!write) return fail("NoWriteAccess", "only the crew can cut lines: a cut is a branch of the repo");
  const pieces = (Array.isArray(body?.pieces) ? body.pieces : [body]) as (Body<"path" | "from" | "to"> | null)[];
  if (!pieces.length || pieces.length > MAX_PIECES) return fail("BadInput", `cut 1 to ${MAX_PIECES} ranges`);
  const byPath = new Map<string, [number, number][]>();
  for (const p of pieces) {
    const path = String(p?.path ?? ""), from = Math.floor(Number(p?.from)), to = Math.floor(Number(p?.to ?? p?.from));
    if (!path || !(from >= 1) || !(to >= from)) return fail("BadInput", "each piece needs a path and lines from ≤ to");
    byPath.set(path, [...(byPath.get(path) ?? []), [from, to]]);
  }
  const picked: { path: string; doc: Doc; ranges: [number, number][] }[] = [];
  let files: Awaited<ReturnType<typeof follow>>;
  // Every read of the repo's git is in here, before the cut's first row: one still landing leaves nothing half cut.
  try {
    for (const [path, ranges] of byPath) {
      const m = await materialize(env, owner, repo, path);
      if ("error" in m) return unread({ ...m, error: `${path}: ${m.error}` });
      const main = await doc(env, owner, repo, path);
      if (ranges.some(([a]) => !main.lines[a - 1])) return fail("BadInput", `${path} has no such lines`);
      picked.push({ path, doc: main, ranges });
    }
    // A file a relative import points at, if the repo has it.
    files = await follow(picked, async (path) => "error" in (await materialize(env, owner, repo, path)) ? null : doc(env, owner, repo, path));
  } catch (e) { return notLanded(env, owner, repo, e); }
  if (files.reduce((n, f) => n + f.doc.lines.length, 0) > MAX_LINES) return fail("BadInput", `cut at most ${MAX_LINES} lines`);

  const id = crypto.randomUUID().replace(/-/g, "").slice(0, 10), branch = `cut-${id}`, now = Date.now();
  await env.DB.prepare("INSERT INTO branches (owner, repo, name, by, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)").bind(owner, repo, branch, user, now).run();
  for (const f of files) {
    // The branch's copy starts as just these lines: its base too, so a merge only touches them.
    await toFile(env, owner, repo, f.path, user, "fork", { method: "POST", body: JSON.stringify({ doc: f.doc }) }, "", branch);
    await env.DB.prepare("INSERT OR IGNORE INTO branch_files (owner, repo, branch, path) VALUES (?, ?, ?, ?)").bind(owner, repo, branch, f.path).run();
  }
  await env.DB.prepare("INSERT INTO cuts (id, owner, repo, branch, paths, by, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(id, owner, repo, branch, JSON.stringify(files.map((f) => f.path)), user, String(body?.note ?? "").slice(0, 280), now).run();
  return json({ id, branch, files: files.map((f) => ({ path: f.path, lines: f.doc.lines.length, ...(f.pulled ? { pulled: true } : {}) })) }, 201);
}

interface CutRow { id: string; owner: string; repo: string; branch: string; paths: string; by: string; note: string; created_at: number; run: Kept<CutRun> | null; status: string }

/** The cut's files as they are on its branch, each line with its line number on main now (null: new in the cut, or gone from main). */
async function cutFiles(env: Env, c: CutRow, crew: boolean) {
  return Promise.all(parseJson<string[]>(c.paths, []).map(async (path) => {
    const [cut, main] = await Promise.all([doc(env, c.owner, c.repo, path, c.branch, crew), doc(env, c.owner, c.repo, path, undefined, crew)]);
    const at = new Map(main.lines.map((l, i) => [l.id, i + 1]));
    return { path, lines: cut.lines.map((l) => ({ ...l, n: at.get(l.id) ?? null })) };
  }));
}

const summary = (run: CutRun | null) => !run ? "not run yet" : run.note ?? `${run.passed} passed, ${run.failed} failed`;

export async function cutRoutes(req: Request, env: Env, p: string[], url: URL, user: string | null, write: (owner: string, repo: string) => Promise<boolean>): Promise<Response | null> {
  if (p[1] !== "cuts" || !p[2]) return null;
  // Like a shared range, the link is the key: it shows only the cut's lines, even from a private repo.
  const c = await env.DB.prepare(`SELECT c.*, b.status FROM cuts c ${liveRepo("c")} ${branchOf("c")} WHERE c.id = ?`).bind(Date.now(), p[2]).first<CutRow>();
  if (!c) return fail("NoSuchCut", "no such cut");
  const run = unkeep(c.run);
  // Its private lines are the crew's, as in the file itself: anyone else gets them blank.
  const crew = () => write(c.owner, c.repo);

  // GET /api/cuts/:id
  if (!p[3] && req.method === "GET") {
    const { run: _, ...rest } = c;
    // The output can quote the cut's own code and the machine's paths: the link shows the marks and counts, the owner the text.
    return json({ ...rest, paths: JSON.parse(c.paths), files: await cutFiles(env, c, await crew()), run: run && user !== c.owner ? { ...run, out: "" } : run, can_run: user === c.owner && !!testerFor(env, user) });
  }

  // POST /api/cuts/:id/run
  if (p[3] === "run" && req.method === "POST") {
    // It runs the cut's code: the repo owner's call, like a preview deploy.
    if (user !== c.owner) return fail("OwnerOnly", "only the repo's owner can run a cut");
    const tester = testerFor(env, user);
    if (!tester) return (env.AGENT_SANDBOX ? fail("AdminsOnly", "hosted runs are limited to this site's admins") : fail("DesktopOnly", "cuts run on the desktop app, or in the agent sandbox on Cloudflare"));
    const files = await cutFiles(env, c, await crew());
    const t = await tester(Object.fromEntries(files.map((f) => [f.path, toDisk(f.lines)]))).catch((e: Error) => ({ code: -1, out: e.message }));
    const r = readRun(t.out, ("report" in t && t.report) || "", files);
    const out: CutRun = { at: Date.now(), code: t.code, ...r, out: t.out.slice(-MAX_OUT),
      note: /No tests found/i.test(t.out) ? "no tests in this cut: add the lines that test it" : t.code === -1 ? "the run didn't start" : undefined };
    await env.DB.prepare("UPDATE cuts SET run = ? WHERE id = ?").bind(keep<CutRun>(out), c.id).run();
    return json(out);
  }

  // GET /api/cuts/:id/card.png
  if (p[3] === "card.png" && req.method === "GET") {
    const files = await cutFiles(env, c, await crew());
    const lines: CardLine[] = files.flatMap((f) => [
      ...(files.length > 1 ? [{ n: null, text: `// ${f.path}` }] : []),
      ...f.lines.map((l) => ({ n: l.n, text: l.text, mark: run?.marks[f.path]?.[l.id] })),
    ]);
    const png = await renderCard({ title: `${c.owner}/${c.repo}  ${files.length === 1 ? files[0]!.path : `${files.length} files`}`, lines, status: summary(run), ok: run && !run.note ? run.code === 0 : null, font: cardFont(url.searchParams.get("font")) });
    return new Response(png, { headers: { "content-type": "image/png", "cache-control": "public, max-age=60" } });
  }

  // GET /api/cuts/:id/share  link previews read the meta tags; people go on to the cut's page
  if (p[3] === "share" && req.method === "GET") {
    const title = `${c.owner}/${c.repo}: a cut of ${parseJson<string[]>(c.paths, []).join(", ")}`;
    const desc = `${c.note ? c.note + " · " : ""}${summary(run)}. Cut out of the repo on codeSplitter: run it, fix it, merge it back.`;
    const page = `#/c/${c.id}`, font = cardFont(url.searchParams.get("font"));
    const image = `${url.origin}/api/cuts/${c.id}/card.png?at=${run?.at ?? 0}${font === "dejavu" ? "" : `&font=${font}`}`;
    const html = `<!doctype html><html><head><meta charset="utf-8"><title>${esc(title)}</title>
<meta property="og:type" content="website"><meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}">
<meta property="og:image" content="${esc(image)}"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
<meta property="og:url" content="${esc(url.href)}"><meta name="twitter:card" content="summary_large_image">
<meta http-equiv="refresh" content="0; url=/${page}"></head><body><a href="/${page}">${esc(title)}</a></body></html>`;
    return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
  }
  return null;
}
