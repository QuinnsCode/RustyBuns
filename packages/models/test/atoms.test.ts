// Learn's physics models: a seed always grows the same model, an atom carries its element's particles, the crystal is
// the real diamond lattice and stays cheap, and the junction's depletion region follows its bias.
import { expect, test } from "bun:test";
import * as THREE from "three";
import { BOHR, ELEMENTS, atom, orbital, pnJunction, siliconCrystal, type ElementSymbol } from "../src/atoms.ts";

/** Draws and triangles as the GPU sees them: an instanced mesh's triangles times its instances. */
function cost(o: THREE.Object3D) {
  let draws = 0, tris = 0;
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    const g = m.geometry, t = (g.index ? g.index.count : g.attributes.position!.count) / 3;
    const k = (m as THREE.InstancedMesh).isInstancedMesh ? (m as THREE.InstancedMesh).count : 1;
    if (k) draws++, (tris += t * k);
  });
  return { draws, tris };
}
const named = (o: THREE.Object3D, name: string) => { const x = o.getObjectByName(name); if (!x) throw new Error(`no ${name}`); return x; };

test("the same seed grows the same models, another seed others", () => {
  const cloud = (seed: number) => Array.from(atom({ element: "C", seed, pointsPerElectron: 50 }).shells[1]!.points.geometry.attributes.position!.array);
  expect(cloud(4)).toEqual(cloud(4));
  expect(cloud(4)).not.toEqual(cloud(5));
  const dopes = (seed: number) => siliconCrystal({ seed, cells: 3, dopants: [{ kind: "P" }, { kind: "B" }] }).sites.map((s) => s.kind).join("");
  expect(dopes(1)).toBe(dopes(1));
  expect(dopes(1)).not.toBe(dopes(2));
});

test("each atom has its element's protons, neutrons and electrons; valence-only keeps the outer shell's", () => {
  const valence: Record<ElementSymbol, number> = { H: 1, B: 3, C: 4, Si: 4, P: 5, Ge: 4 };
  for (const symbol of Object.keys(ELEMENTS) as ElementSymbol[]) {
    const per = 20, a = atom({ element: symbol, seed: 1, pointsPerElectron: per }), e = ELEMENTS[symbol];
    expect((named(a.group, "protons") as THREE.InstancedMesh).count).toBe(e.z);
    expect((named(a.group, "neutrons") as THREE.InstancedMesh).count).toBe(e.a - e.z);
    expect(a.electrons).toBe(e.z);
    expect(a.shells.reduce((s, x) => s + x.points.geometry.attributes.position!.count, 0)).toBe(e.z * per);
    const v = atom({ element: symbol, seed: 1, pointsPerElectron: per, valenceOnly: true });
    expect(v.electrons).toBe(valence[symbol]);
    expect(v.shells.every((s) => s.valence)).toBe(true);
  }
});

test("a p electron's cloud is two lobes: nothing on its nodal plane, and it thins out far away", () => {
  const b = atom({ element: "B", seed: 3, pointsPerElectron: 4000 }); // 2p¹: one electron, in p_x
  const pos = b.shells.find((s) => s.n === 2)!.points.geometry.attributes.position!;
  const near = { plane: 0, axis: 0 }, radii: number[] = [];
  for (let i = 4000 * 2; i < pos.count; i++) { // the 2s pair comes first, then the 2p electron
    const x = pos.getX(i), r = Math.hypot(x, pos.getY(i), pos.getZ(i));
    radii.push(r);
    if (Math.abs(x) / r < 0.1) near.plane++;
    if (Math.abs(x) / r > 0.9) near.axis++;
  }
  expect(near.axis).toBeGreaterThan(near.plane * 10);
  radii.sort((u, v) => u - v);
  const median = radii[radii.length >> 1]!;
  expect(radii.filter((r) => r > 3 * median).length).toBeLessThan(radii.length * 0.02);
});

test("the crystal: every interior atom has 4 bonds of a·√3/4 at 109.47°, and 4×4×4 cells stay cheap", () => {
  const c = siliconCrystal({ seed: 1, cells: 4, dopants: [{ kind: "P" }, { kind: "B" }] });
  expect(c.bondLength).toBeCloseTo((5.431 * Math.sqrt(3)) / 4, 6);
  const mine = c.sites.map(() => [] as number[]);
  for (const [i, j] of c.bonds) mine[i]!.push(j), mine[j]!.push(i);
  const interior = c.sites.map((s, i) => (s.interior ? i : -1)).filter((i) => i >= 0);
  expect(interior.length).toBeGreaterThan(300);
  for (const i of interior) {
    const p = c.sites[i]!.position, arms = mine[i]!.map((j) => c.sites[j]!.position.clone().sub(p));
    expect(arms.length).toBe(4);
    for (const v of arms) expect(v.length()).toBeCloseTo(c.bondLength, 6);
    for (let k = 0; k < 4; k++) for (let l = k + 1; l < 4; l++) expect(THREE.MathUtils.radToDeg(arms[k]!.angleTo(arms[l]!))).toBeCloseTo(109.47, 1);
  }
  // one spare electron per phosphorus, one hole per boron, each where the lesson is told it is
  expect(c.sites.filter((s) => s.kind === "P").length).toBe(1);
  expect(c.electrons.length).toBe(1);
  expect(c.holes.length).toBe(1);
  expect((named(c.group, "holes") as THREE.InstancedMesh).count).toBe(1);
  // a short bond: two electrons on every bond but boron's one
  expect((named(c.group, "bond-electrons") as THREE.InstancedMesh).count).toBe(c.bonds.length * 2 - 1);
  const { draws, tris } = cost(c.group);
  expect(draws).toBeLessThanOrEqual(7);
  expect(tris).toBeLessThan(120_000);
});

test("the junction: the depletion width follows the bias, ions only inside it, carriers only outside", () => {
  const j = pnJunction({ seed: 2, width0: 2, builtIn: 0.7, dopingRatio: 3 });
  expect(j.state.width).toBeCloseTo(2, 6);
  const fwd = j.widthAt(0.5), rev = j.widthAt(-5);
  expect(fwd).toBeLessThan(2);
  expect(rev).toBeGreaterThan(2);
  expect(rev).toBeCloseTo(2 * Math.sqrt(5.7 / 0.7), 6);
  for (const bias of [-5, 0, 0.5]) {
    const s = j.update(bias), region = named(j.depletion, "depletion-region");
    expect(s.width).toBeCloseTo(j.widthAt(bias), 9);
    expect(s.xn + s.xp).toBeCloseTo(s.width, 9);
    expect(s.xn / s.xp).toBeCloseTo(3, 6); // the lighter-doped N side holds three quarters
    expect(new THREE.Box3().setFromObject(region).max.x).toBeCloseTo(s.xp, 3);
    const { electrons, holes } = j.visible();
    expect(electrons.length).toBe(s.electrons);
    expect(electrons.every((e) => e.x < -s.xn)).toBe(true);
    expect(holes.every((h) => h.x > s.xp)).toBe(true);
    const ions = named(j.depletion, "donor-ions") as THREE.InstancedMesh, m = new THREE.Matrix4(), q = new THREE.Vector3();
    for (let i = 0; i < ions.count; i++) { ions.getMatrixAt(i, m); expect(q.setFromMatrixPosition(m).x).toBeGreaterThanOrEqual(-s.xn); }
  }
  const wide = j.update(-5), narrow = j.update(0.5);
  expect(wide.donors).toBeGreaterThan(narrow.donors);
  expect(wide.electrons).toBeLessThan(narrow.electrons);
  for (const name of ["n", "p", "depletion", "contacts", "carriers"]) expect(j.group.getObjectByName(name)).toBeDefined();
});

test("one orbital: a 2p_x cloud's lobes lie along x, inside its reach, with a node at the nucleus' plane", () => {
  const pos = orbital({ n: 2, l: 1, m: 0, zeff: 1, seed: 3, points: 3000, reach: 8 * BOHR }).geometry.attributes.position!.array;
  let xx = 0, yy = 0, zz = 0, far = 0, flat = 0;
  for (let i = 0; i < pos.length; i += 3) {
    const x = pos[i]!, y = pos[i + 1]!, z = pos[i + 2]!, r = Math.hypot(x, y, z);
    xx += x * x; yy += y * y; zz += z * z;
    if (r > 8 * BOHR + 1e-6) far++;
    if (Math.abs(x) < 0.05 * r) flat++; // a thin slab about the nodal plane x = 0
  }
  expect(pos.length).toBe(9000);
  expect(far).toBe(0);
  expect(xx).toBeGreaterThan(2.5 * yy); // |2p_x|² ∝ x², so <x²> = 3<y²> = 3<z²>
  expect(xx).toBeGreaterThan(2.5 * zz);
  expect(flat / 3000).toBeLessThan(0.01);
  expect(() => orbital({ n: 1, l: 1, m: 0, zeff: 1, seed: 1 })).toThrow(RangeError);
});
