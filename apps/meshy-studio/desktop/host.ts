// The desktop backend. It owns the Meshy key, the workspace and every Meshy call;
// the browser UI only ever talks to these routes.
//
//   GET  /api/status                      key present? (never any of the key), open workspace, recent, settings
//   POST /api/key {key}                   check it with Meshy (free balance call), then save it
//   DELETE /api/key                       forget it
//   GET  /api/balance                     credits left
//   POST /api/settings {maxQueued?, confirmSends?, batchCap?}   queue limit and spend guards
//   GET  /api/fs/list?dir=  POST /api/fs/pick      choose a workspace folder
//   POST /api/workspace/open {dir}  POST /api/workspace/close
//   GET  /api/jobs                        every card, the folders and presets
//   POST /api/jobs/{send,texture,op,retry}             spend credits: each checks the spend guards first
//   POST /api/jobs/{cancel,drop-op,edit,edit-many,move,combine,split}   card changes (free)
//   POST /api/concepts {kind, params, folder, name, references?, credits}   Text/Image to Image
//   POST /api/concepts/cancel {id}
//   POST /api/create/text {folder, name, prompt}   a Text to 3D card (writes <name>.prompt.txt)
//   GET  /api/animations?search=&category=   Meshy's animation library (free)
//   GET  /api/usage?...                   billed tasks (Studio and Enterprise plans)
//   POST /api/presets {presets}           save the preset editor
//   POST /api/sync {dir, engine} | {off}  also copy finished models into a game engine's folder (confirms it on this computer)
//   POST /api/blender {keys?}             open finished models in Blender
//   POST /api/folders {name}              new organizing folder in 000
//   POST /api/upload?folder=&name=        an image dropped on the window (50 MB at most)
//   POST /api/reveal {stage}              open a stage folder in Finder / Explorer
//   POST /api/gemini-key {key}  DELETE /api/gemini-key   the Gemini key for pictures, kept like the Meshy key
//   GET  /api/pictures                    the Pictures step: checks a batch at Gemini, saves what came back
//   POST /api/pictures/{queue,prefaces,send,redo}       the queue.json, the prefaces, a confirmed batch, a redo
//   GET  /img/<key>                       a card's image

import type { HostContext } from "@rustybuns/shell-bun";
import { chmodSync, existsSync, mkdirSync, readdirSync, readFileSync, statSync, unlinkSync } from "node:fs";
import { homedir } from "node:os";
import { basename, dirname, join, resolve } from "node:path";
import { Meshy, MeshyError } from "../engine/meshy.ts";
import { IMAGE_EXT } from "../engine/labels.ts";
import { findBlender, openInBlender } from "../engine/blender.ts";
import { cleanFolder, INBOX, PROMPT_EXT, RAW, READY, SENT, Workspace, type Engine } from "../engine/workspace.ts";
import { estimateConcept, type ConceptParams, type OpKind, type OpParams } from "../engine/ops.ts";
import { json, parseJson, readBody as body } from "@rustybuns/util/http";
import { obj, opt, str } from "@rustybuns/util/guard";
import { Gemini, GeminiError } from "../engine/gemini.ts";
import { Pictures, TO_CHECK } from "../engine/pictures.ts";

const OP_KINDS: OpKind[] = ["retexture", "refine", "remesh", "resize", "uv-unwrap", "convert", "rig", "motion", "animate"];

let ws: Workspace | null = null;
let keyCache: string | null | undefined;
let pics: Pictures | null = null;
let geminiCache: string | null | undefined;

const bad = (msg: string, status = 400) => json({ error: msg }, status);
const expand = (p: string) => resolve(p.replace(/^~(?=$|\/)/, homedir()));
// Nested payloads (a card patch, op or concept params, presets) go to the Workspace method that checks them field by field.
const checkedBy = <T,>(v: unknown, fallback: T): T => (v && typeof v === "object" ? v : fallback) as T;
const strings = (v: unknown) => (Array.isArray(v) ? v.map(String) : undefined);

/** Test hook. */
export function _reset() { ws?.stop(); ws = null; pics = null; keyCache = undefined; geminiCache = undefined; }

// The key lives in the app's data dir, readable by this user only. Never in the workspace.
const keyFile = (ctx: HostContext) => join(ctx.dataDir, "meshy-key");
function readKey(ctx: HostContext): string | null {
  if (process.env.MESHY_API_KEY) return process.env.MESHY_API_KEY;
  if (keyCache === undefined) keyCache = existsSync(keyFile(ctx)) ? readFileSync(keyFile(ctx), "utf8").trim() || null : null;
  return keyCache ?? null;
}

// The Gemini key (pictures only) is kept the same way, in its own file.
const geminiFile = (ctx: HostContext) => join(ctx.dataDir, "gemini-key");
function readGemini(ctx: HostContext): string | null {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY;
  if (geminiCache === undefined) geminiCache = existsSync(geminiFile(ctx)) ? readFileSync(geminiFile(ctx), "utf8").trim() || null : null;
  return geminiCache ?? null;
}
const Redo = obj({ file: str(200), prompt: opt(str(4000, { min: 0 })), example: opt(obj({ name: str(200), data: str(Infinity) })) });

export interface Settings {
  maxQueued: number;
  /** Show the cost and ask before anything is sent. */
  confirmSends: boolean;
  /** Refuse any one send over this many credits. 0 = no limit. */
  batchCap: number;
}
const DEFAULTS: Settings = { maxQueued: 10, confirmSends: true, batchCap: 300 };
async function settings(ctx: HostContext): Promise<Settings> {
  try { return { ...DEFAULTS, ...(await Bun.file(join(ctx.dataDir, "settings.json")).json()) }; } catch { return { ...DEFAULTS }; }
}

/** The spend guards, checked here and not only in the UI: the batch limit, then the real balance. */
async function guard(ctx: HostContext, credits: number, confirmed?: number): Promise<string | null> {
  if (!credits) return null;
  if (confirmed !== undefined && credits > confirmed) return `This batch now costs about ${credits} credits, more than the ${confirmed} you confirmed. Check it again.`;
  const { batchCap } = await settings(ctx);
  if (batchCap > 0 && credits > batchCap) return `About ${credits} credits is over your ${batchCap}-credit batch limit (Settings). Send fewer, or raise the limit.`;
  const key = readKey(ctx);
  if (!key) return null; // the batch pauses on its own and asks for a key
  const { balance } = await new Meshy(key).balance();
  if (credits > balance) return `About ${credits} credits needed, but the account has ${balance}.`;
  return null;
}
async function recent(ctx: HostContext): Promise<string[]> {
  try { return await Bun.file(join(ctx.dataDir, "recent.json")).json(); } catch { return []; }
}
async function remember(ctx: HostContext, dir: string) {
  const list = [dir, ...(await recent(ctx)).filter((d) => d !== dir)].slice(0, 10);
  await Bun.write(join(ctx.dataDir, "recent.json"), JSON.stringify(list));
}

async function pickFolder(prompt = "Pick a workspace folder for Meshy batches"): Promise<string | null> {
  prompt = prompt.replace(/["\\]/g, "").slice(0, 120);
  const cmd = process.platform === "darwin"
    ? ["osascript", "-e", `POSIX path of (choose folder with prompt "${prompt}")`]
    : process.platform === "win32"
      ? ["powershell", "-NoProfile", "-Command", "Add-Type -AssemblyName System.Windows.Forms; $d = New-Object System.Windows.Forms.FolderBrowserDialog; if ($d.ShowDialog() -eq 'OK') { $d.SelectedPath }"]
      : Bun.which("zenity") ? ["zenity", "--file-selection", "--directory", `--title=${prompt}`] : null;
  if (!cmd) return null;
  const p = Bun.spawn(cmd, { stdout: "pipe", stderr: "ignore" });
  const out = (await new Response(p.stdout).text()).trim();
  await p.exited;
  return out ? out.replace(/\/$/, "") : "";
}

function reveal(path: string) {
  const cmd = process.platform === "darwin" ? ["open", path] : process.platform === "win32" ? ["explorer", path] : ["xdg-open", path];
  Bun.spawn(cmd, { stdout: "ignore", stderr: "ignore" });
}

// The engine folders the user picked here, per workspace. A workspace's own config can't
// add one: a shared or downloaded workspace's folder waits until it's confirmed in Settings.
const trustFile = (ctx: HostContext) => join(ctx.dataDir, "sync-confirmed.json");
async function confirmedSyncs(ctx: HostContext): Promise<Record<string, string>> {
  try { return await Bun.file(trustFile(ctx)).json(); } catch { return {}; }
}
async function confirmSync(ctx: HostContext, workspace: string, dir: string | null) {
  const all = await confirmedSyncs(ctx);
  if (dir) all[workspace] = dir; else delete all[workspace];
  await Bun.write(trustFile(ctx), JSON.stringify(all));
}

const MAX_UPLOAD = 50 * 1024 * 1024;
/** The request body, or null past max bytes (read in chunks, so a huge upload is never held whole). */
async function readCapped(req: Request, max: number): Promise<Uint8Array | null> {
  if (Number(req.headers.get("content-length") ?? 0) > max) return null;
  const chunks: Uint8Array[] = [];
  let n = 0;
  const reader = req.body?.getReader();
  for (let r = await reader?.read(); r && !r.done; r = await reader!.read()) {
    n += r.value.byteLength;
    if (n > max) { await reader!.cancel(); return null; }
    chunks.push(r.value);
  }
  return Buffer.concat(chunks);
}

const TYPES: Record<string, string> = { png: "image/png", jpg: "image/jpeg", jpeg: "image/jpeg" };

export default {
  async fetch(req: Request, ctx: HostContext): Promise<Response | null> {
    const url = new URL(req.url);
    const path = url.pathname;
    try {
      if (path.startsWith("/img/")) {
        const j = ws?.jobs.get(decodeURIComponent(path.slice(5)));
        if (!j) return bad("not found", 404);
        const view = Number(url.searchParams.get("view") ?? 0);
        const p = ws!.inputPaths(j)[view] ?? "";
        if (j.source === "text") return bad("not an image", 404);
        if (!existsSync(p)) return bad("not found", 404);
        return new Response(Bun.file(p), { headers: { "content-type": TYPES[p.split(".").pop()!.toLowerCase()] ?? "application/octet-stream", "cache-control": "no-cache" } });
      }
      if (!path.startsWith("/api/")) return null;

      if (path === "/api/status") {
        const key = readKey(ctx);
        return json({
          hasKey: !!key, keyFromEnv: !!process.env.MESHY_API_KEY,
          hasGeminiKey: !!readGemini(ctx), geminiKeyFromEnv: !!process.env.GEMINI_API_KEY, blender: !!findBlender(),
          workspace: ws && { dir: ws.dir, name: basename(ws.dir) },
          recent: await recent(ctx), home: homedir(), settings: await settings(ctx),
        });
      }
      if (path === "/api/key" && req.method === "POST") {
        const key = String((await body<"key">(req)).key ?? "").trim();
        if (!key) return bad("paste a key first");
        let balance: number;
        try { balance = (await new Meshy(key).balance()).balance; }
        catch (e) { return bad(e instanceof MeshyError ? e.friendly : String(e), e instanceof MeshyError && e.status === 401 ? 401 : 502); }
        await Bun.write(keyFile(ctx), key);
        try { chmodSync(keyFile(ctx), 0o600); } catch {}
        keyCache = key;
        return json({ balance });
      }
      if (path === "/api/key" && req.method === "DELETE") {
        if (existsSync(keyFile(ctx))) unlinkSync(keyFile(ctx));
        keyCache = null;
        return json({ ok: true });
      }
      if (path === "/api/gemini-key" && req.method === "POST") {
        const key = String((await body<"key">(req)).key ?? "").trim();
        if (!key) return bad("paste a key first");
        try { await new Gemini(key).check(); }
        catch (e) { return bad(e instanceof GeminiError ? e.friendly : String(e), e instanceof GeminiError && e.friendly.includes("rejected") ? 401 : 502); }
        await Bun.write(geminiFile(ctx), key);
        try { chmodSync(geminiFile(ctx), 0o600); } catch {}
        geminiCache = key;
        return json({ ok: true });
      }
      if (path === "/api/gemini-key" && req.method === "DELETE") {
        if (existsSync(geminiFile(ctx))) unlinkSync(geminiFile(ctx));
        geminiCache = null;
        return json({ ok: true });
      }
      if (path === "/api/balance") {
        const key = readKey(ctx);
        if (!key) return bad("no API key", 401);
        try { return json(await new Meshy(key).balance()); }
        catch (e) { return bad(e instanceof MeshyError ? e.friendly : String(e), 502); }
      }
      if (path === "/api/settings" && req.method === "POST") {
        const b = await body<"maxQueued" | "confirmSends" | "batchCap">(req);
        const next = await settings(ctx);
        if (b.maxQueued !== undefined) {
          const n = Math.round(Number(b.maxQueued));
          if (!(n >= 1 && n <= 100)) return bad("queue limit is 1 to 100");
          next.maxQueued = n;
        }
        if (b.confirmSends !== undefined) next.confirmSends = !!b.confirmSends;
        if (b.batchCap !== undefined) {
          const n = Math.round(Number(b.batchCap));
          if (!(n >= 0)) return bad("batch limit is 0 (none) or more credits");
          next.batchCap = n;
        }
        await Bun.write(join(ctx.dataDir, "settings.json"), JSON.stringify(next));
        if (ws) ws.maxQueued = next.maxQueued;
        return json(next);
      }

      if (path === "/api/fs/list") {
        const dir = expand(url.searchParams.get("dir") || homedir());
        const entries = readdirSync(dir, { withFileTypes: true });
        return json({
          dir, parent: dirname(dir),
          dirs: entries.filter((d) => d.isDirectory() && !d.name.startsWith(".")).map((d) => d.name).sort(),
          isWorkspace: entries.some((d) => d.name === INBOX),
        });
      }
      if (path === "/api/fs/pick" && req.method === "POST") {
        const prompt = (await body<"prompt">(req)).prompt;
        const dir = await pickFolder(typeof prompt === "string" && prompt ? prompt : undefined);
        return json({ supported: dir !== null, dir: dir || null });
      }
      if (path === "/api/workspace/open" && req.method === "POST") {
        const raw = String((await body<"dir">(req)).dir ?? "");
        if (!raw) return bad("dir required");
        const dir = expand(raw);
        if (!existsSync(dir) || !statSync(dir).isDirectory()) return bad(`not a folder: ${dir}`, 404);
        ws?.stop();
        ws = new Workspace(dir, () => readKey(ctx), (await settings(ctx)).maxQueued);
        const confirmed = await confirmedSyncs(ctx);
        await ws.open({ trustSync: (s) => confirmed[resolve(dir)] === s.dir });
        ws.start();
        const opened = pics = await new Pictures(ws.dir, () => readGemini(ctx)).open();
        // Texture, remesh, rig and animation wait for the owner's approval on the Asset Queue.
        ws.waits = (file) => opened.wait(file);
        await remember(ctx, ws.dir);
        return json({ dir: ws.dir, name: basename(ws.dir) });
      }
      if (path === "/api/workspace/close" && req.method === "POST") { ws?.stop(); ws = null; pics = null; return json({ ok: true }); }

      if (path === "/api/animations") {
        const key = readKey(ctx);
        if (!key) return bad("no API key", 401);
        try { return json(await new Meshy(key).library({ search: url.searchParams.get("search") ?? undefined, category: url.searchParams.get("category") ?? undefined })); }
        catch (e) { return bad(e instanceof MeshyError ? e.friendly : String(e), 502); }
      }
      if (path === "/api/usage") {
        const key = readKey(ctx);
        if (!key) return bad("no API key", 401);
        const q = Object.fromEntries(url.searchParams);
        try { return json(await new Meshy(key).usage({ ...q, page_num: q.page_num ? Number(q.page_num) : undefined, page_size: q.page_size ? Number(q.page_size) : undefined })); }
        catch (e) {
          if (e instanceof MeshyError && e.status === 403) return bad("Usage history comes with Meshy's Studio and Enterprise plans.", 403);
          return bad(e instanceof MeshyError ? e.friendly : String(e), 502);
        }
      }
      if (!ws) return bad("no workspace open", 409);
      if (path.startsWith("/api/pictures") && pics) {
        const p = pics;
        const act = path.slice("/api/pictures".length);
        try {
          if (act === "" && req.method === "GET") {
            try { await p.poll(); } catch (e) { return json({ ...p.summary(), error: e instanceof GeminiError ? e.friendly : (e as Error).message }); }
          } else if (req.method !== "POST") return bad("no such route", 404);
          else if (act === "/queue") {
            const data = await readCapped(req, MAX_UPLOAD);
            if (!data) return bad("queue.json is too big", 413);
            const loaded = await p.setQueue(parseJson(new TextDecoder().decode(data)));
            if (ws) ws.version++;
            return json({ ...p.summary(), loaded });
          } else if (act === "/prefaces") await p.setPrefaces(await body<"character" | "props" | "suffix">(req));
          else if (act === "/send") {
            const b = await body<"test" | "dollars">(req);
            if (typeof b.dollars !== "number") return bad("confirm the price first", 402);
            const sent = await p.send(b.test === true, b.dollars);
            return json({ ...p.summary(), sent });
          } else if (act === "/redo") {
            const data = await readCapped(req, MAX_UPLOAD);
            if (!data) return bad("the example picture is too big", 413);
            const r = Redo(parseJson(new TextDecoder().decode(data)));
            await p.redo(r.file, { prompt: r.prompt, example: r.example && { name: r.example.name, data: Buffer.from(r.example.data, "base64") } });
          } else return bad("no such route", 404);
        } catch (e) {
          return bad(e instanceof GeminiError ? e.friendly : String((e as Error).message ?? e));
        }
        return json(p.summary());
      }
      if (path === "/api/jobs") {
        await ws.scan();
        return json(ws.summary());
      }
      if (path.startsWith("/api/jobs/") && req.method === "POST") {
        const b = await body<"keys" | "credits" | "draft" | "kind" | "params" | "then" | "key" | "op" | "patch" | "prompt" | "folder">(req);
        const act = path.slice("/api/jobs/".length);
        try {
          const keys = strings(b.keys);
          const confirmed = b.credits === undefined ? undefined : Number(b.credits);
          if (act === "send") {
            const stop = await guard(ctx, ws.estimate(keys, { draft: !!b.draft }).credits, confirmed);
            if (stop) return bad(stop, 402);
            await ws.send(keys, { draft: !!b.draft });
          } else if (act === "texture") {
            const stop = await guard(ctx, ws.estimateTexture(keys).credits, confirmed);
            if (stop) return bad(stop, 402);
            await ws.textureModels(keys);
          } else if (act === "op") {
            const kind = String(b.kind) as OpKind;
            if (!OP_KINDS.includes(kind)) return bad("unknown step");
            const ops = [{ kind, params: b.params }, ...(Array.isArray(b.then) ? b.then : [])].map((o) => ({ kind: o?.kind as OpKind, params: checkedBy<OpParams[OpKind]>(o?.params, {}) }));
            for (const o of ops) if (!OP_KINDS.includes(o.kind)) return bad("unknown step");
            const total = ops.reduce((n, o) => n + ws!.estimateOp(keys ?? [], o.kind, o.params).credits, 0);
            const stop = await guard(ctx, total, confirmed);
            if (stop) return bad(stop, 402);
            const skipped: string[] = [];
            for (const o of ops) skipped.push(...await ws.addOp(keys ?? [], o.kind, o.params));
            ws.tick();
            return json({ ...ws.summary(), skipped });
          } else if (act === "retry") {
            const j = ws.get(String(b.key));
            const stop = await guard(ctx, ws.retryCost(j), confirmed);
            if (stop) return bad(stop, 402);
            await ws.retry(j.key);
          }
          else if (act === "cancel") await ws.cancel(String(b.key), b.op ? String(b.op) : undefined);
          else if (act === "drop-op") await ws.dropOp(String(b.key), String(b.op));
          else if (act === "edit") await ws.edit(String(b.key), checkedBy(b.patch, {}));
          else if (act === "edit-many") return json({ ...ws.summary(), skipped: await ws.editMany(keys ?? [], checkedBy(b.patch, {})) });
          else if (act === "combine") await ws.combine(keys ?? []);
          else if (act === "prompt") await ws.setPrompt(String(b.key), String(b.prompt ?? ""));
          else if (act === "split") await ws.split(String(b.key));
          else if (act === "move") {
            const f = cleanFolder(String(b.folder ?? ""));
            if (f === null) return bad("bad folder");
            await ws.move(String(b.key), f);
          } else return bad("no such action", 404);
        } catch (e) {
          return bad(e instanceof MeshyError ? e.friendly : String((e as Error).message ?? e));
        }
        if (act === "send" || act === "texture" || act === "retry") ws.tick();
        return json(ws.summary());
      }
      if (path === "/api/concepts" && req.method === "POST") {
        const b = await body<"kind" | "folder" | "params" | "credits" | "name" | "references">(req);
        const kind = b.kind === "image-to-image" ? "image-to-image" : "text-to-image";
        const params = checkedBy<ConceptParams>(b.params, {} as ConceptParams);
        const folder = cleanFolder(String(b.folder ?? ""));
        if (folder === null) return bad("bad folder");
        try {
          const stop = await guard(ctx, estimateConcept(kind, params.ai_model), b.credits === undefined ? undefined : Number(b.credits));
          if (stop) return bad(stop, 402);
          await ws.addConcept(kind, params, { folder, name: String(b.name ?? ""), references: strings(b.references) });
        } catch (e) { return bad(e instanceof MeshyError ? e.friendly : (e as Error).message); }
        ws.tick();
        return json(ws.summary());
      }
      if (path === "/api/concepts/cancel" && req.method === "POST") {
        try { await ws.cancelConcept(String((await body<"id">(req)).id)); } catch (e) { return bad((e as Error).message); }
        return json(ws.summary());
      }
      if (path === "/api/create/text" && req.method === "POST") {
        const b = await body<"folder" | "name" | "prompt">(req);
        const folder = cleanFolder(String(b.folder ?? ""));
        const name = String(b.name ?? "").trim();
        const prompt = String(b.prompt ?? "").trim();
        if (folder === null || !/^[^/\\:*?"<>|.][^/\\:*?"<>|]*$/.test(name)) return bad("give it a file name");
        if (!prompt) return bad("write a prompt");
        if (prompt.length > 800) return bad("Text to 3D prompts are 800 characters at most");
        const file = ws.path(INBOX, folder, `${name}.prompt.txt`);
        if (existsSync(file)) return bad(`${name}.prompt.txt already exists there`);
        mkdirSync(dirname(file), { recursive: true });
        await Bun.write(file, prompt + "\n");
        await ws.scan();
        return json(ws.summary());
      }
      if (path === "/api/presets" && req.method === "POST") {
        try { await ws.setPresets(checkedBy((await body<"presets">(req)).presets, [])); } catch (e) { return bad((e as Error).message); }
        return json(ws.summary());
      }
      if (path === "/api/sync" && req.method === "POST") {
        const b = await body<"off" | "engine" | "dir">(req);
        if (b.off) { await ws.setSync(null); await confirmSync(ctx, ws.dir, null); }
        else {
          const engine = String(b.engine ?? "folder") as Engine;
          if (!["unity", "unreal", "blender", "folder"].includes(engine)) return bad("unknown engine");
          const dir = String(b.dir ?? "");
          if (!dir) return bad("pick a folder");
          try { await ws.setSync({ dir: expand(dir), engine }); } catch (e) { return bad((e as Error).message); }
          await confirmSync(ctx, ws.dir, ws.sync!.dir);
        }
        return json(ws.summary());
      }
      if (path === "/api/blender" && req.method === "POST") {
        const keys = strings((await body<"keys">(req)).keys);
        const files = [...ws.jobs.values()].filter((j) => j.state === "done" && j.ready && (!keys || keys.includes(j.key)))
          .flatMap((j) => [j.ready!, ...(j.readyExtras ?? [])].map((f) => ws!.path(READY, f)));
        if (!files.length) return bad("no finished models to open");
        if (!openInBlender(files)) return bad("Blender wasn't found. Install it, or set BLENDER_PATH.", 404);
        return json({ opened: files.length });
      }
      if (path === "/api/folders" && req.method === "POST") {
        const f = cleanFolder(String((await body<"name">(req)).name ?? ""));
        if (!f) return bad("give the folder a name");
        mkdirSync(ws.path(INBOX, f), { recursive: true });
        return json(ws.summary());
      }
      if (path === "/api/upload" && req.method === "POST") {
        const f = cleanFolder(url.searchParams.get("folder") ?? "");
        const name = basename(url.searchParams.get("name") ?? "");
        if (f === null || !(IMAGE_EXT.test(name) || PROMPT_EXT.test(name)) || name.startsWith(".")) return bad("only .png and .jpg images, or .prompt.txt prompts");
        const data = await readCapped(req, MAX_UPLOAD);
        if (!data) return bad(`${name} is over ${MAX_UPLOAD / 1024 / 1024} MB`, 413);
        mkdirSync(ws.path(INBOX, f), { recursive: true });
        await Bun.write(ws.path(INBOX, f, name), data);
        await ws.scan();
        return json(ws.summary());
      }
      if (path === "/api/reveal" && req.method === "POST") {
        const stage = String((await body<"stage">(req)).stage ?? "");
        const sub = { inbox: INBOX, sent: join(INBOX, SENT), raw: RAW, ready: READY, root: "", pictures: TO_CHECK }[stage];
        if (sub === undefined) return bad("unknown stage");
        reveal(ws.path(sub));
        return json({ ok: true });
      }
      return bad("no such route", 404);
    } catch (err) {
      ctx.reporter.escaped("host", err, { path });
      return bad(String((err as Error).message ?? err), 500);
    }
  },
};
