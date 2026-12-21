// A body sculpted in a worker (sculpt, sent over, keepBody) is the one the page would have made itself.
import { expect, test } from "bun:test";
import { BUILDS, hasBody, human, keepBody, sculpt, type Ask, type Body } from "../src/human.ts";

const outfit = { top: "shirt", hair: "short", hat: "cap" } as const;

test("a body that came from a worker stands and paints the same as one made here", () => {
  const ask: Ask = { build: BUILDS.lanky, outfit, seed: 4 };
  const sent: Body = structuredClone(sculpt(ask));
  const here = human(ask.build, outfit, {}, 4).mesh.geometry;
  const other: Ask = { ...ask, seed: 5 };
  expect(hasBody(other)).toBe(false);
  // kept under another face's name, so that `human` has to take the sent one
  keepBody({ ...sent, ask: other });
  expect(hasBody(other)).toBe(true);
  const kept = human(other.build, outfit, { iris: "#334455" }, 5).mesh.geometry;
  for (const n of ["position", "normal", "skinIndex", "skinWeight", "surface", "grain", "zone"]) {
    expect(kept.getAttribute(n).itemSize).toBe(here.getAttribute(n).itemSize);
    expect(Buffer.from(kept.getAttribute(n).array.buffer).equals(Buffer.from(here.getAttribute(n).array.buffer))).toBe(true);
  }
  expect(kept.getIndex()!.count).toBe(here.getIndex()!.count);
  expect(kept.getAttribute("color").count).toBe(kept.getAttribute("position").count);
});
