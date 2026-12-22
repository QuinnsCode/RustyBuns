// Every staged film, by the story scene that plays it (scenes/<id>.json lists the asset `set.war`).
import type { Staging } from "../staging.ts";
import { breath } from "./breath.ts";
import { everything } from "./everything.ts";
import { flag } from "./flag.ts";
import { corner, morrow } from "./morrow.ts";

export const FILMS: { readonly [scene: string]: Staging } = {
  "last-breath-1": morrow,
  "last-breath-2": corner,
  "last-breath-3": flag,
  "last-breath-4": everything,
  "last-breath-5": breath,
};
