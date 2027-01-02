// The people you meet on the road (src/road.ts): the Second Opinion, three con artists with a build, a face and a way of
// standing each, dressed for every show; and whoever the chance meetings have. They move as the shared human does (people.ts)
// and are drawn as the player is, in the clothes of road-clothes.ts; what is in their hands is from the road's parts kit. They breathe, look at you when you come near, and each has
// a habit of their own.
import * as THREE from "three";
import { clamp } from "@rustybuns/util";
import { BUILDS, type BoneName, type Build, type Human } from "@rustybuns/models/human";
import type { Prop, Vehicle } from "../road.ts";
import { armTo, storySoon, type Folk } from "./people.ts";
import { metIn, showIn, type Story } from "./road-clothes.ts";
import type { Kit } from "./road-view.ts";
import { hash } from "./seed.ts";

/** Something in their hands. "feet", standing on the ground with them; "level", in the left hand but always level. */
interface Part { on: BoneName | "feet" | "level"; draw(k: Kit): void }
interface Cast {
  build: Build; story: Story; seed: number; x: number; z: number; yaw: number; wear: Part[]; kit?: "rod";
  /** Their habit: the last word on the pose, `t` seconds into it. */
  act(h: Human, t: number): void;
  /** How fast their head comes round to you, a second; and how far round it goes, radians. */
  eyes?: [number, number];
}
/** 0, then up to 1 for `len` seconds of every `every`, eased in and out. */
const now = (t: number, every: number, len: number, from = 0) => { const s = (((t - from) % every) + every) % every, e = Math.min(0.7, len / 3), u = clamp(Math.min(s, len - s) / e, 0, 1); return u * u * (3 - 2 * u); };
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

/** Dr. Philippa Delve, the Earth is hollow: small and round, white hair on end, and she never puts the microphone down. */
function delve(v: Vehicle): Cast {
  const wear: Part[] = [
    { on: "handR", draw: (k) => { k.limb([0.0, -0.1, 0.075], [0, -0.09, -0.06], 0.013, 0x24211f); k.ball(0.031, 0x8a8e92, [0, -0.1, 0.1]); k.ring(0.03, 0.005, 0xc9ccd0, [0, -0.1, 0.088]); } },
  ];
  return {
    build: { height: 1.56, frame: -0.5, mass: 1.15, muscle: 0, belly: 0.5, bust: 0.75, legs: -0.4 }, story: showIn("delve", v),
    seed: 311, x: -1.4, z: 0.1, yaw: 0.16, wear, eyes: [5, 0.9],
    act(h, t) {
      // talks into the microphone with her whole body; now and then stabs a finger at the ground, where the rest of the Earth isn't
      const down = now(t, 7, 2.6, 1.5), stab = down * Math.max(0, Math.sin(t * 6)), talk = Math.sin(t * 7.3) * 0.5 + Math.sin(t * 4.1) * 0.5;
      armTo(h, "R", 0.98 + talk * 0.03, 2.08, -0.02, 0.62);
      armTo(h, "L", mix(0.75 + Math.sin(t * 1.7) * 0.25, 0.55 + stab * 0.18, down), mix(1.15 + Math.sin(t * 2.3) * 0.3, 0.12, down), mix(0.42 + Math.sin(t * 1.7) * 0.12, 0.2, down), mix(-0.5, 0, down));
      h.bones.head.rotateX(0.04 * talk + 0.2 * down); h.bones.chest.rotateX(0.1 * down); h.bones.chest.rotateY(0.07 * Math.sin(t * 1.1));
    },
  };
}
/** Captain Horace Level, the Earth is flat: the tallest on the road, and a spirit level that agrees with him. */
function level(v: Vehicle): Cast {
  const shirt = v === "hearse";
  const wear: Part[] = [
    ...(shirt ? [] : [{ on: "level" as const, draw: (k: Kit) => { k.box(0.56, 0.07, 0.032, 0xe0b030, [0.02, 0, 0]); k.box(0.12, 0.034, 0.036, 0xf2f6e8, [0.02, 0.006, 0]); k.tube(0.011, 0.011, 0.1, 0x9ae070, [0.02, 0.008, 0.014], [0, 0, Math.PI / 2]); k.ball(0.009, 0xf6fff0, [0.02, 0.012, 0.024], [1.6, 0.8, 0.6]); for (const s of [-1, 1]) k.box(0.018, 0.076, 0.036, 0x7a5a1a, [0.02 + s * 0.272, 0, 0]); } }]),
  ];
  return {
    build: { height: 1.98, frame: 0.35, mass: -0.85, muscle: 0.1, belly: 0.1, bust: 0, legs: 0.8, arms: 0.3, style: { neck: 0.35, shoulders: 0.08, hands: 0.1 } }, story: showIn("level", v),
    seed: 47, x: 0, z: 0.35, yaw: 0, wear, eyes: [2.6, 0.8],
    act(h, t) {
      // points at the horizon, chin up; then checks it with the level, held up to one eye
      const c = shirt ? 0 : now(t, 9, 3.4, 5), wave = Math.sin(t * 2.1) * 0.05 * (1 - c);
      if (shirt) { armTo(h, "R", 0.05, 0.1, -0.1); armTo(h, "L", 0.05, 0.1, -0.1); } // no sleeves left for him
      else { armTo(h, "R", mix(1.05 + wave, 0.35, c), mix(0.08, 1.5, c), mix(1.62 + wave, 0.1, c), mix(-0.1, 0.5, c)); armTo(h, "L", mix(0.55, 1.18, c), mix(1.02, 1.3, c), mix(0.02, 0.06, c), mix(0.5, 0.62, c)); }
      h.bones.head.rotateX(mix(-0.14, 0.1, c)); h.bones.head.rotateZ(-0.16 * c); h.bones.chest.rotateX(-0.07 + 0.05 * c);
    },
  };
}
/** Miss Nil, there is no Earth: grey on grey, and very still. Her sign has nothing on it. */
function nil(v: Vehicle): Cast {
  const sign = v !== "feet" && v !== "barrow" && v !== "van" && v !== "hearse";
  const wear: Part[] = [
    ...(sign ? [{ on: "feet" as const, draw: (k: Kit) => { k.tube(0.017, 0.017, 2.02, 0x8a6a44, [0.27, 1.03, 0.32]); k.box(0.66, 0.42, 0.028, 0xf2ead8, [0.27, 2.2, 0.32]); for (const y of [1.99, 2.41]) k.box(0.7, 0.03, 0.036, 0x8a6a44, [0.27, y, 0.32]); } }] : []),
    ...(v === "van" ? [{ on: "level" as const, draw: (k: Kit) => { k.box(0.23, 0.31, 0.012, 0x7a5232, [-0.03, 0.1, 0.05], [0.7, 0, 0]); k.box(0.2, 0.26, 0.004, 0xf4f0e4, [-0.03, 0.095, 0.042], [0.7, 0, 0]); k.box(0.08, 0.03, 0.024, 0xb8bcc0, [-0.03, 0.21, 0.145], [0.7, 0, 0]); } }] : []),
  ];
  return {
    build: { height: 1.7, frame: -0.6, mass: -0.8, muscle: 0, belly: 0, bust: 0.15, legs: 0.35, style: { neck: 0.25 } }, story: showIn("nil", v),
    seed: 90, x: 1.1, z: 0, yaw: -0.14, wear, eyes: [0.55, 1.25], // her head comes round slowly, and further than you would like
    act(h, t) {
      const no = now(t, 13, 2.8, 8);
      if (v === "van") { const w = now(t, 6, 3.5, 1); armTo(h, "L", 0.7, 1.2, 0, 0.35); armTo(h, "R", 0.75, 1.3 + Math.sin(t * 9) * 0.03 * w, 0, 0.62 + Math.sin(t * 6) * 0.06 * w); }
      else if (v === "hearse") { armTo(h, "R", 0.05, 0.1, -0.1); armTo(h, "L", 0.12, 0.35, 0.1); }
      else if (sign) { armTo(h, "L", 0.62, 0.95, 0.12, 0); armTo(h, "R", 0.32, 0.95, -0.06, 0.85); }
      else { armTo(h, "R", 0.32, 0.95, -0.06, 0.85); armTo(h, "L", 0.36, 0.95, -0.06, 0.85); }
      h.bones.head.rotateY(Math.sin(t * 3.4) * 0.16 * no); // no
    },
  };
}
/** The three of them, dressed for this show. */
function crew(v: Vehicle): Cast[] {
  const all = [delve(v), level(v), nil(v)] as const, [a, b, c] = all;
  if (v === "hearse") { // all three in one shirt: they stand close, and only the outside arms have sleeves
    Object.assign(a, { x: -0.42, z: 0.02, yaw: 0.05 }); Object.assign(b, { x: 0, z: 0 }); Object.assign(c, { x: 0.4, z: 0.02, yaw: -0.05 });
    b.wear.push({ on: "feet", draw: oneShirt }); c.wear.push({ on: "handL", draw: (k) => { k.limb([0, -0.55, 0.02], [0, 0.22, 0.02], 0.016, 0x9a7044); k.box(0.022, 0.1, 0.17, 0x8a9094, [0, -0.52, 0.09]); k.box(0.012, 0.13, 0.03, 0xd4d8dc, [0, -0.52, 0.18]); } });
  }
  return [...all];
}
/** A checked shirt round three people of three heights: its shoulders step with them. */
function oneShirt(k: Kit) {
  const cols = 120, rows = 26, half = 0.46, r = 0.235, shoulder = (x: number) => { const s = (at: number, w: number) => Math.exp(-(((x - at) / w) ** 4)); return 1.2 + 0.44 * s(0, 0.21) + 0.22 * s(0.42, 0.18) + 0.1 * s(-0.44, 0.2); };
  const p: THREE.Vector3[][] = [];
  for (let j = 0; j <= rows; j++) p.push(Array.from({ length: cols + 1 }, (_, i) => {
    // round the outside of a flat oval, with a sag between each two of them
    const a = (i / cols) * Math.PI * 2, x = clamp(Math.sin(a) * 1.35, -1, 1) * half + Math.sin(a) * r * 0.72, top = shoulder(x), v = j / rows, y = mix(top, 0.7, v), waist = 0.88 + 0.16 * v + Math.sin(x * 34) * 0.02 * v, close = v < 0.12 ? mix(0.45, 1, v / 0.12) : 1;
    return new THREE.Vector3(x, y, Math.cos(a) * r * waist * close - 0.0);
  }));
  const bands: Record<number, number[]> = {};
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const c = (i % 8 < 3 ? 1 : 0) + (j % 6 < 2 ? 1 : 0), hex = [0xb8362a, 0x7a221c, 0x2a1414][c]!, q = [p[j]![i]!, p[j + 1]![i]!, p[j]![i + 1]!, p[j]![i + 1]!, p[j + 1]![i]!, p[j + 1]![i + 1]!]; (bands[hex] ??= []).push(...q.flatMap((w) => [w.x, w.y, w.z])); }
  for (const hex in bands) { const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(bands[hex]!, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(new Float32Array(bands[hex]!.length), 3)); k.add(g, Number(hex), [0, 0, 0]); }
  for (let i = 0; i < 6; i++) k.ball(0.014, 0xf0e8d8, [0, 1.46 - i * 0.13, 0.2 + (i ? 0.004 * i : -0.02)], [1, 1, 0.5]);
}

/** Whoever a chance meeting has. Someone you meet twice is the same person both times. */
function met(prop: Prop, id: string): Cast[] {
  const who = id.replace(/-\d+$/, ""), seed = 3 + Math.floor(hash(who.length, who.charCodeAt(0), who.charCodeAt(who.length - 1)) * 900), base = { seed, x: 0, z: 0, yaw: 0, wear: [] as Part[] };
  const staff: Part = { on: "feet", draw: (k) => { k.tube(0.016, 0.021, 1.5, 0x7a5c3c, [-0.34, 0.75, 0.3], [0, 0, 0.03]); k.ball(0.03, 0x6a4c30, [-0.362, 1.5, 0.3]); } };
  const lean = (h: Human, t: number) => { armTo(h, "R", 0.62, 0.95, 0.12, 0); armTo(h, "L", 0.05 + now(t, 9, 2.2, 3) * 1.9, 0.3 + now(t, 9, 2.2, 3) * 1.75, 0.05); };
  switch (prop === "cart" ? "cart" : prop === "scope" ? "scope" : id === "band" ? "band" : who) {
    case "cart": return [{ ...base, ...(who === "pedlar" ? { build: BUILDS.slender, story: metIn("pedlar") } : { build: BUILDS.heavy, story: metIn("farmer") }),
      act(h, t) { const heave = who === "mudcart" && id !== "mudcart-2" ? now(t, 6, 2, 2) : 0; armTo(h, "L", 0.5 + heave * 0.2, 0.45, 0.16); const wipe = now(t, 11, 2.4, 6); armTo(h, "R", 0.12 + wipe * 1.75, 0.3 + wipe * 1.7, 0.05, wipe * 0.5); h.bones.chest.rotateX(heave * 0.22); } }];
    case "scope": return [{ ...base, build: BUILDS.lanky, story: metIn("stargazer"), yaw: 0.35, eyes: [1.5, 0.9],
      act(h, t) { const up = now(t, 10, 4, 5); armTo(h, "L", 0.95, 0.5, 0.05, 0.1); armTo(h, "R", 0.2 + up * 1.7, 0.4 - up * 0.3, 0.1 + up * 0.35); h.bones.head.rotateX(-0.4 * up); } }];
    case "band": return [{ ...base, build: BUILDS.average, story: metIn("band"), z: 0.74, yaw: Math.PI, eyes: [2, 1.3], // at the keys, his back to the road
      act(h, t) { const n = (s: number) => Math.max(0, Math.sin(t * 5 + s)) * 0.12; armTo(h, "L", 0.62 + n(0), 0.95 - n(0), 0.12 + Math.sin(t * 0.7) * 0.14, 0); armTo(h, "R", 0.62 + n(2), 0.95 - n(2), 0.12 + Math.sin(t * 0.9 + 1) * 0.14, 0); h.bones.head.rotateX(0.12 + Math.sin(t * 5) * 0.05); h.bones.chest.rotateZ(Math.sin(t * 1.25) * 0.05); } }];
    case "hiker": return [{ ...base, build: BUILDS.strong, story: metIn("hiker"), wear: [staff], act: lean }];
    case "photo": return [{ ...base, build: BUILDS.slender, story: metIn("photo"), wear: [{ on: "level", draw: (k) => { k.box(0.17, 0.115, 0.09, 0x2a2624, [-0.1, 0.04, 0.03]); k.tube(0.045, 0.045, 0.09, 0x4a4642, [-0.1, 0.035, 0.11], [Math.PI / 2, 0, 0]); k.tube(0.037, 0.037, 0.006, 0x8ab0c4, [-0.1, 0.035, 0.157], [Math.PI / 2, 0, 0]); k.box(0.06, 0.03, 0.05, 0xb9b2a4, [-0.1, 0.11, 0.03]); } }],
      act(h, t) { const eye = now(t, 7, 2.6, 2); for (const s of ["L", "R"] as const) armTo(h, s, mix(0.55, 1.22, eye), mix(1.45, 1.55, eye), 0.02, 0.3); } }];
    case "scientist": return [{ ...base, build: BUILDS.slender, story: metIn("scientist"), wear: [{ on: "feet", draw: (k) => { k.tube(0.42, 0.42, 0.012, 0x5a7686, [0, 0.006, 0.72], undefined, 30); k.tube(0.004, 0.004, 0.78, 0xe8dcc0, [-0.1, 0.4, 0.62], undefined, 5); } }],
      act(h, t) { const pull = Math.sin(t * 2.6); armTo(h, "R", 1.0 + pull * 0.1, 0.5, 0, 0.35); armTo(h, "L", 0.85 - pull * 0.1, 0.8, 0, 0.5); h.bones.chest.rotateX(0.3); h.bones.head.rotateX(0.12); } }];
    case "fisher": return [{ ...base, build: BUILDS.average, story: metIn("fisher"), kit: "rod", act(h, t) { const bite = now(t, 8, 1.2, 4); armTo(h, "R", 0.75 + bite * 0.35, 0.75, 0.02, 0.1); armTo(h, "L", 0.7 + bite * 0.35, 1.0, 0, 0.6); } }];
    case "limp": return [{ ...base, build: BUILDS.pear, story: metIn("limp"), wear: [{ on: "feet", draw: (k) => { k.tube(0.013, 0.011, 0.84, 0x4a2e1e, [-0.3, 0.42, 0.18]); k.limb([-0.3, 0.85, 0.12], [-0.3, 0.85, 0.24], 0.016, 0x4a2e1e); } }],
      act(h, t) { armTo(h, "R", 0.28, 0.3, 0.06); armTo(h, "L", 0.1 + now(t, 10, 2.4, 4) * 1.2, 0.2 + now(t, 10, 2.4, 4) * 1.5, 0.2); h.bones.hips.rotateZ(0.06); h.bones.chest.rotateZ(-0.05); } }];
    default: return [{ ...base, build: BUILDS.lanky, story: metIn("twins"), act(h, t) { const hi = now(t, 7, 2.6, 1); armTo(h, "R", 0.1 + hi * 2.3, 0.25 + hi * (0.5 + Math.sin(t * 9) * 0.28), 0.06 + hi * 0.3); armTo(h, "L", 0.1, 0.25); } }];
  }
}
/** Who comes with this. */
export const castOf = (t: { crew?: Vehicle; prop?: Prop; id: string }): Cast[] => (t.crew ? crew(t.crew) : t.prop ? met(t.prop, t.id) : []);
/** Whether somebody comes with this. */
export const peopled = (t: { crew?: Vehicle; prop?: Prop; id: string }) => !!t.crew || t.prop === "person" || t.prop === "cart" || t.prop === "scope" || t.id === "band";

const shapes = new Map<string, THREE.BufferGeometry>(), spin = new THREE.Quaternion(), UP = new THREE.Vector3(0, 1, 0), hand = new THREE.Vector3();
/** Them, standing in `into` as soon as they are sculpted: `me` is where you are, in its space. */
export function roadPeople(into: THREE.Object3D, t: { crew?: Vehicle; prop?: Prop; id: string }, kit: () => Kit, mat: THREE.Material) {
  const cast = castOf(t), up: { f: Folk; level: THREE.Mesh[]; yaw: number }[] = [];
  function dress(c: Cast, i: number, f: Folk) {
    const level: THREE.Mesh[] = [];
    c.wear.forEach((p, n) => {
      const key = `${t.crew ?? t.id}:${i}:${n}`; let g = shapes.get(key);
      if (!g) { const k = kit(); p.draw(k); g = k.done(); g.computeVertexNormals(); shapes.set(key, g); }
      const m = new THREE.Mesh(g, mat); m.receiveShadow = true;
      (p.on === "feet" || p.on === "level" ? f.root : f.bones[p.on]).add(m); if (p.on === "level") level.push(m);
    });
    f.root.traverse((o) => { o.castShadow = true; });
    f.root.name = c.story.key; into.add(f.root);
    return { f, level, yaw: 0 };
  }
  return {
    update(dt: number, me: { x: number; z: number }, off: number) {
      let dressing = false; // one of them a frame: their clothes take a few milliseconds to cut
      cast.forEach((c, i) => {
        let p = up[i]; if (!p) { const f = dressing ? undefined : storySoon(c.build, c.story, c.seed, c.kit); if (!f) return; dressing = true; p = up[i] = dress(c, i, f); }
        const u = p, d = Math.hypot(me.x - c.x, me.z - c.z), round = Math.atan2(me.x - c.x, me.z - c.z) - c.yaw, to = Math.atan2(Math.sin(round), Math.cos(round)), [quick, far] = c.eyes ?? [3, 1];
        // they notice you at fourteen metres; behind them, they don't
        const want = d < 14 && Math.abs(to) < 2 ? clamp(to, -far, far) : 0; u.yaw += (want - u.yaw) * Math.min(1, dt * quick);
        u.f.update(dt, { x: c.x, y: 0, z: c.z, yaw: c.yaw, speed: 0, then: (h, s) => {
          c.act(h, s);
          h.bones.neck.quaternion.multiply(spin.setFromAxisAngle(UP, u.yaw * 0.35)); h.bones.head.quaternion.multiply(spin.setFromAxisAngle(UP, u.yaw * 0.65));
          for (const m of u.level) { h.bones.handL.updateWorldMatrix(true, false); m.position.copy(u.f.root.worldToLocal(hand.set(0, -0.09, 0.02).applyMatrix4(h.bones.handL.matrixWorld))); }
        } }, off);
        u.f.root.visible = true; // as far off as what they came in
      });
    },
    dispose() { for (const p of up) p?.f.dispose(); },
  };
}
