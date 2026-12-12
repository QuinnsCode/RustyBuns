// /trailer.html?show=canopy (dev only, like the trailer's page): the Lakeside Gathering's canopy on its own, on dry
// grass with a few people under it for size, to look at and to shoot. `&view=under` stands you on the floor looking
// out under the cloth, `&view=air` looks down on it; with neither the camera walks slowly round. `&play=1` runs the
// wind in real time. window.__canopy = { ready, frame(t) }.
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import { randomAvatar } from "@rustybuns/util/avatar";
import { loadCanopy } from "../../studio/canopy.ts";
import { figure } from "../../studio/figure.ts";

export interface CanopyView { frame(t: number): void }

export async function showCanopy(host: HTMLElement, view: string | null): Promise<CanopyView> {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 600);
  scene.background = new THREE.Color(0xa9cde6);
  scene.fog = new THREE.Fog(0xcfe2ee, 120, 520);
  const sun = new THREE.DirectionalLight(0xfff2d8, 2.6);
  sun.position.set(30, 60, 20);
  scene.add(new THREE.HemisphereLight(0xcfe6ff, 0x9a8448, 1.5), sun);
  const grass = new THREE.Mesh(new THREE.CircleGeometry(500, 64).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0xb79a4e, roughness: 1 }));
  scene.add(grass);
  const canopy = await loadCanopy(`${import.meta.env.BASE_URL}canopy/canopy.glb`);
  scene.add(canopy.group);
  // people under it, so the poles read as 40 ft
  const r = mulberry32(2026), folk = Array.from({ length: 14 }, (_, k) => {
    const f = figure(randomAvatar(r), null, true), a = r() * Math.PI * 2, d = 3 + r() * 14;
    f.group.position.set(Math.sin(a) * d, 0, Math.cos(a) * d);
    f.group.rotation.y = r() * Math.PI * 2;
    scene.add(f.group);
    return { f, k };
  });
  const size = () => {
    renderer.setSize(host.clientWidth, host.clientHeight);
    camera.aspect = host.clientWidth / Math.max(1, host.clientHeight);
    // on a phone held upright keep the canopy's width in view (as wide across as a square frame), not its 62° height
    camera.fov = camera.aspect >= 1 ? 62 : Math.min(90, 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(31)) / camera.aspect)));
    camera.updateProjectionMatrix();
  };
  size();
  addEventListener("resize", size);
  const frame = (t: number) => {
    canopy.sway(t);
    for (const { f, k } of folk) f.pose({ speed: 0, seated: false, play: null, note: false, t: t + k * 0.37, beat: t * 2 + k * 0.3 });
    if (view === "under") { camera.position.set(3, 1.7, 19); camera.lookAt(0, 9.5, -2); }
    else if (view === "air") { camera.position.set(34, 30, 40); camera.lookAt(0, 6, 0); }
    else { const a = t * 0.12; camera.position.set(Math.sin(a) * 44, 9 + Math.sin(t * 0.07) * 6, Math.cos(a) * 44); camera.lookAt(0, 8, 0); }
    renderer.render(scene, camera);
  };
  frame(0);
  return { frame };
}
