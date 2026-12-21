// Draws the high roads (highroad.ts): the steps up each hill, the bridges, stairs and boardwalks with their ropes and legs,
// a post where each leaves the trail, a pennant at the top, the plank you may jump off, and the splash if you do. What you
// stand on is the same list of planks that is drawn. A road is built the first time you come near it.
import * as THREE from "three";
import { lerp } from "@rustybuns/util";
import { deckOf } from "./causeway.ts";
import { highPlanks, inReach, type HighPlank, type HighRoad, type Spot } from "./highroad.ts";
import { ROADS } from "./landform.ts";
import { hash } from "./seed.ts";

const SHOW_R = 1500; // metres off that one is still drawn
const DROPS = 80;
const WOOD = 0x7d6446, ROPE = 0xb9a27c, STEP = { board: 0xa58c66, log: 0x6a5038, stone: 0x9a948a } as const;
type Box = { x: number; y: number; z: number; yaw: number; pitch?: number; sx: number; sy: number; sz: number; tint: number };

export function highRoadsView(group: THREE.Group, ground: (x: number, z: number) => number, rock: (n: number) => number) {
  const box = new THREE.BoxGeometry(1, 1, 1), round = new THREE.CylinderGeometry(0.5, 0.5, 1, 7).rotateX(Math.PI / 2), slab = new THREE.DodecahedronGeometry(0.62, 0);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.95, flatShading: true }), cloth = new THREE.MeshStandardMaterial({ color: 0xd2452c, roughness: 0.9, side: THREE.DoubleSide });
  const flag = new THREE.PlaneGeometry(2.6, 1.3, 6, 1).translate(1.3, 0, 0);
  const stood = new Map<number, { planks: HighPlank[]; deck: ReturnType<typeof deckOf>; root: THREE.Group | null; flags: THREE.Mesh[] }>();

  function many(root: THREE.Group, geo: THREE.BufferGeometry, list: readonly Box[], shadow = true) {
    if (!list.length) return;
    const mesh = new THREE.InstancedMesh(geo, mat, list.length), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(0, 0, 0, "YZX"), c = new THREE.Color();
    list.forEach((b, i) => { mesh.setMatrixAt(i, m.compose(new THREE.Vector3(b.x, b.y, b.z), q.setFromEuler(e.set(0, -b.yaw, b.pitch ?? 0)), new THREE.Vector3(b.sx, b.sy, b.sz))); mesh.setColorAt(i, c.setHex(b.tint).multiplyScalar(0.8 + 0.4 * hash(i, 3, 611))); });
    mesh.castShadow = mesh.receiveShadow = shadow; mesh.computeBoundingSphere(); root.add(mesh);
  }
  /** A straight piece from one point to another, `r` thick. */
  const beam = (a: THREE.Vector3Like, b: THREE.Vector3Like, r: number, tint: number): Box => { const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, flat = Math.hypot(dx, dz); return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, z: (a.z + b.z) / 2, yaw: Math.atan2(dz, dx), pitch: Math.atan2(dy, flat), sx: Math.hypot(flat, dy) + r, sy: r, sz: r, tint }; };

  function build(r: HighRoad, planks: readonly HighPlank[]): { root: THREE.Group; flags: THREE.Mesh[] } {
    const root = new THREE.Group(), boxes: Box[] = [], steps: Box[] = [], stoneTint = rock(r.n), deck = deckOf(planks), flags: THREE.Mesh[] = [];
    // the steps up the ground: one every so often where it climbs, laid across the way you walk
    for (let i = 1; i < r.path.length; i++) {
      const a = r.path[i - 1]!, b = r.path[i]!, l = Math.hypot(b.x - a.x, b.z - a.z);
      if (b.deck || b.h - a.h < 0.04 * l) continue;
      const n = Math.max(1, Math.round(l / (r.spec.steps === "stone" ? 1.7 : 1.35))), yaw = Math.atan2(b.z - a.z, b.x - a.x);
      for (let j = 0; j < n; j++) {
        const k = hash(i, j, 612 + r.n), x = lerp(a.x, b.x, (j + 0.5) / n), z = lerp(a.z, b.z, (j + 0.5) / n), y = ground(x, z), wob = (k - 0.5) * 0.24;
        steps.push(r.spec.steps === "stone" ? { x, y: y - 0.06, z, yaw: yaw + wob, sx: 1.15, sy: 0.36 + 0.12 * k, sz: 2.3 + 0.7 * k, tint: STEP.stone }
          : r.spec.steps === "log" ? { x, y: y + 0.03, z, yaw: yaw + wob, sx: 0.32 + 0.1 * k, sy: 0.32, sz: 2.7 + 0.6 * k, tint: STEP.log }
          : { x, y: y + 0.02, z, yaw: yaw + wob * 0.6, sx: 0.42, sy: 0.12, sz: 2.4 + 0.3 * k, tint: STEP.board });
      }
    }
    // planks, and at every few of them a post either side, a rope between, and legs down to the ground
    let gap = false; // whether the post before stood by the jump too
    let last: { l: THREE.Vector3; r: THREE.Vector3; at: HighPlank } | null = null;
    planks.forEach((p, i) => {
      const k = hash(i, 1, 613 + r.n);
      boxes.push({ x: p.x, y: p.y - 0.07, z: p.z, yaw: p.yaw + (k - 0.5) * 0.06, sx: 0.8, sy: 0.12, sz: p.half * 2 * (0.95 + 0.08 * k), tint: WOOD });
      const next = planks[i + 1], byJump = !p.jump && planks.some((q) => q.jump && Math.hypot(q.x - p.x, q.z - p.z) < 2.2), ends = !next || Math.hypot(next.x - p.x, next.z - p.z) > 2 || next.half !== p.half, wide = p.half > 2, starts = !last || Math.hypot(last.at.x - p.x, last.at.z - p.z) > 6 || last.at.half !== p.half;
      const onFloor = !!r.spec.floor && p.half < 2 && Math.hypot(p.x - r.top.x, p.z - r.top.z) < r.spec.floor[2] - 0.5;
      if (wide || onFloor || p.jump || (!starts && !ends && i % 4)) return;
      const c = Math.cos(p.yaw), s = Math.sin(p.yaw), side = (v: number) => new THREE.Vector3(p.x - s * v, p.y, p.z + c * v), here = { l: side(-p.half), r: side(p.half), at: p };
      const open = byJump; // the rail has a gap where the jump goes out
      for (const q of ["l", "r"] as const) {
        const v = here[q], g = ground(v.x, v.z), high = v.y - g;
        if (!open) boxes.push(beam({ x: v.x, y: v.y - 0.2, z: v.z }, { x: v.x, y: v.y + 1.05, z: v.z }, 0.11, WOOD));
        if (!p.hung && high > 0.5 && (i % 8 === 0 || ends)) boxes.push(beam({ x: v.x, y: g - 0.6, z: v.z }, { x: v.x, y: v.y - 0.1, z: v.z }, 0.2, 0x5f4b34));
        if (last && !starts && !(open && gap)) { boxes.push(beam({ ...last[q], y: last[q].y + 1 }, { x: v.x, y: v.y + 1, z: v.z }, p.hung ? 0.07 : 0.08, p.hung ? ROPE : WOOD)); boxes.push(beam({ ...last[q], y: last[q].y - 0.16 }, { x: v.x, y: v.y - 0.16, z: v.z }, 0.12, p.hung ? ROPE : 0x5f4b34)); }
      }
      last = here; gap = open;
    });
    const f = r.spec.floor, top = r.top, topY = deck(top.x, top.z) ?? ground(top.x, top.z);
    if (f) {
      // the floor's own rail, open where the stair comes up and where the jump goes out
      const cs = Math.cos(r.site.yaw), sn = Math.sin(r.site.yaw), h = f[2], n = 6, edge = (q: number, u: number) => { const [a, b] = q === 0 ? [u, -h] : q === 1 ? [h, u] : q === 2 ? [-u, h] : [-h, -u]; return { x: top.x + a * cs - b * sn, y: topY + 1, z: top.z + a * sn + b * cs }; };
      const gate = (v: Spot) => planks.some((p) => p.half < 2 && Math.hypot(p.x - v.x, p.z - v.z) < 1.7);
      for (let q = 0; q < 4; q++) for (let i = 0; i < n; i++) { const a = edge(q, h * ((i * 2) / n - 1)), b = edge(q, h * (((i + 1) * 2) / n - 1)); if (!gate(a)) boxes.push(beam({ ...a, y: topY - 0.2 }, a, 0.11, WOOD)); if (!gate(a) && !gate(b)) boxes.push(beam(a, b, 0.08, WOOD)); }
      const c = Math.cos(r.site.yaw), s = Math.sin(r.site.yaw), corner = (a: number, b: number) => ({ x: top.x + (a * c - b * s) * f[2] * 0.94, z: top.z + (a * s + b * c) * f[2] * 0.94 });
      if (r.n === 7) root.add(trunk(top, ground(top.x, top.z), topY - 0.2));
      else {
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) { const p = corner(a, b), g = ground(p.x, p.z); boxes.push(beam({ ...p, y: g - 0.8 }, { ...p, y: topY + 6 }, 0.26, 0x5f4b34)); for (let y = g + 1; y < topY - 4; y += 5) { const q = corner(-b, a); boxes.push(beam({ ...p, y }, { ...q, y: y + 5 }, 0.16, WOOD)); } }
        const roof = new THREE.Mesh(new THREE.ConeGeometry(f[2] * 1.5, 2, 4).rotateY(Math.PI / 4), new THREE.MeshStandardMaterial({ color: 0x7a3a2a, roughness: 0.9, flatShading: true }));
        roof.position.set(top.x, topY + 6.9, top.z); roof.rotation.y = -r.site.yaw; roof.castShadow = true; root.add(roof);
      }
    }
    // a post at the trail with its board pointing the way, and a pennant you can see from there at the top
    const [p0, p1] = [r.path[0]!, r.path[1]!], yaw = Math.atan2(p1.z - p0.z, p1.x - p0.x), g0 = ground(p0.x, p0.z), px = p0.x - Math.sin(yaw) * 2.1, pz = p0.z + Math.cos(yaw) * 2.1;
    boxes.push(beam({ x: px, y: g0 - 0.4, z: pz }, { x: px, y: g0 + 2.5, z: pz }, 0.18, WOOD), { x: px + Math.cos(yaw) * 0.55, y: g0 + 2.1, z: pz + Math.sin(yaw) * 0.55, yaw, pitch: 0.3, sx: 1.7, sy: 0.42, sz: 0.09, tint: STEP.board });
    const roofed = !!f && r.n !== 7, tall = roofed ? 11.5 : 7, out = Math.atan2(r.site.at[1] - top.z, r.site.at[0] - top.x) + 0.8, fx = top.x + (roofed ? 0 : Math.cos(out) * 4), fz = top.z + (roofed ? 0 : Math.sin(out) * 4); // to one side of what you look out at
    boxes.push(beam({ x: fx, y: topY + (roofed ? 7 : -0.5), z: fz }, { x: fx, y: topY + tall, z: fz }, 0.14, WOOD));
    const pennant = new THREE.Mesh(flag, cloth); pennant.position.set(fx, topY + tall - 0.75, fz); root.add(pennant); flags.push(pennant);
    many(root, box, boxes);
    many(root, r.spec.steps === "stone" ? slab : r.spec.steps === "log" ? round : box, steps.map((b) => (r.spec.steps === "stone" ? { ...b, tint: new THREE.Color(b.tint).lerp(new THREE.Color(stoneTint), 0.5).getHex() } : b)));
    return { root, flags };
  }
  /** The dead cypress the heron walk winds round: flared where it stands, ridged, broken off under the floor. */
  function trunk(at: Spot, foot: number, top: number): THREE.Mesh {
    const N = 16, M = 22, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color();
    for (let i = 0; i <= N; i++) for (let j = 0; j <= M; j++) {
      const u = i / N, a = ((j % M) / M) * Math.PI * 2, rib = 1 + (0.32 * (1 - u) ** 3 + 0.05) * Math.cos(a * 7 + 2 * Math.sin(u * 3)), rr = (2.3 + 3.4 * (1 - u) ** 4) * rib;
      pos.push(Math.cos(a) * rr, lerp(foot - 1, top, u), Math.sin(a) * rr);
      c.setHex(0x8d8272).multiplyScalar(0.62 + 0.3 * hash(j % M, i, 614) + 0.2 * (rib - 1)); col.push(c.r, c.g, c.b);
    }
    for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const p = i * (M + 1) + j, q = p + M + 1; idx.push(p, q, p + 1, p + 1, q, q + 1); }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 })); m.position.set(at.x, 0, at.z); m.castShadow = true;
    return m;
  }

  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.09, 0), new THREE.MeshBasicMaterial({ color: 0xe4f2f4, transparent: true, opacity: 0.85 }), DROPS), m4 = new THREE.Matrix4();
  drops.frustumCulled = false; drops.visible = false; group.add(drops);
  // From a top, the next stone shows: a thread of its own light, straight up.
  const thread = new THREE.Mesh(new THREE.CylinderGeometry(0.7, 0.7, 90, 8, 1, true), new THREE.MeshBasicMaterial({ color: 0xffb347, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending, fog: false }));
  thread.visible = false; group.add(thread);
  let splash = Infinity, clock = 0;

  function drop(n: number) { const s = stood.get(n); if (s?.root) { s.root.removeFromParent(); s.root.traverse((o) => { if (o instanceof THREE.InstancedMesh) o.dispose(); else if (o instanceof THREE.Mesh && o.geometry !== flag) o.geometry.dispose(); }); } }
  return {
    /** Lays region n's planks on the ground as it is now; what was drawn on the old ground goes. */
    place(n: number) { const r = ROADS.get(n); if (!r) return; drop(n); const planks = highPlanks(r, ground); stood.set(n, { planks, deck: deckOf(planks), root: null, flags: [] }); },
    /** How high region n's planks stand at (x, z), none higher than `under`. */
    deckY: (n: number, x: number, z: number, under?: number) => (inReach(ROADS.get(n), x, z) ? stood.get(n)?.deck(x, z, under) : undefined),
    /** Which way the planks run at the one nearest (x, y, z). */
    yawAt(n: number, x: number, y: number, z: number): number { let best = Infinity, yaw = 0; for (const p of stood.get(n)?.planks ?? []) { const d = Math.hypot(p.x - x, (p.y - y) * 3, p.z - z); if (d < best && !p.jump) { best = d; yaw = p.yaw; } } return yaw; },
    /** You came down in water, or in sand. */
    splash(x: number, y: number, z: number, wet: boolean) { splash = 0; drops.position.set(x, y, z); drops.material.color.setHex(wet ? 0xe4f2f4 : 0xe0d2ac); },
    /** One frame: `next` is the stone the trail goes on to while you stand on a top. */
    update(dt: number, me: Spot, open: ReadonlySet<number>, next: Spot | null) {
      clock += dt;
      for (const [n, s] of stood) {
        const r = ROADS.get(n)!, on = open.has(n) && Math.hypot(r.mid.x - me.x, r.mid.z - me.z) < SHOW_R;
        if (on && !s.root) { Object.assign(s, build(r, s.planks)); group.add(s.root!); }
        if (s.root) s.root.visible = on;
        if (on) for (const f of s.flags) f.rotation.y = 0.5 + 0.3 * Math.sin(clock * 1.7) + 0.08 * Math.sin(clock * 7);
      }
      const o = thread.material.opacity = Math.min(0.55, Math.max(0, thread.material.opacity + (next ? dt : -dt) * 0.5));
      thread.visible = o > 0;
      if (next) thread.position.set(next.x, ground(next.x, next.z) + 44, next.z);
      drops.visible = splash < 1.4;
      if (drops.visible) { splash += dt; for (let i = 0; i < DROPS; i++) { const a = i * 2.4, v = 1 + (i % 7) * 0.5, up = 5 + (i % 5) * 1.6; drops.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * v * splash, up * splash - 7.5 * splash * splash, Math.sin(a) * v * splash)); } drops.instanceMatrix.needsUpdate = true; }
    },
  };
}
