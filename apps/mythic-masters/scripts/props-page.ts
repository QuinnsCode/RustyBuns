// The contact sheet's page (scripts/prop-shots.ts opens it): each region prop on its own patch of ground in a morning sun,
// the still ones from the front and a little above, the living ones close up. ?only=2,6 some regions, ?d=2 the far shapes,
// ?turn=90 another side, ?size=480 the pictures' width, ?pose=fly wings out.
import * as THREE from "three";
import { build } from "../src/world/prop-models/index.ts";
import { critterMaterial, propMaterial } from "../src/world/props-view.ts";
import { KINDS } from "../src/world/props.ts";

const ask = new URLSearchParams(location.search), only = ask.get("only")?.split(",").map(Number), id = ask.get("id")?.split(","), d = Number(ask.get("d") ?? 0), size = Number(ask.get("size") ?? 420), turn = (Number(ask.get("turn") ?? 0) * Math.PI) / 180;
const GROUND = [0, 0xcdbb8c, 0x6f8250, 0x7a8455, 0x5d7a45, 0xcbbd94, 0xd39c66, 0x6e7146, 0x94a052, 0xa89a66], detail = d === 2 ? 2 : d === 1 ? 1 : 0;
const r = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
r.setPixelRatio(2); r.setSize(size, Math.round(size * 0.75)); r.toneMapping = THREE.ACESFilmicToneMapping;
const time = { value: 1.3 }, night = { value: ask.has("night") ? 1 : 0 }, still = propMaterial(time, night), fur = critterMaterial(night), sheet = document.getElementById("sheet")!;
const list = KINDS.filter((k) => (!only || only.includes(k.n)) && (!id || id.includes(k.id)));
for (const k of list) {
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(32, 4 / 3, 0.05, 500), alive = k.class === "alive", g = build(k.id, detail, alive);
  scene.background = new THREE.Color(night.value ? 0x10182a : 0xb9d3e2);
  const dark = night.value ? 0.12 : 1, sun = new THREE.DirectionalLight(0xfff0d8, 2.7 * dark); sun.position.set(-5, 8, 6); scene.add(sun, new THREE.HemisphereLight(0xcfe2f2, 0x8a7a5a, 1.25 * dark));
  const floor = new THREE.Mesh(new THREE.CircleGeometry(90, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: GROUND[k.n]!, roughness: 1 })); scene.add(floor);
  let m: THREE.Mesh;
  if (alive) {
    const im = new THREE.InstancedMesh(g, fur, 1), fly = ask.get("pose") === "fly"; im.setMatrixAt(0, new THREE.Matrix4());
    g.setAttribute("pose", new THREE.InstancedBufferAttribute(new Float32Array(fly ? [0.6, 0, 1, 0] : [0.9, ask.get("pose") === "run" ? 1 : 0, 0, ask.get("pose") === "tuck" ? 1 : 0]), 4)); m = im;
  } else m = new THREE.Mesh(g, still);
  m.rotation.y = (alive ? -0.65 : 0.5) + turn; scene.add(m);
  g.computeBoundingBox(); const b = g.boundingBox!, w = Math.max(b.max.x - b.min.x, b.max.z - b.min.z), h = b.max.y, mid = b.getCenter(new THREE.Vector3()).setY(0).applyAxisAngle(new THREE.Vector3(0, 1, 0), m.rotation.y), R = Math.max(h * 1.15, w * 0.78) / 2 / Math.tan((16 * Math.PI) / 180);
  m.position.sub(mid);
  cam.position.set(0, h * 0.5 + R * (alive ? 0.24 : 0.2), R); cam.lookAt(0, h * 0.47, 0);
  r.render(scene, cam);
  const c = document.createElement("canvas"); c.width = r.domElement.width; c.height = r.domElement.height; c.getContext("2d")!.drawImage(r.domElement, 0, 0);
  const f = document.createElement("figure"), t = document.createElement("figcaption"); t.textContent = `${k.n} · ${k.name} · ${k.tall} m`; f.append(c, t); sheet.append(f);
  g.dispose();
}
document.title = "drawn";
