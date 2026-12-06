import { expect, test } from "bun:test";
import { INK_TAKES, inkFirst, inkLine, inTen } from "../src/ink.ts";
import { bindBelow, INK, OWN_MAX } from "../src/journey.ts";

// A first fight with a wampus cat still too strong to bind: in every take the Book says what ink is (how many drops)
// and how far to wear it down, with the game's own numbers, and how many drops a torn try left.
test("the Book says what ink is and the bind line, with the game's numbers, in every take", () => {
  const pct = Math.round(bindBelow(false) * 100);
  const c = { key: "B", pct, left: 2, drops: INK, max: OWN_MAX, odds: 0, boss: false };
  for (const k of INK_TAKES) {
    expect(inkFirst(k, c)).toContain(`${INK} drops`);
    expect(inkLine(k, "wear", c)).toContain(`${pct}%`);
    expect(inkLine(k, "early", c)).toContain(`${pct}%`);
    expect(inkLine(k, "tore", c)).toContain("2 drops");
    expect(inkLine(k, "full", c)).toContain(String(OWN_MAX));
  }
});

// The odds in words at the edges a player meets: a sure thing short of 100% is never "ten in ten", a sliver over
// nothing is never "never".
test("odds in tenths never round a near-sure try up to sure or a slim one down to never", () => {
  expect(inTen(0.95)).toBe("nine times in ten");
  expect(inTen(0.02)).toBe("once in ten");
  expect(inTen(0)).toBe("never");
  expect(inTen(0.475)).toBe("half the time");
});
