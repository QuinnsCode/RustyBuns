// The ox's chase, told by the world before any words (#8498): smoke stands over every place it can't follow you, birds fly
// low past you toward the one to run for, its shadow lies on the ground under it, and the trees it treads on come down.
import * as THREE from "three";
import { clamp } from "@rustybuns/util";
import { fellTrees, type Flora } from "./flora.ts";
import type { Refuge, Spot } from "./titans.ts";

const SMOKES = 6, SMOKE_H = 95, BIRDS = 30, STREAM = 80, DOWN = 60, FALLS = 1.5; // seconds a tree takes to come down
/** The shadow's grid, metres long and wide: the ox and the dark round it. */
const LONG = 150, WIDE = 74, NX = 16, NZ = 8;

function smokeMap(): THREE.CanvasTexture {
  const c = document.createElement("canvas"); c.width = 64; c.height = 256;
  const g = c.getContext("2d");
  if (g) for (let i = 0; i < 46; i++) {
    // puffs from a tight foot to a wide, thin top
    const u = i / 45, x = 32 + Math.sin(i * 1.9) * 9 * u, y = 250 - u * 225, r = 7 + 17 * u, p = g.createRadialGradient(x, y, 0, x, y, r), a = 0.5 * (1 - u) ** 0.7;
    p.addColorStop(0, `rgba(255,255,255,${a})`); p.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = p; g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  return new THREE.CanvasTexture(c);
}

export function chaseView(group: THREE.Group, plants: Flora, ground: (x: number, z: number) => number) {
  const m4 = new THREE.Matrix4(), turned = new THREE.Matrix4(), back = new THREE.Matrix4(), q = new THREE.Quaternion(), at = new THREE.Vector3(), sc = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), axis = new THREE.Vector3();
  const add = <M extends THREE.Mesh>(m: M): M => { m.frustumCulled = false; m.visible = false; group.add(m); return m; };
  const smoke = add(new THREE.InstancedMesh(new THREE.PlaneGeometry(26, SMOKE_H).translate(0, SMOKE_H / 2, 0), new THREE.MeshBasicMaterial({ map: smokeMap(), color: 0xffd9a0, transparent: true, opacity: 0.8, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide }), SMOKES));
  const wings = new THREE.BufferGeometry();
  // nose along +x, wings to either side: one flap lifts the tips
  wings.setAttribute("position", new THREE.Float32BufferAttribute([0.55, 0, 0, -0.35, 0, 0, -0.15, 0.5, 1.1, 0.55, 0, 0, -0.15, 0.5, -1.1, -0.35, 0, 0], 3));
  const birds = add(new THREE.InstancedMesh(wings, new THREE.MeshBasicMaterial({ color: 0x1b1d22, side: THREE.DoubleSide }), BIRDS));
  const lie = new THREE.PlaneGeometry(LONG, WIDE, NX, NZ).rotateX(-Math.PI / 2), flat = lie.getAttribute("position").clone(), dark = new Float32Array(flat.count * 4);
  for (let i = 0; i < flat.count; i++) dark[i * 4 + 3] = 0.62 * clamp((1 - Math.hypot(flat.getX(i) / (LONG / 2), flat.getZ(i) / (WIDE / 2))) * 1.8, 0, 1);
  lie.setAttribute("color", new THREE.BufferAttribute(dark, 4));
  const shadow = add(new THREE.Mesh(lie, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, fog: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -8 })));

  /** The trees on their way down, or lying where they fell; each is the very one that stood there. */
  const down: { mesh: THREE.InstancedMesh; i: number; stood: THREE.Matrix4; x: number; y: number; z: number; ax: number; az: number; t: number }[] = [];
  const pools = new Map<THREE.BufferGeometry, { mesh: THREE.InstancedMesh; next: number }>();
  let clock = 0, frame = 0;

  return {
    /** A hoof came down at (x, z): the trees within `r` metres go over, away from it. How many. */
    tread(x: number, z: number, r: number): number {
      const cut = fellTrees(plants, x, z, r);
      for (const t of cut) {
        let pool = pools.get(t.geometry);
        if (!pool) { pool = { mesh: add(new THREE.InstancedMesh(t.geometry, t.material, DOWN)), next: 0 }; pool.mesh.count = 0; pools.set(t.geometry, pool); }
        const { mesh } = pool, i = pool.next++ % DOWN, old = down.findIndex((d) => d.mesh === mesh && d.i === i);
        if (old >= 0) down.splice(old, 1);
        at.setFromMatrixPosition(t.stood);
        const dx = at.x - x, dz = at.z - z, d = Math.hypot(dx, dz) || 1;
        mesh.count = Math.max(mesh.count, i + 1); mesh.visible = true;
        mesh.setMatrixAt(i, t.stood); mesh.setColorAt(i, t.color); mesh.instanceMatrix.needsUpdate = true;
        if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
        down.push({ mesh, i, stood: t.stood, x: at.x, y: at.y, z: at.z, ax: dz / d, az: -dx / d, t: -d / 60 }); // the near ones first
      }
      return cut.length;
    },
    /** One frame: `refuges` to stand smoke over and `goal` for the birds (none when you aren't running), `ox` for its shadow. */
    update(dt: number, me: Spot, refuges: readonly Refuge[], goal: Spot | null, ox: { x: number; z: number; yaw: number } | null) {
      clock += dt; frame++;
      smoke.count = Math.min(SMOKES, refuges.length);
      smoke.visible = smoke.count > 0;
      for (let i = 0; i < smoke.count; i++) {
        const r = refuges[i]!, big = goal && r.x === goal.x && r.z === goal.z ? 1.35 : 0.85; // the one to run for stands tallest; no wood hides one
        q.setFromAxisAngle(up, Math.atan2(me.x - r.x, me.z - r.z) + Math.sin(clock * 0.4 + i) * 0.12);
        smoke.setMatrixAt(i, m4.compose(at.set(r.x, ground(r.x, r.z), r.z), q, sc.set(big, big * (1 + Math.sin(clock * 0.7 + i * 2) * 0.04), big)));
      }
      smoke.instanceMatrix.needsUpdate = true;
      birds.visible = goal !== null;
      if (goal) {
        const dx = goal.x - me.x, dz = goal.z - me.z, d = Math.hypot(dx, dz) || 1, ux = dx / d, uz = dz / d;
        for (let i = 0; i < BIRDS; i++) {
          // up from beside you and on ahead, and round again: any nearer the camera and one fills the screen
          const s = ((clock * 17 + i * 18.7) % STREAM) + 3, side = Math.sin(i * 7.3) * 6 + Math.sin(clock * 1.3 + i) * 1.2, x = me.x + ux * s - uz * side, z = me.z + uz * s + ux * side;
          const size = 0.9 * clamp((s - 3) / 6, 0, 1) * clamp((STREAM + 3 - s) / 20, 0, 1) * (s < d ? 1 : 0);
          q.setFromAxisAngle(up, -Math.atan2(uz, ux));
          birds.setMatrixAt(i, m4.compose(at.set(x, Math.max(0, ground(x, z)) + 4.5 + (i % 5) * 0.9 + Math.max(0, s) * 0.05, z), q, sc.set(size, size * Math.sin(clock * 15 + i * 2), size)));
        }
        birds.instanceMatrix.needsUpdate = true;
      }
      if (ox && (frame % 3 === 0 || !shadow.visible)) {
        const p = lie.getAttribute("position"), c = Math.cos(ox.yaw), s = Math.sin(ox.yaw);
        for (let i = 0; i < p.count; i++) { const f = flat.getX(i), r = flat.getZ(i), x = ox.x + c * f - s * r, z = ox.z + s * f + c * r; p.setXYZ(i, x, Math.max(0, ground(x, z)) + 0.5, z); }
        p.needsUpdate = true;
      }
      shadow.visible = ox !== null;
      for (const d of down) if (d.t < FALLS) {
        d.t += dt;
        const u = clamp(d.t / FALLS, 0, 1);
        // it hangs, then goes, and comes to rest on its own branches
        turned.makeRotationFromQuaternion(q.setFromAxisAngle(axis.set(d.ax, 0, d.az), u * u * u * 1.48));
        d.mesh.setMatrixAt(d.i, m4.makeTranslation(d.x, d.y, d.z).multiply(turned).multiply(back.makeTranslation(-d.x, -d.y, -d.z)).multiply(d.stood));
        d.mesh.instanceMatrix.needsUpdate = true;
      }
    },
    /** Trees lying on the ground, for an agent. */
    get felled() { return down.length; },
  };
}
