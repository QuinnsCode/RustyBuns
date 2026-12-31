// The under-roads (#7701, docs/UNDERGROUND.md): at the bottom of each of the first eight regions' caves the Deepcut Company
// keeps cryptids in a pen, and its crew stands in front of it. You fight the crew's team the way you fight a faction's
// (one creature after another, none of them yours to bind); win, and the pen is open for good and one of the Underkin
// waits by the cache with something to say. The words and teams are content/under-roads.json.
// Pure: no three.js, no DOM. world/caves.ts says where they all stand, main.ts gives the crew's leader the floor.
import { arr, Bad, int, obj, str, type Of } from "@rustybuns/util/guard";
import type { Foe } from "./factions/engine.ts";
import { SECTIONS, sections, type Journey } from "./journey.ts";
import { REGIONS, sacredIds } from "./regions.ts";
import { creature, ROSTER } from "./roster.ts";
import raw from "../content/under-roads.json";

const Line = str(200, { min: 1 });
const Crew = obj({
  n: int(1, 64), /** Who speaks for them, and whose crew they are. */ leader: str(40, { min: 1 }), crew: str(40, { min: 1 }),
  /** The cryptids behind the wire. */ pen: arr(str(32), 2, { min: 1 }), team: arr(str(32), 4, { min: 1 }),
  hail: Line, won: Line, lost: Line,
  /** Who waits by the cache once the pen is open, and what they say. */ kin: str(40, { min: 1 }), thanks: Line,
});
export type Crew = Of<typeof Crew>;

/** Reads the crews, and refuses a creature nobody knows, a being held sacred, one that would fly out of its pen, or two crews in one cave. */
export function readCrews(v: unknown): Crew[] {
  const { crews } = obj({ crews: arr(Crew, 16, { min: 1 }) })(v);
  if (new Set(crews.map((c) => c.n)).size !== crews.length) throw new Bad("one crew a cave", ["crews"]);
  for (const c of crews) for (const id of [...c.pen, ...c.team]) {
    if (sacredIds.has(id)) throw new Bad(`${id} is held sacred: never penned, never a fighter`, ["crews", c.n]);
    if (!ROSTER.some((r) => r.id === id)) throw new Bad(`${id} is no creature`, ["crews", c.n]);
  }
  for (const c of crews) for (const id of c.pen) { if (creature(id).archetype === "flyer") throw new Bad(`${id} would fly out of the pen`, ["crews", c.n]); }
  return crews;
}
const CREWS = new Map(readCrews(raw).map((c) => [c.n, c]));
/** The crew at the bottom of region n's cave, if one holds it. */
export const crewOf = (n: number) => CREWS.get(n);
export const HELD: readonly number[] = [...CREWS.keys()];

type Pens = Pick<Journey, "pens">;
/** Whether you have opened the pen in region n's cave. */
export const freed = (j: Pens | null, n: number) => !!j?.pens?.[n];
/** The crew's team: at the region's last section's level, the last of them a level over. The company gives its cryptids numbers. */
export function penTeam(c: Crew): Foe[] {
  const level = sections(REGIONS[c.n - 1]!)[SECTIONS - 1]!.level;
  return c.team.map((id, i) => ({ id, level: level + (i === c.team.length - 1 ? 1 : 0), title: `Unit ${c.n * 10 + i + 1}` }));
}
/** The fight with region n's crew is over: a win is kept, a loss can be tried again. What their leader says. */
export function penFought(j: Pens, c: Crew, won: boolean): string {
  if (won) (j.pens ??= {})[c.n] = 1;
  return won ? c.won : c.lost;
}
