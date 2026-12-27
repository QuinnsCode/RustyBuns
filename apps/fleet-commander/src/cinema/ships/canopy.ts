// The navy's two wedges, as the owner put it: a sandwich, armoured like a turtle tank. The pods come first (engines,
// power, crew, supplies), parked in rows. A frame of posts and beams goes up round them. Then the wedge is laid on, above
// and below: big armour panels standing off the pods on the frame, like solar panels over a parking lot. The outline, the
// tower, the fins and the long guns are the ones these ships always had (`view/sheets.ts`). Metres, the hull's own frame.
import { type Kit, type P, type Plating, type Quad, away, push, sub4 } from "./kit.ts";
import { beam, bridge, drive, hangar, lance, mast, radiator, rib } from "./parts.ts";
import { WEDGES, type Wedge, type WedgeKind, wedge } from "./specs.ts";

const BIG: Plating = { size: [150, 72], thick: [0.9, 2.8], gap: 0.4, bevel: 0.4, open: 0.006 };
const MID: Plating = { size: [92, 40], thick: [0.7, 2], gap: 0.32, bevel: 0.32, open: 0.008 };
const SMALL: Plating = { size: [46, 22], thick: [0.5, 1.5], gap: 0.25, bevel: 0.25, open: 0.01 };
const drop = (q: Quad, h: number): Quad => [[q[0][0], q[0][1] + h, q[0][2]], [q[1][0], q[1][1] + h, q[1][2]], [q[2][0], q[2][1] + h, q[2][2]], [q[3][0], q[3][1] + h, q[3][2]]];

/** One armour panel: plated on its weather side, bare and ribbed on the side that faces the pods. */
function panel(k: Kit, w: Wedge, q: Quad, up: 1 | -1, blue: boolean) {
  const mid: P = [(q[0][0] + q[2][0]) / 2, ((q[0][1] + q[2][1]) / 2) - up * w.thick / 2, (q[0][2] + q[2][2]) / 2], top = away(q, mid), low = drop(top, -up * w.thick), size = w.s > 0.7 ? BIG : MID;
  k.plates(top, blue ? { ...size, coat: "band" } : size);
  for (let e = 0; e < 4; e++) { const g = (e + 1) % 4, a = top[e]!, b = top[g]!; if (Math.hypot(a[0] - b[0], a[2] - b[2]) < 6) continue; k.plates(away([a, b, low[g]!, low[e]!], mid), { ...SMALL, size: [70, w.thick * 1.2], open: 0 }); }
  k.under(0.6, () => k.works(away([low[0], low[1], low[2], low[3]], mid), 0.12, 7 * w.s, 46 * w.s));
}

/** The canopy, one side of the ship: its panels, and the beams that carry them. `up`: over the pods or under them. */
function canopy(k: Kit, w: Wedge, up: 1 | -1) {
  const { stations: xs, rows: ts } = w, at = (x: number, t: number, in_ = 0): P => [x, up * (w.under(x, t, up) + w.thick - in_), w.half(x) * t];
  k.both(() => {
    for (let i = 0; i + 1 < xs.length; i++) {
      const a = xs[i]!, b = xs[i + 1]!, prow = i + 2 === xs.length, gx = (7 * w.s) / (b - a), wide = Math.max(w.half(a), w.half(b)), cuts = prow || wide < 260 * w.s ? [0, 1] : ts;
      for (let j = 0; j + 1 < cuts.length; j++) {
        const t0 = cuts[j]!, t1 = cuts[j + 1]!, gt = (7 * w.s) / (wide * (t1 - t0)), q: Quad = [at(a, t0), at(b, t0), at(b, t1), at(a, t1)];
        panel(k, w, sub4(q, gx, 1 - gx, j ? gt : gt * 0.7, 1 - gt), up, prow || (i === 0 && j + 2 === cuts.length) || (up > 0 && i === 3 && j === 1));
      }
    }
  });
}

/** The beams that carry a canopy: one under every joint between panels, across her and along her. */
function beams(k: Kit, w: Wedge, up: 1 | -1) {
  const { stations: xs, rows: ts } = w, at = (x: number, t: number, in_ = 0): P => [x, up * (w.under(x, t, up) + w.thick - in_), w.half(x) * t];
  k.both(() => {
    const deep = 17 * w.s, thick = w.thick + 1;
    for (const [i, x] of xs.entries()) if (i + 1 < xs.length) beam(k, up > 0 ? at(x, 0, thick) : at(x, 0, thick + deep), up > 0 ? at(x, 0.985, thick) : at(x, 0.985, thick + deep), 20 * w.s, deep);
    for (const t of [...ts.slice(1, -1), 0.97]) for (let i = 0; i + 2 < xs.length; i++) beam(k, up > 0 ? at(xs[i]!, t, thick) : at(xs[i]!, t, thick + deep), up > 0 ? at(xs[i + 1]!, t, thick) : at(xs[i + 1]!, t, thick + deep), 15 * w.s, deep);
  });
}

/** Her bow, ahead of the last pod: the two canopies come together on one solid block of armour, blunt at the tip. */
function prow(k: Kit, w: Wedge) {
  const x0 = w.stations.at(-2)!, x1 = w.stations.at(-1)!, tip = x1 - 40 * w.s, blunt = w.half(tip), mid: P = [x0 + (x1 - x0) * 0.4, 0, 0], h0 = w.gap(x0), h1 = w.gap(tip), top = h1 + w.thick, t0 = h0 + 1;
  k.both(() => {
    k.plates(away([[x0, -t0, w.half(x0) * 0.985], [tip, -h1, blunt * 0.985], [tip, h1, blunt * 0.985], [x0, t0, w.half(x0) * 0.985]], mid), { ...MID, coat: "band", open: 0 });
    // The cap over the tip, wrapped round both canopies.
    const back = tip - 150 * w.s, b = w.half(back) + 7 * w.s, y0 = w.under(back, 0, 1) + w.thick + 5 * w.s, y1 = w.under(back, 0, -1) + w.thick + 5 * w.s, f = blunt + 5 * w.s, nose = x1 + 6 * w.s;
    k.plates(away([[back, -w.gap(back) - w.thick, b], [nose, -top * 0.7, f * 0.6], [nose, top * 0.7, f * 0.6], [back, w.gap(back) + w.thick, b]], mid), SMALL);
    k.plates(away([[back, y0, 0], [nose, top * 0.7, 0], [nose, top * 0.7, f * 0.6], [back, w.gap(back) + w.thick, b]], mid), SMALL); k.plates(away([[back, -y1, 0], [nose, -top * 0.7, 0], [nose, -top * 0.7, f * 0.6], [back, -w.gap(back) - w.thick, b]], mid), SMALL);
    k.plates(away([[nose, -top * 0.7, 0], [nose, -top * 0.7, f * 0.6], [nose, top * 0.7, f * 0.6], [nose, top * 0.7, 0]], mid), { ...SMALL, coat: "dark" });
  });
  k.under(0.6, () => k.works(away([[x0, -t0, -w.half(x0) * 0.98], [x0, -t0, w.half(x0) * 0.98], [x0, t0, w.half(x0) * 0.98], [x0, t0, -w.half(x0) * 0.98]], mid), 0.8, 12 * w.s, 22 * w.s));
}

/** The posts: each stands on the lower canopy, goes up past the pods and is welded under the upper one, with a foot at each end. */
function posts(k: Kit, w: Wedge) {
  k.both(() => {
    for (const [i, x] of w.stations.entries()) {
      if (i + 2 >= w.stations.length) continue;
      for (const t of w.rows.slice(1)) {
        const e = t === 1 ? 0.955 : t, z = w.half(x) * e; if (z < 60 * w.s) continue;
        const y1 = w.under(x, e, 1) - 14 * w.s, y0 = -w.under(x, e, -1) + 14 * w.s, r = (t === 1 ? 15 : 12) * w.s;
        k.block("armour", x, (y0 + y1) / 2, z, r * 1.9, y1 - y0, r * 1.5, 1.4 * w.s);
        for (const [y, s] of [[y1, -1], [y0, 1]] as const) { k.block("dark", x, y + s * 3 * w.s, z, r * 4.2, 6 * w.s, r * 3.6, 1); k.block("weld", x, y + s * 7.5 * w.s, z, r * 2.8, 4 * w.s, r * 2.3, 1.2); }
        // Braces lean out from the foot of each to the joint, fore and aft.
        const lean = Math.min(70 * w.s, (y1 - y0) * 0.42); if (t === 1) for (const s of [1, -1]) { k.tube("dark", [x + s * lean, y1, z], [x, y1 - lean, z], 4.4 * w.s, 4.4 * w.s, 8); k.tube("dark", [x + s * lean, y0, z], [x, y0 + lean, z], 4.4 * w.s, 4.4 * w.s, 8); }
      }
    }
    // The floor of the lot: rails the pods are clamped to, right round under the outer row.
    for (let i = 0; i + 2 < w.stations.length; i++) for (const inset of [0.93, 0.7]) { const a = w.stations[i]!, b = w.stations[i + 1]!; beam(k, [a, -w.tall * 0.52, w.half(a) * inset], [b, -w.tall * 0.52, w.half(b) * inset], 16 * w.s, 13 * w.s); }
  });
}

type Pod = "power" | "crew" | "supply" | "arms";
/** One pod, its middle at 0, its length along x: `l` long, `h` tall, `d` deep. Its clamps go round it near each end. */
function parked(k: Kit, w: Wedge, kind: Pod, l: number, h: number, d: number) {
  const g = w.s, cut = h * 0.16, box = (a: number, b: number, grow = 0) => [rib(a, 0, 0, d + grow, h + grow, cut, cut), rib(b, 0, 0, d + grow, h + grow, cut, cut)];
  const ends = (coat: "armour" | "dark" | "band") => { for (const s of [1, -1]) k.plates(away([[s * l / 2, -h / 2 + cut, -d / 2 + cut], [s * l / 2, -h / 2 + cut, d / 2 - cut], [s * l / 2, h / 2 - cut, d / 2 - cut], [s * l / 2, h / 2 - cut, -d / 2 + cut]], [0, 0, 0]), { ...SMALL, coat }); };
  if (kind === "supply") {
    // Boxes in a rack, or a pair of long tanks.
    if (k.r() < 0.34) for (const z of [-0.26, 0.26]) { const r = Math.min(h * 0.42, d * 0.23); k.lathe("armour", [-l / 2 + 6 * g, 0, z * d], [1, 0, 0], [[0, 0], [r * 0.3, r * 0.75], [r * 0.8, r], [l - r * 0.8 - 12 * g, r], [l - r * 0.3 - 12 * g, r * 0.75], [l - 12 * g, 0]], 32); for (const t of [0.2, 0.5, 0.8]) k.lathe("band", [-l / 2 + l * t - 5 * g, 0, z * d], [1, 0, 0], [[0, r], [0, r * 1.05], [10 * g, r * 1.05], [10 * g, r]], 32); }
    else { const n = Math.max(2, Math.round(l / (68 * g))); for (let i = 0; i < n; i++) for (const y of [-1, 1]) { const x = ((i + 0.5) / n - 0.5) * l, c = k.r(); if (c > 0.93) continue; const bl = (l / n) * 0.46, bh = h * 0.235; const q = (s: number): Quad => away([[x - bl, y * h * 0.25 - bh, s * d / 2], [x + bl, y * h * 0.25 - bh, s * d / 2], [x + bl, y * h * 0.25 + bh, s * d / 2], [x - bl, y * h * 0.25 + bh, s * d / 2]], [x, 0, 0]); k.block("dark", x, y * h * 0.25, 0, bl * 2, bh * 2, d - 2, 1); for (const s of [1, -1]) k.plates(q(s), { ...SMALL, coat: c < 0.3 ? "band" : c < 0.5 ? "haze" : c < 0.6 ? "primer" : "armour" }); } }
    for (const s of [1, 0, -1]) k.block("dark", s * (l / 2 - 5 * g), 0, 0, 7 * g, h * 1.04, d * 1.03, 1);
    return;
  }
  k.hull(box(-l / 2, l / 2), (q, _, j) => {
    const side = j === 2 || j === 6; if (!side) return k.plates(q, j % 2 ? SMALL : MID);
    if (kind === "crew") { const deep = 6 * g; k.plates(sub4(q, 0, 1, 0, 0.16), SMALL); k.plates(sub4(q, 0, 1, 0.84, 1), SMALL); const wall = k.well(sub4(q, 0, 1, 0.16, 0.84), deep); k.plates(wall, { ...SMALL, thick: [0.3, 0.8] }); k.ports(push(wall, 1), Math.max(3, Math.round((h * 0.68) / 13)), 2.3); }
    else if (kind === "power") radiator(k, q, Math.max(4, Math.round(l / (32 * g))), 0.55);
    else { k.plates(sub4(q, 0, 1, 0, 0.3), SMALL); k.plates(sub4(q, 0, 1, 0.7, 1), SMALL); k.under(0.8, () => k.works(sub4(q, 0, 1, 0.3, 0.7), 0.9, 9 * g, 18 * g)); }
  }, false);
  ends(kind === "arms" ? "band" : "armour");
  for (const s of [1, -1]) k.hull(box(s * l * 0.3 - 9 * g, s * l * 0.3 + 9 * g, 9 * g), (q) => k.plates(q, { ...SMALL, coat: "band" }));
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
  k.under(0.6, () => k.hull([rib(from, 0, 0, half * 2, h * 1.05, 14 * w.s, 14 * w.s), rib(to, 0, 0, half * 1.2, w.gap(to) * 1.3, 10 * w.s, 10 * w.s)], (q, _, j) => (j % 2 ? k.plates(q, SMALL) : k.works(q, 0.85, 12 * w.s, 26 * w.s))));
  for (let i = 0; i < 26; i++) { const x = from + ((to - from) * (i + 0.5)) / 26; for (const s of [1, -1]) k.lamp(x, h * 0.3, s * (half + 14 * w.s), 2.6 * w.s); }
}

/** The engine block: one unit slid in at the stern between the two canopies, with the great bells in it. */
function engines(k: Kit, w: Wedge) {
  const x0 = w.stern, x1 = w.block, z = w.wide, h = w.gap(x1) * 0.93, mid: P = [(x0 + x1) / 2, 0, 0];
  k.hot(0.12, () => {
    k.hull([rib(x0, 0, 0, 2 * z, 2 * h, 26 * w.s, 26 * w.s), rib(x1, 0, 0, 2 * z, 2 * h, 26 * w.s, 26 * w.s)], (q, _, j) => { k.plates(q, j % 2 ? SMALL : MID); if (j === 2 || j === 6) radiator(k, push(sub4(q, 0.12, 0.88, 0.14, 0.86), 5), 7, 0.6); });
    const back = away([[x0 - 1, -h, -z + 26 * w.s], [x0 - 1, -h, z - 26 * w.s], [x0 - 1, h, z - 26 * w.s], [x0 - 1, h, -z + 26 * w.s]], mid); k.under(0.75, () => k.works(back, 0.85, 14 * w.s, 24 * w.s));
    for (const y of [1, -1]) beam(k, [x0 - 6, y * h * 0.96 + 8 * w.s, -z], [x0 - 6, y * h * 0.96 + 8 * w.s, z], 20 * w.s, 18 * w.s);
  });
  for (const [bz, r] of w.bells) { k.lathe("armour", [x0, 0, bz], [-1, 0, 0], [[0, r * 1.24], [9 * w.s, r * 1.2], [14 * w.s, r * 1.1], [14 * w.s, r * 0.95], [2, r * 0.9]], 48, { ao: [0.6, 0.9, 1, 0.8, 0.3] }); drive(k, x0 - 4, 0, bz, r); }
}

/** A storey of the tower: walls leaning in, lit decks sunk in both flanks, a clean roof. */
function storey(k: Kit, x: number, y: number, l: number, w: number, h: number, skirt: number, s: number) {
  const lean = h * 0.16, ring = (at: number, g: number): P[] => [[x - l / 2 + g * 0.5, at, -w / 2 + g], [x + l / 2 - g * 1.8, at, -w / 2 + g], [x + l / 2 - g * 1.8, at, w / 2 - g], [x - l / 2 + g * 0.5, at, w / 2 - g]], a = ring(y - skirt, 0), b = ring(y, 0), c = ring(y + h, lean), mid: P = [x, y, 0];
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4; k.plates(away([a[i]!, a[j]!, b[j]!, b[i]!], mid), MID); const q = away([b[i]!, b[j]!, c[j]!, c[i]!], mid);
    k.plates(sub4(q, 0, 1, 0, 0.2), MID); k.plates(sub4(q, 0, 1, 0.76, 1), { ...MID, coat: "band" }); const wall = k.well(sub4(q, 0, 1, 0.2, 0.76), 5 * s); k.plates(wall, { ...SMALL, thick: [0.3, 0.8] }); k.ports(push(wall, 0.9), Math.max(2, Math.round((h * 0.56) / 12)), 2);
  }
  k.plates(away([c[0]!, c[1]!, c[2]!, c[3]!], mid), MID);
}

/** A command fin: a swept blade on the deck, lit near its top. */
function fin(k: Kit, w: Wedge, [x1, x0]: readonly [number, number], tall: number, top: number, sweep: number, thick: number, z: number) {
  const y = w.deck(x1, z), low = y - 30 * w.s, back = x0 - sweep * 0.1, at = (x: number, h: number, s: number, t = thick / 2): P => [x, h, z + s * t], tip1 = x1 - sweep, tip0 = Math.min(back, tip1 - top), mid: P = [(x0 + x1) / 2, y + tall / 2, z];
  for (const s of [1, -1]) {
    const q = away([at(x0, low, s), at(x1, low, s), at(tip1, y + tall, s, thick * 0.34), at(tip0, y + tall, s, thick * 0.34)], mid);
    k.plates(sub4(q, 0, 1, 0, 0.62), MID); const wall = k.well(sub4(q, 0, 1, 0.62, 0.8), 3 * w.s); k.plates(wall, { ...SMALL, thick: [0.3, 0.7] }); k.ports(push(wall, 0.9), w.s > 0.7 ? 3 : 2, 2.2); k.plates(sub4(q, 0, 1, 0.8, 1), { ...MID, coat: "band" });
  }
  k.plates(away([at(x1, low, 1), at(x1, low, -1), at(tip1, y + tall, -1, thick * 0.34), at(tip1, y + tall, 1, thick * 0.34)], mid), SMALL); k.plates(away([at(x0, low, 1), at(x0, low, -1), at(tip0, y + tall, -1, thick * 0.34), at(tip0, y + tall, 1, thick * 0.34)], mid), SMALL);
  k.plates(away([at(tip0, y + tall, 1, thick * 0.34), at(tip1, y + tall, 1, thick * 0.34), at(tip1, y + tall, -1, thick * 0.34), at(tip0, y + tall, -1, thick * 0.34)], [mid[0], y, z]), SMALL);
  k.lamp(tip0 + 8 * w.s, y + tall + 5 * w.s, z, 4 * w.s);
}

/** What stands on the upper canopy: the long guns down her middle, the tower or the fin, her masts. */
function topside(k: Kit, w: Wedge, kind: WedgeKind) {
  const g = w.guns, y0 = w.deck(g.from, 0), y1 = w.deck(g.to, 0), tilt = Math.atan2(y1 - y0, g.to - g.from), long = Math.hypot(g.to - g.from, y1 - y0);
  k.at(g.from, y0, 0, () => {
    const bed = g.z ? g.z * 2.3 : g.r * 4.6; k.block("dark", long * 0.41, g.r * 0.2, 0, long * 0.82, g.r * 1.5, bed, 2 * w.s);
    for (const z of g.z ? [g.z, -g.z] : [0]) { lance(k, 0, long, g.r * 2.4, z, g.r); for (let i = 0; i < 9; i++) k.block("armour", long * (0.04 + i * 0.105), g.r * 1.2, z, g.r * 1.5, g.r * 1.7, g.r * 3.1, 1.5 * w.s); k.block("armour", -g.r * 1.2, g.r * 2.1, z, g.r * 5, g.r * 3.6, g.r * 3.6, 3 * w.s); }
  }, [0, 0, tilt]);
  if (kind === "dreadnought") {
    let y = w.deck(-850, 0) + 4; const tiers = [[-850, 1100, 520, 84, 95], [-950, 780, 360, 84, 6], [-1030, 500, 240, 84, 6]] as const;
    for (const [x, l, wide, h, skirt] of tiers) { storey(k, x, y, l, wide, h, skirt, w.s); y += h; }
    bridge(k, -1040, y, 0, 300, 74, 190); mast(k, -1160, y, 60, 150); mast(k, -1200, y, -50, 110);
    k.both(() => fin(k, w, [-1200, -1660], 300, 240, 190, 40, 480));
  } else { fin(k, w, [-330, -700], 158, 220, 140, 26, 0); bridge(k, -300, w.deck(-300, 0) - 4, 0, 130, 42, 92); mast(k, -520, w.deck(-520, 90) - 4, 92, 74); }
}

/** What hangs under the lower one: the hangar's mouth, and the drum of tubes her craft are dropped from. */
function belly(k: Kit, w: Wedge) {
  const { from, to, wide } = w.hangar, y = -w.keel(from, 0) - 5 * w.s, q = away([[to, y, -wide / 2], [from, y, -wide / 2], [from, y, wide / 2], [to, y, wide / 2]], [(from + to) / 2, 0, 0]);
  hangar(k, q, 30 * w.s); for (let i = 0; i < 4; i++) { const a = q[i]!, b = q[(i + 1) % 4]!; k.plates(away([a, b, [b[0], y + 34 * w.s, b[2]], [a[0], y + 34 * w.s, a[2]]], [(from + to) / 2, y, 0]), SMALL); }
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
