// Learn's physics models (#7381): an atom with its electron cloud, a silicon crystal, and an N/P junction in cut-away.
// Each is a seeded, pure function that returns a three.js Group with every part named, so a lesson can light, hide or
// label it, plus the numbers a lesson animates (carrier positions, the depletion width). Plain colours, no textures;
// the house colours are the defaults and every one can be passed in.
//
//   const a = atom({ element: "Si", seed: 1 });                  // 1 unit = 1 Å; the nucleus is drawn far too big to see
//   const c = siliconCrystal({ cells: 4, dopants: [{ kind: "P" }, { kind: "B" }], seed: 2 });   // 1 unit = 1 Å
//   const j = pnJunction({ seed: 3 }); j.update(-2);              // 1 unit = 1 µm; reverse bias widens the depletion region
//
// The physics, and where it is simplified:
// - The cloud is sampled from hydrogen-like orbitals (radial R_nl from Laguerre polynomials, angular |Y|² for s, p, d)
//   with each subshell's charge screened by Slater's rules. Real many-electron orbitals differ in detail; the shapes,
//   the nodes, and which shell sits outside which are right.
// - The crystal is the real diamond-cubic lattice: two face-centred cubic lattices offset by a/4 (1,1,1), a = 5.431 Å,
//   every atom bonded to 4 neighbours 2.35 Å away at 109.47°. Atoms are drawn as small balls (ball and stick), not to
//   their covalent radius.
// - The junction is an abrupt step junction: depletion width W = W0 · √((Vbi − V) / Vbi), split between the sides in
//   inverse ratio to their doping. Proportions are schematic: the block is drawn 12 µm long, about right for the width
//   of a lightly doped silicon diode's depletion region but not for its length.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { mulberry32 } from "@rustybuns/util";

/** The house look: graphite, clay and a pine-teal accent, bright enough to read on a dark sky. */
export interface LearnColors {
  /** Bodies: the crystal's silicon, the junction's block. */
  graphite: number;
  /** Positive things: protons, holes, donor ions; the core electron shells shade from it. */
  clay: number;
  /** Negative things: electrons, acceptor ions; the valence shell. */
  teal: number;
  /** Light marks: neutrons, bond electrons, edges. */
  paper: number;
  /** Contacts and leads. */
  metal: number;
}
export const LEARN_COLORS: LearnColors = { graphite: 0x50565e, clay: 0xb5774a, teal: 0x2fbf9f, paper: 0xe9e4da, metal: 0xa9adb3 };

// Shared with cutaways.ts.
export const vec = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
export const solid = (color: number, o: THREE.MeshStandardMaterialParameters = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.55, metalness: 0.05, ...o });
/** An InstancedMesh holding these matrices, named, with its count set (it may be 0). */
export function instanced(name: string, geo: THREE.BufferGeometry, mat: THREE.Material, mats: THREE.Matrix4[], capacity = mats.length): THREE.InstancedMesh {
  const m = new THREE.InstancedMesh(geo, mat, Math.max(1, capacity));
  m.name = name;
  mats.forEach((x, i) => m.setMatrixAt(i, x));
  m.count = mats.length;
  m.instanceMatrix.needsUpdate = true;
  m.frustumCulled = false;
  return m;
}
export const at = (p: THREE.Vector3, s = 1) => new THREE.Matrix4().compose(p, new THREE.Quaternion(), vec(s, s, s));

// ---------------------------------------------------------------------------------------------------------------------
// The atom

/** The elements Learn's lessons need: the semiconductors, their dopants, and hydrogen to start from. */
export type ElementSymbol = "H" | "B" | "C" | "Si" | "P" | "Ge";
export interface ElementInfo {
  symbol: ElementSymbol;
  name: string;
  /** Protons, and electrons in the neutral atom. */
  z: number;
  /** Mass number of the most common isotope (protons + neutrons). */
  a: number;
  /** Ground-state configuration, subshell by subshell: [n, l, electrons]. */
  config: [number, number, number][];
}
export const ELEMENTS: Record<ElementSymbol, ElementInfo> = {
  H: { symbol: "H", name: "hydrogen", z: 1, a: 1, config: [[1, 0, 1]] },
  B: { symbol: "B", name: "boron", z: 5, a: 11, config: [[1, 0, 2], [2, 0, 2], [2, 1, 1]] },
  C: { symbol: "C", name: "carbon", z: 6, a: 12, config: [[1, 0, 2], [2, 0, 2], [2, 1, 2]] },
  Si: { symbol: "Si", name: "silicon", z: 14, a: 28, config: [[1, 0, 2], [2, 0, 2], [2, 1, 6], [3, 0, 2], [3, 1, 2]] },
  P: { symbol: "P", name: "phosphorus", z: 15, a: 31, config: [[1, 0, 2], [2, 0, 2], [2, 1, 6], [3, 0, 2], [3, 1, 3]] },
  Ge: { symbol: "Ge", name: "germanium", z: 32, a: 74, config: [[1, 0, 2], [2, 0, 2], [2, 1, 6], [3, 0, 2], [3, 1, 6], [3, 2, 10], [4, 0, 2], [4, 1, 2]] },
};

/** The Bohr radius in ångström. */
export const BOHR = 0.529177;

/** Slater's screened charge for an electron in subshell (n, l) of this configuration. */
export function slaterZeff(info: ElementInfo, n: number, l: number): number {
  const group = (nn: number, ll: number) => (ll >= 2 ? nn * 10 + ll : nn * 10); // (ns, np) share a group; nd is its own
  const mine = group(n, l);
  let s = 0;
  for (const [nn, ll, count] of info.config) {
    const g = group(nn, ll), others = g === mine ? count - (nn === n && ll === l ? 1 : 0) : count;
    if (others <= 0) continue;
    if (g === mine) s += others * (n === 1 ? 0.3 : 0.35);
    else if (l >= 2) s += g < mine ? others : 0; // d: everything to its left screens fully
    else if (nn === n - 1) s += others * 0.85;
    else if (nn < n - 1) s += others;
  }
  return info.z - s;
}

/** The associated Laguerre polynomial L_k^α(x). */
function laguerre(k: number, alpha: number, x: number): number {
  if (k === 0) return 1;
  let a = 1, b = 1 + alpha - x;
  for (let i = 1; i < k; i++) [a, b] = [b, ((2 * i + 1 + alpha - x) * b - (i + alpha) * a) / (i + 1)];
  return b;
}
/** The radial probability r²R_nl(r)² of a hydrogen-like orbital with charge `zeff` (unnormalised, r in Å). */
export function radialDensity(n: number, l: number, zeff: number, r: number): number {
  const rho = (2 * zeff * r) / (n * BOHR), R = rho ** l * Math.exp(-rho / 2) * laguerre(n - l - 1, 2 * l + 1, rho);
  return r * r * R * R;
}
/** ⟨r⟩ of a hydrogen-like orbital, in Å. */
export const meanRadius = (n: number, l: number, zeff: number) => ((BOHR * n * n) / zeff) * (1.5 - (l * (l + 1)) / (2 * n * n));

/** The real orbitals' angular densities on a unit vector, each peaking at 1: s, then p (x, y, z), then d (five). */
const ANGULAR: ((x: number, y: number, z: number) => number)[][] = [
  [() => 1],
  [(x) => x * x, (_x, y) => y * y, (_x, _y, z) => z * z],
  [(x, y) => 4 * x * x * y * y, (_x, y, z) => 4 * y * y * z * z, (x, _y, z) => 4 * x * x * z * z, (x, y) => (x * x - y * y) ** 2, (_x, _y, z) => (3 * z * z - 1) ** 2 / 4],
];
/** Which of a subshell's orbitals each electron goes in: one in each before any pairs up (Hund's rule). */
const orbitalsFor = (l: number, count: number) => Array.from({ length: count }, (_, i) => i % (2 * l + 1));

/** A point drawn from one orbital: radius from its radial density's table, direction by rejection from its lobes.
 *  Radii stop at `rMax` Å (default four mean radii and a Bohr radius, past nearly all of it). */
function sampler(n: number, l: number, zeff: number, rMax = meanRadius(n, l, zeff) * 4 + BOHR) {
  const bins = 512, cdf = new Float64Array(bins + 1);
  for (let i = 1; i <= bins; i++) cdf[i] = cdf[i - 1]! + radialDensity(n, l, zeff, ((i - 0.5) / bins) * rMax);
  const total = cdf[bins]!;
  return (rnd: () => number, m: number, out: THREE.Vector3) => {
    const u = rnd() * total;
    let lo = 0, hi = bins;
    while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (cdf[mid]! < u) lo = mid; else hi = mid; }
    const r = ((lo + (u - cdf[lo]!) / (cdf[hi]! - cdf[lo]! || 1)) / bins) * rMax, f = ANGULAR[l]![m]!;
    for (;;) {
      const z = rnd() * 2 - 1, t = rnd() * Math.PI * 2, s = Math.sqrt(1 - z * z), x = s * Math.cos(t), y = s * Math.sin(t);
      if (rnd() <= f(x, y, z)) return out.set(x * r, y * r, z * r);
    }
  };
}

export interface AtomOptions {
  element: ElementSymbol;
  seed: number;
  /** Draw only the outermost shell's electrons (the ones that bond). */
  valenceOnly?: boolean;
  /** Points sampled per electron (default 600): density, not count, is what the eye reads. */
  pointsPerElectron?: number;
  /** A faint ring at each shell's mean radius. */
  guides?: boolean;
  /** The nucleus's drawn radius in Å (default 0.12; a real one is about 10⁻⁵ Å, too small to see). */
  nucleusRadius?: number;
  /** Size of a cloud point in Å. */
  pointSize?: number;
  colors?: Partial<LearnColors>;
}
export interface AtomShell {
  /** Principal quantum number. */
  n: number;
  /** Electrons drawn in this shell. */
  electrons: number;
  valence: boolean;
  /** Its cloud, named `shell-<n>`: one point per sample, `pointsPerElectron` per electron. */
  points: THREE.Points;
  /** The mean radius of its outermost subshell, Å. */
  radius: number;
}
export interface AtomModel {
  group: THREE.Group;
  element: ElementInfo;
  protons: number;
  neutrons: number;
  /** Electrons drawn (all of them, or the valence shell's). */
  electrons: number;
  shells: AtomShell[];
  /** What one scene unit is. */
  unit: "Å";
}

/** Shell colours from the nucleus out: clay, then lighter toward sand; the valence shell takes the accent. */
function shellColor(c: LearnColors, i: number, valence: boolean): THREE.Color {
  if (valence) return new THREE.Color(c.teal);
  return new THREE.Color(c.clay).lerp(new THREE.Color(c.paper), Math.min(0.6, i * 0.25));
}

/** Nucleons packed in a ball: seeded spots pushed apart until they don't overlap. */
function packBall(rnd: () => number, count: number, R: number, r: number): THREE.Vector3[] {
  const ps = Array.from({ length: count }, () => {
    for (;;) { const p = vec(rnd() * 2 - 1, rnd() * 2 - 1, rnd() * 2 - 1); if (p.lengthSq() <= 1) return p.multiplyScalar(count > 1 ? R - r : 0); }
  });
  const d = vec();
  for (let it = 0; it < 40; it++) {
    for (let i = 0; i < count; i++) for (let j = i + 1; j < count; j++) {
      d.subVectors(ps[j]!, ps[i]!);
      const len = d.length(), gap = 2 * r - len;
      if (gap > 0) { d.multiplyScalar(len > 1e-9 ? gap / (2 * len) : 0.5 * r); ps[i]!.sub(d); ps[j]!.add(d); }
    }
    for (const p of ps) if (p.length() > R - r && count > 1) p.setLength(R - r);
  }
  return ps;
}

/** An atom: its nucleus (protons and neutrons, instanced) and its electrons as probability clouds, one `Points` per shell. */
export function atom(opts: AtomOptions): AtomModel {
  const info = ELEMENTS[opts.element], c = { ...LEARN_COLORS, ...opts.colors }, rnd = mulberry32(opts.seed);
  const per = opts.pointsPerElectron ?? 600, R = opts.nucleusRadius ?? 0.12;
  const group = new THREE.Group();
  group.name = `atom-${info.symbol}`;

  const nucleus = new THREE.Group();
  nucleus.name = "nucleus";
  const A = info.a, r = (R * 0.78) / Math.cbrt(A), spots = packBall(rnd, A, R, r);
  const ball = new THREE.IcosahedronGeometry(r, 2);
  // which spots are protons: every (A / Z)-th, so both kinds spread through the ball
  const isProton = spots.map((_, i) => Math.floor(((i + 1) * info.z) / A) > Math.floor((i * info.z) / A));
  nucleus.add(instanced("protons", ball, solid(c.clay), spots.filter((_, i) => isProton[i]).map((p) => at(p))));
  nucleus.add(instanced("neutrons", ball, solid(c.paper, { roughness: 0.7 }), spots.filter((_, i) => !isProton[i]).map((p) => at(p))));
  group.add(nucleus);

  const outer = Math.max(...info.config.map(([n]) => n));
  const shells: AtomShell[] = [];
  const cloud = new THREE.Group();
  cloud.name = "cloud";
  const p = vec();
  for (let n = 1; n <= outer; n++) {
    const valence = n === outer;
    if (opts.valenceOnly && !valence) continue;
    // in a shell, the valence electrons are its s and p ones: germanium's full 3d sits with the core
    const subs = info.config.filter(([nn, l]) => nn === n && !(valence && l >= 2));
    const count = subs.reduce((s, [, , k]) => s + k, 0);
    if (!count) continue;
    const pos = new Float32Array(count * per * 3);
    let k = 0;
    for (const [nn, l, e] of subs) {
      const zeff = slaterZeff(info, nn, l), draw = sampler(nn, l, zeff);
      for (const m of orbitalsFor(l, e)) for (let i = 0; i < per; i++) { draw(rnd, m, p); pos[k++] = p.x; pos[k++] = p.y; pos[k++] = p.z; }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({ color: shellColor(c, n - 1, valence), size: (opts.pointSize ?? 0.035) * (valence ? 1.5 : 1), sizeAttenuation: true, transparent: true, opacity: valence ? 0.85 : 0.6, depthWrite: false, blending: THREE.AdditiveBlending });
    const points = new THREE.Points(geo, mat);
    points.name = `shell-${n}`;
    cloud.add(points);
    const [ln, ll] = subs[subs.length - 1]!, radius = meanRadius(ln, ll, slaterZeff(info, ln, ll));
    shells.push({ n, electrons: count, valence, points, radius });
    if (opts.guides) {
      const ring = new THREE.LineLoop(new THREE.BufferGeometry().setFromPoints(Array.from({ length: 96 }, (_, i) => vec(Math.cos((i / 96) * Math.PI * 2) * radius, Math.sin((i / 96) * Math.PI * 2) * radius, 0))), new THREE.LineBasicMaterial({ color: mat.color, transparent: true, opacity: 0.25 }));
      ring.name = `guide-${n}`;
      cloud.add(ring);
    }
  }
  group.add(cloud);
  return { group, element: info, protons: info.z, neutrons: A - info.z, electrons: shells.reduce((s, x) => s + x.electrons, 0), shells, unit: "Å" };
}

export interface OrbitalOptions {
  /** Principal quantum number, 1 up. */
  n: number;
  /** 0 s, 1 p, 2 d; below `n`. */
  l: number;
  /** Which real orbital of the subshell: p is x, y, z (0, 1, 2); d is xy, yz, xz, x²−y², z² (0..4). */
  m: number;
  /** The charge the electron feels (1 for hydrogen; `slaterZeff` for one in a bigger atom). */
  zeff: number;
  seed: number;
  /** Points sampled (default 600). */
  points?: number;
  /** Draw no point farther out than this, Å (default: four mean radii and a Bohr radius). */
  reach?: number;
  /** Size of a point in scene units (three.js doesn't scale a point with its object). */
  pointSize?: number;
  /** Default: the accent, as the valence shell in `atom()`. */
  color?: THREE.ColorRepresentation;
  opacity?: number;
}

/** One electron's orbital as a probability cloud, 1 unit = 1 Å: dense where it is likely to be found, never a path.
 *  No nucleus: the caller draws it, at the origin, to whatever size its view needs. */
export function orbital(opts: OrbitalOptions): THREE.Points {
  const { n, l, m, zeff } = opts;
  if (!(Number.isInteger(n) && n >= 1 && Number.isInteger(l) && l >= 0 && l < n && l < ANGULAR.length && Number.isInteger(m) && m >= 0 && m <= 2 * l && zeff > 0)) {
    throw new RangeError(`orbital: no orbital n=${n} l=${l} m=${m} zeff=${zeff}`);
  }
  const count = opts.points ?? 600, rnd = mulberry32(opts.seed), draw = sampler(n, l, zeff, opts.reach), p = vec();
  const pos = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) { draw(rnd, m, p); pos[i * 3] = p.x; pos[i * 3 + 1] = p.y; pos[i * 3 + 2] = p.z; }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  const points = new THREE.Points(geo, new THREE.PointsMaterial({ color: opts.color ?? LEARN_COLORS.teal, size: opts.pointSize ?? 0.05, sizeAttenuation: true, transparent: true, opacity: opts.opacity ?? 0.85, depthWrite: false, blending: THREE.AdditiveBlending }));
  points.name = `orbital-${n}${"spd"[l]}-${m}`;
  return points;
}

// ---------------------------------------------------------------------------------------------------------------------
// The silicon crystal

/** Silicon's lattice constant, Å. */
export const SI_LATTICE = 5.431;
export type Dopant = "P" | "B";
export interface CrystalOptions {
  /** Unit cells along each edge (default 2). */
  cells?: number;
  seed: number;
  /** Sites to swap for a dopant: phosphorus (a spare electron) or boron (a bond one electron short: a hole). Without
   *  `site`, an interior site is picked from the seed. */
  dopants?: { kind: Dopant; site?: number }[];
  /** Two dots on each bond for its shared electron pair (default true). */
  bondElectrons?: boolean;
  /** Lattice constant in Å (default silicon's). */
  a?: number;
  /** Drawn radius of an atom, Å (default 0.55: ball and stick). */
  atomRadius?: number;
  quality?: "low" | "high";
  colors?: Partial<LearnColors>;
}
export interface CrystalSite { position: THREE.Vector3; kind: "Si" | Dopant; /** All four neighbours are in the block. */ interior: boolean }
export interface CrystalModel {
  group: THREE.Group;
  sites: CrystalSite[];
  /** Pairs of indices into `sites`. */
  bonds: [number, number][];
  /** Nearest-neighbour distance, a·√3/4, Å. */
  bondLength: number;
  /** Where each phosphorus's spare electron sits: in the empty space next to it (the lesson moves it from there). */
  electrons: THREE.Vector3[];
  /** Where each boron's hole sits: on the bond that is one electron short. */
  holes: THREE.Vector3[];
  a: number;
  unit: "Å";
}

// Sites in quarter-lattice-constant steps: x, y, z all even with x+y+z ≡ 0 (mod 4) is the first FCC lattice; all odd
// with x+y+z ≡ 3 (mod 4) is the second, a/4 (1,1,1) on. Each first-lattice site bonds to these four.
const TETRA: [number, number, number][] = [[1, 1, 1], [1, -1, -1], [-1, 1, -1], [-1, -1, 1]];
const isSite = (x: number, y: number, z: number) => {
  const even = (x & 1) === 0;
  if (((y & 1) === 0) !== even || ((z & 1) === 0) !== even) return false;
  const s = (((x + y + z) % 4) + 4) % 4;
  return even ? s === 0 : s === 3;
};

/** A block of silicon's diamond-cubic lattice, `cells` unit cells on a side, centred on the origin, with optional dopants. */
export function siliconCrystal(opts: CrystalOptions): CrystalModel {
  const N = opts.cells ?? 2, a = opts.a ?? SI_LATTICE, q = a / 4, c = { ...LEARN_COLORS, ...opts.colors }, rnd = mulberry32(opts.seed);
  const high = (opts.quality ?? "high") === "high";
  const key = (x: number, y: number, z: number) => `${x},${y},${z}`;
  const index = new Map<string, number>(), grid: [number, number, number][] = [];
  const M = 4 * N, half = (M * q) / 2;
  for (let x = 0; x <= M; x++) for (let y = 0; y <= M; y++) for (let z = 0; z <= M; z++) if (isSite(x, y, z)) { index.set(key(x, y, z), grid.length); grid.push([x, y, z]); }
  const neighbours = grid.map(([x, y, z]) => {
    const s = (x & 1) === 0 ? 1 : -1;
    return TETRA.map(([dx, dy, dz]) => index.get(key(x + s * dx, y + s * dy, z + s * dz))).filter((i): i is number => i !== undefined);
  });
  const sites: CrystalSite[] = grid.map(([x, y, z], i) => ({ position: vec(x * q - half, y * q - half, z * q - half), kind: "Si", interior: neighbours[i]!.length === 4 }));
  const bonds: [number, number][] = [];
  grid.forEach(([x], i) => { if ((x & 1) === 0) for (const j of neighbours[i]!) bonds.push([i, j]); });

  // dopants: the asked-for sites, then seeded interior ones, never twice
  const interior = sites.map((s, i) => (s.interior ? i : -1)).filter((i) => i >= 0), taken = new Set<number>();
  for (const d of opts.dopants ?? []) {
    let i = d.site;
    if (i === undefined) {
      const free = interior.filter((k) => !taken.has(k));
      if (!free.length) throw new Error("siliconCrystal: more dopants than interior sites");
      i = free[Math.floor(rnd() * free.length)]!;
    }
    if (i < 0 || i >= sites.length || taken.has(i)) throw new Error(`siliconCrystal: no free site ${i}`);
    taken.add(i);
    sites[i]!.kind = d.kind;
  }

  const group = new THREE.Group();
  group.name = "silicon-crystal";
  const ball = new THREE.IcosahedronGeometry(opts.atomRadius ?? 0.55, high ? 1 : 0);
  const colours: Record<CrystalSite["kind"], number> = { Si: c.graphite, P: c.teal, B: c.clay };
  for (const kind of ["Si", "P", "B"] as const) {
    const mats = sites.filter((s) => s.kind === kind).map((s) => at(s.position));
    if (mats.length || kind === "Si") group.add(instanced(`atoms-${kind.toLowerCase()}`, ball, solid(colours[kind]), mats));
  }

  const rod = new THREE.CylinderGeometry(0.09, 0.09, 1, high ? 6 : 4, 1, true), up = vec(0, 1, 0);
  const bondMats: THREE.Matrix4[] = [], pairs: THREE.Matrix4[] = [], holes: THREE.Vector3[] = [], dot = 0.16;
  // each boron leaves one of its four bonds an electron short: that bond, picked from the seed
  const shortBond = new Map<number, number>();
  for (let i = 0; i < sites.length; i++) if (sites[i]!.kind === "B") {
    const mine = bonds.map((b, k) => (b[0] === i || b[1] === i ? k : -1)).filter((k) => k >= 0);
    if (mine.length) shortBond.set(mine[Math.floor(rnd() * mine.length)]!, i);
  }
  bonds.forEach(([i, j], k) => {
    const p0 = sites[i]!.position, p1 = sites[j]!.position, d = vec().subVectors(p1, p0), len = d.length();
    const mid = vec().addVectors(p0, p1).multiplyScalar(0.5);
    bondMats.push(new THREE.Matrix4().compose(mid, new THREE.Quaternion().setFromUnitVectors(up, d.clone().normalize()), vec(1, len, 1)));
    const e0 = p0.clone().addScaledVector(d, 0.4), e1 = p0.clone().addScaledVector(d, 0.6);
    pairs.push(at(e0));
    if (shortBond.has(k)) holes.push(e1);
    else pairs.push(at(e1));
  });
  group.add(instanced("bonds", rod, solid(c.paper, { roughness: 0.8, transparent: true, opacity: 0.55 }), bondMats));
  const small = new THREE.IcosahedronGeometry(dot, 0), glow = (col: number) => solid(col, { emissive: col, emissiveIntensity: 0.6 });
  if (opts.bondElectrons ?? true) group.add(instanced("bond-electrons", small, glow(c.paper), pairs));

  // each phosphorus's fifth electron: in an empty tetrahedral hole next to it, a·(±½, ±½, ±½) away
  const electrons: THREE.Vector3[] = [];
  for (const s of sites) if (s.kind === "P") {
    const sx = rnd() < 0.5 ? -1 : 1, sy = rnd() < 0.5 ? -1 : 1, sz = rnd() < 0.5 ? -1 : 1;
    electrons.push(s.position.clone().add(vec(sx, sy, sz).multiplyScalar(a / 2)));
  }
  if (electrons.length) group.add(instanced("free-electrons", new THREE.IcosahedronGeometry(dot * 1.6, high ? 1 : 0), glow(c.teal), electrons.map((p) => at(p))));
  if (holes.length) group.add(instanced("holes", new THREE.TorusGeometry(dot * 1.4, dot * 0.35, 6, high ? 16 : 8), glow(c.clay), holes.map((p) => at(p))));

  return { group, sites, bonds, bondLength: (a * Math.sqrt(3)) / 4, electrons, holes, a, unit: "Å" };
}

// ---------------------------------------------------------------------------------------------------------------------
// The N/P junction

export interface JunctionOptions {
  seed: number;
  /** Block size in µm (default 12 long, 4 high, 4 deep). N is the −x half, P the +x half. */
  length?: number;
  height?: number;
  depth?: number;
  /** Depletion width at zero bias, µm (default 1.6). */
  width0?: number;
  /** Built-in potential, volts (default 0.7, silicon). */
  builtIn?: number;
  /** Acceptor over donor doping, N_A / N_D (default 1). The lighter-doped side holds more of the depletion width. */
  dopingRatio?: number;
  /** Spacing of the dopant ions on the cut face, µm (default 0.42): sets how many carriers there are. */
  spacing?: number;
  /** Bias to start at, volts (default 0). */
  bias?: number;
  colors?: Partial<LearnColors>;
}
export interface JunctionState {
  bias: number;
  /** Depletion width, µm, and how far it reaches into each side from the junction (x = 0). */
  width: number;
  xn: number;
  xp: number;
  /** How many of each are showing. */
  electrons: number;
  holes: number;
  donors: number;
  acceptors: number;
}
export interface JunctionModel {
  group: THREE.Group;
  /** The N half (`n-block`) and the P half (`p-block`), each the back half of the block, its cut face at z = 0. */
  n: THREE.Group;
  p: THREE.Group;
  /** `depletion-region` (a box whose width follows the bias), `donor-ions` (+, N side) and `acceptor-ions` (−, P side). */
  depletion: THREE.Group;
  /** `contact-n` and `contact-p`, the metal at each end. */
  contacts: THREE.Group;
  /** `electrons` (N side) and `holes` (P side): the mobile carriers outside the depletion region. */
  carriers: THREE.Group;
  /** A faint ghost of the cut-away front half. */
  ghost: THREE.Mesh;
  /** Sets the bias (volts; positive is forward, P above N), resizes the depletion region and moves which carriers and ions show. */
  update: (bias: number) => JunctionState;
  /** The depletion width this bias gives, without changing anything. */
  widthAt: (bias: number) => number;
  /** Positions of the carriers showing now (in the group's frame), for a lesson to animate. */
  visible: () => { electrons: THREE.Vector3[]; holes: THREE.Vector3[] };
  state: JunctionState;
  unit: "µm";
}

/** The two bars of a plus sign, or the one of a minus, flat in the cut face. */
function signGeometry(plus: boolean, s: number): THREE.BufferGeometry {
  const bar = new THREE.BoxGeometry(s, s * 0.28, s * 0.14);
  if (!plus) return bar;
  const up = new THREE.BoxGeometry(s * 0.28, s, s * 0.14);
  return mergeGeometries([bar.toNonIndexed(), up.toNonIndexed()]);
}

/** An abrupt N/P junction, cut open: the N and P halves, the depletion region with its fixed ions, the free carriers,
 *  metal contacts at both ends. `update(bias)` moves it; nothing is baked. */
export function pnJunction(opts: JunctionOptions): JunctionModel {
  const L = opts.length ?? 12, H = opts.height ?? 4, D = opts.depth ?? 4, W0 = opts.width0 ?? 1.6, Vbi = opts.builtIn ?? 0.7;
  const ratio = opts.dopingRatio ?? 1, gap = opts.spacing ?? 0.42, c = { ...LEARN_COLORS, ...opts.colors }, rnd = mulberry32(opts.seed);
  const group = new THREE.Group();
  group.name = "pn-junction";
  const named = (name: string) => { const g = new THREE.Group(); g.name = name; group.add(g); return g; };
  const n = named("n"), p = named("p"), depletion = named("depletion"), contacts = named("contacts"), carriers = named("carriers");

  // the back half of the block on each side, its cut face at z = 0
  const slab = (name: string, col: number, x0: number, x1: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(x1 - x0, H, D / 2), solid(col, { roughness: 0.8 }));
    m.position.set((x0 + x1) / 2, 0, -D / 4);
    m.name = name;
    return m;
  };
  const tint = (k: number) => new THREE.Color(c.graphite).lerp(new THREE.Color(k), 0.18).getHex();
  n.add(slab("n-block", tint(c.teal), -L / 2, 0));
  p.add(slab("p-block", tint(c.clay), 0, L / 2));
  const ghost = new THREE.Mesh(new THREE.BoxGeometry(L, H, D / 2), new THREE.MeshBasicMaterial({ color: c.paper, transparent: true, opacity: 0.05, depthWrite: false }));
  ghost.position.set(0, 0, D / 4);
  ghost.name = "ghost";
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(ghost.geometry), new THREE.LineBasicMaterial({ color: c.paper, transparent: true, opacity: 0.25 }));
  edges.name = "ghost-edges";
  ghost.add(edges);
  group.add(ghost);

  const metal = solid(c.metal, { metalness: 0.85, roughness: 0.3 }), T = 0.3;
  for (const [name, x] of [["contact-n", -L / 2 - T / 2], ["contact-p", L / 2 + T / 2]] as const) {
    const m = new THREE.Mesh(new THREE.BoxGeometry(T, H * 1.05, D * 1.02), metal);
    m.position.x = x;
    m.name = name;
    contacts.add(m);
  }

  // one dopant per grid spot on the cut face. On the N side each is a donor: neutral with its electron near it outside
  // the depletion region, a bare + ion inside it. On the P side, an acceptor: a hole near it, or a − ion.
  const spots = (sign: -1 | 1) => {
    const out: THREE.Vector3[] = [];
    for (let x = gap / 2; x < L / 2 - gap / 4; x += gap) for (let y = -H / 2 + gap / 2; y < H / 2 - gap / 4; y += gap)
      out.push(vec(sign * (x + (rnd() - 0.5) * gap * 0.3), y + (rnd() - 0.5) * gap * 0.3, 0.06));
    return out.sort((u, v) => Math.abs(u.x) - Math.abs(v.x)); // nearest the junction first
  };
  const donorAt = spots(-1), acceptorAt = spots(1);
  // a carrier sits beside its dopant, never nearer the junction than it, so none shows inside the depletion region
  const jitter = (q: THREE.Vector3) => {
    const x = Math.sign(q.x) * Math.min(Math.abs(q.x) + rnd() * gap * 0.3, L / 2 - 0.05);
    return vec(x, q.y + (rnd() - 0.5) * gap * 0.5, q.z + 0.06);
  };
  // ions, nearest first, show as a prefix (count); carriers, farthest first, likewise
  const electronAt = donorAt.map(jitter).reverse(), holeAt = acceptorAt.map(jitter).reverse();
  const s = gap * 0.42, glow = (col: number) => solid(col, { emissive: col, emissiveIntensity: 0.5 });

  const region = new THREE.Mesh(new THREE.BoxGeometry(1, H * 1.01, D / 2 + 0.04), new THREE.MeshBasicMaterial({ color: c.paper, transparent: true, opacity: 0.12, depthWrite: false }));
  region.name = "depletion-region";
  region.position.z = -D / 4 + 0.02;
  depletion.add(region);
  const donors = instanced("donor-ions", signGeometry(true, s), glow(c.clay), donorAt.map((q) => at(q)));
  const acceptors = instanced("acceptor-ions", signGeometry(false, s), glow(c.teal), acceptorAt.map((q) => at(q)));
  depletion.add(donors, acceptors);
  const electrons = instanced("electrons", new THREE.IcosahedronGeometry(s * 0.45, 1), glow(c.teal), electronAt.map((q) => at(q)));
  const holes = instanced("holes", new THREE.TorusGeometry(s * 0.42, s * 0.12, 6, 14), glow(c.clay), holeAt.map((q) => at(q)));
  carriers.add(electrons, holes);

  const widthAt = (bias: number) => {
    const v = Math.min(bias, 0.95 * Vbi); // past ~Vbi the depletion picture breaks down; hold it at its narrowest
    return Math.min(W0 * Math.sqrt((Vbi - v) / Vbi), L * 0.9);
  };
  const state: JunctionState = { bias: 0, width: 0, xn: 0, xp: 0, electrons: 0, holes: 0, donors: 0, acceptors: 0 };
  const update = (bias: number): JunctionState => {
    const width = widthAt(bias), xn = (width * ratio) / (1 + ratio), xp = width / (1 + ratio);
    region.scale.x = width;
    region.position.x = (xp - xn) / 2;
    donors.count = donorAt.filter((q) => -q.x <= xn).length;
    acceptors.count = acceptorAt.filter((q) => q.x <= xp).length;
    electrons.count = donorAt.length - donors.count;
    holes.count = acceptorAt.length - acceptors.count;
    Object.assign(state, { bias, width, xn, xp, electrons: electrons.count, holes: holes.count, donors: donors.count, acceptors: acceptors.count });
    return { ...state };
  };
  update(opts.bias ?? 0);
  const visible = () => ({ electrons: electronAt.slice(0, electrons.count).map((q) => q.clone()), holes: holeAt.slice(0, holes.count).map((q) => q.clone()) });
  return { group, n, p, depletion, contacts, carriers, ghost, update, widthAt, visible, state, unit: "µm" };
}
