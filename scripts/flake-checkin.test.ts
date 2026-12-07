import { expect, test } from "bun:test";
import { BASELINE, MARK, comment, lastCheckin, opusWaits } from "./flake-checkin.ts";

test("the comment puts each per-day number beside the baseline's, fewer failures better and more working minutes better", () => {
  const body = comment({ ...BASELINE, failed: 21.5, workMin: BASELINE.workMin * 2, sleeps: 193 }, 3, "2026-12-08");
  expect(body.startsWith(MARK)).toBe(true);
  expect(body).toContain("| Failed CI jobs (stopped lanes left out) / day | 21.5 | 43.3 | better −50% |");
  expect(body).toContain("| Job-min working / day | 10,500 | 5,250 | better +100% |");
  expect(body).toContain("| Test files with plain sleeps | 193 | 193 | flat |");
});

test("only Opus's PR-check and builder waits count, per day, and a wrong-shaped report reads as none", () => {
  const report = { tools: {
    "opus-5-5": [{ kind: "bash: PR checks wait", calls: 30, hours: 3 }, { kind: "bash: builder (Bob)", calls: 2, hours: 6 }, { kind: "Read", calls: 900, hours: 1 }],
    "sonnet-5-5": [{ kind: "bash: PR checks wait", calls: 99, hours: 99 }],
  } };
  expect(opusWaits(report, 3)).toEqual({ pollH: 1, pollCalls: 10, builderH: 2 });
  expect(opusWaits({ tools: "nope" }, 3)).toEqual({ pollH: 0, pollCalls: 0, builderH: 0 });
});

test("the last check-in is the newest comment carrying the mark; other comments and a wrong shape don't count", () => {
  const comments = [
    { body: `${MARK}\n## Check-in`, createdAt: "2026-12-05T10:00:00Z" },
    { body: "a person's note", createdAt: "2026-12-07T10:00:00Z" },
    { body: `${MARK}\n## Check-in`, createdAt: "2026-12-06T10:00:00Z" },
  ];
  expect(lastCheckin({ comments })).toBe(Date.parse("2026-12-06T10:00:00Z"));
  expect(lastCheckin({ comments: [{ body: 5 }] })).toBe(0);
  expect(lastCheckin("garbage")).toBe(0);
});
