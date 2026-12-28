import { expect, test } from "bun:test";
import { bandOf, GAP_FAR, GAP_OVER, GAP_TAKES, gapLine, gapTag } from "../src/gap.ts";

// A level-5 lead walking into a level-58 wild one far down the road: the Book says both levels and to walk away.
test("the Book names both levels and warns at a far gap, in every take", () => {
  expect(bandOf(5 + GAP_FAR, 5)).toBe("far");
  expect(bandOf(5 + GAP_OVER, 5)).toBe("over");
  expect(bandOf(5 + GAP_OVER - 1, 5)).toBe("even");
  expect(bandOf(5 - GAP_OVER, 5)).toBe("under");
  for (const k of GAP_TAKES) {
    const line = gapLine(k, "Hoop Snake", 58, "Hodag", 5);
    expect(line).toContain("58");
    expect(line).toMatch(/\b5\b/);
    expect(gapTag(k, 58, 5)).not.toBe("");
    expect(gapTag(k, 6, 5)).toBe("");
  }
});

// The Book called the cook's team "an even fight": it lost a beginner five in six. It says what the levels are, and how many are to come.
test("the Book never promises an even fight, and says who waits behind the first of a team", () => {
  for (const k of GAP_TAKES) {
    expect(gapLine(k, "Jackalope", 5, "Hodag", 5)).toContain("on paper");
    expect(gapLine(k, "Jackalope", 5, "Hodag", 5, 2)).toEndWith("Two more wait behind it.");
    expect(gapLine(k, "Jackalope", 5, "Hodag", 5, 1)).toEndWith("One more waits behind it.");
    expect(gapLine(k, "Jackalope", 5, "Hodag", 5)).not.toContain("behind");
  }
});

test("a fighter with a title of its own is not \"The The\"", () => {
  for (const k of GAP_TAKES) for (const lv of [2, 5, 7, 30]) expect(gapLine(k, "The Bather, Rougarou", lv, "Hodag", 5)).not.toContain("The The");
  expect(gapLine("a", "The Bather, Rougarou", 5, "Hodag", 5)).toStartWith("The Bather, Rougarou: level 5.");
  expect(gapLine("a", "Brill's best, Jackalope", 5, "Hodag", 5)).toStartWith("Brill's best, Jackalope: level 5.");
  expect(gapLine("a", "Jackalope", 5, "Hodag", 5)).toStartWith("The Jackalope: level 5.");
});
