import { expect, setDefaultTimeout, test } from "bun:test";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fit, score, train } from "./steer-model.ts";
import { loadModel, overrides, table, type Doc } from "./steer.ts";

setDefaultTimeout(30_000);

// A made-up history: mirror fixes in one app that merge without help, fleet deck reworks in another that get steered and closed.
const DAY = 864e5;
const docs: Doc[] = Array.from({ length: 60 }, (_, i) => {
  const mirror = i % 2 === 0, text = mirror ? `Fix the mirror toggle in the studio panel, issue #${100 + (i % 6)}` : `Rework the fleet deck carrier orders and the zone fields`;
  return { pr: 1000 + i, title: text, text, ask: text.length, files: [mirror ? "apps/studio/src/mirror.ts" : "apps/fleet/src/deck.ts"], app: mirror ? "studio" : "fleet",
    created: i * DAY, merged: mirror, steers: mirror ? 0 : 4, issues: mirror ? [100 + (i % 6)] : [] };
});

test("history in, score out, and the owner's override label wins over what happened", () => {
  const rows = table(docs, new Map(), []);
  expect(JSON.stringify(train(rows, 7))).toBe(JSON.stringify(train(rows, 7)));
  const plain = fit(rows, 7), mirrorRow = rows.at(-2)!, fleetRow = rows.at(-1)!;
  expect(score(plain, mirrorRow.x).p).toBeGreaterThan(score(plain, fleetRow.x).p);
  expect(score(plain, fleetRow.x).steers).toBeGreaterThan(score(plain, mirrorRow.x).steers);

  // the owner closed every mirror task's issue: those rows now count as not merged, and the mirror score drops
  const said = overrides([...[100, 101, 102, 103, 104, 105].map((issue) => JSON.stringify({ at: 1, issue, override: "closed" })), '{"at":1,"app":"studio","files":[]}']);
  const relabelled = table(docs, said, []);
  expect(relabelled.filter((r) => r.merged).length).toBe(0);
  expect(score(fit(relabelled, 7), mirrorRow.x).p).toBeLessThan(score(plain, mirrorRow.x).p);
});

test("runs steered 3+ times are flagged by their own classifier, its line drawn before the held-out part", () => {
  // one task in five is a rare kind that merges but takes 3 steers; the merge model and the steer median both miss it.
  // Briefs of 50+ words, so v1 does not call every one "too thin" and flag it: that would hand v2 an unlimited false-alarm budget.
  const brief = " Must do: keep the change inside the one panel named here, keep its keyboard shortcut, and leave the saved layout as it was. Must not do: touch the other panels, rename the settings keys or change the theme. Check: open the app, press the control twice and see it come back the same.";
  const rare: Doc[] = Array.from({ length: 100 }, (_, i) => {
    const deck = i % 5 === 0, text = (deck ? "Rework the fleet deck carrier orders." : `Fix the mirror toggle, issue #${100 + (i % 6)}.`) + brief;
    return { pr: 2000 + i, title: text, text, ask: text.length, files: [deck ? "apps/fleet/src/deck.ts" : "apps/studio/src/mirror.ts"], app: deck ? "fleet" : "studio",
      created: i * DAY, merged: true, steers: deck ? 3 : 0, issues: [] };
  });
  const rows = table(rare, new Map(), []), m = train(rows, 3);
  expect(JSON.stringify(m)).toBe(JSON.stringify(train(rows, 3)));
  const deck = score(m, rows.at(-5)!.x), mirror = score(m, rows.at(-1)!.x);
  expect(deck.heavy).toBeGreaterThan(mirror.heavy);
  expect(deck.risky).toBe(true);
  expect(mirror.risky).toBe(false);
  expect(m.eval.v2.caught).toBe(m.eval.v2.steered);
});

test("a wrong-shaped override or model file is turned away, and v1 makes the call", () => {
  expect(overrides(['{"at":1,"issue":"12","override":"closed"}', '{"at":1,"issue":12,"override":"deleted"}', "not json"]).size).toBe(0);
  const file = path.join(mkdtempSync(path.join(tmpdir(), "steer-model-")), "model.json");
  writeFileSync(file, JSON.stringify({ version: 1, merged: "trees", beats: 1 }));
  expect(loadModel(file)).toEqual({ why: "v2 model file unreadable (bun run steer --train)" });
});
