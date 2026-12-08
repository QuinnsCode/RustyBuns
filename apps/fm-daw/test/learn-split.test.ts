// The Worker never carries a Learn lesson's text (#7456): it once reached every lesson through src/paths.ts (for DOOR and
// the Green Room's app list), 60 lessons and half a megabyte it never served. The fix is importing what it needs from
// a module that doesn't load Learn. The page side is checked on the built client by `bun scripts/learn-split-check.ts`.
import { expect, setDefaultTimeout, test } from "bun:test";
import { join } from "node:path";
import { lessonMarks, workerText } from "../scripts/learn-split-check.ts";

const LEARN = join(import.meta.dir, "../src/learn");

setDefaultTimeout(30_000);

test("every lesson's mark survives minifying, so the build check can find it", async () => {
  const marks = lessonMarks();
  const out = await Bun.build({ entrypoints: marks.map(({ file }) => join(LEARN, file)), target: "browser", minify: true });
  expect(out.success).toBe(true);
  const text = (await Promise.all(out.outputs.map((o) => o.text()))).join("\n");
  expect(marks.filter(({ mark }) => !text.includes(mark)).map(({ file }) => file)).toEqual([]);
});

test("the Worker bundle holds no lesson's text", async () => {
  const worker = await workerText();
  expect(lessonMarks().filter(({ mark }) => worker.includes(mark)).map(({ file }) => file)).toEqual([]);
});
