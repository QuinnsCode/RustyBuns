import { describe, expect, test } from "bun:test";
import { arrive } from "../src/world/poi.ts";
import { LODGES, lodgeIn, press, talk } from "../src/world/lodges.ts";
import { Society, SOCIETIES } from "../src/world/societies.ts";
import saltEmber from "../content/society-salt-ember.json";

describe("secret society lodges (#7566)", () => {
  test("regions 1 and 2 each have a lodge, its front a place you walk up to", () => {
    expect([1, 2].map((n) => lodgeIn(n)?.society.id)).toEqual(["salt-ember", "bell-founders"]);
    expect(LODGES.size).toBe(SOCIETIES.length);
    for (const l of LODGES.values()) expect(arrive(l.door, new Set()).map((p) => p.id)).toContain(l.id);
  });

  test("a thing out of turn puts them all out, and the sign's order opens it", () => {
    const l = lodgeIn(1)!, [a, b, c] = l.society.puzzle.order as [string, string, string];
    const wrong = press(l, [a], c);
    expect([wrong.done, wrong.open]).toEqual([[], false]);
    expect(wrong.said).toContain("gutter out");
    let done: string[] = [];
    for (const id of [a, a, b, c]) ({ done } = press(l, done, id)); // the second press of the first does nothing
    expect(done).toEqual([a, b, c]);
    expect(press(l, [a, b], c).open).toBe(true);
  });

  test("the token comes with the last member heard, once", () => {
    const l = lodgeIn(2)!, ids = l.members.map((m) => m.id);
    let heard: string[] = [];
    const tokens = ids.map((id) => { const r = talk(l, heard, id); heard = r.heard; return r.token; });
    expect(tokens).toEqual([...ids.slice(1).map(() => false), true]);
    expect(talk(l, heard, ids[0]!).token).toBe(false);
  });

  test("a society file of the wrong shape is turned away", () => {
    expect(() => Society({ ...saltEmber, n: "one" })).toThrow();
    expect(() => Society({ ...saltEmber, front: "temple" })).toThrow();
    expect(() => Society({ ...saltEmber, members: [saltEmber.members[0]] })).toThrow();
    expect(() => Society({ ...saltEmber, puzzle: { ...saltEmber.puzzle, things: [] } })).toThrow();
    // an order that misses a thing, or names one twice
    expect(() => Society({ ...saltEmber, puzzle: { ...saltEmber.puzzle, order: ["loaf", "loaf", "salt"] } })).toThrow();
    expect(() => Society({ ...saltEmber, puzzle: { ...saltEmber.puzzle, order: ["loaf", "salt"] } })).toThrow();
    expect(Society(saltEmber).id).toBe("salt-ember");
  });
});
