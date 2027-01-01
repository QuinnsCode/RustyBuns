// Geese that decide: the rules of the sample, apart from its page. Metres and seconds, thirty steps a second.
import { hypot } from "../../src/dmath.ts";
import { scored, type Choice, type Option, type Rule } from "../../src/decide.ts";

export interface Spot { x: number; y: number }
export interface Goose extends Spot { hunger: number; nerve: number; doing: Choice | null }
export interface Lawn { t: number; you: Spot; geese: Goose[]; bread: Spot[] }
export const SIZE = { x: 20, y: 12 } as const, STEP = 1 / 30;
/** A goose thinks again this often, in steps: three times a second. */
const THINK = 10;

const RULES: Rule[] = [
  { for: ["eat"], why: "hungry", by: (me) => me("hunger") * 1.4 },
  { for: ["eat"], why: "the bread is close", by: (_, it) => it("near") * 0.5 },
  { for: ["eat"], why: "you are too close to it", by: (_, it) => it("watched") * -0.9 },
  { for: ["hiss"], why: "you are close", by: (me) => me("you near") * 0.9 },
  { for: ["hiss"], why: "brave", by: (me) => me("nerve") * 0.8 - 0.4 },
  { for: ["run"], why: "you are close", by: (me) => me("you near") * 1.3 },
  { for: ["run"], why: "too brave to run", by: (me) => me("nerve") * -0.7 },
  { for: ["rest"], why: "nothing to do", by: () => 0.45 },
  { for: ["eat", "hiss", "run", "rest"], why: "already at it", by: (_, it) => it("same") * 0.2 },
];
const mind = scored(RULES);
const cap = (v: number) => Math.min(1, Math.max(0, v)), gap = (a: Spot, b: Spot) => hypot(a.x - b.x, a.y - b.y);

export const lawn = (): Lawn => ({ t: 0, you: { x: 3, y: 6 }, geese: [{ x: 9, y: 3, hunger: 0.3, nerve: 0.9, doing: null }, { x: 13, y: 8, hunger: 0.6, nerve: 0.5, doing: null }, { x: 16, y: 5, hunger: 0.8, nerve: 0.1, doing: null }], bread: [{ x: 11, y: 9 }] });

function can(l: Lawn, g: Goose): Option[] {
  const same = (id: string) => (g.doing?.option.id === id ? 1 : 0);
  return [
    ...l.bread.map((b, i): Option => ({ id: `eat:${i}`, kind: "eat", facts: { near: 1 - cap(gap(g, b) / 12), watched: 1 - cap(gap(l.you, b) / 4), same: same(`eat:${i}`) } })),
    ...["hiss", "run", "rest"].map((kind): Option => ({ id: kind, kind, facts: { same: same(kind) } })),
  ];
}

/** One step. `walk`: which way you push, -1 to 1 each way. */
export function step(l: Lawn, walk: Spot): void {
  const go = (a: Spot, x: number, y: number, speed: number) => { const d = hypot(x, y); if (d > 0.05) { a.x = Math.min(SIZE.x, Math.max(0, a.x + (x / d) * speed * STEP)); a.y = Math.min(SIZE.y, Math.max(0, a.y + (y / d) * speed * STEP)); } };
  go(l.you, walk.x, walk.y, 3.5);
  l.geese.forEach((g, i) => {
    g.hunger = cap(g.hunger + STEP / 40);
    if ((l.t + i * 3) % THINK === 0) g.doing = mind({ hunger: g.hunger, nerve: g.nerve, "you near": 1 - cap(gap(g, l.you) / 5) }, can(l, g));
    const what = g.doing?.option;
    if (what?.kind === "hiss") go(g, l.you.x - g.x, l.you.y - g.y, 0.8);
    else if (what?.kind === "run") go(g, g.x - l.you.x, g.y - l.you.y, 3);
    else if (what?.kind === "eat") {
      const at = Number(what.id.slice(4)), b = l.bread[at];
      if (!b) g.doing = null;
      else if (gap(g, b) > 0.3) go(g, b.x - g.x, b.y - g.y, 1.8);
      else { g.hunger = 0; l.bread.splice(at, 1); for (const o of l.geese) if (o.doing?.option.kind === "eat") o.doing = null; }
    }
  });
  l.t++;
}
