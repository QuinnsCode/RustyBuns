// What stands on the landforms and isn't ground: the rock arches, and the cairn with a pennant on each lookout, so you can
// tell from below which hill is worth the climb. landform.ts says where.
import * as THREE from "three";
import { hash } from "./seed.ts";
import { ARCHES, LOOKOUTS, type Arch } from "./landform.ts";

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

/** Stands them in `group`, each on the ground as `yAt` has it. */
export function landMarks(group: THREE.Group, yAt: (x: number, z: number) => number) {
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
      for (const m of all) {
        const d = Math.hypot(m.x - me.x, m.z - me.z);
        m.o.visible = d < SHOW_R;
        if (!m.o.visible) { m.stood = false; continue; }
        if (!m.stood) { m.o.position.set(m.x, yAt(m.x, m.z), m.z); m.stood = d < 180; } // its true height once you're close
      }
    },
  };
}
