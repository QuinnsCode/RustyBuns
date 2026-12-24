// Every word of Mythic Masters beside the screen it shows on, in the order a player meets them: `bun run cms` opens
// http://localhost:4705. Each save changes those few characters in `content/*.json` or `src/*.ts`; reload the game to
// see them. The screens and where their buttons lead are cms/steps.ts, the words are found by cms/lines.ts, and the
// page is packages/cms/src/flow.ts.
//
//   bun run cms                      the editor (pictures in ~/.rustybuns/mythic-cms/)
//   bun run cms --shots              take every screen's pictures first, then open the editor
//   bun run cms --shots --only fire  just the screens whose id has "fire"
//   bun run cms --list               each screen with its count of lines, and quit
import { mkdirSync, statSync, writeFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, resolve } from "node:path";
import ts from "typescript";
import { launchChrome, load, openTab, startVite, waitFor } from "../../../scripts/chrome.ts";
import { flow, type Saved, type Seen, type Word } from "../../../packages/cms/src/flow.ts";
import { localOnly } from "../../../packages/cms/src/index.ts";
import { onPortOrFree, PORTS } from "../../../packages/util/src/ports.ts";
import { linesOf, written, type Line } from "./cms/lines.ts";
import { NOT_SHOWN, STEPS, type Step } from "./cms/steps.ts";

export const APP = resolve(import.meta.dir, "..");
interface At { file: string; line: Line; nth: number }

const glob = (g: string) => new RegExp(`^${g.split("*").map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*")}$`);
/** `file` alone is all of it; `file#path` is that path and all under it, `file#path!` only itself (`*` for anything). */
const claims = (pattern: string) => {
  const res = pattern.endsWith("!") ? [glob(pattern.slice(0, -1))] : [glob(pattern), glob(`${pattern}${pattern.includes("#") ? "/" : "#"}*`)];
  return (a: At) => res.some((re) => re.test(`${a.file}#${a.line.path}`));
};

/** The words of the app in `root`: which screen each line is on, and a way to change one. */
export function script(root = APP, steps: readonly Step[] = STEPS, skip: readonly string[] = NOT_SHOWN) {
  const read = new Map<string, { at: number; lines: At[] }>();
  const files = () => ["index.html", ...["content/**/*.json", "src/**/*.ts", "packs/*/*.json"].flatMap((g) => [...new Bun.Glob(g).scanSync(root)]).sort()];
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
      for (const p of s.from) { const is = claims(p); for (const a of free) if (is(a)) { mine.push(a); free.delete(a); } }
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
    return new Map([...[...out].map(([id, list]): [string, Word[]] => [id, of(list)]), ["unplaced", of(rest)]]);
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

const SIZES = { desktop: { w: 1280, h: 720, mobile: false }, phone: { w: 390, h: 844, mobile: true } } as const;
/** The words and buttons in view as the picture is taken. */
const COUNT = `(() => {
  const on = (e, r) => r.width > 1 && r.height > 1 && r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); let words = 0;
  for (let n; (n = walk.nextNode());) { const p = n.parentElement; if (!p || p.closest("script,style")) continue; const r = document.createRange(); r.selectNodeContents(n); if (on(p, r.getBoundingClientRect())) words += n.data.split(/\\s+/).filter((w) => /\\w/.test(w)).length; }
  return { words, buttons: [...document.querySelectorAll("button,a[href],input,select,[role=button]")].filter((e) => on(e, e.getBoundingClientRect())).length };
})()`;

/** Takes screens' pictures, one after another in one browser against one dev server. */
export async function shoot(list: readonly Step[], out: string, say: (id: string, no: string | null) => void = () => {}): Promise<void> {
  const chrome = await launchChrome();
  try {
    const vite = await startVite(APP);
    try {
      for (const s of list) {
        let no: string | null = s.shot ? null : "no way to stand on it yet";
        await Promise.all((s.shot ? Object.entries(SIZES) : []).map(async ([kind, size]) => {
          const tab = await openTab(chrome.cdp, size, size.mobile, true);
          try {
            await load(chrome.cdp, tab, new URL(s.shot!.path, vite.url).href, 1500);
            await waitFor(tab, "the game", "!!window.mythicMasters", 60_000);
            if (s.shot!.js) await tab.eval(`(async () => { const g = mythicMasters, wait = (ms) => new Promise((ok) => setTimeout(ok, ms)); ${s.shot!.js} })()`);
            await Bun.sleep(s.shot!.settle ?? 2000);
            const seen = await tab.eval<Seen>(COUNT), { data } = await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 82 });
            writeFileSync(join(out, `${s.id}-${kind}.jpg`), Buffer.from(data, "base64"));
            writeFileSync(join(out, `${s.id}-${kind}.json`), JSON.stringify(seen));
          } catch (e) { no = (e instanceof Error ? e.message : String(e)).split("\n")[0]!.slice(0, 200); }
          finally { await tab.close(); }
        }));
        say(s.id, no);
      }
    } finally { vite.stop(); }
  } finally { chrome.stop(); }
}

if (import.meta.main) {
  const argv = process.argv.slice(2), flag = (f: string) => { const i = argv.indexOf(f); return i < 0 ? undefined : argv[i + 1]; };
  const out = join(homedir(), ".rustybuns", "mythic-cms"), { words, save } = script();
  mkdirSync(out, { recursive: true });
  if (argv.includes("--list")) {
    for (const [id, w] of await words()) console.log(`${String(w.length).padStart(5)}  ${id}`);
    process.exit(0);
  }
  if (argv.includes("--shots")) {
    const only = flag("--only") ?? "";
    await shoot(STEPS.filter((s) => s.shot && s.id.includes(only)), out, (id, no) => console.log(no ? `no picture: ${id} (${no})` : `pictures: ${id}`));
  }
  const stops = [...STEPS, ...((await words()).get("unplaced")?.length ? [{ id: "unplaced", part: "Left over", name: "Words nobody placed", why: "Lines the list of screens does not know yet.", to: [] }] : [])];
  const handle = localOnly(flow({
    title: "Mythic Masters", stops, shots: out, words, save, canShoot: (id) => !!STEPS.find((s) => s.id === id)?.shot,
    shoot: async (id) => { let no: string | null = "no such screen"; try { await shoot(STEPS.filter((s) => s.id === id), out, (_, n) => { no = n; }); } catch (e) { no = String(e).slice(0, 200); } return no; },
  }));
  const { server } = onPortOrFree(Number(flag("--port") ?? PORTS.cmsMythic), (port) => Bun.serve({ hostname: "127.0.0.1", port, idleTimeout: 255, fetch: handle }));
  console.log(`Mythic Masters, every screen and word: http://localhost:${server.port} (pictures in ${out})`);
}
