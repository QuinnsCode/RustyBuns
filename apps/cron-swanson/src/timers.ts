// Exact timers: "give me 20 minutes", to the second. A job runs on a minute of a wall clock (bacron.ts, ticker.ts);
// a timer keeps the moment it ends, so one started at 10:00:50 rings at 10:25:50. It lives in the store, so a
// restart keeps the right time left, and one that ended while the machine slept rings once, saying how late.
import { Bad } from "@rustybuns/util/guard";
import { push } from "@rustybuns/util/ntfy";
import { MAX_TIMER_S, type Timer } from "./api.ts";
import type { Store } from "./store.ts";

/** The longest the clock sleeps while a timer runs: setTimeout stands still while a Mac sleeps, so it looks again this often. */
const LOOK_MS = 1000;
/** Past this, a ring says it's late. */
const LATE_MS = 2000;

export type Verb = "pause" | "resume";

/** How long `t` has left at `now`: 0 once it's over. */
export const left = (t: Timer, now: number): number => (t.rangAt !== null ? 0 : t.endsAt === null ? t.leftMs : Math.max(0, t.endsAt - now));

/** `t` paused or going again at `now`, or why not. Doing what's already so changes nothing. */
export function turn(t: Timer, verb: Verb, now: number): Timer | string {
  if (t.rangAt !== null || (t.endsAt !== null && t.endsAt <= now)) return "that timer is over";
  if (verb === "pause") return t.endsAt === null ? t : { ...t, leftMs: t.endsAt - now, endsAt: null };
  return t.endsAt === null ? { ...t, endsAt: now + t.leftMs, leftMs: 0 } : t;
}

const UNIT_S: Record<string, number> = { h: 3600, m: 60, s: 1 };

/** Seconds in "25m", "90s", "1h30m" or a bare "25" (minutes). */
export function seconds(text: string): number {
  const parts = /^(?:\d+[hms])+$/i.test(text) ? text.match(/\d+[hms]/gi)! : /^\d+$/.test(text) ? [`${text}m`] : [];
  const n = parts.reduce((sum, p) => sum + Number(p.slice(0, -1)) * UNIT_S[p.slice(-1).toLowerCase()]!, 0);
  if (n < 1 || n > MAX_TIMER_S) throw new Bad(`"${text}" isn't a length: 25m, 90s or 1h30m, up to a day`);
  return n;
}

/** "24:05" or "1:02:03", rounded up, so a fresh 25 minutes reads 25:00. */
export function countdown(ms: number): string {
  const s = Math.ceil(ms / 1000), pad = (n: number) => String(n).padStart(2, "0");
  const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60);
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${m}:${pad(s % 60)}`;
}

/** What a ring says: "Time's up", and by how much it missed when the machine was asleep or off. */
export function ringWords(t: Timer): string {
  const late = (t.rangAt ?? 0) - (t.endsAt ?? 0);
  return late > LATE_MS ? `Time's up, ${countdown(late)} late` : "Time's up";
}

/** Tells the person: "" when it went, else what went wrong. */
export type Ring = (t: Timer) => Promise<string>;

/** A ring pushed to the phone through the ntfy `topic`. */
export const ringPhone = (topic: string): Ring => (t) => push(topic, t.name, ringWords(t), { tags: "alarm_clock", agent: "cron-swanson" });

/** Rings every timer that's over, each marked before it's told, so a slow push can't ring it twice. */
export async function ringDue(store: Store, now: number, ring: Ring, log: (e: unknown) => void = console.error): Promise<Timer[]> {
  const rung = store.timersDue(now).map((t) => ({ ...t, rangAt: now }));
  for (const t of rung) store.putTimer(t);
  for (const error of await Promise.all(rung.map(ring))) if (error) log(error);
  return rung;
}

/** The timers' own clock. `poke` it after a timer changes; with none running it sleeps. `changed` after a ring. */
export function startTimers(store: Store, ring: Ring, log: (e: unknown) => void = console.error, changed?: () => void): { poke(): void; stop(): void } {
  let wake: ReturnType<typeof setTimeout> | undefined;
  const poke = () => {
    clearTimeout(wake);
    ringDue(store, Date.now(), ring, log).catch(log);
    const end = store.nextTimerEnd();
    if (end !== null) wake = setTimeout(look, Math.min(LOOK_MS, Math.max(0, end - Date.now())));
  };
  const look = () => {
    const over = store.timersDue(Date.now()).length > 0;
    poke();
    if (over) changed?.();
  };
  look();
  return { poke, stop: () => clearTimeout(wake) };
}
