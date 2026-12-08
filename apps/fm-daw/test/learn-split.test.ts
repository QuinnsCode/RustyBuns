// The Worker never carries a Learn lesson's text (#7456): it once reached every lesson through src/paths.ts (for DOOR and
// the Green Room's app list), 60 lessons and half a megabyte it never served. The fix is importing what it needs from
// a module that doesn't load Learn. The page side is checked on the built client by `bun scripts/learn-split-check.ts`.
import { expect, setDefaultTimeout, test } from "bun:test";
import { lessonMarks, workerText } from "../scripts/learn-split-check.ts";

setDefaultTimeout(30_000);

test("the Worker bundle holds no lesson's text", async () => {
  const worker = await workerText();
  expect(lessonMarks().filter(({ mark }) => worker.includes(mark)).map(({ file }) => file)).toEqual([]);
});
