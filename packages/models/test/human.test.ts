// The human as eqosys's character picker shows it (#5802): worn from an avatar, it sits on a seat its own height with
// its feet on the floor, its hands come up in front for the keys, and the hair and hats it doesn't have yet are the
// ones the picker marks "soon" (it wears the nearest instead).
import { expect, test } from "bun:test";
import * as THREE from "three";
import { defaultAvatar, FACE, PARTS, TUNE, type Avatar } from "@rustybuns/util/avatar";
import { avatarBody, fromAvatar, HEAD_CM, human, NECK_CM, playArms, seatOf, sit, wearsAsIs } from "../src/human.ts";

// The triangles of the figure the people climb (#6405) shoots. Detail rounds move points and add none; round 15 gave the
// neck finer rings of more points, the torso under it keeping its 20 (25,148 before it); round 21 made each ear a sheet
// of 28 rows by 44 (26,348 before it); round 22 laid the hair in locks on twice the columns, 192 (30,684 before it);
// round 24 took the two rings of skin off each brow's edge (34,716 before it).
const SHOT_TRIS = 34332;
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

// The Face tab, each test on one thing: the choices, the sliders, and what must not change a face.
const base: Avatar = { ...defaultAvatar("Ada"), face: "oval", eyes: "dot", brows: "soft", nose: "round", mouth: "flat", beard: "none", glasses: "none", cheeks: "none", eyeSize: 0, eyeGap: 0, eyeHeight: 0, browHeight: 0, noseSize: 0, mouthSize: 0, mouthHeight: 0 };
const mesh = (a: Avatar, seed?: number) => { const h = avatarBody(a, seed), p = h.mesh.geometry.getAttribute("position"); h.dispose(); return p; };
/** How far the furthest point moved from the plain face, in millimetres; a mesh of other points (no brows, a tongue) is another face. */
const moved = (a: Avatar) => {
  const p = mesh(a), plain = mesh(base);   // kept after the first time
  if (p.count !== plain.count) return Infinity;
  let far = 0;
  for (let i = 0; i < p.count; i++) far = Math.max(far, Math.hypot(p.getX(i) - plain.getX(i), p.getY(i) - plain.getY(i), p.getZ(i) - plain.getZ(i)));
  return far * 1000;
};

test("every choice on the Face tab makes its own face, or says soon", () => {
  const choices = { eyes: PARTS.eyes, mouth: PARTS.mouth, glasses: PARTS.glasses, ...FACE };
  for (const k of ["eyes", "mouth", "glasses", "face", "brows", "nose", "beard", "cheeks"] as const) for (const v of choices[k]) {
    if (v === base[k]) continue;
    const mm = moved({ ...base, [k]: v });
    expect([k, v, wearsAsIs(k, v)]).toEqual([k, v, mm > 0]);
    if (mm > 0) expect([k, v, mm > 2]).toEqual([k, v, true]);   // far enough to see
  }
});

test("every slider on the Face tab changes the face at both its ends", () => {
  for (const k of TUNE) for (const n of [-3, 3]) if (k !== "height") expect([k, n, moved({ ...base, [k]: n }) > 2]).toEqual([k, n, true]);
});

test("the name and the skin's colour never change the face", () => {
  const plain = mesh(base);
  // the same person in the maker (no name) and in the room (seeded from one), down to the eyes' colour; and in any skin
  expect(mesh(base, 1234)).toBe(plain);
  expect(fromAvatar(base).palette.iris).toBeDefined();
  for (const skin of PARTS.skin) expect(mesh({ ...base, skin })).toBe(plain);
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
  expect(shot.mesh.geometry.index!.count / 3).toBe(SHOT_TRIS);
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
  // the neck: the bare skin under the chin (the chin is about 8 cm under the nose tip, the canon's 7 from the nose's base
  // to the chin and the tip a centimetre over its base; the tee's collar is a few cm lower, and the hands, 40 cm down, are
  // out of reach; the neck's rings are a centimetre or so apart, so between the chin and the collar there are about twenty)
  const neck = skin.filter((i) => pos.getY(i) < pos.getY(tip) - 0.085 && pos.getY(i) > pos.getY(tip) - 0.3);
  expect(neck.length).toBeGreaterThan(10);
  for (const i of neck) expect(fine!(i) + coarse!(i) + oily!(i)).toBe(0);
  for (const h of [shot, a, again]) h.dispose();
});

test("the hairline thins into the skin over a few millimetres, recedes at the temples, and costs no triangles", () => {
  const shot = human("average", { top: "puffer", hair: "short", hat: "none", pack: true }, {}, 1);
  expect(shot.mesh.geometry.index!.count / 3).toBe(SHOT_TRIS);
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
  const full = Math.min(...mid.flatMap((i) => (thin(i) === 0 ? [pos.getY(i)] : [])));
  expect(full - low).toBeGreaterThan(0.003);
  // (round 22 softened the fringe: the locks' tips reach down past the line, about 2.5 cm from the lowest to full)
  expect(full - low).toBeLessThan(0.03);
  // the line (where the hair is half thick) sits higher at the temple's corner than in the middle: a slight recession
  const line = (lo: number, hi: number) => Math.min(...hair.flatMap((i) => (turn(i) > lo && turn(i) < hi && pos.getZ(i) > z0 && thin(i) < 0.5 ? [pos.getY(i)] : [])));
  const recess = line(0.5, 0.7) - line(0, 0.15);
  expect(recess).toBeGreaterThan(0.002);
  expect(recess).toBeLessThan(0.012);
  for (const h of [shot, a, again]) h.dispose();
});

test("the mouth has a cupid's bow over a fuller lower lip, sized by the face canon, and a philtrum's ridges over it", () => {
  // the lips painted a colour nothing else has (no red, no blue: their own flush and shade only scale it) and the line
  // where they meet (the mouth's inside, the pupil slot) another
  const outfit = { top: "tee", hair: "short", hat: "none" } as const, palette = { skin: "#c08060", lips: "#00ff00", pupil: "#0000ff" };
  const a = human("average", outfit, palette, 3, { lips: 0 }), again = human("average", outfit, palette, 3, { lips: 0 });
  // the climb's shot figure (#6405) keeps its triangle count: the mouth's points moved, none were added
  const shot = human("average", { top: "puffer", hair: "short", hat: "none", pack: true }, {}, 1);
  expect(shot.mesh.geometry.index!.count / 3).toBe(SHOT_TRIS);
  const g = a.mesh.geometry, pos = g.getAttribute("position"), col = g.getAttribute("color");
  const all = [...Array(pos.count).keys()];
  const tip = all.filter((i) => pos.getY(i) > a.height - 0.3).reduce((b, i) => (pos.getZ(i) > pos.getZ(b) ? i : b));
  // under the nose: the tear ducts are lips too, and the pupils are the eyes'
  const below = (i: number) => pos.getY(i) < pos.getY(tip) - 0.005 && pos.getY(i) > pos.getY(tip) - 0.06;
  const red = all.filter((i) => below(i) && col.getX(i) === 0 && col.getZ(i) === 0 && col.getY(i) > 0);
  // the mouth's inside between the red's top and bottom (the nostrils, over it, are that slot too)
  const ys = red.map((i) => pos.getY(i));
  const inside = all.filter((i) => below(i) && pos.getY(i) > Math.min(...ys) && pos.getY(i) < Math.max(...ys) && col.getX(i) === 0 && col.getY(i) === 0 && col.getZ(i) > 0);
  expect(red.length).toBeGreaterThan(200);
  expect(inside.length).toBeGreaterThan(20);
  const line = inside.reduce((s, i) => s + pos.getY(i), 0) / inside.length;
  const xs = red.map((i) => pos.getX(i)), width = Math.max(...xs) - Math.min(...xs);
  const band = (x0: number) => red.flatMap((i) => (Math.abs(Math.abs(pos.getX(i)) - x0) < width * 0.02 ? [pos.getY(i)] : []));
  // the canon: 5.2 cm corner to corner, the upper red 0.85 cm at its peaks, the lower 1.0 cm, the peaks 1.1 cm apart
  const peakX = width * (0.55 / 5.2), upper = Math.max(...band(peakX)) - line, lower = line - Math.min(...band(0));
  expect((upper + lower) / width).toBeGreaterThan((1.85 / 5.2) * 0.8);
  expect((upper + lower) / width).toBeLessThan((1.85 / 5.2) * 1.2);
  expect(upper / lower).toBeGreaterThan(0.85 * 0.85);
  expect(upper / lower).toBeLessThan(0.85 * 1.15);
  // the bow: the border dips under the philtrum, well short of the peaks, and comes down again toward the corners
  const middle = Math.max(...band(0)) - line;
  expect(middle / upper).toBeLessThan(0.85);
  expect(middle / upper).toBeGreaterThan(0.6);
  expect(Math.max(...band(width * 0.35)) - line).toBeLessThan(upper);
  // the philtrum: a few millimetres over the bow, the skin over the ridges stands out further than over the groove between
  const skinOver = (x0: number) => Math.max(...all.flatMap((i) => (!red.includes(i) && below(i) && Math.abs(Math.abs(pos.getX(i)) - x0) < 0.0012
    && pos.getY(i) > line + upper + 0.002 && pos.getY(i) < line + upper + 0.006 ? [pos.getZ(i)] : [])));
  expect(skinOver(peakX * 0.9) - skinOver(0)).toBeGreaterThan(0.0004);
  // one seed, one mouth
  expect([...again.mesh.geometry.getAttribute("color").array]).toEqual([...col.array]);
  for (const h of [shot, a, again]) h.dispose();
});

test("a woman's nose is shorter than a man's: about 5.0 cm from its root to its base, the canon's 5.4 being a man's", () => {
  const face = { jaw: 0, chin: 0, brow: 0, cheeks: 0, nose: 0, noseWidth: 0, eyes: 0, eyeGap: 0, lips: 0 };
  const build = { height: 1.75, frame: 0, mass: 0, muscle: 0, belly: 0, bust: 0, legs: 0 };
  // the nostrils under the tip (the pupils' slot, painted pure blue): the highest of it near the midline (the mouth's inside is lower, the pupils
  // further out); the eyes sit at the same height on both heads, as the height is the same
  const tipY = (frame: number) => {
    const body = human({ ...build, frame }, { top: "tee", hair: "bald", hat: "none" }, { pupil: "#0000ff" }, 1, face);
    const g = body.mesh.geometry, pos = g.getAttribute("position"), col = g.getAttribute("color");
    let top = -Infinity;
    for (let i = 0; i < pos.count; i++) {
      const dark = col.getX(i) === 0 && col.getY(i) === 0 && col.getZ(i) > 0;
      if (dark && Math.abs(pos.getX(i)) < 0.01 && pos.getY(i) > body.height - 0.3) top = Math.max(top, pos.getY(i));
    }
    return top;
  };
  const shorter = tipY(-1) - tipY(1);
  expect(shorter).toBeGreaterThan(0.0025);
  expect(shorter).toBeLessThan(0.006);
});

test("the skull has a real head's sizes, a profile that leans back from the brow to the chin, and a jaw that climbs to the ear", () => {
  const body = human("average", { top: "tee", hair: "bald", hat: "none" }, {}, 1, { jaw: 0, brow: 0, cheeks: 0, nose: 0, noseWidth: 0, eyes: 0, eyeGap: 0, lips: 0 });
  const g = body.mesh.geometry, pos = g.getAttribute("position"), idx = g.getIndex()!;
  // the skull is the piece of the mesh that holds the top of the head (the nose, the ears, the eyes are pieces of their own)
  const parent = Int32Array.from({ length: pos.count }, (_, i) => i);
  const root = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!; return i; };
  for (let t = 0; t < idx.count; t += 3) for (const k of [1, 2]) parent[root(idx.getX(t + k))] = root(idx.getX(t));
  let top = 0;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) > pos.getY(top)) top = i;
  const pts = Array(pos.count).keys().filter((i) => root(i) === root(top)).map((i) => [pos.getX(i), pos.getY(i), pos.getZ(i)] as const).toArray();
  const eye = body.height - 0.117, cm = (v: number) => v * 100;
  const mid = (y0: number, y1: number) => Math.max(...pts.flatMap(([x, y, z]) => (Math.abs(x) < 0.005 && y > eye + y0 && y < eye + y1 ? [z] : [])));
  const chin = Math.min(...pts.flatMap(([x, y, z]) => (Math.abs(x) < 0.01 && z > 0.05 ? [y] : [])));
  // the norms, to within half a centimetre
  expect(Math.abs(cm(pos.getY(top) - chin) - HEAD_CM.vGn)).toBeLessThan(0.5);
  expect(Math.abs(cm(2 * Math.max(...pts.flatMap(([x, y]) => (y > eye ? [Math.abs(x)] : [])))) - HEAD_CM.euEu)).toBeLessThan(0.5);
  expect(Math.abs(cm(mid(0.005, 0.04) - Math.min(...pts.map(([, , z]) => z))) - HEAD_CM.gOp)).toBeLessThan(0.5);
  // in profile the chin sits well behind the brow (it had stood as far forward as the brow: a face that was one plane)
  expect(cm(mid(0.005, 0.04) - mid(-0.105, -0.095))).toBeGreaterThan(1.5);
  // the jaw's lower edge climbs from the chin to its angle: halfway back to the ear it is a few cm over the chin's bottom
  const under = pts.filter(([x, , z]) => Math.abs(x) > 0.03 && Math.abs(z - 0.03) < 0.005);
  expect(cm(Math.min(...under.map(([, y]) => y)) - chin)).toBeGreaterThan(2);
  // the chin's bottom is broad: half a centimetre over it, the chin is over 5.5 cm across (it was a 4 cm knob hanging
  // under the jaw, a double chin)
  const low = pts.filter(([, y, z]) => Math.abs(y - chin - 0.005) < 0.0015 && z > 0.04);
  expect(cm(2 * Math.max(...low.map(([x]) => Math.abs(x))))).toBeGreaterThan(5.5);
  body.dispose();
});

test("the neck is as thick as a real one, its muscle stands out at each side, and a tee's neckline shows the throat", () => {
  const face = { jaw: 0, chin: 0, brow: 0, cheeks: 0, nose: 0, noseWidth: 0, eyes: 0, eyeGap: 0, lips: 0 };
  const body = human("average", { top: "tee", hair: "bald", hat: "none" }, {}, 1, face);
  const g = body.mesh.geometry, pos = g.getAttribute("position"), idx = g.getIndex()!, surface = g.getAttribute("surface");
  // the body is the piece of the mesh that holds the middle of the back; the neck is its rings under the chin
  const parent = Int32Array.from({ length: pos.count }, (_, i) => i);
  const root = (i: number): number => { while (parent[i] !== i) i = parent[i] = parent[parent[i]!]!; return i; };
  for (let t = 0; t < idx.count; t += 3) for (const k of [1, 2]) parent[root(idx.getX(t + k))] = root(idx.getX(t));
  const back = [...Array(pos.count).keys()].find((i) => Math.abs(pos.getX(i)) < 0.02 && pos.getY(i) > 1.1 && pos.getY(i) < 1.2 && pos.getZ(i) < 0)!;
  const torso = [...Array(pos.count).keys()].filter((i) => root(i) === root(back));
  const chin = body.height - 0.234;
  const round = (y: number) => {
    const ps = torso.flatMap((i) => (Math.abs(pos.getY(i) - y) < 0.0035 ? [[pos.getX(i), pos.getZ(i)] as const] : []));
    const cz = ps.reduce((sum, p) => sum + p[1], 0) / ps.length;
    ps.sort((p, q) => Math.atan2(p[1] - cz, p[0]) - Math.atan2(q[1] - cz, q[0]));
    return ps.reduce((sum, p, i) => { const q = ps[(i + 1) % ps.length]!; return sum + Math.hypot(p[0] - q[0], p[1] - q[1]); }, 0) * 100;
  };
  // round the middle of the neck, within a centimetre and a half of a man's (a pipe before, with a tee's collar up to the chin)
  expect(Math.abs(round(chin - 0.015) - NECK_CM.circM)).toBeLessThan(1.5);
  // the throat's skin comes further down at the front than at the nape: the neckline dips
  const skinLow = (front: boolean) => Math.min(...torso.flatMap((i) => (surface.getX(i) === 1 && Math.abs(pos.getX(i)) < 0.01 && (pos.getZ(i) > 0.02) === front ? [pos.getY(i)] : [])));
  expect((skinLow(false) - skinLow(true)) * 100).toBeGreaterThan(NECK_CM.dip.tee - 1);
  // each side of the neck, a little under the jaw, has a ridge (the muscle) standing out of the ring round it
  const ring = torso.filter((i) => Math.abs(pos.getY(i) - (chin + 0.005)) < 0.0035 && pos.getX(i) > 0);
  const radius = (i: number) => Math.hypot(pos.getX(i), pos.getZ(i) - 0.005);
  const ridge = Math.max(...ring.map(radius)), side = ring.reduce((sum, i) => sum + radius(i), 0) / ring.length;
  expect((ridge - side) * 100).toBeGreaterThan(0.4);
  body.dispose();
});
