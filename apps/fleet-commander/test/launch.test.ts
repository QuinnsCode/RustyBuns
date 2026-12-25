// Every craft leaves its ship without touching it: each fits its tube with room to spare, and every launch and patrol
// in the films is flown against the ship's own built hull (public/ships), frame by frame.
import { expect, test } from "bun:test";
import { join } from "node:path";
import * as THREE from "three";
import { FILMS } from "../src/cinema/films/index.ts";
import { batPoints, folded } from "../src/cinema/bat.ts";
import { aboard, BAT, craftIn, departures, launched, patrolling, roundOf, tubesOn, type Flown, type TubeLaunch } from "../src/cinema/launch.ts";
import { poseOf, present, type Actor } from "../src/cinema/staging.ts";
import { CRAFT_NAME, type Role, type ShipKind, type Side } from "../src/names.ts";
import { craftGeometry } from "../src/view/craft.ts";
import { parseHull } from "../src/view/hull-glb.ts";
import { CRAFT_SIZE, tubesOf } from "../src/view/launch-gear.ts";
import { SHEETS } from "../src/view/sheets.ts";
import { shipPieces } from "../src/view/ships.ts";

const ROLES: readonly Role[] = ["interceptor", "bomber", "escort"], SHIPS: readonly ShipKind[] = ["destroyer", "dreadnought"];
const unit = (kind: ShipKind) => SHEETS[kind].gameLength / SHEETS[kind].length;
/** A craft's points as the films draw it, off its middle, in battle units: the navy's with its wings this far `open`. */
const points = (side: Side, role: Role, open = 1) => {
  if (side === "navy") return batPoints(role).map((p) => new THREE.Vector3(...folded(role, p.at, p.side, p.joint, open)));
  const p = craftGeometry(role, side).getAttribute("position");
  return Array.from({ length: p.count }, (_, i) => new THREE.Vector3().fromBufferAttribute(p, i).multiplyScalar(CRAFT_SIZE));
};
const shapes = new Map<string, THREE.Vector3[]>();
/** The furthest of them each way. */
const corners = (side: Side, role: Role, open = 1): THREE.Vector3[] => {
  const at = Number(open.toFixed(1)), key = `${side} ${role} ${side === "navy" ? at : ""}`, had = shapes.get(key);
  if (had) return had;
  const all = points(side, role, at), out = new Set<THREE.Vector3>();
  for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const z of [-1, 0, 1]) if (x || y || z) { const d = new THREE.Vector3(x, y, z); out.add(all.reduce((a, b) => (b.dot(d) > a.dot(d) ? b : a))); }
  shapes.set(key, [...out]);
  return [...out];
};

test("every craft fits its launch tube: a tenth of the bore clear all round, and its whole length inside", () => {
  for (const kind of SHIPS) for (const role of ROLES) {
    const t = tubesOn(kind)!, bore = t.bore * unit(kind), across = Math.max(...points("navy", role, 0).map((p) => Math.hypot(p.y, p.z)));
    const name = `${kind}, ${CRAFT_NAME.navy[role]}`;
    expect([name, across < bore * 0.9, across > bore * 0.5]).toEqual([name, true, true]);
    expect([name, BAT * 2 < (t.breech - t.mouth) * unit(kind) * 0.75]).toEqual([name, true]);
    // Out of it, its wings are worth having.
    expect([name, Math.max(...points("navy", role).map((p) => Math.abs(p.z))) > across * 2.5]).toEqual([name, true]);
    // The tubes don't run into each other or out of the drum.
    const all = tubesOf(t);
    all.forEach((a, i) => { expect(Math.hypot(a.x - t.x, a.z) + t.bore).toBeLessThan(t.radius - 6); for (const b of all.slice(i + 1)) expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(t.bore * 2 + 4); });
  }
});

test("a salvo falls shut out of its tubes, opens its wings only once it is clear, and comes together loosely without touching", () => {
  for (const kind of SHIPS) for (const role of ROLES) {
    const l: TubeLaunch = { kind: "tubes", id: "x", from: "a", role, at: 1, salvos: 2, every: 0.9 }, t = tubesOn(kind)!, k = unit(kind), all = tubesOf(t), name = `${kind}, ${role}`;
    // Let go one by one, not as a machine would.
    expect(new Set(departures(l, kind).map((d) => d.at)).size).toBe(all.length * 2);
    const out = new Set<number>();
    let near = Infinity;
    for (let s = 0; s < 9; s += 1 / 30) {
      const now = all.map((_, i) => aboard(l, kind, i, s)!);
      now.forEach((f, i) => {
        const tube = all[i]!;
        if (f.at[1] + BAT <= t.mouth * k) out.add(i);
        if (!out.has(i)) expect([name, Math.hypot(f.at[0] - tube.x * k, f.at[2] - tube.z * k) < 0.05, f.nose[1] < -0.99, f.open]).toEqual([name, true, true, 0]);
        for (const g of now.slice(i + 1)) near = Math.min(near, Math.hypot(...f.at.map((v, n) => v - g.at[n]!)));
      });
      if (s > 8) for (const f of now) expect([name, Math.abs((f.open ?? 0) - 1) < 0.02, f.nose[1] > -0.95]).toEqual([name, true, true]);
    }
    expect([name, near > 1.5]).toEqual([name, true]);
  }
});

/** A hull's triangles in battle units, sorted into cells so a short line only asks the ones near it. */
class Solid {
  private cells = new Map<string, THREE.Triangle[]>();
  constructor(root: THREE.Object3D, k: number) {
    root.updateMatrixWorld(true);
    root.traverse((o) => {
      if (!(o instanceof THREE.Mesh)) return;
      const g = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry, p = g.getAttribute("position"), box = new THREE.Box3();
      const v = (i: number) => new THREE.Vector3().fromBufferAttribute(p, i).applyMatrix4(o.matrixWorld).multiplyScalar(k);
      for (let i = 0; i < p.count; i += 3) { const t = new THREE.Triangle(v(i), v(i + 1), v(i + 2)); box.setFromPoints([t.a, t.b, t.c]); this.each(box, (key) => { const c = this.cells.get(key); if (c) c.push(t); else this.cells.set(key, [t]); }); }
    });
  }
  private each(b: THREE.Box3, f: (key: string) => void) {
    const c = (v: number) => Math.floor(v / 6);
    for (let x = c(b.min.x); x <= c(b.max.x); x++) for (let y = c(b.min.y); y <= c(b.max.y); y++) for (let z = c(b.min.z); z <= c(b.max.z); z++) f(`${x},${y},${z}`);
  }
  crosses(a: THREE.Vector3, b: THREE.Vector3): boolean {
    const long = a.distanceTo(b), ray = new THREE.Ray(a, b.clone().sub(a).normalize()), hit = new THREE.Vector3();
    let any = false;
    this.each(new THREE.Box3().setFromPoints([a, b]), (key) => { any ||= (this.cells.get(key) ?? []).some((t) => ray.intersectTriangle(t.a, t.b, t.c, false, hit) !== null && hit.distanceTo(a) < long); });
    return any;
  }
}
const seat = (f: Flown) => { const x = new THREE.Vector3(...f.nose), y = new THREE.Vector3(...f.up); return new THREE.Matrix4().makeBasis(x, y, x.clone().cross(y)).setPosition(...f.at); };
/** The first frame a craft touches the hull: any corner the far side of a wall from its middle, or its middle through one. */
function touches(hull: Solid, shape: (f: Flown) => readonly THREE.Vector3[], fly: (t: number) => Flown | null, from: number, to: number): number | null {
  let was: THREE.Vector3 | null = null;
  for (let t = from; t <= to; t += 1 / 30) {
    const f = fly(t);
    if (!f) { was = null; continue; }
    const m = seat(f), at = new THREE.Vector3(...f.at);
    if ((was && hull.crosses(was, at)) || shape(f).some((p) => hull.crosses(at, p.clone().applyMatrix4(m)))) return t;
    was = at;
  }
  return null;
}
const built = async (kind: ShipKind) => (await parseHull(await Bun.file(join(import.meta.dir, "../public/ships", `${kind}.glb`)).arrayBuffer())).near;

test("no craft in a film touches the hull it leaves or flies round, on any frame", async () => {
  const solid = new Map<ShipKind, Solid[]>(), bad: string[] = [];
  let tubes = 0, racks = 0, rounds = 0;
  for (const [film, s] of Object.entries(FILMS)) {
    const on = async (id: string) => {
      const { kind } = s.actors.find((a) => a.id === id)!, sheets = new THREE.Group();
      if (!solid.has(kind)) { for (const p of shipPieces(kind)) sheets.add(p.group); solid.set(kind, [new Solid(await built(kind), unit(kind)), new Solid(sheets, unit(kind))]); }
      return { kind, hulls: solid.get(kind)! };
    };
    for (const l of s.launches ?? []) {
      const { kind, hulls } = await on(l.from), shape = (f: Flown) => corners(l.kind === "tubes" ? "navy" : "rim", l.role, f.open), n = craftIn(l, kind);
      expect([film, l.id, n > 0]).toEqual([film, l.id, true]);
      // Every salvo flies as the first does; the second is there for how it is run in.
      for (const d of departures(l, kind).filter((d) => d.salvo < 2)) {
        for (const hull of hulls) { const t = touches(hull, shape, (t) => aboard(l, kind, d.craft, t), d.at - 0.4, d.at + 7); if (t !== null) bad.push(`${film} ${l.id} ${d.craft} at ${(t - d.at).toFixed(2)}`); }
        if (l.kind === "tubes") tubes++; else racks++;
      }
    }
    for (const p of s.patrols ?? []) {
      const { kind, hulls } = await on(p.from), side = SHEETS[kind].side;
      for (let i = 0; i < p.count; i++, rounds++) { const t = touches(hulls[0]!, (f) => corners(side, p.role, f.open), (t) => roundOf(p, kind, i, t), 0, 24); if (t !== null) bad.push(`${film} ${p.id} ${i} at ${t.toFixed(2)}`); }
    }
  }
  expect(bad).toEqual([]);
  expect([tubes > 0, racks > 0, rounds > 0]).toEqual([true, true, true]);
});

test("two patrols round one ship keep out of each other's place", () => {
  const at = (id: string, i: number, t: number) => new THREE.Vector3(...roundOf({ id, from: "a", role: "interceptor", count: 9 }, "carrier", i, t).at);
  for (let i = 0; i < 9; i++) expect(Math.max(...[0, 5, 10].map((t) => at("loose", i, t).distanceTo(at("loose-shrikes", i, t))))).toBeGreaterThan(8);
});

test("no craft flies through another ship on the stage while the film runs", async () => {
  const solid = new Map<ShipKind, Solid>(), bad = new Set<string>();
  let asked = 0;
  for (const [film, s] of Object.entries(FILMS)) {
    if (!s.launches && !s.patrols) continue;
    const list: { seconds: number } = await Bun.file(`${import.meta.dir}/../scenes/${film}.json`).json();
    for (const a of s.actors) if (!solid.has(a.kind)) solid.set(a.kind, new Solid(await built(a.kind), unit(a.kind)));
    const frame = (a: Actor, t: number) => { const p = poseOf(a, t); return new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(p.roll, p.yaw, p.pitch, "YZX")).setPosition(p.x, p.y, p.z).invert(); };
    const crafts = [
      ...(s.launches ?? []).flatMap((l) => { const ship = s.actors.find((a) => a.id === l.from)!; return Array.from({ length: craftIn(l, ship.kind) }, (_, i) => ({ id: l.id, ship, fly: (t: number) => launched(l, ship, i, t) })); }),
      ...(s.patrols ?? []).flatMap((p) => { const ship = s.actors.find((a) => a.id === p.from)!; return Array.from({ length: p.count }, (_, i) => ({ id: p.id, ship, fly: (t: number) => patrolling(p, ship, i, t) })); }),
    ];
    for (let t = 0; t < list.seconds; t += 0.05) {
      const now = s.actors.filter((a) => present(a, t) && t < (a.breaks?.at ?? Infinity)).map((a) => ({ a, to: frame(a, t), then: frame(a, t + 0.05), far: SHEETS[a.kind].gameLength * 0.62 }));
      for (const c of crafts) {
        const f = c.fly(t), g = c.fly(t + 0.05);
        if (!f || !g || !now.some((n) => n.a === c.ship)) continue;
        for (const n of now) {
          if (n.a === c.ship) continue;
          const from = new THREE.Vector3(...f.at).applyMatrix4(n.to);
          if (from.length() > n.far) continue;
          asked++;
          if (solid.get(n.a.kind)!.crosses(from, new THREE.Vector3(...g.at).applyMatrix4(n.then))) bad.add(`${film}: ${c.id} through ${n.a.id}`);
        }
      }
    }
  }
  expect([...bad]).toEqual([]);
  expect(asked).toBeGreaterThan(100);
});
