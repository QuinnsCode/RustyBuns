// A block of sound sent between a figure and its worker, checked on arrival.
import { Bad, type Guard } from "@rustybuns/util/guard";

export const samples: Guard<Float32Array<ArrayBuffer>> = (v) => {
  if (!(v instanceof Float32Array)) throw new Bad("samples, as a Float32Array");
  return new Float32Array(v);
};
