// An app as the screens a person walks through: a graph of stops and the buttons between them, each with its picture on
// a computer and a phone, and every word on it in a box beside it. The screen you are on stands in front; every place
// its buttons lead is a window behind it, so you flow through the app the way a person does. Scrolling the words walks
// the whole app in order, for one pass over all of it. The map shows every stop at once, by how many presses deep it is.
//
// The caller says what the stops are (`to` is the state machine), where the words come from and how a picture is taken:
// `apps/mythic-masters/scripts/cms.ts` is the first. The page itself is flow-page.ts, bundled when the server starts.
import { join } from "node:path";
import { esc } from "./index.ts";

/** One screen, and where each of its buttons leads. */
export interface Stop { id: string; part: string; name: string; why: string; to?: { say: string; id: string }[] }

/** One line on a screen. `key` finds it again when it is saved. */
export interface Word { key: string; label: string; text: string; inside?: boolean; twins: number }

/** What a picture holds, counted in the page as it was taken. */
export interface Seen { words: number; buttons: number }

export type Kind = "desktop" | "phone";
export interface StopData extends Stop { lines: number; depth: number | null; canShoot: boolean; pics: Partial<Record<Kind, { at: number; seen: Seen | null }>> }
export interface FlowData { title: string; stops: StopData[] }
export type Saved = { ok: true; places: number } | { ok: false; no: string };

export interface FlowOptions {
  title: string;
  stops: Stop[];
  /** Folder of `<id>-desktop.jpg`, `<id>-phone.jpg` and a `.json` beside each with what was `Seen`. */
  shots: string;
  /** Every stop's lines, read fresh. */
  words: () => Promise<Map<string, Word[]>>;
  save: (key: string, was: string, now: string, everywhere: boolean) => Promise<Saved>;
  /** Takes one stop's pictures again: null when it worked, else why not. */
  shoot?: (id: string) => Promise<string | null>;
  canShoot?: (id: string) => boolean;
}

/** How many presses from the first stop each one is; a stop no button reaches has none. */
export function depths(stops: readonly Stop[]): Map<string, number> {
  const by = new Map(stops.map((s) => [s.id, s])), out = new Map<string, number>();
  const queue = stops.slice(0, 1).map((s) => ({ id: s.id, d: 0 }));
  for (const { id, d } of queue) {
    if (out.has(id) || !by.has(id)) continue;
    out.set(id, d);
    queue.push(...(by.get(id)!.to ?? []).map((t) => ({ id: t.id, d: d + 1 })));
  }
  return out;
}

const SHOT = /^[\w-]+-(?:desktop|phone)\.jpg$/;
const isSeen = (v: unknown): v is Seen => typeof v === "object" && v !== null && "words" in v && typeof v.words === "number" && "buttons" in v && typeof v.buttons === "number";
interface Edit { key: string; was: string; now: string; everywhere: boolean }
const isEdit = (v: unknown): v is Edit => typeof v === "object" && v !== null && "key" in v && typeof v.key === "string" && "was" in v && typeof v.was === "string"
  && "now" in v && typeof v.now === "string" && "everywhere" in v && typeof v.everywhere === "boolean";

/** The editor as a request handler. Wrap it in `localOnly` (index.ts) to serve it. */
export function flow({ title, stops, shots, words, save, shoot, canShoot = () => true }: FlowOptions): (req: Request) => Promise<Response> {
  const deep = depths(stops);
  let page: Promise<string> | undefined;
  const script = () => page ??= Bun.build({ entrypoints: [join(import.meta.dir, "flow-page.ts")], target: "browser", minify: true }).then((b) => b.outputs[0]!.text());
  const pic = async (id: string, kind: Kind) => {
    const f = Bun.file(join(shots, `${id}-${kind}.jpg`));
    if (!(await f.exists())) return {};
    const seen: unknown = await Bun.file(join(shots, `${id}-${kind}.json`)).json().catch(() => null);
    return { [kind]: { at: f.lastModified, seen: isSeen(seen) ? seen : null } };
  };
  const data = async (s: Stop, lines: number): Promise<StopData> =>
    ({ ...s, lines, depth: deep.get(s.id) ?? null, canShoot: !!shoot && canShoot(s.id), pics: { ...await pic(s.id, "desktop"), ...await pic(s.id, "phone") } });

  return async (req) => {
    const url = new URL(req.url), [, what = "", id = ""] = url.pathname.split("/").map(decodeURIComponent);
    if (req.method === "POST") {
      // JSON only and from this page only: another site's form can send neither
      if (req.headers.get("origin") !== url.origin || !req.headers.get("content-type")?.startsWith("application/json")) return new Response("Cross-site request refused", { status: 403 });
      if (what === "save") {
        const edit: unknown = await req.json().catch(() => null);
        return isEdit(edit) ? Response.json(await save(edit.key, edit.was, edit.now, edit.everywhere)) : new Response("Not an edit", { status: 400 });
      }
      const s = stops.find((x) => x.id === id);
      if (what !== "shoot" || !s || !shoot) return new Response("Not found", { status: 404 });
      const no = await shoot(id);
      return Response.json(no ? { no } : { stop: await data(s, (await words()).get(id)?.length ?? 0) });
    }
    if (what === "") return new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title><link rel="icon" href="data:,"><style>${CSS}</style><div id="app"></div><script type="module" src="/page.js"></script></html>`, { headers: { "content-type": "text/html; charset=utf-8" } });
    if (what === "page.js") return new Response(await script(), { headers: { "content-type": "text/javascript; charset=utf-8" } });
    if (what === "flow.json") {
      const all = await words();
      return Response.json({ title, stops: await Promise.all(stops.map((s) => data(s, all.get(s.id)?.length ?? 0))) } satisfies FlowData);
    }
    if (what === "words") { const w = (await words()).get(id); return w ? Response.json(w) : new Response("Not found", { status: 404 }); }
    if (what === "find") {
      const q = (url.searchParams.get("q") ?? "").toLowerCase();
      const hits = q.length < 2 ? [] : [...await words()].flatMap(([stop, ws]) => ws.filter((w) => w.text.toLowerCase().includes(q)).map((w) => ({ stop, key: w.key, text: w.text })));
      return Response.json({ total: hits.length, hits: hits.slice(0, 40) });
    }
    if (what === "shot" && SHOT.test(id)) {
      const f = Bun.file(join(shots, id));
      if (await f.exists()) return new Response(f, { headers: { "content-type": "image/jpeg", "cache-control": "max-age=31536000" } });
    }
    return new Response("Not found", { status: 404 });
  };
}

const CSS = `:root{--bg:#f4f3f0;--card:#fff;--fg:#161616;--muted:#62605c;--line:#dcd9d2;--accent:#c2410c;--bad:#b42318;--sans:"Geist",ui-sans-serif,system-ui,sans-serif;color-scheme:light}
@media(prefers-color-scheme:dark){:root{--bg:#121212;--card:#1c1c1c;--fg:#f1f0ee;--muted:#a5a29c;--line:#353331;--accent:#fb8a4c;--bad:#ff8a80;color-scheme:dark}}
*{box-sizing:border-box}[hidden]{display:none!important}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.5 var(--sans)}
button,input,textarea{font:inherit;color:inherit}button{cursor:pointer;background:var(--card);border:1px solid var(--line);border-radius:7px;padding:5px 11px}button:hover{border-color:var(--fg)}
button[aria-pressed=true]{background:var(--fg);color:var(--bg);border-color:var(--fg)}:focus-visible{outline:2px solid var(--accent);outline-offset:1px}
#app{height:100dvh;display:grid;grid-template-rows:auto minmax(0,1fr)}
.top{display:flex;flex-wrap:wrap;gap:8px 14px;align-items:center;padding:9px 16px;border-bottom:1px solid var(--line)}
.top h1{font-size:15px;margin:0}.set{display:flex;gap:4px}.top .done{color:var(--muted);margin-left:auto}
.find{position:relative}.find input{width:210px;background:var(--card);border:1px solid var(--line);border-radius:7px;padding:5px 10px}
.hits{position:absolute;z-index:50;top:calc(100% + 4px);left:0;width:min(460px,90vw);max-height:60vh;overflow:auto;background:var(--card);border:1px solid var(--line);border-radius:9px;box-shadow:0 14px 34px #0004;padding:5px}
.hits button{display:block;width:100%;text-align:left;border:0;padding:6px 9px;background:none}.hits button:hover{background:var(--bg)}.hits small{display:block;color:var(--muted)}
.walk{display:grid;grid-template-columns:minmax(0,1.35fr) minmax(380px,1fr);min-height:0}
.stage{display:flex;flex-direction:column;gap:10px;min-height:0;padding:12px 16px;overflow:hidden}
.crumbs{display:flex;gap:4px;align-items:center;overflow:hidden;white-space:nowrap;color:var(--muted);min-height:32px}.crumbs button{border:0;background:none;padding:3px 6px;color:var(--muted)}.crumbs button:hover{color:var(--fg)}
.stack{position:relative;flex:1;min-height:0}
.win{position:absolute;padding:0;margin:0;overflow:hidden;text-align:left;border:1px solid var(--line);border-radius:9px;background:var(--card);box-shadow:0 8px 24px #0003;display:flex;flex-direction:column;transition:transform .18s,left .25s,top .25s}
.win .bar{flex:none;height:27px;padding:0 10px;display:flex;gap:8px;align-items:center;font-size:13px;font-weight:600;white-space:nowrap;overflow:hidden;border-bottom:1px solid var(--line)}
.win .bar small{font-weight:400;color:var(--muted)}.win img,.win .none{width:100%;flex:1;min-height:0;object-fit:cover;object-position:top;display:block}
.win .none{display:grid;place-items:center;color:var(--muted);font-size:13px;padding:12px;text-align:center;background:var(--bg)}
.tile:hover,.tile:focus-visible{z-index:40!important;transform:translateX(-14px);border-color:var(--accent)}
.tile.deeper{box-shadow:5px -5px 0 -1px var(--card),5px -5px 0 0 var(--line),10px -10px 0 -2px var(--card),10px -10px 0 -1px var(--line),0 8px 24px #0003}
.front{z-index:30;border-color:var(--fg)}.front img{object-fit:contain;background:#000}
.gone .win{transition:none}
.read{display:flex;flex-wrap:wrap;gap:8px 18px;align-items:center;font-size:13px;min-height:58px}.read canvas{height:54px;border-radius:5px;image-rendering:pixelated}
.sw{display:flex;border:1px solid var(--line);border-radius:6px}.sw i{width:20px;height:20px}.sw i:first-child{border-radius:5px 0 0 5px}.sw i:last-child{border-radius:0 5px 5px 0}.read .muted,.muted{color:var(--muted)}
.words{overflow-y:auto;padding:0 18px 40vh;border-left:1px solid var(--line);background:var(--card)}
.words section{padding:18px 0 26px}.words h2{font-size:21px;line-height:1.2;margin:0}.words .part{font-size:13px;color:var(--muted);margin:0 0 2px}.words .head{display:flex;gap:12px;align-items:start;justify-content:space-between}
.words .why{color:var(--muted);margin:4px 0 10px}.tick{display:flex;gap:6px;align-items:center;white-space:nowrap;font-size:14px}.tick input{width:17px;height:17px;accent-color:var(--accent)}
.line{padding:5px 0}.line.in{padding-left:22px}.line label.l{display:block;font-size:12px;color:var(--muted)}
.line textarea{display:block;width:100%;field-sizing:content;min-height:36px;resize:none;background:var(--bg);border:1px solid transparent;border-radius:7px;padding:6px 10px;line-height:1.5}
.line textarea:hover{border-color:var(--line)}.line.edited textarea{border-color:var(--accent)}.line.hit textarea{outline:2px solid var(--accent)}
.note{display:flex;gap:10px;align-items:center;font-size:13px;color:var(--muted);min-height:0}.note .no{color:var(--bad)}.note button{padding:1px 8px;font-size:13px}.note label{display:flex;gap:5px;align-items:center}
.map{overflow:auto;position:relative;min-height:0}.cols{display:flex;gap:64px;padding:18px 24px 60px;width:max-content;position:relative}
.col{width:176px;display:flex;flex-direction:column;gap:14px}.col h2{font-size:13px;margin:0;color:var(--muted);font-weight:600}
.node{padding:0;overflow:hidden;text-align:left;position:relative;z-index:1;font-size:13px;line-height:1.25}.node img,.node .none{width:100%;aspect-ratio:16/9;object-fit:cover;object-position:top;display:block}.node .none{background:var(--bg)}
.phone .node img{aspect-ratio:3/4}.node b{display:block;padding:6px 8px 2px}.node small{display:block;padding:0 8px 7px;color:var(--muted)}.node.lit{border-color:var(--accent)}.node.off{opacity:.35}
.map svg{position:absolute;inset:0;pointer-events:none}.map path{fill:none;stroke:var(--line);stroke-width:1.2}.map path.lit{stroke:var(--accent);stroke-width:2.2}
@media(max-width:900px){.walk{grid-template-columns:1fr;grid-template-rows:46dvh minmax(0,1fr)}.words{border-left:0;border-top:1px solid var(--line)}.read{display:none}}
@media(prefers-reduced-motion:reduce){.win{transition:none}}`;
