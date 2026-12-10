// A copy of packages/util/src/guard.ts (`bun scripts/util-api.ts --copy guard packages/shell-bun/src`): ports, shell-bun
// and cli can't depend on @rustybuns/util without breaking CI's filtered per-app install (#4559). cli imports it as
// `@rustybuns/shell-bun/guard`. Copy it again when util's changes.
//
// Guards: read an `unknown` (a parsed body, a socket message, a stored string) and hand back the value typed,
// so the schema is the type. Without a default a guard throws `Bad` saying what's wrong (a route turns that into
// a 400); with one it never throws, it makes the value fit: a missing or wrong value becomes the default, a number
// out of range is clamped, a long string is cut (what a game does with a peer's message).
//
//   const Note = obj({ s: num(0, 16), l: num(1 / 64, 16, 0.25), m: int(0, 127, 60) });
//   type Note = Of<typeof Note>;      // { s: number; l: number; m: number }
//   const n = Note(raw);               // throws Bad("s: a number from 0 to 16") when s isn't one

// Fields spelled out, not `constructor(readonly ...)`: Node's type stripping can't load parameter
// properties, and vite configs run under Node import guards through desktop licenses scripts.
/** What a guard found wrong, with the field it was in: "name: text up to 100 characters". */
export class Bad extends Error {
  readonly why: string;
  readonly path: (string | number)[];
  constructor(why: string, path: (string | number)[] = []) {
    super(path.length ? `${path.join(".")}: ${why}` : why);
    this.why = why;
    this.path = path;
  }
}

export type Guard<T> = (v: unknown) => T;
/** The type a guard hands back. */
export type Of<G> = G extends Guard<infer T> ? T : never;

const fail = (why: string): never => { throw new Bad(why); };
const range = (lo: number, hi: number) => hi === Infinity ? (lo === -Infinity ? "" : ` from ${lo} up`) : ` from ${lo} to ${hi}`;

/**
 * A plain object (not null, not a list), its fields still `unknown`: for walking JSON with no fixed shape (a linter
 * over authored files, a deep merge). Data with a shape is an `obj` guard instead, so its type is written once.
 */
export const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

/** One field of a value nothing has checked yet: `v[k]` when `v` is a plain object, else undefined. Check what comes back. */
export const field = (v: unknown, k: string): unknown => (isRecord(v) ? v[k] : undefined);

/** Anything, as `unknown`: a field passed on for something further in to check. */
export const raw: Guard<unknown> = (v) => v;

/** Text of `min` to `max` characters (cut to `max` with a default), matching `re` when given. */
export const str = (max = 1000, o: { min?: number; re?: RegExp; dflt?: string } = {}): Guard<string> => (v) => {
  const { min = 1, re, dflt } = o;
  if (dflt !== undefined) {
    const s = typeof v === "string" ? v.slice(0, max) : dflt;
    return s.length >= min && (!re || re.test(s)) ? s : dflt;
  }
  if (typeof v !== "string" || v.length < min || v.length > max || (re && !re.test(v)))
    return fail(re ? "text in the right form" : max === Infinity ? "text" : min > 1 ? `text of ${min} to ${max} characters` : `text up to ${max} characters`);
  return v;
};

/** A finite number from `lo` to `hi`; with a default, clamped into range. */
export const num = (lo: number, hi: number, dflt?: number): Guard<number> => (v) => {
  if (typeof v === "number" && Number.isFinite(v)) {
    if (v >= lo && v <= hi) return v;
    if (dflt !== undefined) return Math.min(hi, Math.max(lo, v));
  }
  return dflt ?? fail(`a number${range(lo, hi)}`);
};

/** A whole number from `lo` to `hi`; with a default, rounded and clamped. */
export const int = (lo: number, hi: number, dflt?: number): Guard<number> => {
  const n = num(lo, hi, dflt);
  return (v) => {
    if (dflt !== undefined) return Math.round(n(v));
    return Number.isInteger(v) ? n(v) : fail(`a whole number${range(lo, hi)}`);
  };
};

/** true or false; with a default, anything but a boolean is the default. */
export const bool = (dflt?: boolean): Guard<boolean> => (v) => typeof v === "boolean" ? v : dflt ?? fail("true or false");

/** One of `list`, as the list's own type. */
export const oneOf = <const T extends readonly (string | number)[]>(list: T, dflt?: T[number]): Guard<T[number]> => (v) =>
  list.find((x) => x === v) ?? dflt ?? fail(`one of ${list.join(", ")}`);

/**
 * A list of `min` to `max` items, each through `of`. With `drop`, an item that fails is left out and a long list
 * is cut (a non-list is empty); without, the first bad item fails the list, saying which.
 */
export const arr = <T>(of: Guard<T>, max: number, o: { drop?: boolean; min?: number } = {}): Guard<T[]> => (v) => {
  const { min = 0 } = o, why = max === Infinity ? `a list${min ? ` of at least ${min}` : ""}` : `a list of ${min ? `${min} to ` : "up to "}${max}`;
  if (!Array.isArray(v)) return o.drop ? [] : fail(why);
  if (!o.drop) return v.length > max || v.length < min ? fail(why) : v.map((x, i) => at(i, of, x));
  const out: T[] = [];
  for (const x of v.slice(0, max)) try { out.push(of(x)); } catch (e) { if (!(e instanceof Bad)) throw e; }
  return out;
};

/** Left out (undefined or null) is fine and reads as undefined; otherwise through `g`. */
export const opt = <T>(g: Guard<T>): Guard<T | undefined> => (v) => (v === undefined || v === null ? undefined : g(v));

/** Left out (undefined or null) reads as `d`; anything else goes through `g`, so a wrong value is still refused (a config file). */
export const or = <T>(g: Guard<T>, d: T): Guard<T> => (v) => (v === undefined || v === null ? d : g(v));

/** `g` in your own words: when it refuses, it says `why` (the field it was in is still named). For a file a person edits. */
export const said = <T>(g: Guard<T>, why: string): Guard<T> => (v) => {
  try { return g(v); } catch (e) { throw e instanceof Bad ? new Bad(why) : e; }
};

/** Through `g`, or undefined when it's wrong: a field a game drops rather than refusing the whole message. */
export const maybe = <T>(g: Guard<T>): Guard<T | undefined> => (v) => check(g, v) ?? undefined;

/** Runs `g` on a field, naming the field in what it throws. */
const at = <T>(key: string | number, g: Guard<T>, v: unknown): T => {
  try { return g(v); } catch (e) { throw e instanceof Bad ? new Bad(e.why, [key, ...e.path]) : e; }
};

type Shape = Record<string, Guard<unknown>>;
type Optional<S extends Shape> = { [K in keyof S]: undefined extends Of<S[K]> ? K : never }[keyof S];
type Built<S extends Shape> = { [K in Exclude<keyof S, Optional<S>>]: Of<S[K]> } & { [K in Optional<S>]?: Of<S[K]> };
type Flat<T> = { [K in keyof T]: T[K] };

/** An object with these fields, each through its guard; other fields are dropped. A field `opt` lets go missing is optional. */
export const obj = <S extends Shape>(shape: S): Guard<Flat<Built<S>>> => (v) => {
  const o = isRecord(v) ? v : fail("an object");
  const out: Record<string, unknown> = {};
  for (const k in shape) {
    const x = at(k, shape[k]!, o[k]);
    if (x !== undefined) out[k] = x;
  }
  return out as Flat<Built<S>>;
};

/** A map of up to `max` keys to values each through `of`, as `{ [key]: T }`. */
export const rec = <T>(of: Guard<T>, max = Infinity): Guard<Record<string, T>> => (v) => {
  const o = isRecord(v) ? v : fail("an object");
  const keys = Object.keys(o);
  if (keys.length > max) fail(`up to ${max} keys`);
  return Object.fromEntries(keys.map((k) => [k, at(k, of, o[k])]));
};

/** null as null, anything else through `g`: a field that says "none" on purpose. */
export const nul = <T>(g: Guard<T>): Guard<T | null> => (v) => (v === null ? null : g(v));

/** `g`'s value, or null when it throws `Bad`: for a message that's dropped rather than answered. */
export const check = <T>(g: Guard<T>, v: unknown): T | null => {
  try { return g(v); } catch (e) { if (e instanceof Bad) return null; throw e; }
};
