// The Lakeside Gathering's main stage tent, the first piece of its festival grounds: a big top 42 m long and 30 m
// wide, its striped cloth hung from two king poles 15 m tall and swooping down over a ring of quarter poles to side
// poles at the eave, each side pole guyed out to a stake. The stage stands at the back (-x) end with a black drape
// behind it and a lighting truss hung from the cloth over its front edge; the walls are down behind the stage and
// open everywhere else, so the crowd spills out onto the meadow. The valance flutters and the pennants on the
// king poles stream in the canopy's own wind (canopy.ts `gust`), a function of place and the clock like the rest of
// the Lakeside, so a trailer frame comes out the same every time.
import * as THREE from "three";
import { gust } from "./canopy.ts";
import { metreUV, surface } from "./look.ts";

/** The tent's plan and heights, metres: king poles at (±half, 0), the eave `r` out from the line between them. */
export const TENT = { half: 6, r: 15, peak: 15, eave: 4.2 } as const;
/** The stage at the back end, its front toward +x: its deck's height, its back and front x, and half its width. */
export const STAGE = { deck: 1.2, back: -18, front: -11, half: 7 } as const;
/** The lighting truss over the stage's front edge: its height and x. */
export const TRUSS = { y: 6.4, x: STAGE.front - 0.3 } as const;

/** The cloth's height at (x, z) metres, or null outside the tent: the peak at the king poles, a soft sag in the ridge
 *  between them, and the big top's swoop down to the eave. */
export function roofAt(x: number, z: number): number | null {
  const { half, r, peak, eave } = TENT;
  const cx = Math.max(-half, Math.min(half, x)), rho = Math.hypot(x - cx, z) / r;
  if (rho > 1) return null;
  const ridge = 1 - (cx / half) ** 2;
  return eave + (peak - eave) * (1 - rho) ** 1.35 - 1.1 * ridge * (1 - rho) ** 2;
}

/** The eave's line, `s` metres round it from (-half, r) heading +x: the point there and the nearest point on the
 *  line between the king poles (the cloth runs straight from one to the other). */
function eaveAt(s: number): { p: [number, number]; c: [number, number] } {
  const { half, r } = TENT, arc = Math.PI * r, len = 4 * half + 2 * arc;
  s = ((s % len) + len) % len;
  if (s < 2 * half) { const x = -half + s; return { p: [x, r], c: [x, 0] }; }
  s -= 2 * half;
  if (s < arc) { const a = s / r; return { p: [half + r * Math.sin(a), r * Math.cos(a)], c: [half, 0] }; }
  s -= arc;
  if (s < 2 * half) { const x = half - s; return { p: [x, -r], c: [x, 0] }; }
  const a = (s - 2 * half) / r;
  return { p: [-half - r * Math.sin(a), -r * Math.cos(a)], c: [-half, 0] };
}
const EAVE = 4 * TENT.half + 2 * Math.PI * TENT.r;

const CREAM = new THREE.Color(0xece3cf), CLAY = new THREE.Color(0xb4553d);
/** Side poles round the eave, and the cloth's panels between them (two to a bay). */
const BAYS = 36, PANELS = 2 * BAYS, BAY = EAVE / BAYS;

/** The cloth: each panel its own strip from the bale ring at the king poles out to the eave, cream and clay by turns. */
function cloth(): THREE.Mesh {
  const rings = 28, cols = 3, pos: number[] = [], col: number[] = [], idx: number[] = [];
  for (let k = 0; k < PANELS; k++) {
    const base = pos.length / 3, c = k % 2 ? CLAY : CREAM;
    for (let j = 0; j <= cols; j++) {
      const { p, c: o } = eaveAt(((k + j / cols) * EAVE) / PANELS);
      for (let i = 0; i <= rings; i++) {
        const rho = 0.03 + 0.97 * (i / rings), x = o[0] + (p[0] - o[0]) * rho, z = o[1] + (p[1] - o[1]) * rho;
        pos.push(x, roofAt(x, z) ?? TENT.eave, z);
        col.push(c.r, c.g, c.b);
      }
    }
    for (let j = 0; j < cols; j++) for (let i = 0; i < rings; i++) {
      const a = base + j * (rings + 1) + i, b = a + rings + 1;
      idx.push(a, a + 1, b, b, a + 1, b + 1);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.85 }));
  m.castShadow = m.receiveShadow = true;
  return m;
}

/** A strip hung round the eave between `from` and `to` metres along it: its top at `top(s)`, its bottom at `bottom(s)`,
 *  `out` metres outside the eave. */
function band(from: number, to: number, top: (s: number) => number, bottom: (s: number) => number, out: number) {
  const n = Math.max(2, Math.ceil((to - from) / 0.4)), pos: number[] = [], spot: { s: number; dx: number; dz: number }[] = [];
  for (let j = 0; j <= n; j++) {
    const s = from + ((to - from) * j) / n, { p, c } = eaveAt(s), dx = (p[0] - c[0]) / TENT.r, dz = (p[1] - c[1]) / TENT.r;
    pos.push(p[0] + dx * out, top(s), p[1] + dz * out, p[0] + dx * out, bottom(s), p[1] + dz * out);
    spot.push({ s, dx, dz });
  }
  const idx: number[] = [];
  for (let j = 0; j < n; j++) idx.push(2 * j, 2 * j + 1, 2 * j + 2, 2 * j + 2, 2 * j + 1, 2 * j + 3);
  const g = new THREE.BufferGeometry(), at = new THREE.Float32BufferAttribute(pos, 3);
  g.setAttribute("position", at);
  g.setIndex(idx);
  g.computeVertexNormals();
  return { g, at, spot };
}

export interface MainTent {
  group: THREE.Group;
  /** Move the valance and pennants to where the wind has them at `t` seconds. */
  frame(t: number): void;
}

/** The tent standing on y = 0, the middle of its plan at the origin, the stage at its -x end. */
export function mainTent(): MainTent {
  const group = new THREE.Group(), { half, r, peak, eave } = TENT;
  const alu = surface("steel", "#a6abb2"), steel = surface("steel", "#3a3d42"), deck = surface("ply", "#2a2420"), drape = surface("fabric", "#0e0e12");
  const add = (o: THREE.Mesh) => { o.castShadow = o.receiveShadow = true; group.add(o); return o; };
  const box = (w: number, h: number, d: number, m: THREE.Material, x: number, y: number, z: number) =>
    add(new THREE.Mesh(metreUV(new THREE.BoxGeometry(w, h, d)), m)).position.set(x, y, z);
  const pole = (x: number, z: number, h: number, rad: number, m: THREE.Material) => {
    const o = add(new THREE.Mesh(new THREE.CylinderGeometry(rad * 0.8, rad, h, 10), m));
    o.position.set(x, h / 2, z);
  };
  group.add(cloth());

  // the valance, scalloped between the side poles, and the walls down behind the stage
  const valance = band(0, EAVE, () => eave + 0.02, (s) => eave - 0.55 - 0.35 * Math.sin((Math.PI * (s % BAY)) / BAY), 0.05);
  const flap = valance.at, rest = Float32Array.from(flap.array);
  add(new THREE.Mesh(valance.g, new THREE.MeshStandardMaterial({ color: CLAY, side: THREE.DoubleSide, roughness: 0.85 })));
  // round the back arc, from one king pole round behind the stage to the other
  add(new THREE.Mesh(band(4 * half + Math.PI * r, EAVE, () => eave, () => 0, 0).g, new THREE.MeshStandardMaterial({ color: CREAM, side: THREE.DoubleSide, roughness: 0.9 })));

  // poles: two king poles, a ring of quarter poles, a side pole and a guyed stake at every bay
  for (const x of [-half, half]) pole(x, 0, peak + 1.6, 0.24, alu);
  const ropes: number[] = [];
  for (let k = 0; k < BAYS; k++) {
    const { p, c } = eaveAt(k * BAY), dx = (p[0] - c[0]) / r, dz = (p[1] - c[1]) / r;
    pole(p[0], p[1], eave + 0.3, 0.07, alu);
    const sx = p[0] + dx * 3.4, sz = p[1] + dz * 3.4;
    box(0.08, 0.35, 0.08, steel, sx, 0.17, sz);
    ropes.push(p[0], eave + 0.25, p[1], sx, 0.3, sz);
    if (k % 3 === 0) {
      const qx = c[0] + (p[0] - c[0]) * 0.5, qz = c[1] + (p[1] - c[1]) * 0.5;
      // none on the stage: the band needs the whole deck
      if (qx > STAGE.front + 1 || Math.abs(qz) > STAGE.half + 1) pole(qx, qz, roofAt(qx, qz) ?? eave, 0.11, alu);
    }
  }

  // the stage: the deck and its skirt, a black drape behind it up to the cloth, and the truss with its lamps
  const { deck: dh, back: bx, front: fx, half: sw } = STAGE, sd = fx - bx;
  box(sd, 0.12, 2 * sw, deck, bx + sd / 2, dh - 0.06, 0);
  box(sd - 0.04, dh - 0.12, 2 * sw - 0.04, drape, bx + sd / 2, (dh - 0.12) / 2, 0);
  const n = 24, dp: number[] = [], di: number[] = [];
  for (let j = 0; j <= n; j++) {
    const z = -sw - 1 + ((2 * sw + 2) * j) / n;
    dp.push(bx - 0.4, 0, z, bx - 0.4, (roofAt(bx - 0.4, z) ?? eave) - 0.15, z);
    if (j < n) di.push(2 * j, 2 * j + 2, 2 * j + 1, 2 * j + 1, 2 * j + 2, 2 * j + 3);
  }
  const dg = new THREE.BufferGeometry();
  dg.setAttribute("position", new THREE.Float32BufferAttribute(dp, 3));
  dg.setIndex(di);
  dg.computeVertexNormals();
  add(new THREE.Mesh(dg, new THREE.MeshStandardMaterial({ color: 0x0e0e12, roughness: 1, side: THREE.DoubleSide })));
  box(0.3, 0.3, 2 * sw, steel, TRUSS.x, TRUSS.y, 0);
  for (const z of [-sw + 0.3, sw - 0.3]) ropes.push(TRUSS.x, TRUSS.y + 0.15, z, TRUSS.x, roofAt(TRUSS.x, z) ?? eave, z);
  const glow = new THREE.MeshStandardMaterial({ color: "#ffd9a0", emissive: "#ffb454", emissiveIntensity: 1.6 });
  for (let i = 0; i < 9; i++) {
    const z = -sw + 0.8 + (i * (2 * sw - 1.6)) / 8;
    box(0.24, 0.26, 0.24, steel, TRUSS.x, TRUSS.y - 0.3, z);
    box(0.05, 0.16, 0.16, glow, TRUSS.x - 0.13, TRUSS.y - 0.32, z);
  }
  const wash = new THREE.SpotLight(0xffc98a, 400, 20, 0.75, 0.5, 1.6);
  wash.position.set(TRUSS.x + 1, TRUSS.y - 0.3, 0);
  wash.target.position.set(bx + sd / 2, dh, 0);
  group.add(wash, wash.target);

  const rope = new THREE.BufferGeometry();
  rope.setAttribute("position", new THREE.Float32BufferAttribute(ropes, 3));
  group.add(new THREE.LineSegments(rope, new THREE.LineBasicMaterial({ color: 0xd8cba8 })));

  // a pennant on top of each king pole, streaming with the wind's way
  const pennants = [-half, half].map((x) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute([0, 0.35, 0, 0, -0.35, 0, 1.8, 0, 0], 3));
    g.computeVertexNormals();
    const f = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ color: CLAY, side: THREE.DoubleSide }));
    f.position.set(x, peak + 1.2, 0);
    group.add(f);
    return f;
  });
  const way = Math.atan2(-0.07, 0.11);

  const frame = (t: number) => {
    // the valance's free bottom edge swings out in a gust and flutters; its top stays sewn to the eave
    for (let j = 0; j < valance.spot.length; j++) {
      const { s, dx, dz } = valance.spot[j], i = (2 * j + 1) * 3, x = rest[i], z = rest[i + 2];
      const out = gust(x, z, t) * (0.12 + 0.06 * Math.sin(t * 6 + s * 1.3));
      flap.setXYZ(2 * j + 1, x + dx * out, rest[i + 1] + 0.3 * out * out, z + dz * out);
    }
    flap.needsUpdate = true;
    valance.g.computeVertexNormals();
    for (const [k, f] of pennants.entries()) {
      const g = gust(f.position.x, 0, t);
      f.rotation.set(0.25 * Math.sin(t * 9 + k) * g, way + 0.3 * Math.sin(t * 3.1 + k * 2) * g, -0.6 * (1 - g));
    }
  };
  frame(0);
  return { group, frame };
}
