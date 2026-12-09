// The places contact sheet's page (see places-sheet.ts): every prop in places.ts in a grid, one cell each, on a patch of
// ground under a soft room light and a low warm key with a shadow, its own light hint lit. `window.sheet.draw(angle)`
// draws the whole grid once and returns each prop's triangles.
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { PLACE_PROP_IDS, PLACE_PROPS } from "../src/places.ts";
import { triangles } from "../src/shapes.ts";

const q = new URLSearchParams(location.search), cell = Number(q.get("cell") ?? 300), cols = Number(q.get("cols") ?? 6), seed = Number(q.get("seed") ?? 1);
const only = q.get("only")?.split(","), ids = PLACE_PROP_IDS.filter((id) => !only || only.includes(id));
const rows = Math.ceil(ids.length / cols), names = !q.has("bare");
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setPixelRatio(1);
renderer.setSize(cols * cell, rows * cell);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.setScissorTest(true);
document.body.style.cssText = "margin:0;background:#222;font:600 13px system-ui,sans-serif;color:#f2ede4";
document.body.appendChild(renderer.domElement);

// The angles: front three-quarter (the game's usual look, from a little above) and the back three-quarter.
const ANGLES = { front: [35, 20], back: [215, 22], side: [90, 14] } as const;
type Angle = keyof typeof ANGLES;

function scene(id: (typeof PLACE_PROP_IDS)[number]) {
  const s = new THREE.Scene();
  s.background = new THREE.Color(0x56606a);
  s.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  s.environmentIntensity = 0.55;
  s.add(new THREE.HemisphereLight(0xdfe6ee, 0x4a3b2c, 0.7));
  const prop = PLACE_PROPS[id].build(seed);
  prop.traverse((o) => { if (o instanceof THREE.Mesh) { o.castShadow = true; o.receiveShadow = true; } });
  s.add(prop);
  const box = new THREE.Box3().setFromObject(prop), sphere = box.getBoundingSphere(new THREE.Sphere());
  const ground = new THREE.Mesh(new THREE.CircleGeometry(sphere.radius * 3, 48).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6f6553, roughness: 1 }));
  ground.receiveShadow = true;
  s.add(ground);
  const key = new THREE.DirectionalLight(0xffeedd, 2.2);
  key.position.set(-0.6, 1, 0.8).multiplyScalar(sphere.radius * 3).add(sphere.center);
  key.target.position.copy(sphere.center);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  const sc = key.shadow.camera, rr = sphere.radius * 1.3;
  Object.assign(sc, { left: -rr, right: rr, top: rr, bottom: -rr, near: 0.01, far: sphere.radius * 8 });
  key.shadow.bias = -0.0005;
  key.shadow.normalBias = 0.02;
  s.add(key, key.target);
  const hint = prop.userData.light;
  if (hint && typeof hint === "object" && "at" in hint && Array.isArray(hint.at)) {
    const l = new THREE.PointLight(String(hint.color), Number(hint.intensity), Number(hint.distance), 2);
    l.position.fromArray(hint.at.map(Number));
    s.add(l);
  }
  return { s, prop, sphere };
}

const labels: HTMLDivElement[] = [];
function draw(angle: Angle) {
  const [az, el] = ANGLES[angle], out: Record<string, number> = {};
  for (const l of labels.splice(0)) l.remove();
  ids.forEach((id, i) => {
    const { s, prop, sphere } = scene(id), x = (i % cols) * cell, y = Math.floor(i / cols) * cell;
    const cam = new THREE.PerspectiveCamera(30, 1, 0.01, 200), a = THREE.MathUtils.degToRad(az), e = THREE.MathUtils.degToRad(el);
    const dist = (sphere.radius / Math.sin(THREE.MathUtils.degToRad(15))) * 0.98;
    cam.position.set(Math.sin(a) * Math.cos(e), Math.sin(e), Math.cos(a) * Math.cos(e)).multiplyScalar(dist).add(sphere.center);
    cam.lookAt(sphere.center);
    const gl = renderer.domElement.height - y - cell;
    renderer.setViewport(x, gl, cell, cell);
    renderer.setScissor(x, gl, cell, cell);
    renderer.render(s, cam);
    out[id] = triangles(prop);
    if (names) {
      const d = document.createElement("div");
      d.textContent = id;
      d.style.cssText = `position:absolute;left:${x + 8}px;top:${y + 6}px;text-shadow:0 1px 2px #000`;
      document.body.appendChild(d);
      labels.push(d);
    }
  });
  return out;
}

Object.assign(window, { sheet: { draw, size: { w: cols * cell, h: rows * cell } } });
