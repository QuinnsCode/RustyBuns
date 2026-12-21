import { describe, expect, setDefaultTimeout, test } from "bun:test";
import { Bad } from "@rustybuns/util/guard";
import { loadJourney, newJourney } from "../src/journey.ts";
import { societyTokens } from "../src/compendium.ts";
import { poiById } from "../src/world/poi.ts";
import { toWorld } from "../src/world/towns.ts";
import type { Spot } from "../src/world/hunts.ts";
import { beside, DOORSTEP, lodgeIn, open, outside, press, reachAt, Society, stageOf, step, talk, tokensOf, type Lodge } from "../src/world/lodges.ts";
import saltAndEmber from "../content/society-salt-and-ember.json";

setDefaultTimeout(30_000);

/** Walks lodge `l`'s room through `via` in 10 cm steps, the way a held key does; where you end up. */
function walk(l: Lodge, from: Spot, ...via: Spot[]): Spot {
  let at = from;
  for (const to of via) for (let i = 0; i < 400; i++) {
    const dx = to.x - at.x, dz = to.z - at.z, d = Math.hypot(dx, dz);
    if (d < 0.05) break;
    at = step(l, at, (dx / d) * Math.min(0.1, d), (dz / d) * Math.min(0.1, d));
  }
  return at;
}

describe("secret society lodges (#7566)", () => {
  test("region 1: solve the puzzle by the landmark, walk in, talk, and the token is in the Compendium", () => {
    const j = newJourney(["hodag", "squonk", "jackalope"])!, l = lodgeIn(1)!;
    expect(l.s.name).toBe("The Salt and Ember Society");
    expect(poiById(l.mark)?.kind).toBe("landmark");
    // shut, its door only tells you the sign
    expect(reachAt(l, j, l.door)).toEqual({ door: true });
    expect(stageOf(j, l.id)).toBe(0);
    // walk up to each piece on the open ground: out of turn starts it again, in the sign's order it opens
    const use = (done: string[], id: string) => {
      const p = l.s.pieces.find((q) => q.id === id)!, by = reachAt(l, j, toWorld(l, p.at));
      expect(by).toEqual({ piece: p });
      return press(l.s, done, id);
    };
    const wrong = use([], "ember");
    expect([wrong.done, wrong.said, wrong.open]).toEqual([[], l.s.wrong, false]);
    let done: string[] = [], last = wrong;
    for (const id of l.s.order) { last = use(done, id); done = last.done; }
    expect(last.open).toBe(true);
    expect(last.said).toContain(l.s.opened);
    open(j, l.id);
    expect(stageOf(j, l.id)).toBe(1);
    // open: the pieces are done with, and the door is the way in
    expect(reachAt(l, j, toWorld(l, l.s.pieces[0]!.at))).toBeNull();
    // inside: round the table to the innkeeper, who hands over the token and the quest step
    const atKeeper = walk(l, DOORSTEP, { x: 2.4, z: -2 }, { x: 2.4, z: -4.4 });
    const keeper = beside(l, atKeeper)!;
    expect(keeper.id).toBe("innkeeper");
    const first = talk(j, l, keeper);
    expect(first.token).toBe(true);
    expect(first.said).toContain(l.s.token.name);
    // the others still have their line, and nobody hands it over twice
    const cook = beside(l, walk(l, atKeeper, { x: 2.4, z: -2 }, { x: -2.4, z: -2 }, { x: -2.4, z: -4.4 }))!;
    expect(cook.id).toBe("head-cook");
    expect(talk(j, l, cook)).toEqual({ said: `${cook.who}: ${cook.line}`, token: false });
    // the save keeps it, and the Compendium's Factions chapter shows the token and the step
    const back = loadJourney(JSON.stringify(j))!;
    expect(tokensOf(back).map((t) => t.token.name)).toEqual(["The Ember Spoon"]);
    const page = societyTokens(tokensOf(back));
    expect(page).toContain("The Ember Spoon");
    expect(page).toContain(l.s.quest.title);
    // and back out of the door onto the open ground
    expect(outside(walk(l, atKeeper, { x: 2.4, z: -1.5 }, { x: 0, z: -1.5 }, { x: 0, z: 1.5 }))).toBe(true);
  });

  test("region 2 has its own society, lodge and puzzle, all from data", () => {
    const l = lodgeIn(2)!;
    expect(l.s.name).toBe("The Bell-Founders");
    expect(poiById(l.mark)?.n).toBe(2);
    expect(new Set(l.s.order)).toEqual(new Set(l.s.pieces.map((p) => p.id)));
  });

  test("regions 3 to 9 each have a lodge by one of their landmarks, and its sign's order opens it (#7589)", () => {
    const names: string[] = [];
    for (let n = 3; n <= 9; n++) {
      const l = lodgeIn(n), j = newJourney(["hodag", "squonk", "jackalope"])!;
      expect(l).toBeDefined();
      if (!l) continue;
      names.push(l.s.name);
      expect(poiById(l.mark)?.n).toBe(n);
      let done: string[] = [], opened = false;
      for (const id of l.s.order) {
        const p = l.s.pieces.find((q) => q.id === id)!;
        expect(reachAt(l, j, toWorld(l, p.at))).toEqual({ piece: p });
        const r = press(l.s, done, id);
        done = r.done; opened = r.open;
      }
      expect(opened).toBe(true);
    }
    expect(new Set(names).size).toBe(7);
  });

  test("a society file of the wrong shape is refused, saying why", () => {
    const good = structuredClone(saltAndEmber);
    expect(Society(good).id).toBe("salt-and-ember");
    const bad = (change: (f: typeof good) => void) => { const f = structuredClone(saltAndEmber); change(f); return () => Society(f); };
    expect(bad((f) => { f.pieces = f.pieces.slice(0, 1); })).toThrow(Bad);
    expect(bad((f) => { f.order = ["salt", "salt", "plate"]; })).toThrow("every piece once");
    expect(bad((f) => { f.members[0]!.line = "Light a candle at the temple."; })).toThrow("no faiths");
    expect(bad((f) => { f.members[0]!.at = { x: 0, z: -1 }; })).toThrow("back half");
    expect(bad((f) => { f.room.light = "orange"; })).toThrow(Bad);
    expect(() => Society({ ...good, n: 10 })).toThrow(Bad);
  });
});
