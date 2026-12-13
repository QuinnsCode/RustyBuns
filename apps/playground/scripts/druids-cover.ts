// Druids Curse's box art, drawn here because its game lives in another repo: a gnarled wooden staff crowned with a glowing
// mushroom, crossed with a skeleton's arm reaching up, over a druid grove at night (standing stones, mist, spores, a rune ring).
// `bun scripts/druids-cover.ts` (from apps/playground) writes public/shots/druids-curse-tall.jpg, 540x720, and --svg prints the SVG.
import { writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

// The crossing sits low and the pieces a little small, so the box's title band (its top quarter) doesn't cover the mushroom.
const W = 540, H = 720, CX = 270, CY = 446, TILT = 31, S = 0.86;
const f = (n: number) => n.toFixed(1);
/** A seeded random, so the grove is the same every run. */
let seed = 7;
const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);

// --- The grove behind -------------------------------------------------------------------------------------------------
const tree = (x: number, s: number, flip: number) => {
  // A crooked trunk with a few bare, reaching branches, as a silhouette.
  const t = (dx: number, dy: number) => `${f(x + dx * s * flip)},${f(H - 120 + dy * s)}`;
  return `<path d="M${t(-22, 140)} C${t(-18, 40)} ${t(-30, -60)} ${t(-10, -170)} C${t(-40, -230)} ${t(-90, -250)} ${t(-120, -300)}
    L${t(-112, -306)} C${t(-80, -270)} ${t(-30, -250)} ${t(-2, -210)} C${t(6, -280)} ${t(-4, -340)} ${t(18, -420)} L${t(26, -416)}
    C${t(16, -340)} ${t(24, -280)} ${t(14, -200)} C${t(50, -240)} ${t(90, -250)} ${t(130, -290)} L${t(134, -282)}
    C${t(90, -230)} ${t(46, -200)} ${t(16, -140)} C${t(10, -40)} ${t(24, 40)} ${t(30, 140)} Z"/>`;
};
const stone = (x: number, w: number, h: number) => {
  const y = H - 150;
  return `<path d="M${f(x - w / 2)},${y} L${f(x - w / 2 + 4)},${f(y - h)} Q${f(x)},${f(y - h - 10)} ${f(x + w / 2 - 3)},${f(y - h + 4)} L${f(x + w / 2)},${y} Z"/>`;
};
const spores = Array.from({ length: 46 }, () => {
  const x = rnd() * W, y = 120 + rnd() * 560, r = 0.8 + rnd() * 2.2;
  return `<circle cx="${f(x)}" cy="${f(y)}" r="${f(r)}" fill="#c8ffb0" opacity="${f(0.35 + rnd() * 0.6)}"/>`;
}).join("");
const runes = Array.from({ length: 16 }, (_, i) => {
  // Little made-up runes stepped round the ring: a stave with two or three strokes off it.
  const a = (i / 16) * Math.PI * 2, r = 168, x = CX + Math.cos(a) * r, y = CY + Math.sin(a) * r * 0.98;
  const k = i % 4, deg = (a * 180) / Math.PI + 90;
  const strokes = ["M0,-8 L0,8 M0,-8 L5,-2 M0,0 L5,6", "M0,-8 L0,8 M-5,-6 L5,0 M-5,2 L5,8", "M-4,-8 L0,8 L4,-8 M-3,0 L3,0", "M0,-8 L0,8 M0,-2 L-5,-8 M0,-2 L5,-8"][k];
  return `<path transform="translate(${f(x)},${f(y)}) rotate(${f(deg)})" d="${strokes}"/>`;
}).join("");

// --- The staff ----------------------------------------------------------------------------------------------------------
// Drawn upright about the crossing (0,0), from its foot at y=320 to its crown at y=-250, then turned onto the diagonal.
const staffEdge = (side: number) => Array.from({ length: 24 }, (_, i) => {
  const y = 320 - i * 25, wob = Math.sin(i * 1.7) * 2.2 + Math.sin(i * 0.6) * 1.5, w = 11 - i * 0.12 + (i % 5 === 2 ? 3 : 0);
  return `${f(side * w + wob)},${f(y)}`;
});
const staffPath = `M${staffEdge(-1).join(" L")} L${staffEdge(1).reverse().join(" L")} Z`;
const knots = [[-3, 210, 7], [4, 90, 6], [-4, -40, 8], [3, -150, 5]].map(([x, y, r]) =>
  `<ellipse cx="${x}" cy="${y}" rx="${f(r! * 0.7)}" ry="${r}" fill="#2b1a0e"/><ellipse cx="${x}" cy="${y}" rx="${f(r! * 0.35)}" ry="${f(r! * 0.5)}" fill="#6b4425"/>`).join("");
const grain = Array.from({ length: 7 }, (_, i) => {
  const x = -8 + i * 2.6;
  return `<path d="M${f(x)},318 C${f(x + 3)},200 ${f(x - 3)},80 ${f(x + 2)},-60 S${f(x - 2)},-200 ${f(x * 0.8)},-245" stroke="#3a2412" stroke-width="0.8" fill="none" opacity=".55"/>`;
}).join("");
// A vine winding up the staff: its back half behind the wood is darker, its front half bright, with leaves at the turns.
const vine = (front: boolean) => Array.from({ length: 9 }, (_, i) => {
  const y = 250 - i * 52, dir = i % 2 ? 1 : -1;
  if ((i % 2 === 0) !== front) return "";
  return `<path d="M${-13 * dir},${y} Q0,${y - 30} ${13 * dir},${y - 52}" stroke="${front ? "#4f9a3a" : "#24451c"}" stroke-width="3.2" fill="none" stroke-linecap="round"/>`;
}).join("");
const leaves = [[13, 198, 1], [-13, 94, -1], [13, -10, 1], [-13, -114, -1], [13, -218, 1]].map(([x, y, d]) =>
  `<path transform="translate(${x},${y}) rotate(${d! * 35})" d="M0,0 C${d! * 8},-6 ${d! * 18},-4 ${d! * 22},2 C${d! * 14},8 ${d! * 6},6 0,0 Z" fill="#62b347" stroke="#2e5c22" stroke-width=".8"/>`).join("");
const mushroom = `
  <g transform="translate(0,-252)">
    <ellipse cx="0" cy="-34" rx="92" ry="60" fill="url(#capGlow)"/>
    <path d="M-12,6 C-14,-10 -10,-24 -8,-34 L8,-34 C10,-24 14,-10 12,6 Z" fill="#efe3c4" stroke="#6d5a3a" stroke-width="1.2"/>
    <path d="M-16,-14 Q0,-6 16,-14 L14,-10 Q0,-1 -14,-10 Z" fill="#e4d4ad" stroke="#6d5a3a" stroke-width=".8"/>
    <path d="M-64,-34 C-62,-78 -30,-104 0,-104 C30,-104 62,-78 64,-34 C40,-26 -40,-26 -64,-34 Z" fill="url(#cap)" stroke="#4a0f0a" stroke-width="2"/>
    <path d="M-64,-34 C-40,-26 40,-26 64,-34 C44,-22 -44,-22 -64,-34 Z" fill="#f3dfb8" stroke="#6d5a3a" stroke-width="1"/>
    ${Array.from({ length: 11 }, (_, i) => `<path d="M${-52 + i * 10.4},-31 L${f(-6 + i * 1.2)},-27" stroke="#c9b07e" stroke-width=".8"/>`).join("")}
    ${[[-34, -70, 7], [-8, -88, 6], [20, -76, 8], [42, -52, 5], [-50, -48, 5], [4, -60, 4], [-22, -50, 4]].map(([x, y, r]) =>
      `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${f(r! * 0.8)}" fill="#fff6e4" stroke="#d7c3a0" stroke-width=".8"/>`).join("")}
    <path d="M-40,-78 C-30,-92 -12,-98 4,-98" stroke="#ff9d8a" stroke-width="3" fill="none" opacity=".6" stroke-linecap="round"/>
  </g>
  <g transform="translate(14,-120) rotate(28)"><path d="M-3,4 L-2,-8 L2,-8 L3,4 Z" fill="#efe3c4"/><path d="M-12,-8 C-11,-20 11,-20 12,-8 Z" fill="#d24a2a" stroke="#4a0f0a"/><circle cx="-3" cy="-14" r="1.6" fill="#fff6e4"/></g>
  <g transform="translate(-13,60) rotate(-32)"><path d="M-2,3 L-2,-6 L2,-6 L2,3 Z" fill="#efe3c4"/><path d="M-9,-6 C-8,-15 8,-15 9,-6 Z" fill="#d24a2a" stroke="#4a0f0a"/><circle cx="2" cy="-11" r="1.3" fill="#fff6e4"/></g>`;
const staff = `
  <g transform="translate(${CX},${CY}) scale(${S}) rotate(${TILT})">
    ${vine(false)}
    <path d="${staffPath}" fill="url(#wood)" stroke="#1d1108" stroke-width="2.4" stroke-linejoin="round"/>
    ${grain}${knots}
    <path d="M-6,316 C-3,150 -9,0 -5,-240" stroke="#c08a55" stroke-width="2" fill="none" opacity=".35"/>
    ${vine(true)}${leaves}${mushroom}
  </g>`;

// --- The bone arm -------------------------------------------------------------------------------------------------------
// Bones are capsules with knobbed ends: a dark outline stroke, the ivory bone, then a highlight along one side.
type P = [number, number];
const bones: { a: P; b: P; w: number; k: number }[] = [];
const bone = (a: P, b: P, w: number, k = w * 0.62) => { bones.push({ a, b, w, k }); return b; };
// Upright about the crossing again: the forearm (radius and ulna) from the elbow at y=330 up to the wrist at y=-110, bowed apart
// in the middle as real ones are, the ulna thick at the elbow; drawn as curves, with knobs only at their ends.
const forearmBones = [
  { d: "M-9,330 C-28,200 -26,20 -9,-104", w: 15, ends: [[-9, 330, 15], [-9, -104, 12]] },
  { d: "M11,336 C30,200 26,20 9,-102", w: 12, ends: [[11, 336, 18], [9, -102, 10]] },
];
const forearm = ["#241a10", "url(#bone)"].map((ink, i) => forearmBones.map(({ d, w, ends }) =>
  `<path d="${d}" stroke="${ink}" stroke-width="${w + (i ? 0 : 4)}" fill="none" stroke-linecap="round"/>` +
  ends.map(([x, y, k]) => `<circle cx="${x}" cy="${y}" r="${k! + (i ? 0 : 2)}" fill="${i ? "#e9dfc6" : "#241a10"}"/>`).join("")).join("")).join("")
  + `<path d="M-17,300 C-31,190 -29,30 -14,-90" stroke="#fffaf0" stroke-width="2" fill="none" opacity=".6"/>`;
// The wrist: a cluster of small carpal bones.
for (const [x, y] of [[-12, -116], [0, -120], [12, -116], [-8, -130], [5, -133], [16, -128]] as P[]) bone([x, y], [x + 0.1, y - 0.1], 9, 6);
// The hand reaching up, fingers spread and a little curled like it is about to grab: metacarpal then three phalanges each.
const fingers: { base: P; ang: number; len: number[] }[] = [
  { base: [-15, -138], ang: -18, len: [38, 26, 18, 13] },
  { base: [-5, -142], ang: -6, len: [42, 29, 20, 14] },
  { base: [6, -141], ang: 6, len: [40, 27, 19, 13] },
  { base: [16, -136], ang: 18, len: [34, 22, 16, 12] },
];
for (const { base, ang, len } of fingers) {
  let p = base, a = ang;
  len.forEach((l, i) => {
    const r = (a * Math.PI) / 180, q: P = [p[0] + Math.sin(r) * l, p[1] - Math.cos(r) * l];
    p = bone(p, q, 6.4 - i * 1.1, 4.4 - i * 0.6);
    // Each joint past the knuckle bends the finger in toward the middle, so the hand reads as a claw.
    a -= Math.sign(ang) * (i === 0 ? 4 : 12);
  });
}
// The thumb, off to the side.
{
  let p: P = [-20, -124], a = -52;
  for (const [i, l] of [30, 22, 15].entries()) {
    const r = (a * Math.PI) / 180, q: P = [p[0] + Math.sin(r) * l, p[1] - Math.cos(r) * l];
    p = bone(p, q, 6.4 - i * 1.2, 4.6 - i * 0.6);
    a += 16;
  }
}
const HAND = 1.3, WRIST: P = [0, -108];
for (const b of bones) for (const q of [b.a, b.b]) { q[0] = WRIST[0] + (q[0] - WRIST[0]) * HAND; q[1] = WRIST[1] + (q[1] - WRIST[1]) * HAND; }
for (const b of bones) { b.w *= HAND; b.k *= HAND; }
const layer = (fn: (x: (typeof bones)[number]) => string) => bones.map(fn).join("");
const arm = `
  <g transform="translate(${CX},${CY}) scale(${S}) rotate(${-TILT})">
    ${forearm}
    <g filter="url(#shade)">
      ${layer(({ a, b, w, k }) => `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="#241a10" stroke-width="${f(w + 4)}" stroke-linecap="round"/><circle cx="${f(a[0])}" cy="${f(a[1])}" r="${f(k + 2)}" fill="#241a10"/><circle cx="${f(b[0])}" cy="${f(b[1])}" r="${f(k + 2)}" fill="#241a10"/>`)}
      ${layer(({ a, b, w, k }) => `<line x1="${f(a[0])}" y1="${f(a[1])}" x2="${f(b[0])}" y2="${f(b[1])}" stroke="url(#bone)" stroke-width="${f(w)}" stroke-linecap="round"/><circle cx="${f(a[0])}" cy="${f(a[1])}" r="${f(k)}" fill="#e9dfc6"/><circle cx="${f(b[0])}" cy="${f(b[1])}" r="${f(k)}" fill="#e9dfc6"/>`)}
      ${layer(({ a, b, w }) => `<line x1="${f(a[0] - w * 0.22)}" y1="${f(a[1])}" x2="${f(b[0] - w * 0.22)}" y2="${f(b[1])}" stroke="#fffaf0" stroke-width="${f(Math.max(1, w * 0.22))}" stroke-linecap="round" opacity=".7"/>`)}
    </g>
    <path d="M-14,220 l6,-4 M10,160 l-5,-3 M-12,40 l5,-3" stroke="#6b5a3e" stroke-width="1.4"/>
  </g>`;

// --- The page -----------------------------------------------------------------------------------------------------------
export const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">
<defs>
  <linearGradient id="sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#050b0c"/><stop offset=".45" stop-color="#0f2a24"/><stop offset="1" stop-color="#091512"/></linearGradient>
  <radialGradient id="aura" cx=".5" cy=".55" r=".5"><stop offset="0" stop-color="#9dff8a" stop-opacity=".55"/><stop offset=".45" stop-color="#3fbf6a" stop-opacity=".18"/><stop offset="1" stop-color="#0b2a1c" stop-opacity="0"/></radialGradient>
  <radialGradient id="capGlow" cx=".5" cy=".5" r=".5"><stop offset="0" stop-color="#ffb36b" stop-opacity=".7"/><stop offset="1" stop-color="#ff5a2a" stop-opacity="0"/></radialGradient>
  <radialGradient id="cap" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#ff6a3d"/><stop offset=".6" stop-color="#c3261b"/><stop offset="1" stop-color="#6e0f0c"/></radialGradient>
  <linearGradient id="wood" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#3b2312"/><stop offset=".35" stop-color="#8a5a32"/><stop offset=".6" stop-color="#6b4224"/><stop offset="1" stop-color="#2a180b"/></linearGradient>
  <linearGradient id="bone" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#fff8e8"/><stop offset=".6" stop-color="#e3d6b6"/><stop offset="1" stop-color="#a8977a"/></linearGradient>
  <filter id="blur"><feGaussianBlur stdDeviation="10"/></filter>
  <filter id="soft"><feGaussianBlur stdDeviation="2.5"/></filter>
  <filter id="shade"><feDropShadow dx="3" dy="5" stdDeviation="4" flood-color="#000" flood-opacity=".55"/></filter>
</defs>
<rect width="${W}" height="${H}" fill="url(#sky)"/>
<circle cx="300" cy="118" r="34" fill="#dfeedd" opacity=".85"/><circle cx="314" cy="110" r="32" fill="#0c211c"/>
<g fill="#173b32" opacity=".95">${tree(40, 1.25, 1)}${tree(510, 1.2, -1)}${tree(130, 0.8, -1)}${tree(430, 0.75, 1)}</g>
<g fill="#081512">${stone(90, 34, 92)}${stone(150, 26, 70)}${stone(392, 28, 78)}${stone(456, 36, 100)}${stone(270, 70, 40)}</g>
<rect y="${H - 160}" width="${W}" height="160" fill="#06100d"/>
<ellipse cx="${CX}" cy="${CY + 20}" rx="250" ry="260" fill="url(#aura)"/>
<g stroke="#8dffa0" stroke-width="1.6" fill="none" opacity=".55">
  <ellipse cx="${CX}" cy="${CY}" rx="182" ry="178"/><ellipse cx="${CX}" cy="${CY}" rx="154" ry="151" stroke-dasharray="3 7"/>${runes}
</g>
<g filter="url(#blur)" fill="#cfe9d6" opacity=".16"><ellipse cx="120" cy="${H - 150}" rx="170" ry="26"/><ellipse cx="420" cy="${H - 140}" rx="180" ry="30"/></g>
${arm}
${staff}
<g filter="url(#soft)">${spores}</g>${spores}
<g filter="url(#blur)" fill="#cfe9d6" opacity=".22"><ellipse cx="${CX}" cy="${H - 60}" rx="320" ry="40"/></g>
</svg>`;

if (import.meta.main) {
  if (process.argv.includes("--svg")) { console.log(svg); process.exit(0); }
  const { launchChrome, load, openTab } = await import("../../../scripts/chrome.ts");
  const page = join(tmpdir(), `druids-cover-${process.pid}.html`), raw = join(tmpdir(), `druids-cover-${process.pid}.jpg`);
  writeFileSync(page, `<!doctype html><style>html,body{margin:0;background:#000}svg{width:100vw;height:100vh;display:block}</style>${svg}`);
  const { cdp, stop } = await launchChrome();
  try {
    const tab = await openTab(cdp, { w: W * 2, h: H * 2 });
    await load(cdp, tab, `file://${page}`, 800);
    writeFileSync(raw, Buffer.from((await tab.call("Page.captureScreenshot", { format: "jpeg", quality: 92 })).data, "base64"));
  } finally { stop(); }
  const out = join(import.meta.dir, "../public/shots/druids-curse-tall.jpg");
  const p = Bun.spawnSync(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "80", "-z", String(H), String(W), raw, "--out", out]);
  if (p.exitCode !== 0) throw new Error(p.stderr.toString());
  console.log(`wrote ${out}`);
}
