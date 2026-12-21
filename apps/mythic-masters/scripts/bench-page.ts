// The side-on bench's page (#7352), driven by scripts/bench.ts: a side camera that follows the body, a metre grid behind
// it (light lines every 25 cm), the puppet driven at a steady pace. `window.bench(id, run, pace)` draws ten frames of a
// walk, a heavy strike, a blow taken or a second on the wing (#7352) side by side into one strip and returns it as a PNG data URL.
import * as THREE from "three";
import { loadBeast, Puppet, quadOf } from "../src/beasts.ts";
import { body, ROSTER } from "../src/roster.ts";
import { frames, newMatch } from "../src/sim.ts";
import { PACE } from "../src/net/party.ts";
import { Walker3d } from "../src/world/walker3d.ts";

export type Run = "walk" | "strike" | "hit" | "fly";
/** A walk in the open world (#8226), through `Walker3d`: on the flat, at a run, and up a slope. */
export type Roam = "stroll" | "dash" | "hill";
declare global { interface Window { bench: (id: string, run: Run, perHeight: number) => Promise<string>; roam: (id: string, run: Roam) => Promise<string> } }

const W = 240, H = 240, N = 10;
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(W, H); renderer.setPixelRatio(1);
document.body.appendChild(renderer.domElement);

function grid(scene: THREE.Scene) {
  const lines = (step: number, color: number, skipWhole: boolean) => {
    const pts: THREE.Vector3[] = [];
    for (let x = -40; x <= 200; x += step) if (!skipWhole || x % 1) pts.push(new THREE.Vector3(x, 0, -1.5), new THREE.Vector3(x, 8, -1.5));
    if (!skipWhole) for (let y = 0; y <= 8; y++) pts.push(new THREE.Vector3(-40, y, -1.5), new THREE.Vector3(200, y, -1.5));
    scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color })));
  };
  lines(1, 0x9a9a9a, false); lines(0.25, 0xc8c8c8, true);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(400, 4), new THREE.MeshBasicMaterial({ color: 0x777777 }));
  floor.rotation.x = -Math.PI / 2; floor.position.set(80, -0.002, 0); scene.add(floor);
}

const SLOPE = 0.3;
/** The light both films share. */
function stage() {
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0xe8e4da);
  scene.add(new THREE.HemisphereLight(0xffffff, 0x666655, 1.6));
  const sun = new THREE.DirectionalLight(0xffffff, 1.6); sun.position.set(2, 5, 6); scene.add(sun);
  grid(scene);
  return scene;
}

/** Ten frames of a beast roaming the way the open world drives it, over one stride (or one wingbeat), as a motion plate
 * shows one (#8254); a crawl, and a lizard's stroll, are drawn from above. */
window.roam = async (id, run) => {
  const c = ROSTER.find((x) => x.id === id);
  if (!c) throw new Error(`no beast ${id}`);
  const scene = stage(), up = run === "hill" ? SLOPE : 0, v = run === "dash" ? PACE.run : PACE.walk, w = new Walker3d(c, scene, c.archetype === "flyer");
  if (up) scene.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(-40, -40 * up, 5), new THREE.Vector3(200, 200 * up, 5)]), new THREE.LineBasicMaterial({ color: 0xb03020 })));
  for (let i = 0; i < 2000 && !w.loaded; i++) await new Promise((r) => setTimeout(r, 5));
  const tall = body(c).height, half = Math.max(tall, body(c).radius * 2) * (c.archetype === "flyer" ? 1.1 : 0.75), lift = c.archetype === "flyer" ? 2 : 0;
  const p = w["puppet"]!, top = p.feetWorld().length === 0, above = top || (run === "stroll" && quadOf(id) === "sprawl"), cam = new THREE.OrthographicCamera(-half, half, half * (above ? 1 : 1.7), -half * (above ? 1 : 0.3), 0.1, 50);
  const out = document.createElement("canvas"); out.width = W * N; out.height = H;
  const g = out.getContext("2d")!;
  // how far round its stride, crawl or wingbeat it is; the strip's frames fall a tenth of a turn apart
  const round = (i: number) => (top ? p["crawlT"] : lift ? (p["stroke"](i) / (Math.PI * 2)) % 1 : p["cycle"]);
  let was = round(0), turned = 0, next = 0, from = 0;
  for (let i = 0, k = 0; k < N; i++) {
    const x = (v * i) / 60;
    w.update(x, (at) => at * up, 0, 0, 1 / 60);
    const now = round(i);
    if (i >= 180) turned += (now - was + 1) % 1; else from = i + 1;
    was = now;
    if (i < 180 || turned < next) continue;
    next += 1 / N;
    const at = w.at;
    cam.position.set(at.x, at.y - lift * 1.1, 10); cam.lookAt(at.x, at.y - lift * 1.1, 0);
    if (lift) { cam.position.y = at.y - half * 0.4; cam.lookAt(at.x, at.y - half * 0.4, 0); }
    if (above) { cam.position.set(at.x, at.y + 10, 0); cam.up.set(0, 0, -1); cam.lookAt(at.x, at.y, 0); }
    renderer.render(scene, cam);
    g.drawImage(renderer.domElement, k * W, 0);
    g.fillStyle = "#222"; g.font = "13px sans-serif"; g.fillText(`${((i - from) / 60).toFixed(2)}s`, k * W + 6, H - 8);
    k++;
  }
  w.dispose();
  return out.toDataURL("image/png");
};

window.bench = async (id, run, perHeight) => {
  const c = ROSTER.find((x) => x.id === id);
  const b = c && await loadBeast(id);
  if (!c || !b) throw new Error(`no beast ${id}`);
  const scene = stage();
  const p = new Puppet(b, body(c), c.archetype); scene.add(p.group);
  const top = run === "walk" && p.feetWorld().length === 0;
  const f = newMatch(c, c).f[0];
  f.pos = { x: 0, y: 0, z: 0 }; f.vel = { x: 0, y: 0, z: 0 }; f.yaw = 0; f.onGround = true;
  // side on, the frame is a little over the height across, the ground near its foot; a legless body seen from above is
  // framed on its own length, centred (#7352); a flyer's wings need more room above and below
  p.group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(p.group), long = box.max.x - box.min.x, mid = (box.max.x + box.min.x) / 2;
  const half = top ? Math.max(long * 0.6, p.tall * 0.8) : p.tall * (run === "fly" ? 0.9 : 0.62);
  const cam = top ? new THREE.OrthographicCamera(-half, half, half, -half, 0.1, 50) : new THREE.OrthographicCamera(-half, half, half * 1.8, -half * 0.2, 0.1, 50);
  const out = document.createElement("canvas"); out.width = W * N; out.height = H;
  const g = out.getContext("2d")!;
  let tick = 0;
  const step = () => p.update(f, 1 / 60, tick++, run === "walk" ? undefined : { x: run === "hit" ? 3 : 8, y: 0, z: 0 });
  for (let i = 0; i < 60; i++) step();
  // a walk settles into its stride for two seconds first, then shows one second; a strike runs wind-up to recovery
  let total = 48;
  if (run === "walk") {
    const v = perHeight * p.tall; f.vel = { x: v, y: 0, z: 0 };
    for (let i = 0; i < 120; i++) { f.pos.x += v / 60; step(); }
    total = 60;
  }
  // on the wing it hangs a height up, beating, and shows one second
  if (run === "fly") { f.onGround = false; f.flying = true; f.pos.y = p.tall; for (let i = 0; i < 60; i++) step(); total = 60; }
  if (run === "strike") { const fr = frames(f.moves.heavy); total = fr.startup + fr.active + fr.recovery - 1; }
  const shots = Array.from({ length: N }, (_, k) => Math.round((k * total) / (run === "strike" ? N - 1 : N)));
  for (let i = 0, k = 0; i <= total && k < N; i++) {
    if (run === "walk") f.pos.x += f.vel.x / 60;
    if (run === "strike") { f.state = "attack"; f.act = { move: f.moves.heavy, hit: false, dive: false }; f.t = i; }
    if (run === "hit") { if (i === 0) { f.state = "stun"; f.stun = 22; } else { f.stun = Math.max(0, f.stun - 1); if (!f.stun) f.state = "free"; } }
    step();
    if (i !== shots[k]) continue;
    const x = run === "walk" ? f.pos.x : 0, y = run === "fly" ? f.pos.y + p.tall * 0.45 - half * 0.8 : 0;
    // a legless body's waves run side to side, so its crawl is drawn from above, head to the right
    if (top) { cam.position.set(x + mid, 10, 0); cam.up.set(0, 0, -1); cam.lookAt(x + mid, 0, 0); }
    else { cam.position.set(x, y, 10); cam.up.set(0, 1, 0); cam.lookAt(x, y, 0); }
    renderer.render(scene, cam);
    g.drawImage(renderer.domElement, k * W, 0);
    g.fillStyle = "#222"; g.font = "13px sans-serif"; g.fillText(`${(i / 60).toFixed(2)}s`, k * W + 6, H - 8);
    k++;
  }
  scene.remove(p.group);
  return out.toDataURL("image/png");
};
