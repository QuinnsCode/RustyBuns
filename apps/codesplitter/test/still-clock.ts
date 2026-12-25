import { setSystemTime } from "bun:test";

/**
 * A test body run with the clock held at the moment it starts. The rate limits count in clock windows
 * (src/limits.ts), so a test that counts up to one would otherwise start again when the hour, or midnight UTC, turns.
 */
export const stillClock = <T>(body: () => Promise<T>) => async () => {
  setSystemTime(new Date(Date.now()));
  try { return await body(); } finally { setSystemTime(); }
};
