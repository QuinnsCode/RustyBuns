// The new film ships (ships/) are heavy, and the owner approves them one film at a time. A film in `APPROVED` wears them for
// everybody; any other wears them only when the page is asked, with `?ships=new`, which is how the films are looked at and
// rendered. For the rest, and for the battle's set pieces, nothing of theirs is fetched or built, and every hull, its size and
// its guns are the game's own. Whoever stages a film asks `wearsNew` once and hands the answer down to its hulls.
import type { ShipKind, Side } from "../names.ts";
import { type FilmKind, type FilmSpec, filmSpec } from "./ships/specs.ts";
import type { Actor } from "./staging.ts";

const APPROVED: ReadonlySet<string> = new Set(["alkatra"]);
const asked = new URLSearchParams(globalThis.location?.search ?? "").get("ships") === "new";
/** Whether this film wears them. */
export const wearsNew = (film: string) => asked || APPROVED.has(film);

/** The hull a film's ship wears: her kind's own, or another she is dressed in (`Actor.wears`). */
export const wornBy = (a: Pick<Actor, "kind" | "wears">): FilmKind => a.wears ?? a.kind;
/** The game's kind behind a hull: how long she is, and what she wears without the film ships. */
export const gameKind = (kind: FilmKind): ShipKind => (kind === "sniper" ? "cruiser" : kind);
/** The film ship's numbers for a kind, when they are worn and there is one. */
export const fineSpec = (kind: FilmKind, fine: boolean): FilmSpec | null => (fine ? filmSpec(kind) : null);
/** The film ship itself, fetched and built the first time a scene shows one. */
export const fineShip = async (kind: FilmKind, fine: boolean) => (fineSpec(kind, fine) ? (await import("./ships/index.ts")).filmShip(kind) : null);
/** A film ship's searchlights. */
export const fineLamps = async (seats: NonNullable<FilmSpec["lamps"]>, side: Side) => new (await import("./ships/lamps.ts")).Searchlights(seats, side);
export type FineLamps = Awaited<ReturnType<typeof fineLamps>>;
/** The guns of a film ship, and the metal the game's own guns are made of beside one. */
export async function fineGuns(side: Side, fine: boolean) {
  if (!fine) return null;
  const [{ gunMetal, gunSkin }, guns] = await Promise.all([import("./ships/surface.ts"), import("./ships/guns.ts")]);
  return { ...guns, metal: gunMetal(side), skin: () => gunSkin(side) };
}
export type FineGuns = NonNullable<Awaited<ReturnType<typeof fineGuns>>>;
