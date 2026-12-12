// The files beside a room's world: a player's .glb first, kept in the app's R2 bucket (`MODELS`, one folder a room).
// An agent puts one with curl (`PUT /api/r/<room>/files/hero.glb`) or the world_upload tool, both through `putModel`,
// and anyone with the room's link may list and read them; the link is the key, as for the tools. Agent Galaxy reads one
// by its plot's public id (galaxy.ts). An upload is counted against what one room and the whole app may store
// (budget.ts). Models kept before the bucket are in the room's Artifacts repo (keep.ts): still read and taken away
// there, never written. R2 and not git for these: a repo is 1 GB at most and keeps every version.
import { json } from "@rustybuns/util/http";
import { TokenBucket } from "@rustybuns/util/limits";
import type { Free, Spend } from "./budget.ts";
import { keepFile, keptFile, keptFiles, type Repos } from "./keep.ts";
import { MODEL_NAME, ROOM_FILES } from "./world.ts";

/** One model, and all of a world's together. */
export const FILE_BYTES = 25_000_000, ROOM_BYTES = 100_000_000;
/** What a model kept in Artifacts can weigh at most: the cap then. */
const OLD_BYTES = 4 * 1024 * 1024;
const TOO_BIG = `a file is ${FILE_BYTES / 1e6} MB at most`;

/** The slice of Cloudflare's R2 binding a room uses. */
export interface Bucket {
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
  put(key: string, bytes: Uint8Array<ArrayBuffer>): Promise<unknown>;
  delete(key: string): Promise<unknown>;
  list(opts: { prefix: string }): Promise<{ objects: { key: string; size: number }[] }>;
}

/** A bucket in memory, for `bun run dev` and the tests. */
export function memoryBucket(): Bucket {
  const all = new Map<string, Uint8Array<ArrayBuffer>>();
  return {
    get: async (key) => { const b = all.get(key); return b ? { arrayBuffer: async () => b.slice().buffer } : null; },
    put: async (key, bytes) => { all.set(key, bytes.slice()); },
    delete: async (key) => { all.delete(key); },
    list: async ({ prefix }) => ({ objects: all.entries().filter(([k]) => k.startsWith(prefix)).map(([key, b]) => ({ key, size: b.length })).toArray() }),
  };
}

/** Where a room's models are: the bucket they go to, and the repo older ones are still in. */
export interface Models { bucket: Bucket; repos: Repos | null; spend: Spend; free?: Free }

/** A room's uploads: a few in a row, then one every half minute. */
export const fileBucket = () => new TokenBucket(1 / 30, 5, Date.now());

/** Every model beside the world and its size, from both places. */
async function held({ bucket, repos }: Models, room: string) {
  const sizes = new Map<string, number>(), inBucket = new Map<string, number>();
  const old = repos ? await keptFiles(repos, room) : [];
  for (const name of old) sizes.set(name, OLD_BYTES);
  for (const o of (await bucket.list({ prefix: `${room}/` })).objects) {
    sizes.set(o.key.slice(room.length + 1), o.size);
    inBucket.set(o.key.slice(room.length + 1), o.size);
  }
  return { sizes, inBucket, old: new Set(old) };
}

/** The names of the models beside the world. */
export const listModels = async (models: Models, room: string) => [...(await held(models, room)).sizes.keys()].sort();

export async function readModel({ bucket, repos }: Models, room: string, name: string): Promise<ArrayBuffer | null> {
  if (!MODEL_NAME.test(name)) return null;
  const kept = await bucket.get(`${room}/${name}`);
  if (kept) return kept.arrayBuffer();
  return (repos && (await (await keptFile(repos, room, name))?.arrayBuffer())) ?? null;
}

/** Keep `bytes` as the model `name`, or with null take it away: the status and body either door answers with. */
export async function putModel(models: Models | null, uploads: TokenBucket, room: string, name: string, bytes: Uint8Array<ArrayBuffer> | null): Promise<{ status: number; body: { ok: boolean; error?: string; name?: string; bytes?: number } }> {
  const no = (status: number, error: string) => ({ status, body: { ok: false, error } });
  if (!models) return no(501, "this server keeps no files");
  if (!MODEL_NAME.test(name)) return no(400, "a file is a .glb model with a plain lowercase name, like hero.glb");
  if (!uploads.take(Date.now())) return no(429, "too many uploads: wait half a minute");
  const { sizes, inBucket, old } = await held(models, room);
  /** What R2 frees goes back to the models' count; one kept in the repo was counted there, which never frees. */
  const given = async () => { const was = inBucket.get(name); if (was !== undefined) await models.free?.(was); };
  /** Out of the repo, so a stale copy there never comes back. */
  const dropOld = async () => { if (models.repos && old.has(name)) await keepFile(models.repos, room, name, null); };
  if (bytes === null) {
    if (!sizes.has(name)) return no(404, `the room keeps no ${name}`);
    await models.bucket.delete(`${room}/${name}`);
    await given();
    await dropOld();
    return { status: 200, body: { ok: true } };
  }
  if (bytes.length > FILE_BYTES) return no(413, TOO_BIG);
  if (new TextDecoder().decode(bytes.subarray(0, 4)) !== "glTF") return no(400, "that isn't a binary glTF (.glb): send its bytes with --data-binary @file.glb");
  if (!sizes.has(name) && sizes.size >= ROOM_FILES) return no(413, `a room keeps ${ROOM_FILES} files at most: DELETE one first`);
  const total = [...sizes].reduce((sum, [n, size]) => sum + (n === name ? 0 : size), bytes.length);
  if (total > ROOM_BYTES) return no(413, `a world's models are ${ROOM_BYTES / 1e6} MB together at most: DELETE one first`);
  const refused = await models.spend(bytes.length);
  if (refused) return no(507, refused);
  await models.bucket.put(`${room}/${name}`, bytes);
  await given();
  await dropOld();
  return { status: 200, body: { ok: true, name, bytes: bytes.length } };
}

/** A request to `/api/r/<room>/files<rest>`; `models` is null where nothing keeps them. */
export async function filesHttp(req: Request, models: Models | null, uploads: TokenBucket, room: string, rest: string): Promise<Response> {
  if (!models) return json({ error: "this server keeps no files" }, 501);
  const name = rest.slice("/files/".length);
  if (!name) {
    if (req.method !== "GET") return new Response(null, { status: 405, headers: { Allow: "GET" } });
    return json({ files: await listModels(models, room) });
  }
  if (req.method === "GET") {
    const file = await readModel(models, room, name);
    return file
      ? new Response(file, { headers: { "content-type": "model/gltf-binary", "x-content-type-options": "nosniff", "cache-control": "no-store" } })
      : json({ error: `the room keeps no ${name}` }, 404);
  }
  if (req.method !== "PUT" && req.method !== "DELETE") return new Response(null, { status: 405, headers: { Allow: "GET, PUT, DELETE" } });
  // Turned away by its declared size before the body is read.
  if (Number(req.headers.get("content-length") ?? 0) > FILE_BYTES) return json({ ok: false, error: TOO_BIG }, 413);
  const done = await putModel(models, uploads, room, name, req.method === "PUT" ? new Uint8Array(await req.arrayBuffer()) : null);
  return json(done.body, done.status);
}
