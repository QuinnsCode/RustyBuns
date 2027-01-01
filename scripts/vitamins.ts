// Vitamins (#7203): is the repo growing in the wrong places? Plain code, no model. It looks at origin/main now and a week
// ago, and at the open issues, and prints one line per thing that is off, worst first, as `[app] what, and links`.
// Nothing off, or nothing new since it last spoke, prints nothing. Cron Swanson's `vitamins` gate (apps/cron-swanson/src/gates.ts)
// runs it and hands each line to the worker on that app.
//
//   bun scripts/vitamins.ts          what is new or a quarter worse since the last run, and remember it
//   bun scripts/vitamins.ts --all    everything that is off now; remembers nothing
//   bun scripts/vitamins.ts --table  each app in MB: the game, and around the game
//   bun scripts/vitamins.ts --hold   for the gate: remember it only once the gate has told everyone
//
// THE GAME (art, sound, films, words, code) may grow: only copies and files nothing loads are off. AROUND THE GAME (tests,
// tools, review pictures, notes) is off when it grows faster than the game. Files are sorted by folder and name, so roughly.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { arr, check, int, num, obj, rec, str, type Of } from "../packages/util/src/guard.ts";
import { appDir, appOf } from "./app-dirs.ts";
import { isClimb, openIssues, score, target, teamOnly } from "./climbs.ts";
import { help } from "./help.ts";
import { tidy } from "./issue.ts";
import { named, stateFile } from "../apps/cron-swanson/src/gates.ts";

const REPO = join(import.meta.dir, ".."), URL = "https://github.com/QuinnsCode/RustyBuns";
const DAYS = 7, STALE_DAYS = 30, DAY = 864e5, KB = 1e3, MB = 1e6;

const GAME = ["art", "sound", "films", "words", "code"] as const, AROUND = ["tests", "tools", "pictures", "notes"] as const;
type Kind = (typeof GAME)[number] | (typeof AROUND)[number];

/** What a file is to a player. Anything unknown in an app (baked data, circuit boards) counts as its art. */
export function kindOf(path: string): Kind {
  const image = /\.(png|jpe?g|webp|gif|svg|mp4|webm|mov)$/i.test(path);
  if (/(^|\/)(tests?|e2e)\/|[._](test|spec)\.[cm]?[jt]sx?$/.test(path)) return "tests";
  if (/(^|\/)(docs|notes|shots)\//.test(path)) return image ? "pictures" : "notes";
  if (/\.md$/i.test(path)) return "notes";
  if (/(^|\/)(scripts|tools|bench|\.[^/]+)\/|test-times\.json$/.test(path)) return "tools";
  if (/\.(mp3|ogg|wav|flac|m4a|opus)$/i.test(path)) return "sound";
  if (/\.(mp4|webm|mov)$/i.test(path) || /film|cinematic|trailer/i.test(path)) return "films";
  if (!image && /(^|\/)(lore|story|stories|dialogue?|screenplay|words|book)[\w-]*[./]/i.test(path)) return "words";
  return /\.([cm]?[jt]sx?|rs|css|html|vue|svelte|astro|sql|swift|py|wgsl|glsl)$/.test(path) ? "code" : "art";
}

export type File = { path: string; sha: string; size: number };
const unitOf = (path: string) => appOf(path) ?? "repo";

/** Something off. `size` grows as it gets worse; `items` are its issues or files, so a new one speaks up again. */
export type Finding = { key: string; app: string; text: string; weight: number; size: number; items: string[] };

type Sums = Map<string, Record<Kind, number>>;
function sums(files: File[]): Sums {
  const out: Sums = new Map();
  for (const f of files) {
    const u = unitOf(f.path), s = out.get(u) ?? { art: 0, sound: 0, films: 0, words: 0, code: 0, tests: 0, tools: 0, pictures: 0, notes: 0 };
    s[kindOf(f.path)] += f.size;
    out.set(u, s);
  }
  return out;
}
const total = (s: Record<Kind, number>, kinds: readonly Kind[]) => kinds.reduce((n, k) => n + s[k], 0);
const size = (b: number) => (Math.abs(b) >= MB ? `${(b / MB).toFixed(1)} MB` : `${Math.round(b / KB)} KB`);
const some = (all: string[], n = 3) => all.slice(0, n).join(", ") + (all.length > n ? ` and ${all.length - n} more` : "");
const issues = (ns: number[]) => some(ns.map((n) => `${URL}/issues/${n}`));

const FIX = { tests: "Merge or delete the ones that overlap", tools: "Delete what nobody runs", pictures: "Move them to the private shots branch", notes: "Cut or merge them" };

/** Around the game growing faster than the game: bytes for pictures, percent of itself against the code for the rest.
 * `prs`: who added to an app's kind, biggest first. An app that is new this week has nothing to compare with. */
export function growth(before: File[], now: File[], prs: (app: string, kind: Kind) => number[] = () => []): Finding[] {
  const was = sums(before), out: Finding[] = [];
  for (const [app, s] of sums(now)) {
    const w = was.get(app);
    if (!w || !w.code) continue;
    const game = total(s, GAME) - total(w, GAME), code = s.code / w.code - 1;
    for (const k of AROUND) {
      const grew = s[k] - w[k], rate = s[k] / Math.max(w[k], 1) - 1, least = k === "pictures" ? MB : 30 * KB;
      if (grew < least || (k === "pictures" ? grew <= game : rate <= code)) continue;
      const pct = (r: number) => `${(r * 100).toFixed(1)}%`, by = prs(app, k).slice(0, 3).map((n) => `${URL}/pull/${n}`);
      const than = k === "pictures" ? `the game ${size(game)}` : `${pct(rate)}, and its code ${pct(code)}`;
      out.push({ key: `${app}:${k}`, app, weight: grew / least, size: grew, items: [], text: `${k === "pictures" ? "review pictures" : k} grew ${size(grew)} in ${DAYS} days, ${than}. ${FIX[k]}.${by.length ? ` Most from ${by.join(", ")}` : ""}` });
    }
  }
  return out;
}

/** The same picture, model or sound twice in one app. */
export function copies(now: File[]): Finding[] {
  const seen = new Map<string, File>(), dup = new Map<string, { f: File; of: string }[]>();
  for (const f of now) {
    const app = appOf(f.path), k = kindOf(f.path);
    if (!app || f.size < 10 * KB || (k !== "art" && k !== "sound" && k !== "films")) continue;
    const first = seen.get(`${app} ${f.sha}`);
    if (first) dup.set(app, [...(dup.get(app) ?? []), { f, of: first.path }]); else seen.set(`${app} ${f.sha}`, f);
  }
  return [...dup].map(([app, all]) => {
    const waste = all.reduce((n, d) => n + d.f.size, 0), top = all.sort((a, b) => b.f.size - a.f.size)[0]!;
    return { key: `${app}:copies`, app, weight: waste / (500 * KB), size: waste, items: all.map((d) => d.f.path), text: `${all.length} copied file${all.length > 1 ? "s" : ""}, ${size(waste)}. Keep one of each. Biggest: ${URL}/blob/main/${top.f.path} is ${top.of}` };
  });
}

/** Files in an app's public/ that `code` never names: not the file, not its name without the ending, and not its folder
 * at the end of a string or before a ${}, where a name may be added to it. */
export function unloaded(app: string, files: File[], code: string): Finding[] {
  const words = new Set(code.split(/[^\w.@-]+/)), out: File[] = [];
  const dirs = new Set([...code.matchAll(/(?<![\w.@-])([\w.@-]{1,60})\/?(?:["'`]|\/?\$\{|\/\*)/g)].map((m) => m[1]!));
  for (const f of files) {
    const rel = f.path.split("/public/")[1];
    if (!rel || f.size < 50 * KB || /^(\.|_|favicon|robots|apple-touch|og\b)/.test(rel)) continue;
    const parts = rel.split("/"), name = parts.pop()!, stem = name.replace(/\.[^.]+$/, ""), dir = parts.at(-1);
    if (words.has(name) || words.has(stem) || (dir && dirs.has(dir))) continue;
    out.push(f);
  }
  if (!out.length) return [];
  out.sort((a, b) => b.size - a.size);
  const waste = out.reduce((n, f) => n + f.size, 0);
  return [{ key: `${app}:unloaded`, app, weight: waste / MB, size: waste, items: out.map((f) => f.path), text: `${out.length} file${out.length > 1 ? "s" : ""} nothing in the code names, ${size(waste)}. Check, then delete: ${some(out.map((f) => `${URL}/blob/main/${f.path}`))}` }];
}

/** A test-times.json entry's path from the repo root. */
const inRepo = (app: string, file: string) => (app === "repo" ? file : `${appDir(app)}/${file}`);
const Times = rec(num(0, 1e9), 5000);
/** The suite's recorded time (test-times.json, written by scripts/test-times.ts), per app, a week ago and now. A test
 * that was there a week ago (`had`) but not timed yet isn't growth, so it is left out. */
export function slower(before: Map<string, Of<typeof Times>>, all: Map<string, Of<typeof Times>>, had: (app: string, file: string) => boolean = () => false): Finding[] {
  const now = [...all].map(([app, t]) => [app, Object.fromEntries(Object.entries(t).filter(([f]) => before.get(app)?.[f] !== undefined || !had(app, f)))] as const);
  return now.flatMap(([app, t]) => {
    const was = before.get(app), sum = (x: Of<typeof Times>) => Object.values(x).reduce((a, b) => a + b, 0) / 1000;
    if (!was) return [];
    const by = sum(t) - sum(was);
    if (by < 30 || by < sum(was) * 0.1) return [];
    const [file] = Object.entries(t).sort((a, b) => b[1] - (was[b[0]] ?? 0) - (a[1] - (was[a[0]] ?? 0)))[0]!;
    return [{ key: `${app}:slower`, app, weight: by / 30, size: by, items: [], text: `the test suite takes ${Math.round(by)} s longer than ${DAYS} days ago (${Math.round(sum(t))} s). Most from ${URL}/blob/main/${inRepo(app, file)}` }];
  });
}

export type Open = { number: number; title: string; body: string; updatedAt: string; authorAssociation: string; comments: { body: string; createdAt: string; authorAssociation: string }[] };
type Titled = { number: number; title: string };

/** Which app an issue is about: the one its title names first, else the repo. */
export function appIn(title: string, apps: string[]): string {
  const at = apps.flatMap((a) => { const i = named(a, title); return i < 0 ? [] : [[i, a] as const]; }).sort((a, b) => a[0] - b[0] || b[1].length - a[1].length);
  return at[0]?.[1] ?? "repo";
}

/** More opened than closed, climbs at their target, nothing touched in a month, and text that keeps growing. Only numbers
 * are printed: anyone can title an issue here. `filed`: each issue's length when it was first seen. */
export function creep(open: Open[], opened: Titled[], closed: Titled[], apps: string[], filed: Record<string, number>, now: number): Finding[] {
  const out: Finding[] = [], where = (t: Titled) => appIn(t.title, apps);
  const add = (kind: string, rows: { i: Open; size?: number }[], say: (n: number) => string) => {
    for (const [app, all] of Map.groupBy(rows, (r) => where(r.i))) {
      const ns = all.sort((a, b) => (b.size ?? 0) - (a.size ?? 0) || a.i.number - b.i.number).map((r) => r.i.number);
      out.push({ key: `${app}:${kind}`, app, weight: ns.length, size: all.reduce((n, r) => n + (r.size ?? 0), 0), items: ns.map(String), text: `${say(ns.length)}: ${issues(ns)}` });
    }
  };
  const count = (rows: Titled[], app: string) => rows.filter((r) => app === "repo" || where(r) === app).length;
  for (const app of ["repo", ...apps]) {
    const more = count(opened, app) - count(closed, app);
    if (more >= 3) out.push({ key: `${app}:opened`, app, weight: more / 3, size: more, items: [], text: `${count(opened, app)} issues opened and ${count(closed, app)} closed in ${DAYS} days, ${count(open, app)} open${app === "repo" ? " in the whole repo" : ""}. The aim is 0: close, merge or finish some. ${URL}/issues` });
  }
  const climbs = new Set(teamOnly(open).flatMap((i) => (isClimb(i.title, i.body) ? [i.number] : [])));
  add("climbs", open.flatMap((i) => {
    if (!climbs.has(i.number)) return [];
    const texts = [tidy(i.body), ...teamOnly(i.comments).map((c) => tidy(c.body))], goal = target(i.title, texts), s = score([i.title, ...texts], goal);
    return !s.guessed && s.score !== null && goal !== null && s.score >= goal ? [{ i }] : [];
  }), (n) => `${n} hill climb${n > 1 ? "s are" : " is"} at the target and still open. Close, or get the owner's score`);
  add("stale", open.flatMap((i) => (now - Date.parse(i.updatedAt) > STALE_DAYS * DAY ? [{ i }] : [])), (n) => `${n} issue${n > 1 ? "s" : ""} untouched for ${STALE_DAYS} days. Do or close`);
  add("text", open.flatMap((i) => {
    const long = length(i), from = filed[i.number] ?? i.body.length, late = i.comments.some((c) => now - Date.parse(c.createdAt) < DAYS * DAY) || i.body.length > from;
    return !climbs.has(i.number) && late && long - from >= 6000 && long >= 3 * from ? [{ i, size: long - from }] : [];
  }), (n) => `${n} issue${n > 1 ? "s keep" : " keeps"} growing (3 times the text it was filed with). Finish it, or cut it down`);
  return out;
}
const length = (i: Open) => i.body.length + i.comments.reduce((n, c) => n + c.body.length, 0);

const Told = obj({ told: rec(obj({ size: num(0, 1e15), items: arr(str(1000), 20_000) }), 5000), filed: rec(num(0, 1e9), 5000) });
type Told = Of<typeof Told>;
const WORSE = 1.25;

/** The findings to say now: new ones, ones with a new item, ones a quarter worse than when last said. And what to remember. */
export function fresh(all: Finding[], told: Told["told"]): { say: Finding[]; told: Told["told"] } {
  const isNew = (f: Finding) => {
    const t = told[f.key];
    return !t || f.size > t.size * WORSE || f.items.some((i) => !t.items.includes(i));
  };
  const say = all.filter(isNew);
  return { say, told: Object.fromEntries(all.map((f) => [f.key, { size: say.includes(f) ? f.size : told[f.key]!.size, items: f.items }])) };
}

/** Lines worst first. */
export const print = (all: Finding[]) => [...all].sort((a, b) => b.weight - a.weight).map((f) => `[${f.app}] ${f.text}`);

// ---- reading the repo and GitHub ----

function run(cmd: string[], stdin?: string): string {
  const r = Bun.spawnSync(cmd, { cwd: REPO, stdout: "pipe", stderr: "pipe", ...(stdin !== undefined && { stdin: Buffer.from(stdin) }) });
  if (r.exitCode) throw new Error(`${cmd.slice(0, 3).join(" ")}: ${r.stderr.toString().trim().slice(0, 300)}`);
  return r.stdout.toString();
}
const git = (...args: string[]) => run(["git", ...args]);

const tree = (sha: string): File[] => git("ls-tree", "-r", "-l", "-z", sha).split("\0").flatMap((l) => {
  const m = /^\d+ blob (\w+) +(\d+)\t(.+)$/s.exec(l);
  return m ? [{ sha: m[1]!, size: Number(m[2]), path: m[3]! }] : [];
});

/** Which merged PRs added most to an app's kind between two commits. */
function authors(from: string, to: string): (app: string, kind: Kind) => number[] {
  const rows: { pr: number; path: string; old: string; now: string }[] = [];
  let pr = 0;
  for (const l of git("-c", "core.quotePath=false", "log", "--first-parent", "-m", "--no-renames", "--raw", "--no-abbrev", "--format=@%s", `${from}..${to}`).split("\n")) {
    if (l.startsWith("@")) { pr = Number(/\(#(\d+)\)\s*$/.exec(l)?.[1] ?? 0); continue; }
    const m = /^:\d+ \d+ (\w+) (\w+) \w+\t(.+)$/.exec(l);
    if (m && pr) rows.push({ pr, old: m[1]!, now: m[2]!, path: m[3]! });
  }
  const shas = [...new Set(rows.flatMap((r) => [r.old, r.now]))].filter((s) => !/^0+$/.test(s));
  const sizes = new Map(run(["git", "cat-file", "--batch-check=%(objectname) %(objectsize)"], shas.join("\n") + "\n").split("\n").map((l) => { const [sha, n] = l.split(" "); return [sha!, Number(n) || 0]; }));
  const by = new Map<string, Map<number, number>>();
  for (const r of rows) {
    const key = `${unitOf(r.path)}:${kindOf(r.path)}`, m = by.get(key) ?? new Map<number, number>();
    m.set(r.pr, (m.get(r.pr) ?? 0) + (sizes.get(r.now) ?? 0) - (sizes.get(r.old) ?? 0));
    by.set(key, m);
  }
  return (app, kind) => [...(by.get(`${app}:${kind}`) ?? [])].filter(([, n]) => n > 0).sort((a, b) => b[1] - a[1]).map(([n]) => n);
}

function times(sha: string, files: File[]) {
  return new Map(files.filter((f) => f.path.endsWith("/test-times.json")).flatMap((f) => {
    const t = check(Times, JSON.parse(git("show", `${sha}:${f.path}`)));
    return t ? [[unitOf(f.path), t] as const] : [];
  }));
}

/** The text that could name a file: an app's own code and data and the shared packages', without its tests, docs and notes. */
const code = (sha: string, dir: string) => Bun.spawnSync(["git", "grep", "-hI", "-e", "", sha, "--", dir, ":(exclude,glob)**/test/**", ":(exclude,glob)**/docs/**", ":(exclude,glob)**/*.md", ":(exclude,glob)**/credits.json"], { cwd: REPO, stdout: "pipe" }).stdout.toString();

const text = (max: number) => str(max, { min: 0, dflt: "" });
const Comments = arr(obj({ number: int(1, 1e9), comments: arr(obj({ body: text(200_000), createdAt: text(40), authorAssociation: text(40) }), 5000) }), 1000);
const Titles = arr(obj({ number: int(1, 1e9), title: text(400) }), 1000);
async function list<T>(g: (v: unknown) => T, ...args: string[]): Promise<T> {
  const p = Bun.spawn(["gh", "issue", "list", "--limit", "1000", ...args], { cwd: REPO, stdout: "pipe", stderr: "pipe" });
  const [out, err, code] = await Promise.all([new Response(p.stdout).text(), new Response(p.stderr).text(), p.exited]);
  if (code) throw new Error(`gh issue list: ${err.trim().slice(0, 300)}`);
  return g(JSON.parse(out));
}

if (import.meta.main) {
  help(import.meta.path);
  const argv = process.argv, now = Date.now(), all: Finding[] = [];
  git("fetch", "--quiet", "origin", "main");
  const head = git("rev-parse", "origin/main").trim(), since = new Date(now - DAYS * DAY).toISOString().slice(0, 19) + "Z";
  const files = tree(head);
  if (argv.includes("--table")) {
    const rows = [...sums(files)].sort((a, b) => total(b[1], AROUND) - total(a[1], AROUND)), cell = (n: number) => (n / MB).toFixed(1).padStart(9);
    console.log(["MB".padEnd(22), ...GAME, "|", ...AROUND].map((h, i) => (i ? h.padStart(h === "|" ? 2 : 9) : h)).join(""));
    for (const [app, s] of rows) console.log(app.padEnd(22) + GAME.map((k) => cell(s[k])).join("") + " |" + AROUND.map((k) => cell(s[k])).join(""));
    process.exit(0);
  }
  const titles = (q: string) => list(Titles, "--state", "all", "--search", q, "--json", "number,title");
  const github = Promise.all([openIssues(), list(Comments, "--state", "open", "--json", "number,comments"), titles(`created:>=${since}`), titles(`closed:>=${since}`)]);
  github.catch(() => {}); // awaited below
  await Bun.sleep(0);
  const from = git("rev-list", "-1", "--first-parent", `--before=${since}`, head).trim();
  if (!from) throw new Error(`main has no commit from ${DAYS} days ago here (a shallow clone?)`);
  const before = tree(from), old = new Set(before.map((f) => f.path)), apps = [...new Set(files.map((f) => appOf(f.path)).filter((a) => a !== undefined))];
  all.push(...growth(before, files, authors(from, head)), ...copies(files), ...slower(times(from, before), times(head, files), (app, f) => old.has(inRepo(app, f))));
  const shared = code(head, "packages");
  for (const [app, mine] of Map.groupBy(files.filter((f) => /^apps\/.*\/public\//.test(f.path)), (f) => unitOf(f.path)))
    all.push(...unloaded(app, mine, code(head, mine[0]!.path.split("/public/")[0]!) + shared));

  const [rows, said, opened, closed] = await github, comments = new Map(said.map((i) => [i.number, i.comments]));
  const open = rows.map((i) => ({ ...i, comments: comments.get(i.number) ?? [] }));
  const state = stateFile("vitamins");
  let kept: Told = { told: {}, filed: {} };
  try { kept = Told(JSON.parse(readFileSync(state, "utf8"))); } catch { /* the first run, or a file it can't read: start over */ }
  all.push(...creep(open, opened, closed, apps, kept.filed, now));

  if (argv.includes("--all")) for (const l of print(all)) console.log(l);
  else {
    const { say, told } = fresh(all, kept.told), next = stateFile("vitamins", true);
    mkdirSync(dirname(next), { recursive: true });
    writeFileSync(next, JSON.stringify({ told, filed: Object.fromEntries(open.map((i) => [i.number, kept.filed[i.number] ?? i.body.length])) } satisfies Told));
    if (!argv.includes("--hold")) renameSync(next, state);
    for (const l of print(say)) console.log(l);
  }
}
