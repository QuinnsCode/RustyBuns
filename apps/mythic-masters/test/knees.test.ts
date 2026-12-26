import { describe, expect, test } from "bun:test";
import { join } from "node:path";
import { rigFromWire } from "@rustybuns/rig";
import { loadGlb } from "@rustybuns/rig/model";
import { BeastRig, headAndTail, Puppet, RING } from "../src/beasts.ts";
import { jointed } from "../src/knees.ts";
import { body, ROSTER } from "../src/roster.ts";
import { newMatch } from "../src/sim.ts";

const MODELS = join(import.meta.dir, "../public/models");
const three = (a: number[]): [number, number, number] => [a[0]!, a[1]!, a[2]!];
const load = async (id: string) => {
  const sheet = BeastRig(await Bun.file(join(MODELS, `${id}.rig.json`)).json());
  return jointed({ sheet, model: await loadGlb(await Bun.file(join(MODELS, `${id}.glb`)).arrayBuffer(), id), rig: rigFromWire({ ...sheet, grid: { ...sheet.grid, dims: three(sheet.grid.dims), origin: three(sheet.grid.origin) } }) });
};

describe("a beast's own body, found at load", () => {
  test("a leg its files gave no knee gets one, and the skin still adds up", async () => {
    const b = await load("wampus-cat");
    expect(b.knees?.length).toBeGreaterThan(0);
    // a joint always comes after the one it hangs from: the solver reads them in that order
    [...b.rig.parents].forEach((p, j) => expect(p).toBeLessThan(j));
    for (const foot of b.sheet.feet) expect(b.rig.parents[foot]).toBeGreaterThan(0);
  });

  test.each(["squonk", "kyubi", "raiju"])("%s looks where it is going with its head, not its tail", async (id) => {
    const b = await load(id), { head } = headAndTail(b.rig, b.sheet, id);
    expect(head.length).toBeGreaterThan(0);
    for (const h of head) expect(b.rig.joints[h * 3]!).toBeGreaterThan(b.rig.joints[0]!);
  });

  test("the hoop snake rolls over the ground it covers", async () => {
    const c = ROSTER.find((x) => x.id === "hoop-snake")!, p = new Puppet(await load(c.id), body(c), c.archetype), f = newMatch(c, c).f[0];
    p.footing = RING;
    f.pos = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true; f.vel = { x: f.b.topSpeed, y: 0, z: 0 };
    let lowest = Infinity;
    for (let i = 0; i < 90; i++) { f.pos.x += f.vel.x / 60; p.update(f, 1 / 60, i, { x: 90, y: 0, z: 0 }); lowest = Math.min(lowest, p.headWorld()[0]!.y); }
    // its mouth goes over the top and under the bottom, which a ring that slid never did
    expect(lowest).toBeLessThan(body(c).height * 0.35);
  }, 30_000);
});
