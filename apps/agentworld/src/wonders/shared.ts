// What the twelve wonders' world.js files share (wonders.ts says where each stands): the page they sit in, the showcase
// worlds' few lines (showcase.ts), and two more: a loop of points for move()'s paths, and many copies inside a group.
import { HANDY, page } from "../showcase.ts";

export const MORE = `${HANDY}
// A loop of n points round (cx, cz), r across (squash: how round), at height y: a path for move().
const loop = (r, y, n = 24, cx = 0, cz = 0, squash = 1) => Array.from({ length: n }, (_, i) => [cx + Math.cos((i / n) * Math.PI * 2) * r, y, cz + Math.sin((i / n) * Math.PI * 2) * r * squash]);
// Many copies, moved into a group (many() puts them in the scene).
const manyIn = (to, shape, color, spots, glow = 0, opacity = 1) => { const m = many(shape, color, spots, glow, opacity); to.add(m); return m; };
`;

/** A wonder's files: the page and its world.js. */
export const wonder = (title: string, back: string, world: string): Readonly<Record<string, string>> =>
  ({ "index.html": page(title, back), "world.js": world });
