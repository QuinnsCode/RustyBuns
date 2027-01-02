// Is this Mac draining its battery, and is it time to stop? The owner's rule (2026-12-31, #8657): at 5% on battery Agent
// Office and every long job here stop, and none starts. A cable being in says nothing: that night a charger connected
// for two seconds, and the Mac ran flat; and a weak charger can be in while the charge still falls. So only what
// `pmset -g batt` says about the flow of power counts.
//   await stopWhenFlat("the builder");   // a long job's first line
//   bun scripts/battery.ts               exits 125 and says why while this Mac drains (the builder's nightly sweep asks)
import { execFile } from "node:child_process";

/** At this percent or less and not charging, everything stops. */
export const STOP_PCT = 5;
/** What a job exits with when it didn't run, or was stopped, for a reason that isn't the job's own. */
export const NOT_RUN = 125;
const LOOK_MS = 30_000;

// `pmset -g batt`: on power (AC, charging or charged), or the battery's percent while it drains. No pmset (a Linux
// builder) or no battery reads as on power.
// `weak`: a charger is in, but the battery isn't charging, charged or finishing its charge ("AC attached; not charging").
export type Battery = { onPower: boolean; pct: number; weak?: boolean };
export function battery(pmset: string): Battery {
  const pct = Number(pmset.match(/(\d+)%/)?.[1] ?? 100);
  const draining = /Battery Power/.test(pmset) || /;\s*discharging/.test(pmset);
  const filling = !/\d%/.test(pmset) || /;\s*(charging|charged|finishing charge)/.test(pmset);
  return { onPower: !draining, pct, weak: !draining && !filling };
}

export const readBattery = () => new Promise<Battery>((done) =>
  execFile("pmset", ["-g", "batt"], { timeout: 5000 }, (_err, out) => done(battery(String(out ?? "")))));

/** On battery, or a cable is in and the battery still isn't charging. */
export const draining = (b: Battery) => !b.onPower || !!b.weak;
/** How it drains, in pmset's own words when a cable is in. */
export const drainWhy = (b: Battery) => b.onPower ? `at ${b.pct}%, AC attached; not charging` : `on battery at ${b.pct}%`;
export const flat = (b: Battery) => draining(b) && b.pct <= STOP_PCT;

/** Everything `pid` started, and what that started. */
async function below(pid: number): Promise<number[]> {
  const rows = (await Bun.$`ps -Ao pid=,ppid=`.quiet().nothrow().text()).split("\n").map((l) => l.trim().split(/\s+/).map(Number));
  const tree = new Set([pid]);
  for (let size = 0; size !== tree.size;) {
    size = tree.size;
    for (const [p, parent] of rows) if (p && parent && tree.has(parent)) tree.add(p);
  }
  return [...tree].filter((p) => p !== pid);
}

/** Ends this process as a SIGTERM does, so its own clean-up runs, then whatever it started that is still there. */
async function endSelf() {
  if (process.listenerCount("SIGTERM")) {
    process.kill(process.pid, "SIGTERM");
    await Bun.sleep(5000);
  }
  for (const pid of await below(process.pid)) try { process.kill(pid, "SIGTERM"); } catch { /* already gone */ }
  process.exit(NOT_RUN);
}

let watching = false;
/** Refuses to start `job` on a flat battery, and stops this process when the battery gets there. Once per process. */
export async function stopWhenFlat(job: string, everyMs = LOOK_MS) {
  if (watching) return;
  watching = true;
  const now = await readBattery();
  if (flat(now)) {
    console.error(`${job}: not started, the battery is at ${now.pct}% and not charging. Plug in first.`);
    process.exit(NOT_RUN);
  }
  const timer = setInterval(async () => {
    const b = await readBattery();
    if (!flat(b) || !watching) return;
    watching = false;
    clearInterval(timer);
    console.error(`${job}: stopping, the battery is at ${b.pct}% and not charging.`);
    await endSelf();
  }, everyMs);
  timer.unref();
}

if (import.meta.main) {
  const b = await readBattery();
  if (draining(b)) { console.log(`this Mac is ${drainWhy(b)}`); process.exit(NOT_RUN); }
}
