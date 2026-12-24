import { describe, expect, test } from "bun:test";
import { readdirSync } from "node:fs";
import { join } from "node:path";
import { rigFromWire } from "@rustybuns/rig";
import { jointed } from "../src/knees.ts";
import { int, obj, opt } from "@rustybuns/util/guard";
import { loadGlb } from "@rustybuns/rig/model";
import * as THREE from "three";
import { BeastRig, bipedOf, feetPaired, headAndTail, leglessOf, Puppet, quadOf, wingedOf, wingsOf, type Beast } from "../src/beasts.ts";
import { body, ROSTER } from "../src/roster.ts";
import { frames, newMatch, type Fighter } from "../src/sim.ts";

// Every sheet in beasts/ and in each pack's packs/<id>/beasts/ has been built (bun scripts/beasts.ts): a GLB and a rig sidecar whose feet match the
// sheet. Blender isn't needed here; the files are checked in.
const APP = join(import.meta.dir, "..");
const Expected = obj({ feet: int(0, 8), wings: opt(int(0, 8)) });
const sheets = (dir: string) => readdirSync(join(APP, dir)).filter((f) => f.endsWith(".json")).map((f) => [f.slice(0, -5), join(APP, dir, f)] as const);
const SHEETS = new Map([...sheets("beasts"), ...readdirSync(join(APP, "packs")).flatMap((p) => sheets(`packs/${p}/beasts`))]);
const ids = [...SHEETS.keys()];

async function beast(id: string): Promise<Beast> {
  const sheet = BeastRig(await Bun.file(join(APP, "public", "models", `${id}.rig.json`)).json());
  const model = await loadGlb(await Bun.file(join(APP, "public", "models", `${id}.glb`)).arrayBuffer(), id);
  const t = (a: number[]): [number, number, number] => [a[0]!, a[1]!, a[2]!];
  return jointed({ model, sheet, rig: rigFromWire({ ...sheet, grid: { ...sheet.grid, dims: t(sheet.grid.dims), origin: t(sheet.grid.origin) } }) });
}

describe("every beast sheet is built and rigged", () => {
  test.each(ids)("%s: a GLB, and a rig whose feet match the sheet, in pairs", async (id) => {
    const expected = Expected(await Bun.file(SHEETS.get(id)!).json());
    const b = await beast(id);
    expect(b.model.triangles).toBeGreaterThan(100);
    expect(b.sheet.feet.length).toBe(expected.feet);
    expect(feetPaired(b.rig, b.sheet.feet, b.sheet.extent)).toBe(true);
    if (expected.wings !== undefined) expect(b.sheet.wings.length).toBe(expected.wings);
    expect(b.rig.skinWeight.length).toBe(b.model.positions.length / 3 * 4);
  });
  test("every sheet is a fighter in the roster, and every fighter wears its own sheet", () => {
    expect(ROSTER.map((c) => c.id).sort()).toEqual([...ids].sort());
  });
});

describe("wings are the tips high up and out to the side", () => {
  // a 2 m tall, 2 m wide beast: joint 0 its root, then tips at (x, y, z)
  const rig = (tips: readonly (readonly [number, number, number])[]) => ({ rig: { joints: new Float32Array([0, 1, 0, ...tips.flat()]) }, tips: tips.map((_, i) => i + 1) });
  test.each([
    ["a wide pair counts with or without the sheet's count", [[-0.3, 1.5, 0.8], [-0.3, 1.5, -0.8]], [1, 2], [1, 2]],
    ["a pair folded upright over the back only with the sheet's count", [[-0.3, 1.9, 0.3], [-0.3, 1.9, -0.3]], [], [1, 2]],
    ["a lone horn on the centreline never", [[0.5, 1.9, 0.05], [-0.3, 1.9, 0.3], [-0.3, 1.9, -0.3]], [], [2, 3]],
    ["the count prefers the wide pair over a folded one", [[-0.3, 1.9, 0.3], [-0.3, 1.9, -0.3], [0, 1.2, 0.9], [0, 1.2, -0.9]], [3, 4], [3, 4]],
  ] as const)("%s", (_what, tips, loose, counted) => {
    const r = rig(tips);
    expect(wingsOf(r.rig, r.tips, 2, 2)).toEqual([...loose]);
    expect(wingsOf(r.rig, r.tips, 2, 2, 2)).toEqual([...counted]);
  });
});

type D = Record<"headX" | "headY" | "spread" | "frontX" | "frontY" | "rootY" | "tailY" | "h", number>;

describe("a puppet follows its fighter", () => {
  const c = ROSTER.find((x) => x.archetype === "tank")!;
  const fighter = (): Fighter => newMatch(c, c).f[0];

  test("standing still the feet stay planted; walking, they step and keep up", async () => {
    const b = await beast(c.id);
    const p = new Puppet(b, body(c));
    const f = fighter();
    f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
    for (let i = 0; i < 30; i++) p.update(f, 1 / 60, i);
    const before = p.feetWorld();
    for (let i = 30; i < 60; i++) p.update(f, 1 / 60, i);
    for (const [k, v] of p.feetWorld().entries()) expect(v.distanceTo(before[k]!)).toBeLessThan(0.03);
    // walk 4 m/s along +x for two seconds: every foot steps, and ends within a stride of where it rests
    f.vel = { x: 4, y: 0, z: 0 };
    let stepped = 0;
    for (let i = 60; i < 180; i++) {
      f.pos.x += 4 / 60;
      const was = p.feetWorld();
      p.update(f, 1 / 60, i);
      if (p.feetWorld().some((v, k) => v.distanceTo(was[k]!) > 1e-4)) stepped++;
    }
    expect(stepped).toBeGreaterThan(10);
    expect(p.drift()).toBeLessThan(2 * p.stride(4));
    // and all the bones moved into place: the root rides the fighter
    expect(p.group.position.x).toBeCloseTo(f.pos.x, 5);
  }, 30_000);

  test("in the air the feet let go of the ground", async () => {
    const b = await beast(c.id);
    const p = new Puppet(b, body(c));
    const f = fighter();
    f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.onGround = true;
    for (let i = 0; i < 20; i++) p.update(f, 1 / 60, i);
    f.onGround = false; f.pos.y = 2; f.vel.y = 3;
    for (let i = 20; i < 60; i++) p.update(f, 1 / 60, i);
    for (const v of p.feetWorld()) expect(v.y).toBeGreaterThan(1);
  }, 30_000);
});

describe("a puppet looks, swings its tail, and puts its body into an attack", () => {
  test("every beast has a head to look with; the long-tailed ones a tail", async () => {
    for (const id of ids) {
      const b = await beast(id);
      const { head, tail } = headAndTail(b.rig, b.sheet);
      expect(head.length).toBeGreaterThan(0);
      for (const t of head) expect(b.sheet.feet).not.toContain(t);
      if (id === "hodag" || id === "jersey-devil") expect(tail).not.toBeNull();
    }
  });

  // Hold an attack at the end of its wind-up and compare the head and front feet with the same beast standing.
  test.each([
    ["heavy", "the head thrusts forward", (head: number, _front: number) => expect(head).toBeGreaterThan(0.03)],
    ["launcher", "the front feet leave the ground", (_head: number, front: number) => expect(front).toBeGreaterThan(0.03)],
  ] as const)("%s: %s", async (slot, _what, check) => {
    const c = ROSTER.find((x) => x.archetype === "tank")!;
    const b = await beast(c.id);
    const pose = (attack: boolean) => {
      const p = new Puppet(b, body(c));
      const f = newMatch(c, c).f[0];
      f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
      let head = -Infinity, front = -Infinity;   // the peak while held: the strike is the extreme of the pose, not any one frame
      for (let i = 0; i < 80; i++) {
        if (attack) { f.state = "attack"; f.act = { move: f.moves[slot], hit: false, dive: false }; f.t = Math.min(i, frames(f.moves[slot], false, f.b.pace).startup); }
        p.update(f, 1 / 60, i, { x: 5, y: 0, z: 0 });
        head = Math.max(head, ...p.headWorld().map((v) => v.x)); front = Math.max(front, ...p.feetWorld().filter((v) => v.x > 0).map((v) => v.y));
      }
      return { head, front };
    };
    const rest = pose(false), hit = pose(true);
    check(hit.head - rest.head, hit.front - rest.front);
  }, 30_000);


  // A signature's own motion, held at `at` of its wind-up (1 is the strike) and compared with the same beast
  // throwing the same move without it.
  const measure = async (id: string, at: number, motion: boolean) => {
    const c = ROSTER.find((x) => x.id === id)!;
    const p = new Puppet(await beast(id), body(c), c.archetype);
    const f = newMatch(c, c).f[0];
    f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
    const move = motion ? f.moves.ultimate : { ...f.moves.ultimate, motion: undefined };
    const { startup } = frames(move, false, f.b.pace);
    for (let i = 0; i < 40; i++) {
      f.state = "attack"; f.act = { move, hit: false, dive: false }; f.t = Math.round(startup * at);
      p.update(f, 1 / 60, i, { x: 5, y: 0, z: 0 });
    }
    const head = p.headWorld(), front = p.feetWorld().filter((v) => v.x > 0), tail = p.tailWorld();
    return {
      headX: Math.max(...head.map((v) => v.x)), headY: Math.max(...head.map((v) => v.y)),
      spread: Math.max(...head.map((v) => v.z)) - Math.min(...head.map((v) => v.z)),
      frontX: Math.max(...front.map((v) => v.x)), frontY: Math.max(...front.map((v) => v.y)),
      rootY: p.rootWorld().y, tailY: tail?.y ?? 0, h: body(c).height,
    };
  };
  test.each([
    ["kelpie", "a grab reaches out through the wind-up", 0.65, (d: D) => { expect(d.headX).toBeGreaterThan(0.03 * d.h); expect(d.frontX).toBeGreaterThan(0.03 * d.h); }],
    ["kelpie", "a grab pulls the feet back on the strike", 1, (d: D) => { expect(d.frontX).toBeLessThan(0); }],
    ["hydra", "a shake swings the head tips apart", 1, (d: D) => { expect(Math.abs(d.spread)).toBeGreaterThan(0.03 * d.h); }],
    ["tanuki", "a drum bounces the body and beats the belly", 1, (d: D) => { expect(d.frontY).toBeGreaterThan(0.03 * d.h); expect(d.rootY).not.toBe(0); }],
    ["manticore", "a volley rears the tail", 0.65, (d: D) => { expect(d.tailY).toBeGreaterThan(0.1 * d.h); }],
    ["jersey-devil", "a shriek throws the head back and rears up", 1, (d: D) => { expect(d.headY).toBeGreaterThan(0.05 * d.h); expect(d.frontY).toBeGreaterThan(0.03 * d.h); }],
    ["tarasque", "a roll dips the body", 1, (d: D) => { expect(d.rootY).toBeLessThan(-0.02 * d.h); }],
  ] as const)("%s: %s", async (id, _what, at, check) => {
    const rest = await measure(id, at, false), hit = await measure(id, at, true);
    check({ ...(Object.fromEntries(Object.keys(rest).map((k) => [k, hit[k as keyof typeof hit] - rest[k as keyof typeof rest]])) as D), h: rest.h });
  }, 30_000);

  test("a strike stops where the bodies meet: with the other fighter close, the head stays on its own side", async () => {
    // a bruiser that strikes head first: the agropelter (the first bruiser) holds its branch out in front of its head,
    // so its blow lands branch first and the head stays behind by design (#7198)
    const c = ROSTER.find((x) => x.id === "sasquatch")!;
    const b = await beast(c.id);
    const strikeHead = (foe: number) => {
      const p = new Puppet(b, body(c), c.archetype);
      const f = newMatch(c, c).f[0];
      f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
      let head = -Infinity;
      for (let i = 0; i < 60; i++) {
        f.state = "attack"; f.act = { move: f.moves.heavy, hit: false, dive: false }; f.t = Math.min(i, frames(f.moves.heavy, false, f.b.pace).startup);
        p.update(f, 1 / 60, i, { x: foe, y: 0, z: 0 });
        head = Math.max(head, ...p.headWorld().map((v) => v.x));
      }
      return head;
    };
    const far = strikeHead(8);
    const near = far * 1.6;   // the other's middle: half of it is less than the open strike reaches
    expect(strikeHead(near)).toBeLessThan(near / 2 + 0.06); // the snap's overshoot pokes a hair past the middle
    expect(far).toBeGreaterThan(near / 2 + 0.05);
    // the sim lands a blow from up to a metre off; the body slides the rest, so the head arrives on the other's hide
    const r = body(c).radius, landed = 2 * r + 0.8;
    expect(strikeHead(landed)).toBeGreaterThan(landed - r - 0.15);
    expect(strikeHead(landed)).toBeLessThan(landed - r + 0.15);   // sinking a hand into it into it reads as the blow landing
  }, 30_000);
});

// #4685 round 22: stepping back from a blow, the solver stood the long flat foot on its toe and folded the ankle down
// under it, onto the grass, so the foot and claws lay on the ground apart from the leg
test.each(["yeti", "sasquatch", "hodag"])("the %s's feet stay flat on their legs through blows", async (id) => {
  const c = ROSTER.find((x) => x.id === id)!;
  const b = await beast(c.id);
  const p = new Puppet(b, body(c), c.archetype);
  const f = newMatch(c, c).f[0];
  f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
  const striker = { x: 3, y: 0, z: 0 };
  let tick = 0, sink = 0;
  for (let i = 0; i < 60; i++) p.update(f, 1 / 60, tick++, striker);
  for (let blow = 0; blow < 3; blow++) {
    f.state = "stun"; f.stun = 22;
    for (let i = 0; i < 40; i++) {
      f.stun = Math.max(0, f.stun - 1); if (f.stun === 0) f.state = "free"; p.update(f, 1 / 60, tick++, striker);
      for (const ft of b.sheet.feet) sink = Math.max(sink, p.jointLocal(ft)[1] - p.jointLocal(b.rig.parents[ft]!)[1]);
    }
  }
  expect(sink).toBeLessThan(0.06 * b.sheet.height);   // the ankle stays over the toe (it sank 0.1-0.15 of the height under it)
}, 30_000);

// #4740 round 26: the Yeti and the Sasquatch took a blow standing upright with a few degrees of lean, so a hit didn't land
// in a still. The whole body answers it now: the head is thrown back and aside within a tenth of a second and is still
// out there a third of a second on, at the 30 fps a busy page drops to as well as at 60.
test.each([["yeti", 60], ["sasquatch", 30]] as const)("a blow throws the %s's head back and holds it (%d fps)", async (id, fps) => {
  const c = ROSTER.find((x) => x.id === id)!;
  const b = await beast(c.id);
  const p = new Puppet(b, body(c), c.archetype);
  const f = newMatch(c, c).f[0];
  f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
  const striker = { x: 3, y: 0, z: 0.6 }, dt = 1 / fps, h = b.sheet.height;
  let tick = 0;
  for (let i = 0; i < fps; i++) p.update(f, dt, tick++, striker);
  // against where the body stands, so the knockback's slide doesn't count
  const head = () => p.headWorld()[0]!.sub(p.group.position);
  const rest = head(), moved: number[] = [];
  f.state = "stun"; f.stun = 22;
  for (let t = 0; t <= 0.36; t += dt) {
    f.stun = Math.max(0, f.stun - 60 * dt); if (f.stun === 0) f.state = "free";
    p.update(f, dt, tick++, striker);
    moved.push(head().distanceTo(rest) / h);
  }
  const at = (s: number) => moved[Math.round(s * fps) - 1]!;
  // the old lean moved it about 0.4 of the height at 0.12 s and 0.1 by 0.35 s; the recoil about 0.75 and 0.3
  expect(at(0.12)).toBeGreaterThan(0.55);
  expect(at(0.35)).toBeGreaterThan(0.2);
  expect(Math.max(...moved)).toBeLessThan(1);   // thrown, not flung off the body (an unstable spring at 30 fps did)
}, 30_000);

// #3915 round 9: a blow's curl eased straight back to rest. Now the spring swings past it: the chest arches up and the
// head rises over where it stood before it settles (main's head came back level, at most 0.01 of the height up).
test.each(["yeti", "rougarou"])("the %s's body rebounds past rest after a blow, then settles", async (id) => {
  const c = ROSTER.find((x) => x.id === id)!;
  const b = await beast(c.id);
  const p = new Puppet(b, body(c), c.archetype);
  const f = newMatch(c, c).f[0];
  f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
  const striker = { x: 3, y: 0, z: 0 }, h = b.sheet.height;
  let tick = 0;
  for (let i = 0; i < 60; i++) p.update(f, 1 / 60, tick++, striker);
  const headY = () => p.headWorld()[0]!.y - p.group.position.y;
  const rest = headY(), rise: number[] = [];
  f.state = "stun"; f.stun = 22;
  for (let i = 1; i <= 90; i++) {
    f.stun = Math.max(0, f.stun - 1); if (f.stun === 0) f.state = "free";
    p.update(f, 1 / 60, tick++, striker);
    rise.push((headY() - rest) / h);
  }
  expect(Math.max(...rise.slice(30, 54))).toBeGreaterThan(0.04);    // up over rest between 0.5 and 0.9 s
  expect(Math.abs(rise.at(-1)!)).toBeLessThan(0.05);                 // and back near it by 1.5 s
}, 30_000);

// #5185 round 12: the Rougarou's hips rode a free sine and rose past what its standing leg reached, so the planted foot
// came up off the ground and it ran on no foot at all (5% of frames at 0.6 of its top speed).
test("a running rougarou keeps a foot on the ground", async () => {
  const c = ROSTER.find((x) => x.id === "rougarou")!;
  const p = new Puppet(await beast(c.id), body(c), c.archetype);
  const f = newMatch(c, c).f[0], h = body(c).height, v = f.b.topSpeed * 0.6;
  f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
  for (let i = 0; i < 30; i++) p.update(f, 1 / 60, i);
  f.vel = { x: v, y: 0, z: 0 };
  let none = 0;
  for (let i = 30; i < 270; i++) {
    f.pos.x += v / 60;
    p.update(f, 1 / 60, i);
    if (i >= 90 && p.feetWorld().every((q) => q.y > 0.03 * h)) none++;
  }
  expect(none).toBeLessThanOrEqual(2);
}, 30_000);

// #5185 round 13: the sim keeps the two bodies' circles apart, but a long body reaches past its own: standing close, the
// Black Shuck's snout and shoulders sat 0.4 m inside the Wampus Cat's. The whole body gives ground until it is clear.
test("standing close, the black shuck keeps its body out of the wampus cat's", async () => {
  const c = ROSTER.find((x) => x.id === "black-shuck")!, o = ROSTER.find((x) => x.id === "wampus-cat")!;
  const p = new Puppet(await beast(c.id), body(c), c.archetype);
  const f = newMatch(c, o).f[0], r = body(o).radius, foe = { x: body(c).radius + r, y: 0, z: 0 };
  f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
  for (let i = 0; i < 60; i++) p.update(f, 1 / 60, i, foe, r);
  let into = -Infinity;
  p.group.traverse((b) => { if (b instanceof THREE.Bone) into = Math.max(into, b.getWorldPosition(new THREE.Vector3()).x - (foe.x - r)); });
  expect(into).toBeLessThan(0.05);
}, 30_000);

// #5185 round 11: flying chest down, a flyer's arms hung straight under the chest (the Jersey Devil's ahead of its hips,
// the Sasabonsam's 0.4 of its height below them). They sweep back along the flanks now.
test.each([
  ["jersey-devil", "behind the hips", (tip: { x: number; y: number }, _h: number) => expect(tip.x).toBeLessThan(0)],
  ["sasabonsam", "up along the body", (tip: { x: number; y: number }, h: number) => expect(tip.y).toBeGreaterThan(-0.32 * h)],
] as const)("the %s flies with its arms swept back: %s", async (id, _what, check) => {
  const c = ROSTER.find((x) => x.id === id)!;
  const p = new Puppet(await beast(c.id), body(c), c.archetype);
  const f = newMatch(c, c).f[0];
  f.pos = { x: 0, y: 2, z: 0 }; f.yaw = 0; f.onGround = false; f.flying = true; f.vel = { x: f.b.topSpeed * 0.8, y: 0, z: 0 };
  for (let i = 0; i < 120; i++) p.update(f, 1 / 60, i, { x: 0, y: 1, z: 10 });
  for (const l of p.limbsWorld()) check(l.drawn.sub(p.rootWorld()), body(c).height);
}, 30_000);

// #5185 round 10: a blow twisted a biped about 20 degrees away from it and the twist only eased off with the recoil, so
// it never came back square. Now it turns less, swings back past square, and settles.
test("a blow's twist swings the sasquatch back past square, then settles", async () => {
  const c = ROSTER.find((x) => x.id === "sasquatch")!;
  const p = new Puppet(await beast(c.id), body(c), c.archetype);
  const f = newMatch(c, c).f[0];
  f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
  const striker = { x: 3, y: 0, z: 0.6 }, body0 = p.group.children[0]!;
  let tick = 0;
  for (let i = 0; i < 60; i++) p.update(f, 1 / 60, tick++, striker);
  const yaw: number[] = [];
  f.state = "stun"; f.stun = 22;
  for (let i = 1; i <= 54; i++) {
    f.stun = Math.max(0, f.stun - 1); if (f.stun === 0) f.state = "free";
    p.update(f, 1 / 60, tick++, striker);
    yaw.push((body0.rotation.y * 180) / Math.PI);
  }
  const away = Math.sign(yaw[6]!), peak = Math.max(...yaw.map((y) => y * away));
  expect(peak).toBeGreaterThan(6);                                   // it still turns on the blow
  expect(peak).toBeLessThan(15);                                     // but not the 20 degrees it took
  expect(Math.min(...yaw.slice(15, 40).map((y) => y * away))).toBeLessThan(-1.5);   // past square the other way
  expect(Math.abs(yaw.at(-1)!)).toBeLessThan(2);                     // and square again by 0.9 s
}, 30_000);

// #7198: beasts walk their own way. An ape walks low and pitched forward, its arms drawn down to the ground ahead; the
// rest keep the plain walk.
test("the sasquatch and the agropelter walk like apes, low and hunched, the arms down; the yeti walks upright", async () => {
  const walk = async (id: string) => {
    const c = ROSTER.find((x) => x.id === id)!;
    const p = new Puppet(await beast(c.id), body(c), c.archetype), f = newMatch(c, c).f[0];
    f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
    let tick = 0;
    for (let i = 0; i < 60; i++) p.update(f, 1 / 60, tick++);
    const hips0 = p.rootWorld().y, v = 0.8 * p.tall;   // a brisk walk for its size
    f.vel = { x: v, y: 0, z: 0 };
    let lean = 0, hips = 0, hands = 0;
    for (let i = 0; i < 150; i++) {
      f.pos.x += v / 60; p.update(f, 1 / 60, tick++);
      if (i < 60) continue;
      lean += p.group.children[0]!.rotation.z / 90; hips += p.rootWorld().y / 90;
      const ls = p.limbsWorld(); hands += ls.reduce((a, l) => a + l.drawn.y, 0) / (ls.length || 1) / 90;
    }
    return { lean, drop: (hips0 - hips) / p.tall, hands: hands / p.tall, arms: p.limbsWorld().length };
  };
  const [sasquatch, agropelter, yeti] = await Promise.all(["sasquatch", "agropelter", "yeti"].map(walk));
  for (const ape of [sasquatch!, agropelter!]) {
    expect(ape.lean).toBeLessThan(-0.12);   // pitched forward over its arms (the plain walk leans about 0.03)
    expect(ape.drop).toBeGreaterThan(0.04);  // down on bent knees
  }
  for (const ape of [sasquatch!, agropelter!]) {
    expect(ape.arms).toBe(2);  // each arm its own chain from the chest (#7221: the sasquatch's hung off its hips)
    expect(ape.hands).toBeLessThan(0.25);  // the knuckles down by the feet, not swinging at the hips
  }
  expect(yeti!.lean).toBeGreaterThan(-0.06);
}, 30_000);

// #7198: the agropelter throws with its rubber-hose arm: the wind-up loops it up and back over the shoulder (the
// owner's drawing), the strike whips it through to the front. Before, the arm only hung and trailed the body's coil.
test("the agropelter winds its branch arm up behind its shoulder and whips it through", async () => {
  const c = ROSTER.find((x) => x.id === "agropelter")!;
  const p = new Puppet(await beast(c.id), body(c), c.archetype), f = newMatch(c, c).f[0];
  f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
  let tick = 0;
  for (let i = 0; i < 60; i++) p.update(f, 1 / 60, tick++);
  const hand = () => p.limbsWorld().reduce((a, l) => (l.drawn.y > a.y ? l.drawn : a), new THREE.Vector3(0, -Infinity, 0)).clone();
  const ahead = () => p.limbsWorld().reduce((a, l) => (l.drawn.x > a.x ? l.drawn : a), new THREE.Vector3(-Infinity, 0, 0)).clone();
  const rest = hand(), front = ahead(), fr = frames(f.moves.heavy, false, f.b.pace);
  f.state = "attack"; f.act = { move: f.moves.heavy, hit: false, dive: false };
  let up = rest;
  for (let t = 0; t < Math.round(fr.startup * 0.7); t++) { f.t = t; p.update(f, 1 / 60, tick++); up = hand(); }
  for (let t = Math.round(fr.startup * 0.7); t < fr.startup + fr.active; t++) { f.t = t; p.update(f, 1 / 60, tick++); }
  const through = ahead();
  expect(up.y - rest.y).toBeGreaterThan(0.3 * p.tall);    // the hand comes up off the ground to over the shoulder (CI: 0.38)
  expect(up.x).toBeLessThan(rest.x);                       // and back behind where it hung
  expect(through.x - front.x).toBeGreaterThan(0.1 * p.tall); // the strike flings it out ahead (CI: 0.18)
}, 30_000);

// #7224: four feet keep time. A walk lifts one foot at a time, the hind before the front on each side (left hind,
// left front, right hind, right front, a quarter apart); a trot lifts the diagonal pairs together. The old stepping
// moved both hinds, then both fronts, a hop at every pace.
test.each([["walk", 0.8], ["trot", 1.8]] as const)("the black shuck's feet %s in a dog's order", async (pace, perHeight) => {
  const c = ROSTER.find((x) => x.id === "black-shuck")!;
  const b = await beast(c.id), p = new Puppet(b, body(c), c.archetype), f = newMatch(c, c).f[0];
  f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
  // each foot by where it stands: front or hind, left or right
  const homes = b.sheet.feet.map((tip) => [b.rig.joints[tip * 3]!, b.rig.joints[tip * 3 + 2]!] as const);
  const midZ = homes.reduce((a, [, z]) => a + z, 0) / 4, xs = homes.map(([x]) => x).sort((a, b) => b - a);
  const name = homes.map(([x, z]) => (z > midZ ? "R" : "L") + (x >= xs[1]! ? "F" : "H"));
  const lifts: string[][] = [], air = name.map(() => false), at: [string, number][] = [];
  let tick = 0;
  for (let i = 0; i < 60; i++) p.update(f, 1 / 60, tick++);
  const v = perHeight * p.tall;
  for (let i = 0; i < 240; i++) {
    f.vel = { x: v, y: 0, z: 0 }; f.pos.x += v / 60;
    // a foot is up once it rises past 3% of the height, and down again under 1% (the drawn foot wobbles a little)
    p.update(f, 1 / 60, tick++);
    const ys = p.feetWorld().map((w) => w.y), up = name.filter((_, k) => !air[k] && ys[k]! > 0.03 * p.tall);
    ys.forEach((y, k) => { air[k] = air[k] ? y > 0.01 * p.tall : y > 0.03 * p.tall; });
    if (i > 90 && up.length) { lifts.push(up.sort()); for (const u of up) at.push([u, i]); }
  }
  const seq = lifts.map((l) => l.join("+")).join(" ");
  if (pace === "walk") {
    expect(lifts.every((l) => l.length === 1)).toBe(true);                       // one foot at a time
    expect(`${seq} `).toMatch(/(LH LF RH RF |LF RH RF LH |RH RF LH LF |RF LH LF RH )/);  // round the body in order
  } else {
    // the diagonals together (within 3 frames), never two feet of one side
    const near = (a: string, b: string) => at.some(([n, t]) => n === a && at.some(([m, u]) => m === b && Math.abs(t - u) <= 3));
    expect(at.length).toBeGreaterThan(6);
    expect(near("LH", "RF") && near("LF", "RH")).toBe(true);
    expect(near("LH", "LF") || near("RH", "RF")).toBe(false);
  }
}, 30_000);

// #7224: the four-legged kinds ride the same footfall their own way. A reptile's spine swings side to side with each
// step where a horse's stays level; a heavy beast rocks its weight as it stands, where a plain one stands square.
test("a dragon's spine swings as it walks and a kelpie's stays level; a tarasque rocks as it stands", async () => {
  const run = async (id: string, perHeight: number) => {
    const c = ROSTER.find((x) => x.id === id)!;
    const p = new Puppet(await beast(c.id), body(c), c.archetype), f = newMatch(c, c).f[0];
    f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
    const v = perHeight * p.tall, yaw: number[] = [], roll: number[] = [];
    for (let i = 0; i < 360; i++) {
      f.vel = { x: v, y: 0, z: 0 }; f.pos.x += v / 60;
      p.update(f, 1 / 60, i);
      if (i < 90) continue;
      const r = p.group.children[0]!.rotation;
      yaw.push(r.y); roll.push(r.x);
    }
    const spread = (a: number[]) => Math.max(...a) - Math.min(...a);
    return { yaw: spread(yaw), roll: spread(roll) };
  };
  const [dragon, kelpie, tarasque, yeti] = await Promise.all([run("red-dragon", 0.8), run("kelpie", 0.8), run("tarasque", 0), run("yeti", 0)]);
  expect(dragon!.yaw).toBeGreaterThan(0.05);              // about 3 degrees each way
  expect(kelpie!.yaw).toBeLessThan(dragon!.yaw / 3);
  expect(tarasque!.roll).toBeGreaterThan(0.03);           // the standing weight rocks side to side
  expect(yeti!.roll).toBeLessThan(tarasque!.roll * 0.65);   // every beast keeps its small standing sway (#5185)
}, 30_000);

test("every four-footed beast has a kind but the trout on legs and the hares", async () => {
  const left: string[] = [];
  for (const [id, path] of SHEETS) if (Expected(await Bun.file(path).json()).feet === 4 && !quadOf(id)) left.push(id);
  expect(left.sort()).toEqual(["fur-bearing-trout", "jackalope", "wolpertinger"]);
});

// #7291: the four-legged kinds strike their own way and the hares bound. Through a heavy blow a reptile's tail swings
// across against the wind-up and whips back past rest, where a horse's moves less; a jackalope's hinds leave the
// ground as a pair, the way a hare's do, where a dog's go one at a time.
test("a dragon's tail whips through its strike and a kelpie's moves less; a jackalope's hinds bound together", async () => {
  const swing = async (id: string) => {
    const c = ROSTER.find((x) => x.id === id)!;
    const p = new Puppet(await beast(c.id), body(c), c.archetype), f = newMatch(c, c).f[0];
    f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
    for (let i = 0; i < 60; i++) p.update(f, 1 / 60, i);
    const fr = frames(f.moves.heavy, false, f.b.pace), zs: number[] = [];
    for (let i = 0; i < fr.startup + fr.active + fr.recovery; i++) {
      f.state = "attack"; f.act = { move: f.moves.heavy, hit: false, dive: false }; f.t = i;
      p.update(f, 1 / 60, 60 + i, { x: 8, y: 0, z: 0 });
      zs.push((p.tailWorld()!.z - p.rootWorld().z) / p.tall);
    }
    return Math.max(...zs) - Math.min(...zs);
  };
  const [dragon, kelpie] = await Promise.all([swing("red-dragon"), swing("kelpie")]);
  expect(dragon).toBeGreaterThan(0.45);          // across about half its height (0.26 before the follow-through)
  expect(kelpie).toBeLessThan(dragon * 0.75);

  const c = ROSTER.find((x) => x.id === "jackalope")!;
  const b = await beast(c.id), p = new Puppet(b, body(c), c.archetype), f = newMatch(c, c).f[0];
  f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
  const homes = b.sheet.feet.map((tip) => [b.rig.joints[tip * 3]!, b.rig.joints[tip * 3 + 2]!] as const);
  const midZ = homes.reduce((a, [, z]) => a + z, 0) / 4, xs = homes.map(([x]) => x).sort((a, b) => b - a);
  const name = homes.map(([x, z]) => (z > midZ ? "R" : "L") + (x >= xs[1]! ? "F" : "H"));
  const air = name.map(() => false), at: [string, number][] = [];
  for (let i = 0; i < 60; i++) p.update(f, 1 / 60, i);
  const v = 1.2 * p.tall;
  for (let i = 0; i < 240; i++) {
    f.vel = { x: v, y: 0, z: 0 }; f.pos.x += v / 60;
    p.update(f, 1 / 60, 60 + i);
    const ys = p.feetWorld().map((w) => w.y);
    ys.forEach((y, k) => { if (!air[k] && y > 0.03 * p.tall && i > 90) at.push([name[k]!, i]); air[k] = air[k] ? y > 0.01 * p.tall : y > 0.03 * p.tall; });
  }
  const near = (a: string, b: string) => at.some(([n, t]) => n === a && at.some(([m, u]) => m === b && Math.abs(t - u) <= 3));
  expect(at.filter(([n]) => n.endsWith("H")).length).toBeGreaterThan(3);
  expect(near("LH", "RH")).toBe(true);
}, 30_000);

// #7352: the two-legged kinds walk, stand, strike and fall their own way. A frog-man's feet leave the ground together,
// where an oni's go one at a time; a lizard man strides pitched forward over its long legs, where an oni stands tall;
// and every two-footed walker but the apes and the flyers has a kind.
test("a frogman hops on both feet and an oni steps; a lizard man strides pitched forward; every walker on two feet has a kind", async () => {
  const walk = async (id: string, perHeight: number) => {
    const c = ROSTER.find((x) => x.id === id)!;
    const p = new Puppet(await beast(c.id), body(c), c.archetype), f = newMatch(c, c).f[0];
    f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
    for (let i = 0; i < 60; i++) p.update(f, 1 / 60, i);
    const v = perHeight * p.tall, air = [false, false], lifts: number[][] = [];
    let lean = 0;
    for (let i = 0; i < 240; i++) {
      f.vel = { x: v, y: 0, z: 0 }; f.pos.x += v / 60;
      p.update(f, 1 / 60, 60 + i);
      const ys = p.feetWorld().map((w) => w.y);
      ys.forEach((y, k) => { if (!air[k] && y > 0.03 * p.tall && i > 90) lifts.push([k, i]); air[k] = air[k] ? y > 0.01 * p.tall : y > 0.03 * p.tall; });
      if (i > 90) lean += p.group.children[0]!.rotation.z / 150;
    }
    // how many lifts had the other foot leave within 3 frames of it
    const paired = lifts.filter(([k, t]) => lifts.some(([m, u]) => m !== k && Math.abs(t! - u!) <= 3)).length;
    return { lifts: lifts.length, paired, lean };
  };
  const [frog, oni, lizard] = await Promise.all([walk("loveland-frogman", 0.8), walk("oni", 0.8), walk("lizard-man", 0.8)]);
  expect(frog!.lifts).toBeGreaterThan(3);
  expect(frog!.paired).toBe(frog!.lifts);    // every hop both feet together
  expect(oni!.lifts).toBeGreaterThan(3);
  expect(oni!.paired).toBe(0);               // one foot, then the other
  expect(lizard!.lean).toBeLessThan(oni!.lean - 0.06);   // pitched forward over its legs, about 4 degrees past an oni

  const flyers = new Set(ROSTER.filter((c) => c.archetype === "flyer").map((c) => c.id));
  const left: string[] = [];
  for (const [id, path] of SHEETS) {
    const e = Expected(await Bun.file(path).json());
    if (e.feet === 2 && !e.wings && !flyers.has(id) && !bipedOf(id)) left.push(id);
  }
  expect(left.sort()).toEqual(["agropelter", "sasquatch"]);
}, 30_000);

// #7352: the last families. The ushi-oni walks on two tripods (front and hind of one side with the middle of the other),
// never both front feet at once; a serpent crawls in waves, yawing side to side, where a worm stretches long and bunches
// short and never yaws; a roc beats its wings slower than a kongamato; and every beast but the apes, the trout and the
// jackalope has a kind.
test("the ushi-oni walks on tripods; a serpent waves and a worm pushes; a roc beats slower than a kongamato; every beast has a kind", async () => {
  const setup = async (id: string) => {
    const c = ROSTER.find((x) => x.id === id)!;
    const p = new Puppet(await beast(c.id), body(c), c.archetype), f = newMatch(c, c).f[0];
    f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
    for (let i = 0; i < 60; i++) p.update(f, 1 / 60, i);
    return { p, f };
  };
  const crawl = async (id: string) => {
    const { p, f } = await setup(id), v = 0.8 * p.tall, pivot = p.group.children[0]!;
    const yaw: number[] = [], len: number[] = [], air = new Map<number, boolean>(), lifts: [number, number][] = [];
    for (let i = 0; i < 240; i++) {
      f.vel = { x: v, y: 0, z: 0 }; f.pos.x += v / 60;
      p.update(f, 1 / 60, 60 + i);
      if (i < 60) continue;
      yaw.push(pivot.rotation.y); len.push(pivot.scale.x);
      p.feetWorld().forEach((w, k) => { const up = w.y > 0.02 * p.tall; if (up && !air.get(k)) lifts.push([k, i]); air.set(k, up); });
    }
    const span = (a: number[]) => Math.max(...a) - Math.min(...a);
    return { p, yaw: span(yaw), len: span(len), lifts };
  };
  const [six, snake, worm] = await Promise.all([crawl("ushi-oni"), crawl("imugi"), crawl("olgoi-khorkhoi")]);
  // the two front feet (the furthest forward on each side) never lift within 3 frames of each other
  const oni = await beast("ushi-oni");
  const at = oni.sheet.feet.map((tip, k) => ({ k, x: oni.rig.joints[tip * 3]!, z: oni.rig.joints[tip * 3 + 2]! }));
  const mid = at.reduce((a, o) => a + o.z, 0) / at.length;
  const front = (side: boolean) => at.filter((o) => (o.z > mid) === side).sort((a, b) => b.x - a.x)[0]!.k;
  const [fa, fb] = [front(true), front(false)];
  const fronts = six.lifts.filter(([k]) => k === fa || k === fb);
  expect(fronts.length).toBeGreaterThan(3);
  expect(fronts.some(([k, t]) => fronts.some(([m, u]) => m !== k && Math.abs(t - u) <= 3))).toBe(false);
  expect(snake.yaw).toBeGreaterThan(0.15);   // the body yaws with its waves
  expect(worm.yaw).toBeLessThan(0.02);
  expect(worm.len).toBeGreaterThan(0.15);    // long and thin, then short and fat
  expect(snake.len).toBeLessThan(0.08);

  // flying, the body heaves with each downstroke: count the strokes in four seconds
  const beats = async (id: string) => {
    const { p, f } = await setup(id), pivot = p.group.children[0]!;
    f.onGround = false; f.flying = true; f.pos.y = 2;
    let n = 0, last = 0, rising = false;
    for (let i = 0; i < 240; i++) {
      p.update(f, 1 / 60, 60 + i);
      const y = pivot.rotation.z, up = y > last;
      if (rising && !up && i > 30) n++;
      rising = up; last = y;
    }
    return n;
  };
  const [roc, bat] = await Promise.all([beats("roc"), beats("kongamato")]);
  expect(roc).toBeGreaterThan(3);
  expect(bat).toBeGreaterThan(roc * 1.6);

  const left: string[] = [];
  for (const id of SHEETS.keys()) if (!quadOf(id) && !bipedOf(id) && !wingedOf(id) && !leglessOf(id) && id !== "ushi-oni") left.push(id);
  expect(left.sort()).toEqual(["agropelter", "fur-bearing-trout", "jackalope", "sasquatch"]);
}, 30_000);

// #7222: feet were planted further ahead and behind than the leg reaches, so the solver dragged them along the ground.
// The jackalope's legs all hang from one joint and hold a foot down in far less room than their bones' length says.
test("a walking jackalope's feet stay put on the ground while they bear weight", async () => {
  const c = ROSTER.find((x) => x.id === "jackalope")!;
  const p = new Puppet(await beast(c.id), body(c), c.archetype);
  const f = newMatch(c, c).f[0], h = body(c).height, v = f.b.topSpeed * 0.35;
  f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
  for (let i = 0; i < 30; i++) p.update(f, 1 / 60, i);
  f.vel = { x: v, y: 0, z: 0 };
  // how far each foot travels along the ground from the frame after it touches down until it lifts
  let worst = 0;
  const down: (THREE.Vector3 | null)[] = p.feetWorld().map(() => null);
  for (let i = 30; i < 330; i++) {
    f.pos.x += v / 60;
    p.update(f, 1 / 60, i);
    if (i < 90) continue;
    for (const [k, q] of p.feetWorld().entries()) {
      if (q.y > 0.03 * h) { down[k] = null; continue; }
      const at = down[k];
      if (at) worst = Math.max(worst, Math.hypot(q.x - at.x, q.z - at.z));
      else down[k] = q.clone();
    }
  }
  // it was half its height; a little catch-up as a quick foot lands is left
  expect(worst / h).toBeLessThan(0.25);
}, 30_000);
