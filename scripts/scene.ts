// A game's scenes as data (apps/<app>/scenes/*.json, @rustybuns/util/lab/shotlist): list them, check one, shoot one.
// Each answers in a few lines.
//
//   bun run scene list fleet-commander                      each scene: seconds, takes, what it is
//   bun run scene check apps/fleet-commander/scenes/hail.json    the shape, cast names, anchors, assets, cues
//   bun run scene play fleet-commander hail                 a PNG in the middle of each take (at most 6)
//   bun run scene play fleet-commander hail --t 6.5         one PNG, at second 6.5
//   bun run scene contact apps/fleet-commander/scenes/hail.json    9 frames on one PNG
//   bun run scene schema > shotlist.schema.json             the JSON Schema, for an editor or a validator
//
// --out <dir> for the pictures (default: a folder under the system's temp), --frames <n> for contact, --url for a
// dev server already running. play and contact start the app's dev server and a headless Chrome (probe's own,
// scripts/chrome.ts, one of each for every frame) and ask the page's window.__scenes for each second.
//
// A game with scenes keeps its side in apps/<app>/src/story/anchors.ts (`export const STORY: SceneStage`), with no
// DOM, so check asks it which anchors, assets and cues there are.
import { existsSync, mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { basename, join, relative, resolve } from "node:path";
import { frames, problems, shotList, shotListSchema, type SceneStage, type ShotList } from "../packages/util/src/lab/shotlist.ts";
import { esc } from "../packages/util/src/index.ts";
import { appDir, appOf } from "./app-dirs.ts";
import { launchChrome, load, openTab, startVite, type Tab } from "./chrome.ts";
import { help } from "./help.ts";

const ROOT = resolve(import.meta.dir, "..");
const SIZE = { w: 1280, h: 720 };
const said = (e: unknown) => (e instanceof Error ? e.message : String(e));

export interface Args { verb: string; rest: string[]; t?: number; out?: string; url?: string; frames: number }
export function parse(argv: string[]): Args {
  const a: Args = { verb: argv[0] ?? "", rest: [], frames: 9 };
  for (let i = 1; i < argv.length; i++) {
    const v = argv[i]!;
    if (v === "--t") a.t = Number(argv[++i]);
    else if (v === "--frames") a.frames = Math.max(1, Math.min(48, Math.round(Number(argv[++i])) || 9));
    else if (v === "--out") a.out = argv[++i];
    else if (v === "--url") a.url = argv[++i];
    else a.rest.push(v);
  }
  return a;
}

const sceneDir = (app: string) => join(ROOT, appDir(app, ROOT), "scenes");
const files = (app: string) => (existsSync(sceneDir(app)) ? [...new Bun.Glob("*.json").scanSync(sceneDir(app))].sort().map((f) => join(sceneDir(app), f)) : []);

/** A scene named by its file, or by app and name. */
export function find(rest: string[]): { app: string; file: string } {
  const [first = "", second] = rest;
  if (second) return { app: first, file: second.endsWith(".json") ? resolve(second) : join(sceneDir(first), `${second}.json`) };
  const file = resolve(first), app = appOf(relative(ROOT, file));
  if (!first || !app) throw new Error("name a scene file under apps/<app>/, or an app and a scene");
  return { app, file };
}

async function stageOf(app: string): Promise<SceneStage> {
  const path = join(ROOT, appDir(app, ROOT), "src/story/anchors.ts");
  if (!existsSync(path)) throw new Error(`${app} has no src/story/anchors.ts: nothing resolves its cast`);
  const { STORY }: { STORY: SceneStage } = await import(path);
  return STORY;
}

async function read(file: string): Promise<unknown> {
  try { return await Bun.file(file).json(); } catch (e) { throw new Error(`${relative(ROOT, file)}: ${said(e)}`); }
}

/** One line for each thing wrong with `file`, a name that isn't its id among them. */
export async function check(app: string, file: string): Promise<string[]> {
  const json = await read(file), found = problems(json, await stageOf(app));
  if (!found.length && shotList(json).id !== basename(file, ".json")) found.push(`id: "${shotList(json).id}" is not the file's name`);
  return found;
}

export async function listLines(app: string): Promise<string[]> {
  const out: [number, string][] = [];
  for (const f of files(app)) {
    const bad = await check(app, f);
    if (bad.length) { out.push([Infinity, `${basename(f, ".json")}  BROKEN: ${bad[0]}`]); continue; }
    const l = shotList(await read(f));
    out.push([l.order ?? 0, `${l.id}  ${l.seconds} s, ${l.takes.length} take${l.takes.length > 1 ? "s" : ""}  ${l.about ?? ""}`]);
  }
  return out.length ? out.sort((a, b) => a[0] - b[0]).map(([, line]) => line) : [`${app} has no scenes/*.json`];
}

/** The seconds in the middle of each take, at most `max` of them, spread through the scene. */
export function takeMiddles(l: ShotList, max = 6): number[] {
  let from = 0;
  const all = l.takes.map((t) => { const mid = from + t.seconds / 2; from += t.seconds; return Math.round(mid * 100) / 100; });
  return all.length <= max ? all : Array.from({ length: max }, (_, i) => all[Math.floor((i * all.length) / max)]!);
}

/** The app's page open on a scene, with a way to hold it at a second and take the picture. */
async function onPage(app: string, id: string, url: string | undefined, run: (shoot: (t: number) => Promise<Buffer>, tab: Tab, sheet: (html: string, w: number, h: number) => Promise<Buffer>) => Promise<void>) {
  const server = url ? { url: url.replace(/\/?$/, "/"), stop: () => {} } : await startVite(join(ROOT, appDir(app, ROOT)));
  const chrome = await launchChrome();
  const png = async (tab: Tab) => Buffer.from((await tab.call("Page.captureScreenshot", { format: "png" })).data, "base64");
  try {
    const tab = await openTab(chrome.cdp, SIZE);
    await load(chrome.cdp, tab, new URL(`/?scene=${id}&t=0`, server.url).href, 1500);
    await run(async (t) => {
      const ok = await tab.eval(`window.__scenes.play(${JSON.stringify(id)}, ${Number(t)})`);
      if (ok !== true) throw new Error(`the page has no scene "${id}"`);
      return png(tab);
    }, tab, async (html, w, h) => {
      const dir = mkdtempSync(join(tmpdir(), "scene-sheet-")), page = join(dir, "sheet.html");
      writeFileSync(page, html);
      const sheet = await openTab(chrome.cdp, { w, h });
      await load(chrome.cdp, sheet, `file://${page}`, 500);
      return png(sheet);
    });
    if (tab.noise.length) console.log(`noise (${tab.noise.length}):\n  ${[...new Set(tab.noise)].slice(0, 6).join("\n  ")}`);
  } finally {
    chrome.stop();
    server.stop();
  }
}

/** The frames as a grid, each with its second. */
export function sheetHtml(title: string, shots: { t: number; png: Buffer }[], cols: number, cell: { w: number; h: number }): string {
  return `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#111;color:#eee;font:13px system-ui,sans-serif}
h1{margin:0;height:32px;line-height:32px;padding:0 8px;font-size:15px}main{display:grid;grid-template-columns:repeat(${cols},${cell.w}px);gap:4px;padding:0 4px}
figure{margin:0;position:relative;height:${cell.h}px}img{width:100%;height:100%;display:block}
figcaption{position:absolute;left:4px;top:4px;background:#000c;padding:1px 6px;border-radius:4px}</style><h1>${esc(title)}</h1>
<main>${shots.map((s) => `<figure><img src="data:image/png;base64,${s.png.toString("base64")}"><figcaption>${s.t} s</figcaption></figure>`).join("")}</main>`;
}

async function main(a: Args): Promise<number> {
  if (a.verb === "schema") { console.log(JSON.stringify(shotListSchema, null, 2)); return 0; }
  if (a.verb === "list" && a.rest[0]) { console.log((await listLines(a.rest[0])).join("\n")); return 0; }
  if (!["check", "play", "contact"].includes(a.verb) || !a.rest.length) {
    console.error("usage: bun run scene list <app> | check <file> | play <app> <file|name> [--t s] | contact <file> | schema");
    return 2;
  }
  const { app, file } = find(a.rest);
  const bad = await check(app, file);
  if (bad.length) { console.log(`${relative(ROOT, file)}:\n  ${bad.slice(0, 12).join("\n  ")}`); return 1; }
  const l = shotList(await read(file));
  if (a.verb === "check") { console.log(`ok: ${l.id}, ${l.seconds} s, ${l.takes.length} takes, ${l.events?.length ?? 0} events`); return 0; }
  const out = resolve(a.out ?? join(tmpdir(), "scenes", app));
  mkdirSync(out, { recursive: true });
  await onPage(app, l.id, a.url, async (shoot, _tab, sheet) => {
    if (a.verb === "play") {
      for (const t of a.t === undefined ? takeMiddles(l) : [a.t]) {
        const path = join(out, `${l.id}-${t}s.png`);
        await Bun.write(path, await shoot(t));
        console.log(path);
      }
      return;
    }
    const shots: { t: number; png: Buffer }[] = [];
    for (const t of frames(l.seconds, a.frames)) shots.push({ t, png: await shoot(t) });
    const cols = Math.min(3, shots.length), cell = { w: 480, h: 270 }, rows = Math.ceil(shots.length / cols);
    const path = join(out, `${l.id}-contact.png`);
    await Bun.write(path, await sheet(sheetHtml(`${app}: ${l.id}, ${l.seconds} s`, shots, cols, cell), cols * (cell.w + 4) + 4, 32 + rows * (cell.h + 4)));
    console.log(path);
  });
  return 0;
}

if (import.meta.main) {
  help(import.meta.path);
  try { process.exit(await main(parse(process.argv.slice(2)))); }
  catch (e) { console.error(said(e)); process.exit(1); }
}
