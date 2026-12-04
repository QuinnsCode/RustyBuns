import { expect, test } from "bun:test";
import { git } from "../src/mirror.ts";

// #7155: a git that has exited, with its output pipe still held open by another process, failed a test at 30 s
// and hung the lane after it: a push's landing waited on it for good, and every branch read waited behind that.
test("a git that exits with its output still held open fails within moments, saying so", async () => {
  // The alias's shell leaves a sleep behind holding git's stdout, the way CI's stray process did.
  const at = Date.now();
  const r = await git(["-c", "alias.hold=!sleep 20 &", "hold"]);
  expect(Date.now() - at).toBeLessThan(4_000);
  expect(r.code).not.toBe(0);
  expect(r.err).toBe("git hold exited 0, but its output never closed");
  // An ordinary run still reads all its output.
  expect((await git(["--version"])).out).toStartWith("git version");
});
