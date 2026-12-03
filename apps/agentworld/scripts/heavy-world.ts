// A world near the cap (#6758): seeded, so the same 5 MB every time, built with the kit like a real world. It is the
// worst case for the frame document: five data modules of objects (braces, quotes, colons and commas, which
// encodeURIComponent triples), each just under FILE_MAX, that world.js imports and builds a town from. Nothing big is
// checked in; this makes it.
//
//   bun scripts/heavy-world.ts                    the world's files and sizes
//   bun scripts/heavy-world.ts --out <dir>        writes the files there
//
// scripts/measure-heavy.ts walks past it in Agent Galaxy on a throttled phone.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { mulberry32 } from "@rustybuns/util";
import { help } from "../../../scripts/help.ts";
import { FILE_MAX, WORLD_MAX } from "../src/page.ts";

const PARTS = 5;
const COLORS = ["#c96f4a", "#e0b25c", "#7d9bc4", "#9ec27a", "#d8d2c4", "#8a6fb0"];

/** The world's files: about `total` characters (WORLD_MAX less a little by default), the same for the same seed. */
export function heavyWorld(seed = 6758, total = WORLD_MAX - 20_000): Record<string, string> {
  const r = mulberry32(seed);
  const n = (lo: number, hi: number) => Math.round((lo + r() * (hi - lo)) * 10) / 10;
  const index = `<!doctype html>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n<title>Heavy town</title>\n<body style="margin:0;background:#0b1020">\n<script type="module" src="world.js"></script>\n`;
  const imports = Array.from({ length: PARTS }, (_, i) => `import part${i} from "./data/part${i}.js";`).join("\n");
  const world = `// A town from five big tables: each block is one row, the first 40 of each table are built.
import { world, ground, sky, trees, rocks, box, SIZE } from "@world/kit";
${imports}

world({ distance: SIZE * 0.7, angle: 5 });
sky("dusk");
ground({ type: "valley", seed: ${seed} });
trees(30);
rocks(12);
for (const part of [${Array.from({ length: PARTS }, (_, i) => `part${i}`).join(", ")}]) {
  for (const b of part.slice(0, 40)) box({ x: b.x, z: b.z, w: b.w, d: b.d, h: b.h, color: b.color });
}
`;
  const each = Math.min(FILE_MAX - 100, Math.floor((total - index.length - world.length) / PARTS));
  const files: Record<string, string> = { "index.html": index, "world.js": world };
  for (let i = 0; i < PARTS; i++) {
    const rows: string[] = [];
    let size = 20;
    while (true) {
      const row = `{"x":${n(-90, 90)},"z":${n(-90, 90)},"w":${n(2, 8)},"d":${n(2, 8)},"h":${n(2, 24)},"color":"${COLORS[Math.floor(r() * COLORS.length)]}"}`;
      if (size + row.length + 2 > each) break;
      rows.push(row);
      size += row.length + 2;
    }
    files[`data/part${i}.js`] = `export default [\n${rows.join(",\n")}\n];\n`;
  }
  return files;
}

if (import.meta.main) {
  if (process.argv.includes("--help")) { help(import.meta.path); process.exit(0); }
  const files = heavyWorld();
  const at = process.argv.indexOf("--out");
  if (at > 0) {
    const dir = process.argv[at + 1]!;
    for (const [path, text] of Object.entries(files)) { mkdirSync(join(dir, path, ".."), { recursive: true }); writeFileSync(join(dir, path), text); }
  }
  const sizes = Object.entries(files).map(([p, t]) => `${p}  ${t.length.toLocaleString("en")}`);
  console.log([...sizes, `all  ${Object.values(files).reduce((a, t) => a + t.length, 0).toLocaleString("en")} of ${WORLD_MAX.toLocaleString("en")}`].join("\n"));
}
