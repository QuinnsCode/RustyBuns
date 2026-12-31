// Builds a road animal or thing off the page's thread (one takes about a tenth of a second) while you are still a way down the road.
import type { Prop } from "../road.ts";
import { roadModel } from "./road-things.ts";

export interface Ask { prop: Prop; id: string }
export interface Built { id: string; position: Float32Array; normal: Float32Array; color: Uint16Array }

onmessage = (e: MessageEvent<Ask>) => {
  const { prop, id } = e.data, g = roadModel(prop, id);
  if (!g) return;
  const of = (name: string) => g.getAttribute(name).array, out = { id, position: of("position"), normal: of("normal"), color: of("color") };
  postMessage(out, { transfer: [out.position.buffer, out.normal.buffer, out.color.buffer] });
};
