// Alkatra's asteroid belt: rock above and below the plane the wings fly in, thick at the edges and thin in the middle.
// Only a look: nothing in the battle touches it. One instanced mesh, still but for a slow turn.
import * as THREE from "three";

const COUNT = 520;
export function rockBelt(cx: number): THREE.InstancedMesh {
  const geo = new THREE.IcosahedronGeometry(1, 1), p = geo.getAttribute("position");
  // Dented by place, so points that share a corner stay together and no crack opens.
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.78 + 0.3 * Math.abs(Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 + x * 2.2)); p.setXYZ(i, x * k, y * k, z * k); }
  geo.computeVertexNormals();
  const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x8a7a6c, roughness: 1, flatShading: true }), COUNT);
  const at = new THREE.Object3D();
  const n = (i: number, k: number) => { const v = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return v - Math.floor(v); };
  for (let i = 0; i < COUNT; i++) {
    const big = n(i, 1) ** 5, edge = n(i, 2) < 0.8, z = (edge ? 5800 + n(i, 3) * 5200 : n(i, 3) * 5200) * (i % 2 ? 1 : -1);
    at.position.set(cx + (n(i, 4) - 0.5) * 26000, (edge ? -200 : -900) - n(i, 5) * 1800, z);
    at.rotation.set(n(i, 6) * 6, n(i, 7) * 6, n(i, 8) * 6);
    at.scale.setScalar(40 + big * (edge ? 620 : 160)); at.scale.x *= 1 + n(i, 9) * 0.6;
    at.updateMatrix(); mesh.setMatrixAt(i, at.matrix);
  }
  mesh.frustumCulled = false;
  return mesh;
}
