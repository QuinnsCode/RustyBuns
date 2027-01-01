// You stand in the middle of a sphere, and the decisions are all around you: every quest is a column, its forks in the
// road on top, or a band of lanes that run right round, its forks in front of you first. Here x and y are lengths along that sphere, from the spot straight
// ahead. `place` turns them into what you see, and there the space is a dream's: roomy where you look, folding away
// smaller and smaller towards an edge that nothing ever reaches. So far more of it is in sight at once, and no word bends.
import { WIDE } from "./sim.ts";

/** Most pressing first. `cold`: waits behind another question, `after`, and follows right after it.
 * `half`: half the width its words need. */
export interface Want { key: string; half: number; fork: boolean; cold: boolean; press: number; row: string; after?: string }
/** `tall`: how much wall to fill, up and down, before lanes run further round. `line`: a card's height. */
export interface Room { radius: number; tall: number; line: number; columns?: boolean }
/** `r` is its size to the physics, whose cards are `WIDE` times as wide as high. */
export interface Cell { lane: string; at: number; y: number; r: number }
/** `full`: its cards go all the way round, so it can run on for ever. A lane with few only sways in front of you. */
export interface Lane { name: string; y: number; full: boolean }
export interface Sphere { cells: Map<string, Cell>; lanes: Lane[]; titles: { name: string; x?: number; y: number }[]; round: number; tall: number; columns?: true }

const TITLE = 54;
/** How far up and down the wall goes, as an angle: nearer the poles the lanes would bunch up. */
const HIGH = 1.1;

/** A quest's cards in order: forks, then the small ones, each with what waits behind it. */
function inOrder(mine: readonly Want[]): Want[] {
  const live = mine.filter((w) => !w.cold), first = [...live.filter((w) => w.fork), ...live.filter((w) => !w.fork)];
  return first.flatMap((w) => [w, ...mine.filter((g) => g.cold && g.after === w.key)]);
}

/** A column for each quest, the first dead ahead and the rest to its right and left in turn. Null when they would meet round the back. */
function columns(rows: readonly { name: string; mine: Want[] }[], o: Room): Sphere | null {
  const round = 2 * Math.PI * o.radius, most = Math.max(1, Math.floor((2 * HIGH * o.radius - TITLE) / o.line)), wide = (ws: readonly Want[]) => ws.reduce((n, w) => n + w.half * 2, 0);
  for (const least of [2, 1]) {
    const cols = rows.map(({ name, mine }) => {
      const across = Math.max(least, Math.ceil(mine.length / most)), lines = Array.from({ length: Math.ceil(mine.length / across) }, (_, i) => mine.slice(i * across, (i + 1) * across));
      return { name, lines, half: Math.max(...lines.map(wide)) / 2 + 12 };
    });
    if (cols.reduce((n, c) => n + c.half * 2, 0) > round * .95) continue;
    const tall = TITLE + Math.max(0, ...cols.map((c) => c.lines.length)) * o.line, top = -tall / 2, out: Sphere = { cells: new Map(), lanes: [], titles: [], round, tall, columns: true };
    let right = 0, left = 0;
    for (const [n, c] of cols.entries()) {
      const mid = !n ? 0 : n % 2 ? right + c.half : left - c.half;
      if (n % 2 || !n) right = mid + c.half;
      if (!(n % 2)) left = mid - c.half;
      out.titles.push({ name: c.name, x: mid, y: top + 10 });
      out.lanes.push({ name: c.name, y: 0, full: false });
      for (const [j, line] of c.lines.entries()) {
        // A little to one side and a little high or low, so no column is a ladder.
        // And as wide as the column, so nothing is left empty between two of them.
        const fill = Math.min(1.7, (c.half * 2 - 24) / wide(line));
        let x = mid - (wide(line) * fill) / 2 + Math.sin(j * 2.4 + n) * 10;
        for (const [i, w] of line.entries()) { const half = w.half * fill; out.cells.set(w.key, { lane: c.name, at: x + half, y: top + TITLE + (j + .5) * o.line + Math.sin(i * 2.4 + j) * o.line * .07, r: half / WIDE }); x += half * 2; }
      }
    }
    return out;
  }
  return null;
}

export function sphere(all: readonly Want[], names: readonly string[], o: Room): Sphere {
  const round = 2 * Math.PI * o.radius, { line } = o, widths = (ws: readonly Want[]) => ws.reduce((n, w) => n + w.half * 2, 0), rows = names.flatMap((name) => { const mine = inOrder(all.filter((w) => w.row === name)); return mine.length ? [{ name, mine }] : []; });
  const standing = o.columns ? columns(rows, o) : null;
  if (standing) return standing;
  const titles = rows.filter((r) => r.name).length * TITLE, room = Math.max(1, Math.floor((o.tall - titles) / line)), sum = rows.reduce((n, r) => n + r.mine.length, 0);
  // Each quest gets its share of the lanes, and more when it would go all the way round and meet itself.
  const lanes = rows.flatMap(({ name, mine }) => {
    const n = Math.max(1, Math.round((mine.length / sum) * room), Math.ceil(widths(mine) / (round * .8))), each = Math.ceil(mine.length / n);
    return Array.from({ length: Math.ceil(mine.length / each) }, (_, i) => ({ name: `${name}/${i}`, title: i ? "" : name, cells: mine.slice(i * each, (i + 1) * each) }));
  });
  const tall = lanes.length * line + titles, out: Sphere = { cells: new Map(), lanes: [], titles: [], round, tall };
  let y = -tall / 2;
  for (const l of lanes) {
    if (l.title) { out.titles.push({ name: l.title, y: y + 10 }); y += TITLE; }
    if (Math.abs(y + line / 2) <= HIGH * o.radius) {
      // Side by side with no room between. Only a lane that nearly goes all the way round is stretched to meet itself.
      const spare = round - widths(l.cells), full = spare < round * .1, gap = full ? Math.max(0, spare) / l.cells.length : 0;
      // From the middle outwards: what presses most is straight ahead.
      let right = 0, left = 0;
      l.cells.forEach((w, i) => {
        const at = !i ? 0 : i % 2 ? right + w.half : left - w.half;
        if (i % 2 || !i) right = at + w.half + gap;
        if (!(i % 2)) left = at - w.half - gap;
        // A little high or low, so no row is a straight shelf.
        out.cells.set(w.key, { lane: l.name, at, y: y + line / 2 + Math.sin(i * 2.4 + y) * line * .15, r: w.half / WIDE });
      });
      out.lanes.push({ name: l.name, y: y + line / 2, full });
    }
    y += line;
  }
  return out;
}

/** Where a card is once its lane has run on by `drift`: from half a turn left of straight ahead to half a turn right. */
export const along = (at: number, drift: number, round: number) => ((((at + drift + round / 2) % round) + round) % round) - round / 2;

export interface Look { yaw: number; pitch: number }
/** `w` and `h`: how far the edge is from the middle of the screen, across and down. */
export interface Eye { w: number; h: number; radius: number }
/** Where you see a card, from the middle of the screen, and how big: 1 is full size, near 0 is at the far edge. */
export function place(x: number, y: number, look: Look, eye: Eye, swirl = 0): { x: number; y: number; size: number } {
  const dx = along(x - look.yaw * eye.radius, 0, 2 * Math.PI * eye.radius), dy = y - look.pitch * eye.radius;
  const far = Math.hypot(dx / eye.w, dy / eye.h), near = far < 1e-6 ? 1 : Math.tanh(far) / far, turn = swirl * Math.tanh(far) ** 2, c = Math.cos(turn), s = Math.sin(turn);
  // Turned a little more the further out it is, so no row runs straight.
  const sx = (dx * near) / eye.w, sy = (dy * near) / eye.h;
  return { x: (sx * c - sy * s) * eye.w, y: (sx * s + sy * c) * eye.h, size: Math.cosh(far) ** -1.7 };
}
