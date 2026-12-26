// Small settings kept whole on the owner's account, in the same Durable Object as their parties and designs, behind the
// same token check: the Green Room's app column (src/green-room-layout.ts), their colour scheme (src/scheme.ts), their QDJs deck and mixer layouts (src/dj/surface.ts,
// src/dj/mixer-surface.ts), their own settings from the You menu (src/you.ts) and the lessons they finished (src/lessons-done.ts).
// Each is one small value, read whole and written whole; the lessons are added to, so two devices never undo each other's.
import { check, type Guard } from "@rustybuns/util/guard";
import { json, privateJson } from "@rustybuns/util/http";
import { Layout, LAYOUT_MAX, layoutOf } from "./green-room-layout.ts";
import { Scheme, SCHEME_MAX, schemeOf } from "./scheme.ts";
import { DECK_LAYOUT_MAX, DeckLayout, deckLayoutOf } from "./dj/surface.ts";
import { MIXER } from "./dj/mixer-surface.ts";
import { DoneList, LESSONS_MAX, withDone } from "./lessons-done.ts";
import { You, YOU_MAX, youOf } from "./you.ts";
import type { Storage } from "./party-store.ts";

type Kept<T> = { key: string; max: number; guard: Guard<T>; whole: (v: unknown) => T; not: string; /** What is kept of the value there and the one sent (else the one sent). */ merge?: (had: T, sent: T) => T };
const lessonsOf = (v: unknown) => check(DoneList, v) ?? [];
const KEPT = {
  "/layout": { key: "layout", max: LAYOUT_MAX, guard: Layout, whole: layoutOf, not: "that isn't an app column" },
  "/scheme": { key: "scheme", max: SCHEME_MAX, guard: Scheme, whole: schemeOf, not: "that isn't a colour scheme" },
  "/deck-layout": { key: "deck-layout", max: DECK_LAYOUT_MAX, guard: DeckLayout, whole: deckLayoutOf, not: "that isn't a deck layout" },
  "/mixer-layout": { key: "mixer-layout", max: MIXER.max, guard: MIXER.Layout, whole: (v: unknown) => MIXER.layoutOf(v), not: "that isn't a mixer layout" },
  "/you": { key: "you", max: YOU_MAX, guard: You, whole: youOf, not: "that isn't your settings" },
  "/lessons": { key: "lessons", max: LESSONS_MAX, guard: DoneList, whole: lessonsOf, not: "that isn't a list of lessons", merge: (had: unknown, sent: unknown) => withDone(lessonsOf(had), lessonsOf(sent)) },
} satisfies Record<string, Kept<unknown>>;
export type KeptPath = keyof typeof KEPT;
export const isKeptPath = (p: string): p is KeptPath => Object.hasOwn(KEPT, p);
/** The most characters `path`'s value may take on the way in. */
export const keptMax = (path: KeptPath): number => KEPT[path].max;

/** `/layout`, `/scheme`, `/deck-layout`, `/mixer-layout`, `/you` or `/lessons` (GET, PUT): the value as it now stands. */
export async function smallStore(storage: Storage, req: Request, path: KeptPath): Promise<Response> {
  const k: Kept<unknown> = KEPT[path];
  if (req.method === "GET") return privateJson(k.whole(await storage.get(k.key)));
  if (req.method !== "PUT") return json({ error: "GET or PUT" }, 405);
  const text = await req.text();
  if (text.length > k.max) return json({ error: "too big" }, 413);
  let body: unknown;
  try { body = JSON.parse(text); } catch { return json({ error: "not JSON" }, 400); }
  const sent = check(k.guard, body);
  if (sent === null) return json({ error: k.not }, 400);
  const value = k.merge ? k.merge(k.whole(await storage.get(k.key)), k.whole(sent)) : k.whole(sent);
  await storage.put(k.key, value);
  return privateJson(value);
}
