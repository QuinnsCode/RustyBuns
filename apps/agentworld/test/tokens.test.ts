// What one job costs an AI through each door, in estimated tokens (session.ts, counted by scripts/mcp-session.ts):
// what it reads (the tool list, skill or prompt once, and every reply), what it writes (each call's arguments) and how
// many calls it makes. No network, no key. The default door must be the cheapest or tied with it (within 15%, in no more
// calls than any other door that close), and stay within tokens.json's budget. The budget only goes down, except for a
// tool the owner chose to add (2026-12-01: page_read_file, so a new session can read a world it didn't write; 2026-12-02: the
// one line that says a change is a world_edit, not a rebuild; 2026-12-03: the shaped grounds, peak, lake, river, waves,
// currents, fish and swimmers in KIT_CALLS, #6914 and #6913, about 40 tokens each allowed; 2026-12-16: twenty placed parts and
// scatters, towers to Ferris wheels, the owner's ask for more built-in assets, about 58 tokens; 2026-12-23: move, ride, bounce, chime and the six
// game calls, #8134 and #8322, 68 tokens; 2026-12-24: talk, carry, hearts, level and tune, #8425, 61 tokens).
import { expect, test } from "bun:test";
import { int, obj, str } from "@rustybuns/util/guard";
import { measure, table, TALLER } from "./session.ts";

const { door, budget } = obj({ door: str(20), budget: int(1, 1_000_000) })(await Bun.file(new URL("./tokens.json", import.meta.url)).json());

test("each door builds the village, and the default door is as cheap as any and within its budget", async () => {
  const rows = await measure();
  console.log(table(rows));
  // A refused call would make a cheap session that built nothing.
  expect(rows.flatMap((r) => r.refused)).toEqual([]);
  expect(rows.map((r) => r.world)).toEqual(rows.map(() => TALLER));
  const least = Math.min(...rows.map((r) => r.total));
  const tied = rows.filter((r) => r.total <= least * 1.15);
  const chosen = tied.find((r) => r.door === door)!;
  expect(tied.map((r) => r.door)).toContain(door);
  expect(chosen.trips).toBe(Math.min(...tied.map((r) => r.trips)));
  expect(chosen.total).toBeLessThanOrEqual(budget);
});
