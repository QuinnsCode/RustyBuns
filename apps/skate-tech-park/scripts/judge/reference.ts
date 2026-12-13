// The judge's targets, read through one guard: score.ts reads reference.json, score.v1.ts reference.v1.json.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { num, obj, rec, str, type Of } from "@rustybuns/util/guard";

const text = str(200, { min: 0 });
export const Metric = obj({ target: num(-1e6, 1e6), tol: num(0, 1e6), unit: text, weight: num(0, 100), kind: text });
export type Metric = Of<typeof Metric>;
export const Reference = obj({ metrics: rec(Metric, 100) });

export const readReference = (file: string): Record<string, Metric> =>
  Reference(JSON.parse(readFileSync(join(import.meta.dir, file), "utf8"))).metrics;
