// Builds props off the page's thread (a big one takes tens of milliseconds): asked for an id at a detail level, answers
// with its triangles. props-view.ts asks, and puts them on the GPU one at a time.
import { build } from "./index.ts";

export interface Ask { id: string; d: 0 | 1 | 2; living: boolean }
/** A built prop: each attribute's numbers, in the kit's own layout (kit.ts `done`). `aux` is `spin`, or `limb` when living. */
export interface Built extends Ask { position: Float32Array; normal: Float32Array; color: Uint16Array; aux: Float32Array }

onmessage = (e: MessageEvent<Ask>) => {
  const { id, d, living } = e.data, g = build(id, d, living);
  const of = (name: string) => g.getAttribute(name).array;
  const out = { id, d, living, position: of("position"), normal: of("normal"), color: of("color"), aux: of(living ? "limb" : "spin") };
  postMessage(out, { transfer: [out.position.buffer, out.normal.buffer, out.color.buffer, out.aux.buffer] });
};
