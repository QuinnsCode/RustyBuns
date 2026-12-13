// Planning a rack (src/wall/eurorack.ts): every demo on the demo wall fits its case, stays under its supply and plays
// through the sound wall's engine; and the checks a real rack fails on (a full row, an overloaded rail, two cables
// in one input) say so.
import { expect, setDefaultTimeout, test } from "bun:test";
import { DEMOS } from "../src/wall/eurorack-demos.ts";
import { MODULES, Rack, addCable, addModule, check, emptyRack, toSpec } from "../src/wall/eurorack.ts";
import { renderWall } from "../src/wall/wall.ts";
import { check as guard } from "@rustybuns/util/guard";

setDefaultTimeout(20_000);

const rms = (x: Float32Array) => Math.sqrt(x.reduce((s, v) => s + v * v, 0) / x.length);

for (const d of DEMOS) {
  test(`demo "${d.name}" fits, stays under its supply, and plays`, () => {
    const k = check(d.rack);
    expect(k.problems).toEqual([]);
    expect(k.playing).toBe(true);
    const { left } = renderWall(toSpec(d.rack), 1.5);
    expect(rms(left)).toBeGreaterThan(0.005);
    // it survives the trip through a link or storage
    expect(guard(Rack, JSON.parse(JSON.stringify(d.rack)))).toEqual(d.rack);
  });
}

test("a full row, an overloaded supply and a second cable into an input", () => {
  let r = emptyRack("skiff-84");
  r = { ...r, psu: "tiny" };
  // every module, as many times as fit: the 84 HP row fills and the next is turned away in words
  for (const m of MODULES.filter((x) => x.plays)) { const got = addModule(r, m.kind); if (typeof got !== "string") r = got.rack; }
  expect(check(r).rows[0].free).toBeLessThan(10);
  expect(addModule(r, "mix")).toMatch(/No 16 HP gap left in the case/);
  // the DIY kit's 150 mA can't feed a full row planned on each chip's most
  const k = check(r);
  const p12 = k.power.find((p) => p.rail === "p12");
  expect(p12 && p12.max > 0.8 * 150).toBe(true);
  expect(k.problems.some((p) => p.startsWith("+12 V draws up to"))).toBe(true);
  // one input takes one cable: a second one replaces the first
  const two = addCable(r, ["seq", "cv"], ["vco", "voct"]);
  if (typeof two === "string") throw new Error(two);
  const again = addCable(two, ["vco", "voct"], ["lfo", "tri"]);
  if (typeof again === "string") throw new Error(again);
  expect(again.cables.filter((c) => c.to[0] === "vco" && c.to[1] === "voct")).toEqual([{ from: ["lfo", "tri"], to: ["vco", "voct"] }]);
  expect(addCable(r, ["seq", "cv"], ["vco", "saw"])).toBe("Both ends are outputs: cable an output into an input");
});
