// The whole Mac's CPU use for the office page's CPU chip (cpu/index.ts, #6940), served at /__rb/cpu (triage/server.ts).
//
// About once a second it reads the kernel's tick counters for every core (os.cpus(), a syscall, no child process: no
// `top` or `ps` per sample, #6199) and turns the difference since the last read into a percent of the whole machine.
// It only samples while a page is asking: a minute after the last ask it stops, and the next ask starts it again.
// It only shows the number. It never pauses, holds or sends home anyone (resource holds are off since 12-01, #6825).
// AGENT_OFFICE_CPU_STUB=<percent> answers that number instead, already sustained, for a check of the page.
import os from "node:os";
import type { CpuReply } from "./replies.ts";

export interface Ticks { idle: number; total: number }

/** Every core's idle and total ticks, added up. */
export function ticks(cpus: Pick<os.CpuInfo, "times">[] = os.cpus()): Ticks {
  let idle = 0, total = 0;
  for (const { times: t } of cpus) { idle += t.idle; total += t.user + t.nice + t.sys + t.idle + t.irq; }
  return { idle, total };
}

/** The busy share between two reads, in percent with one decimal. */
export function percent(a: Ticks, b: Ticks): number {
  const total = b.total - a.total;
  if (total <= 0) return 0;
  return Math.round(Math.min(Math.max(1 - (b.idle - a.idle) / total, 0), 1) * 1000) / 10;
}

/** High is this percent or more for this long in a row. */
export const HIGH = { at: 90, forMs: 5_000 };

export interface CpuWatchOptions {
  read?: () => Ticks;
  now?: () => number;
  everyMs?: number;
  /** Stop sampling this long after the last ask. */
  idleMs?: number;
  stub?: string | undefined;
}

/** Ask it for the latest reading; asking (re)starts the sampler, which stops itself once nobody asks. */
export function cpuWatch({ read = () => ticks(), now = Date.now, everyMs = 1_000, idleMs = 60_000, stub = process.env.AGENT_OFFICE_CPU_STUB }: CpuWatchOptions = {}) {
  const fixed = stub?.trim() ? Number(stub) : NaN;
  if (Number.isFinite(fixed)) {
    const cpu = Math.min(Math.max(Math.round(fixed * 10) / 10, 0), 100);
    return (): CpuReply | null => ({ cpu, high: cpu >= HIGH.at, at: now() });
  }
  let last: Ticks | null = null, reading: CpuReply | null = null, hotSince: number | null = null;
  let asked = 0, timer: ReturnType<typeof setInterval> | null = null;
  const sample = () => {
    const at = now();
    if (at - asked > idleMs) { if (timer) clearInterval(timer); timer = null; last = null; reading = null; hotSince = null; return; }
    const t = read();
    if (last) {
      const cpu = percent(last, t);
      hotSince = cpu >= HIGH.at ? (hotSince ?? at) : null;
      reading = { cpu, high: hotSince !== null && at - hotSince >= HIGH.forMs, at };
    }
    last = t;
  };
  return (): CpuReply | null => {
    asked = now();
    if (!timer) { sample(); timer = setInterval(sample, everyMs); timer.unref?.(); }
    return reading;
  };
}
