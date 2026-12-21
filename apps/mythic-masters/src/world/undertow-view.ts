// Draws what is under the planks (undertow.ts): a dark shape lying in the water, a ridged back whose humps roll along it,
// and the splash of a knock. One of each is made the first time it is needed and used again.
import * as THREE from "three";
import { clamp, clamp01 } from "@rustybuns/util";
import WORDS from "../../content/undertow.json";
import { LASTS, pose, risesOf, UNDER, type Rise, type Under } from "./undertow.ts";
import { pointAt, TRAILS } from "./trail.ts";

const LONG = 24, RINGS = 72, SIDES = 7, DROPS = 90, LIFT = 0.1;
interface Spot { x: number; z: number }

/** A long body seen from above: blunt head, four paddles, a tail that thins to nothing. */
function silhouette() {
  const s = new THREE.Shape();
  s.moveTo(15, 0); s.bezierCurveTo(15, 1.3, 12.6, 1.5, 10.5, 1); s.bezierCurveTo(8, 1.2, 6.5, 2.3, 4, 2.7);
  s.lineTo(2.2, 6.2); s.lineTo(0.9, 6); s.lineTo(1.2, 2.9); s.bezierCurveTo(-1, 3, -3, 2.6, -4.6, 2);
  s.lineTo(-6.4, 4.6); s.lineTo(-7.5, 4.3); s.lineTo(-6.6, 1.5); s.bezierCurveTo(-9, 0.9, -13, 0.35, -17, 0);
  s.bezierCurveTo(-13, -0.35, -9, -0.9, -6.6, -1.5); s.lineTo(-7.5, -4.3); s.lineTo(-6.4, -4.6); s.lineTo(-4.6, -2);
  s.bezierCurveTo(-3, -2.6, -1, -3, 1.2, -2.9); s.lineTo(0.9, -6); s.lineTo(2.2, -6.2); s.lineTo(4, -2.7);
  s.bezierCurveTo(6.5, -2.3, 8, -1.2, 10.5, -1); s.bezierCurveTo(12.6, -1.5, 15, -1.3, 15, 0);
  return new THREE.ShapeGeometry(s, 10).rotateX(-Math.PI / 2);
}

export function undertowView(group: THREE.Group, water: (x: number, z: number) => number, shake: () => number) {
  const heard = new Map<Under, number>(), done = new Set<string>(), plans = new Map<number, readonly Rise[]>();
  let now: { r: Rise; t: number; from: Spot; ux: number; uz: number } | null = null, kick = 0, clock = 0;

  const root = new THREE.Group(); root.visible = false; group.add(root);
  // Twice over, the lower one wider and fainter: an edge gone soft with depth.
  const flat = (o: number) => new THREE.MeshBasicMaterial({ color: 0x050c10, transparent: true, opacity: o, depthWrite: false });
  const dark = [flat(0), flat(0)], shade = new THREE.Group();
  for (const [i, m] of dark.entries()) { const mesh = new THREE.Mesh(silhouette(), m); mesh.scale.setScalar(1 + i * 0.09); mesh.renderOrder = 3; shade.add(mesh); }
  root.add(shade);

  const geo = new THREE.BufferGeometry(), pos = new Float32Array((RINGS + 1) * SIDES * 3), col = new Float32Array(pos.length), index: number[] = [];
  for (let i = 0; i < RINGS; i++) for (let j = 0; j < SIDES; j++) { const a = i * SIDES + j, b = i * SIDES + ((j + 1) % SIDES); index.push(a, b, a + SIDES, b, b + SIDES, a + SIDES); }
  for (let i = 0; i <= RINGS; i++) for (let j = 0; j < SIDES; j++) { const top = j === 0 ? 0.55 : 1, k = (i * SIDES + j) * 3, v = (0.85 + 0.15 * Math.sin(i * 1.9 + j)) * top; col[k] = 0.1 * v; col[k + 1] = 0.17 * v; col[k + 2] = 0.16 * v; }
  geo.setIndex(index); geo.setAttribute("position", new THREE.BufferAttribute(pos, 3).setUsage(THREE.DynamicDrawUsage)); geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
  const back = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.28, side: THREE.DoubleSide })); back.castShadow = true; back.frustumCulled = false; root.add(back);
  // The water it pushes aside: a long pale V from its head.
  const wakeMat = new THREE.MeshBasicMaterial({ color: 0xdceef0, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide }), wake = new THREE.Group();
  for (const w of [-1, 1]) wake.add(new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(LONG / 2 + 0.6, 0, 0), new THREE.Vector3(-LONG / 2, 0, w * 5.2), new THREE.Vector3(-LONG / 2, 0, w * 4)]), wakeMat));
  root.add(wake);
  const drops = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(0.055, 0), new THREE.MeshBasicMaterial({ color: 0xe4f2f4, transparent: true, opacity: 0.85 }), DROPS), m4 = new THREE.Matrix4(); drops.frustumCulled = false; root.add(drops);

  /** The back at `t`: humps that travel from head to tail, each smaller than the last, and a row of plates along the top. */
  function bend(t: number, show: number) {
    for (let i = 0; i <= RINGS; i++) {
      const u = i / RINGS, taper = Math.sin(Math.min(1, u * 5 + 0.15) * 1.57) * (1 - 0.88 * u), r = 1.2 * taper;
      const y = (2.1 * (1 - 0.65 * u)) * Math.sin(u * 17 - t * 3.1) - 0.5 - 2.6 * (1 - show), side = 0.8 * Math.sin(u * 6 - t * 1.4) * u;
      for (let j = 0; j < SIDES; j++) {
        const a = (j / SIDES) * Math.PI * 2, k = (i * SIDES + j) * 3, plate = j === 0 ? 1 + (i % 4 === 0 ? 0.75 : 0) : 1;
        pos[k] = LONG * (0.5 - u); pos[k + 1] = y + Math.cos(a) * r * plate; pos[k + 2] = side + Math.sin(a) * r;
      }
    }
    geo.getAttribute("position").needsUpdate = true; geo.computeVertexNormals();
  }
  function begin(r: Rise, me: Spot, n: number) {
    const t = TRAILS.get(n)!, a = pointAt(t, r.s), b = pointAt(t, Math.min(t.length, r.s + 2)), l = Math.hypot(b.x - a.x, b.z - a.z) || 1;
    now = { r, t: 0, from: { x: me.x, z: me.z }, ux: (b.x - a.x) / l, uz: (b.z - a.z) / l };
    if (r.kind === "knock") kick = 1;
    const i = heard.get(r.kind) ?? 0; heard.set(r.kind, i + 1);
    return WORDS[r.kind][i % WORDS[r.kind].length]!;
  }

  return {
    /** How near it feels, 0 to 1, for the low sound under everything. */
    get near() { return now ? 0.35 + 0.5 * kick : kick * 0.5; },
    /** One frame with you at `me` in region `n`; `hold` while a scene plays. What the Book says as one starts, if one does. */
    update(dt: number, me: Spot, n: number, onDeck: boolean, hold: boolean): string | null {
      clock += dt; kick = Math.max(0, kick - dt * 1.7);
      let said: string | null = null;
      if (!now && onDeck && !hold) {
        const plan = plans.get(n) ?? risesOf(n); plans.set(n, plan);
        const t = TRAILS.get(n);
        const due = t && plan.find((r) => { if (done.has(r.id)) return false; const p = pointAt(t, r.s); return Math.hypot(p.x - me.x, p.z - me.z) < 7; });
        if (due) { done.add(due.id); said = begin(due, me, n); }
      }
      root.visible = !!now;
      if (!now) return said;
      now.t += dt;
      const { r, ux, uz, from, t } = now, p = pose(r.kind, r.side, t);
      if (t >= LASTS[r.kind]) { now = null; root.visible = false; return said; }
      const along = (me.x - from.x) * ux + (me.z - from.z) * uz + p.ahead, x = from.x + ux * along - uz * p.across, z = from.z + uz * along + ux * p.across;
      root.position.set(x, water(x, z) + LIFT, z);
      shade.visible = r.kind === "shade"; back.visible = wake.visible = r.kind === "back"; drops.visible = r.kind === "knock";
      if (r.kind === "shade") {
        root.rotation.y = -Math.atan2(ux * r.side, -uz * r.side) + 0.35 * Math.sin(t * 0.8); // across the road, swimming
        dark[0]!.opacity = 0.62 * p.show; dark[1]!.opacity = 0.3 * p.show;
      } else {
        root.rotation.y = -Math.atan2(uz, ux);
        if (r.kind === "back") { bend(t, p.show); wakeMat.opacity = 0.32 * p.show; }
        else for (let i = 0; i < DROPS; i++) { const a = i * 2.4, v = 1.6 + (i % 7) * 0.45, up = 4.2 + (i % 5) * 0.9; drops.setMatrixAt(i, m4.makeTranslation(Math.cos(a) * v * t, Math.max(-1, up * t - 6.5 * t * t), Math.sign(Math.sin(a)) * (1.6 + Math.abs(Math.sin(a)) * v * t))); }
      }
      drops.instanceMatrix.needsUpdate = true;
      return said;
    },
    /** After the camera is placed: a knock jolts it. */
    camera(camera: THREE.Camera) { if (kick > 0) camera.position.y += Math.sin(clock * 60) * 0.16 * kick * kick * clamp(shake(), 0, 1); },
    /** Sets one off where you stand, for an agent's look: false when there is no road here. */
    force(kind: Under, me: Spot, n: number) { if (!UNDER.includes(kind) || !TRAILS.has(n)) return false; const plan = risesOf(n), r = plan.find((q) => q.kind === kind) ?? plan[0]; if (!r) return false; begin({ ...r, kind }, me, n); return true; },
    state: () => (now ? { id: now.r.id, kind: now.r.kind, t: +now.t.toFixed(1), show: +clamp01(pose(now.r.kind, now.r.side, now.t).show).toFixed(2) } : null),
    reset() { done.clear(); now = null; kick = 0; root.visible = false; },
  };
}
