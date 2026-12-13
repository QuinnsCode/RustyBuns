import { expect, test } from "bun:test";
import { whyNoWatch } from "../checks/why.ts";

const keys = (a: Parameters<typeof whyNoWatch>[0]) => whyNoWatch(a).alarms.map((x) => x.key);

test("a stalled stream with a working watch shows the watch's own reply, not 'restart the office'", () => {
  expect(whyNoWatch({ status: 200, body: { running: true, alarms: [], lastPass: 1 } })).toEqual({ running: true, alarms: [], lastPass: 1 });
});

test("each reason the watch can't be heard gets its own fix", () => {
  expect(keys({ status: 200, redirected: true })).toEqual(["signed-out"]);
  expect(keys({ status: 401 })).toEqual(["signed-out"]);
  expect(keys({ status: 404 })).toEqual(["no-watch"]);
  expect(keys(null)).toEqual(["no-office"]);
  expect(keys({ status: 200, body: { wrong: "shape" } })).toEqual(["bad-answer"]);
});
