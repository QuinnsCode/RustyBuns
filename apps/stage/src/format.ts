// A scene file written the way the games' scenes/*.json are by hand: one field a line at the top, a list of objects
// one item a line, everything else on one line with spaces inside the brackets. A save of an untouched scene is the
// same bytes, so a PR shows only what was edited. Fields keep the order they came in.
import { Bad, isRecord, type Guard } from "@rustybuns/util/guard";

export type Json = null | boolean | number | string | Json[] | { [key: string]: Json };

const isList = (v: unknown): v is Json[] => Array.isArray(v);
const isMap = (v: unknown): v is { [key: string]: Json } => typeof v === "object" && v !== null && !Array.isArray(v);

/** Plain JSON (what JSON.parse gives), checked all the way down. */
export const asJson: Guard<Json> = (v) => {
  if (v === null || typeof v === "boolean" || typeof v === "string") return v;
  if (typeof v === "number") { if (Number.isFinite(v)) return v; throw new Bad("a finite number"); }
  if (Array.isArray(v)) return v.map(asJson);
  if (isRecord(v)) return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, asJson(x)]));
  throw new Bad("plain JSON");
};

/** One value on one line. */
function inline(v: Json): string {
  if (isList(v)) return v.length ? `[ ${v.map(inline).join(", ")} ]` : "[]";
  if (isMap(v)) {
    const keys = Object.keys(v);
    return keys.length ? `{ ${keys.map((k) => `${JSON.stringify(k)}: ${inline(v[k]!)}`).join(", ")} }` : "{}";
  }
  return JSON.stringify(v);
}

/** `scene` as file text, ending in a newline. */
export function formatScene(scene: Json): string {
  if (!isMap(scene)) return `${inline(scene)}\n`;
  const rows = Object.keys(scene).map((k) => {
    const v = scene[k]!;
    const body = isList(v) && v.length && v.every(isMap) ? `[\n${v.map((x) => `    ${inline(x)}`).join(",\n")}\n  ]` : inline(v);
    return `  ${JSON.stringify(k)}: ${body}`;
  });
  return `{\n${rows.join(",\n")}\n}\n`;
}
