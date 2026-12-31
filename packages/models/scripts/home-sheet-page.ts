// The home sheet's page (see home-sheet.ts): a grid of things, one cell each, on a floor against a wall in a room's soft
// light with a window's shadow. `window.sheet.draw(view)` draws it: `used` (a person at its first spot), `alone`,
// `behind`, or `far` (the light version, small, as it stands across a room).
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { gear, GEAR_IDS } from "../src/gear.ts";
import { home, HOME_IDS, homeChoices, homeSpots, type Spot } from "../src/home.ts";
import { human, paintedLook, seatOf, sit } from "../src/human.ts";

const q = new URLSearchParams(location.search), cell = Number(q.get("cell") ?? 320), cols = Number(q.get("cols") ?? 5), blind = q.has("blind");
const ids = (q.get("ids") ?? "").split(","), rows = Math.ceil(ids.length / cols);
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(cols * cell, rows * cell);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setScissorTest(true);
document.body.style.cssText = "margin:0;background:#222;font:600 14px system-ui,sans-serif;color:#f2ede4";
document.body.appendChild(renderer.domElement);
const room = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;

type View = "used" | "alone" | "behind" | "far";
/** The thing, and where a person is at it. What isn't one of home.ts's is somebody else's gear, stood in front of. */
function thing(id: string, far: boolean): { it: THREE.Object3D; spot: Spot; up: number } {
  const h = HOME_IDS.find((x) => x === id), g = GEAR_IDS.find((x) => x === id);
  if (h) return { it: home(h, { far }), spot: homeSpots(h)[0]!, up: homeChoices(h).up ?? 0 };
  if (!g) throw new Error(`no ${id}`);
  const it = gear(g); it.rotation.y = Math.PI;
  return { it, spot: { does: "stand", at: [0, 0, -0.7], yaw: Math.PI }, up: 0 };
}
function person(s: Spot): THREE.Object3D {
  const h = human("average", { top: "tee", hair: "short", hat: "none" }), out = new THREE.Group();
  paintedLook(h); h.pose({ speed: 0 }, 0.016);
  // a body looks along +z, a spot's yaw 0 along -z
  out.rotation.y = s.yaw + Math.PI; out.position.set(...s.at);
  if (s.does === "sit") { sit(h, false); out.position.y -= seatOf(h).seat; }
  if (s.does === "recline") {
    // sat back in it, legs out along the bottom
    sit(h, false); h.bones.shinL.quaternion.identity(); h.bones.shinR.quaternion.identity(); h.root.rotation.x = -0.3; h.root.position.y = -seatOf(h).seat; out.position.y += 0.02;
  }
  if (s.does === "lie") { const back = new THREE.Group(); back.rotation.x = -Math.PI / 2; h.root.position.y = -h.height * 0.52; back.position.y = 0.08; back.add(h.root); out.add(back); } else out.add(h.root);
  return out;
}
const labels: HTMLDivElement[] = [];
function draw(view: View) {
  for (const l of labels.splice(0)) l.remove();
  ids.forEach((id, i) => {
    const s = new THREE.Scene(), { it, spot, up } = thing(id, view === "far"), whole = new THREE.Group(), box = new THREE.Box3();
    s.background = new THREE.Color(0xb9ab98); s.environment = room; s.environmentIntensity = 0.6;
    whole.position.y = up; whole.add(it); whole.updateMatrixWorld(true); box.setFromObject(whole);
    s.add(whole, new THREE.HemisphereLight(0xfff4e4, 0x7a6450, 0.5));
    if (view === "used") {
      const foot = new THREE.Vector3(...spot.at).setY(spot.at[1] + up); whole.add(person(spot));
      if (spot.bring) { const seat = home("dining-chair", { far: false }); seat.position.set(spot.at[0], 0, spot.at[2]); seat.rotation.y = spot.yaw; whole.add(seat); }
      box.expandByPoint(foot).expandByPoint(foot.clone().setY(spot.does === "stand" ? 1.78 : spot.does === "sit" ? 1.38 : 0.8));
    }
    const ball = box.getBoundingSphere(new THREE.Sphere()), back = view === "behind" ? -1 : 1;
    const floor = new THREE.Mesh(new THREE.CircleGeometry(30, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x8f7355, roughness: 0.8 }));
    floor.receiveShadow = true; s.add(floor); s.fog = new THREE.Fog(0xb9ab98, 8, 22);
    const sun = new THREE.DirectionalLight(0xffe6c4, 2.4); sun.position.set(-2.2, 3.6, -2.6 * back).add(ball.center); sun.target.position.copy(ball.center);
    sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); sun.shadow.normalBias = 0.015; sun.shadow.bias = -0.0004;
    const r = ball.radius * 1.5; Object.assign(sun.shadow.camera, { left: -r, right: r, top: r, bottom: -r, near: 0.1, far: 14 });
    s.add(sun, sun.target);
    s.traverse((o) => { if (o instanceof THREE.Mesh && o !== floor) { o.castShadow = true; o.receiveShadow = true; } });
    const cam = new THREE.PerspectiveCamera(30, 1, 0.05, 60), az = 0.6, el = 0.3, dist = view === "far" ? 9 : (ball.radius / Math.sin(Math.PI / 12)) * 1.02;
    cam.position.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el) * back).multiplyScalar(dist).add(ball.center); cam.lookAt(ball.center);
    const x = (i % cols) * cell, y = Math.floor(i / cols) * cell, gl = rows * cell - y - cell;
    renderer.setViewport(x, gl, cell, cell); renderer.setScissor(x, gl, cell, cell); renderer.render(s, cam);
    const d = document.createElement("div"); d.textContent = blind ? String(i + 1) : id;
    d.style.cssText = `position:absolute;left:${x + 8}px;top:${y + 6}px;text-shadow:0 1px 2px #000`; document.body.appendChild(d); labels.push(d);
  });
}
Object.assign(window, { sheet: { draw } });
