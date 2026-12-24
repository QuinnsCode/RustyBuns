// A short read of a screen's look, from its picture shrunk to a few thousand dots: its colours, how much room it leaves,
// where its weight sits, and whether its main words stand out from the rest. Measured, not judged: it says where to look,
// a person says if it is right. Pure, so a test can paint a picture and ask.
import type { Seen } from "./flow-shapes.ts";

/** A picture as a canvas hands it over: four bytes a dot. */
export interface Dots { w: number; h: number; px: ArrayLike<number> }
export interface Look {
  /** Its main colours, most first. */
  colours: string[];
  /** How much edge there is: more is busier. Only means something next to another screen's. */
  busy: number;
  says: { of: "Colour" | "Space" | "Layout" | "Main point"; say: string }[];
}

const HUES = ["red", "orange", "yellow", "green", "green", "teal", "teal", "blue", "blue", "purple", "pink", "pink"];
const CELL = 8;
const sum = (ns: readonly number[]) => ns.reduce((a, b) => a + b, 0);
const mean = (ns: readonly number[]) => sum(ns) / Math.max(1, ns.length);

export function look({ w, h, px }: Dots, main?: Seen["main"]): Look {
  const light = (i: number) => 0.3 * px[i]! + 0.59 * px[i + 1]! + 0.11 * px[i + 2]!;
  const across = Math.ceil(w / CELL), down = Math.ceil(h / CELL);
  const cells = Array.from({ length: across * down }, () => ({ n: 0, edge: 0, off: 0 }));
  const seen = new Map<number, [number, number, number, number]>(), hues = new Map<string, number>();
  let shine = 0;
  for (let i = 0; i < w * h * 4; i += 4) {
    const r = px[i]!, g = px[i + 1]!, b = px[i + 2]!, hi = Math.max(r, g, b), d = hi - Math.min(r, g, b);
    const k = (r >> 5) << 6 | (g >> 5) << 3 | b >> 5, s = seen.get(k) ?? [0, 0, 0, 0];
    seen.set(k, [s[0] + 1, s[1] + r, s[2] + g, s[3] + b]);
    shine += light(i) / (w * h);
    if (d > 70) {
      const turn = hi === r ? ((g - b) / d + 6) % 6 : hi === g ? (b - r) / d + 2 : (r - g) / d + 4, hue = HUES[Math.round(turn * 2) % 12]!;
      hues.set(hue, (hues.get(hue) ?? 0) + 1);
    }
  }
  const most = [...seen.values()].sort((a, b) => b[0] - a[0]).slice(0, 6).map(([n, r, g, b]) => [r / n, g / n, b / n].map(Math.round));
  const back = most[0] ?? [0, 0, 0];
  let edges = 0;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 4, c = cells[Math.floor(y / CELL) * across + Math.floor(x / CELL)]!;
    c.n++;
    c.off += Math.abs(px[i]! - back[0]!) + Math.abs(px[i + 1]! - back[1]!) + Math.abs(px[i + 2]! - back[2]!);
    if (x === w - 1 || y === h - 1) continue;
    const e = Math.abs(light(i) - light(i + 4)) + Math.abs(light(i) - light(i + w * 4));
    c.edge += e; edges += e;
  }

  const strong = [...hues].filter(([, n]) => n > w * h * 0.01).sort((a, b) => b[1] - a[1]).map(([name]) => name);
  const tone = shine < 85 ? "Dark" : shine > 170 ? "Light" : "Mid-toned";
  const colour = strong.length === 0 ? `${tone}, with almost no colour` : strong.length === 1 ? `${tone}, with ${strong[0]} alone to catch the eye`
    : `${tone}, with ${strong.length} strong colours: ${strong.join(", ")}`;

  const free = Math.round(100 * cells.filter((c) => c.edge / c.n < 1.5).length / cells.length);
  const space = `${free >= 65 ? "Roomy" : free >= 35 ? "Balanced" : "Packed"}: ${free}% is empty`;

  /** Which third holds over half of what there is to see, if one does. */
  const lean = (third: (cell: number) => number, names: readonly string[]) => {
    const t = [0, 0, 0];
    cells.forEach((c, i) => { t[Math.floor(3 * third(i))]! += c.edge; });
    const top = t.indexOf(Math.max(...t));
    return t[top]! > sum(t) / 2 ? names[top] : undefined;
  };
  const side = lean((i) => (i % across + 0.5) / across, ["on the left", "down the centre", "on the right"]);
  const row = lean((i) => (Math.floor(i / across) + 0.5) / down, ["at the top", "halfway down", "at the bottom"]);
  const layout = !edges ? "Nothing on it" : side || row ? `Most of it sits ${[row, side].filter(Boolean).join(", ")}` : "Spread evenly over the screen";

  /** Whether the biggest words are among what differs most from the background, which is what is left in a squint. */
  const point = (): string => {
    if (!main) return "No words stand on it";
    const mine: number[] = [], rest: { at: number; pull: number }[] = [];
    cells.forEach((c, i) => {
      const x = i % across * CELL / w, y = Math.floor(i / across) * CELL / h, pull = c.off / c.n;
      if (x < main.x + main.w && x + CELL / w > main.x && y < main.y + main.h && y + CELL / h > main.y) mine.push(pull); else rest.push({ at: i, pull });
    });
    const own = mean(mine), louder = rest.filter((c) => c.pull > own).sort((a, b) => b.pull - a.pull), share = louder.length / cells.length;
    if (own < 12) return `“${main.say}” fades into the background`;
    if (share <= 0.1) return `“${main.say}” comes across first`;
    if (share <= 0.3) return `“${main.say}” shares the eye with other things`;
    const top = louder.filter((c) => c.pull >= 0.9 * louder[0]!.pull).map((c) => c.at);
    const x = mean(top.map((i) => i % across)) / across, y = mean(top.map((i) => Math.floor(i / across))) / down;
    return `“${main.say}” gets lost: the eye goes to the ${[y < 0.34 ? "top" : y > 0.66 ? "bottom" : "middle", x < 0.34 ? "left" : x > 0.66 ? "right" : ""].filter(Boolean).join(" ")} first`;
  };

  return {
    colours: most.map((c) => `rgb(${c.join(",")})`), busy: edges / Math.max(1, (w - 1) * (h - 1)),
    says: [{ of: "Colour", say: colour }, { of: "Space", say: space }, { of: "Layout", say: layout }, { of: "Main point", say: point() }],
  };
}
