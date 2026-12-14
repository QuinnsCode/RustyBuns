import { expect, test } from "bun:test";
import { unlockOnce } from "../src/wheel.ts";

// The first plan of a session failed with "1Password app authorization prompt dismissed" on every secret: varlock
// asked for all of them at once. unlockOnce asks once, up front, and gives a dismissed prompt one more try.
test("unlockOnce: a dismissed first prompt is asked again; locked twice stops with what to do", async () => {
  const said: string[] = [];
  let calls = 0;
  await unlockOnce(async () => (++calls === 1 ? 1 : 0), (l) => said.push(l));
  expect(calls).toBe(2);
  expect(said.at(-1)).toContain("once more");

  calls = 0;
  await expect(unlockOnce(async () => { calls++; return 1; }, () => {})).rejects.toThrow("Integrate with 1Password CLI");
  expect(calls).toBe(2);
});
