// The room shop's pictures (add-panel.ts): every thing you can add, drawn from its own model (added-3d.ts) on the shops' stand.
import { addedThing } from "./added-3d.ts";
import type { AddableId, Form } from "./addables.ts";
import { mountStand } from "./shop-kit.ts";

/** Small gear on a table: the picture goes in on its top, this many metres across and down, and lets the legs run out of it. */
const CLOSE: Partial<Record<AddableId, { w: number; h: number }>> = {
  "drum-machine": { w: 0.6, h: 0.2 }, sampler: { w: 0.55, h: 0.2 }, decks: { w: 1.15, h: 0.25 }, mic: { w: 0.7, h: 0.9 },
};

export function mountAddShow() {
  const s = mountStand<{ id: AddableId; form: Form }>({
    make: ({ id, form }) => addedThing({ key: "shop", id, form, at: [0, 0], yaw: 0 }),
    key: ({ id, form }) => `${id}:${form}`,
    close: ({ id, form }) => (form === "3d" ? CLOSE[id] : undefined),
  });
  return { canvas: s.canvas, run: s.run, pick: (id: AddableId, form: Form) => s.pick({ id, form }), still: (id: AddableId, form: Form, to: HTMLCanvasElement) => s.still({ id, form }, to) };
}
