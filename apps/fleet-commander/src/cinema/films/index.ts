// Every staged film, by the story scene that plays it (scenes/<id>.json lists the asset `set.war`).
import type { Staging } from "../staging.ts";
import { everything } from "./everything.ts";

export const FILMS: { readonly [scene: string]: Staging } = {
  "last-breath-4": everything,
};
