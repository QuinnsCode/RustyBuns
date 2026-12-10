// Layout: small helpers every file may use: hex, base64url, SHA-256, HTML escaping, plurals, batching
// The byte helpers are the shared ones from @rustybuns/util/bytes (which imports nothing); the rest imports nothing.
// Look here before writing a toHex, a digest, an esc or a plural again.

import { isRecord } from "@rustybuns/util/guard";
export { b64, b64url, digest, hex, hmacHex, hmacSigned, sha256 } from "@rustybuns/util/bytes";

/** `s` safe inside HTML text and attribute values. */
import { esc } from "@rustybuns/util";
export { esc };
/** "1 line", "3 lines"; pass `many` for an irregular plural. */
export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;
/** `v` is a JSON object: not null, not an array. What a parsed body must be before its keys are read. */
/** The objects in `v[key]` when `v` is a JSON object holding a list: what a third-party reply gives, or nothing. */
export const listOf = (v: unknown, key: string): { [k: string]: unknown }[] => {
  const list = isRecord(v) ? v[key] : null;
  return Array.isArray(list) ? list.filter(isRecord) : [];
};
/** A number padded so keys sort in numeric order as text. */
export const pad10 = (n: number) => String(n).padStart(10, "0");
/**
 * A Durable Object's storage as codeSplitter's objects use it, on Cloudflare and the shell-bun
 * twin alike. A read names what it stored under that key (`get<number>("commits")`), the way
 * Cloudflare's own types do: the object wrote it, so it reads back as it went in.
 */
export interface Storage {
  get<T>(k: string): Promise<T | undefined>;
  list<T>(o?: { prefix?: string; start?: string; end?: string; limit?: number }): Promise<Map<string, T>>;
  put(k: string, v: unknown): Promise<void>;
  delete(k: string): Promise<boolean>;
  /** Waits for writes to land on disk; Cloudflare has it, the twin may not. */
  sync?(): Promise<void>;
}
/** An object's alarm. The twin may have no getter or delete, so those are asked for with `?.`. */
export interface Alarms { getAlarm?(): Promise<number | null>; setAlarm(at: number): Promise<void>; deleteAlarm?(): Promise<void> }
/** `s` parsed as JSON, or `fallback` when it's empty or not JSON: a stored row that went bad spoils one entry, not the whole listing. */
export const parseJson = <T>(s: string | null | undefined, fallback: T): T => { try { return s ? JSON.parse(s) : fallback; } catch { return fallback; } };
declare const KEPT: unique symbol;
/**
 * A JSON column only this app writes, as the text of a `T`: `keep(v)` writes it, a row typed `first<{ run: Kept<CutRun> }>()`
 * reads it, and `unkeep` hands the `T` back. The type comes from the writer through the generic, not from a cast at each read.
 * Anything someone else wrote (a body, a reply, a setting a person typed) goes through a guard instead.
 */
export type Kept<T> = string & { readonly [KEPT]: T };
export const keep = <T>(v: T) => JSON.stringify(v) as Kept<T>;
/** A kept column's value, or `fallback` when the row is empty or the text went bad. */
export function unkeep<T>(s: Kept<T> | null | undefined): T | null;
export function unkeep<T>(s: Kept<T> | null | undefined, fallback: NoInfer<T>): T;
export function unkeep<T>(s: Kept<T> | null | undefined, fallback: T | null = null): T | null { return parseJson(s, fallback); }
/** `v` when it's an http(s) URL short enough to store and link to, else null. */
export const httpUrl = (v: unknown, max = 2048): string | null => {
  if (typeof v !== "string" || v.length > max) return null;
  try { return /^https?:$/.test(new URL(v).protocol) ? v : null; } catch { return null; }
};
/** `fn` over `items`, `size` at a time, in order. */
export const inBatches = async <T, R>(items: T[], fn: (t: T) => Promise<R>, size = 8): Promise<R[]> => {
  const out: R[] = [];
  for (let i = 0; i < items.length; i += size) out.push(...(await Promise.all(items.slice(i, i + size).map(fn))));
  return out;
};

/** A `.gitattributes` pattern as a regex over a repo path: no slash matches the name at any depth, a slash anchors it at the top. */
export function glob(pattern: string): RegExp {
  // A run of globstars means the same as one, and one is all the regex may hold: each `(?:.*/)?` is another degree of backtracking.
  const p = pattern.replace(/^\//, "").replace(/(?:\*\*\/)+/g, "**/").replace(/(?:\/\*\*)+/g, "/**");
  const body = p.split(/(\*\*\/|\/\*\*|\*|\?)/).map((part) =>
    part === "**/" ? "(?:.*/)?" : part === "/**" ? "/.*" : part === "*" ? "[^/]*" : part === "?" ? "[^/]" : part.replace(/[.+^${}()|[\]\\]/g, "\\$&")).join("");
  return new RegExp(pattern.includes("/") && !pattern.endsWith("/") ? `^${body}$` : `(^|/)${body}$`);
}
