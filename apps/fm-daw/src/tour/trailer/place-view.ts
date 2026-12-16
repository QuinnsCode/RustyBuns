// /trailer.html?show=canopy|tent (dev only, like the trailer's page): one of the Lakeside Gathering's pieces in its place
// (lakeside.ts: meadow, lake, sky and weather, its shadow on the grass) with a few people for size, to look at and to
// shoot. `canopy` is the tied lycra canopy (canopy.ts); `tent` the main stage tent (main-tent.ts), people in front of
// its stage. `&view=under` stands you on the floor looking up and in, `&view=air` looks down on it; with neither the
// camera walks slowly round. `&play=1` runs the wind in real time. window.__place = { ready, frame(t) }.
import * as THREE from "three";
import { mulberry32 } from "@rustybuns/util";
import { randomAvatar } from "@rustybuns/util/avatar";
import { loadCanopy } from "../../studio/canopy.ts";
import { addLakeside } from "../../studio/lakeside.ts";
import { figure } from "../../studio/figure.ts";
import { mainTent } from "../../studio/main-tent.ts";

export interface PlaceView { frame(t: number): void }

/** Where the camera stands and looks for each piece: under it, over it, and the walk round (its radius, its look-at). */
const CAMERAS = {
  canopy: { under: [[3, 1.7, 19], [0, 9.5, -2]], air: [[34, 30, 40], [0, 6, 0]], round: [44, [0, 8, 0]] },
  tent: { under: [[9, 1.7, 4], [-14, 4.5, -1]], air: [[38, 28, 34], [-2, 5, 0]], round: [48, [0, 6, 0]] },
} as const;

export async function showPlace(host: HTMLElement, show: "canopy" | "tent", view: string | null): Promise<PlaceView> {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(2, devicePixelRatio));
  host.append(renderer.domElement);
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(62, 16 / 9, 0.1, 600);
  const place = addLakeside(scene, renderer);
  let move: (t: number) => void;
  if (show === "tent") {
    const tent = mainTent();
    scene.add(tent.group);
    move = tent.frame;
  } else {
    const canopy = await loadCanopy(`${import.meta.env.BASE_URL}canopy/canopy.glb`);
    canopy.group.traverse((o) => { o.castShadow = true; });
    scene.add(canopy.group);
    move = canopy.sway;
  }
  // people, so the poles read true: under the canopy anywhere, in the tent facing its stage
  const r = mulberry32(2026), folk = Array.from({ length: show === "tent" ? 26 : 14 }, (_, k) => {
    const f = figure(randomAvatar(r), null, true);
    if (show === "tent") {
      f.group.position.set(-9 + r() * 16, 0, (r() - 0.5) * 18);
      f.group.rotation.y = -Math.PI / 2 + (r() - 0.5) * 0.8;
    } else {
      const a = r() * Math.PI * 2, d = 3 + r() * 14;
      f.group.position.set(Math.sin(a) * d, 0, Math.cos(a) * d);
      f.group.rotation.y = r() * Math.PI * 2;
    }
    f.group.traverse((o) => { o.castShadow = true; });
    scene.add(f.group);
    return { f, k };
  });
  const size = () => {
    renderer.setSize(host.clientWidth, host.clientHeight);
    camera.aspect = host.clientWidth / Math.max(1, host.clientHeight);
    // on a phone held upright keep the piece's width in view (as wide across as a square frame), not its 62° height
    camera.fov = camera.aspect >= 1 ? 62 : Math.min(90, 2 * THREE.MathUtils.radToDeg(Math.atan(Math.tan(THREE.MathUtils.degToRad(31)) / camera.aspect)));
    camera.updateProjectionMatrix();
  };
  size();
  addEventListener("resize", size);
  const cam = CAMERAS[show], at = new THREE.Vector3();
  const frame = (t: number) => {
    move(t);
    place.frame(t);
    for (const { f, k } of folk) f.pose({ speed: 0, seated: false, play: null, note: false, t: t + k * 0.37, beat: t * 2 + k * 0.3 });
    if (view === "under" || view === "air") { camera.position.fromArray(cam[view][0]); camera.lookAt(at.fromArray(cam[view][1])); }
    else { const a = t * 0.12, d = cam.round[0]; camera.position.set(Math.sin(a) * d, 9 + Math.sin(t * 0.07) * 6, Math.cos(a) * d); camera.lookAt(at.fromArray(cam.round[1])); }
    renderer.render(scene, camera);
  };
  frame(0);
  return { frame };
}
