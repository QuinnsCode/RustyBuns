// One share card as SVG: a lava lamp inside a dotted tesseract, the tesseract again in its big blob, and a joke.
// Pure, so scripts/og.ts renders it to PNG and the joke editor page draws it live. `ns` keeps ids apart when many sit in one page.

export const W = 1200;
export const H = 630;
const WAX = ["#ff3b4e", "#ffb020", "#a6ff3c", "#2fe6ff", "#a26bff", "#ff5ccf"];

// A seeded 0..1 stream so every card is the same on every run.
function rand(seed: number): () => number {
  let s = seed * 2654435761 >>> 0;
  return () => ((s = (s + 0x6d2b79f5) >>> 0), (((s ^ (s >>> 15)) * (s | 1)) >>> 0) / 4294967296);
}

const f = (n: number) => n.toFixed(1);

// The 16 corners of a tesseract, turned in the XW and YZ planes, seen from 4D then 3D.
function tesseract(a: number, b: number, cx: number, cy: number, scale: number) {
  const pts: { x: number; y: number; z: number }[] = [];
  for (let i = 0; i < 16; i++) {
    let [x, y, z, w] = [0, 1, 2, 3].map((k): number => ((i >> k) & 1 ? 1 : -1));
    [x, w] = [x * Math.cos(a) - w * Math.sin(a), x * Math.sin(a) + w * Math.cos(a)];
    [y, z] = [y * Math.cos(b) - z * Math.sin(b), y * Math.sin(b) + z * Math.cos(b)];
    const k4 = 1 / (3 - w);
    const [x3, y3, z3] = [x * k4, y * k4, z * k4];
    const k3 = 1 / (2.6 - z3);
    pts.push({ x: cx + x3 * k3 * scale, y: cy + y3 * k3 * scale, z: z3 });
  }
  const edges: [number, number][] = [];
  for (let i = 0; i < 16; i++) for (let k = 0; k < 4; k++) if (!(i & (1 << k))) edges.push([i, i | (1 << k)]);
  return { pts, edges };
}

// Greedy wrap at a guessed Syne ExtraBold width (about 0.8em a letter).
function wrap(text: string, size: number, width: number): string[] {
  const max = Math.floor(width / (size * 0.8));
  const lines: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    if (line && (line + " " + word).length > max) (lines.push(line), (line = word));
    else line = line ? line + " " + word : word;
  }
  return line ? [...lines, line] : lines;
}

function fit(text: string): { size: number; lines: string[] } {
  for (let size = 76; size > 36; size -= 2) {
    const lines = wrap(text, size, 620);
    if (lines.length * size * 1.08 <= 400) return { size, lines };
  }
  return { size: 36, lines: wrap(text, 36, 620) };
}

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

export function card(i: number, phrase: string, ns = ""): string {
  const r = rand(i + 1);
  const wax = WAX[i % WAX.length];
  const wax2 = WAX[(i + 2) % WAX.length];
  const { pts, edges } = tesseract(0.5 + i * 0.37, 0.3 + i * 0.21, 880, 315, 760);

  // Lamps along every edge, like the page: small dots, nearer ones bigger.
  const dots: string[] = [];
  edges.forEach(([p, q], e) => {
    const c = WAX[e % WAX.length];
    for (let t = 0; t <= 1.0001; t += 1 / 13) {
      const x = pts[p].x + (pts[q].x - pts[p].x) * t;
      const y = pts[p].y + (pts[q].y - pts[p].y) * t;
      const z = pts[p].z + (pts[q].z - pts[p].z) * t;
      dots.push(`<circle cx="${f(x)}" cy="${f(y)}" r="${f(2.2 + z * 2.4)}" fill="${c}" opacity="${f(0.55 + z * 0.4)}"/>`);
    }
  });

  // The lamp: cap, tapering glass, waisted base. Centre of the tesseract.
  const cx = 880, top = 120;
  const glass = `M${cx - 30},${top + 46} L${cx + 30},${top + 46} C${cx + 52},${top + 140} ${cx + 82},${top + 230} ${cx + 82},${top + 290} L${cx - 82},${top + 290} C${cx - 82},${top + 230} ${cx - 52},${top + 140} ${cx - 30},${top + 46} Z`;
  const cap = `M${cx - 18},${top} L${cx + 18},${top} L${cx + 30},${top + 46} L${cx - 30},${top + 46} Z`;
  const base = `M${cx - 82},${top + 290} L${cx + 82},${top + 290} L${cx + 50},${top + 336} L${cx + 88},${top + 392} L${cx - 88},${top + 392} L${cx - 50},${top + 336} Z`;

  // Wax: a big blob low, a few drifting up. The big one holds the tesseract again.
  const blobs: string[] = [];
  blobs.push(`<ellipse cx="${cx}" cy="${top + 290}" rx="96" ry="34" fill="url(#${ns}wax)"/>`);
  const big = { x: cx + (r() - 0.5) * 30, y: top + 200 + r() * 20, rx: 40, ry: 46 };
  blobs.push(`<ellipse cx="${f(big.x)}" cy="${f(big.y)}" rx="${big.rx}" ry="${big.ry}" fill="url(#${ns}wax)"/>`);
  for (let k = 0; k < 4; k++) {
    const y = top + 70 + r() * 110;
    const half = 22 + (y - top) * 0.2;
    blobs.push(`<ellipse cx="${f(cx + (r() - 0.5) * half)}" cy="${f(y)}" rx="${f(8 + r() * 12)}" ry="${f(10 + r() * 14)}" fill="url(#${ns}wax)"/>`);
  }
  const mini = tesseract(1.1 + i, 0.7 + i * 0.5, big.x, big.y, 120);
  const miniLines = mini.edges
    .map(([p, q]) => `<line x1="${f(mini.pts[p].x)}" y1="${f(mini.pts[p].y)}" x2="${f(mini.pts[q].x)}" y2="${f(mini.pts[q].y)}"/>`)
    .join("");

  const { size, lines } = fit(phrase);
  const lh = size * 1.08;
  const y0 = 315 - ((lines.length - 1) * lh) / 2 + size * 0.35;
  const text = lines
    .map((l, n) => `<tspan x="72" y="${f(y0 + n * lh)}">${esc(l)}</tspan>`)
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">
<defs>
  <radialGradient id="${ns}halo" cx="880" cy="330" r="360" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="${wax}" stop-opacity=".28"/><stop offset="1" stop-color="${wax}" stop-opacity="0"/></radialGradient>
  <linearGradient id="${ns}glass" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${wax2}" stop-opacity=".18"/><stop offset="1" stop-color="${wax2}" stop-opacity=".42"/></linearGradient>
  <radialGradient id="${ns}wax" cx=".4" cy=".35" r=".7"><stop offset="0" stop-color="#fff6d8"/><stop offset=".35" stop-color="${wax}"/><stop offset="1" stop-color="${wax}" stop-opacity=".85"/></radialGradient>
  <linearGradient id="${ns}metal" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3a3644"/><stop offset=".45" stop-color="#cfc8de"/><stop offset=".6" stop-color="#8d86a0"/><stop offset="1" stop-color="#2a2733"/></linearGradient>
  <clipPath id="${ns}inside"><path d="${glass}"/></clipPath>
  <filter id="${ns}glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="10"/></filter>
  <filter id="${ns}soft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2"/></filter>
</defs>
<rect width="${W}" height="${H}" fill="#000"/>
<rect width="${W}" height="${H}" fill="url(#${ns}halo)"/>
<g filter="url(#${ns}soft)" opacity=".5">${dots.join("")}</g>
<g>${dots.join("")}</g>
<path d="${glass}" fill="#000" opacity=".7"/>
<path d="${glass}" fill="url(#${ns}glass)"/>
<g clip-path="url(#${ns}inside)"><g filter="url(#${ns}glow)" opacity=".9">${blobs.join("")}</g>${blobs.join("")}
  <g stroke="#000" stroke-opacity=".55" stroke-width="1.6" fill="none">${miniLines}</g></g>
<path d="${glass}" fill="none" stroke="#fff" stroke-opacity=".35" stroke-width="2"/>
<path d="M${cx - 18},${top + 70} C${cx - 34},${top + 150} ${cx - 56},${top + 220} ${cx - 62},${top + 270}" stroke="#fff" stroke-opacity=".25" stroke-width="5" fill="none" stroke-linecap="round"/>
<path d="${cap}" fill="url(#${ns}metal)"/>
<path d="${base}" fill="url(#${ns}metal)"/>
<text font-family="Syne" font-weight="800" font-size="${size}" fill="#f4f0ff" letter-spacing="-0.5">${text}</text>
<text x="72" y="78" font-family="Syne" font-weight="800" font-size="30" fill="#f4f0ff">Hyper Lamp</text>
<text x="72" y="566" font-family="Syne" font-weight="600" font-size="22" fill="#f4f0ff" fill-opacity=".55">512 lava lamps in four dimensions · every bubble holds it again</text>
</svg>`;
}

