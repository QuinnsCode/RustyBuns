// A game's place, as the World workspace edits it: content/world.json, a file the game reads and draws in its own way. It lists its
// own kinds, so a boat an agent added is offered here with nothing to change. Edits go on the file's text and leave alone all that
// this panel doesn't know (the weather, a thing's name), and each thing keeps a line of its own, so two people's changes rarely meet.
import { arr, check, isRecord, num, obj, opt, str, type Of } from "@rustybuns/util/guard";
import { parseJson } from "@rustybuns/util/http";

export const WORLD_FILE = "content/world.json", THINGS_MAX = 60;
const Thing = obj({ kind: str(40), x: num(0, 1), size: opt(num(0.2, 5)), color: opt(str(7, { re: /^#[0-9a-f]{6}$/i })) });
const World = obj({ kinds: arr(str(40), 40), hour: opt(num(0, 24)), things: arr(Thing, THINGS_MAX) });
export type Thing = Of<typeof Thing>;
export type World = Of<typeof World>;

/** The place, or null: the game has none, or its file isn't one this panel can read. */
export const readWorld = (text: string | null): World | null => (text === null ? null : check(World, parseJson(text)));
/** Whether there is anything in it yet, which is when World shows itself. */
export const begun = (w: World | null): w is World => !!w && (w.hour !== undefined || w.things.length > 0);

export type Edit = { do: "hour"; hour: number } | { do: "add"; thing: Thing } | { do: "change"; at: number; was: string; to: Partial<Thing> } | { do: "remove"; at: number; was: string };

/** The file with one edit made, or null when it can't be: the file is unreadable or full, or thing `at` isn't a `was` any more. */
export function edit(text: string, e: Edit): string | null {
  const file = parseJson(text);
  if (!readWorld(text) || !isRecord(file) || !Array.isArray(file.things)) return null;
  const things: unknown[] = [...file.things];
  if (e.do === "add") { if (things.length >= THINGS_MAX) return null; things.push(e.thing); }
  else if (e.do !== "hour") {
    const now = things[e.at];
    if (!isRecord(now) || now.kind !== e.was) return null;
    if (e.do === "remove") things.splice(e.at, 1); else things[e.at] = { ...now, ...e.to };
  }
  return print(Object.entries({ ...file, ...(e.do === "hour" && { hour: e.hour }), things }));
}

/** One line for each setting and each thing. */
function print(settings: [string, unknown][]) {
  const line = (v: unknown) => JSON.stringify(v, null, 1).replace(/\n\s*/g, " ");
  const rows = settings.map(([k, v]) => `  ${JSON.stringify(k)}: ${k === "things" && Array.isArray(v) && v.length ? `[\n${v.map((t) => `    ${line(t)}`).join(",\n")}\n  ]` : line(v)}`);
  return `{\n${rows.join(",\n")}\n}\n`;
}
