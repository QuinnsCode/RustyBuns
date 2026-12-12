// /trailer.html?show=canopy (dev only, like the trailer's page): the Lakeside Gathering's canopy in its place (lakeside.ts:
// meadow, lake, sky and weather, the canopy's shadow on the grass) with a few people under it for size, to look at and to shoot. `&view=under` stands you on the floor looking
// out under the cloth, `&view=air` looks down on it; with neither the camera walks slowly round. `&play=1` runs the
// wind in real time. window.__canopy = { ready, frame(t) }.
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import { randomAvatar } from "@rustybuns/util/avatar";
import { loadCanopy } from "../../studio/canopy.ts";
import { addLakeside } from "../../studio/lakeside.ts";
import { figure } from "../../studio/figure.ts";

export interface CanopyView { frame(t: number): void }

export async function showCanopy(host: HTMLElement, view: string | null): Promise<CanopyView> {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 600);
  const place = addLakeside(scene, renderer);
  const canopy = await loadCanopy(`${import.meta.env.BASE_URL}canopy/canopy.glb`);
  canopy.group.traverse((o) => { o.castShadow = true; });
  scene.add(canopy.group);
  // people under it, so the poles read as 40 ft
  const r = mulberry32(2026), folk = Array.from({ length: 14 }, (_, k) => {
    const f = figure(randomAvatar(r), null, true), a = r() * Math.PI * 2, d = 3 + r() * 14;
    f.group.position.set(Math.sin(a) * d, 0, Math.cos(a) * d);
    f.group.rotation.y = r() * Math.PI * 2;
    f.group.traverse((o) => { o.castShadow = true; });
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
    place.frame(t);
    for (const { f, k } of folk) f.pose({ speed: 0, seated: false, play: null, note: false, t: t + k * 0.37, beat: t * 2 + k * 0.3 });
    if (view === "under") { camera.position.set(3, 1.7, 19); camera.lookAt(0, 9.5, -2); }
    else if (view === "air") { camera.position.set(34, 30, 40); camera.lookAt(0, 6, 0); }
    else { const a = t * 0.12; camera.position.set(Math.sin(a) * 44, 9 + Math.sin(t * 0.07) * 6, Math.cos(a) * 44); camera.lookAt(0, 8, 0); }
    renderer.render(scene, camera);
  };
  frame(0);
  return { frame };
}
