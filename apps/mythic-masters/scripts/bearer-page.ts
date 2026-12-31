// You on a plain field in the look `?bearer=` names, for scripts/bearer-shots.ts: from behind, the side and the front, standing, walking and running.
import * as THREE from "three";
import { Bearer } from "../src/world/bearer.ts";
const q = new URLSearchParams(location.search), night = q.has("night");
const gl = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true, logarithmicDepthBuffer: true }), scene = new THREE.Scene(), eye = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.1, 200);
gl.setSize(innerWidth, innerHeight); gl.shadowMap.enabled = true; gl.toneMapping = THREE.ACESFilmicToneMapping; document.body.append(gl.domElement);
scene.background = new THREE.Color(night ? 0x0c121c : 0xa9bcc4); scene.add(new THREE.HemisphereLight(night ? 0x3a4a6a : 0xdfeaf2, 0x3a3830, night ? 0.5 : 1.5));
const sun = new THREE.DirectionalLight(night ? 0x8aa0d0 : 0xfff0d8, night ? 0.35 : 2.6); sun.position.set(5, 9, 7); sun.castShadow = true; Object.assign(sun.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7 }); scene.add(sun);
const floor = new THREE.Mesh(new THREE.CircleGeometry(60, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6d7a4c, roughness: 1 })); floor.receiveShadow = true; scene.add(floor);
// yaw 0 is +x and the camera looks down -z: behind is a figure walking away
const poses = [{ yaw: -Math.PI / 2, v: 0 }, { yaw: -Math.PI / 2, v: 1.5 }, { yaw: -Math.PI / 2, v: 9 }, { yaw: -Math.PI / 2 + 0.7, v: 9 }, { yaw: 0, v: 9 }, { yaw: Math.PI / 2 + 0.4, v: 0 }];
const all = poses.map((p, i) => { const g = new THREE.Group(); scene.add(g); return { ...p, g, b: new Bearer("you", g, () => 0, 0), s: 0, x: (i - (poses.length - 1) / 2) * 1.35 }; });
const near = q.get("near"), at = near ? (Number(near) - (poses.length - 1) / 2) * 1.35 : 0; // `&near=2` stands behind the third of them
if (near) eye.position.set(at + 0.4, 2.0, 4.4); else eye.position.set(0, 1.9, 9.4);
eye.lookAt(at, near ? 1.02 : 0.95, 0);
let last = 0, frames = 0; const t0 = performance.now();
function draw(now: number) {
  const dt = last ? Math.min(0.05, (now - last) / 1000) : 0; last = now;
  for (const p of all) { p.s += p.v * dt; const x = Math.cos(p.yaw) * p.s, z = Math.sin(p.yaw) * p.s; p.b.update(x, 0, z, p.yaw, now); p.g.position.set(p.x - x, 0, -z); }
  gl.render(scene, eye); if (++frames > 40 && now - t0 > 1800) document.title = "drawn"; requestAnimationFrame(draw);
}
requestAnimationFrame(draw);
Object.assign(window, { info: () => ({ calls: gl.info.render.calls, tris: gl.info.render.triangles }) });
