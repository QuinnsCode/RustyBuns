// The Terminal tab's Linux (#6887, notes/UNKERNEL.md): GET /unkernel/<version>/<file> serves the pinned kernel
// (unkernel.wasm), the Alpine image (alpine.erofs) and their license texts from the UNKERNEL bucket, under
// `<version>/<file>`. The page's own code for it (web.mjs and its chunks) is static, next to them at the same path,
// so this route only sees the files the bucket keeps. The kernel reads the image with range requests, so a Range
// gets a 206. The path has the version in it, so each answer is cached for a year.
//
// The bucket is filled by `bun scripts/unkernel-files.ts`: the desktop's local folder in dev, and the real R2 bucket
// only by the owner (a manual run).

import type { Env } from "./env.ts";

/** The files a version holds: the kernel, the image, and the texts its GPL-2.0 parts must travel with. */
export const UNKERNEL_FILES = ["unkernel.wasm", "alpine.erofs", "LICENSE", "LICENSE-MIT", "THIRD-PARTY.md", "SOURCE.md"] as const;

/** The slice of an R2 bucket this route reads: R2 itself, or shell-bun's folder twin (which ignores `range`). */
export interface UnkernelBucket {
  head(key: string): Promise<{ size: number } | null>;
  get(key: string, opts?: { range: { offset: number; length: number } }): Promise<{ size: number; body: ReadableStream; arrayBuffer(): Promise<ArrayBuffer>; range?: unknown } | null>;
}

const VERSION = /^\d+\.\d+\.\d+(-[0-9a-z]+)*$/;
const TYPES: Record<string, string> = { wasm: "application/wasm", erofs: "application/octet-stream", md: "text/markdown; charset=utf-8" };
const typeOf = (file: string) => TYPES[file.split(".").pop() ?? ""] ?? "text/plain; charset=utf-8";

/** `bytes=a-b`, `bytes=a-` or `bytes=-n` over a file of `size` bytes: the slice, null for no (or a multi-part) range, "bad" past the end. */
export function byteRange(header: string | null, size: number): { offset: number; length: number } | null | "bad" {
  const m = header?.match(/^bytes=(\d*)-(\d*)$/);
  if (!m || (!m[1] && !m[2])) return null;
  const [start, end] = m[1] ? [Number(m[1]), m[2] ? Math.min(Number(m[2]), size - 1) : size - 1] : [Math.max(0, size - Number(m[2])), size - 1];
  return start > end || start >= size ? "bad" : { offset: start, length: end - start + 1 };
}

export async function serveUnkernel(req: Request, env: Env, p: string[]): Promise<Response> {
  const [, version, file, more] = p;
  const missing = () => new Response("no such file", { status: 404 });
  if (more !== undefined || !version || !VERSION.test(version) || !UNKERNEL_FILES.some((f) => f === file)) return missing();
  if (req.method !== "GET" && req.method !== "HEAD") return new Response("read only", { status: 405, headers: { allow: "GET, HEAD" } });
  const bucket = env.UNKERNEL, key = `${version}/${file}`;
  const head = await bucket?.head(key);
  if (!bucket || !head) return missing();
  const headers = new Headers({ "content-type": typeOf(file!), "accept-ranges": "bytes", "cache-control": "public, max-age=31536000, immutable", "x-content-type-options": "nosniff" });
  const range = byteRange(req.headers.get("range"), head.size);
  if (range === "bad") { headers.set("content-range", `bytes */${head.size}`); return new Response(null, { status: 416, headers }); }
  headers.set("content-length", String(range ? range.length : head.size));
  if (range) headers.set("content-range", `bytes ${range.offset}-${range.offset + range.length - 1}/${head.size}`);
  const status = range ? 206 : 200;
  if (req.method === "HEAD") return new Response(null, { status, headers });
  const o = await bucket.get(key, range ? { range } : undefined);
  if (!o) return missing();
  // R2 answers a range with just those bytes (and says so in `range`); the folder twin hands over the whole file.
  const body = !range || o.range ? o.body : (await o.arrayBuffer()).slice(range.offset, range.offset + range.length);
  return new Response(body, { status, headers });
}
