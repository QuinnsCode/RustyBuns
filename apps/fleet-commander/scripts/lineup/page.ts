// The cast at one height line. `window.__cast`: show({ style, side, turn, only, close }) redraws it and returns who is up.
import * as THREE from "three";
import { crewIn, stand } from "../../src/story/crew.ts";
import { dressOf, wardrobe } from "../../src/story/wardrobe.ts";

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(2, devicePixelRatio));
renderer.shadowMap.enabled = true;
document.body.prepend(renderer.domElement);
const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(20, 1, 0.1, 100);
scene.background = new THREE.Color("#56606e");
scene.add(new THREE.HemisphereLight("#e6eeff", "#4a4038", 1.5));
const sun = new THREE.DirectionalLight("#fff1dc", 2.4);
sun.position.set(4, 6, 7); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048);
Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 4, bottom: -2 });
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(60, 30), new THREE.MeshStandardMaterial({ color: "#48515d", roughness: 1 }));
floor.rotation.x = -Math.PI / 2; floor.receiveShadow = true; scene.add(floor);
// a line every half metre, the one at 1.8 m bright
for (const y of [0.5, 1, 1.5, 1.8, 2]) {
  const line = new THREE.Mesh(new THREE.BoxGeometry(40, 0.006, 0.006), new THREE.MeshBasicMaterial({ color: y === 1.8 ? "#ffcf6b" : "#7a8594" }));
  line.position.set(0, y, -0.8); scene.add(line);
}

/** `style` false draws each body as people measure: the same build with its proportions not pushed. "both" stands the two
 *  side by side, the measured one on the left. */
interface Show { style: boolean | "both"; side: "navy" | "rim" | "all"; turn: number; only: string[] | null; close: boolean }
let now: Show = { style: true, side: "all", turn: 0, only: null, close: false };
let up: THREE.Group[] = [];
const tags: HTMLElement[] = [];
function draw(): string[] {
  for (const g of up) scene.remove(g);
  for (const e of tags.splice(0)) e.remove();
  const cast = wardrobe.people.filter((p) => (now.only ? now.only.includes(p.id) : now.side === "all" || p.side === now.side)), gap = 0.95;
  const who = cast.flatMap((p) => (now.style === "both" ? [{ p, pushed: false }, { p, pushed: true }] : [{ p, pushed: now.style }]));
  up = who.map(({ p, pushed }, i) => {
    const g = stand(dressOf(wardrobe, p)!, pushed);
    crewIn(g)?.at(() => ({ x: 0, y: 0, z: 0 }), 0);
    g.position.x = (i - (who.length - 1) / 2) * gap; g.rotation.y = THREE.MathUtils.degToRad(now.turn);
    scene.add(g);
    return g;
  });
  renderer.setSize(innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  const half = Math.tan((camera.fov * Math.PI) / 360), wide = (who.length * gap) / 2 + 0.1;
  const far = now.close ? wide / (half * camera.aspect) : Math.max(wide / (half * camera.aspect), 1.25 / half);
  camera.position.set(0, now.close ? 1.62 : 1, far); camera.lookAt(0, now.close ? 1.62 : 1, 0);
  camera.updateProjectionMatrix(); camera.updateMatrixWorld();
  who.forEach(({ p, pushed }, i) => {
    const at = new THREE.Vector3(up[i]!.position.x, -0.08, 0).project(camera), e = document.createElement("div");
    e.className = "tag"; e.textContent = now.style === "both" ? (pushed ? `${p.name}: pushed` : "as measured") : p.name;
    e.style.left = `${((at.x + 1) / 2) * innerWidth}px`; e.style.top = `${((1 - at.y) / 2) * innerHeight}px`;
    if (!now.close) document.body.append(e);
    tags.push(e);
  });
  renderer.render(scene, camera);
  return cast.map((p) => `${p.id} ${p.body.build}`);
}
addEventListener("resize", draw);
draw();
declare global { interface Window { __cast: unknown } }
window.__cast = { show(s: Partial<Show>) { now = { ...now, ...s }; return draw(); } };
