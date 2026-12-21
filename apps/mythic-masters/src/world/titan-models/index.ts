// The titans: things far too big to fight, made in code. `titanModel(id)` builds one; give it a place in the world and
// call `update` every frame. Forward is +x, metres, origin at the waterline (the ground for the ox). The model does its
// own depth, rearing, foam, spray, breath and gulls; the world moves it at `speed` and turns it at `turn`.
import { blueOx } from "./blue-ox.ts";
import { leviathan } from "./leviathan.ts";
import { megalodon } from "./megalodon.ts";
import type { Titan, TitanId } from "./titan.ts";

export type { Hoof, Phase, Titan, TitanId, TitanState } from "./titan.ts";
const MAKE: Readonly<Record<TitanId, () => Titan>> = { megalodon, leviathan, "blue-ox": blueOx };
export const TITAN_IDS: readonly TitanId[] = ["megalodon", "leviathan", "blue-ox"];
/** Builds a titan. It takes a moment, so do it before it is seen. */
export function titanModel(id: TitanId): Titan {
  const t = MAKE[id]();
  t.update(0, { speed: 0, phase: "omen", jaw: 0, turn: 0 }); // posed from the first frame, not laid out straight
  return t;
}
