import type { Alarms, Storage } from "../src/util.ts";

/**
 * A Durable Object's storage over a Map, for the doc-store and file-object tests: values are
 * cloned in and out like the real thing, `puts` counts writes, and the alarm does nothing.
 * A read hands back what was put under that key, so it is typed the way the caller asks.
 */
export function memory(seed?: [string, unknown][]) {
  const m = new Map<string, unknown>(seed);
  const s = {
    m, puts: [] as string[],
    async get<T>(k: string) { return structuredClone(m.get(k)) as T | undefined; },
    async put(k: string, v: unknown) { s.puts.push(k); m.set(k, structuredClone(v)); },
    async delete(k: string) { return m.delete(k); },
    async getAlarm() { return null; },
    async setAlarm() {},
    async deleteAlarm() {},
    async list<T>(o: { prefix?: string; start?: string; end?: string; limit?: number } = {}) {
      const rows = [...m].filter(([k]) => k.startsWith(o.prefix ?? "") && (o.start === undefined || k >= o.start) && (o.end === undefined || k < o.end)).sort(([a], [b]) => (a < b ? -1 : 1));
      return new Map(rows.slice(0, o.limit).map(([k, v]) => [k, structuredClone(v) as T]));
    },
  };
  return s satisfies Storage & Alarms;
}
