// What a world is built from: the @world/kit parts its world.js calls, and how many of each, read from the source text
// alone (the made screen's "How your land is built"). Pure: no DOM, nothing run. A scatter call counts what it asks
// for (`trees(30)`, or the kit's default), and a call inside a loop counts once a time round when the loop says how
// many: `for (const h of HOUSES)` over a `const HOUSES = [...]` or `for (const x of [-40, 0, 40])`, `for (let i = 0; i < 4; i++)`, `streets().forEach`.
// A loop it can't size counts its calls once.

/** The parts worth showing (kit.ts), and what a scatter one makes when no count is given. */
export const PARTS = {
  building: 1, trees: 30, cactus: 20, rocks: 20, grass: 2000, flowers: 300, flyers: 6, lamp: 1, water: 1, path: 1,
  streets: 1, sign: 1, creature: 1, box: 1, voxels: 1, sprite: 1, model: 1, smoke: 1,
  tower: 1, barn: 1, tent: 1, windmill: 1, lighthouse: 1, fountain: 1, well: 1, campfire: 1, bench: 1, streetlight: 1,
  fence: 1, bridge: 1, car: 1, boat: 1, balloon: 1, ferris: 1, palms: 20, pines: 30, bushes: 40, mushrooms: 30,
} as const;
export type Part = keyof typeof PARTS;
const SCATTER: ReadonlySet<Part> = new Set(["trees", "cactus", "rocks", "grass", "flowers", "flyers", "palms", "pines", "bushes", "mushrooms"]);
const isPart = (name: string): name is Part => Object.hasOwn(PARTS, name);
/** streets() hands back its blocks, two by two. */
const STREET_BLOCKS = 4;

const noComments = (src: string) => src.replace(/\/\*[\s\S]*?\*\//g, " ").replace(/(^|[^:\\"'`])\/\/.*$/gm, "$1");

/** Where the bracket at `at` closes (strings skipped), or the end. */
function close(src: string, at: number): number {
  const open = src[at]!, shut = open === "(" ? ")" : open === "[" ? "]" : "}";
  let depth = 0;
  for (let i = at; i < src.length; i++) {
    const c = src[i]!;
    if (c === '"' || c === "'" || c === "`") { i = src.indexOf(c, i + 1); if (i < 0) return src.length; continue; }
    if (c === open) depth++;
    else if (c === shut && --depth === 0) return i;
  }
  return src.length;
}

/** How many items the array literal opening at `at` holds. */
function items(src: string, at: number): number {
  const inner = src.slice(at + 1, close(src, at)).trim().replace(/,\s*$/, "");
  if (!inner) return 0;
  let n = 1;
  for (let i = 0; i < inner.length; i++) {
    const c = inner[i]!;
    if (c === "(" || c === "[" || c === "{") i = close(inner, i);
    else if (c === '"' || c === "'" || c === "`") i = Math.max(i, inner.indexOf(c, i + 1));
    else if (c === ",") n++;
  }
  return n;
}

/** The length of `const NAME = [...]`, or null when it isn't one. */
const lengthOf = (src: string, name: string) => {
  const m = new RegExp(`\\b(?:const|let|var)\\s+${name}\\s*=\\s*\\[`).exec(src);
  return m ? items(src, m.index + m[0].length - 1) : null;
};

/** Each loop the source sizes: the stretch of text it repeats, and how many times. */
function loops(src: string): { from: number; to: number; times: number }[] {
  const out: { from: number; to: number; times: number }[] = [];
  for (const m of src.matchAll(/\bfor\s*\(/g)) {
    const open = m.index + m[0].length - 1, head = src.slice(open + 1, close(src, open));
    const of = /^\s*(?:const|let|var)\s+[^;]+?\s+of\s+([A-Za-z_$][\w$]*)\s*$/.exec(head);
    const literal = /^\s*(?:const|let|var)\s+[^;]+?\s+of\s*(\[)/.exec(head);
    const count = /^\s*let\s+(\w+)\s*=\s*(\d+)\s*;\s*\1\s*(<=?)\s*(\d+)\s*;/.exec(head);
    const times = of ? lengthOf(src, of[1]!) : literal ? items(head, literal[0].length - 1) : count ?Number(count[4]) - Number(count[2]) + (count[3] === "<=" ? 1 : 0) : null;
    if (times === null) continue;
    let body = close(src, open) + 1;
    while (/\s/.test(src[body] ?? "")) body++;
    const to = src[body] === "{" ? close(src, body) : src.indexOf(";", body);
    out.push({ from: body, to: to < 0 ? src.length : to, times: Math.max(0, times) });
  }
  for (const m of src.matchAll(/(?:\b([A-Za-z_$][\w$]*)|\bstreets\s*\([^)]*\))\s*\.\s*(?:forEach|map|flatMap)\s*\(/g)) {
    const times = m[1] === undefined ? STREET_BLOCKS : lengthOf(src, m[1]);
    if (times === null) continue;
    const open = m.index + m[0].length - 1;
    out.push({ from: open, to: close(src, open), times });
  }
  for (const m of src.matchAll(/\bArray\.from\s*\(\s*\{\s*length\s*:\s*(\d+)\s*\}/g)) {
    const open = src.indexOf("(", m.index);
    out.push({ from: open, to: close(src, open), times: Number(m[1]) });
  }
  return out;
}

/** The kit parts `world.js` calls, in the order it first calls them, each with how many it makes. */
export function countParts(source: string): { part: Part; count: number }[] {
  const src = noComments(source);
  // Only names imported from the kit, by whatever local name the world gave them.
  const named = new Map<string, Part>();
  for (const m of src.matchAll(/import\s*\{([^}]*)\}\s*from\s*["']@world\/kit["']/g))
    for (const spec of m[1]!.split(",")) {
      const [kit, local = kit] = spec.trim().split(/\s+as\s+/);
      if (kit && local && isPart(kit)) named.set(local, kit);
    }
  if (named.size === 0) return [];
  const sized = loops(src);
  const counts = new Map<Part, number>();
  const call = new RegExp(`(?<![\\w$.])(${[...named.keys()].map((n) => n.replace(/\$/g, "\\$")).join("|")})\\s*\\(`, "g");
  for (const m of src.matchAll(call)) {
    if (/\bfunction\s+$/.test(src.slice(Math.max(0, m.index - 12), m.index))) continue;
    const part = named.get(m[1]!)!;
    const arg = SCATTER.has(part) ? /^\s*(\d+)\s*[,)]/.exec(src.slice(m.index + m[0].length)) : null;
    const one = SCATTER.has(part) ? (arg ? Number(arg[1]) : PARTS[part]) : 1;
    const each = part === "flyers" ? Math.min(12, one) : one;
    const times = sized.filter((l) => l.from <= m.index && m.index < l.to).reduce((n, l) => n * l.times, 1);
    counts.set(part, (counts.get(part) ?? 0) + each * times);
  }
  return counts.entries().filter(([, count]) => count > 0).map(([part, count]) => ({ part, count })).toArray();
}
