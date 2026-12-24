// The closed chapter ribbons' emblems on a phone, sewn rather than drawn (#6117 round 120). Each is satin stitch, the
// way a badge is embroidered: bands filled edge to edge with short runs of thread laid side by side, the band swelling
// and thinning along its length, the stitch direction turning from one band to the next so each catches the light
// its own way, and a sheen along the middle of every thread. The Bestiary's is a horned beast's head in profile, a
// coin engraver's view; Regions a chart folded in three; Factions a shield parted down the middle; the Line-up a
// quill. Dark brown thread does the eye, the mouth and the running stitch. Seeded, so a ribbon looks the same each
// visit; `stitchUrl(tab)` is the data URI the ribbon's `--em` gets (tome.css draws it). No DOM here.
import { mulberry32 } from "@rustybuns/util";

type P = [number, number];
type Curve = (t: number) => P;
type Stitch = [P, P];

const cubic = (a: P, b: P, c: P, d: P): Curve => (t) => {
  const u = 1 - t;
  return [u * u * u * a[0] + 3 * u * u * t * b[0] + 3 * u * t * t * c[0] + t * t * t * d[0], u * u * u * a[1] + 3 * u * u * t * b[1] + 3 * u * t * t * c[1] + t * t * t * d[1]];
};
const line = (a: P, b: P): Curve => (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
/** Width along a band: from `a` to `b`, swelling to `mid` halfway (a thick-and-thin line, like an engraver's). */
const swell = (a: number, mid: number, b: number) => (t: number) => t < 0.5 ? a + (mid - a) * Math.sin(t * Math.PI) : b + (mid - b) * Math.sin(t * Math.PI);

/** Satin stitches across a band that runs along `c`, `w(t)` wide, about `gap` apart, each leaning by `lean` along the
 * band (0 square across it). A little wobble in where each one goes in, as a hand sews. */
function satin(c: Curve, w: (t: number) => number, rnd: () => number, lean = 0.35, gap = 0.62): Stitch[] {
  let len = 0;
  for (let i = 1; i <= 32; i++) { const a = c((i - 1) / 32), b = c(i / 32); len += Math.hypot(b[0] - a[0], b[1] - a[1]); }
  const n = Math.max(3, Math.round(len / gap)), out: Stitch[] = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, p = c(t), q = c(Math.min(1, t + 0.01)), o = c(Math.max(0, t - 0.01));
    const d = Math.hypot(q[0] - o[0], q[1] - o[1]) || 1, tx = (q[0] - o[0]) / d, ty = (q[1] - o[1]) / d;
    const h = w(t) / 2, j = () => (rnd() - 0.5) * 0.18;
    out.push([[p[0] - ty * h + tx * lean * h + j(), p[1] + tx * h + ty * lean * h + j()], [p[0] + ty * h - tx * lean * h + j(), p[1] - tx * h - ty * lean * h + j()]]);
  }
  return out;
}

const f = (n: number) => +n.toFixed(2);
const runs = (s: Stitch[]) => s.map(([a, b]) => `M${f(a[0])} ${f(a[1])}L${f(b[0])} ${f(b[1])}`).join("");
/** The sheen on each thread: a thinner, paler run over its middle, nearer the end the light comes from. */
const sheen = (s: Stitch[]) => runs(s.map(([a, b]): Stitch => [[a[0] + (b[0] - a[0]) * 0.18, a[1] + (b[1] - a[1]) * 0.18], [a[0] + (b[0] - a[0]) * 0.55, a[1] + (b[1] - a[1]) * 0.55]]));

/** One thread colour's satin: a dark edge under each thread, the thread, its sheen. */
function sew(s: Stitch[], thread: string, shine: string): string {
  const d = runs(s);
  return `<path d="${d}" stroke="#1c0e05" stroke-opacity=".7" stroke-width=".95"/><path d="${d}" stroke="${thread}" stroke-width=".58"/><path d="${sheen(s)}" stroke="${shine}" stroke-width=".22"/>`;
}
const GOLD = ["url(#g)", "#fff0c4"] as const, CREAM = ["#e8d6ae", "#fffaf0"] as const, DARK = "#24130a";
/** Dark thread in a running stitch, short runs with gaps. */
const running = (d: string, w = 0.55) => `<path d="${d}" stroke="${DARK}" stroke-width="${w}" stroke-dasharray="1 .55"/>`;
/** A french knot: a dark bead of thread with the light on it. */
const knot = (x: number, y: number, r = 0.85) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${DARK}"/><circle cx="${f(x - r * 0.35)}" cy="${f(y - r * 0.35)}" r="${f(r * 0.32)}" fill="#fff0c4"/>`;

const wrap = (body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke-linecap="round"><defs><linearGradient id="g" gradientUnits="userSpaceOnUse" x1="3" y1="2" x2="21" y2="22"><stop offset="0" stop-color="#f4d68c"/><stop offset=".5" stop-color="#c99a45"/><stop offset="1" stop-color="#9a6e28"/></linearGradient></defs>${body}</svg>`;

/** A horned beast's head in profile, facing the reader's left: the horn sweeps back over the skull in cream, the
 * muzzle, the jaw, the cheek and the mane each a band of gold laid its own way, a fang showing, one knotted eye. */
function beast(rnd: () => number): string {
  const mane = satin(cubic([15.6, 7.6], [19.4, 10], [20.4, 15], [19.6, 21.4]), swell(3.2, 6.2, 4.4), rnd, 0.9, 0.7);
  const cheek = satin(cubic([10, 9.4], [13.6, 9.6], [16.4, 12.4], [15.4, 17.4]), swell(4.6, 6.4, 4), rnd, -0.2);
  const muzzle = satin(cubic([3.4, 13], [5.6, 11.6], [8.2, 10.4], [11, 10.2]), swell(2.6, 3.4, 4.2), rnd, 0.15);
  const jaw = satin(cubic([5, 16.2], [7.6, 16.6], [10.4, 17.6], [13.4, 18.4]), swell(1.4, 2.2, 2.8), rnd, -0.3);
  const ear = satin(cubic([14.8, 8.6], [15.6, 6.8], [17, 5.4], [18.6, 4.8]), swell(2, 1.6, 0.3), rnd, 0.5);
  const hornLine = cubic([11.2, 9.2], [10, 3.4], [16.6, 0.6], [21.4, 4.2]), hornW = (t: number) => 3.4 * (1 - t) ** 0.8 + 0.3;
  const horn = satin(hornLine, hornW, rnd, 0.05, 0.52), ridges = satin(hornLine, (t) => hornW(t) * 0.9, rnd, 0.05, 1.9);
  return [
    sew(mane, ...GOLD), sew(cheek, ...GOLD), sew(jaw, ...GOLD), sew(muzzle, ...GOLD), sew(ear, ...GOLD), sew(horn, ...CREAM), `<path d="${runs(ridges.slice(0, -2))}" stroke="${DARK}" stroke-opacity=".75" stroke-width=".32"/>`,
    `<path d="M5.4 14.2q3 .9 6.6 2.4" stroke="${DARK}" stroke-width="1.1"/>`, // the mouth, open a little
    `<path d="M6.6 14.3l.5 1.7.6-1.4z" fill="#fffaf0" stroke="${DARK}" stroke-width=".25"/>`, // the fang
    knot(11.4, 11.4), `<path d="M10 10.1q1.4-.9 2.9-.1" stroke="${DARK}" stroke-width=".5"/>`, knot(4.3, 12.4, 0.35),
    running("M3.2 12.2Q6.6 9.4 10.6 8.8M4.6 16.8q4.4 1.2 8.6 2.4"),
  ].join("");
}

/** A chart folded in three: each panel a band of its own, the middle one in cream, so the folds show by the thread. */
function chart(rnd: () => number): string {
  const panel = (x: number, y0: number, y1: number) => satin(line([x, y0], [x, y1]), () => 6, rnd, 0.35, 0.6);
  return [
    sew(panel(5.4, 5.6, 18.6), ...GOLD), sew(panel(12, 3.6, 20.4), ...CREAM), sew(panel(18.6, 5.6, 18.6), ...GOLD),
    running("M4.4 16.4q2.6-3.4 5.8-2.2t4-3.6 4.6-1.6", 0.6), `<path d="M17.2 6.6l2.4 2.4m0-2.4-2.4 2.4" stroke="${DARK}" stroke-width=".8"/>`,
  ].join("");
}

/** A shield parted down the middle, each half laid its own way, a border round it and a chevron across. */
function shield(rnd: () => number): string {
  const half = (t: number) => { const y = 3.4 + t * 17; return y < 11 ? 6.6 : 6.6 * Math.sqrt(Math.max(0.02, 1 - ((y - 11) / 10.4) ** 2)); };
  const left = satin((t) => [12 - half(t) / 2 - 0.3, 3.4 + t * 17], half, rnd, 0.6, 0.6);
  const right = satin((t) => [12 + half(t) / 2 + 0.3, 3.4 + t * 17], half, rnd, -0.6, 0.6);
  const rim = [cubic([12, 2.4], [15, 3.4], [17.6, 3.6], [19.8, 3.6]), cubic([19.8, 3.6], [20.2, 12], [17.4, 18.4], [12, 21.8]),
    cubic([12, 21.8], [6.6, 18.4], [3.8, 12], [4.2, 3.6]), cubic([4.2, 3.6], [6.4, 3.6], [9, 3.4], [12, 2.4])].flatMap((c) => satin(c, () => 1.5, rnd, 0, 0.55));
  return [sew(left, ...GOLD), sew(right, ...CREAM), sew(rim, ...GOLD), `<path d="M7 14.6 12 9.8l5 4.8" stroke="${DARK}" stroke-width="1.3" stroke-linejoin="round"/>`, knot(12, 6.2, 0.75)].join("");
}

/** A quill: the vane two bands of barbs leaning out from the shaft, the shaft in cream, the nib inked. */
function quill(rnd: () => number): string {
  const spine = cubic([20.6, 3], [15, 5.4], [10, 10.6], [6.4, 18]);
  const off = (dx: number, dy: number): Curve => (t) => { const p = spine(t * 0.82); return [p[0] + dx, p[1] + dy]; };
  const vane = (t: number) => 3.4 * Math.sin(Math.min(1, t * 1.15) * Math.PI) + 0.3;
  return [
    sew(satin(off(-1.2, -1.2), vane, rnd, 0.9, 0.62), ...GOLD), sew(satin(off(1.2, 1.2), vane, rnd, -0.9, 0.62), ...GOLD),
    sew(satin(spine, (t) => 1.1 - t * 0.5, rnd, 0, 0.5), ...CREAM), `<path d="M6.4 18 4.6 21.2" stroke="${DARK}" stroke-width="1.1"/>`,
  ].join("");
}

/** A signpost, for the Guides: a cream post, two gold boards pointing opposite ways, their tips inked. */
function signpost(rnd: () => number): string {
  return [
    sew(satin(line([12, 3.4], [12, 21.4]), () => 1.6, rnd, 0, 0.55), ...CREAM),
    sew(satin(line([5.4, 7.4], [18.2, 7.4]), () => 3.4, rnd, 0.5, 0.6), ...GOLD), sew(satin(line([5.8, 13.6], [18.6, 13.6]), () => 3.4, rnd, -0.5, 0.6), ...GOLD),
    `<path d="M18.2 5.7 20.2 7.4 18.2 9.1M5.8 11.9 3.8 13.6 5.8 15.3" stroke="${DARK}" stroke-width="1" stroke-linejoin="round"/>`, knot(12, 3.4, 0.75),
  ].join("");
}

/** An open book for the Journal: two gold leaves either side of a cream spine, lines inked across them. */
function journal(rnd: () => number): string {
  return [
    sew(satin(line([7, 5.4], [7, 18.8]), () => 8.4, rnd, 0.4, 0.6), ...GOLD), sew(satin(line([17, 5.4], [17, 18.8]), () => 8.4, rnd, -0.4, 0.6), ...GOLD),
    sew(satin(line([12, 4.6], [12, 20.6]), () => 1.8, rnd, 0, 0.55), ...CREAM), running("M4.4 9h5.4M4.4 12h5.4M4.4 15h3.6M14.4 9h5.2M14.4 12h5.2", 0.6),
  ].join("");
}
/** A sign in its ring for Binding: the ring in gold, the triangle in cream. */
function sign(rnd: () => number): string {
  const round: Curve = (t) => [12 + 9 * Math.cos(t * Math.PI * 2), 12 + 9 * Math.sin(t * Math.PI * 2)];
  const tri = ([[[12, 5.4], [17.6, 15.6]], [[17.6, 15.6], [6.4, 15.6]], [[6.4, 15.6], [12, 5.4]]] as [P, P][]).flatMap(([a, b]) => satin(line(a, b), () => 1.7, rnd, 0, 0.5));
  return [sew(satin(round, () => 2.4, rnd, 0.2, 0.55), ...GOLD), sew(tri, ...CREAM), knot(12, 12.4, 1)].join("");
}
/** A cog for Settings, eight gold teeth round a cream hub. */
function cog(rnd: () => number): string {
  const round = (r: number): Curve => (t) => [12 + r * Math.cos(t * Math.PI * 2), 12 + r * Math.sin(t * Math.PI * 2)];
  const teeth = Array.from({ length: 8 }, (_, i) => { const a = (i / 8) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a); return satin(line([12 + 6.6 * c, 12 + 6.6 * s], [12 + 10.4 * c, 12 + 10.4 * s]), () => 3, rnd, 0, 0.55); }).flat();
  return [sew(teeth, ...GOLD), sew(satin(round(5.6), () => 3, rnd, 0.2, 0.55), ...GOLD), sew(satin(round(2.2), () => 1.7, rnd, 0, 0.5), ...CREAM)].join("");
}

const SEWN = { journal, binding: sign, settings: cog, bestiary: beast, regions: chart, factions: shield, lineup: quill, guides: signpost } as const;
export type Emblem = keyof typeof SEWN;
const urls = new Map<Emblem, string>();
/** The ribbon's emblem as a CSS url(), sewn once and kept. */
export function stitchUrl(tab: Emblem): string {
  let u = urls.get(tab);
  if (!u) urls.set(tab, (u = `url('data:image/svg+xml,${encodeURIComponent(wrap(SEWN[tab](mulberry32(tab.length * 7919))))}')`));
  return u;
}
