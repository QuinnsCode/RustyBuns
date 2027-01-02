import { afterAll, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// A real long job beside a made-up `pmset`, whose answer each step rewrites.
const dir = mkdtempSync(join(tmpdir(), "battery-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const reads = (source: string, pct: number, doing: string) =>
  writeFileSync(join(dir, "says"), `Now drawing from '${source}'\n -InternalBattery-0 (id=1)\t${pct}%; ${doing}; 0:10 remaining present: true\n`);
writeFileSync(join(dir, "pmset"), `#!/bin/sh\ncat "${dir}/says"\necho >> "${dir}/looks"\n`);
writeFileSync(join(dir, "looks"), "");
chmodSync(join(dir, "pmset"), 0o755);
const job = () => Bun.spawn(["bun", "-e", `
  const { stopWhenFlat } = await import(${JSON.stringify(join(import.meta.dir, "battery.ts"))});
  await stopWhenFlat("the job", 50);
  console.log(Bun.spawn(["sleep", "120"]).pid);
  setInterval(() => {}, 60_000);`], { env: { PATH: `${dir}:${process.env.PATH}` }, stdout: "pipe", stderr: "pipe" });
const until = async (ready: () => boolean) => {
  while (!ready()) await Bun.sleep(20); // sleep: another process gets there in its own time; the test's limit is the end of it
};
/** Two more whole looks at the battery, the second one begun after this was called. */
const looks = () => readFileSync(join(dir, "looks"), "utf8").length;
const twoLooks = () => { const seen = looks(); return until(() => looks() >= seen + 2); };
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test.each([["Battery Power", "discharging", 125], ["AC Power", "AC attached; not charging", 125], ["AC Power", "charging", 0]])("the nightly sweep's question, %s and %s: %i", async (source, doing, code) => {
  reads(source, 80, doing);
  expect(await Bun.spawn(["bun", join(import.meta.dir, "battery.ts")], { env: { PATH: `${dir}:${process.env.PATH}` }, stdout: "ignore" }).exited).toBe(code);
});

test("a long job runs at 6%, and at 5% while charging; at 5% with a charger that doesn't charge it stops with what it started, and on battery it won't start again", async () => {
  reads("Battery Power", 6, "discharging");
  const running = job();
  const first = await running.stdout.getReader().read();
  const child = Number(new TextDecoder().decode(first.value));
  expect(child).toBeGreaterThan(1);
  await twoLooks();
  reads("AC Power", 5, "charging");
  await twoLooks();
  expect([running.exitCode, alive(child)]).toEqual([null, true]);

  reads("AC Power", 5, "AC attached; not charging");
  expect(await running.exited).toBe(125);
  await until(() => !alive(child));
  expect(await new Response(running.stderr).text()).toBe("the job: stopping, the battery is at 5% and not charging.\n");

  reads("Battery Power", 5, "discharging");
  const refused = job();
  expect(await refused.exited).toBe(125);
  expect(await new Response(refused.stdout).text()).toBe("");
  expect(await new Response(refused.stderr).text()).toContain("not started, the battery is at 5%");
}, 20_000);
