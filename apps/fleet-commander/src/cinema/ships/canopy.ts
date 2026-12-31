// The navy's two wedges, as the owner put it: a sandwich, armoured like a turtle tank. The pods come first (engines,
// power, crew, supplies), parked in rows. A frame of posts and beams goes up round them. Then the wedge is laid on, above
// and below: big armour panels standing off the pods on the frame, like solar panels over a parking lot. The outline, the
// tower, the fins and the long guns are the ones these ships always had (`view/sheets.ts`). Metres, the hull's own frame.
import { type Kit, type P, type Plating, type Quad, away, push, sub4 } from "./kit.ts";
import { beam, bridge, drive, hangar, mast, radiator, rib } from "./parts.ts";
import { LIFT, WEDGES, type Wedge, type WedgeKind, wedge } from "./specs.ts";

const BIG: Plating = { size: [150, 72], thick: [0.9, 2.8], gap: 0.4, bevel: 0.4, open: 0.006 };
const MID: Plating = { size: [92, 40], thick: [0.7, 2], gap: 0.32, bevel: 0.32, open: 0.008 };
const SMALL: Plating = { size: [46, 22], thick: [0.5, 1.5], gap: 0.25, bevel: 0.25, open: 0.01 };
/** How far along the last panels the cap over her nose begins. */
const CAP = 0.38;

/** One armour panel, laid from `q` (its weather side) down to `low`: plated outside, bare and ribbed on the side that faces the pods. `trim`: a stripe along its outer edge. */
function panel(k: Kit, w: Wedge, q: Quad, under: Quad, trim: boolean) {
  const mid: P = [(q[0][0] + q[2][0]) / 2, (q[0][1] + q[2][1] + under[0][1] + under[2][1]) / 4, (q[0][2] + q[2][2]) / 2], size = w.s > 0.7 ? BIG : MID;
  if (trim) { k.lay(away(sub4(q, 0, 1, 0, 0.8), mid), size); k.lay(away(sub4(q, 0, 1, 0.8, 1), mid), { ...SMALL, size: [120, 40], coat: "band" }); } else k.lay(away(q, mid), size);
  for (let e = 0; e < 4; e++) { const g = (e + 1) % 4, a = q[e]!, b = q[g]!; if (Math.hypot(a[0] - b[0], a[2] - b[2]) < 6) continue; k.lay(away([a, b, under[g]!, under[e]!], mid), { ...SMALL, size: [120, w.thick * 1.2], open: 0 }); }
  k.under(0.6, () => k.works(away(under, mid), 0.12, 7 * w.s, 46 * w.s));
}

/** The canopy, one side of the ship: panels whose joints sweep back like an arrowhead, thick at her spine and thin as a blade at her edge. */
function canopy(k: Kit, w: Wedge, up: 1 | -1) {
  const { stations: xs, rows: ts } = w;
  k.both(() => {
    for (let i = 0; i + 1 < xs.length; i++) {
      const prow = i + 2 === xs.length, wide = w.half(xs[i]!), gx = (6 * w.s) / (xs[i + 1]! - xs[i]!), cuts = prow || wide < 260 * w.s ? [0, 1] : ts;
      for (let j = 0; j + 1 < cuts.length; j++) {
        const t0 = cuts[j]!, t1 = cuts[j + 1]!, gt = (6 * w.s) / (wide * (t1 - t0)), quad = (in_: 0 | 1): Quad => sub4([w.on(i, t0, up, in_), w.on(i + 1, t0, up, in_), w.on(i + 1, t1, up, in_), w.on(i, t1, up, in_)], gx, prow ? CAP + 0.05 : 1 - gx, j ? gt : gt * 0.7, 1);
        panel(k, w, quad(1), quad(0), j + 2 === cuts.length);
      }
    }
  });
}

/** The beams that carry a canopy: one under every joint between panels, across her and along her. */
function beams(k: Kit, w: Wedge, up: 1 | -1) {
  const { stations: xs, rows: ts } = w, deep = 14 * w.s, at = (i: number, t: number): P => { const p = w.on(i, t, up, 0); return [p[0], p[1] - (up > 0 ? 1 : -deep - 1), p[2]]; };
  k.both(() => {
    for (let i = 0; i + 1 < xs.length; i++) beam(k, at(i, 0), at(i, 0.94), 16 * w.s, deep);
    for (const t of [...ts.slice(1, -1), 0.93]) for (let i = 0; i + 2 < xs.length; i++) beam(k, at(i, t), at(i + 1, t), 12 * w.s, deep);
  });
}

/** Her bow, ahead of the last pod: the two canopies close on one solid blade of armour, drawn out to a point, with a cap of blue over the end of it. */
function prow(k: Kit, w: Wedge) {
  const n = w.stations.length - 2, x0 = w.stations[n]!, x1 = w.stations[n + 1]!, tip = x1 - 16 * w.s, mid: P = [x0 + (x1 - x0) * 0.4, 0, 0], t0 = w.gap(x0) + 1, h1 = w.gap(tip), g = 6 * w.s;
  k.both(() => {
    k.lay(away([[x0, -t0, w.half(x0) * 0.975], [tip, -h1, w.half(tip)], [tip, h1, w.half(tip)], [x0, t0, w.half(x0) * 0.975]], mid), { ...MID, open: 0 });
    // The cap follows the panels it lies on, a hand's breadth proud of them, and closes over their edges.
    const lid = (up: 1 | -1) => { const [a, b, c, d] = sub4([w.on(n, 0, up, 1), w.on(n + 1, 0, up, 1), w.on(n + 1, 1, up, 1), w.on(n, 1, up, 1)], CAP, 1, 0, 1), out = (p: P, x: number, z: number): P => [p[0] + x, p[1] + up * g, p[2] + z]; return [out(a, 0, 0), [b[0] + 2 * g, b[1] * 0.6, 0], [c[0] + 2 * g, c[1] * 0.6, g * 0.6], out(d, 0, g)] as const; };
    const top = lid(1), low = lid(-1), blue: Plating = { ...SMALL, size: [90, 34], coat: "band", open: 0 };
    k.lay(away(top, mid), blue); k.lay(away(low, mid), blue); k.lay(away([low[3], low[2], top[2], top[3]], mid), blue); k.quad("dark", away([low[1], low[2], top[2], top[1]], mid));
    for (const a of [top, low]) k.quad("dark", away([a[0], a[3], [a[3][0], a[3][1] * 0.8, a[3][2] - g], [a[0][0], a[0][1] * 0.8, 0]], [x1, 0, 0]));
  });
  k.under(0.6, () => k.works(away([[x0, -t0, -w.half(x0) * 0.97], [x0, -t0, w.half(x0) * 0.97], [x0, t0, w.half(x0) * 0.97], [x0, t0, -w.half(x0) * 0.97]], mid), 0.8, 12 * w.s, 22 * w.s));
}

/** The posts. The outer row are blades raked the way her fins are; the ones inside stand upright. Each is welded to a shoe on both canopies. */
function posts(k: Kit, w: Wedge) {
  k.both(() => {
    for (let i = 0; i + 2 < w.stations.length; i++) for (const t of w.rows.slice(1)) {
      const edge = t === 1, e = edge ? 0.925 : t, a = w.on(i, e, 1, 0), b = w.on(i, e, -1, 0), z = a[2], x = a[0] + (i ? 0 : 60 * w.s); if (z < 60 * w.s) continue;
      const y1 = a[1] - 13 * w.s, y0 = b[1] + 13 * w.s, lean = edge ? (y1 - y0) * 0.36 : 0;
      if (edge) beam(k, [x + lean, y0, z], [x - lean, y1, z], 13 * w.s, 34 * w.s); else k.block("armour", x, (y0 + y1) / 2, z, 20 * w.s, y1 - y0, 16 * w.s, 1.4 * w.s);
      for (const [y, s] of [[y1, -1], [y0, 1]] as const) k.block("dark", x + s * lean + (edge ? 14 * w.s : 0), y, z, (edge ? 74 : 40) * w.s, 7 * w.s, 26 * w.s, 1);
    }
    const rail = (x: number) => Math.min(w.tall * 0.52, w.gap(x) * 0.7);
    // The floor of the lot: rails the pods are clamped to, right round under the outer row.
    for (let i = 0; i + 2 < w.stations.length; i++) for (const inset of [0.9, 0.68]) { const a = w.stations[i]!, b = w.stations[i + 1]!; beam(k, [a, -rail(a), w.half(a) * inset], [b, -rail(b), w.half(b) * inset], 14 * w.s, 11 * w.s); }
  });
}

type Pod = "power" | "crew" | "supply" | "arms";
/** One pod, its middle at 0, its length along x: `l` long, `h` tall, `d` deep. Its clamps go round it near each end. */
function parked(k: Kit, w: Wedge, kind: Pod, l: number, h: number, d: number) {
  const g = w.s, cut = h * 0.16, box = (a: number, b: number, grow = 0) => [rib(a, 0, 0, d + grow, h + grow, cut, cut), rib(b, 0, 0, d + grow, h + grow, cut, cut)];
  const ends = (coat: "armour" | "dark" | "band") => { for (const s of [1, -1]) k.lay(away([[s * l / 2, -h / 2 + cut, -d / 2 + cut], [s * l / 2, -h / 2 + cut, d / 2 - cut], [s * l / 2, h / 2 - cut, d / 2 - cut], [s * l / 2, h / 2 - cut, -d / 2 + cut]], [0, 0, 0]), { ...SMALL, coat }); };
  if (kind === "supply") {
    // Boxes in a rack, or a pair of long tanks.
    if (k.r() < 0.34) for (const z of [-0.26, 0.26]) { const r = Math.min(h * 0.42, d * 0.23); k.lathe("armour", [-l / 2 + 6 * g, 0, z * d], [1, 0, 0], [[0, 0], [r * 0.3, r * 0.75], [r * 0.8, r], [l - r * 0.8 - 12 * g, r], [l - r * 0.3 - 12 * g, r * 0.75], [l - 12 * g, 0]], 32); for (const t of [0.2, 0.5, 0.8]) k.lathe("band", [-l / 2 + l * t - 5 * g, 0, z * d], [1, 0, 0], [[0, r], [0, r * 1.05], [10 * g, r * 1.05], [10 * g, r]], 32); }
    else { const n = Math.max(2, Math.round(l / (68 * g))); for (let i = 0; i < n; i++) for (const y of [-1, 1]) { const x = ((i + 0.5) / n - 0.5) * l, c = k.r(); if (c > 0.93) continue; const bl = (l / n) * 0.46, bh = h * 0.235; const q = (s: number): Quad => away([[x - bl, y * h * 0.25 - bh, s * d / 2], [x + bl, y * h * 0.25 - bh, s * d / 2], [x + bl, y * h * 0.25 + bh, s * d / 2], [x - bl, y * h * 0.25 + bh, s * d / 2]], [x, 0, 0]); k.block("dark", x, y * h * 0.25, 0, bl * 2, bh * 2, d - 2, 1); for (const s of [1, -1]) k.lay(q(s), { ...SMALL, coat: c < 0.3 ? "band" : c < 0.5 ? "haze" : c < 0.6 ? "primer" : "armour" }); } }
    for (const s of [1, 0, -1]) k.block("dark", s * (l / 2 - 5 * g), 0, 0, 7 * g, h * 1.04, d * 1.03, 1);
    return;
  }
  k.hull(box(-l / 2, l / 2), (q, _, j) => {
    const side = j === 2 || j === 6; if (!side) return k.lay(q, j % 2 ? SMALL : MID);
    if (kind === "crew") { const deep = 6 * g; k.lay(sub4(q, 0, 1, 0, 0.16), SMALL); k.lay(sub4(q, 0, 1, 0.84, 1), SMALL); const wall = k.well(sub4(q, 0, 1, 0.16, 0.84), deep); k.lay(wall, { ...SMALL, thick: [0.3, 0.8] }); k.ports(push(wall, 1), Math.max(3, Math.round((h * 0.68) / 13)), 2.3); }
    else if (kind === "power") radiator(k, q, Math.max(4, Math.round(l / (32 * g))), 0.55);
    else { k.lay(sub4(q, 0, 1, 0, 0.3), SMALL); k.lay(sub4(q, 0, 1, 0.7, 1), SMALL); k.under(0.8, () => k.works(sub4(q, 0, 1, 0.3, 0.7), 0.9, 9 * g, 18 * g)); }
  }, false);
  ends(kind === "arms" ? "band" : "armour");
  for (const s of [1, -1]) k.hull(box(s * l * 0.3 - 9 * g, s * l * 0.3 + 9 * g, 9 * g), (q) => k.lay(q, { ...SMALL, coat: "band" }));
}

/** The lot: pods parked nose to tail in rows between the posts, and the spine down the middle that feeds them. */
function lot(k: Kit, w: Wedge) {
  const xs = w.stations, h = w.tall;
  k.both(() => {
    for (let i = 0; i + 2 < xs.length; i++) {
      const a = xs[i]!, b = xs[i + 1]!, za = w.half(a), zb = w.half(b), run = Math.hypot(b - a, zb - za), yaw = -Math.atan2(zb - za, b - a), kind = w.cargo[i]; if (!kind) continue;
      const d = 170 * w.s, tight = Math.min(1, (2 * w.gap(b)) / (2 * w.gap(xs[0]!))), tall = h * tight;
      for (let row = 0; row < 3; row++) { const z = (za + zb) / 2 - (120 + row * 215) * w.s; if (z < (row ? 210 : 90) * w.s) break; k.at((a + b) / 2, 0, z, () => k.under(row ? 0.5 : 0.9, () => parked(k, w, kind, run - 66 * w.s, tall, d)), [0, yaw, 0]); }
    }
  });
  // The spine: one long armoured duct with the plant in it, and lamps along the walk on each side.
  const from = w.block + 6, to = xs[xs.length - 3]!, half = 88 * w.s;
  k.under(0.6, () => k.hull([rib(from, 0, 0, half * 2, h * 1.05, 14 * w.s, 14 * w.s), rib(to, 0, 0, half * 1.2, w.gap(to) * 1.3, 10 * w.s, 10 * w.s)], (q, _, j) => (j % 2 ? k.lay(q, SMALL) : k.works(q, 0.85, 12 * w.s, 26 * w.s))));
  for (let i = 0; i < 26; i++) { const x = from + ((to - from) * (i + 0.5)) / 26; for (const s of [1, -1]) k.lamp(x, h * 0.3, s * (half + 14 * w.s), 2.6 * w.s); }
}

/** The engine block: one unit slid in at the stern between the two canopies, wider at its front, with the great bells in it. */
function engines(k: Kit, w: Wedge) {
  const x0 = w.stern, x1 = w.block, z = w.wide, h = w.gap(x1) * 0.93, mid: P = [(x0 + x1) / 2, 0, 0], cut = 24 * w.s;
  k.hot(0.12, () => {
    k.hull([rib(x0, 0, 0, 2 * z, 2 * h, cut, cut), rib(x1, 0, 0, 2.6 * z, 2 * h, cut, cut)], (q, _, j) => { k.lay(q, j % 2 ? SMALL : MID); if (j === 2 || j === 6) radiator(k, push(sub4(q, 0.06, 0.94, 0.12, 0.88), 4 * w.s), 9, 0.6); });
    const back = away([[x0 - 1, -h, -z + cut], [x0 - 1, -h, z - cut], [x0 - 1, h, z - cut], [x0 - 1, h, -z + cut]], mid); k.under(0.75, () => k.works(back, 0.85, 14 * w.s, 24 * w.s));
    for (const y of [1, -1]) beam(k, [x0 - 6, y * h * 0.96 + 8 * w.s, -z], [x0 - 6, y * h * 0.96 + 8 * w.s, z], 20 * w.s, 16 * w.s);
  });
  for (const [bz, r] of w.bells) { k.lathe("armour", [x0, 0, bz], [-1, 0, 0], [[0, r * 1.24], [9 * w.s, r * 1.2], [14 * w.s, r * 1.1], [14 * w.s, r * 0.95], [2, r * 0.9]], 48, { ao: [0.6, 0.9, 1, 0.8, 0.3] }); drive(k, x0 - 4, 0, bz, r); }
}

/** A storey of the tower: an arrowhead like the ship herself, its bow drawn out low and narrow, its walls leaning well in, one thin line of lit decks sunk round it. */
function storey(k: Kit, x: number, y: number, l: number, w: number, h: number, skirt: number, s: number) {
  const ring = (at: number, g: number): P[] => { const a = x - l / 2 + g * 0.7, m = x + l * 0.02 - g * 0.5, f = x + l / 2 - g * 4, wide = w / 2 - g, tip = w * 0.13 - g * 0.1; return [[a, at, -wide], [m, at, -wide], [f, at, -tip], [f, at, tip], [m, at, wide], [a, at, wide]]; };
  const lean = h * 0.45, a = ring(y - skirt, -skirt * 0.2), b = ring(y, 0), c = ring(y + h, lean), mid: P = [x, y, 0];
  for (let i = 0; i < 6; i++) {
    const j = (i + 1) % 6; k.lay(away([a[i]!, a[j]!, b[j]!, b[i]!], mid), MID); const q = away([b[i]!, b[j]!, c[j]!, c[i]!], mid);
    k.lay(sub4(q, 0, 1, 0, 0.42), MID); k.lay(sub4(q, 0, 1, 0.72, 1), { ...MID, coat: "band" }); const wall = k.well(sub4(q, 0, 1, 0.42, 0.72), 4 * s); k.lay(wall, { ...SMALL, thick: [0.3, 0.8], coat: "dark" }); k.ports(push(wall, 0.9), 2, 2.2);
  }
  k.lay(away([c[0]!, c[1]!, c[4]!, c[5]!], mid), MID); k.lay(away([c[1]!, c[2]!, c[3]!, c[4]!], mid), MID);
}

/** A command fin: a thin swept blade on the deck, leaning out by `cant`, lit in one line near its top. */
function fin(k: Kit, w: Wedge, [x1, x0]: readonly [number, number], tall: number, sweep: number, thick: number, z: number, cant: number) {
  const y = w.deck(x1, z), low = y - 40 * w.s, tip1 = x1 - sweep, tip0 = x0 - sweep * 0.16, out = z + tall * cant, mid: P = [(x0 + x1) / 2, y + tall / 2, (z + out) / 2];
  // Diamond in section: thickest a third of the way back, sharp at both edges.
  const root = (x: number, t: number): P => [x, low, z + t], tip = (x: number, t: number): P => [x, y + tall, out + t], ridge = 0.38, rx = x1 + (x0 - x1) * ridge, tx = tip1 + (tip0 - tip1) * ridge, sharp = thick * 0.08, a = thick / 2, b = thick * 0.2;
  for (const s of [1, -1]) for (const [p0, p1, p2, p3] of [[root(rx, s * a), root(x1, s * sharp), tip(tip1, s * sharp), tip(tx, s * b)], [root(x0, s * sharp), root(rx, s * a), tip(tx, s * b), tip(tip0, s * sharp)]] as const) {
    const q = away([p0, p1, p2, p3], mid); k.lay(sub4(q, 0, 1, 0, 0.7), MID); const wall = k.well(sub4(q, 0.04, 0.96, 0.7, 0.77), 1.5 * w.s); k.lay(wall, { ...SMALL, thick: [0.2, 0.5], coat: "dark" }); k.ports(push(wall, 0.9), 1, 2.2); k.lay(sub4(q, 0, 1, 0.77, 1), { ...MID, coat: "band" });
  }
  for (const [p, q] of [[root(x1, 0), tip(tip1, 0)], [root(x0, 0), tip(tip0, 0)]] as const) k.tube("armour", p, q, thick * 0.1, thick * 0.1, 8);
  k.quad("armour", away([tip(tip1, sharp), tip(tx, b), tip(tip0, sharp), tip(tx, -b)], mid));
  k.lamp(tip0 + 8 * w.s, y + tall + 4 * w.s, out, 4 * w.s);
}

/** One long gun, its bore along x: square armoured sleeves end to end, slimmer toward the mouth, with finned coils showing dark in the joints, and a blunt square mouth. */
function longgun(k: Kit, to: number, y: number, z: number, r: number) {
  const n = 7, big = (t: number) => r * (1.14 - 0.3 * t), box = (x: number, h: number) => rib(x, y, z, h * 2, h * 2, h * 0.36, h * 0.36), end = to - r * 3.4;
  k.block("dark", to / 2, y, z, to - r, r * 1.3, r * 1.3);
  for (let i = 0; i < n; i++) {
    const a = (i / n) * end + r * 1.1, b = ((i + 1) / n) * end - r * 1.1, h = big(i / n);
    k.hull([box(a, h * 0.9), box(a + r * 0.5, h), box(b - r * 0.5, h * 0.97), box(b, h * 0.87)], (q, _, j) => k.lay(q, j % 2 ? { ...SMALL, open: 0 } : { ...SMALL, size: [90, 40] }));
    for (let m = 0; m < 5; m++) k.hot(0.25, () => k.block(m % 2 ? "metal" : "dark", b + r * (0.35 + m * 0.37), y, z, r * 0.17, h * 1.7, h * 1.7, r * 0.04));
  }
  // The mouth: a square block with the bore sunk in it and two slots cut through its cheeks.
  const h = big(1) * 1.16; k.hot(0.5, () => { k.hull([box(end + r * 0.6, h * 0.92), box(end + r, h), box(to - r * 0.3, h), box(to, h * 0.9)], (q, _, j) => k.lay(q, { ...SMALL, open: 0, coat: j % 2 ? "dark" : "metal" })); for (const s of [1, -1]) for (const t of [0.4, 0.65]) k.block("dark", end + (to - end) * t, y, z + s * h, r * 0.3, h * 1.1, r * 0.08); });
  k.quad("dark", [[to + 0.6, y - h * 0.5, z + h * 0.5], [to + 0.6, y - h * 0.5, z - h * 0.5], [to + 0.6, y + h * 0.5, z - h * 0.5], [to + 0.6, y + h * 0.5, z + h * 0.5]], { ao: [0.05, 0.05, 0.05, 0.05] });
}

/** What stands on the upper canopy: the long guns let into a low spine down her middle, the tower or the fin, her masts. */
function topside(k: Kit, w: Wedge, kind: WedgeKind) {
  const g = w.guns, y0 = w.deck(g.from, 0), y1 = w.deck(g.to, 0), tilt = Math.atan2(y1 - y0, g.to - g.from), long = Math.hypot(g.to - g.from, y1 - y0), r = g.r;
  k.at(g.from, y0, 0, () => {
    for (const z of g.z ? [g.z, -g.z] : [0]) longgun(k, long, r * LIFT, z, r);
    // The spine: a cheek of armour down each side of the guns, as high as they are aft and gone before the mouth.
    k.both(() => {
      const in0 = g.z + r * 1.5, in1 = g.z + r * 1.25, end = long * 0.8, top = r * 2.1, low = -r * 1.2, mid: P = [long * 0.4, -r * 4, in0 + r];
      k.lay(away([[0, low, in0 + r * 4.4], [end, low, in1 + r * 0.7], [end, r * 0.25, in1 + r * 0.3], [0, top, in0 + r * 1.3]], mid), MID);
      k.lay(away([[0, top, in0], [end, r * 0.25, in1], [end, r * 0.25, in1 + r * 0.3], [0, top, in0 + r * 1.3]], mid), { ...SMALL, coat: "band" });
      k.lay(away([[0, low, in0], [end, low, in1], [end, r * 0.25, in1], [0, top, in0]], [long * 0.4, 0, in0 + r * 9]), { ...SMALL, coat: "dark" });
    });
    k.block("dark", long * 0.39, r * 0.1, 0, long * 0.78, r * 0.9, g.z * 2 + r * 2.2, w.s);
    if (g.z) k.block("armour", long * 0.4, r * 0.95, 0, long * 0.8, r * 0.9, g.z * 2 - r * 3.2, 2 * w.s);
  }, [0, 0, tilt]);
  if (kind === "dreadnought") {
    let y = w.deck(-850, 0) + 2; const tiers = [[-830, 1240, 500, 62, 90], [-960, 860, 344, 56, 6], [-1060, 560, 224, 52, 6]] as const;
    for (const [x, l, wide, h, skirt] of tiers) { storey(k, x, y, l, wide, h, skirt, w.s); y += h; }
    bridge(k, -1130, y, 0, 250, 50, 136); mast(k, -1200, y, 52, 120); mast(k, -1230, y, -46, 90);
    k.both(() => fin(k, w, [-1180, -1680], 290, 330, 34, 470, 0.2));
  } else { fin(k, w, [-330, -710], 165, 250, 20, 0, 0); bridge(k, -290, w.deck(-290, 0) - 4, 0, 130, 32, 78); mast(k, -540, w.deck(-540, 90) - 4, 92, 62); }
}

/** What hangs under the lower one: the hangar's mouth, and the drum of tubes her craft are dropped from. */
function belly(k: Kit, w: Wedge) {
  // The hangar is a shallow lit box hung on the lower canopy, its walls raked out to it.
  const { from, to, wide } = w.hangar, y = -w.keel(from, 0) - 26 * w.s, up = 44 * w.s, q = away([[to, y, -wide / 2], [from, y, -wide / 2], [from, y, wide / 2], [to, y, wide / 2]], [(from + to) / 2, 0, 0]), out = (p: P): P => [p[0] + (p[0] === from ? 110 : -60) * w.s, y + up, p[2] * 1.3];
  hangar(k, q, 22 * w.s); for (let e = 0; e < 4; e++) { const a = q[e]!, b = q[(e + 1) % 4]!; k.lay(away([a, b, out(b), out(a)], [(from + to) / 2, y + up, 0]), MID); }
  const { x, r, holes, bore } = w.drum, d = -w.keel(x, 0) - 10 * w.s;
  k.lathe("armour", [x, d + 60 * w.s, 0], [0, -1, 0], [[0, r], [50 * w.s, r], [60 * w.s, r * 0.95], [60 * w.s, 0]], 64);
  for (const [n, far] of holes) for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, at: P = [x + Math.cos(a) * far, d - 1, Math.sin(a) * far]; k.lathe("dark", at, [0, -1, 0], [[0, bore * 0.9], [5 * w.s, bore * 0.9], [5 * w.s, bore * 0.7]], 28); k.quad("dark", away([[at[0] - bore * 0.6, d - 3, at[2] - bore * 0.6], [at[0] + bore * 0.6, d - 3, at[2] - bore * 0.6], [at[0] + bore * 0.6, d - 3, at[2] + bore * 0.6], [at[0] - bore * 0.6, d - 3, at[2] + bore * 0.6]], [x, 0, 0]), { ao: [0.1, 0.1, 0.1, 0.1] }); }
}

/** The whole ship. `show` leaves parts off, to picture how she goes together: her pods, the frame, the panels. `lift`: the canopies raised off her by so many metres. */
export function canopied(k: Kit, kind: WedgeKind, show: { frame?: boolean; panels?: boolean; lift?: number } = {}) {
  const w = wedge(WEDGES[kind]), { frame = true, panels = true, lift = 0 } = show;
  engines(k, w); lot(k, w); if (frame) posts(k, w); if (frame && !lift) { beams(k, w, 1); beams(k, w, -1); }
  if (panels) { k.at(0, lift, 0, () => { canopy(k, w, 1); if (lift) beams(k, w, 1); topside(k, w, kind); }); k.at(0, -lift, 0, () => { canopy(k, w, -1); if (lift) beams(k, w, -1); belly(k, w); }); prow(k, w); }
}
