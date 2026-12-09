import { expect, test } from "bun:test";
import { loadJourney, newJourney } from "../src/journey.ts";
import { due, GuideBook, GUIDES, mark, type Cue } from "../src/guides.ts";

test("a new game sees travel step 1 on the trail, combat step 1 at the first fight, and a reload repeats neither", () => {
  const j = newJourney(["hodag", "squonk", "jackalope"], 1000)!;
  const cues = new Set<Cue>(["world"]);

  // the world opens: walk and run, the travel track's first step; nothing for a fight yet
  const walk = due(j, cues, "world")!;
  expect(walk).toMatchObject({ key: "travel.walk", n: 1, of: GUIDES.tracks[0]!.steps.length });
  expect(due(j, cues, "fight")).toBeNull();
  mark(j, walk.key);
  expect(due(j, cues, "world")).toBeNull(); // shown once: the trail is quiet until the next thing happens

  // the first fight: move and face, the combat track's first step
  cues.add("fight");
  const face = due(j, cues, "fight")!;
  expect(face).toMatchObject({ key: "combat.face", n: 1 });
  mark(j, face.key);

  // saved and loaded back: the same cues again (a new session raises them again) show nothing already seen
  const back = loadJourney(JSON.stringify(j))!;
  expect(back.guides).toEqual(["travel.walk", "combat.face"]);
  expect(due(back, cues, "world")).toBeNull();
  expect(due(back, cues, "fight")).toBeNull();
  // the next thing on the trail still teaches, unless the guides are off
  cues.add("strode");
  expect(due(back, cues, "world")?.key).toBe("travel.map");
  expect(due(back, cues, "world", false)).toBeNull();
});

test("a guides file of the wrong shape fails at load", () => {
  expect(() => GuideBook({ tracks: [{ id: "travel", title: "Travel", steps: [{ id: "x", cue: "teleport", where: "world", title: "x", say: "x" }] }] })).toThrow();
});
