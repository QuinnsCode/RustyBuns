// Two hands on one knob end on the same value everywhere (#8022). Each last-writer-wins edit (a param, a global, a
// track's mute, solo or name, an EQ, a track's notes or automation) carries a stamp: when it was made on the sesh's
// shared clock (src/clock.ts), and its maker's place in the room's queue order (src/grants.ts). The groove keeps the
// stamp that set each thing, and an edit goes on only if its stamp beats that one. The World and every page run the
// same apply (src/project.ts), so they end on the same value whatever order the edits come in.
// Time first; inside one TIE_MS window (the clock's error) the one higher in the queue wins.
// Pure: the World, the page and the tests share it.
import { check, int, num, obj, rec, type Guard, type Of } from "@rustybuns/util/guard";

/** People a queue order holds; anyone past it (or never named) ranks NO_RANK, below them all. */
export const MAX_ORDER = 256;
export const NO_RANK = MAX_ORDER;
/** Edits closer than this on the shared clock are made at the same time: the queue order picks. */
export const TIE_MS = 10;

export const Stamp = obj({ at: num(0, 1e15), rank: int(0, NO_RANK) });
export type Stamp = Of<typeof Stamp>;

/** Whether stamp `a` beats `b` (none: anything does). A total order, so every page picks the same winner. */
export function beats(a: Stamp, b: Stamp | undefined): boolean {
  if (!b) return true;
  const ta = Math.floor(a.at / TIE_MS), tb = Math.floor(b.at / TIE_MS);
  if (ta !== tb) return ta > tb;
  if (a.rank !== b.rank) return a.rank < b.rank;
  return a.at > b.at;
}

/**
 * What a groove keeps: the stamp per thing set (`p3.12` track 3's param 12, `g.bpm`, `t3.mute`, `e` the master EQ and
 * `e3` track 3's, `n3` its notes, `a3` its automation). Fixed keys, so it stays small: under a thousand at most.
 */
const KEY = /^(p\d{1,2}\.\d{1,2}|g\.[a-z]{1,8}|t\d{1,2}\.[a-z]{1,4}|e\d{0,2}|n\d{1,2}|a\d{1,2})$/;
export const MAX_STAMPS = 1024;
export const Stamps: Guard<Record<string, Stamp>> = (v) =>
  Object.fromEntries(Object.entries(rec((x) => check(Stamp, x), MAX_STAMPS)(v)).filter((e): e is [string, Stamp] => KEY.test(e[0]) && e[1] !== null));

/** An edit that may carry a stamp, as far as this file needs to see it. */
type Stampable =
  | { t: "param"; track: number; i: number }
  | { t: "global"; bpm?: number; swing?: number; space?: number; squash?: number; warmth?: number; bars?: number; master?: number }
  | { t: "track"; track: number; mute?: boolean; solo?: boolean; name?: string }
  | { t: "eq"; track?: number }
  | { t: "notes"; track: number }
  | { t: "auto"; track: number };
export const STAMPED = ["param", "global", "track", "eq", "notes", "auto"] as const;
export const GLOBALS = ["bpm", "swing", "space", "squash", "warmth", "bars", "master"] as const;
export const TRACK_FIELDS = ["mute", "solo", "name"] as const;

/** The things this edit sets, each with its stamp key: a global or track edit can set a few at once. */
export function stampKeys(op: Stampable): { key: string; field?: string }[] {
  switch (op.t) {
    case "param": return [{ key: `p${op.track}.${op.i}` }];
    case "global": return GLOBALS.filter((f) => op[f] !== undefined).map((f) => ({ key: `g.${f}`, field: f }));
    case "track": return TRACK_FIELDS.filter((f) => op[f] !== undefined).map((f) => ({ key: `t${op.track}.${f}`, field: f }));
    case "eq": return [{ key: `e${op.track ?? ""}` }];
    case "notes": return [{ key: `n${op.track}` }];
    case "auto": return [{ key: `a${op.track}` }];
  }
}

/** Where someone stands in a queue order: its index, or NO_RANK when they're not in it (or not named). */
export const rankIn = (order: readonly string[] | undefined, who: string | null | undefined): number => {
  const i = who && order ? order.indexOf(who) : -1;
  return i < 0 || i >= NO_RANK ? NO_RANK : i;
};

/**
 * A page's stamper: who it is (the chat's `you`) and the room's queue order (the grants), from what the World sends,
 * and its last stamp, so its own edits always go up even inside one clock reading.
 */
export class Stamper {
  private you: string | null = null;
  private order: readonly string[] = [];
  private last = 0;

  /** A message from the World: the chat names this page's person, the grants carry the queue order. */
  heard(m: { t: string; you?: unknown; grants?: { order?: readonly string[] } }) {
    if (m.t === "chat" && typeof m.you === "string") this.you = m.you;
    else if (m.t === "grants") this.order = m.grants?.order ?? [];
  }

  /** This page's place in the queue now. */
  get rank() { return rankIn(this.order, this.you); }

  /** `op` stamped at `at` on the shared clock, or as it is when it isn't a stamped kind or the clock isn't known yet. */
  stamp<O extends { t: string }>(op: O, at: number | null): O {
    if (at === null || !(STAMPED as readonly string[]).includes(op.t)) return op;
    this.last = Math.max(at, this.last + 0.001);
    return { ...op, s: { at: this.last, rank: this.rank } };
  }
}
