// The studio's moves (scripts/studio-clips.ts), played through the real sim and Puppet with the hodag, the reference beast:
// its two sides are one another's mirror, it has a head to move, and its feet hold the ground through a fight's footwork.
import { expect, test } from "bun:test";
import { join } from "node:path";
import type * as THREE from "three";
import { rigFromWire } from "@rustybuns/rig";
import { loadGlb } from "@rustybuns/rig/model";
import { BeastRig, Puppet, RING, type Beast } from "../src/beasts.ts";
import { jointed } from "../src/knees.ts";
import { body, ROSTER } from "../src/roster.ts";
import { newMatch } from "../src/sim.ts";
import { CLIPS, place, play } from "../scripts/studio-clips.ts";

const MODELS = join(import.meta.dir, "../public/models");
async function beast(id: string): Promise<Beast> {
  const sheet = BeastRig(await Bun.file(join(MODELS, `${id}.rig.json`)).json());
  const three = (a: number[]): [number, number, number] => [a[0]!, a[1]!, a[2]!];
  return jointed({ sheet, model: await loadGlb(await Bun.file(join(MODELS, `${id}.glb`)).arrayBuffer(), id), rig: rigFromWire({ ...sheet, grid: { ...sheet.grid, dims: three(sheet.grid.dims), origin: three(sheet.grid.origin) } }) });
}

const hodag = beast("hodag");
test("the hodag's left side is its right side's mirror, with a head and a jaw of its own", async () => {
  const b = await hodag, names = b.sheet.names ?? [], J = b.rig.joints;
  expect(names).toEqual(expect.arrayContaining(["hip", "chest", "neck", "head", "jaw", "l_ffoot", "r_ffoot"]));
  names.forEach((n, j) => {
    if (!n.startsWith("l_")) return;
    const r = names.indexOf(`r_${n.slice(2)}`);
    for (const [k, side] of [1, 1, -1].entries()) expect(J[r * 3 + k]! * side).toBeCloseTo(J[j * 3 + k]!, 2);
  });
});

for (const ids of [["walk", "trot"], ["run", "back"], ["circle", "light"], ["heavy", "charged"]]) test(`the hodag's feet hold the ground: ${ids.join(", ")}`, async () => {
  const b = await hodag, who = ROSTER.find((c) => c.id === "hodag")!;
  for (const id of ids) {
    const clip = CLIPS.find((c) => c.id === id)!, m = newMatch(who, who);
    place(m, clip);
    const p = new Puppet(b, body(who), who.archetype);
    p.footing = RING;
    let went = 0, slid = 0, hip: THREE.Vector3 | null = null, was: THREE.Vector3[] = [], stood: boolean[] = [];
    const flat = (a: THREE.Vector3, c: THREE.Vector3) => Math.hypot(a.x - c.x, a.z - c.z);
    for (let t = -(clip.lead ?? 0); t < clip.length; t++) {
      play(m, clip, t);
      p.update(m.f[0], 1 / 60, m.tick, m.f[1].pos, m.f[1].b.radius);
      p.group.updateMatrixWorld(true);
      const feet = p.feetWorld(), now = p.rootWorld(), low = 0.04 * p.tall, down = p.feetDown();
      if (t >= 0 && hip) {
        went += flat(now, hip);
        feet.forEach((f, k) => { if (down[k] && stood[k] && f.y < low && was[k]!.y < low) slid += flat(f, was[k]!) / feet.length; });
      }
      hip = now; was = feet; stood = down;
    }
    expect(slid / went, id).toBeLessThan(0.15);
    p.dispose();
  }
});

test("the hodag's launcher leaves the ground and its feet go with it, and its tail never goes through the floor", async () => {
  const b = await hodag, who = ROSTER.find((c) => c.id === "hodag")!;
  for (const id of ["launcher", "beam", "heavy", "run"]) {
    const clip = CLIPS.find((c) => c.id === id)!, m = newMatch(who, who);
    place(m, clip);
    const p = new Puppet(b, body(who), who.archetype, who.fields);
    p.footing = RING;
    let low = Infinity, high = 0, pop = 0, was: THREE.Vector3[] = [];
    for (let t = -(clip.lead ?? 0); t < clip.length; t++) {
      play(m, clip, t);
      p.update(m.f[0], 1 / 60, m.tick, m.f[1].pos, m.f[1].b.radius);
      p.group.updateMatrixWorld(true);
      low = Math.min(low, p.tailWorld()!.y);
      const root = p.rootWorld(), feet = p.feetWorld().map((v) => v.clone().sub(root));
      high = Math.max(high, Math.min(...p.feetWorld().map((v) => v.y)));
      feet.forEach((v, i) => { if (was[i]) pop = Math.max(pop, v.distanceTo(was[i]!) / p.tall); });
      was = feet;
    }
    expect(low / p.tall).toBeGreaterThan(-0.005);
    if (id === "launcher") { expect(high / p.tall).toBeGreaterThan(0.25); expect(pop).toBeLessThan(0.3); }
  }
}, 30_000);
