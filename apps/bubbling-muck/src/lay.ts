// You stand in the middle of a sphere and the cards are its inner wall. Every quest is a band of lanes that run all the
// way round you, level, its forks in the road in front of you first. Here x and y are lengths along the wall, from the
// spot straight ahead; `place` turns them into what you see when you look some way.
import { WIDE } from "./sim.ts";

/** Most pressing first. `cold`: waits behind another question, `after`, and follows right after it. */
export interface Want { key: string; fork: boolean; cold: boolean; press: number; row: string; after?: string }
/** `tall`: how much wall to fill, up and down, before lanes run further round. `line`: a card's height. */
export interface Room { radius: number; tall: number; line: number }
export interface Cell { lane: string; at: number; y: number; r: number }
/** `full`: its cards go all the way round, so it can run on for ever. A lane with few only sways in front of you. */
export interface Lane { name: string; y: number; full: boolean }
export interface Sphere { cells: Map<string, Cell>; lanes: Lane[]; titles: { name: string; y: number }[]; round: number; tall: number }

const TITLE = 26;
/** How far up and down the wall goes, as an angle: nearer the poles the lanes would bunch up. */
const HIGH = 1.1;

/** A quest's cards in order: forks, then the small ones, each with what waits behind it. */
function inOrder(mine: readonly Want[]): Want[] {
  const live = mine.filter((w) => !w.cold), first = [...live.filter((w) => w.fork), ...live.filter((w) => !w.fork)];
  return first.flatMap((w) => [w, ...mine.filter((g) => g.cold && g.after === w.key)]);
}

export function sphere(all: readonly Want[], names: readonly string[], o: Room): Sphere {
  const round = 2 * Math.PI * o.radius, { line } = o, wide = line * WIDE, rows = names.flatMap((name) => { const mine = inOrder(all.filter((w) => w.row === name)); return mine.length ? [{ name, mine }] : []; });
  const titles = rows.filter((r) => r.name).length * TITLE, room = Math.max(1, Math.floor((o.tall - titles) / line)), sum = rows.reduce((n, r) => n + r.mine.length, 0);
  // Each quest gets its share of the lanes, and more when it would go all the way round and meet itself.
  const lanes = rows.flatMap(({ name, mine }) => {
    const n = Math.max(1, Math.round((mine.length / sum) * room), Math.ceil((mine.length * wide) / (round * .95))), each = Math.ceil(mine.length / n);
    return Array.from({ length: Math.ceil(mine.length / each) }, (_, i) => ({ name: `${name}/${i}`, title: i ? "" : name, cells: mine.slice(i * each, (i + 1) * each) }));
  });
  const tall = lanes.length * line + titles, out: Sphere = { cells: new Map(), lanes: [], titles: [], round, tall };
  let y = -tall / 2;
  for (const l of lanes) {
    if (l.title) { out.titles.push({ name: l.title, y: y + TITLE / 2 }); y += TITLE; }
    if (Math.abs(y + line / 2) <= HIGH * o.radius) {
      // Side by side with no room between, every other lane half a card over, like bricks. Only a lane that nearly goes
      // all the way round is stretched to meet itself.
      const even = round / l.cells.length, full = even < wide * 1.08, step = full ? even : wide, over = out.lanes.length % 2 ? wide / 2 : 0;
      // From the middle outwards: what presses most is straight ahead.
      l.cells.forEach((w, i) => out.cells.set(w.key, { lane: l.name, at: (i % 2 ? 1 : -1) * Math.ceil(i / 2) * step - over, y: y + line / 2, r: line / 2 }));
      out.lanes.push({ name: l.name, y: y + line / 2, full });
    }
    y += line;
  }
  return out;
}

/** Where a card is once its lane has run on by `drift`: from half a turn left of straight ahead to half a turn right. */
export const along = (at: number, drift: number, round: number) => ((((at + drift + round / 2) % round) + round) % round) - round / 2;

export interface Look { yaw: number; pitch: number }
/** The CSS for a card at `x`, `y` on the wall, and how straight ahead it is: 1 is dead ahead, 0 beside you, below 0 behind.
 * `deep`: 1 is on the wall, more is further back. */
export function place(x: number, y: number, look: Look, radius: number, deep = 1): { css: string; ahead: number } {
  const turn = x / radius - look.yaw, up = y / radius;
  return {
    css: `translateZ(${radius}px) rotateX(${-look.pitch}rad) rotateY(${-turn}rad) rotateX(${up}rad) translateZ(${-radius * deep}px)`,
    ahead: Math.cos(up) * Math.cos(look.pitch) * Math.cos(turn) + Math.sin(up) * Math.sin(look.pitch),
  };
}
