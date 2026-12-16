import { expect, test } from "bun:test";
import { ground } from "../src/studio/lakeside.ts";
import { roofAt, STAGE, TENT, TRUSS } from "../src/studio/main-tent.ts";

test("the main stage tent stands on level meadow, the band has headroom on the whole deck, and the truss hangs clear of the cloth", () => {
  const { half, r, peak, eave } = TENT;
  // the cloth is highest at the king poles, comes down to the eave at the edge, and stops there
  expect(roofAt(half, 0)).toBeCloseTo(peak);
  expect(roofAt(0, r)).toBeCloseTo(eave);
  expect(roofAt(0, r + 0.1)).toBeNull();
  // everyone on the deck, out to its back corners, has 3 m over their head
  for (let x = STAGE.back; x <= STAGE.front; x += 0.5) for (let z = -STAGE.half; z <= STAGE.half; z += 0.5) {
    expect((roofAt(x, z) ?? 0) - STAGE.deck).toBeGreaterThan(3);
  }
  // the truss and the lamps on it never touch the cloth
  for (let z = -STAGE.half; z <= STAGE.half; z += 0.5) expect(roofAt(TRUSS.x, z) ?? 0).toBeGreaterThan(TRUSS.y + 0.5);
  // the Lakeside's floor is flat out to the guy stakes, 3.4 m past the eave
  for (let a = 0; a < Math.PI * 2; a += 0.1) for (const x of [-half, half]) {
    expect(Math.abs(ground(x + Math.cos(a) * (r + 3.4), Math.sin(a) * (r + 3.4)))).toBeLessThan(0.01);
  }
});
