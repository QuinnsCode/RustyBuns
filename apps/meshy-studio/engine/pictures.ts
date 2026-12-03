// The Pictures step, ahead of 000_to_be_meshyd: one Gemini batch try per asset in the owner's
// queue.json, each answer saved as <file>.png into 000_pictures_to_check for the owner to look at.
// A picture already in the workspace (drawn here, or made by hand and dropped in) is done and never
// sent. A redo goes back to the top of the next batch, with a new prompt or an example picture.
import { existsSync, mkdirSync, readdirSync, renameSync } from "node:fs";
import { join } from "node:path";
import { arr, bool, int, maybe, obj, oneOf, opt, or, raw, str, type Guard, type Of } from "@rustybuns/util/guard";
import { Gemini, pictureOf, priceLabel, PICTURE_PRICE, type PictureRequest } from "./gemini.ts";
import { IMAGE_EXT } from "./labels.ts";
import { INBOX } from "./workspace.ts";

export const TO_CHECK = "000_pictures_to_check";
export const EXAMPLES = "redo examples";
export const PICTURES = "meshy-pictures.json";
export const QUEUE_COPY = "meshy-picture-queue.json";
export const TEST_SIZE = 20;
/** Inline batches are 20 MB at most; the rest waits for the next batch. */
const MAX_BATCH_BYTES = 18 * 1024 * 1024;

const FILE = /^[^/\\:*?"<>|.][^/\\:*?"<>|]*$/;
const text = str(4000, { min: 0 });
/** Where the owner has an item on the Asset Queue page, in order. Meshy Studio reads these and never writes them. */
export const STATUSES = ["todo", "picture", "shape", "approved", "textured", "rigged", "game", "skip"] as const;
export const FLAGS = ["badpic", "badmodel", "badtex", "blender"] as const;
/** One row of the Asset Queue page's queue.json. `kind` is set on characters only. Older files carry no status, flags or note. */
export const QueueItem = obj({
  id: opt(raw), file: str(200), text, t: opt(raw), kind: opt(raw), realm: opt(raw), route: opt(raw), see: opt(raw),
  status: maybe(oneOf(STATUSES)), flags: or(arr(oneOf(FLAGS), FLAGS.length * 2, { drop: true }), []), note: maybe(str(1000, { min: 0 })),
});
export type QueueItem = Of<typeof QueueItem>;
/** The Pictures step draws an item with no status, one still `todo`, or one whose picture or model the owner marked bad. */
export const needsPicture = (q: QueueItem) => !q.status || q.status === "todo" || q.flags.includes("badpic") || q.flags.includes("badmodel");
const AFTER_APPROVAL = new Set<string>(["approved", "textured", "rigged", "game"]);
/** Why a shape waits for texture, remesh, rig or animation; null when it may have them. An item with no status (an older file) never holds a shape back. */
export function shapeWait(q: QueueItem | undefined): string | null {
  if (!q?.status) return null;
  const note = q.note?.trim() ? ` (${q.note.trim()})` : "";
  if (q.flags.includes("badmodel")) return `The Asset Queue marks this model bad${note}.`;
  if (q.flags.includes("badpic")) return `The Asset Queue marks this picture bad${note}.`;
  if (!AFTER_APPROVAL.has(q.status)) return `Waits for the owner to approve the shape on the Asset Queue${note}.`;
  return null;
}
const Rows = arr(QueueItem, 10_000, { drop: true });
/** "oak.png" and "oak" are the same asset. */
const stem = (file: string) => file.replace(/\.png$/i, "");

/** The owner's own prefaces, as the Asset Queue page uses them. */
export const DEFAULT_PREFACES = {
  character: "This will be a white background, full-body, front-facing view (not isometric) of a single character model we need to generate, rig and animate.",
  props: "This will be a white background isometric view of a model we need to generate.",
};
const line = str(2000, { min: 0 });
const Prefaces = obj({ character: line, props: line });
/** What the panel edits: the two prefaces and the style line added after every description. */
const PromptParts = obj({ character: line, props: line, suffix: or(line, "") });
/** The Asset Queue file: the bare list, `{ items }`, or its export `{ prefaces?, suffix?, items }` with the owner's edits merged in. */
export const QueueFile = (v: unknown) => Array.isArray(v)
  ? { items: Rows(v), prefaces: undefined, suffix: undefined }
  : obj({ prefaces: opt(obj({ character: opt(line), props: opt(line) })), suffix: opt(line), items: Rows })(v);
export const Queue: Guard<QueueItem[]> = (v) => QueueFile(v).items;
const Redo = obj({ file: str(200, { re: FILE }), prompt: opt(text), example: opt(str(300)) });
export type Redo = Of<typeof Redo>;
const State = obj({
  prefaces: or(Prefaces, DEFAULT_PREFACES),
  suffix: or(line, ""),
  batch: opt(obj({ name: str(300), files: arr(str(200), 100_000), test: or(bool(), false), at: int(0, Number.MAX_SAFE_INTEGER) })),
  redos: or(arr(Redo, 10_000, { drop: true }), []),
  misses: or(arr(obj({ file: str(200), why: str(500, { min: 0 }) }), 10_000, { drop: true }), []),
  note: opt(str(1000, { min: 0 })),
});
export type PicturesState = Of<typeof State>;

export interface Plan { files: string[]; count: number; dollars: number; label: string; left: number }

export class Pictures {
  state: PicturesState = State({});
  queue: QueueItem[] = [];

  constructor(readonly dir: string, private key: () => string | null) {}

  private at(...p: string[]) { return join(this.dir, ...p); }

  async open() {
    try { this.state = State(await Bun.file(this.at(PICTURES)).json()); } catch { this.state = State({}); }
    try { this.queue = Queue(await Bun.file(this.at(QUEUE_COPY)).json()).filter((q) => FILE.test(stem(q.file))); } catch { this.queue = []; }
    mkdirSync(this.at(TO_CHECK), { recursive: true });
    return this;
  }

  private save() { return Bun.write(this.at(PICTURES), JSON.stringify(this.state, null, 2)); }

  /** The owner's queue.json, read through the guard and kept beside the workspace. Its prefaces and suffix, if any, replace the panel's. */
  async setQueue(v: unknown): Promise<{ items: number; dropped: number }> {
    const file = QueueFile(v), all = file.items;
    const items = all.filter((q) => FILE.test(stem(q.file)));
    this.queue = items;
    await Bun.write(this.at(QUEUE_COPY), JSON.stringify(items));
    const p = file.prefaces, now = this.state.prefaces;
    if (p) this.state.prefaces = { character: p.character ?? now.character, props: p.props ?? now.props };
    if (file.suffix !== undefined) this.state.suffix = file.suffix;
    if (file.prefaces || file.suffix !== undefined) await this.save();
    const total = Array.isArray(v) ? v.length : all.length;
    return { items: items.length, dropped: total - items.length };
  }

  async setPrefaces(p: unknown) {
    const { suffix, ...prefaces } = PromptParts(p);
    this.state.prefaces = prefaces;
    this.state.suffix = suffix;
    await this.save();
  }

  /** Every picture already in the workspace: in the to-check folder, or anywhere under 000. */
  done(): Set<string> {
    const names = new Set<string>();
    const walk = (dir: string, deep: boolean) => {
      if (!existsSync(dir)) return;
      for (const d of readdirSync(dir, { withFileTypes: true })) {
        if (d.isDirectory()) { if (deep && !d.name.startsWith(".")) walk(join(dir, d.name), true); }
        else if (IMAGE_EXT.test(d.name)) names.add(d.name.replace(/\.[^.]+$/, ""));
      }
    };
    walk(this.at(TO_CHECK), false);
    walk(this.at(INBOX), true);
    return names;
  }

  private item(file: string) { return this.queue.find((q) => stem(q.file) === file); }
  /** Why the shape made from this file waits (see shapeWait); null with no queue loaded or no matching item. */
  wait(file: string) { return shapeWait(this.item(stem(file))); }

  /** What the next batch sends: redos first, then pictures not made yet (about 20 across kinds for a test). */
  plan(test: boolean): Plan {
    const done = this.done();
    const redo = new Set(this.state.redos.map((r) => r.file));
    const waiting = this.state.batch ? new Set(this.state.batch.files) : new Set<string>();
    const redos = this.state.redos.map((r) => r.file).filter((f) => this.item(f) && !waiting.has(f));
    const rest = this.queue.filter(needsPicture).map((q) => stem(q.file)).filter((f, i, all) => all.indexOf(f) === i && !done.has(f) && !redo.has(f) && !waiting.has(f));
    const pick = test ? [...redos, ...this.testPick(rest, TEST_SIZE - redos.length)].slice(0, Math.max(TEST_SIZE, redos.length)) : [...redos, ...rest];
    return { files: pick, count: pick.length, dollars: Math.round(pick.length * PICTURE_PRICE * 100) / 100, label: priceLabel(pick.length), left: redos.length + rest.length };
  }

  /** A spread: a few `see` items first, then round the kinds (characters by kind, props by realm). */
  private testPick(files: string[], n: number): string[] {
    if (n <= 0) return [];
    const items = files.map((f) => this.item(f)!);
    const out = items.filter((q) => q.see).slice(0, Math.ceil(n / 4));
    const groups = new Map<string, QueueItem[]>();
    for (const q of items) if (!out.includes(q)) {
      const g = q.kind ? `kind:${String(q.kind)}` : `realm:${String(q.realm ?? "")}`;
      groups.set(g, [...(groups.get(g) ?? []), q]);
    }
    const lists = [...groups.values()];
    for (let i = 0; out.length < n && lists.some((l) => l.length > i); i++) for (const l of lists) if (l[i] && out.length < n) out.push(l[i]);
    return out.map((q) => stem(q.file));
  }

  private async request(file: string): Promise<PictureRequest> {
    const q = this.item(file)!;
    const r = this.state.redos.find((x) => x.file === file);
    const preface = q.kind ? this.state.prefaces.character : this.state.prefaces.props;
    const body = r?.prompt?.trim() || q.text;
    let example: PictureRequest["example"];
    if (r?.example && existsSync(this.at(TO_CHECK, EXAMPLES, r.example))) {
      const f = Bun.file(this.at(TO_CHECK, EXAMPLES, r.example));
      example = { mimeType: f.type.split(";")[0] || "image/png", data: Buffer.from(await f.arrayBuffer()).toString("base64") };
    }
    const prompt = [preface, body, this.state.suffix].map((t) => t.trim()).filter(Boolean).join("\n\n");
    return { key: file, prompt, example };
  }

  /** Send the batch the person confirmed. Refuses if it now costs more than they saw. */
  async send(test: boolean, confirmed: number): Promise<Plan> {
    if (this.state.batch) throw new Error("A picture batch is already at Gemini. Wait for it to come back.");
    const key = this.key();
    if (!key) throw new Error("Add a Gemini key first (Settings).");
    const plan = this.plan(test);
    if (!plan.count) throw new Error("Every picture in the queue is made already.");
    if (!(plan.dollars <= confirmed)) throw new Error(`This batch now costs ${priceLabel(plan.count)}, more than the $${confirmed.toFixed(2)} you confirmed. Check it again.`);
    const requests: PictureRequest[] = [];
    let bytes = 0;
    for (const f of plan.files) {
      const q = await this.request(f);
      bytes += q.prompt.length + (q.example?.data.length ?? 0) + 300;
      if (bytes > MAX_BATCH_BYTES && requests.length) break;
      requests.push(q);
    }
    const name = await new Gemini(key).submit(requests, `meshy-studio ${test ? "test " : ""}${new Date().toISOString()}`);
    const files = requests.map((q) => q.key);
    this.state.batch = { name, files, test, at: Date.now() };
    this.state.note = undefined;
    await this.save();
    return { ...plan, files, count: files.length, label: priceLabel(files.length) };
  }

  /** Check the batch at Gemini; when it's back, save each picture as <file>.png to check. */
  async poll(): Promise<void> {
    const b = this.state.batch, key = this.key();
    if (!b || !key) return;
    const got = await new Gemini(key).get(b.name);
    if (got.state === "pending" || got.state === "running") return;
    if (got.state === "failed") {
      this.state.note = `The picture batch failed at Gemini${got.error ? `: ${got.error}` : ""}. Nothing was saved; send it again.`;
    } else {
      mkdirSync(this.at(TO_CHECK), { recursive: true });
      const saved = new Set<string>(), misses: { file: string; why: string }[] = [];
      const writes: Promise<number>[] = [];
      got.responses.forEach((r, i) => {
        // Matched by key when Gemini echoes it, else by place (inline answers come back in order).
        const file = r.metadata?.key ?? b.files[i];
        if (!file || !b.files.includes(file)) return;
        const pic = pictureOf(r);
        if ("why" in pic) { misses.push({ file, why: pic.why }); return; }
        writes.push(Bun.write(this.at(TO_CHECK, `${file}.png`), Buffer.from(pic.data, "base64")));
        saved.add(file);
      });
      await Promise.all(writes);
      for (const f of b.files) if (!saved.has(f) && !misses.some((m) => m.file === f)) misses.push({ file: f, why: "no answer came back" });
      this.state.redos = this.state.redos.filter((r) => !saved.has(r.file));
      this.state.misses = [...misses, ...this.state.misses.filter((m) => !b.files.includes(m.file))];
      this.state.note = `${saved.size} picture${saved.size === 1 ? "" : "s"} to check${misses.length ? `, ${misses.length} missed (they go in the next batch)` : ""}.`;
    }
    this.state.batch = undefined;
    await this.save();
  }

  /** Back to the top of the next batch. The old picture is kept beside it as <file>.miss.png. */
  async redo(file: string, opts: { prompt?: string; example?: { name: string; data: Uint8Array } } = {}) {
    if (!this.item(file)) throw new Error(`${file} isn't in the queue`);
    const old = this.at(TO_CHECK, `${file}.png`);
    if (existsSync(old)) renameSync(old, this.at(TO_CHECK, `${file}.miss.png`));
    let example: string | undefined;
    if (opts.example) {
      const ext = (opts.example.name.match(/\.(png|jpe?g)$/i)?.[1] ?? "png").toLowerCase();
      example = `${file}.${ext}`;
      mkdirSync(this.at(TO_CHECK, EXAMPLES), { recursive: true });
      await Bun.write(this.at(TO_CHECK, EXAMPLES, example), opts.example.data);
    }
    const prev = this.state.redos.find((r) => r.file === file);
    this.state.redos = [{ file, prompt: opts.prompt?.trim() || prev?.prompt, example: example ?? prev?.example }, ...this.state.redos.filter((r) => r.file !== file)];
    await this.save();
  }

  summary() {
    const done = this.done();
    return {
      folder: TO_CHECK, queued: this.queue.length,
      made: this.queue.filter((q) => done.has(stem(q.file))).length,
      prefaces: this.state.prefaces, suffix: this.state.suffix, batch: this.state.batch ?? null,
      redos: this.state.redos, misses: this.state.misses, note: this.state.note ?? null,
      test: this.plan(true), full: this.plan(false),
    };
  }
}
export type PicturesSummary = ReturnType<Pictures["summary"]>;
