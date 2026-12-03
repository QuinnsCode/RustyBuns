// The human as eqosys's character picker shows it (#5802): worn from an avatar, it sits on a seat its own height with
// its feet on the floor, its hands come up in front for the keys, and the hair and hats it doesn't have yet are the
// ones the picker marks "soon" (it wears the nearest instead).
import { expect, test } from "bun:test";
import * as THREE from "three";
import { defaultAvatar, PARTS } from "@rustybuns/util/avatar";
import { fromAvatar, human, playArms, seatOf, sit, wearsAsIs } from "../src/human.ts";

const at = (o: THREE.Object3D) => o.getWorldPosition(new THREE.Vector3());

test("sat on its seat with its feet down, then hands up and forward for the keys", () => {
  for (const build of PARTS.build) {
    const { build: b, outfit, palette } = fromAvatar({ ...defaultAvatar("Ada"), build });
    const body = human(b, outfit, palette), bn = body.bones;
    body.pose({ speed: 0 }, 0);
    body.root.updateMatrixWorld(true);
    const standing = at(bn.handR);

    sit(body, true);
    playArms(body, 0, "keys");
    body.root.updateMatrixWorld(true);
    const { hip, seat } = seatOf(body);
    expect(at(bn.hips).y).toBeCloseTo(hip, 3);
    expect(seat).toBeGreaterThan(0.35);
    expect(seat).toBeLessThan(0.6);
    // the feet still on the floor, under the knees
    for (const f of [bn.footR, bn.footL]) expect(Math.abs(at(f).y)).toBeLessThan(0.12);
    // both hands over the lap and ahead of the body (it faces +z)
    for (const h of [bn.handR, bn.handL]) {
      const p = at(h);
      expect(p.y).toBeGreaterThan(seat);
      expect(p.z).toBeGreaterThan(standing.z + 0.2);
    }
    body.dispose();
  }
});

test("two people of one build don't share a face, one person keeps theirs, and each eye has a coloured iris round a pupil", () => {
  const outfit = { top: "tee", hair: "short", hat: "none" } as const;
  const a = human("average", outfit, {}, 3), again = human("average", outfit, {}, 3), b = human("average", outfit, {}, 4);
  const pos = (h: ReturnType<typeof human>) => h.mesh.geometry.getAttribute("position");
  expect(pos(again)).toBe(pos(a));
  expect(pos(b)).not.toBe(pos(a));
  // the faces differ where a face is (above the chin, in front), not just in a number somewhere
  const pa = pos(a), pb = pos(b);
  expect(pb.count).toBe(pa.count);
  let moved = 0;
  for (let i = 0; i < pa.count; i++) if (pa.getY(i) > a.height - 0.2 && pa.getZ(i) > 0.06 && Math.abs(pa.getZ(i) - pb.getZ(i)) > 0.001) moved++;
  expect(moved).toBeGreaterThan(50);
  // the eye colour comes from the seed unless the palette names one
  const painted = (h: ReturnType<typeof human>, hex: string) => {
    const c = h.mesh.geometry.getAttribute("color"), want = new THREE.Color(hex);
    let n = 0;
    for (let i = 0; i < c.count; i++) if (Math.abs(c.getX(i) - want.r) + Math.abs(c.getY(i) - want.g) + Math.abs(c.getZ(i) - want.b) < 1e-4) n++;
    return n;
  };
  const blue = human("average", outfit, { iris: "#3366cc", pupil: "#010203" }, 3);
  expect(painted(blue, "#3366cc")).toBeGreaterThan(20);
  expect(painted(blue, "#010203")).toBeGreaterThan(20);
  expect(painted(a, "#3366cc")).toBe(0);
  for (const h of [a, again, b, blue]) h.dispose();
});

test("the hair and hats marked soon are the ones it wears as something else", () => {
  for (const [part, key] of [["hair", "hair"], ["hat", "hat"]] as const) {
    for (const v of PARTS[part]) {
      const worn = fromAvatar({ ...defaultAvatar("Ada"), [part]: v }).outfit[key];
      const same = v === "none" ? worn === (part === "hair" ? "bald" : "none") : worn === v;
      expect([part, v, wearsAsIs(part, v)]).toEqual([part, v, same]);
    }
  }
});

test("the skin changes by zone at no cost in triangles: coarse and oily on the nose, fine on the cheek, plain on the neck", () => {
  // the figure the climb's shots are of (#6405): its triangle count before the skin had zones
  const shot = human("average", { top: "puffer", hair: "short", hat: "none", pack: true }, {}, 1);
  expect(shot.mesh.geometry.index!.count / 3).toBe(25148);
  const outfit = { top: "tee", hair: "short", hat: "none" } as const;
  const a = human("average", outfit, {}, 3), again = human("average", outfit, {}, 3);
  const g = a.mesh.geometry, pos = g.getAttribute("position"), surface = g.getAttribute("surface"), zone = g.getAttribute("zone");
  expect([...again.mesh.geometry.getAttribute("zone").array]).toEqual([...zone.array]);
  const skin = [...Array(pos.count).keys()].filter((i) => surface.getX(i) === 1);
  const front = (pick: (i: number) => boolean) => skin.filter(pick).reduce((best, i) => (pos.getZ(i) > pos.getZ(best) ? i : best));
  const tip = front((i) => pos.getY(i) > a.height - 0.3);
  const cheek = front((i) => Math.abs(Math.abs(pos.getX(i)) - 0.04) < 0.005 && Math.abs(pos.getY(i) - pos.getY(tip)) < 0.01);
  const [fine, coarse, oily] = [0, 1, 2].map((k) => (i: number) => zone.array[i * 3 + k]!);
  expect(coarse!(tip)).toBeGreaterThan(0.8);
  expect(oily!(tip)).toBeGreaterThan(0.6);
  expect(fine!(tip)).toBeLessThan(0.2);
  expect(fine!(cheek)).toBeGreaterThan(0.5);
  expect(coarse!(cheek)).toBeLessThan(0.2);
  // the neck: the bare skin under the chin (the chin is about 7 cm under the nose tip; the tee's collar is a few cm lower,
  // and the hands, 40 cm down, are out of reach)
  const neck = skin.filter((i) => pos.getY(i) < pos.getY(tip) - 0.075 && pos.getY(i) > pos.getY(tip) - 0.3);
  expect(neck.length).toBeGreaterThan(20);
  for (const i of neck) expect(fine!(i) + coarse!(i) + oily!(i)).toBe(0);
  for (const h of [shot, a, again]) h.dispose();
});

test("the hairline thins into the skin over a few millimetres, recedes at the temples, and costs no triangles", () => {
  const shot = human("average", { top: "puffer", hair: "short", hat: "none", pack: true }, {}, 1);
  expect(shot.mesh.geometry.index!.count / 3).toBe(25148);
  const outfit = { top: "tee", hair: "short", hat: "none" } as const;
  const a = human("average", outfit, {}, 3), again = human("average", outfit, {}, 3);
  const g = a.mesh.geometry, pos = g.getAttribute("position"), surface = g.getAttribute("surface"), zone = g.getAttribute("zone");
  expect([...again.mesh.geometry.getAttribute("zone").array]).toEqual([...zone.array]);
  // on hair the zone's x is how thin it is: 1 at the edge, where the shader keeps only stray strands, 0 where it is full
  // (the brows are hair too; they sit under the 8 cm from the top of the head)
  const hair = [...Array(pos.count).keys()].filter((i) => surface.getX(i) === 2 && pos.getY(i) > a.height - 0.08);
  const thin = (i: number) => zone.getX(i);
  expect(hair.filter((i) => thin(i) > 0.9).length).toBeGreaterThan(50);
  expect(hair.filter((i) => thin(i) > 0.2 && thin(i) < 0.8).length).toBeGreaterThan(50);
  // up the middle of the forehead: from stray hairs to full hair over a few millimetres, not in one step
  const zs = hair.map((i) => pos.getZ(i)), z0 = (Math.min(...zs) + Math.max(...zs)) / 2;
  const turn = (i: number) => Math.abs(Math.atan2(pos.getX(i), pos.getZ(i) - z0));
  const mid = hair.filter((i) => turn(i) < 0.08 && pos.getZ(i) > z0);
  const low = Math.min(...mid.map((i) => pos.getY(i)));
  const full = Math.min(...mid.filter((i) => thin(i) === 0).map((i) => pos.getY(i)));
  expect(full - low).toBeGreaterThan(0.003);
  expect(full - low).toBeLessThan(0.025);
  // the line (where the hair is half thick) sits higher at the temple's corner than in the middle: a slight recession
  const line = (lo: number, hi: number) => Math.min(...hair.filter((i) => turn(i) > lo && turn(i) < hi && pos.getZ(i) > z0 && thin(i) < 0.5).map((i) => pos.getY(i)));
  const recess = line(0.5, 0.7) - line(0, 0.15);
  expect(recess).toBeGreaterThan(0.002);
  expect(recess).toBeLessThan(0.012);
  for (const h of [shot, a, again]) h.dispose();
});
