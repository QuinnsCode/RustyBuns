// The new film ships (ships/) are far too heavy for a game to load, and the owner has not called them final. So the page
// wears them only when it is asked to, with `?ships=new`: that is how the films are looked at and rendered. Without it
// nothing of theirs is fetched or built, and every hull, its size and its guns are the game's own.
import type { ShipKind, Side } from "../names.ts";
import { type FilmKind, type FilmSpec, filmSpec } from "./ships/specs.ts";
import type { Actor } from "./staging.ts";

/** Whether the page wears them. */
export const fine = new URLSearchParams(globalThis.location?.search ?? "").get("ships") === "new";

/** The hull a film's ship wears: her kind's own, or another she is dressed in (`Actor.wears`). */
export const wornBy = (a: Pick<Actor, "kind" | "wears">): FilmKind => a.wears ?? a.kind;
/** The game's kind behind a hull: how long she is, and what she wears without the film ships. */
export const gameKind = (kind: FilmKind): ShipKind => (kind === "sniper" ? "cruiser" : kind === "hive" ? "carrier" : kind);
/** The film ship's numbers for a kind, when the page wears them and there is one. */
export const fineSpec = (kind: FilmKind): FilmSpec | null => (fine ? filmSpec(kind) : null);
/** The film ship itself, fetched and built the first time a scene shows one. */
export const fineShip = async (kind: FilmKind) => (fineSpec(kind) ? (await import("./ships/index.ts")).filmShip(kind) : null);
/** A film ship's searchlights. */
export const fineLamps = async (seats: NonNullable<FilmSpec["lamps"]>, side: Side) => new (await import("./ships/lamps.ts")).Searchlights(seats, side);
export type FineLamps = Awaited<ReturnType<typeof fineLamps>>;
/** The guns of a film ship, and the metal the game's own guns are made of beside one. */
export async function fineGuns(side: Side) {
  if (!fine) return null;
  const [{ gunMetal, gunSkin }, guns] = await Promise.all([import("./ships/surface.ts"), import("./ships/guns.ts")]);
  return { ...guns, metal: gunMetal(side), skin: () => gunSkin(side) };
}
export type FineGuns = NonNullable<Awaited<ReturnType<typeof fineGuns>>>;
