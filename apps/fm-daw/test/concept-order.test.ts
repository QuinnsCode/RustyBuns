// Learn's paths show their concept lessons in ladder order (#7414), not the alphabetical order of an import namespace.
import { expect, test } from "bun:test";
import * as LESSON_FILES from "../src/learn/lessons/index.ts";
import { LESSON_ORDER } from "../src/learn/concept.ts";
import { LEARN_PATHS } from "../src/paths.ts";

const firstOf = (path: string) => LEARN_PATHS.find((p) => p.id === path)?.groups[0]?.lessons[0]?.id;

test("every lesson in lessons/index.ts has its place in LESSON_ORDER", () => {
  expect(Object.values(LESSON_FILES).map((l) => l.id).filter((id) => !LESSON_ORDER.includes(id))).toEqual([]);
});

test("each path starts at the bottom of its ladder, not at the first name in the alphabet", () => {
  expect(firstOf("physics")).toBe("electron");
  expect(firstOf("ee")).toBe("voltage-current");
  expect(firstOf("boards")).toBe("schematic-netlist");
  expect(firstOf("mix")).toBe("mix-what");
  const ee = LEARN_PATHS.find((p) => p.id === "ee")?.groups[0]?.lessons.map((l) => l.id) ?? [];
  expect(ee.indexOf("decibels")).toBeLessThan(ee.indexOf("capacitors-rc"));
});

test("each path shows all its lessons in the ladder's order", () => {
  const lessons = Object.values(LESSON_FILES);
  for (const path of ["physics", "ee", "boards", "mix"]) {
    const ids = new Set(lessons.filter((l) => l.path === path).map((l) => l.id));
    const shown = LEARN_PATHS.find((p) => p.id === path)?.groups[0]?.lessons.map((l) => l.id);
    expect({ path, shown }).toEqual({ path, shown: LESSON_ORDER.filter((id) => ids.has(id)) });
  }
});
