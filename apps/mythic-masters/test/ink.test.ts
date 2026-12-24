import { expect, test } from "bun:test";
import { INK_TAKES, inkFirst, inkLine } from "../src/ink.ts";
import { bindBelow, INK, OWN_MAX } from "../src/journey.ts";

// A first fight with a wampus cat still too strong to bind: in every take the Book says what ink is (how many drops)
// and how far to wear it down, with the game's own numbers, how many signs it takes, and how many drops a torn try left.
test("the Book says what ink is and the bind line, with the game's numbers, in every take", () => {
  const pct = Math.round(bindBelow(false) * 100);
  const c = { key: "B", pct, left: 2, drops: INK, max: OWN_MAX, signs: 2 };
  for (const k of INK_TAKES) {
    expect(inkFirst(k, c)).toContain(`${INK} drops`);
    expect(inkLine(k, "wear", c)).toContain(`${pct}%`);
    expect(inkLine(k, "now", c)).toContain("two signs");
    expect(inkLine(k, "early", c)).toContain(`${pct}%`);
    expect(inkLine(k, "tore", c)).toContain("2 drops");
    expect(inkLine(k, "full", c)).toContain(String(OWN_MAX));
  }
});
