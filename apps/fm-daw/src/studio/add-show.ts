// The room shop's pictures (add-panel.ts): every thing you can add, drawn from its own model (added-3d.ts) on the shops' stand.
import { addedThing } from "./added-3d.ts";
import type { AddableId, Form, PlacedSetup } from "./addables.ts";
import { mountStand } from "./shop-kit.ts";

/** Small gear on a table: the picture goes in on its top, this many metres across and down, and lets the legs run out of it. */
const CLOSE: Partial<Record<AddableId, { w: number; h: number }>> = {
  "drum-machine": { w: 0.6, h: 0.2 }, sampler: { w: 0.55, h: 0.2 }, decks: { w: 1.15, h: 0.25 }, mic: { w: 0.7, h: 0.9 },
};

/** A thing to draw; `setup`: the saved pedalboard or amp it is. */
export interface Shown { id: AddableId; form: Form; setup?: PlacedSetup }
/** What names a thing's picture: two saved setups never share one. */
export const shownKey = ({ id, form, setup }: Shown) => `${id}:${form}${setup ? `:${JSON.stringify(setup.device)}` : ""}`;

export function mountAddShow() {
  const s = mountStand<Shown>({
    make: ({ id, form, setup }) => addedThing({ key: "shop", id, form, at: [0, 0], yaw: 0, setup }),
    key: shownKey,
    close: ({ id, form, setup }) => (form === "3d" && !setup ? CLOSE[id] : undefined),
  });
  return { canvas: s.canvas, run: s.run, pick: s.pick, still: s.still };
}
