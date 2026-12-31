import { afterAll, expect, test } from "bun:test";
import { chmodSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// A real long job beside a made-up `pmset`, whose answer each step rewrites.
const dir = mkdtempSync(join(tmpdir(), "battery-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));
const reads = (source: string, pct: number, doing: string) =>
  writeFileSync(join(dir, "says"), `Now drawing from '${source}'\n -InternalBattery-0 (id=1)\t${pct}%; ${doing}; 0:10 remaining present: true\n`);
writeFileSync(join(dir, "pmset"), `#!/bin/sh\ncat "${dir}/says"\n`);
chmodSync(join(dir, "pmset"), 0o755);
const job = () => Bun.spawn(["bun", "-e", `
  const { stopWhenFlat } = await import(${JSON.stringify(join(import.meta.dir, "battery.ts"))});
  await stopWhenFlat("the job", 50);
  console.log(Bun.spawn(["sleep", "120"]).pid);
  await Bun.sleep(120_000);`], { env: { PATH: `${dir}:${process.env.PATH}` }, stdout: "pipe", stderr: "pipe" });
const alive = (pid: number) => { try { process.kill(pid, 0); return true; } catch { return false; } };

test("a long job runs at 6%, and at 5% while charging; at 5% on battery it stops with what it started, and won't start again", async () => {
  reads("Battery Power", 6, "discharging");
  const running = job();
  const first = await running.stdout.getReader().read();
  const child = Number(new TextDecoder().decode(first.value));
  expect(child).toBeGreaterThan(1);
  await Bun.sleep(400);
  reads("AC Power", 5, "charging");
  await Bun.sleep(400);
  expect([running.exitCode, alive(child)]).toEqual([null, true]);

  reads("Battery Power", 5, "discharging");
  expect(await running.exited).toBe(125);
  for (let i = 0; i < 50 && alive(child); i++) await Bun.sleep(20);
  expect(alive(child)).toBe(false);
  expect(await new Response(running.stderr).text()).toBe("the job: stopping, the battery is at 5% and not charging.\n");

  const refused = job();
  expect(await refused.exited).toBe(125);
  expect(await new Response(refused.stdout).text()).toBe("");
  expect(await new Response(refused.stderr).text()).toContain("not started, the battery is at 5%");
}, 20_000);
