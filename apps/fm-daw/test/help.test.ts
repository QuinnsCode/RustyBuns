// The jam room's "What you can do here" (#5395) as a first-time player walks it: in the door, up to the keys, sat
// down, then over to the desk. The card and the key strip follow where you are, and Tab (the instrument's panel) is on
// both the moment you sit. The menu's keys table reads the same list.
import { expect, test } from "bun:test";
import { ACTIONS, card, keysTable, strip } from "../src/studio/actions.ts";
import { allRows, findHelp, helpTop, type Row } from "../src/studio/help-tree.ts";
import { LESSONS } from "../src/studio/lessons.ts";
import { newJam, sit, spotOf, stand, walkTo } from "../src/studio/jam.ts";
import { LIVE_ROOM } from "../src/studio/rooms/index.ts";

const keysOf = (xs: { key: string }[]) => xs.map((a) => a.key);

test("the card and the key strip follow you from the door to a seat to the desk", () => {
  const j = newJam(LIVE_ROOM), kind = () => spotOf(j, j.me.seat)?.kind ?? null;

  // Walking in: the strip says sit, plug in your guitar, help and the menu; the card opens on Walking.
  expect(keysOf(strip(kind()))).toEqual(["E", "I", "Space", "V", "?", "Esc"]);
  const walking = card(kind());
  expect(walking[0]).toMatchObject({ where: "walk", here: true });
  expect(walking.filter((g) => g.here)).toHaveLength(1);

  // Up to the keys and sit: Tab is the first key on the strip, and the card opens on the seated group with Tab in it.
  walkTo(j, 2.6, 1.4);
  expect(sit(j, "keys")).toEqual({ ok: true });
  expect(keysOf(strip(kind()))).toEqual(["Tab", "Z / X", "/", "Q", "?", "Space", "Esc"]);
  const seated = card(kind());
  expect(seated[0]).toMatchObject({ where: "seat", here: true });
  expect(seated[0].actions.find((a) => a.key === "Tab")?.does).toContain("panel");
  expect(keysOf(seated[0].actions)).toContain("Z / X");
  expect(keysOf(seated[0].actions)).not.toContain("A to L");   // that's the kit's

  // At the kit: drums, no octave.
  stand(j); walkTo(j, -0.6, 1.4);
  expect(sit(j, "drums")).toEqual({ ok: true });
  expect(keysOf(strip(kind()))).toEqual(["Tab", "?", "Space", "Esc"]);
  expect(keysOf(card(kind())[0].actions)).toEqual(expect.arrayContaining(["Tab", "A to L"]));

  // Into the control room, to the desk: the groove and how you hear the band, and standing up.
  stand(j);
  for (const [x, z] of [[1, -0.8], [3.6, -0.8], [3.6, -2.2], [1.8, -3.2], [0.3, -3.2]]) walkTo(j, x, z);   // through the control room's door, round behind the desk
  expect(sit(j, "desk")).toEqual({ ok: true });
  expect(keysOf(strip(kind()))).toEqual(["P", "C", "?", "Space", "Esc"]);
  expect(card(kind())[0]).toMatchObject({ where: "desk", here: true });

  // The menu's keys table is the same list: every key once, the seated ones marked.
  const table = keysTable();
  expect(table).toContainEqual(["Tab (seated)", "The instrument's panel: patch, EQ, mixer strip, notes"]);
  expect(new Set(table.map(([k]) => k)).size).toBe(table.length);
});

test("every key and lesson is somewhere under the first two rows, and plain words find them", () => {
  const under = allRows(helpTop(null));
  for (const a of ACTIONS) expect(under.some((r) => r.t === "key" && r.action === a)).toBe(true);
  for (const l of LESSONS) expect(under.some((r) => r.t === "lesson" && r.lesson === l)).toBe(true);

  const names = (rows: Row[]) => rows.map((r) => (r.t === "topic" ? r.topic.id : r.t === "add" ? "add" : r.t === "lesson" ? r.lesson.id : r.action.key));
  expect(names(findHelp("how do I walk", null))[0]).toBe("WASD");
  expect(names(findHelp("controls", null))).toContain("move");
  expect(names(findHelp("add a drum kit", null))).toContain("add");
  expect(names(findHelp("Speakers", null))).toEqual(expect.arrayContaining(["add", "speakers", "pa"]));
  expect(findHelp("zzz", null)).toEqual([]);
  // sat down, each key is found once though Your keys now repeats it
  const seated = findHelp("octave", "keys");
  expect(new Set(seated.map((r) => (r.t === "key" ? r.action : r))).size).toBe(seated.length);
});
