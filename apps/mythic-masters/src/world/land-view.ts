// What stands on the landforms and isn't ground: the rock arches, the bayou's great cypresses, and the cairn with a pennant on each lookout, so you can
// tell from below which hill is worth the climb. landform.ts says where.
import * as THREE from "three";
import { hash } from "./seed.ts";
import { ARCHES, GREATS, LOOKOUTS, type Arch } from "./landform.ts";
import type { Flora } from "./flora.ts";

const SHOW_R = 2600; // metres off that one is still drawn

/** An arch: a rough tube of rock bent over `span` metres, thick at the feet, thinnest at the crown, in bands of its rock's colour. */
function archOf(a: Arch, seed: number): THREE.BufferGeometry {
  const N = 26, M = 9, pos: number[] = [], col: number[] = [], idx: number[] = [], c = new THREE.Color(), H = a.span * 0.62;
  for (let i = 0; i <= N; i++) {
    const t = (i / N) * Math.PI, cx = -Math.cos(t) * a.span / 2, cy = Math.sin(t) * H - 2, thick = a.span * (0.085 + 0.075 * Math.abs(Math.cos(t)) ** 2);
    for (let j = 0; j < M; j++) {
      const p = (j / M) * Math.PI * 2, r = thick * (0.78 + 0.5 * hash(i, j, seed)), out = Math.cos(p) * r;
      const y = cy + Math.sin(t) * out + (i === 0 || i === N ? -3 : 0);
      pos.push(cx - Math.cos(t) * out, y, Math.sin(p) * r * 1.25);
      c.setHex(a.rock).multiplyScalar(0.82 + 0.16 * Math.sin(y * 1.7) + 0.1 * hash(i, j, seed + 1)); col.push(c.r, c.g, c.b);
    }
  }
  for (let i = 0; i < N; i++) for (let j = 0; j < M; j++) { const p = i * M + j, q = i * M + ((j + 1) % M); idx.push(p, p + M, q, q, p + M, q + M); }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("color", new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}

/** Metres off to which a great cypress is drawn in full, as the kind's light model, and as its flat far card. */
const GREAT_TIERS = [110, 600, SHOW_R] as const;
/** The great cypresses: the bayou's own bald cypress from `plants`, once it is in, a mesh for each tier. Picked again
 * every 40 m you walk; nothing is made or drawn until you come near one. */
function greats(group: THREE.Group, plants: Flora, yAt: (x: number, z: number) => number) {
  let tiers: THREE.InstancedMesh[] = [], at = { x: NaN, z: NaN };
  const o = new THREE.Object3D();
  const copy = (m: THREE.InstancedMesh) => { const c = new THREE.InstancedMesh(m.geometry, m.material, GREATS.length); c.frustumCulled = false; group.add(c); return c; };
  return (me: { x: number; z: number }) => {
    if (Math.hypot(me.x - at.x, me.z - at.z) < 40) return;
    const near = GREATS.filter((g) => Math.hypot(g.x - me.x, g.z - me.z) < SHOW_R);
    if (near.length && !tiers.length) {
      const full = plants.meshes.get("bald-cypress"), card = plants.cards.get("bald-cypress");
      if (!full || !card) return; // not in yet: asked again next frame
      tiers = [full, plants.lo.get("bald-cypress") ?? full, card].map(copy);
    }
    at = { x: me.x, z: me.z };
    for (const m of tiers) m.count = 0;
    for (const g of near) {
      const d = Math.hypot(g.x - me.x, g.z - me.z), m = tiers[GREAT_TIERS.findIndex((r) => d < r)]!;
      o.position.set(g.x, yAt(g.x, g.z) - 0.6, g.z); o.rotation.y = g.yaw; o.scale.set(g.h * 0.9, g.h, g.h * 0.9); o.updateMatrix();
      m.setMatrixAt(m.count++, o.matrix);
    }
    for (const m of tiers) { m.visible = m.count > 0; m.instanceMatrix.needsUpdate = true; }
  };
}

/** Stands them in `group`, each on the ground as `yAt` has it. */
export function landMarks(group: THREE.Group, yAt: (x: number, z: number) => number, plants: Flora) {
  const cypresses = greats(group, plants, yAt);
  const rock = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, flatShading: true, side: THREE.DoubleSide });
  const stone = new THREE.MeshStandardMaterial({ color: 0x8f8a80, roughness: 1, flatShading: true }), cloth = new THREE.MeshStandardMaterial({ color: 0xc8452f, roughness: 0.9, side: THREE.DoubleSide }), wood = new THREE.MeshStandardMaterial({ color: 0x5c4632, roughness: 1 });
  const block = new THREE.DodecahedronGeometry(1, 0), pole = new THREE.CylinderGeometry(0.05, 0.07, 4.6, 5), flag = new THREE.PlaneGeometry(1.5, 0.8);
  const all: { x: number; z: number; o: THREE.Object3D; stood: boolean }[] = [];
  ARCHES.forEach((a, i) => { const o = new THREE.Mesh(archOf(a, 500 + i * 3), rock); o.rotation.y = a.yaw; o.castShadow = true; all.push({ x: a.x, z: a.z, o, stood: false }); });
  LOOKOUTS.forEach((l, i) => {
    const o = new THREE.Group();
    for (let k = 0; k < 7; k++) { const b = new THREE.Mesh(block, stone), r = 0.85 - k * 0.095; b.scale.set(r * 1.25, r * 0.55, r); b.position.set((hash(i, k, 521) - 0.5) * 0.3, 0.25 + k * 0.42, (hash(i, k, 522) - 0.5) * 0.3); b.rotation.y = hash(i, k, 523) * 6; o.add(b); }
    const p = new THREE.Mesh(pole, wood), c = new THREE.Mesh(flag, cloth);
    p.position.set(0.9, 2.3, 0); c.position.set(1.65, 4.1, 0); o.add(p, c); o.rotation.y = hash(i, 0, 524) * 6;
    all.push({ x: l.x, z: l.z, o, stood: false });
  });
  for (const m of all) { m.o.visible = false; group.add(m.o); }
  return {
    /** Shows the ones near `me`, on the ground under them. */
    update(me: { x: number; z: number }) {
      cypresses(me);
      for (const m of all) {
        const d = Math.hypot(m.x - me.x, m.z - me.z);
        m.o.visible = d < SHOW_R;
        if (!m.o.visible) { m.stood = false; continue; }
        if (!m.stood) { m.o.position.set(m.x, yAt(m.x, m.z), m.z); m.stood = d < 180; } // its true height once you're close
      }
    },
  };
}
